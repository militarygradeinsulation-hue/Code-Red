import * as React from "react"
import {
  Check,
  Copy,
  Download,
  ExternalLink,
  FileText,
  Globe,
  Layers,
  Minimize2,
  Plus,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldCheck,
  Wrench,
} from "lucide-react"
import {
  ARSENAL_TOOLS,
  AWESOME_LIST_CATALOG,
  MCP_SERVER_CATALOG,
  SELF_HOSTED_CATALOG,
  type AwesomeListEntry,
  type McpServerEntry,
  type SelfHostedAlternative,
} from "../data/arsenal"
import { copyToClipboard, downloadTextFile } from "../utils/download"
import type { AgentSignal } from "./CodeRedWorkspace"

interface ArsenalStudioProps {
  onAgentSignal: (signal: AgentSignal) => void
  onLog: (entry: string) => void
  onInjectPrompt: (text: string) => void
}

type ToolView = "pipeline" | "compress" | "markitdown" | "browser" | "rea" | "discover"

interface ToolkitStatus {
  llamaCpp: { configured: boolean; model: string | null }
  browserUseDaemon: { configured: boolean }
}

interface ReaResponse {
  targetName: string
  riskLevel: "clean" | "review" | "high"
  evidence: {
    routes: string[]
    endpoints: string[]
    imports: string[]
    storageKeys: string[]
    eventHandlers: string[]
    externalHosts: string[]
    scriptsCount: number
  }
  findings: Array<{
    kind: string
    severity: "info" | "review" | "high"
    summary: string
    evidence: string
  }>
  recoveredGraph: Array<{ from: string; to: string; relation: string }>
  limitations: string[]
  unknowns: string[]
  verifiedChecks: string[]
  snapshotTitle?: string
}

export function ArsenalStudio({
  onAgentSignal,
  onLog,
  onInjectPrompt,
}: ArsenalStudioProps) {
  const [view, setView] = React.useState<ToolView>("pipeline")
  const [status, setStatus] = React.useState<ToolkitStatus | null>(null)
  const [error, setError] = React.useState<string | null>(null)
  const [busy, setBusy] = React.useState(false)
  const [copiedId, setCopiedId] = React.useState<string | null>(null)

  // LLMLingua compressor
  const [compressInput, setCompressInput] = React.useState(
    "Could you please basically make sure that you build a very clean, really fast live security monitoring dashboard in order to inspect webhook payloads and block replay attacks with HMAC verification.",
  )
  const [compressResult, setCompressResult] = React.useState<{
    text: string
    originalTokensEst: number
    compressedTokensEst: number
    savedPct: number
  } | null>(null)

  // MarkItDown
  const [docName, setDocName] = React.useState("sample.html")
  const [docInput, setDocInput] = React.useState(
    "<h1>Security Policy</h1><p>All outbound calls must enforce HTTPS and block private CIDRs.</p><ul><li>Rotate keys every 90 days</li><li>Verify HMAC signatures</li></ul>",
  )
  const [docResult, setDocResult] = React.useState<{
    markdown: string
    formatDetected: string
    outputChars: number
  } | null>(null)
  const fileRef = React.useRef<HTMLInputElement | null>(null)

  // Browser Use
  const [browserUrl, setBrowserUrl] = React.useState("https://example.com")
  const [browserResult, setBrowserResult] = React.useState<{
    title: string
    finalUrl: string
    markdown: string
    usedDaemon: boolean
    interactiveElements: Array<{ tag: string; label: string; href?: string }>
  } | null>(null)

  // REA
  const [reaTarget, setReaTarget] = React.useState("artifact.js")
  const [reaCode, setReaCode] = React.useState(
    `import express from "express";\nconst app = express();\napp.post("/api/webhook", (req, res) => {\n  localStorage.getItem("session_id");\n  fetch("https://api.example.com/events");\n  res.json({ ok: true });\n});`,
  )
  const [reaUrl, setReaUrl] = React.useState("")
  const [reaResult, setReaResult] = React.useState<ReaResponse | null>(null)

  // Discovery (MCP / Self-Hosted / Awesome)
  const [discoverQuery, setDiscoverQuery] = React.useState("")
  const [matchedMcp, setMatchedMcp] = React.useState<McpServerEntry[]>(MCP_SERVER_CATALOG.slice(0, 6))
  const [matchedSelfHosted, setMatchedSelfHosted] = React.useState<SelfHostedAlternative[]>(
    SELF_HOSTED_CATALOG.slice(0, 6),
  )
  const [matchedAwesome, setMatchedAwesome] = React.useState<AwesomeListEntry[]>(
    AWESOME_LIST_CATALOG,
  )
  const [mcpConfigJson, setMcpConfigJson] = React.useState("")

  React.useEffect(() => {
    let active = true
    void fetch("/api/toolkit/status")
      .then((r) => (r.ok ? r.json() : null))
      .then((d: ToolkitStatus | null) => {
        if (active && d) setStatus(d)
      })
      .catch(() => {})
    return () => {
      active = false
    }
  }, [])

  const markCopied = async (id: string, value: string) => {
    if (await copyToClipboard(value)) {
      setCopiedId(id)
      window.setTimeout(() => setCopiedId(null), 1600)
    }
  }

  const runCompress = async () => {
    if (!compressInput.trim() || busy) return
    setBusy(true)
    setError(null)
    try {
      const res = await fetch("/api/toolkit/compress", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: compressInput }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`)
      setCompressResult(data)
      onLog(`LLMLingua compressed prompt (-${data.savedPct}% tokens)`)
    } catch (err) {
      setError(err instanceof Error ? err.message : "Compression failed")
    } finally {
      setBusy(false)
    }
  }

  const runMarkItDownText = async () => {
    if (!docInput.trim() || busy) return
    setBusy(true)
    setError(null)
    try {
      const res = await fetch("/api/toolkit/markitdown", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ fileName: docName || "input.txt", contentText: docInput }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`)
      setDocResult(data)
      onLog(`MarkItDown converted ${docName} (${data.formatDetected} -> markdown)`)
    } catch (err) {
      setError(err instanceof Error ? err.message : "Conversion failed")
    } finally {
      setBusy(false)
    }
  }

  const handleMarkItDownUpload = (file: File) => {
    const reader = new FileReader()
    reader.onload = async () => {
      const base64 = String(reader.result || "").split(",")[1] || ""
      setBusy(true)
      setError(null)
      setDocName(file.name)
      try {
        const res = await fetch("/api/toolkit/markitdown", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            fileName: file.name,
            mimeType: file.type,
            base64,
          }),
        })
        const data = await res.json()
        if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`)
        setDocResult(data)
        onLog(`MarkItDown converted ${file.name} (${data.outputChars} chars)`)
      } catch (err) {
        setError(err instanceof Error ? err.message : "File conversion failed")
      } finally {
        setBusy(false)
      }
    }
    reader.readAsDataURL(file)
  }

  const runBrowserSnapshot = async () => {
    if (!browserUrl.trim() || busy) return
    setBusy(true)
    setError(null)
    onAgentSignal({ state: "thinking", note: `Browser Use fetching ${browserUrl}` })
    try {
      const res = await fetch("/api/toolkit/browser-snapshot", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: browserUrl.trim() }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`)
      setBrowserResult(data)
      onLog(`Browser Use snapshot captured: ${data.title}`)
      onAgentSignal({ state: "idle", note: "Snapshot ready" })
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Snapshot failed"
      setError(msg)
      onAgentSignal({ state: "error", note: msg, durationMs: 2200 })
    } finally {
      setBusy(false)
    }
  }

  const runRea = async () => {
    if ((!reaCode.trim() && !reaUrl.trim()) || busy) return
    setBusy(true)
    setError(null)
    try {
      const res = await fetch("/api/toolkit/rea", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          targetName: reaTarget.trim() || "artifact",
          code: reaUrl.trim() ? undefined : reaCode,
          url: reaUrl.trim() || undefined,
        }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`)
      setReaResult(data)
      onLog(`REA analyzed ${data.targetName} (${data.findings.length} finding(s))`)
    } catch (err) {
      setError(err instanceof Error ? err.message : "REA analysis failed")
    } finally {
      setBusy(false)
    }
  }

  const runDiscover = async (q: string) => {
    setDiscoverQuery(q)
    try {
      const res = await fetch("/api/toolkit/discover", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ query: q }),
      })
      const data = await res.json()
      if (!res.ok) return
      if (!q.trim()) {
        setMatchedMcp(MCP_SERVER_CATALOG.slice(0, 6))
        setMatchedSelfHosted(SELF_HOSTED_CATALOG.slice(0, 6))
        setMatchedAwesome(AWESOME_LIST_CATALOG)
      } else {
        setMatchedMcp(data.matchedMcp || [])
        setMatchedSelfHosted(data.matchedSelfHosted || [])
        setMatchedAwesome(data.matchedAwesome || [])
      }
      setMcpConfigJson(data.mcpConfigJson || "")
    } catch {
      // Keep existing catalog results
    }
  }

  const views: Array<{ id: ToolView; label: string }> = [
    { id: "pipeline", label: "Auto Pipeline (11)" },
    { id: "compress", label: "LLMLingua" },
    { id: "markitdown", label: "MarkItDown" },
    { id: "browser", label: "Browser Use" },
    { id: "rea", label: "REA Audit" },
    { id: "discover", label: "MCP · Self-Hosted · Awesome" },
  ]

  return (
    <section className="mt-4 space-y-4 font-mono">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-800/80 pb-3">
        <div>
          <h2 className="text-sm font-bold tracking-[0.1em] text-white uppercase">
            Open-Source Arsenal
          </h2>
          <p className="mt-0.5 text-xs text-zinc-400">
            All 11 repositories integrated directly into Code Red&apos;s automatic build pipeline and interactive utilities.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
          {views.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setView(item.id)
                setError(null)
              }}
              className={`rounded-[2px] border px-2.5 py-1 transition-colors whitespace-nowrap shrink-0 ${
                view === item.id
                  ? "border-[#ff1f2d] bg-[#ff1f2d] text-[#050507] font-bold"
                  : "border-zinc-800 bg-[#0d0c10] text-zinc-300 hover:border-zinc-600 hover:text-white"
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      {error && (
        <div className="rounded-[3px] border border-[#ff1f2d]/60 bg-[#ff1f2d]/10 px-3.5 py-2 text-xs text-[#ff6b75]">
          {error}
        </div>
      )}

      {/* 1. Overview of All 11 Tools & How Code Red Uses Them Automatically */}
      {view === "pipeline" && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {ARSENAL_TOOLS.map((tool) => {
              const isExternalAdapter = tool.id === "llama-cpp" || tool.id === "browser-use"
              const adapterNote =
                tool.id === "llama-cpp"
                  ? status?.llamaCpp.configured
                    ? `Connected · ${status.llamaCpp.model || "local"}`
                    : "Optional · Set LLAMA_CPP_BASE_URL in server env"
                  : tool.id === "browser-use"
                    ? status?.browserUseDaemon.configured
                      ? "Daemon linked + Safe fetch active"
                      : "Safe fetch built in · Optional daemon env"
                    : tool.runtimeNote

              return (
                <article
                  key={tool.id}
                  className="flex flex-col justify-between rounded-[4px] border border-zinc-800/90 bg-[#070709] p-4"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2 text-[11px] text-zinc-500">
                      <span>
                        {tool.number}. {tool.stage} · {tool.mode}
                      </span>
                    </div>
                    <h3 className="mt-1.5 text-sm font-semibold text-white">
                      {tool.name}
                    </h3>
                    <p className="mt-0.5 text-[11px] text-[#ff4b57]">{tool.shortRole}</p>
                    <p className="mt-2 text-xs leading-relaxed text-zinc-300">
                      {tool.howCodeRedUsesIt}
                    </p>
                  </div>

                  <div className="mt-3 pt-2.5 border-t border-zinc-800/70 space-y-2">
                    <p
                      className={`text-[10px] ${
                        isExternalAdapter &&
                        ((tool.id === "llama-cpp" && !status?.llamaCpp.configured) ||
                          (tool.id === "browser-use" && !status?.browserUseDaemon.configured))
                          ? "text-zinc-400"
                          : "text-emerald-400"
                      }`}
                    >
                      {adapterNote}
                    </p>
                    <div className="flex items-center gap-3 text-[11px]">
                      <a
                        href={tool.githubUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-zinc-300 hover:text-white"
                      >
                        <span>GitHub</span>
                        <ExternalLink className="h-3 w-3" />
                      </a>
                      {tool.websiteUrl && (
                        <a
                          href={tool.websiteUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-zinc-400 hover:text-white"
                        >
                          <span>Website</span>
                          <ExternalLink className="h-3 w-3" />
                        </a>
                      )}
                    </div>
                  </div>
                </article>
              )
            })}
          </div>
        </div>
      )}

      {/* 2. LLMLingua Interactive Compressor */}
      {view === "compress" && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="rounded-[4px] border border-zinc-800 bg-[#070709] p-4 space-y-3">
            <div className="flex items-center gap-2 text-xs font-semibold text-white">
              <Minimize2 className="h-3.5 w-3.5 text-[#ff1f2d]" />
              <span>Input Prompt</span>
            </div>
            <textarea
              rows={7}
              value={compressInput}
              onChange={(e) => setCompressInput(e.target.value)}
              className="w-full rounded-[3px] border border-zinc-800 bg-[#050507] p-3 text-xs text-zinc-100 focus:border-[#ff1f2d] focus:outline-none"
            />
            <button
              type="button"
              onClick={() => void runCompress()}
              disabled={busy}
              className="inline-flex items-center gap-2 rounded-[3px] bg-[#ff1f2d] px-4 py-2 text-xs font-bold text-[#050507] hover:bg-[#ff3845] disabled:opacity-60"
            >
              {busy && <RefreshCw className="h-3.5 w-3.5 animate-spin" />}
              <span>Compress Prompt</span>
            </button>
          </div>

          <div className="rounded-[4px] border border-zinc-800 bg-[#070709] p-4 space-y-3">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="font-semibold text-white">Compressed Output</span>
              {compressResult && (
                <span className="tabular-nums text-emerald-400">
                  {compressResult.originalTokensEst} → {compressResult.compressedTokensEst} est. tokens (-{compressResult.savedPct}%)
                </span>
              )}
            </div>
            <pre className="min-h-[168px] whitespace-pre-wrap rounded-[3px] border border-zinc-800 bg-[#050507] p-3 text-xs text-zinc-200">
              {compressResult?.text || "Run Compress Prompt to inspect exact token savings."}
            </pre>
            {compressResult && (
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => onInjectPrompt(compressResult.text)}
                  className="inline-flex items-center gap-1.5 rounded-[3px] border border-[#ff1f2d]/70 bg-[#ff1f2d]/15 px-3 py-1.5 text-xs text-white hover:bg-[#ff1f2d] hover:text-[#050507]"
                >
                  <Plus className="h-3 w-3" />
                  <span>Use in Build Prompt</span>
                </button>
                <button
                  type="button"
                  onClick={() => void markCopied("cmp", compressResult.text)}
                  className="inline-flex items-center gap-1.5 rounded-[3px] border border-zinc-700 bg-zinc-900 px-3 py-1.5 text-xs text-zinc-200 hover:border-zinc-500"
                >
                  {copiedId === "cmp" ? <Check className="h-3 w-3 text-emerald-400" /> : <Copy className="h-3 w-3" />}
                  <span>{copiedId === "cmp" ? "Copied" : "Copy"}</span>
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* 3. MarkItDown Converter */}
      {view === "markitdown" && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="rounded-[4px] border border-zinc-800 bg-[#070709] p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-semibold text-white">
                <FileText className="h-3.5 w-3.5 text-[#ff1f2d]" />
                <span>Document Source</span>
              </div>
              <input
                ref={fileRef}
                type="file"
                accept=".html,.htm,.csv,.tsv,.json,.xml,.md,.txt,.docx,.xlsx,.pptx"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0]
                  if (file) handleMarkItDownUpload(file)
                  e.target.value = ""
                }}
              />
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                className="rounded-[2px] border border-zinc-700 bg-zinc-900 px-2.5 py-1 text-[11px] text-zinc-200 hover:border-[#ff1f2d]"
              >
                Upload File
              </button>
            </div>
            <input
              type="text"
              value={docName}
              onChange={(e) => setDocName(e.target.value)}
              placeholder="document.html"
              className="w-full rounded-[3px] border border-zinc-800 bg-[#050507] px-3 py-1.5 text-xs text-zinc-100 focus:border-[#ff1f2d] focus:outline-none"
            />
            <textarea
              rows={7}
              value={docInput}
              onChange={(e) => setDocInput(e.target.value)}
              className="w-full rounded-[3px] border border-zinc-800 bg-[#050507] p-3 text-xs text-zinc-100 focus:border-[#ff1f2d] focus:outline-none"
            />
            <button
              type="button"
              onClick={() => void runMarkItDownText()}
              disabled={busy}
              className="inline-flex items-center gap-2 rounded-[3px] bg-[#ff1f2d] px-4 py-2 text-xs font-bold text-[#050507] hover:bg-[#ff3845] disabled:opacity-60"
            >
              {busy && <RefreshCw className="h-3.5 w-3.5 animate-spin" />}
              <span>Convert to Markdown</span>
            </button>
          </div>

          <div className="rounded-[4px] border border-zinc-800 bg-[#070709] p-4 space-y-3">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="font-semibold text-white">Markdown Output</span>
              {docResult && (
                <span className="tabular-nums text-zinc-400">
                  {docResult.formatDetected} · {docResult.outputChars} chars
                </span>
              )}
            </div>
            <pre className="max-h-[260px] min-h-[195px] overflow-auto whitespace-pre-wrap rounded-[3px] border border-zinc-800 bg-[#050507] p-3 text-xs text-zinc-200">
              {docResult?.markdown || "Upload DOCX/XLSX/PPTX/HTML/CSV/JSON or paste source text to convert."}
            </pre>
            {docResult && (
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() =>
                    downloadTextFile(
                      docResult.markdown,
                      `${docName.replace(/\.[^.]+$/, "")}.md`,
                      "text/markdown;charset=utf-8",
                    )
                  }
                  className="inline-flex items-center gap-1.5 rounded-[3px] border border-zinc-700 bg-zinc-900 px-3 py-1.5 text-xs text-zinc-200 hover:border-[#ff1f2d]"
                >
                  <Download className="h-3 w-3 text-[#ff1f2d]" />
                  <span>Download .md</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onInjectPrompt(
                      `Use this specification to build an interactive app:\n${docResult.markdown.slice(0, 1800)}`,
                    )
                  }
                  className="inline-flex items-center gap-1.5 rounded-[3px] border border-[#ff1f2d]/70 bg-[#ff1f2d]/15 px-3 py-1.5 text-xs text-white hover:bg-[#ff1f2d] hover:text-[#050507]"
                >
                  <Plus className="h-3 w-3" />
                  <span>Add to Build Prompt</span>
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* 4. Browser Use URL Perception */}
      {view === "browser" && (
        <div className="rounded-[4px] border border-zinc-800 bg-[#070709] p-4 space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            <Globe className="h-4 w-4 text-[#ff1f2d] shrink-0" />
            <input
              type="url"
              value={browserUrl}
              onChange={(e) => setBrowserUrl(e.target.value)}
              placeholder="https://example.com"
              className="flex-1 min-w-[220px] rounded-[3px] border border-zinc-800 bg-[#050507] px-3 py-2 text-xs text-zinc-100 focus:border-[#ff1f2d] focus:outline-none"
            />
            <button
              type="button"
              onClick={() => void runBrowserSnapshot()}
              disabled={busy}
              className="inline-flex items-center gap-2 rounded-[3px] bg-[#ff1f2d] px-4 py-2 text-xs font-bold text-[#050507] hover:bg-[#ff3845] disabled:opacity-60"
            >
              {busy && <RefreshCw className="h-3.5 w-3.5 animate-spin" />}
              <span>Capture Snapshot</span>
            </button>
          </div>
          <p className="text-[11px] text-zinc-400">
            Code Red also detects public http(s) URLs inside your Build prompts automatically, blocking private or internal networks.
          </p>

          {browserResult && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
              <div className="lg:col-span-8 space-y-2">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-semibold text-white truncate">{browserResult.title}</span>
                  <span className="text-zinc-400 shrink-0">
                    {browserResult.usedDaemon ? "Browser Use Daemon" : "Safe Fetch + MarkItDown"}
                  </span>
                </div>
                <pre className="max-h-[280px] overflow-auto whitespace-pre-wrap rounded-[3px] border border-zinc-800 bg-[#050507] p-3 text-xs text-zinc-200">
                  {browserResult.markdown}
                </pre>
                <button
                  type="button"
                  onClick={() =>
                    onInjectPrompt(
                      `Build a modern dark interactive version inspired by ${browserResult.finalUrl} (${browserResult.title}).`,
                    )
                  }
                  className="inline-flex items-center gap-1.5 rounded-[3px] border border-[#ff1f2d]/70 bg-[#ff1f2d]/15 px-3 py-1.5 text-xs text-white hover:bg-[#ff1f2d] hover:text-[#050507]"
                >
                  <Plus className="h-3 w-3" />
                  <span>Add URL to Build Prompt</span>
                </button>
              </div>
              <div className="lg:col-span-4 space-y-2">
                <p className="text-xs font-semibold text-white">
                  Interactive Elements ({browserResult.interactiveElements.length})
                </p>
                <ul className="max-h-[280px] overflow-auto space-y-1.5 text-[11px]">
                  {browserResult.interactiveElements.length === 0 ? (
                    <li className="text-zinc-500">No links or buttons detected.</li>
                  ) : (
                    browserResult.interactiveElements.map((el, i) => (
                      <li
                        key={`${el.tag}-${i}`}
                        className="rounded-[2px] border border-zinc-800 bg-[#050507] px-2.5 py-1.5 text-zinc-300"
                      >
                        <span className="text-[#ff4b57]">&lt;{el.tag}&gt;</span> {el.label}
                      </li>
                    ))
                  )}
                </ul>
              </div>
            </div>
          )}
        </div>
      )}

      {/* 5. REA Evidence-First Static Reverse Engineering */}
      {view === "rea" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div className="lg:col-span-6 rounded-[4px] border border-zinc-800 bg-[#070709] p-4 space-y-3">
            <div className="flex items-center gap-2 text-xs font-semibold text-white">
              <Layers className="h-3.5 w-3.5 text-[#ff1f2d]" />
              <span>Analyze Code or Public URL</span>
            </div>
            <input
              type="text"
              value={reaTarget}
              onChange={(e) => setReaTarget(e.target.value)}
              placeholder="Target name (e.g., bundle.js)"
              className="w-full rounded-[3px] border border-zinc-800 bg-[#050507] px-3 py-1.5 text-xs text-zinc-100 focus:border-[#ff1f2d] focus:outline-none"
            />
            <input
              type="url"
              value={reaUrl}
              onChange={(e) => setReaUrl(e.target.value)}
              placeholder="Optional public URL (overrides code box)"
              className="w-full rounded-[3px] border border-zinc-800 bg-[#050507] px-3 py-1.5 text-xs text-zinc-100 focus:border-[#ff1f2d] focus:outline-none"
            />
            <textarea
              rows={7}
              value={reaCode}
              onChange={(e) => setReaCode(e.target.value)}
              className="w-full rounded-[3px] border border-zinc-800 bg-[#050507] p-3 text-xs text-zinc-100 focus:border-[#ff1f2d] focus:outline-none"
            />
            <button
              type="button"
              onClick={() => void runRea()}
              disabled={busy}
              className="inline-flex items-center gap-2 rounded-[3px] bg-[#ff1f2d] px-4 py-2 text-xs font-bold text-[#050507] hover:bg-[#ff3845] disabled:opacity-60"
            >
              {busy && <RefreshCw className="h-3.5 w-3.5 animate-spin" />}
              <span>Run Evidence Audit</span>
            </button>
          </div>

          <div className="lg:col-span-6 rounded-[4px] border border-zinc-800 bg-[#070709] p-4 space-y-3 text-xs">
            {!reaResult ? (
              <p className="text-zinc-400">
                REA separates verified static evidence (routes, endpoints, imports, storage keys, DOM sinks) from explicit limitations and unknowns.
              </p>
            ) : (
              <>
                <div className="flex items-center justify-between gap-2 border-b border-zinc-800 pb-2">
                  <span className="font-semibold text-white truncate">{reaResult.targetName}</span>
                  <span
                    className={`inline-flex items-center gap-1 shrink-0 ${
                      reaResult.riskLevel === "high"
                        ? "text-[#ff4b57]"
                        : reaResult.riskLevel === "review"
                          ? "text-amber-400"
                          : "text-emerald-400"
                    }`}
                  >
                    {reaResult.riskLevel === "clean" ? (
                      <ShieldCheck className="h-3.5 w-3.5" />
                    ) : (
                      <ShieldAlert className="h-3.5 w-3.5" />
                    )}
                    <span>Risk: {reaResult.riskLevel}</span>
                  </span>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px] tabular-nums">
                  <div className="border border-zinc-800 bg-[#050507] p-2">
                    <div className="text-zinc-500">Routes</div>
                    <div className="text-white font-semibold">{reaResult.evidence.routes.length}</div>
                  </div>
                  <div className="border border-zinc-800 bg-[#050507] p-2">
                    <div className="text-zinc-500">Endpoints</div>
                    <div className="text-white font-semibold">{reaResult.evidence.endpoints.length}</div>
                  </div>
                  <div className="border border-zinc-800 bg-[#050507] p-2">
                    <div className="text-zinc-500">Imports</div>
                    <div className="text-white font-semibold">{reaResult.evidence.imports.length}</div>
                  </div>
                  <div className="border border-zinc-800 bg-[#050507] p-2">
                    <div className="text-zinc-500">Storage</div>
                    <div className="text-white font-semibold">{reaResult.evidence.storageKeys.length}</div>
                  </div>
                </div>

                <div className="space-y-1.5 max-h-[140px] overflow-auto">
                  {reaResult.findings.map((f, i) => (
                    <div key={i} className="rounded-[2px] border border-zinc-800 bg-[#050507] p-2">
                      <p className={f.severity === "high" ? "text-[#ff4b57]" : f.severity === "review" ? "text-amber-300" : "text-zinc-200"}>
                        {f.summary}
                      </p>
                      <p className="mt-0.5 text-[10px] text-zinc-500 truncate">{f.evidence}</p>
                    </div>
                  ))}
                </div>

                <div className="border-t border-zinc-800 pt-2 text-[11px] text-zinc-400 space-y-1">
                  <p className="text-zinc-300 font-semibold">Unknowns &amp; Limitations</p>
                  {reaResult.unknowns.map((u, i) => (
                    <p key={`u-${i}`}>- {u}</p>
                  ))}
                  {reaResult.limitations.map((l, i) => (
                    <p key={`l-${i}`}>- {l}</p>
                  ))}
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* 6. Discovery: Awesome MCP Servers, Awesome Self-Hosted & Awesome Lists */}
      {view === "discover" && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex flex-1 min-w-[240px] items-center gap-2 rounded-[3px] border border-zinc-800 bg-[#070709] px-3 py-2 focus-within:border-[#ff1f2d]">
              <Search className="h-3.5 w-3.5 text-zinc-500" />
              <input
                type="text"
                value={discoverQuery}
                onChange={(e) => void runDiscover(e.target.value)}
                placeholder="Match by capability (e.g., auth, radar, browser, pdf, sql, local ai)..."
                className="w-full bg-transparent text-xs text-zinc-100 placeholder:text-zinc-500 focus:outline-none"
              />
            </div>
            {mcpConfigJson && (
              <button
                type="button"
                onClick={() => downloadTextFile(mcpConfigJson, "mcp.json", "application/json")}
                className="inline-flex items-center gap-1.5 rounded-[3px] border border-[#ff1f2d]/70 bg-[#ff1f2d]/15 px-3 py-2 text-xs text-white hover:bg-[#ff1f2d] hover:text-[#050507]"
              >
                <Download className="h-3.5 w-3.5" />
                <span>Download mcp.json</span>
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            <div className="rounded-[4px] border border-zinc-800 bg-[#070709] p-4 space-y-2.5">
              <div className="flex items-center gap-2 text-xs font-semibold text-white">
                <Wrench className="h-3.5 w-3.5 text-[#ff1f2d]" />
                <span>Awesome MCP Servers</span>
              </div>
              {matchedMcp.map((s) => (
                <div key={s.id} className="border-t border-zinc-800/70 pt-2.5 space-y-1">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-semibold text-zinc-100">{s.name}</span>
                    <span className="text-[10px] text-zinc-500">{s.category}</span>
                  </div>
                  <p className="text-[11px] text-zinc-400">{s.summary}</p>
                  <button
                    type="button"
                    onClick={() =>
                      onInjectPrompt(`Integrate with the ${s.name} MCP server contract (${s.summary}).`)
                    }
                    className="text-[11px] text-[#ff4b57] hover:text-white"
                  >
                    + Add to prompt
                  </button>
                </div>
              ))}
            </div>

            <div className="rounded-[4px] border border-zinc-800 bg-[#070709] p-4 space-y-2.5">
              <div className="flex items-center gap-2 text-xs font-semibold text-white">
                <ShieldCheck className="h-3.5 w-3.5 text-[#ff1f2d]" />
                <span>Awesome Self-Hosted</span>
              </div>
              {matchedSelfHosted.map((s) => (
                <div key={s.id} className="border-t border-zinc-800/70 pt-2.5 space-y-1">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-semibold text-zinc-100">{s.name}</span>
                    <span className="text-[10px] text-zinc-500">{s.license}</span>
                  </div>
                  <p className="text-[11px] text-zinc-400">
                    Replaces {s.replaces} · {s.summary}
                  </p>
                  <a
                    href={s.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-[11px] text-zinc-300 hover:text-white"
                  >
                    <span>Source</span>
                    <ExternalLink className="h-3 w-3" />
                  </a>
                </div>
              ))}
            </div>

            <div className="rounded-[4px] border border-zinc-800 bg-[#070709] p-4 space-y-2.5">
              <div className="flex items-center gap-2 text-xs font-semibold text-white">
                <Layers className="h-3.5 w-3.5 text-[#ff1f2d]" />
                <span>Awesome Curated Lists</span>
              </div>
              {matchedAwesome.map((a) => (
                <div key={a.id} className="border-t border-zinc-800/70 pt-2.5 space-y-1">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-semibold text-zinc-100">{a.title}</span>
                    <span className="text-[10px] text-zinc-500">{a.category}</span>
                  </div>
                  <p className="text-[11px] text-zinc-400">{a.summary}</p>
                  <button
                    type="button"
                    onClick={() => onInjectPrompt(a.promptBoost)}
                    className="text-[11px] text-[#ff4b57] hover:text-white"
                  >
                    + Add best practices to prompt
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </section>
  )
}
