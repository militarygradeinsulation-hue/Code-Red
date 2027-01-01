import * as React from "react"
import {
  Check,
  Copy,
  Download,
  Languages,
  Mic,
  MicOff,
  PhoneOff,
  Radio,
  Send,
  Volume2,
} from "lucide-react"
import type { AgentSignal } from "./CodeRedWorkspace"
import { copyToClipboard, downloadTextFile } from "../utils/download"

interface LiveCommsStudioProps {
  onAgentSignal: (signal: AgentSignal) => void
  onLog: (entry: string) => void
}

type Channel = "live-voice" | "live-translate" | "live-transcribe"

interface TranscriptLine {
  id: string
  speaker: string
  text: string
}

const LANGUAGES = [
  { code: "es", label: "Spanish (es)" },
  { code: "fr", label: "French (fr)" },
  { code: "de", label: "German (de)" },
  { code: "ja", label: "Japanese (ja)" },
  { code: "ko", label: "Korean (ko)" },
  { code: "zh", label: "Mandarin (zh)" },
  { code: "pt", label: "Portuguese (pt)" },
  { code: "ar", label: "Arabic (ar)" },
  { code: "hi", label: "Hindi (hi)" },
  { code: "it", label: "Italian (it)" },
]

function float32ToPcmBase64(float32: Float32Array): string {
  const int16 = new Int16Array(float32.length)
  for (let i = 0; i < float32.length; i++) {
    const s = Math.max(-1, Math.min(1, float32[i]))
    int16[i] = s < 0 ? s * 0x8000 : s * 0x7fff
  }
  const bytes = new Uint8Array(int16.buffer)
  let binary = ""
  const chunkSize = 0x8000
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize))
  }
  return btoa(binary)
}

function base64Pcm24kToFloat32(base64: string): Float32Array<ArrayBuffer> {
  const binary = atob(base64)
  const len = binary.length
  const bytes = new Uint8Array(len)
  for (let i = 0; i < len; i++) {
    bytes[i] = binary.charCodeAt(i)
  }
  const int16 = new Int16Array(bytes.buffer)
  const float32 = new Float32Array(int16.length)
  for (let i = 0; i < int16.length; i++) {
    float32[i] = int16[i] / 32768
  }
  return float32
}

export function LiveCommsStudio({ onAgentSignal, onLog }: LiveCommsStudioProps) {
  const [channel, setChannel] = React.useState<Channel>("live-voice")
  const [connected, setConnected] = React.useState(false)
  const [connecting, setConnecting] = React.useState(false)
  const [voiceName, setVoiceName] = React.useState("Zephyr")
  const [targetLang, setTargetLang] = React.useState("es")
  const [systemInstruction, setSystemInstruction] = React.useState(
    "You are Redline Voice inside Code Red, a concise, sharp engineering & security voice copilot.",
  )
  const [textInject, setTextInject] = React.useState("")
  const [statusBadge, setStatusBadge] = React.useState("IDLE")
  const [interim, setInterim] = React.useState("")
  const [lines, setLines] = React.useState<TranscriptLine[]>([])
  const [error, setError] = React.useState<string | null>(null)
  const [copied, setCopied] = React.useState(false)

  const wsRef = React.useRef<WebSocket | null>(null)
  const inputCtxRef = React.useRef<AudioContext | null>(null)
  const outputCtxRef = React.useRef<AudioContext | null>(null)
  const processorRef = React.useRef<ScriptProcessorNode | null>(null)
  const streamRef = React.useRef<MediaStream | null>(null)
  const nextStartTimeRef = React.useRef<number>(0)
  const activeSourcesRef = React.useRef<Set<AudioBufferSourceNode>>(new Set())

  const clearAudioQueue = React.useCallback(() => {
    for (const src of activeSourcesRef.current) {
      try {
        src.stop()
      } catch {
        // Ignore already stopped buffer source
      }
    }
    activeSourcesRef.current.clear()
    if (outputCtxRef.current) {
      nextStartTimeRef.current = outputCtxRef.current.currentTime
    } else {
      nextStartTimeRef.current = 0
    }
  }, [])

  const disconnect = React.useCallback(() => {
    clearAudioQueue()
    try {
      processorRef.current?.disconnect()
    } catch {
      // Ignore disconnect errors
    }
    processorRef.current = null
    streamRef.current?.getTracks().forEach((t) => t.stop())
    streamRef.current = null
    if (inputCtxRef.current) {
      void inputCtxRef.current.close().catch(() => {})
      inputCtxRef.current = null
    }
    if (outputCtxRef.current) {
      void outputCtxRef.current.close().catch(() => {})
      outputCtxRef.current = null
    }
    if (wsRef.current) {
      try {
        wsRef.current.close()
      } catch {
        // Ignore close errors
      }
      wsRef.current = null
    }
    setConnected(false)
    setConnecting(false)
    setStatusBadge("IDLE")
  }, [clearAudioQueue])

  React.useEffect(() => disconnect, [disconnect])

  const enqueueAudio24k = React.useCallback((b64: string) => {
    const ctx = outputCtxRef.current
    if (!ctx) return
    const float32 = base64Pcm24kToFloat32(b64)
    const buffer = ctx.createBuffer(1, float32.length, 24000)
    buffer.copyToChannel(float32, 0)

    const source = ctx.createBufferSource()
    source.buffer = buffer
    source.connect(ctx.destination)

    const now = ctx.currentTime
    if (nextStartTimeRef.current < now) {
      nextStartTimeRef.current = now + 0.02
    }
    source.start(nextStartTimeRef.current)
    nextStartTimeRef.current += buffer.duration
    activeSourcesRef.current.add(source)
    source.onended = () => {
      activeSourcesRef.current.delete(source)
    }
  }, [])

  const startLiveSession = async () => {
    if (connected || connecting) {
      disconnect()
      onLog("Closed live audio channel")
      onAgentSignal({ state: "idle", note: "Live audio closed" })
      return
    }

    setError(null)
    setConnecting(true)
    setInterim("")
    onLog(`Opening ${channel} WebSocket channel...`)
    onAgentSignal({ state: "voice", note: "Connecting live audio channel...", ripple: true })

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      streamRef.current = stream

      const inputCtx = new AudioContext({ sampleRate: 16000 })
      const outputCtx = new AudioContext({ sampleRate: 24000 })
      inputCtxRef.current = inputCtx
      outputCtxRef.current = outputCtx
      nextStartTimeRef.current = outputCtx.currentTime

      const proto = location.protocol === "https:" ? "wss:" : "ws:"
      const params = new URLSearchParams()
      if (channel === "live-voice") {
        params.set("voice", voiceName)
        params.set("instruction", systemInstruction)
      } else if (channel === "live-translate") {
        params.set("targetLang", targetLang)
      }

      const ws = new WebSocket(`${proto}//${location.host}/ws/${channel}?${params.toString()}`)
      wsRef.current = ws

      ws.onopen = () => {
        const source = inputCtx.createMediaStreamSource(stream)
        const processor = inputCtx.createScriptProcessor(4096, 1, 1)
        processorRef.current = processor
        source.connect(processor)
        processor.connect(inputCtx.destination)

        processor.onaudioprocess = (ev) => {
          if (ws.readyState !== WebSocket.OPEN) return
          const pcm = ev.inputBuffer.getChannelData(0)
          const b64 = float32ToPcmBase64(pcm)
          ws.send(JSON.stringify({ audio: b64 }))
        }
      }

      ws.onmessage = (ev) => {
        const msg = JSON.parse(ev.data) as {
          type?: string
          engine?: string
          text?: string
          audio?: string
          status?: string
          message?: string
        }
        if (msg.type === "ready") {
          setConnecting(false)
          setConnected(true)
          setStatusBadge("LIVE")
          onLog(`Connected -> ${msg.engine || channel}`)
          onAgentSignal({ state: "voice", note: "Live audio link active", ripple: true })
        } else if (msg.type === "audio" && msg.audio) {
          enqueueAudio24k(msg.audio)
        } else if (msg.type === "interrupted") {
          clearAudioQueue()
        } else if (msg.type === "status" && msg.status) {
          setStatusBadge(msg.status)
        } else if (msg.type === "interimTranscript" && msg.text) {
          setInterim(msg.text)
        } else if (msg.type === "transcript" && msg.text) {
          setInterim("")
          setLines((prev) => [
            ...prev.slice(-60),
            { id: `t-${Date.now()}-${Math.random()}`, speaker: "MIC", text: msg.text! },
          ])
        } else if (msg.type === "inputTranscript" && msg.text) {
          setLines((prev) => [
            ...prev.slice(-60),
            { id: `i-${Date.now()}-${Math.random()}`, speaker: "YOU", text: msg.text! },
          ])
        } else if (msg.type === "outputTranscript" && msg.text) {
          setLines((prev) => [
            ...prev.slice(-60),
            {
              id: `o-${Date.now()}-${Math.random()}`,
              speaker: channel === "live-translate" ? `TRANSLATED (${targetLang.toUpperCase()})` : "REDLINE",
              text: msg.text!,
            },
          ])
        } else if (msg.type === "error") {
          setError(msg.message || "Live stream error")
          disconnect()
        } else if (msg.type === "closed") {
          disconnect()
        }
      }

      ws.onerror = () => {
        setError("WebSocket connection failed. Check server & microphone permissions.")
        disconnect()
      }
      ws.onclose = () => {
        disconnect()
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Microphone access failed"
      setError(msg)
      disconnect()
    }
  }

  const sendContextOrText = (isContextUpdate: boolean) => {
    if (!wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) return
    if (isContextUpdate) {
      wsRef.current.send(JSON.stringify({ contextUpdate: systemInstruction }))
      onLog("Updated live session context")
    } else if (textInject.trim()) {
      wsRef.current.send(JSON.stringify({ text: textInject.trim() }))
      setLines((prev) => [
        ...prev,
        { id: `u-${Date.now()}`, speaker: "YOU (TEXT)", text: textInject.trim() },
      ])
      setTextInject("")
    }
  }

  return (
    <div className="mt-5 space-y-4">
      <div className="rounded-[4px] border border-[#ff1f2d] bg-[#070709] p-4 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-800/90 pb-3">
          <div className="flex flex-wrap items-center gap-2 font-mono text-xs">
            <button
              type="button"
              disabled={connected || connecting}
              onClick={() => setChannel("live-voice")}
              className={`inline-flex items-center gap-1.5 rounded-[3px] px-3 py-1.5 transition-colors disabled:opacity-60 ${
                channel === "live-voice"
                  ? "bg-[#ff1f2d] text-[#050507] font-bold"
                  : "border border-zinc-800 bg-[#0d0c10] text-zinc-300 hover:text-white"
              }`}
            >
              <Volume2 className="h-3.5 w-3.5" />
              <span>Redline Voice (Live Chat)</span>
            </button>
            <button
              type="button"
              disabled={connected || connecting}
              onClick={() => setChannel("live-translate")}
              className={`inline-flex items-center gap-1.5 rounded-[3px] px-3 py-1.5 transition-colors disabled:opacity-60 ${
                channel === "live-translate"
                  ? "bg-[#ff1f2d] text-[#050507] font-bold"
                  : "border border-zinc-800 bg-[#0d0c10] text-zinc-300 hover:text-white"
              }`}
            >
              <Languages className="h-3.5 w-3.5" />
              <span>Babel Wire (Live Translate)</span>
            </button>
            <button
              type="button"
              disabled={connected || connecting}
              onClick={() => setChannel("live-transcribe")}
              className={`inline-flex items-center gap-1.5 rounded-[3px] px-3 py-1.5 transition-colors disabled:opacity-60 ${
                channel === "live-transcribe"
                  ? "bg-[#ff1f2d] text-[#050507] font-bold"
                  : "border border-zinc-800 bg-[#0d0c10] text-zinc-300 hover:text-white"
              }`}
            >
              <Radio className="h-3.5 w-3.5" />
              <span>TapWire Live (STT)</span>
            </button>
          </div>

          <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-zinc-400">
            Status: <span className={connected ? "text-emerald-400 font-bold" : ""}>{statusBadge}</span>
          </span>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 font-mono text-xs">
          <div className="flex flex-wrap items-center gap-2.5">
            {channel === "live-voice" && (
              <select
                value={voiceName}
                onChange={(e) => setVoiceName(e.target.value)}
                disabled={connected}
                className="h-9 rounded-[3px] border border-zinc-700 bg-[#0d0c10] px-2.5 text-zinc-100 focus:border-[#ff1f2d] focus:outline-none"
              >
                <option value="Zephyr">Voice: Zephyr</option>
                <option value="Kore">Voice: Kore</option>
                <option value="Puck">Voice: Puck</option>
                <option value="Charon">Voice: Charon</option>
                <option value="Fenrir">Voice: Fenrir</option>
              </select>
            )}

            {channel === "live-translate" && (
              <select
                value={targetLang}
                onChange={(e) => setTargetLang(e.target.value)}
                disabled={connected}
                className="h-9 rounded-[3px] border border-zinc-700 bg-[#0d0c10] px-2.5 text-zinc-100 focus:border-[#ff1f2d] focus:outline-none"
              >
                {LANGUAGES.map((l) => (
                  <option key={l.code} value={l.code}>
                    Translate → {l.label}
                  </option>
                ))}
              </select>
            )}

            {channel === "live-voice" && (
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={systemInstruction}
                  onChange={(e) => setSystemInstruction(e.target.value)}
                  className="w-72 sm:w-96 rounded-[3px] border border-zinc-800 bg-[#050507] px-2.5 py-1.5 text-[11px] text-zinc-200 focus:border-[#ff1f2d] focus:outline-none"
                  placeholder="Live voice system prompt..."
                />
                {connected && (
                  <button
                    type="button"
                    onClick={() => sendContextOrText(true)}
                    className="rounded-[3px] border border-zinc-700 bg-zinc-900 px-2.5 py-1.5 text-[11px] text-zinc-200 hover:border-[#ff1f2d]"
                  >
                    Update Context
                  </button>
                )}
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={startLiveSession}
            className={`inline-flex h-10 items-center gap-2 rounded-[3px] px-5 font-bold tracking-[0.06em] transition-colors ${
              connected
                ? "border border-[#ff1f2d] bg-[#ff1f2d]/20 text-white hover:bg-[#ff1f2d]/30"
                : "bg-[#ff1f2d] text-[#050507] hover:bg-[#ff3b4a]"
            }`}
          >
            {connected ? (
              <>
                <PhoneOff className="h-4 w-4" />
                <span>END LIVE LINK</span>
              </>
            ) : connecting ? (
              <>
                <Mic className="h-4 w-4 animate-pulse" />
                <span>CONNECTING...</span>
              </>
            ) : (
              <>
                <MicOff className="h-4 w-4" />
                <span>OPEN LIVE MIC →</span>
              </>
            )}
          </button>
        </div>

        {error && (
          <div className="rounded-[3px] border border-[#ff1f2d]/60 bg-[#ff1f2d]/10 px-3 py-2 font-mono text-xs text-[#ff6b75]">
            {error}
          </div>
        )}

        <div className="rounded-[3px] border border-zinc-800 bg-[#050507] p-4 space-y-2.5">
          <div className="flex items-center justify-between font-mono text-[10px] uppercase tracking-wider text-zinc-500">
            <span>Live Transcript Stream (16kHz In → 24kHz Out)</span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={async () => {
                  const text = lines.map((l) => `[${l.speaker}] ${l.text}`).join("\n")
                  if (text && (await copyToClipboard(text))) {
                    setCopied(true)
                    window.setTimeout(() => setCopied(false), 1600)
                  }
                }}
                className="inline-flex items-center gap-1 text-zinc-400 hover:text-white"
              >
                {copied ? <Check className="h-3 w-3 text-emerald-400" /> : <Copy className="h-3 w-3" />}
                <span>Copy</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  downloadTextFile(
                    lines.map((l) => `[${l.speaker}] ${l.text}`).join("\n"),
                    `codered-${channel}-transcript.txt`,
                  )
                }
                className="inline-flex items-center gap-1 text-zinc-400 hover:text-white"
              >
                <Download className="h-3 w-3" />
                <span>.TXT</span>
              </button>
            </div>
          </div>

          <div className="h-[230px] overflow-y-auto space-y-1.5 font-mono text-xs">
            {lines.length === 0 && !interim ? (
              <p className="text-zinc-500 pt-16 text-center">
                Click &ldquo;OPEN LIVE MIC&rdquo; to start a bidirectional voice, translation, or real-time transcription session.
              </p>
            ) : (
              <>
                {lines.map((l) => (
                  <div key={l.id} className="leading-relaxed">
                    <span className="font-bold text-[#ff3b4a] mr-2">[{l.speaker}]</span>
                    <span className="text-zinc-200">{l.text}</span>
                  </div>
                ))}
                {interim && (
                  <div className="text-zinc-500 italic">
                    [INTERIM] {interim}
                  </div>
                )}
              </>
            )}
          </div>

          {channel === "live-voice" && connected && (
            <div className="pt-2 border-t border-zinc-800 flex items-center gap-2">
              <input
                type="text"
                value={textInject}
                onChange={(e) => setTextInject(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") sendContextOrText(false)
                }}
                placeholder="Inject a text turn mid-conversation..."
                className="flex-1 rounded-[3px] border border-zinc-800 bg-[#0d0c10] px-3 py-1.5 font-mono text-xs text-zinc-100 focus:border-[#ff1f2d] focus:outline-none"
              />
              <button
                type="button"
                onClick={() => sendContextOrText(false)}
                className="inline-flex items-center gap-1 rounded-[3px] bg-[#ff1f2d] px-3 py-1.5 font-mono text-xs font-bold text-[#050507]"
              >
                <Send className="h-3 w-3" />
                <span>Send</span>
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
