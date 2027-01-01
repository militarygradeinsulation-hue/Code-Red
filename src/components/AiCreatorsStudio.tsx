import * as React from "react"
import {
  Check,
  Copy,
  Download,
  ExternalLink,
  FileAudio,
  Globe,
  Link2,
  Paperclip,
  Plus,
  RefreshCw,
  Send,
  Sparkles,
  Users,
  Volume2,
} from "lucide-react"
import { CODERED_MODELS, CREATOR_PRESETS, type CreatorPreset } from "../data/codered"
import type { AgentSignal } from "./CodeRedWorkspace"
import {
  copyToClipboard,
  downloadBase64File,
  downloadTextFile,
  sanitizeFilename,
} from "../utils/download"

interface ChatTurn {
  id: string
  role: "user" | "assistant"
  text: string
  thoughts?: string
  sources?: Array<{ title?: string; url: string }>
  audioBase64?: string
  audioMime?: string
}

interface AiCreatorsStudioProps {
  onAgentSignal: (signal: AgentSignal) => void
  onLog: (entry: string) => void
}

export function AiCreatorsStudio({ onAgentSignal, onLog }: AiCreatorsStudioProps) {
  const [creators, setCreators] = React.useState<CreatorPreset[]>(CREATOR_PRESETS)
  const [selectedId, setSelectedId] = React.useState(CREATOR_PRESETS[0].id)
  const activeCreator = creators.find((c) => c.id === selectedId) ?? creators[0]

  const [model, setModel] = React.useState<string>(activeCreator.recommendedModel)
  const [systemInstruction, setSystemInstruction] = React.useState(
    activeCreator.systemInstruction,
  )
  const [thinkingLevel, setThinkingLevel] = React.useState<
    "minimal" | "low" | "medium" | "high"
  >("medium")
  const [useSearch, setUseSearch] = React.useState(false)
  const [useUrlContext, setUseUrlContext] = React.useState(false)
  const [outputFormat, setOutputFormat] = React.useState<"markdown" | "json">("markdown")
  const [ttsVoice, setTtsVoice] = React.useState<
    "Kore" | "Puck" | "Charon" | "Fenrir" | "Zephyr"
  >("Kore")
  const [dualSpeakerMode, setDualSpeakerMode] = React.useState(false)

  const [newGoal, setNewGoal] = React.useState("")
  const [architecting, setArchitecting] = React.useState(false)
  const [architectSdkCode, setArchitectSdkCode] = React.useState<string | null>(null)

  const [message, setMessage] = React.useState("")
  const [turns, setTurns] = React.useState<ChatTurn[]>([])
  const [sending, setSending] = React.useState(false)
  const [transcribing, setTranscribing] = React.useState(false)
  const [speakingId, setSpeakingId] = React.useState<string | null>(null)
  const [copiedId, setCopiedId] = React.useState<string | null>(null)
  const [error, setError] = React.useState<string | null>(null)
  const [imageAttachment, setImageAttachment] = React.useState<{
    name: string
    mimeType: string
    base64: string
  } | null>(null)

  const imgInputRef = React.useRef<HTMLInputElement | null>(null)
  const audioInputRef = React.useRef<HTMLInputElement | null>(null)

  const selectCreator = (preset: CreatorPreset) => {
    setSelectedId(preset.id)
    setModel(preset.recommendedModel)
    setSystemInstruction(preset.systemInstruction)
    setTurns([])
    setArchitectSdkCode(null)
    setError(null)
    onLog(`Loaded AI Creator: ${preset.name}`)
    onAgentSignal({
      state: "thinking",
      note: `Creator active: ${preset.name}`,
      ripple: true,
      durationMs: 1600,
    })
  }

  const handleArchitectCreator = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!newGoal.trim() || architecting) return
    setArchitecting(true)
    setError(null)
    onLog(`Designing custom AI Creator for: "${newGoal.trim()}"...`)
    onAgentSignal({ state: "thinking", note: "Architecting custom AI Creator", ripple: true })

    try {
      const res = await fetch("/api/studio/creator-architect", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ goal: newGoal.trim(), model }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`)

      const customPreset: CreatorPreset = {
        id: `custom-${Date.now()}`,
        name: data.name,
        tagline: data.tagline,
        recommendedModel: data.recommendedModel,
        systemInstruction: data.systemInstruction,
        starterPrompts: data.starterPrompts ?? [],
      }
      setCreators((prev) => [customPreset, ...prev])
      selectCreator(customPreset)
      setArchitectSdkCode(data.sdkCode || null)
      setNewGoal("")
      onLog(`Created AI Creator: ${customPreset.name}`)
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Failed to architect AI Creator"
      setError(msg)
      onLog(`WARNING: ${msg}`)
    } finally {
      setArchitecting(false)
    }
  }

  const sendMessage = async (overrideMsg?: string) => {
    const text = (overrideMsg ?? message).trim()
    if (!text || sending) return
    setSending(true)
    setError(null)

    const userTurn: ChatTurn = { id: `u-${Date.now()}`, role: "user", text }
    const historySnapshot = turns.map((t) => ({ role: t.role, text: t.text }))
    setTurns((prev) => [...prev, userTurn])
    if (!overrideMsg) setMessage("")

    const modelLabel = CODERED_MODELS.find((m) => m.id === model)?.name || model
    onLog(`[${activeCreator.name}] running prompt on ${modelLabel}...`)
    onAgentSignal({ state: "streaming", note: `${activeCreator.name} generating...`, ripple: true })

    try {
      const res = await fetch("/api/studio/creator", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          model,
          systemInstruction,
          thinkingLevel,
          useSearch,
          useUrlContext,
          outputFormat,
          history: historySnapshot,
          message: text,
          ...(imageAttachment
            ? {
                attachment: {
                  mimeType: imageAttachment.mimeType,
                  base64: imageAttachment.base64,
                },
              }
            : {}),
        }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`)

      setImageAttachment(null)
      const assistantTurn: ChatTurn = {
        id: `a-${Date.now()}`,
        role: "assistant",
        text: data.text || "(No output text returned)",
        thoughts: data.thoughts || undefined,
        sources: data.sources || undefined,
      }
      setTurns((prev) => [...prev, assistantTurn])
      const actualModelName =
        CODERED_MODELS.find((m) => m.id === data.model)?.name || modelLabel
      if (data.fallbackUsed) {
        onLog(
          `[${activeCreator.name}] ${modelLabel} busy — auto-fell back to ${actualModelName}`,
        )
      }
      onLog(`[${activeCreator.name}] responded (${assistantTurn.text.length} chars · ${actualModelName})`)
      onAgentSignal({
        state: "speaking",
        note: `${activeCreator.name} ready`,
        ripple: true,
        durationMs: 2000,
      })
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Creator request failed"
      setError(msg)
      onLog(`WARNING: ${msg}`)
      onAgentSignal({ state: "error", note: msg, pulse: true, durationMs: 2400 })
    } finally {
      setSending(false)
    }
  }

  const handleSpeakTurn = async (turn: ChatTurn) => {
    if (speakingId) return
    setSpeakingId(turn.id)
    setError(null)
    onLog(`Synthesizing ${dualSpeakerMode ? "dual-speaker " : ""}WAV audio via Vox Synth...`)

    try {
      const res = await fetch("/api/studio/tts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          text: turn.text.slice(0, 2800),
          voice: ttsVoice,
          style: activeCreator.tagline,
          ...(dualSpeakerMode
            ? {
                speakers: [
                  { speaker: "ARCHITECT", voice: "Charon" },
                  { speaker: "SENTINEL", voice: ttsVoice },
                ],
              }
            : {}),
        }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`)

      setTurns((prev) =>
        prev.map((t) =>
          t.id === turn.id
            ? { ...t, audioBase64: data.base64, audioMime: data.mimeType || "audio/wav" }
            : t,
        ),
      )
      const audio = new Audio(`data:${data.mimeType || "audio/wav"};base64,${data.base64}`)
      void audio.play().catch(() => {})
      onLog("Vox Synth WAV audio ready to play or download")
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Audio synthesis failed"
      setError(msg)
    } finally {
      setSpeakingId(null)
    }
  }

  const handleTranscribeUpload = async (file: File) => {
    setTranscribing(true)
    setError(null)
    onLog(`Transcribing ${file.name} via TapWire STT...`)
    try {
      const base64 = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader()
        reader.onload = () => {
          const result = String(reader.result || "")
          resolve(result.split(",")[1] || "")
        }
        reader.onerror = () => reject(new Error("Could not read audio file"))
        reader.readAsDataURL(file)
      })

      const res = await fetch("/api/studio/transcribe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          audioBase64: base64,
          mimeType: file.type || "audio/mp3",
        }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`)

      setMessage((prev) => (prev ? `${prev}\n${data.transcript}` : data.transcript))
      onLog(`Transcribed ${file.name} into prompt input`)
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Audio transcription failed"
      setError(msg)
    } finally {
      setTranscribing(false)
    }
  }

  const exportCreatorBundle = () => {
    const payload = {
      creator: activeCreator,
      engine: model,
      thinkingLevel,
      useSearch,
      useUrlContext,
      outputFormat,
      systemInstruction,
      sdkCode: architectSdkCode,
      transcript: turns.map((t) => ({
        role: t.role,
        text: t.text,
        sources: t.sources ?? [],
      })),
    }
    const name = `${sanitizeFilename(activeCreator.name)}-codered.json`
    downloadTextFile(JSON.stringify(payload, null, 2), name, "application/json")
    onLog(`Downloaded AI Creator bundle: ${name}`)
  }

  return (
    <div className="mt-5 space-y-4">
      <div className="rounded-[4px] border border-zinc-800 bg-[#070709] p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <span className="font-mono text-[11px] font-semibold tracking-[0.12em] text-zinc-200 uppercase">
            Code Red AI Creators &amp; Multi-Turn Command Workbench
          </span>
          <button
            type="button"
            onClick={exportCreatorBundle}
            className="inline-flex items-center gap-1.5 rounded-[2px] border border-zinc-700 bg-zinc-900 px-3 py-1 font-mono text-[11px] text-zinc-200 hover:border-[#ff1f2d] hover:text-white"
          >
            <Download className="h-3 w-3 text-[#ff1f2d]" />
            <span>Download Creator (.JSON)</span>
          </button>
        </div>

        <div className="flex flex-wrap gap-2">
          {creators.map((preset) => {
            const active = preset.id === activeCreator.id
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => selectCreator(preset)}
                className={`rounded-[3px] px-3 py-1.5 font-mono text-xs transition-colors ${
                  active
                    ? "bg-[#ff1f2d] text-[#050507] font-bold"
                    : "border border-zinc-800 bg-[#0d0c10] text-zinc-300 hover:border-zinc-600 hover:text-white"
                }`}
              >
                {preset.name}
              </button>
            )
          })}
        </div>

        <form onSubmit={handleArchitectCreator} className="flex flex-wrap gap-2 pt-1">
          <input
            type="text"
            value={newGoal}
            onChange={(e) => setNewGoal(e.target.value)}
            placeholder="Forge a new AI Creator persona (e.g. 'API Penetration Tester' or 'Product Copywriter')..."
            className="flex-1 min-w-[220px] rounded-[3px] border border-zinc-800 bg-[#050507] px-3 py-2 font-mono text-xs text-zinc-100 placeholder:text-zinc-500 focus:border-[#ff1f2d] focus:outline-none"
          />
          <button
            type="submit"
            disabled={architecting || !newGoal.trim()}
            className="inline-flex items-center gap-1.5 rounded-[3px] border border-[#ff1f2d]/60 bg-[#ff1f2d]/15 px-3.5 py-2 font-mono text-xs font-semibold text-[#ff4452] hover:bg-[#ff1f2d]/25 disabled:opacity-50"
          >
            {architecting ? (
              <RefreshCw className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Plus className="h-3.5 w-3.5" />
            )}
            <span>Architect Creator</span>
          </button>
        </form>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-4 rounded-[4px] border border-zinc-800 bg-[#070709] p-4 space-y-3">
          <div>
            <label className="block font-mono text-[10px] uppercase tracking-[0.12em] text-zinc-400">
              Code Red Engine
            </label>
            <select
              value={model}
              onChange={(e) => setModel(e.target.value)}
              className="mt-1.5 w-full rounded-[3px] border border-zinc-700 bg-[#0d0c10] px-2.5 py-2 font-mono text-xs text-zinc-100 focus:border-[#ff1f2d] focus:outline-none"
            >
              {CODERED_MODELS.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name} · {m.badge}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block font-mono text-[10px] uppercase tracking-[0.12em] text-zinc-400">
                Thinking
              </label>
              <select
                value={thinkingLevel}
                onChange={(e) =>
                  setThinkingLevel(e.target.value as "minimal" | "low" | "medium" | "high")
                }
                className="mt-1.5 w-full rounded-[3px] border border-zinc-700 bg-[#0d0c10] px-2 py-2 font-mono text-xs text-zinc-100 focus:border-[#ff1f2d] focus:outline-none"
              >
                <option value="minimal">Minimal</option>
                <option value="low">Low</option>
                <option value="medium">Medium</option>
                <option value="high">High</option>
              </select>
            </div>
            <div>
              <label className="block font-mono text-[10px] uppercase tracking-[0.12em] text-zinc-400">
                Output
              </label>
              <select
                value={outputFormat}
                onChange={(e) => setOutputFormat(e.target.value as "markdown" | "json")}
                className="mt-1.5 w-full rounded-[3px] border border-zinc-700 bg-[#0d0c10] px-2 py-2 font-mono text-xs text-zinc-100 focus:border-[#ff1f2d] focus:outline-none"
              >
                <option value="markdown">Text / Code</option>
                <option value="json">Strict JSON</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2 font-mono text-[11px]">
            <button
              type="button"
              onClick={() => setUseSearch((v) => !v)}
              className={`flex items-center justify-center gap-1.5 rounded-[3px] border py-1.5 transition-colors ${
                useSearch
                  ? "border-[#ff1f2d] bg-[#ff1f2d]/15 text-white"
                  : "border-zinc-800 bg-[#0d0c10] text-zinc-400 hover:text-zinc-200"
              }`}
            >
              <Globe className="h-3 w-3" />
              <span>Web Intel</span>
            </button>
            <button
              type="button"
              onClick={() => setUseUrlContext((v) => !v)}
              className={`flex items-center justify-center gap-1.5 rounded-[3px] border py-1.5 transition-colors ${
                useUrlContext
                  ? "border-[#ff1f2d] bg-[#ff1f2d]/15 text-white"
                  : "border-zinc-800 bg-[#0d0c10] text-zinc-400 hover:text-zinc-200"
              }`}
            >
              <Link2 className="h-3 w-3" />
              <span>URL Context</span>
            </button>
          </div>

          <div>
            <label className="block font-mono text-[10px] uppercase tracking-[0.12em] text-zinc-400">
              System Instruction
            </label>
            <textarea
              rows={4}
              value={systemInstruction}
              onChange={(e) => setSystemInstruction(e.target.value)}
              className="mt-1.5 w-full resize-none rounded-[3px] border border-zinc-800 bg-[#050507] p-2.5 font-mono text-[11px] leading-relaxed text-zinc-200 focus:border-[#ff1f2d] focus:outline-none"
            />
          </div>

          <div className="space-y-2">
            <label className="block font-mono text-[10px] uppercase tracking-[0.12em] text-zinc-400">
              Vox Synth Audio Profile
            </label>
            <select
              value={ttsVoice}
              onChange={(e) =>
                setTtsVoice(e.target.value as "Kore" | "Puck" | "Charon" | "Fenrir" | "Zephyr")
              }
              className="w-full rounded-[3px] border border-zinc-700 bg-[#0d0c10] px-2.5 py-2 font-mono text-xs text-zinc-100 focus:border-[#ff1f2d] focus:outline-none"
            >
              <option value="Kore">Kore (Balanced Studio)</option>
              <option value="Puck">Puck (Bright Host)</option>
              <option value="Charon">Charon (Deep Analyst)</option>
              <option value="Fenrir">Fenrir (Command)</option>
              <option value="Zephyr">Zephyr (Warm Guide)</option>
            </select>
            <button
              type="button"
              onClick={() => setDualSpeakerMode((v) => !v)}
              className={`w-full flex items-center justify-center gap-1.5 rounded-[3px] border py-1.5 font-mono text-[11px] transition-colors ${
                dualSpeakerMode
                  ? "border-[#ff1f2d] bg-[#ff1f2d]/15 text-white"
                  : "border-zinc-800 bg-[#0d0c10] text-zinc-400 hover:text-zinc-200"
              }`}
            >
              <Users className="h-3 w-3" />
              <span>Dual-Speaker Mode: {dualSpeakerMode ? "ON" : "OFF"}</span>
            </button>
          </div>

          {architectSdkCode && (
            <div className="flex items-center justify-between gap-2 rounded-[3px] border border-zinc-800 bg-black/70 px-2.5 py-2 font-mono text-[11px]">
              <span className="text-zinc-300 truncate">Module Export Ready</span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => copyToClipboard(architectSdkCode)}
                  className="text-zinc-400 hover:text-white"
                  title="Copy snippet"
                >
                  <Copy className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() =>
                    downloadTextFile(
                      architectSdkCode,
                      `${sanitizeFilename(activeCreator.name)}.ts`,
                      "text/typescript",
                    )
                  }
                  className="text-[#ff3b4a] hover:text-white"
                  title="Download .ts file"
                >
                  <Download className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          )}
        </div>

        <div className="lg:col-span-8 flex flex-col rounded-[4px] border border-[#ff1f2d]/70 bg-[#070709] overflow-hidden">
          <div className="flex items-center justify-between border-b border-zinc-800 px-4 py-2.5 font-mono text-xs">
            <div>
              <span className="font-semibold text-white">{activeCreator.name}</span>
              <span className="ml-2 text-zinc-500 hidden sm:inline">{activeCreator.tagline}</span>
            </div>
            {turns.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  const md = turns
                    .map((t) => `## ${t.role.toUpperCase()}\n\n${t.text}`)
                    .join("\n\n---\n\n")
                  downloadTextFile(
                    md,
                    `${sanitizeFilename(activeCreator.name)}-session.md`,
                    "text/markdown",
                  )
                }}
                className="inline-flex items-center gap-1 text-[11px] text-zinc-300 hover:text-[#ff3b4a]"
              >
                <Download className="h-3 w-3" />
                <span>.MD</span>
              </button>
            )}
          </div>

          <div className="flex-1 min-h-[240px] max-h-[360px] overflow-y-auto p-4 space-y-3">
            {turns.length === 0 ? (
              <div className="space-y-3 py-4">
                <p className="font-mono text-xs text-zinc-400">
                  Start with a starter prompt or upload an image / audio clip below:
                </p>
                <div className="flex flex-wrap gap-2">
                  {activeCreator.starterPrompts.map((sp) => (
                    <button
                      key={sp}
                      type="button"
                      onClick={() => sendMessage(sp)}
                      className="rounded-[3px] border border-zinc-800 bg-[#0d0c10] px-3 py-2 text-left font-mono text-xs text-zinc-200 hover:border-[#ff1f2d] hover:text-white transition-colors"
                    >
                      <Sparkles className="mr-1.5 inline h-3 w-3 text-[#ff1f2d]" />
                      {sp}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              turns.map((turn) => (
                <div
                  key={turn.id}
                  className={`rounded-[3px] border p-3 font-mono text-xs leading-relaxed ${
                    turn.role === "user"
                      ? "border-zinc-800 bg-[#0d0c10] text-zinc-200"
                      : "border-zinc-800/90 bg-black/70 text-zinc-100"
                  }`}
                >
                  <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2 text-[10px] uppercase tracking-wider text-zinc-500">
                    <span className={turn.role === "assistant" ? "text-[#ff3b4a] font-bold" : ""}>
                      {turn.role === "user" ? "YOU" : activeCreator.name}
                    </span>

                    {turn.role === "assistant" && (
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => handleSpeakTurn(turn)}
                          disabled={speakingId !== null}
                          className="inline-flex items-center gap-1 text-zinc-400 hover:text-white disabled:opacity-50"
                        >
                          <Volume2 className="h-3 w-3" />
                          <span>{speakingId === turn.id ? "Synth..." : "Speak"}</span>
                        </button>
                        {turn.audioBase64 && (
                          <button
                            type="button"
                            onClick={() =>
                              downloadBase64File(
                                turn.audioBase64!,
                                `${sanitizeFilename(activeCreator.name)}-voice.wav`,
                                turn.audioMime || "audio/wav",
                              )
                            }
                            className="inline-flex items-center gap-1 text-emerald-400 hover:text-emerald-300"
                          >
                            <Download className="h-3 w-3" />
                            <span>.WAV</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={async () => {
                            if (await copyToClipboard(turn.text)) {
                              setCopiedId(turn.id)
                              window.setTimeout(() => setCopiedId(null), 1600)
                            }
                          }}
                          className="inline-flex items-center gap-1 text-zinc-400 hover:text-white"
                        >
                          {copiedId === turn.id ? (
                            <Check className="h-3 w-3 text-emerald-400" />
                          ) : (
                            <Copy className="h-3 w-3" />
                          )}
                          <span>{copiedId === turn.id ? "Copied" : "Copy"}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            downloadTextFile(
                              turn.text,
                              `${sanitizeFilename(activeCreator.name)}-output.${outputFormat === "json" ? "json" : "md"}`,
                            )
                          }
                          className="inline-flex items-center gap-1 text-zinc-400 hover:text-white"
                        >
                          <Download className="h-3 w-3" />
                          <span>Save</span>
                        </button>
                      </div>
                    )}
                  </div>

                  {turn.thoughts && (
                    <details className="mb-2 rounded-[2px] border border-zinc-800/80 bg-[#070709] px-2.5 py-1.5 text-[11px] text-zinc-400">
                      <summary className="cursor-pointer select-none text-zinc-400 hover:text-zinc-200">
                        Reasoning trace
                      </summary>
                      <pre className="mt-1.5 whitespace-pre-wrap">{turn.thoughts}</pre>
                    </details>
                  )}

                  <pre className="whitespace-pre-wrap break-words font-mono text-xs">
                    {turn.text}
                  </pre>

                  {turn.sources && turn.sources.length > 0 && (
                    <div className="mt-2.5 flex flex-wrap gap-1.5 border-t border-zinc-800/70 pt-2">
                      {turn.sources.map((src) => (
                        <a
                          key={src.url}
                          href={src.url}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 rounded-[2px] border border-zinc-700 bg-zinc-900 px-2 py-0.5 text-[10px] text-zinc-300 hover:border-[#ff1f2d] hover:text-white"
                        >
                          <span>{src.title || new URL(src.url).hostname}</span>
                          <ExternalLink className="h-2.5 w-2.5" />
                        </a>
                      ))}
                    </div>
                  )}
                </div>
              ))
            )}
          </div>

          {error && (
            <div className="mx-4 mb-2 rounded-[2px] border border-[#ff1f2d]/60 bg-[#ff1f2d]/10 px-3 py-1.5 font-mono text-[11px] text-[#ff6b75]">
              {error}
            </div>
          )}

          {imageAttachment && (
            <div className="mx-4 mb-2 flex items-center justify-between rounded-[2px] border border-zinc-700 bg-zinc-900 px-3 py-1 font-mono text-[11px] text-zinc-200">
              <span>Attached image: {imageAttachment.name}</span>
              <button
                type="button"
                onClick={() => setImageAttachment(null)}
                className="text-zinc-400 hover:text-white"
              >
                Remove
              </button>
            </div>
          )}

          <div className="border-t border-zinc-800 p-3 flex items-end gap-2">
            <input
              ref={imgInputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0]
                if (!file) return
                const reader = new FileReader()
                reader.onload = () => {
                  const base64 = String(reader.result || "").split(",")[1] || ""
                  setImageAttachment({ name: file.name, mimeType: file.type, base64 })
                }
                reader.readAsDataURL(file)
                e.target.value = ""
              }}
            />
            <input
              ref={audioInputRef}
              type="file"
              accept="audio/*"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0]
                if (file) void handleTranscribeUpload(file)
                e.target.value = ""
              }}
            />

            <button
              type="button"
              onClick={() => imgInputRef.current?.click()}
              title="Attach image for multimodal reasoning"
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[3px] border border-zinc-700 bg-[#0d0c10] text-zinc-300 hover:border-[#ff1f2d] hover:text-white"
            >
              <Paperclip className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => audioInputRef.current?.click()}
              disabled={transcribing}
              title="Transcribe audio file with TapWire STT"
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[3px] border border-zinc-700 bg-[#0d0c10] text-zinc-300 hover:border-[#ff1f2d] hover:text-white disabled:opacity-50"
            >
              {transcribing ? (
                <RefreshCw className="h-4 w-4 animate-spin" />
              ) : (
                <FileAudio className="h-4 w-4" />
              )}
            </button>

            <textarea
              rows={1}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault()
                  void sendMessage()
                }
              }}
              placeholder={`Message ${activeCreator.name}...`}
              className="flex-1 resize-none rounded-[3px] border border-zinc-800 bg-[#050507] px-3 py-2 font-mono text-xs text-zinc-100 placeholder:text-zinc-500 focus:border-[#ff1f2d] focus:outline-none"
            />

            <button
              type="button"
              onClick={() => sendMessage()}
              disabled={sending || !message.trim()}
              className="inline-flex h-9 items-center gap-1.5 rounded-[3px] bg-[#ff1f2d] px-4 font-mono text-xs font-bold text-[#050507] hover:bg-[#ff3b4a] disabled:opacity-50"
            >
              {sending ? (
                <RefreshCw className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Send className="h-3.5 w-3.5" />
              )}
              <span>RUN</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
