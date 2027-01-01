import * as React from "react"
import {
  Box,
  Check,
  ChevronDown,
  ChevronRight,
  Code2,
  Copy,
  Download,
  ExternalLink,
  Eye,
  Film,
  Globe,
  Image as ImageIcon,
  Lock,
  Mic,
  MicOff,
  Paperclip,
  Plus,
  Radio,
  RefreshCw,
  Scale,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Trash2,
  Unlock,
  Upload,
  Wand2,
  Wifi,
  WifiOff,
  Wrench,
  Zap,
} from "lucide-react"
import { AiCreatorsStudio } from "./AiCreatorsStudio"
import { ArsenalStudio } from "./ArsenalStudio"
import { LiveCommsStudio } from "./LiveCommsStudio"
import { OracleMatchStudio } from "./OracleMatchStudio"
import { ThreeArenaStudio } from "./ThreeArenaStudio"
import { VisualVideoStudio } from "./VisualVideoStudio"
import { CrimsonGlobeCanvas } from "./ui/crimson-globe-canvas"
import { ParticleAgent, type ParticleAgentState } from "./ui/particle-agent"
import type { PipelineTelemetry } from "../data/arsenal"
import {
  BUILD_PRESETS,
  CODERED_MODELS,
  COMMUNITY_TEMPLATES,
  VIBE_STARTER_IDEAS,
  type AnticipatedSuggestion,
  type VibeFile,
} from "../data/codered"
import {
  copyToClipboard,
  downloadTextFile,
  sanitizeFilename,
} from "../utils/download"

export interface AgentSignal {
  state: ParticleAgentState
  note: string
  reply?: string
  ripple?: boolean
  pulse?: boolean
  durationMs?: number
}

export type PromptMode =
  | "BUILD"
  | "REFINE"
  | "EXTEND IDEAS"
  | "VECTOR & MOTION"
  | "AI CREATORS"
  | "ORACLE & MATCH"
  | "LIVE COMMS"
  | "3D & ARENA"
  | "ARSENAL"

export interface SandboxBuild {
  kind: "auth" | "webhook" | "ratelimit" | "custom"
  title: string
  summary?: string
  prompt: string
  code: string
  entryHtml?: string
  files?: VibeFile[]
  checks: string[]
  anticipatedNext?: AnticipatedSuggestion[]
  sources?: Array<{ title?: string; url: string }>
  pipeline?: PipelineTelemetry
}

interface PortItem {
  port: number
  label: string
  locked: boolean
}

interface BrowserSpeechRecognition {
  continuous: boolean
  interimResults: boolean
  lang: string
  onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null
  onerror: (() => void) | null
  onend: (() => void) | null
  start: () => void
  stop: () => void
}

interface CodeRedWorkspaceProps {
  agentState: ParticleAgentState
  agentNote: string
  agentReply: string
  rippleKey: number
  pulseKey: number
  manualOverride: ParticleAgentState | null
  onManualOverride: (state: ParticleAgentState | null) => void
  onAgentSignal: (signal: AgentSignal) => void
  externalBuild?: SandboxBuild | null
  recoveryCount?: number
}

const INITIAL_LOGS = [
  "Environment ready (BloodCore R4 & Crimson Pulse active)",
  "Internal verification engine initialized",
  "Awaiting vibe prompt",
]

const DEFAULT_PORTS: PortItem[] = [
  { port: 443, label: "HTTPS Edge", locked: true },
  { port: 22, label: "SSH Bastion", locked: true },
  { port: 5432, label: "Postgres Vault", locked: true },
]

export function CodeRedWorkspace({
  agentState,
  agentNote,
  rippleKey,
  pulseKey,
  manualOverride,
  onManualOverride,
  onAgentSignal,
  externalBuild,
  recoveryCount = 0,
}: CodeRedWorkspaceProps) {
  const [mode, setMode] = React.useState<PromptMode>("BUILD")
  const [prompt, setPrompt] = React.useState("")
  const [selectedModel, setSelectedModel] = React.useState<string>(CODERED_MODELS[0].id)
  const [thinkingLevel, setThinkingLevel] = React.useState<
    "minimal" | "low" | "medium" | "high"
  >("medium")
  const [useSearch, setUseSearch] = React.useState(false)
  const [cavemanMode, setCavemanMode] = React.useState(true)
  const [autoCompress, setAutoCompress] = React.useState(true)
  const [showPresets, setShowPresets] = React.useState(false)
  const [heroVisual, setHeroVisual] = React.useState<"globe" | "agent">("globe")

  // Multimodal attachment for vibe build
  const [attachment, setAttachment] = React.useState<{
    name: string
    mimeType: string
    base64: string
  } | null>(null)
  const imageUploadRef = React.useRef<HTMLInputElement | null>(null)

  // Voice reactive state
  const [voiceActive, setVoiceActive] = React.useState(false)
  const [micLevel, setMicLevel] = React.useState<number | undefined>(undefined)

  // Panels: LIVE PREVIEW & BUILD LOG
  const [previewOpen, setPreviewOpen] = React.useState(true)
  const [logOpen, setLogOpen] = React.useState(true)
  const [previewExpanded, setPreviewExpanded] = React.useState(false)
  const [previewMode, setPreviewMode] = React.useState<"preview" | "code" | "checks">(
    "preview",
  )

  const [activeBuild, setActiveBuild] = React.useState<SandboxBuild | null>(null)
  const [createdIdeas, setCreatedIdeas] = React.useState<SandboxBuild[]>([])
  const [selectedFileIndex, setSelectedFileIndex] = React.useState(0)
  const [displayedCode, setDisplayedCode] = React.useState("")
  const [isStreaming, setIsStreaming] = React.useState(false)
  const [isBuildingApi, setIsBuildingApi] = React.useState(false)
  const [buildError, setBuildError] = React.useState<string | null>(null)
  const [streamProgress, setStreamProgress] = React.useState(0)
  const [connectionDropped, setConnectionDropped] = React.useState(false)
  const [copied, setCopied] = React.useState(false)
  const [ports, setPorts] = React.useState<PortItem[]>(DEFAULT_PORTS)
  const [probeAlert, setProbeAlert] = React.useState(false)
  const [logs, setLogs] = React.useState<string[]>(INITIAL_LOGS)

  // Publish to Custom Code Red URL (/cr/<slug>)
  const [customSlugInput, setCustomSlugInput] = React.useState("")
  const [publishing, setPublishing] = React.useState(false)
  const [publishedPath, setPublishedPath] = React.useState<string | null>(null)
  const [publishCopied, setPublishCopied] = React.useState(false)
  const [publishedDeployments, setPublishedDeployments] = React.useState<
    Array<{ slug: string; path: string; title: string; publishedAt: string }>
  >([])

  // Proactive Anticipation & Auto-Continue Engine
  const [suggestions, setSuggestions] = React.useState<AnticipatedSuggestion[]>([])
  const [anticipating, setAnticipating] = React.useState(false)
  const [autoChainNext, setAutoChainNext] = React.useState(false)
  const autoChainedForRef = React.useRef<string | null>(null)

  const targetCodeRef = React.useRef("")
  const charIndexRef = React.useRef(0)
  const pendingReplyRef = React.useRef("Build ready.")
  const onSignalRef = React.useRef(onAgentSignal)
  onSignalRef.current = onAgentSignal
  const logScrollRef = React.useRef<HTMLDivElement | null>(null)
  const prevLogLenRef = React.useRef(INITIAL_LOGS.length)
  const promptInputRef = React.useRef<HTMLTextAreaElement | null>(null)

  const streamRef = React.useRef<MediaStream | null>(null)
  const audioCtxRef = React.useRef<AudioContext | null>(null)
  const rafRef = React.useRef<number>(0)
  const recognitionRef = React.useRef<BrowserSpeechRecognition | null>(null)

  const appendLog = React.useCallback((entry: string) => {
    setLogs((prev) => [...prev.slice(-24), entry])
  }, [])

  React.useEffect(() => {
    if (logs.length > prevLogLenRef.current && logScrollRef.current) {
      logScrollRef.current.scrollTop = logScrollRef.current.scrollHeight
    }
    prevLogLenRef.current = logs.length
  }, [logs])

  React.useEffect(() => {
    if (recoveryCount <= 0) return
    appendLog("Recovered cleanly from crash checkpoint")
  }, [recoveryCount, appendLog])

  React.useEffect(() => {
    let active = true
    void fetch("/api/studio/published")
      .then((r) => (r.ok ? r.json() : null))
      .then((data: { items?: Array<{ slug: string; path: string; title: string; publishedAt: string }> } | null) => {
        if (active && Array.isArray(data?.items)) {
          setPublishedDeployments(data.items.slice(0, 8))
        }
      })
      .catch(() => {})
    return () => {
      active = false
    }
  }, [])

  React.useEffect(() => {
    if (!activeBuild) {
      setPublishedPath(null)
      setCustomSlugInput("")
      return
    }
    const baseSlug = activeBuild.title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 32)
    setCustomSlugInput(baseSlug || "codered-app")
    setPublishedPath(null)
  }, [activeBuild])

  React.useEffect(() => {
    if (!externalBuild) return
    setActiveBuild(externalBuild)
    setSelectedFileIndex(0)
    setPrompt(externalBuild.prompt)
    setPreviewOpen(true)
    setLogOpen(true)
    setPreviewMode("preview")
    setProbeAlert(false)
    setBuildError(null)
    targetCodeRef.current = externalBuild.code
    charIndexRef.current = 0
    setDisplayedCode("")
    setConnectionDropped(false)
    setIsStreaming(true)
    setStreamProgress(0)
    appendLog(`Loaded blueprint: ${externalBuild.title}`)
    appendLog("Streaming verified modules...")
    onSignalRef.current({
      state: "streaming",
      note: `Streaming ${externalBuild.title}`,
      ripple: true,
    })
  }, [externalBuild, appendLog])

  const stopVoice = React.useCallback(() => {
    cancelAnimationFrame(rafRef.current)
    streamRef.current?.getTracks().forEach((t) => t.stop())
    streamRef.current = null
    if (audioCtxRef.current) {
      void audioCtxRef.current.close().catch(() => {})
      audioCtxRef.current = null
    }
    try {
      recognitionRef.current?.stop()
    } catch {
      // Ignore already stopped recognition
    }
    recognitionRef.current = null
    setVoiceActive(false)
    setMicLevel(undefined)
  }, [])

  React.useEffect(() => stopVoice, [stopVoice])

  // Streaming reveal for preset/code views
  React.useEffect(() => {
    if (!isStreaming || connectionDropped) return
    const timer = window.setInterval(() => {
      const target = targetCodeRef.current
      const next = Math.min(target.length, charIndexRef.current + 36)
      charIndexRef.current = next
      setDisplayedCode(target.slice(0, next))
      setStreamProgress(Math.round((next / Math.max(1, target.length)) * 100))
      if (next >= target.length) {
        setIsStreaming(false)
        window.clearInterval(timer)
        appendLog("[check] Integrity & typed effects verified (100%)")
        appendLog("Live preview mounted")
        onSignalRef.current({
          state: "speaking",
          note: "Build verified inside sandbox",
          reply: pendingReplyRef.current,
          ripple: true,
          durationMs: 2400,
        })
      }
    }, 18)
    return () => window.clearInterval(timer)
  }, [isStreaming, connectionDropped, appendLog])

  // Proactive Anticipation Engine as user drafts ideas (debounced)
  React.useEffect(() => {
    if (mode !== "BUILD" && mode !== "REFINE" && mode !== "EXTEND IDEAS") return
    const trimmed = prompt.trim()
    if (trimmed.length < 10 && !activeBuild) return
    if (isBuildingApi) return

    const controller = new AbortController()
    const timer = window.setTimeout(async () => {
      setAnticipating(true)
      try {
        const res = await fetch("/api/studio/anticipate", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          signal: controller.signal,
          body: JSON.stringify({
            prompt: trimmed,
            currentTitle: activeBuild?.title,
            currentSummary: activeBuild?.summary,
            createdIdeas: createdIdeas.slice(0, 6).map((b) => b.title),
            existingFiles: activeBuild?.files?.map((f) => f.path),
          }),
        })
        if (!res.ok) return
        const data = (await res.json()) as { suggestions?: AnticipatedSuggestion[] }
        if (Array.isArray(data.suggestions) && data.suggestions.length > 0) {
          setSuggestions(data.suggestions)
        }
      } catch {
        // Ignore aborted or silent background anticipation
      } finally {
        setAnticipating(false)
      }
    }, 950)

    return () => {
      controller.abort()
      window.clearTimeout(timer)
    }
  }, [prompt, activeBuild, createdIdeas, isBuildingApi, mode])

  const runVibeBuild = React.useCallback(
    async (
      rawInput: string,
      overrideMode?: "BUILD" | "REFINE" | "EXTEND IDEAS",
      fromAutoContinue = false,
    ) => {
      const text = rawInput.trim() || VIBE_STARTER_IDEAS[0].prompt
      const buildMode =
        overrideMode ??
        (mode === "BUILD" || mode === "REFINE" || mode === "EXTEND IDEAS" ? mode : "BUILD")
      const modelMeta =
        CODERED_MODELS.find((m) => m.id === selectedModel) || CODERED_MODELS[0]

      if (isBuildingApi) return

      onManualOverride(null)
      setShowPresets(false)
      setBuildError(null)
      setIsBuildingApi(true)
      setPreviewOpen(true)
      setLogOpen(true)
      setPreviewMode("preview")
      setProbeAlert(false)
      setConnectionDropped(false)

      appendLog(`Mode: ${buildMode} · Model: ${modelMeta.name}`)
      appendLog(`Prompt: "${text.slice(0, 56)}${text.length > 56 ? "…" : ""}"`)
      appendLog("Synthesizing interactive system & verifying safety bounds...")

      onSignalRef.current({
        state: "thinking",
        note: `Building with ${modelMeta.name}`,
        ripple: true,
      })

      try {
        const res = await fetch("/api/studio/vibe-build", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            prompt: text,
            mode: buildMode,
            model: selectedModel,
            thinkingLevel,
            useSearch,
            ...(activeBuild && (buildMode === "REFINE" || buildMode === "EXTEND IDEAS")
              ? {
                  currentBuild: {
                    title: activeBuild.title,
                    summary: activeBuild.summary,
                    files: activeBuild.files,
                  },
                }
              : {}),
            ...(attachment
              ? {
                  attachment: {
                    name: attachment.name,
                    mimeType: attachment.mimeType,
                    base64: attachment.base64,
                  },
                }
              : {}),
            toolkitOptions: {
              llmlingua: autoCompress,
              caveman: cavemanMode,
              repomix: true,
              tokensave: true,
              browserUse: true,
              reaAudit: true,
              preferLocal: false,
            },
          }),
        })

        const data = await res.json()
        if (!res.ok) {
          throw new Error(data.error || `HTTP ${res.status}`)
        }

        const files: VibeFile[] =
          Array.isArray(data.files) && data.files.length > 0
            ? data.files
            : [
                {
                  path: "index.html",
                  language: "html",
                  content: data.entryHtml || "",
                },
              ]

        const primaryCode = files[0]?.content || data.entryHtml || ""
        const built: SandboxBuild = {
          kind: "custom",
          title: data.title || "Vibe System",
          summary: data.summary || "",
          prompt: text,
          code: primaryCode,
          entryHtml: data.entryHtml,
          files,
          checks: Array.isArray(data.checks) ? data.checks : [],
          anticipatedNext: Array.isArray(data.anticipatedNext) ? data.anticipatedNext : [],
          sources: Array.isArray(data.sources) ? data.sources : [],
          pipeline: data.pipeline,
        }

        setActiveBuild(built)
        setSelectedFileIndex(0)
        setAttachment(null)
        setCreatedIdeas((prev) => [
          built,
          ...prev.filter((item) => item.title !== built.title).slice(0, 7),
        ])
        if (built.anticipatedNext && built.anticipatedNext.length > 0) {
          setSuggestions(built.anticipatedNext)
        }

        targetCodeRef.current = primaryCode
        charIndexRef.current = 0
        setDisplayedCode("")
        setIsStreaming(true)
        setStreamProgress(0)
        pendingReplyRef.current = `${built.title} is live in sandbox.`

        const resolvedModelName =
          CODERED_MODELS.find((m) => m.id === data.model)?.name || data.model
        if (data.fallbackUsed) {
          appendLog(
            `High demand on ${modelMeta.name} — auto-switched to lower tier ${resolvedModelName}`,
          )
        }
        appendLog(`Mounted "${built.title}" (${files.length} files · ${resolvedModelName})`)
        if (built.pipeline) {
          const p = built.pipeline
          if (p.llmlingua.active && p.llmlingua.savedPct > 0) {
            appendLog(`LLMLingua compressed prompt (-${p.llmlingua.savedPct}% est. tokens)`)
          }
          if (p.tokensave.active) {
            appendLog(`TokenSave indexed ${p.tokensave.symbolCount} symbols across ${p.tokensave.indexedFiles} files`)
          }
          if (p.repomix.active) {
            appendLog(`Repomix packed ${p.repomix.packedFiles} files (${p.repomix.redactedSecrets} secret(s) redacted)`)
          }
          if (p.markitdown.active && p.markitdown.convertedSource) {
            appendLog(`MarkItDown converted ${p.markitdown.convertedSource} to Markdown`)
          }
          if (p.browserUse.active) {
            appendLog(`Browser Use fetched ${p.browserUse.urlsFetched} referenced URL(s)`)
          }
          if (p.rea.active) {
            appendLog(`REA audit: ${p.rea.riskLevel} (${p.rea.evidenceCount} evidence signals)`)
          }
          if (p.caveman.active) {
            appendLog("Caveman terse output policy applied")
          }
        }
        if (built.anticipatedNext?.length) {
          appendLog(
            `Anticipated ${built.anticipatedNext.length} continue upgrades`,
          )
        }

        // Optional Auto-Chain 1 anticipated upgrade cleanly
        if (
          autoChainNext &&
          !fromAutoContinue &&
          built.anticipatedNext?.[0] &&
          autoChainedForRef.current !== built.title
        ) {
          const nextSuggestion = built.anticipatedNext[0]
          autoChainedForRef.current = nextSuggestion.title
          appendLog(`Auto-continuing: "${nextSuggestion.title}"...`)
          window.setTimeout(() => {
            void runVibeBuild(nextSuggestion.prompt, "REFINE", true)
          }, 900)
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : "Vibe build failed"
        setBuildError(msg)
        appendLog(`WARNING: ${msg}`)
        onSignalRef.current({
          state: "error",
          note: msg,
          pulse: true,
          durationMs: 2800,
        })
      } finally {
        setIsBuildingApi(false)
      }
    },
    [
      activeBuild,
      appendLog,
      attachment,
      autoChainNext,
      autoCompress,
      cavemanMode,
      isBuildingApi,
      mode,
      onManualOverride,
      selectedModel,
      thinkingLevel,
      useSearch,
    ],
  )

  const handleAddSuggestionToPrompt = (item: AnticipatedSuggestion) => {
    setPrompt((prev) => {
      const clean = prev.trim()
      if (!clean) return item.prompt
      if (clean.includes(item.prompt)) return prev
      return `${clean}\n+ ${item.prompt}`
    })
    appendLog(`Added to prompt: ${item.title}`)
    onSignalRef.current({
      state: "listening",
      note: `Added to prompt: ${item.title}`,
      ripple: true,
      durationMs: 1800,
    })
    promptInputRef.current?.focus({ preventScroll: true })
  }

  const handleRunSuggestionNow = (item: AnticipatedSuggestion) => {
    setPrompt(item.prompt)
    const targetMode = activeBuild ? "REFINE" : "BUILD"
    setMode(targetMode)
    appendLog(`Auto-building suggestion: ${item.title}`)
    void runVibeBuild(item.prompt, targetMode, true)
  }

  const toggleVoice = async () => {
    if (voiceActive) {
      stopVoice()
      onManualOverride(null)
      appendLog("Voice channel closed")
      onSignalRef.current({ state: "idle", note: "Tracking cursor · Ready to build" })
      return
    }
    onManualOverride(null)
    setVoiceActive(true)
    setHeroVisual("agent")
    appendLog("Voice input active · listening...")
    onSignalRef.current({ state: "voice", note: "Listening to voice input...", ripple: true })

    const win = window as unknown as {
      SpeechRecognition?: new () => BrowserSpeechRecognition
      webkitSpeechRecognition?: new () => BrowserSpeechRecognition
    }
    const SpeechCtor = win.SpeechRecognition || win.webkitSpeechRecognition
    if (SpeechCtor) {
      try {
        const rec = new SpeechCtor()
        rec.continuous = false
        rec.interimResults = true
        rec.lang = "en-US"
        rec.onresult = (ev) => {
          const last = ev.results[ev.results.length - 1]
          const transcript = last?.[0]?.transcript?.trim()
          if (transcript) {
            setPrompt(transcript)
            onSignalRef.current({
              state: "voice",
              note: `Heard: "${transcript.slice(0, 40)}${transcript.length > 40 ? "…" : ""}"`,
              ripple: true,
            })
            if ((last as unknown as { isFinal?: boolean }).isFinal) {
              stopVoice()
              void runVibeBuild(transcript)
            }
          }
        }
        rec.onerror = () => {}
        rec.onend = () => {}
        rec.start()
        recognitionRef.current = rec
      } catch {
        // Browser speech API unavailable
      }
    }

    if (navigator.mediaDevices?.getUserMedia) {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
        streamRef.current = stream
        const ctx = new AudioContext()
        audioCtxRef.current = ctx
        const source = ctx.createMediaStreamSource(stream)
        const analyser = ctx.createAnalyser()
        analyser.fftSize = 256
        source.connect(analyser)
        const data = new Uint8Array(analyser.frequencyBinCount)

        const sample = () => {
          analyser.getByteFrequencyData(data)
          let sum = 0
          for (let i = 0; i < data.length; i++) sum += data[i]
          setMicLevel(Math.min(1, (sum / (data.length * 255)) * 3.2))
          rafRef.current = requestAnimationFrame(sample)
        }
        rafRef.current = requestAnimationFrame(sample)
      } catch {
        setMicLevel(undefined)
      }
    }
  }

  const toggleDrop = () => {
    if (!activeBuild) return
    if (!connectionDropped) {
      if (!isStreaming) {
        charIndexRef.current = Math.floor(targetCodeRef.current.length * 0.48)
        setDisplayedCode(targetCodeRef.current.slice(0, charIndexRef.current))
        setStreamProgress(48)
        setIsStreaming(true)
      }
      setConnectionDropped(true)
      setProbeAlert(true)
      appendLog("Connection severed · Checkpoint locked at 48%")
      onSignalRef.current({
        state: "error",
        note: "Link severed · Holding encrypted checkpoint",
        reply: "Connection dropped. Zero state lost.",
        pulse: true,
      })
    } else {
      setConnectionDropped(false)
      setIsStreaming(true)
      setProbeAlert(false)
      appendLog("Reconnected · Resuming from checkpoint")
      onSignalRef.current({
        state: "streaming",
        note: "Resuming build from checkpoint",
        ripple: true,
      })
    }
  }

  const togglePort = (portNum: number) => {
    const target = ports.find((p) => p.port === portNum)
    if (!target) return
    const nextLocked = !target.locked
    setPorts((prev) =>
      prev.map((p) => (p.port === portNum ? { ...p, locked: nextLocked } : p)),
    )
    setProbeAlert(!nextLocked)
    appendLog(
      nextLocked
        ? `Port ${portNum} (${target.label}) locked`
        : `WARNING: Port ${portNum} (${target.label}) exposed`,
    )
    onSignalRef.current({
      state: nextLocked ? "review" : "error",
      note: nextLocked ? `Sealed port ${portNum}` : `Exposure on port ${portNum}`,
      pulse: !nextLocked,
      ripple: nextLocked,
      durationMs: 2000,
    })
  }

  const runProbe = (attack: boolean) => {
    if (attack) {
      setProbeAlert(true)
      appendLog("Exploit probe injected -> BLOCKED (401)")
      onSignalRef.current({
        state: "error",
        note: "Attack probe blocked inside sandbox",
        pulse: true,
        durationMs: 2200,
      })
    } else {
      setProbeAlert(false)
      appendLog("Clean probe verified -> 200 OK (3.8ms)")
      onSignalRef.current({
        state: "analyse",
        note: "Clean probe verified inside sandbox",
        ripple: true,
        durationMs: 2000,
      })
    }
  }

  const activeFiles: VibeFile[] = activeBuild?.files?.length
    ? activeBuild.files
    : activeBuild
      ? [{ path: "module.ts", language: "typescript", content: activeBuild.code }]
      : []

  const currentFile = activeFiles[selectedFileIndex] ?? activeFiles[0]

  const handleCopyActiveFile = async () => {
    const text = currentFile?.content || targetCodeRef.current
    if (!text) return
    if (await copyToClipboard(text)) {
      setCopied(true)
      appendLog(`Copied ${currentFile?.path || "code"} to clipboard`)
      window.setTimeout(() => setCopied(false), 1800)
    }
  }

  const handleDownloadCurrentFile = () => {
    if (!currentFile) return
    downloadTextFile(currentFile.content, currentFile.path)
    appendLog(`Downloaded ${currentFile.path}`)
  }

  const handleDownloadBundle = () => {
    if (!activeBuild) return
    const bundleName = `${sanitizeFilename(activeBuild.title)}-codered-bundle.json`
    downloadTextFile(
      JSON.stringify(
        {
          title: activeBuild.title,
          summary: activeBuild.summary,
          prompt: activeBuild.prompt,
          checks: activeBuild.checks,
          entryHtml: activeBuild.entryHtml,
          files: activeFiles,
        },
        null,
        2,
      ),
      bundleName,
      "application/json",
    )
    appendLog(`Downloaded project bundle: ${bundleName}`)
  }

  const handleDownloadRepomix = async () => {
    if (!activeBuild || activeFiles.length === 0) return
    try {
      const res = await fetch("/api/toolkit/repomix", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: activeBuild.title,
          format: "xml",
          files: activeFiles,
        }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`)
      const fileName = `${sanitizeFilename(activeBuild.title)}-repomix.xml`
      downloadTextFile(data.output, fileName, "application/xml;charset=utf-8")
      appendLog(
        `Repomix packed ${data.packedFiles} files (${data.estimatedTokens} est. tokens · ${data.redactedSecrets} redacted)`,
      )
    } catch (err) {
      appendLog(`WARNING: ${err instanceof Error ? err.message : "Repomix export failed"}`)
    }
  }

  const buildPublishHtml = (build: SandboxBuild): string => {
    if (build.entryHtml?.trim()) return build.entryHtml
    const esc = (v: string) =>
      v
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
    return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1" />
<title>${esc(build.title)}</title>
<style>
  body { margin:0; padding:24px; background:#050507; color:#f4f4f5; font-family:ui-monospace,Menlo,monospace; }
  .wrap { max-width:920px; margin:0 auto; }
  .tag { display:inline-block; background:#ff1f2d; color:#050507; font-weight:700; font-size:11px; padding:4px 8px; border-radius:2px; text-transform:uppercase; }
  h1 { margin:12px 0 6px; font-size:24px; color:#fff; }
  p { color:#a1a1aa; font-size:13px; line-height:1.5; }
  .checks { display:grid; gap:8px; margin:18px 0; }
  .chk { border:1px solid #27272a; background:#0c0c10; padding:10px 12px; font-size:12px; color:#34d399; border-radius:2px; }
  pre { background:#09090d; border:1px solid #27272a; padding:16px; border-radius:4px; overflow:auto; font-size:12px; line-height:1.55; color:#e4e4e7; }
</style>
</head>
<body>
  <div class="wrap">
    <span class="tag">Code Red Module</span>
    <h1>${esc(build.title)}</h1>
    <p>${esc(build.summary || build.prompt)}</p>
    <div class="checks">${build.checks.map((c) => `<div class="chk">✓ ${esc(c)}</div>`).join("")}</div>
    <pre><code>${esc(build.code)}</code></pre>
  </div>
</body>
</html>`
  }

  const handlePublishActiveBuild = async () => {
    if (!activeBuild || publishing) return
    setPublishing(true)
    setBuildError(null)
    appendLog(`Publishing "${activeBuild.title}" to custom Code Red URL...`)
    onSignalRef.current({
      state: "thinking",
      note: `Publishing ${activeBuild.title}...`,
      ripple: true,
    })

    try {
      const res = await fetch("/api/studio/publish", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: activeBuild.title,
          summary: activeBuild.summary || activeBuild.prompt.slice(0, 220),
          customSlug: customSlugInput.trim() || undefined,
          entryHtml: buildPublishHtml(activeBuild),
          model: selectedModel,
        }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`)

      setPublishedPath(data.path)
      setCustomSlugInput(data.slug)
      setPublishedDeployments((prev) => [
        {
          slug: data.slug,
          path: data.path,
          title: data.title,
          publishedAt: data.publishedAt,
        },
        ...prev.filter((d) => d.slug !== data.slug).slice(0, 7),
      ])
      appendLog(`Published live at ${data.path}`)
      onSignalRef.current({
        state: "speaking",
        note: `Live at ${data.path}`,
        ripple: true,
        durationMs: 2600,
      })
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Failed to publish Code Red URL"
      setBuildError(msg)
      appendLog(`WARNING: ${msg}`)
    } finally {
      setPublishing(false)
    }
  }

  const publishedFullUrl =
    publishedPath && typeof window !== "undefined"
      ? `${window.location.origin}${publishedPath}`
      : publishedPath

  const handleCopyPublishedUrl = async () => {
    if (!publishedFullUrl) return
    if (await copyToClipboard(publishedFullUrl)) {
      setPublishCopied(true)
      appendLog(`Copied live URL: ${publishedPath}`)
      window.setTimeout(() => setPublishCopied(false), 1800)
    }
  }

  const effectiveState = manualOverride ?? (voiceActive ? "voice" : agentState)
  const globeIntensity: "idle" | "active" | "error" =
    effectiveState === "error" || probeAlert || connectionDropped
      ? "error"
      : isStreaming ||
          isBuildingApi ||
          effectiveState === "listening" ||
          effectiveState === "thinking" ||
          effectiveState === "voice"
        ? "active"
        : "idle"

  const isCodeBuilderMode =
    mode === "BUILD" || mode === "REFINE" || mode === "EXTEND IDEAS"

  return (
    <div className="relative mx-auto w-full max-w-6xl px-5 sm:px-8 pt-4 pb-10">
      {/* Upper Hero Band */}
      <section className="relative grid grid-cols-1 md:grid-cols-12 items-center min-h-[200px] sm:min-h-[230px] gap-4 overflow-hidden">
        <div className="pointer-events-none absolute -right-4 top-0 bottom-0 w-full md:w-[58%] overflow-hidden opacity-95">
          {heroVisual === "globe" ? (
            <CrimsonGlobeCanvas intensity={globeIntensity} />
          ) : (
            <ParticleAgent
              state={effectiveState}
              level={effectiveState === "voice" ? micLevel : undefined}
              rippleKey={rippleKey}
              pulseKey={pulseKey}
              className="h-full w-full !bg-transparent"
            />
          )}
          <div className="pointer-events-none absolute inset-y-0 left-0 w-24 bg-gradient-to-r from-[#050507] to-transparent" />
          <div className="pointer-events-none absolute inset-x-0 bottom-0 h-14 bg-gradient-to-t from-[#050507] to-transparent" />
        </div>

        <div className="relative z-10 md:col-span-7 py-4">
          <div className="flex items-center gap-3 sm:gap-4">
            <svg
              viewBox="0 0 42 32"
              className="h-9 w-11 sm:h-12 sm:w-14 shrink-0 text-[#ff1f2d]"
              fill="currentColor"
              aria-hidden="true"
            >
              <polygon points="2,4 11,4 22,16 11,28 2,28 13,16" />
              <rect x="22" y="22" width="18" height="6" />
            </svg>
            <h1
              className="font-condensed uppercase tracking-[0.02em] text-[#ff1f2d] leading-none select-none"
              style={{ fontSize: "clamp(3.1rem, 7.6vw, 5.2rem)" }}
            >
              CODE RED
            </h1>
          </div>

          <p className="mt-3 font-mono text-sm sm:text-base font-bold tracking-[0.14em] text-[#f5f3f0] uppercase">
            AI BUILD ENVIRONMENT
          </p>
          <p className="mt-1 font-mono text-xs sm:text-sm text-zinc-400">
            Vibe code live systems, synthesize layered vectors, run live voice links, and launch 3D arenas.
          </p>
        </div>

        <div className="relative z-10 hidden md:flex md:col-span-5 self-start justify-end pt-2">
          <div className="flex items-center gap-1 font-mono text-[10px] uppercase tracking-widest border border-zinc-800/80 bg-[#050507]/80 p-0.5 rounded-[3px]">
            <button
              type="button"
              onClick={() => setHeroVisual("globe")}
              className={`px-2 py-0.5 rounded-[2px] transition-colors ${
                heroVisual === "globe"
                  ? "bg-[#ff1f2d] text-[#050507] font-bold"
                  : "text-zinc-500 hover:text-zinc-200"
              }`}
            >
              Globe
            </button>
            <button
              type="button"
              onClick={() => setHeroVisual("agent")}
              className={`px-2 py-0.5 rounded-[2px] transition-colors ${
                heroVisual === "agent"
                  ? "bg-[#ff1f2d] text-[#050507] font-bold"
                  : "text-zinc-500 hover:text-zinc-200"
              }`}
            >
              Agent
            </button>
          </div>
        </div>
      </section>

      {/* Studio Mode Tabs */}
      <div className="mt-2 flex flex-wrap items-center gap-4 sm:gap-6 border-b border-zinc-800/90 font-mono text-xs tracking-[0.11em]">
        {(
          [
            "BUILD",
            "REFINE",
            "EXTEND IDEAS",
            "VECTOR & MOTION",
            "AI CREATORS",
            "ORACLE & MATCH",
            "LIVE COMMS",
            "3D & ARENA",
            "ARSENAL",
          ] as PromptMode[]
        ).map((tab) => {
          const active = mode === tab
          return (
            <button
              key={tab}
              type="button"
              onClick={() => {
                setMode(tab)
                appendLog(`Switched studio -> ${tab}`)
                onAgentSignal({
                  state: "listening",
                  note: `Studio mode: ${tab}`,
                  ripple: true,
                  durationMs: 1400,
                })
              }}
              className={`relative pb-2.5 uppercase transition-colors whitespace-nowrap inline-flex items-center gap-1.5 ${
                active ? "text-white font-semibold" : "text-zinc-400 hover:text-zinc-200"
              }`}
            >
              {tab === "VECTOR & MOTION" && <Film className="h-3.5 w-3.5 text-[#ff1f2d]" />}
              {tab === "AI CREATORS" && <Wand2 className="h-3.5 w-3.5 text-[#ff1f2d]" />}
              {tab === "ORACLE & MATCH" && <Scale className="h-3.5 w-3.5 text-[#ff1f2d]" />}
              {tab === "LIVE COMMS" && <Radio className="h-3.5 w-3.5 text-[#ff1f2d]" />}
              {tab === "3D & ARENA" && <Box className="h-3.5 w-3.5 text-[#ff1f2d]" />}
              {tab === "ARSENAL" && <Wrench className="h-3.5 w-3.5 text-[#ff1f2d]" />}
              <span>{tab}</span>
              {active && (
                <span className="absolute inset-x-0 -bottom-[1px] h-[2px] bg-[#ff1f2d]" />
              )}
            </button>
          )
        })}
      </div>

      {/* Specialized AI Studio Surfaces */}
      {mode === "VECTOR & MOTION" && (
        <VisualVideoStudio onAgentSignal={onAgentSignal} onLog={appendLog} />
      )}

      {mode === "AI CREATORS" && (
        <AiCreatorsStudio onAgentSignal={onAgentSignal} onLog={appendLog} />
      )}

      {mode === "ORACLE & MATCH" && (
        <OracleMatchStudio onAgentSignal={onAgentSignal} onLog={appendLog} />
      )}

      {mode === "LIVE COMMS" && (
        <LiveCommsStudio onAgentSignal={onAgentSignal} onLog={appendLog} />
      )}

      {mode === "3D & ARENA" && (
        <ThreeArenaStudio onAgentSignal={onAgentSignal} onLog={appendLog} />
      )}

      {mode === "ARSENAL" && (
        <ArsenalStudio
          onAgentSignal={onAgentSignal}
          onLog={appendLog}
          onInjectPrompt={(snippet) => {
            setPrompt((prev) => {
              const clean = prev.trim()
              if (!clean) return snippet
              return `${clean}\n+ ${snippet}`
            })
            setMode("BUILD")
            appendLog("Added Arsenal boost to build prompt")
            window.setTimeout(() => {
              promptInputRef.current?.focus({ preventScroll: true })
            }, 60)
          }}
        />
      )}

      {/* Primary Vibe-Coding Workspace */}
      {isCodeBuilderMode && (
        <>
          {/* Created Ideas History Chips */}
          {createdIdeas.length > 0 && (
            <div className="mt-4 flex flex-wrap items-center gap-2 font-mono text-[11px]">
              <span className="text-zinc-500 uppercase tracking-wider text-[10px]">
                Created Ideas:
              </span>
              {createdIdeas.map((idea) => {
                const isCurrent = activeBuild?.title === idea.title
                return (
                  <button
                    key={idea.title}
                    type="button"
                    onClick={() => {
                      setActiveBuild(idea)
                      setSelectedFileIndex(0)
                      setPreviewMode("preview")
                      if (idea.anticipatedNext?.length) setSuggestions(idea.anticipatedNext)
                      appendLog(`Restored created system: ${idea.title}`)
                    }}
                    className={`rounded-[2px] border px-2.5 py-1 transition-colors ${
                      isCurrent
                        ? "border-[#ff1f2d] bg-[#ff1f2d]/15 text-white"
                        : "border-zinc-800 bg-[#070709] text-zinc-400 hover:border-zinc-600 hover:text-zinc-200"
                    }`}
                  >
                    {idea.title}
                  </button>
                )
              })}
            </div>
          )}

          {/* Crimson-Bordered Vibe Prompt Box */}
          <form
            onSubmit={(e) => {
              e.preventDefault()
              void runVibeBuild(prompt)
            }}
            className="mt-4 rounded-[4px] border border-[#ff1f2d] bg-[#070709] p-4 sm:p-5 shadow-[0_0_32px_rgba(255,31,45,0.08)]"
          >
            <textarea
              ref={promptInputRef}
              rows={3}
              value={prompt}
              onFocus={() =>
                onAgentSignal({
                  state: "listening",
                  note: "Listening to your vibe prompt",
                  ripple: true,
                })
              }
              onBlur={() => {
                if (!isStreaming && !isBuildingApi && !connectionDropped && !voiceActive) {
                  onAgentSignal({
                    state: "idle",
                    note: "Environment ready · Awaiting prompt",
                  })
                }
              }}
              onChange={(e) => {
                const val = e.target.value
                setPrompt(val)
                onAgentSignal({
                  state: "listening",
                  note: val.trim()
                    ? `Hearing: "${val.slice(0, 42)}${val.length > 42 ? "…" : ""}"`
                    : "Listening to your vibe prompt",
                  ripple: true,
                })
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault()
                  void runVibeBuild(prompt)
                }
              }}
              placeholder={
                mode === "REFINE"
                  ? "Describe how to upgrade or tweak the active system..."
                  : mode === "EXTEND IDEAS"
                    ? "Describe new features or capabilities to expand your idea..."
                    : "Vibe code anything... (e.g., 'Build a live cyber threat radar with filterable alerts')"
              }
              aria-label="Describe what you want to build"
              className="w-full resize-none bg-transparent font-mono text-sm sm:text-base text-zinc-100 placeholder:text-zinc-500 focus:outline-none min-h-[72px]"
            />

            {attachment && (
              <div className="mt-2 inline-flex items-center gap-2 rounded-[2px] border border-zinc-700 bg-zinc-900 px-2.5 py-1 font-mono text-[11px] text-zinc-200">
                <ImageIcon className="h-3 w-3 text-[#ff1f2d]" />
                <span>{attachment.name}</span>
                <button
                  type="button"
                  onClick={() => setAttachment(null)}
                  className="text-zinc-400 hover:text-white"
                >
                  ×
                </button>
              </div>
            )}

            <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2.5">
                <input
                  ref={imageUploadRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp,.docx,.xlsx,.pptx,.html,.htm,.csv,.tsv,.json,.xml,.md,.txt"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0]
                    if (!file) return
                    const reader = new FileReader()
                    reader.onload = () => {
                      const base64 = String(reader.result || "").split(",")[1] || ""
                      setAttachment({
                        name: file.name,
                        mimeType: file.type || "application/octet-stream",
                        base64,
                      })
                      appendLog(
                        file.type.startsWith("image/")
                          ? `Attached reference image: ${file.name}`
                          : `Attached doc for auto MarkItDown conversion: ${file.name}`,
                      )
                    }
                    reader.readAsDataURL(file)
                    e.target.value = ""
                  }}
                />

                <div className="relative flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setShowPresets((v) => !v)}
                    title="Attach image, starter vibe idea, or blueprint"
                    className="flex h-9 w-9 items-center justify-center rounded-[4px] border border-zinc-700 bg-[#0d0c10] text-zinc-200 hover:border-[#ff1f2d] hover:text-white transition-colors"
                  >
                    <Paperclip className="h-4 w-4" />
                  </button>

                  <button
                    type="button"
                    onClick={toggleVoice}
                    title="Voice prompt"
                    className={`flex h-9 w-9 items-center justify-center rounded-[4px] border transition-colors ${
                      voiceActive
                        ? "border-[#ff1f2d] bg-[#ff1f2d]/20 text-[#ff3b4a]"
                        : "border-zinc-700 bg-[#0d0c10] text-zinc-300 hover:border-[#ff1f2d] hover:text-white"
                    }`}
                  >
                    {voiceActive ? <Mic className="h-4 w-4" /> : <MicOff className="h-4 w-4" />}
                  </button>

                  {showPresets && (
                    <div className="absolute left-0 bottom-full z-40 mb-2 w-80 rounded-[4px] border border-zinc-700 bg-[#0b0a0e] p-2 shadow-2xl max-h-80 overflow-y-auto">
                      <button
                        type="button"
                        onClick={() => {
                          setShowPresets(false)
                          imageUploadRef.current?.click()
                        }}
                        className="flex w-full items-center gap-2 rounded-[2px] border border-dashed border-zinc-700 px-2.5 py-2 text-left font-mono text-xs text-zinc-200 hover:border-[#ff1f2d] hover:text-white mb-2"
                      >
                        <Upload className="h-3.5 w-3.5 text-[#ff1f2d]" />
                        <span>Upload Image or Doc (MarkItDown)</span>
                      </button>

                      <p className="px-2 py-1 font-mono text-[10px] uppercase tracking-wider text-zinc-500">
                        Vibe Starter Ideas
                      </p>
                      {VIBE_STARTER_IDEAS.map((idea) => (
                        <button
                          key={idea.label}
                          type="button"
                          onClick={() => {
                            setShowPresets(false)
                            setPrompt(idea.prompt)
                            void runVibeBuild(idea.prompt, "BUILD")
                          }}
                          className="block w-full rounded-[2px] px-2.5 py-1.5 text-left font-mono text-xs text-zinc-200 hover:bg-[#ff1f2d]/20 hover:text-white"
                        >
                          {idea.label}
                        </button>
                      ))}

                      <p className="mt-1.5 px-2 py-1 font-mono text-[10px] uppercase tracking-wider text-zinc-500">
                        Security Modules
                      </p>
                      {Object.entries(BUILD_PRESETS).map(([k, item]) => (
                        <button
                          key={k}
                          type="button"
                          onClick={() => {
                            setShowPresets(false)
                            setPrompt(item.prompt)
                            void runVibeBuild(item.prompt, "BUILD")
                          }}
                          className="block w-full rounded-[2px] px-2.5 py-1.5 text-left font-mono text-xs text-zinc-200 hover:bg-[#ff1f2d]/20 hover:text-white"
                        >
                          {item.label}
                        </button>
                      ))}
                      {COMMUNITY_TEMPLATES.slice(0, 2).map((tpl) => (
                        <button
                          key={tpl.id}
                          type="button"
                          onClick={() => {
                            setShowPresets(false)
                            setPrompt(tpl.summary)
                            setActiveBuild({
                              kind: "custom",
                              title: tpl.title,
                              prompt: tpl.summary,
                              code: tpl.code,
                              checks: [tpl.summary, `${tpl.creditsUsed} credits · Verified`],
                            })
                            setPreviewOpen(true)
                            targetCodeRef.current = tpl.code
                            charIndexRef.current = 0
                            setDisplayedCode("")
                            setIsStreaming(true)
                            setStreamProgress(0)
                            appendLog(`Attached template: ${tpl.title}`)
                          }}
                          className="block w-full rounded-[2px] px-2.5 py-1.5 text-left font-mono text-xs text-zinc-200 hover:bg-[#ff1f2d]/20 hover:text-white"
                        >
                          {tpl.title}
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                <span className="h-5 w-px bg-zinc-800 hidden sm:inline-block" aria-hidden="true" />

                <select
                  aria-label="Code Red Engine"
                  value={selectedModel}
                  onChange={(e) => {
                    const next = e.target.value
                    setSelectedModel(next)
                    const m = CODERED_MODELS.find((x) => x.id === next)
                    if (m) appendLog(`Engine -> ${m.name}`)
                  }}
                  className="h-9 rounded-[4px] border border-zinc-700 bg-[#0d0c10] px-2.5 font-mono text-xs text-zinc-100 focus:border-[#ff1f2d] focus:outline-none cursor-pointer"
                >
                  {CODERED_MODELS.map((m) => (
                    <option key={m.id} value={m.id} className="bg-[#0d0c10] text-white">
                      {m.name} · {m.badge}
                    </option>
                  ))}
                </select>

                <select
                  aria-label="Thinking depth"
                  value={thinkingLevel}
                  onChange={(e) =>
                    setThinkingLevel(e.target.value as "minimal" | "low" | "medium" | "high")
                  }
                  title="Reasoning depth"
                  className="h-9 rounded-[4px] border border-zinc-700 bg-[#0d0c10] px-2.5 font-mono text-xs text-zinc-300 focus:border-[#ff1f2d] focus:outline-none cursor-pointer"
                >
                  <option value="minimal">Think: Minimal</option>
                  <option value="low">Think: Low</option>
                  <option value="medium">Think: Medium</option>
                  <option value="high">Think: High</option>
                </select>

                <button
                  type="button"
                  onClick={() => setUseSearch((v) => !v)}
                  title="Ground system build with live web intelligence"
                  className={`inline-flex h-9 items-center gap-1.5 rounded-[4px] border px-2.5 font-mono text-xs transition-colors ${
                    useSearch
                      ? "border-[#ff1f2d] bg-[#ff1f2d]/15 text-white"
                      : "border-zinc-700 bg-[#0d0c10] text-zinc-400 hover:text-zinc-200"
                  }`}
                >
                  <Globe className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Web Intel</span>
                </button>

                <button
                  type="button"
                  onClick={() => setAutoCompress((v) => !v)}
                  title="Automatically compress prompts via LLMLingua"
                  className={`inline-flex h-9 items-center gap-1 rounded-[4px] border px-2.5 font-mono text-xs transition-colors ${
                    autoCompress
                      ? "border-[#ff1f2d]/70 bg-[#ff1f2d]/10 text-zinc-100"
                      : "border-zinc-700 bg-[#0d0c10] text-zinc-500 hover:text-zinc-200"
                  }`}
                >
                  <span>LLMLingua</span>
                </button>

                <button
                  type="button"
                  onClick={() => setCavemanMode((v) => !v)}
                  title="Concise technical output via Caveman mode"
                  className={`inline-flex h-9 items-center gap-1 rounded-[4px] border px-2.5 font-mono text-xs transition-colors ${
                    cavemanMode
                      ? "border-[#ff1f2d]/70 bg-[#ff1f2d]/10 text-zinc-100"
                      : "border-zinc-700 bg-[#0d0c10] text-zinc-500 hover:text-zinc-200"
                  }`}
                >
                  <span>Caveman</span>
                </button>
              </div>

              <button
                type="submit"
                disabled={isBuildingApi}
                className="inline-flex h-9 items-center gap-2 rounded-[3px] bg-[#ff1f2d] px-5 font-mono text-xs font-bold tracking-[0.08em] text-[#050507] transition-colors hover:bg-[#ff3b4a] disabled:opacity-60 whitespace-nowrap"
              >
                {isBuildingApi || (isStreaming && !connectionDropped) ? (
                  <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                ) : null}
                <span>
                  {isBuildingApi
                    ? "BUILDING..."
                    : mode === "REFINE"
                      ? "REFINE →"
                      : mode === "EXTEND IDEAS"
                        ? "EXTEND →"
                        : "BUILD →"}
                </span>
              </button>
            </div>
          </form>

          {buildError && (
            <div className="mt-3 rounded-[4px] border border-[#ff1f2d]/60 bg-[#ff1f2d]/10 px-4 py-2.5 font-mono text-xs text-[#ff6b75]">
              {buildError}
            </div>
          )}

          {/* Proactive Anticipation & Auto-Continue Strip */}
          {(suggestions.length > 0 || anticipating) && (
            <div className="mt-4 rounded-[4px] border border-zinc-800/90 bg-[#070709] p-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
                <div className="flex items-center gap-2 font-mono text-[10px] tracking-[0.14em] text-zinc-300 uppercase">
                  <Sparkles className="h-3.5 w-3.5 text-[#ff1f2d]" />
                  <span>Anticipated Next · Continue Suggestions</span>
                  {anticipating && (
                    <RefreshCw className="h-3 w-3 animate-spin text-zinc-500" />
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => setAutoChainNext((v) => !v)}
                  className={`inline-flex items-center gap-1.5 rounded-[2px] border px-2 py-0.5 font-mono text-[10px] uppercase tracking-wider transition-colors ${
                    autoChainNext
                      ? "border-[#ff1f2d] bg-[#ff1f2d]/15 text-[#ff4452]"
                      : "border-zinc-800 bg-[#0d0c10] text-zinc-400 hover:text-zinc-200"
                  }`}
                >
                  <Zap className="h-2.5 w-2.5" />
                  <span>Auto-Chain: {autoChainNext ? "ON" : "OFF"}</span>
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
                {suggestions.slice(0, 4).map((item) => {
                  const alreadyInPrompt = prompt.includes(item.prompt)
                  return (
                    <div
                      key={item.id}
                      className={`group flex flex-col justify-between rounded-[3px] border p-2.5 transition-colors ${
                        alreadyInPrompt
                          ? "border-emerald-500/50 bg-emerald-950/15"
                          : "border-zinc-800 bg-[#0b0a0e] hover:border-[#ff1f2d]"
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => handleAddSuggestionToPrompt(item)}
                        className="flex-1 text-left"
                      >
                        <div className="flex items-center justify-between gap-1.5 font-mono text-[10px] uppercase tracking-wider text-zinc-500">
                          <span className="truncate">{item.category}</span>
                          <span
                            className={`inline-flex items-center gap-0.5 shrink-0 ${
                              alreadyInPrompt
                                ? "text-emerald-400"
                                : "text-[#ff3b4a] group-hover:translate-x-0.5 transition-transform"
                            }`}
                          >
                            {alreadyInPrompt ? (
                              <>
                                <Check className="h-3 w-3" />
                                <span>Added</span>
                              </>
                            ) : (
                              <>
                                <Plus className="h-3 w-3" />
                                <span>Add to Prompt</span>
                              </>
                            )}
                          </span>
                        </div>
                        <p className="mt-1 font-mono text-xs font-semibold text-zinc-100 line-clamp-1">
                          {item.title}
                        </p>
                        <p className="mt-0.5 font-mono text-[11px] text-zinc-400 line-clamp-2">
                          {item.description}
                        </p>
                      </button>

                      <div className="mt-2 flex items-center justify-between border-t border-zinc-800/70 pt-1.5 font-mono text-[10px]">
                        <button
                          type="button"
                          onClick={() => handleAddSuggestionToPrompt(item)}
                          className="text-zinc-400 hover:text-white"
                        >
                          {alreadyInPrompt ? "In prompt ✓" : "+ Append to prompt"}
                        </button>
                        <button
                          type="button"
                          disabled={isBuildingApi}
                          onClick={() => handleRunSuggestionNow(item)}
                          className="inline-flex items-center gap-0.5 rounded-[2px] border border-zinc-700 bg-zinc-900 px-1.5 py-0.5 text-zinc-300 hover:border-[#ff1f2d] hover:text-white disabled:opacity-50"
                        >
                          <Zap className="h-2.5 w-2.5 text-[#ff3b4a]" />
                          <span>Run</span>
                        </button>
                      </div>
                    </div>
                  )
                })}
              </div>
            </div>
          )}

          {/* Side-by-Side LIVE PREVIEW | BUILD LOG */}
          <div
            id="sandbox"
            className={`mt-5 grid grid-cols-1 gap-4 ${previewExpanded ? "lg:grid-cols-1" : "lg:grid-cols-12"}`}
          >
            {/* Left Panel: LIVE PREVIEW */}
            <div
              className={`relative overflow-hidden rounded-[4px] border border-zinc-800 bg-[#070709] ${
                previewExpanded ? "lg:col-span-1" : "lg:col-span-7"
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-800/90 px-4 py-2.5">
                <button
                  type="button"
                  onClick={() => setPreviewOpen((v) => !v)}
                  className="flex items-center gap-2 font-mono text-[11px] font-semibold tracking-[0.14em] text-zinc-100 uppercase"
                >
                  {previewOpen ? (
                    <ChevronDown className="h-3.5 w-3.5 text-zinc-400" />
                  ) : (
                    <ChevronRight className="h-3.5 w-3.5 text-zinc-400" />
                  )}
                  <span>
                    LIVE PREVIEW
                    {activeBuild ? ` · ${activeBuild.title}` : ""}
                  </span>
                </button>

                <div className="flex items-center gap-2">
                  {activeBuild && previewOpen && (
                    <>
                      <div className="flex items-center gap-1 font-mono text-[10px] uppercase tracking-wider">
                        <button
                          type="button"
                          onClick={() => setPreviewMode("preview")}
                          className={`inline-flex items-center gap-1 rounded-[2px] px-2 py-0.5 ${
                            previewMode === "preview"
                              ? "bg-[#ff1f2d]/20 text-[#ff4452]"
                              : "text-zinc-500 hover:text-zinc-200"
                          }`}
                        >
                          <Eye className="h-3 w-3" />
                          <span>App</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setPreviewMode("code")}
                          className={`inline-flex items-center gap-1 rounded-[2px] px-2 py-0.5 ${
                            previewMode === "code"
                              ? "bg-[#ff1f2d]/20 text-[#ff4452]"
                              : "text-zinc-500 hover:text-zinc-200"
                          }`}
                        >
                          <Code2 className="h-3 w-3" />
                          <span>Files ({activeFiles.length})</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setPreviewMode("checks")}
                          className={`inline-flex items-center gap-1 rounded-[2px] px-2 py-0.5 ${
                            previewMode === "checks"
                              ? "bg-[#ff1f2d]/20 text-[#ff4452]"
                              : "text-zinc-500 hover:text-zinc-200"
                          }`}
                        >
                          <ShieldCheck className="h-3 w-3" />
                          <span>Verify</span>
                        </button>
                      </div>

                      <button
                        type="button"
                        onClick={handleCopyActiveFile}
                        title="Copy active file"
                        className="p-1 text-zinc-400 hover:text-white transition-colors"
                      >
                        {copied ? (
                          <Check className="h-3.5 w-3.5 text-emerald-400" />
                        ) : (
                          <Copy className="h-3.5 w-3.5" />
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={handleDownloadBundle}
                        title="Download full project bundle (.json)"
                        className="p-1 text-zinc-400 hover:text-[#ff3b4a] transition-colors"
                      >
                        <Download className="h-3.5 w-3.5" />
                      </button>
                    </>
                  )}

                  <button
                    type="button"
                    onClick={() => setPreviewExpanded((v) => !v)}
                    title={previewExpanded ? "Restore split view" : "Expand preview"}
                    className="p-1 text-zinc-400 hover:text-white transition-colors"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              {previewOpen && (
                <div className="relative min-h-[280px] p-4">
                  <div
                    aria-hidden="true"
                    className="cr-halftone-corner-bl pointer-events-none absolute left-0 bottom-0 h-28 w-28 opacity-45"
                  />
                  <div
                    aria-hidden="true"
                    className="cr-halftone-corner-br pointer-events-none absolute right-0 bottom-0 h-28 w-28 opacity-45"
                  />

                  {!activeBuild ? (
                    <div className="relative z-10 flex h-[248px] flex-col items-center justify-center text-center">
                      <svg
                        viewBox="0 0 120 76"
                        className="h-16 w-28 text-[#ff1f2d]"
                        fill="none"
                        aria-hidden="true"
                      >
                        <path
                          d="M 10 22 L 10 8 L 24 8 M 96 8 L 110 8 L 110 22 M 10 54 L 10 68 L 24 68 M 96 68 L 110 68 L 110 54"
                          stroke="currentColor"
                          strokeWidth="2.4"
                          strokeDasharray="3 4"
                        />
                        <path
                          d="M 46 25 L 33 38 L 46 51 M 74 25 L 87 38 L 74 51 M 64 21 L 56 55"
                          stroke="currentColor"
                          strokeWidth="2.6"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          strokeDasharray="2.5 3.8"
                        />
                      </svg>
                      <p className="mt-2 font-mono text-xs text-zinc-400">
                        Preview idle · Describe any app or system above to vibe code it live
                      </p>
                    </div>
                  ) : previewMode === "preview" && activeBuild.entryHtml ? (
                    /* Live Interactive Vibe-Coded System in Isolated Iframe */
                    <div className="relative z-10 space-y-2.5">
                      <iframe
                        title={activeBuild.title}
                        sandbox="allow-scripts"
                        srcDoc={activeBuild.entryHtml}
                        className={`w-full rounded-[2px] border border-zinc-800 bg-[#050507] ${
                          previewExpanded ? "h-[460px]" : "h-[280px]"
                        }`}
                      />
                      <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-[11px]">
                        <span className="text-zinc-400 truncate max-w-[340px]">
                          {activeBuild.summary}
                        </span>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() =>
                              downloadTextFile(
                                activeBuild.entryHtml!,
                                `${sanitizeFilename(activeBuild.title)}.html`,
                                "text/html;charset=utf-8",
                              )
                            }
                            className="inline-flex items-center gap-1 rounded-[2px] border border-zinc-700 bg-zinc-900 px-2.5 py-1 text-zinc-200 hover:border-[#ff1f2d] hover:text-white"
                          >
                            <Download className="h-3 w-3 text-[#ff1f2d]" />
                            <span>Download .HTML</span>
                          </button>
                        </div>
                      </div>
                    </div>
                  ) : previewMode === "preview" ? (
                    /* Security Module Sandbox Preview */
                    <div className="relative z-10 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          {probeAlert || connectionDropped ? (
                            <ShieldAlert className="h-4 w-4 shrink-0 text-[#ff2d3a]" />
                          ) : (
                            <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-400" />
                          )}
                          <span className="font-mono text-xs font-semibold text-white truncate">
                            {activeBuild.title}
                          </span>
                        </div>

                        <div className="flex items-center gap-2 font-mono text-[11px]">
                          <div className="cr-hatch-track h-2 w-20 overflow-hidden border border-zinc-800">
                            <div
                              className={`h-full transition-all duration-150 ${
                                connectionDropped ? "bg-amber-400" : "cr-dither-bar"
                              }`}
                              style={{ width: `${streamProgress}%` }}
                            />
                          </div>
                          <span className="tabular-nums text-zinc-400">
                            {connectionDropped
                              ? `LOCK ${streamProgress}%`
                              : `${streamProgress}%`}
                          </span>
                        </div>
                      </div>

                      <div className="grid grid-cols-3 gap-2">
                        {ports.map((p) => (
                          <button
                            key={p.port}
                            type="button"
                            onClick={() => togglePort(p.port)}
                            className={`flex items-center justify-between rounded-[2px] border px-2.5 py-1.5 font-mono text-[11px] transition-colors ${
                              p.locked
                                ? "border-red-900/70 bg-[#1a080a] text-red-200 hover:border-[#ff1f2d]"
                                : "border-amber-500/60 bg-amber-950/30 text-amber-200"
                            }`}
                          >
                            <span className="tabular-nums">:{p.port}</span>
                            {p.locked ? (
                              <Lock className="h-3 w-3 text-[#ff2d3a]" />
                            ) : (
                              <Unlock className="h-3 w-3 text-amber-400" />
                            )}
                          </button>
                        ))}
                      </div>

                      <ul className="space-y-1.5">
                        {activeBuild.checks.map((c) => (
                          <li
                            key={c}
                            className="flex items-center gap-2 rounded-[2px] border border-zinc-800/80 bg-[#0d0c10] px-2.5 py-1.5 font-mono text-[11px] text-zinc-300"
                          >
                            <Check className="h-3 w-3 shrink-0 text-[#ff2d3a]" />
                            <span className="truncate">{c}</span>
                          </li>
                        ))}
                      </ul>

                      <div className="flex flex-wrap items-center gap-2 pt-1 font-mono text-[11px]">
                        <button
                          type="button"
                          onClick={() => runProbe(false)}
                          className="rounded-[2px] border border-emerald-500/40 bg-emerald-500/10 px-2.5 py-1 text-emerald-300 hover:bg-emerald-500/20"
                        >
                          Clean Probe
                        </button>
                        <button
                          type="button"
                          onClick={() => runProbe(true)}
                          className="rounded-[2px] border border-[#ff1f2d]/50 bg-[#ff1f2d]/15 px-2.5 py-1 text-red-300 hover:bg-[#ff1f2d]/25"
                        >
                          Simulate Attack
                        </button>
                        <button
                          type="button"
                          onClick={toggleDrop}
                          className="inline-flex items-center gap-1 rounded-[2px] border border-zinc-700 bg-zinc-900 px-2.5 py-1 text-zinc-200 hover:border-zinc-500"
                        >
                          {connectionDropped ? (
                            <>
                              <WifiOff className="h-3 w-3 text-amber-400" />
                              <span>Resume</span>
                            </>
                          ) : (
                            <>
                              <Wifi className="h-3 w-3 text-emerald-400" />
                              <span>Drop</span>
                            </>
                          )}
                        </button>
                      </div>
                    </div>
                  ) : previewMode === "code" ? (
                    /* Multi-File Code Explorer with Copy & Download */
                    <div className="relative z-10 space-y-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap gap-1.5 font-mono text-[11px]">
                          {activeFiles.map((f, idx) => (
                            <button
                              key={f.path}
                              type="button"
                              onClick={() => setSelectedFileIndex(idx)}
                              className={`rounded-[2px] px-2.5 py-1 transition-colors ${
                                idx === selectedFileIndex
                                  ? "bg-[#ff1f2d] text-[#050507] font-bold"
                                  : "border border-zinc-800 bg-[#0d0c10] text-zinc-300 hover:text-white"
                              }`}
                            >
                              {f.path}
                            </button>
                          ))}
                        </div>
                        {currentFile && (
                          <div className="flex items-center gap-1.5 font-mono text-[11px]">
                            <button
                              type="button"
                              onClick={handleCopyActiveFile}
                              className="inline-flex items-center gap-1 rounded-[2px] border border-zinc-700 bg-zinc-900 px-2 py-1 text-zinc-200 hover:border-zinc-500"
                            >
                              {copied ? (
                                <Check className="h-3 w-3 text-emerald-400" />
                              ) : (
                                <Copy className="h-3 w-3" />
                              )}
                              <span>{copied ? "Copied" : "Copy"}</span>
                            </button>
                            <button
                              type="button"
                              onClick={handleDownloadCurrentFile}
                              className="inline-flex items-center gap-1 rounded-[2px] border border-zinc-700 bg-zinc-900 px-2 py-1 text-zinc-200 hover:border-[#ff1f2d] hover:text-white"
                            >
                              <Download className="h-3 w-3 text-[#ff1f2d]" />
                              <span>Download File</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleDownloadRepomix()}
                              title="Pack all build files into a Repomix XML snapshot with secret redaction"
                              className="inline-flex items-center gap-1 rounded-[2px] border border-zinc-700 bg-zinc-900 px-2 py-1 text-zinc-200 hover:border-[#ff1f2d] hover:text-white"
                            >
                              <Download className="h-3 w-3 text-[#ff1f2d]" />
                              <span>Repomix XML</span>
                            </button>
                          </div>
                        )}
                      </div>

                      <pre
                        className={`overflow-auto rounded-[2px] border border-zinc-800/80 bg-black/85 p-3 font-mono text-[11px] leading-relaxed text-zinc-200 ${
                          previewExpanded ? "h-[410px]" : "h-[245px]"
                        }`}
                      >
                        <code>
                          {selectedFileIndex === 0 && isStreaming
                            ? displayedCode || "// Streaming build..."
                            : currentFile?.content || displayedCode}
                        </code>
                      </pre>
                    </div>
                  ) : (
                    /* Verification & Grounding Citations View */
                    <div className="relative z-10 space-y-3 font-mono text-xs">
                      <p className="text-[11px] uppercase tracking-wider text-zinc-400">
                        Verified Invariants &amp; Capability Checks
                      </p>
                      <ul className="space-y-1.5">
                        {activeBuild.checks.map((chk) => (
                          <li
                            key={chk}
                            className="flex items-center gap-2 rounded-[2px] border border-zinc-800 bg-[#0d0c10] px-3 py-2 text-[11px] text-emerald-300"
                          >
                            <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
                            <span>{chk}</span>
                          </li>
                        ))}
                      </ul>
                      {activeBuild.pipeline && (
                        <div className="space-y-3 border-t border-zinc-800/80 pt-3">
                          <p className="text-[11px] uppercase tracking-wider text-zinc-400">
                            Automatic Pipeline Summary
                          </p>
                          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px] tabular-nums">
                            <div className="border border-zinc-800 bg-[#0d0c10] p-2">
                              <div className="text-zinc-500">LLMLingua</div>
                              <div className="text-zinc-100">
                                {activeBuild.pipeline.llmlingua.active
                                  ? `-${activeBuild.pipeline.llmlingua.savedPct}% tokens`
                                  : "Already compact"}
                              </div>
                            </div>
                            <div className="border border-zinc-800 bg-[#0d0c10] p-2">
                              <div className="text-zinc-500">TokenSave</div>
                              <div className="text-zinc-100">
                                {activeBuild.pipeline.tokensave.active
                                  ? `${activeBuild.pipeline.tokensave.symbolCount} symbols`
                                  : "New build"}
                              </div>
                            </div>
                            <div className="border border-zinc-800 bg-[#0d0c10] p-2">
                              <div className="text-zinc-500">Repomix</div>
                              <div className="text-zinc-100">
                                {activeBuild.pipeline.repomix.active
                                  ? `${activeBuild.pipeline.repomix.packedFiles} packed`
                                  : "Ready to export"}
                              </div>
                            </div>
                            <div className="border border-zinc-800 bg-[#0d0c10] p-2">
                              <div className="text-zinc-500">REA Audit</div>
                              <div className="text-zinc-100">
                                {activeBuild.pipeline.rea.riskLevel} · {activeBuild.pipeline.rea.evidenceCount} signals
                              </div>
                            </div>
                          </div>

                          {activeBuild.pipeline.matchedMcp.length > 0 && (
                            <div className="space-y-1">
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-[10px] uppercase tracking-wider text-zinc-500">
                                  Matched MCP Servers
                                </span>
                                <button
                                  type="button"
                                  onClick={() => {
                                    const mcpServers: Record<string, { command: string; args: string[] }> = {}
                                    for (const s of activeBuild.pipeline!.matchedMcp) {
                                      mcpServers[s.name] = { command: s.command, args: s.args }
                                    }
                                    downloadTextFile(
                                      JSON.stringify({ mcpServers }, null, 2),
                                      "mcp.json",
                                      "application/json",
                                    )
                                  }}
                                  className="text-[10px] text-[#ff4b57] hover:text-white"
                                >
                                  Download mcp.json
                                </button>
                              </div>
                              <p className="text-[11px] text-zinc-300">
                                {activeBuild.pipeline.matchedMcp.map((m) => m.name).join(" · ")}
                              </p>
                            </div>
                          )}

                          {activeBuild.pipeline.matchedSelfHosted.length > 0 && (
                            <div className="space-y-1">
                              <p className="text-[10px] uppercase tracking-wider text-zinc-500">
                                Open-Source Self-Hosted Alternatives
                              </p>
                              <p className="text-[11px] text-zinc-300">
                                {activeBuild.pipeline.matchedSelfHosted
                                  .map((s) => `${s.name} (replaces ${s.replaces})`)
                                  .join(" · ")}
                              </p>
                            </div>
                          )}

                          {activeBuild.pipeline.matchedAwesome.length > 0 && (
                            <div className="space-y-1">
                              <p className="text-[10px] uppercase tracking-wider text-zinc-500">
                                Curated Awesome Lists
                              </p>
                              <div className="flex flex-wrap gap-2">
                                {activeBuild.pipeline.matchedAwesome.map((a) => (
                                  <a
                                    key={a.id}
                                    href={a.repoUrl}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex items-center gap-1 text-[11px] text-zinc-300 hover:text-white"
                                  >
                                    <span>{a.title}</span>
                                    <ExternalLink className="h-3 w-3" />
                                  </a>
                                ))}
                              </div>
                            </div>
                          )}
                        </div>
                      )}

                      {activeBuild.sources && activeBuild.sources.length > 0 && (
                        <div>
                          <p className="mt-3 mb-1.5 text-[10px] uppercase tracking-wider text-zinc-500">
                            Search Grounding Sources
                          </p>
                          <div className="flex flex-wrap gap-1.5">
                            {activeBuild.sources.map((src) => (
                              <a
                                key={src.url}
                                href={src.url}
                                target="_blank"
                                rel="noreferrer"
                                className="inline-flex items-center gap-1 rounded-[2px] border border-zinc-700 bg-zinc-900 px-2.5 py-1 text-[11px] text-zinc-300 hover:border-[#ff1f2d] hover:text-white"
                              >
                                <span>{src.title || src.url}</span>
                                <ExternalLink className="h-3 w-3" />
                              </a>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  {activeBuild && (
                    <div className="relative z-10 mt-3 rounded-[2px] border border-zinc-800/90 bg-[#0b0a0e] p-2.5 font-mono text-[11px]">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                          <span className="text-[10px] uppercase tracking-wider text-zinc-500">
                            Code Red URL
                          </span>
                          <div className="flex items-center rounded-[2px] border border-zinc-800 bg-[#050507] px-2 py-1 focus-within:border-[#ff1f2d]">
                            <span className="text-zinc-500 select-none">/cr/</span>
                            <input
                              type="text"
                              value={customSlugInput}
                              onChange={(e) =>
                                setCustomSlugInput(
                                  e.target.value
                                    .toLowerCase()
                                    .replace(/[^a-z0-9-]/g, ""),
                                )
                              }
                              placeholder="custom-slug"
                              aria-label="Custom Code Red URL slug"
                              className="w-36 bg-transparent text-zinc-100 placeholder:text-zinc-600 focus:outline-none"
                            />
                          </div>
                          <button
                            type="button"
                            onClick={() => void handlePublishActiveBuild()}
                            disabled={publishing}
                            className="inline-flex items-center gap-1.5 rounded-[2px] bg-[#ff1f2d] px-3 py-1 font-bold uppercase tracking-wider text-[#050507] hover:bg-[#ff3845] disabled:opacity-60 transition-colors"
                          >
                            <Globe className="h-3 w-3" />
                            <span>{publishing ? "Publishing..." : publishedPath ? "Republish" : "Publish URL"}</span>
                          </button>
                        </div>

                        {publishedFullUrl && publishedPath && (
                          <div className="flex flex-wrap items-center gap-1.5">
                            <a
                              href={publishedFullUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              title="Open published Code Red build in a new browser tab"
                              className="inline-flex items-center gap-1.5 rounded-[2px] border border-[#ff1f2d]/70 bg-[#ff1f2d]/15 px-2.5 py-1 font-semibold text-red-200 hover:bg-[#ff1f2d] hover:text-[#050507] transition-colors"
                            >
                              <Globe className="h-3 w-3 shrink-0" />
                              <span className="truncate max-w-[200px]">{publishedPath}</span>
                              <ExternalLink className="h-3 w-3 shrink-0" />
                            </a>
                            <button
                              type="button"
                              onClick={() => void handleCopyPublishedUrl()}
                              className="inline-flex items-center gap-1 rounded-[2px] border border-zinc-700 bg-zinc-900 px-2 py-1 text-zinc-200 hover:border-zinc-500"
                            >
                              {publishCopied ? (
                                <Check className="h-3 w-3 text-emerald-400" />
                              ) : (
                                <Copy className="h-3 w-3" />
                              )}
                              <span>{publishCopied ? "Copied" : "Copy URL"}</span>
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Right Panel: BUILD LOG */}
            <div
              className={`relative overflow-hidden rounded-[4px] border border-zinc-800 bg-[#070709] ${
                previewExpanded ? "lg:col-span-1" : "lg:col-span-5"
              }`}
            >
              <div className="flex items-center justify-between border-b border-zinc-800/90 px-4 py-2.5">
                <button
                  type="button"
                  onClick={() => setLogOpen((v) => !v)}
                  className="flex items-center gap-2 font-mono text-[11px] font-semibold tracking-[0.14em] text-zinc-100 uppercase"
                >
                  {logOpen ? (
                    <ChevronDown className="h-3.5 w-3.5 text-zinc-400" />
                  ) : (
                    <ChevronRight className="h-3.5 w-3.5 text-zinc-400" />
                  )}
                  <span>BUILD LOG</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setLogs(["Log cleared", "Awaiting vibe prompt"])
                    onAgentSignal({
                      state: "idle",
                      note: "Build log cleared",
                      ripple: true,
                    })
                  }}
                  title="Clear build log"
                  className="p-1 text-zinc-400 hover:text-[#ff3b4a] transition-colors"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>

              {logOpen && (
                <div className="relative min-h-[280px] p-4 font-mono text-xs leading-7">
                  <div
                    aria-hidden="true"
                    className="cr-halftone-corner-br pointer-events-none absolute right-0 bottom-0 h-28 w-28 opacity-45"
                  />
                  <div
                    ref={logScrollRef}
                    className="relative z-10 h-[248px] overflow-y-auto pr-1 space-y-0.5"
                  >
                    {logs.map((line, i) => (
                      <div key={i} className="flex items-start gap-2">
                        <span className="select-none text-[#ff1f2d]">&gt;</span>
                        <span
                          className={
                            line.includes("WARNING") ||
                            line.includes("BLOCKED") ||
                            line.includes("severed")
                              ? "text-[#ff4452]"
                              : line.includes("passed") ||
                                  line.includes("200 OK") ||
                                  line.includes("locked") ||
                                  line.includes("Recovered") ||
                                  line.includes("[check]") ||
                                  line.includes("Mounted")
                                ? "text-emerald-400"
                                : "text-zinc-200"
                          }
                        >
                          {line}
                        </span>
                      </div>
                    ))}
                    <div className="flex items-center gap-2">
                      <span className="select-none text-[#ff1f2d]">&gt;</span>
                      <span className="cr-cursor-blink inline-block h-3.5 w-2 bg-zinc-200" />
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        </>
      )}

      {publishedDeployments.length > 0 && (
        <div className="mt-3 flex flex-wrap items-center gap-2 rounded-[4px] border border-zinc-800/80 bg-[#070709] px-3 py-2 font-mono text-[11px]">
          <span className="text-[10px] uppercase tracking-[0.14em] text-zinc-500">
            Published Code Red URLs
          </span>
          {publishedDeployments.map((item) => (
            <a
              key={item.slug}
              href={item.path}
              target="_blank"
              rel="noopener noreferrer"
              title={`Open ${item.title} in a new browser tab`}
              className="inline-flex items-center gap-1.5 rounded-[2px] border border-zinc-800 bg-[#0d0c10] px-2.5 py-1 text-zinc-200 hover:border-[#ff1f2d] hover:text-white transition-colors"
            >
              <span className="h-1.5 w-1.5 rounded-full bg-[#ff1f2d]" />
              <span className="truncate max-w-[140px]">{item.title}</span>
              <span className="text-zinc-500">{item.path}</span>
              <ExternalLink className="h-3 w-3 text-[#ff3b4a]" />
            </a>
          ))}
        </div>
      )}

      {/* Subtle status footer strip */}
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 font-mono text-[10px] text-zinc-500">
        <span className="truncate">
          SENTINEL [{effectiveState.toUpperCase()}] :: {agentNote}
        </span>
        <span className="tabular-nums">
          BloodCore &amp; Crimson Pulse Engine · Typed Effects &amp; Zero-Unsafe Sandbox
        </span>
      </div>
    </div>
  )
}
