import * as React from "react"
import {
  Download,
  FileSearch,
  FileText,
  RefreshCw,
  Scale,
  Search,
  Upload,
} from "lucide-react"
import type { AgentSignal } from "./CodeRedWorkspace"
import { downloadTextFile, sanitizeFilename } from "../utils/download"

interface OracleMatchStudioProps {
  onAgentSignal: (signal: AgentSignal) => void
  onLog: (entry: string) => void
}

type SubTool = "oracle" | "vector" | "docs"

interface DecisionAnswers {
  is_critical?: { type: "noul"; noul: number; confidence: number }
  route_team?: {
    type: "choice"
    choice: string
    probabilities: Record<string, number>
    confidence: number
  }
  risk_score?: {
    type: "score"
    score: number
    legend: Record<string, string>
    probabilities: Record<string, number>
    confidence: number
  }
}

interface MatchItem {
  id: string
  title: string
  text: string
  tag?: string
  similarity?: number
}

interface DocReport {
  fileName: string
  title: string
  summary: string
  keyPoints: string[]
  entities: string[]
  answer: string
}

const DEFAULT_CORPUS: MatchItem[] = [
  {
    id: "zero-trust-jwt",
    title: "EdDSA Zero-Trust Session Middleware",
    tag: "Auth",
    text: "Enforces short-lived EdDSA signatures, anti-replay nonces, and automatic refresh rotation.",
  },
  {
    id: "hmac-webhook",
    title: "Constant-Time HMAC Webhook Shield",
    tag: "API",
    text: "Validates X-Signature headers with timingSafeEqual and rejects requests older than 300 seconds.",
  },
  {
    id: "ssrf-egress",
    title: "Private CIDR SSRF Egress Firewall",
    tag: "Network",
    text: "Blocks outbound fetch calls targeting localhost, link-local cloud metadata IPs, and RFC1918 subnets.",
  },
  {
    id: "csp-nonce",
    title: "Strict CSP Nonce & Frame Blocker",
    tag: "Browser",
    text: "Prevents XSS and clickjacking with per-request cryptographic nonces and frame-ancestors none.",
  },
  {
    id: "sliding-throttle",
    title: "Sliding-Window Edge Rate Limiter",
    tag: "Edge",
    text: "Caps abusive bursts per /24 subnet using non-blocking sliding timestamp buckets.",
  },
]

export function OracleMatchStudio({ onAgentSignal, onLog }: OracleMatchStudioProps) {
  const [subTool, setSubTool] = React.useState<SubTool>("oracle")

  // Sovereign Oracle (Decisions API)
  const [oracleInput, setOracleInput] = React.useState(
    "Production webhook endpoint accepted an unsigned payload from 169.254.169.254 and leaked internal metadata headers in HTTP 500 trace.",
  )
  const [oracleLoading, setOracleLoading] = React.useState(false)
  const [oracleError, setOracleError] = React.useState<string | null>(null)
  const [oracleAnswers, setOracleAnswers] = React.useState<DecisionAnswers | null>(null)

  // Vector Cipher (Embedding-2 Match)
  const [queryText, setQueryText] = React.useState(
    "Block attackers from hitting cloud metadata endpoints or internal private IP addresses",
  )
  const [corpus, setCorpus] = React.useState<MatchItem[]>(DEFAULT_CORPUS)
  const [newCandTitle, setNewCandTitle] = React.useState("")
  const [newCandText, setNewCandText] = React.useState("")
  const [vectorLoading, setVectorLoading] = React.useState(false)
  const [vectorError, setVectorError] = React.useState<string | null>(null)
  const [vectorDims, setVectorDims] = React.useState<number | null>(null)

  // Document Intelligence (.pdf, .docx, .xlsx, .pptx, .txt)
  const [docFile, setDocFile] = React.useState<{
    name: string
    mimeType: string
    base64: string
    sizeKb: number
  } | null>(null)
  const [docMode, setDocMode] = React.useState<"summary" | "extract" | "qa">("summary")
  const [docQuestion, setDocQuestion] = React.useState("")
  const [docLoading, setDocLoading] = React.useState(false)
  const [docError, setDocError] = React.useState<string | null>(null)
  const [docReport, setDocReport] = React.useState<DocReport | null>(null)

  const docInputRef = React.useRef<HTMLInputElement | null>(null)

  const runOracle = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!oracleInput.trim() || oracleLoading) return
    setOracleLoading(true)
    setOracleError(null)
    onLog("Evaluating calibrated triage with Sovereign Oracle...")
    onAgentSignal({ state: "analyse", note: "Sovereign Oracle scoring probabilities", ripple: true })

    try {
      const res = await fetch("/api/studio/decide", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          inputText: oracleInput.trim(),
          questions: [
            {
              id: "is_critical",
              type: "noul",
              instructions: "Does this input describe an active security vulnerability, outage, or data-leak risk?",
              trueDescription: "Security vulnerability, exploit, credential leak, or production outage.",
              falseDescription: "Routine request, feature idea, or low-risk cosmetic note.",
            },
            {
              id: "route_team",
              type: "choice",
              instructions: "Which Code Red team should handle this immediately?",
              options: {
                secops: "Incident response, SSRF, XSS, auth bypass, or breach containment.",
                platform: "Database, edge routing, rate limits, or infrastructure stability.",
                billing: "Pricing, invoices, seats, or subscription credits.",
                other: "General questions outside these operational teams.",
              },
            },
            {
              id: "risk_score",
              type: "score",
              instructions: "Rate the operational urgency and blast radius.",
              levels: [
                "Informational: no active impact",
                "Low: minor edge friction with workaround",
                "Elevated: degraded service or partial bypass",
                "Critical: immediate exploit or production breach risk",
              ],
            },
          ],
        }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`)
      setOracleAnswers(data.answers as DecisionAnswers)
      onLog("Sovereign Oracle returned calibrated probabilities")
      onAgentSignal({
        state: "speaking",
        note: "Oracle verdict complete",
        ripple: true,
        durationMs: 2000,
      })
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Oracle evaluation failed"
      setOracleError(msg)
      onLog(`WARNING: ${msg}`)
    } finally {
      setOracleLoading(false)
    }
  }

  const runVectorMatch = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!queryText.trim() || vectorLoading) return
    setVectorLoading(true)
    setVectorError(null)
    onLog("Embedding query & ranking corpus with Vector Cipher...")
    onAgentSignal({ state: "thinking", note: "Vector Cipher computing cosine match", ripple: true })

    try {
      const res = await fetch("/api/studio/embed-match", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          queryText: queryText.trim(),
          candidates: corpus.map(({ id, title, text, tag }) => ({ id, title, text, tag })),
        }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`)
      setCorpus(data.matches as MatchItem[])
      setVectorDims(data.dimensions || null)
      onLog(`Vector Cipher ranked ${data.matches?.length ?? 0} candidates (${data.dimensions}d)`)
      onAgentSignal({
        state: "speaking",
        note: "Semantic match ranking complete",
        ripple: true,
        durationMs: 2000,
      })
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Vector match failed"
      setVectorError(msg)
      onLog(`WARNING: ${msg}`)
    } finally {
      setVectorLoading(false)
    }
  }

  const handleAnalyzeDoc = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!docFile || docLoading) return
    setDocLoading(true)
    setDocError(null)
    onLog(`Analyzing ${docFile.name} via Crimson Pulse Doc Intel...`)
    onAgentSignal({ state: "analyse", note: `Scanning ${docFile.name}`, ripple: true })

    try {
      const res = await fetch("/api/studio/analyze-doc", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fileName: docFile.name,
          mimeType: docFile.mimeType,
          base64: docFile.base64,
          question: docQuestion.trim() || undefined,
          outputMode: docMode,
        }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`)
      setDocReport(data as DocReport)
      if (data.fallbackUsed) {
        onLog("Primary Doc Intel engine busy — completed via lower-tier fallback engine")
      }
      onLog(`Completed grounded analysis of ${docFile.name}`)
      onAgentSignal({
        state: "speaking",
        note: `Doc Intel ready: ${docFile.name}`,
        ripple: true,
        durationMs: 2200,
      })
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Document analysis failed"
      setDocError(msg)
      onLog(`WARNING: ${msg}`)
    } finally {
      setDocLoading(false)
    }
  }

  return (
    <div className="mt-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-[4px] border border-zinc-800 bg-[#070709] p-3">
        <div className="flex flex-wrap items-center gap-2 font-mono text-xs">
          <button
            type="button"
            onClick={() => setSubTool("oracle")}
            className={`inline-flex items-center gap-1.5 rounded-[3px] px-3 py-1.5 transition-colors ${
              subTool === "oracle"
                ? "bg-[#ff1f2d] text-[#050507] font-bold"
                : "border border-zinc-800 bg-[#0d0c10] text-zinc-300 hover:text-white"
            }`}
          >
            <Scale className="h-3.5 w-3.5" />
            <span>Sovereign Oracle (Sort &amp; Decide)</span>
          </button>
          <button
            type="button"
            onClick={() => setSubTool("vector")}
            className={`inline-flex items-center gap-1.5 rounded-[3px] px-3 py-1.5 transition-colors ${
              subTool === "vector"
                ? "bg-[#ff1f2d] text-[#050507] font-bold"
                : "border border-zinc-800 bg-[#0d0c10] text-zinc-300 hover:text-white"
            }`}
          >
            <Search className="h-3.5 w-3.5" />
            <span>Vector Cipher (Smart Match)</span>
          </button>
          <button
            type="button"
            onClick={() => setSubTool("docs")}
            className={`inline-flex items-center gap-1.5 rounded-[3px] px-3 py-1.5 transition-colors ${
              subTool === "docs"
                ? "bg-[#ff1f2d] text-[#050507] font-bold"
                : "border border-zinc-800 bg-[#0d0c10] text-zinc-300 hover:text-white"
            }`}
          >
            <FileSearch className="h-3.5 w-3.5" />
            <span>Doc Intel (PDF · DOCX · XLSX · PPTX)</span>
          </button>
        </div>

        <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-zinc-400">
          Engine:{" "}
          {subTool === "oracle"
            ? "Sovereign Oracle"
            : subTool === "vector"
              ? "Vector Cipher"
              : "Crimson Pulse"}
        </span>
      </div>

      {/* 1. Sovereign Oracle */}
      {subTool === "oracle" && (
        <div className="space-y-4">
          <form
            onSubmit={runOracle}
            className="rounded-[4px] border border-[#ff1f2d] bg-[#070709] p-4 space-y-3"
          >
            <label className="block font-mono text-[10px] uppercase tracking-[0.12em] text-zinc-400">
              Incident, Ticket, or Policy Input
            </label>
            <textarea
              rows={3}
              value={oracleInput}
              onChange={(e) => setOracleInput(e.target.value)}
              className="w-full resize-none rounded-[3px] border border-zinc-800 bg-[#050507] p-3 font-mono text-xs text-zinc-100 focus:border-[#ff1f2d] focus:outline-none"
            />
            <div className="flex items-center justify-between gap-2">
              <span className="font-mono text-[11px] text-zinc-500">
                Runs calibrated yes/no gate, team routing, and 4-level rubric simultaneously
              </span>
              <button
                type="submit"
                disabled={oracleLoading}
                className="inline-flex h-9 items-center gap-2 rounded-[3px] bg-[#ff1f2d] px-4 font-mono text-xs font-bold text-[#050507] hover:bg-[#ff3b4a] disabled:opacity-50"
              >
                {oracleLoading ? <RefreshCw className="h-3.5 w-3.5 animate-spin" /> : null}
                <span>SCORE &amp; DECIDE →</span>
              </button>
            </div>
          </form>

          {oracleError && (
            <div className="rounded-[4px] border border-[#ff1f2d]/60 bg-[#ff1f2d]/10 px-4 py-2.5 font-mono text-xs text-[#ff6b75]">
              {oracleError}
            </div>
          )}

          {oracleAnswers && (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 font-mono text-xs">
              {oracleAnswers.is_critical && (
                <div className="rounded-[4px] border border-zinc-800 bg-[#070709] p-4 space-y-2">
                  <span className="text-[10px] uppercase tracking-wider text-zinc-500">
                    Yes/No Gate · Security Alert
                  </span>
                  <div className="text-lg font-bold text-white">
                    {oracleAnswers.is_critical.noul >= 0.5 ? "CRITICAL YES" : "NO / ROUTINE"}
                  </div>
                  <div className="h-2 w-full bg-zinc-900 rounded-[2px] overflow-hidden">
                    <div
                      className="h-full bg-[#ff1f2d]"
                      style={{ width: `${Math.round(oracleAnswers.is_critical.noul * 100)}%` }}
                    />
                  </div>
                  <p className="text-[11px] text-zinc-400 tabular-nums">
                    P(yes) = {(oracleAnswers.is_critical.noul * 100).toFixed(1)}% · Confidence{" "}
                    {(oracleAnswers.is_critical.confidence * 100).toFixed(1)}%
                  </p>
                </div>
              )}

              {oracleAnswers.route_team && (
                <div className="rounded-[4px] border border-zinc-800 bg-[#070709] p-4 space-y-2">
                  <span className="text-[10px] uppercase tracking-wider text-zinc-500">
                    Choice · Team Routing
                  </span>
                  <div className="text-lg font-bold uppercase text-[#ff3b4a]">
                    {oracleAnswers.route_team.choice}
                  </div>
                  <div className="space-y-1">
                    {Object.entries(oracleAnswers.route_team.probabilities)
                      .sort(([, a], [, b]) => b - a)
                      .map(([k, v]) => (
                        <div key={k} className="flex items-center justify-between text-[11px]">
                          <span className="text-zinc-300">{k}</span>
                          <span className="tabular-nums text-zinc-400">
                            {(v * 100).toFixed(1)}%
                          </span>
                        </div>
                      ))}
                  </div>
                </div>
              )}

              {oracleAnswers.risk_score && (
                <div className="rounded-[4px] border border-zinc-800 bg-[#070709] p-4 space-y-2">
                  <span className="text-[10px] uppercase tracking-wider text-zinc-500">
                    Rubric · Expected Risk
                  </span>
                  <div className="text-lg font-bold text-white tabular-nums">
                    {oracleAnswers.risk_score.score.toFixed(2)} / 3.00
                  </div>
                  <div className="space-y-1">
                    {Object.entries(oracleAnswers.risk_score.probabilities).map(([idx, prob]) => (
                      <div key={idx} className="flex items-center justify-between gap-2 text-[11px]">
                        <span className="truncate text-zinc-400">
                          {oracleAnswers.risk_score?.legend?.[idx] || `Level ${idx}`}
                        </span>
                        <span className="shrink-0 tabular-nums text-zinc-300">
                          {(prob * 100).toFixed(0)}%
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* 2. Vector Cipher */}
      {subTool === "vector" && (
        <div className="space-y-4">
          <form
            onSubmit={runVectorMatch}
            className="rounded-[4px] border border-[#ff1f2d] bg-[#070709] p-4 space-y-3"
          >
            <label className="block font-mono text-[10px] uppercase tracking-[0.12em] text-zinc-400">
              Semantic Search Query
            </label>
            <div className="flex flex-wrap gap-2">
              <input
                type="text"
                value={queryText}
                onChange={(e) => setQueryText(e.target.value)}
                className="flex-1 min-w-[240px] rounded-[3px] border border-zinc-800 bg-[#050507] px-3 py-2 font-mono text-xs text-zinc-100 focus:border-[#ff1f2d] focus:outline-none"
              />
              <button
                type="submit"
                disabled={vectorLoading}
                className="inline-flex h-9 items-center gap-2 rounded-[3px] bg-[#ff1f2d] px-4 font-mono text-xs font-bold text-[#050507] hover:bg-[#ff3b4a] disabled:opacity-50"
              >
                {vectorLoading ? <RefreshCw className="h-3.5 w-3.5 animate-spin" /> : null}
                <span>RANK MATCHES →</span>
              </button>
            </div>
          </form>

          {vectorError && (
            <div className="rounded-[4px] border border-[#ff1f2d]/60 bg-[#ff1f2d]/10 px-4 py-2.5 font-mono text-xs text-[#ff6b75]">
              {vectorError}
            </div>
          )}

          <div className="rounded-[4px] border border-zinc-800 bg-[#070709] p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-[11px]">
              <span className="text-zinc-300 uppercase tracking-wider">
                Indexed Knowledge Snippets ({corpus.length})
                {vectorDims ? ` · ${vectorDims}-dim vectors` : ""}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {corpus.map((item) => (
                <div
                  key={item.id}
                  className="rounded-[3px] border border-zinc-800 bg-[#0b0a0e] p-3 font-mono text-xs space-y-1.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-white truncate">{item.title}</span>
                    {typeof item.similarity === "number" && (
                      <span className="shrink-0 rounded-[2px] bg-[#ff1f2d]/20 px-2 py-0.5 text-[10px] font-bold text-[#ff4452] tabular-nums">
                        {(item.similarity * 100).toFixed(1)}% match
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-zinc-400">{item.text}</p>
                </div>
              ))}
            </div>

            <div className="pt-2 border-t border-zinc-800/80 flex flex-wrap gap-2 font-mono text-xs">
              <input
                type="text"
                value={newCandTitle}
                onChange={(e) => setNewCandTitle(e.target.value)}
                placeholder="Add candidate title..."
                className="w-48 rounded-[3px] border border-zinc-800 bg-[#050507] px-2.5 py-1.5 text-zinc-100 focus:border-[#ff1f2d] focus:outline-none"
              />
              <input
                type="text"
                value={newCandText}
                onChange={(e) => setNewCandText(e.target.value)}
                placeholder="Add candidate text to match against..."
                className="flex-1 min-w-[200px] rounded-[3px] border border-zinc-800 bg-[#050507] px-2.5 py-1.5 text-zinc-100 focus:border-[#ff1f2d] focus:outline-none"
              />
              <button
                type="button"
                onClick={() => {
                  if (!newCandTitle.trim() || !newCandText.trim()) return
                  setCorpus((prev) => [
                    ...prev,
                    {
                      id: `cand-${Date.now()}`,
                      title: newCandTitle.trim(),
                      text: newCandText.trim(),
                      tag: "Custom",
                    },
                  ])
                  setNewCandTitle("")
                  setNewCandText("")
                }}
                className="rounded-[3px] border border-zinc-700 bg-zinc-900 px-3 py-1.5 text-zinc-200 hover:border-[#ff1f2d]"
              >
                + Add Item
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 3. Document Intel */}
      {subTool === "docs" && (
        <div className="space-y-4">
          <form
            onSubmit={handleAnalyzeDoc}
            className="rounded-[4px] border border-[#ff1f2d] bg-[#070709] p-4 space-y-3 font-mono text-xs"
          >
            <input
              ref={docInputRef}
              type="file"
              accept=".pdf,.docx,.xlsx,.pptx,.txt,.md,.csv,.json"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0]
                if (!file) return
                const reader = new FileReader()
                reader.onload = () => {
                  const base64 = String(reader.result || "").split(",")[1] || ""
                  setDocFile({
                    name: file.name,
                    mimeType: file.type || "application/octet-stream",
                    base64,
                    sizeKb: Math.max(1, Math.round(file.size / 1024)),
                  })
                }
                reader.readAsDataURL(file)
                e.target.value = ""
              }}
            />

            <div className="flex flex-wrap items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => docInputRef.current?.click()}
                className="inline-flex items-center gap-2 rounded-[3px] border border-dashed border-zinc-600 bg-[#0d0c10] px-4 py-2.5 text-zinc-100 hover:border-[#ff1f2d]"
              >
                <Upload className="h-4 w-4 text-[#ff1f2d]" />
                <span>
                  {docFile
                    ? `${docFile.name} (${docFile.sizeKb} KB)`
                    : "Upload .PDF, .DOCX, .XLSX, .PPTX, or .TXT"}
                </span>
              </button>

              <div className="flex items-center gap-2">
                <select
                  value={docMode}
                  onChange={(e) => setDocMode(e.target.value as "summary" | "extract" | "qa")}
                  className="h-9 rounded-[3px] border border-zinc-700 bg-[#0d0c10] px-2.5 text-zinc-100 focus:border-[#ff1f2d] focus:outline-none"
                >
                  <option value="summary">Executive Summary</option>
                  <option value="extract">Structured Extract</option>
                  <option value="qa">Grounded Q&amp;A</option>
                </select>
                <button
                  type="submit"
                  disabled={!docFile || docLoading}
                  className="inline-flex h-9 items-center gap-2 rounded-[3px] bg-[#ff1f2d] px-4 font-bold text-[#050507] hover:bg-[#ff3b4a] disabled:opacity-50"
                >
                  {docLoading ? <RefreshCw className="h-3.5 w-3.5 animate-spin" /> : null}
                  <span>ANALYZE DOC →</span>
                </button>
              </div>
            </div>

            <input
              type="text"
              value={docQuestion}
              onChange={(e) => setDocQuestion(e.target.value)}
              placeholder="Optional question or extraction focus (e.g. 'List all SLA penalties and renewal dates')..."
              className="w-full rounded-[3px] border border-zinc-800 bg-[#050507] px-3 py-2 text-zinc-100 placeholder:text-zinc-500 focus:border-[#ff1f2d] focus:outline-none"
            />
          </form>

          {docError && (
            <div className="rounded-[4px] border border-[#ff1f2d]/60 bg-[#ff1f2d]/10 px-4 py-2.5 font-mono text-xs text-[#ff6b75]">
              {docError}
            </div>
          )}

          {docReport && (
            <div className="rounded-[4px] border border-zinc-800 bg-[#070709] p-4 space-y-3 font-mono text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-800 pb-2.5">
                <div className="flex items-center gap-2">
                  <FileText className="h-4 w-4 text-[#ff1f2d]" />
                  <h3 className="font-semibold text-white">{docReport.title}</h3>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    downloadTextFile(
                      JSON.stringify(docReport, null, 2),
                      `${sanitizeFilename(docReport.fileName)}-intel.json`,
                      "application/json",
                    )
                  }
                  className="inline-flex items-center gap-1 rounded-[2px] border border-zinc-700 bg-zinc-900 px-2.5 py-1 text-[11px] text-zinc-200 hover:border-[#ff1f2d]"
                >
                  <Download className="h-3 w-3 text-[#ff1f2d]" />
                  <span>Export .JSON</span>
                </button>
              </div>
              <p className="text-zinc-200 leading-relaxed">{docReport.summary}</p>
              {docReport.answer && (
                <div className="rounded-[3px] border border-zinc-800 bg-[#0d0c10] p-3 text-zinc-100">
                  <span className="block text-[10px] uppercase text-[#ff3b4a] mb-1">
                    Grounded Findings
                  </span>
                  {docReport.answer}
                </div>
              )}
              {docReport.keyPoints.length > 0 && (
                <ul className="space-y-1 text-zinc-300">
                  {docReport.keyPoints.map((pt, i) => (
                    <li key={i}>• {pt}</li>
                  ))}
                </ul>
              )}
              {docReport.entities.length > 0 && (
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {docReport.entities.map((ent, i) => (
                    <span
                      key={i}
                      className="rounded-[2px] border border-zinc-800 bg-[#0d0c10] px-2 py-0.5 text-[10px] text-zinc-400"
                    >
                      {ent}
                    </span>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  )
}
