import dns from "node:dns/promises"
import net from "node:net"
import zlib from "node:zlib"
import {
  AWESOME_LIST_CATALOG,
  MCP_SERVER_CATALOG,
  SELF_HOSTED_CATALOG,
  type AwesomeListEntry,
  type McpServerEntry,
  type SelfHostedAlternative,
} from "./src/data/arsenal.ts"

export interface ToolkitFile {
  path: string
  language: string
  content: string
}

export interface CompressionResult {
  text: string
  originalChars: number
  compressedChars: number
  originalTokensEst: number
  compressedTokensEst: number
  savedPct: number
  applied: boolean
}

export interface SymbolGraphResult {
  summary: string
  indexedFiles: number
  symbolCount: number
  rawChars: number
  graphChars: number
}

export interface RepomixPackResult {
  format: "xml" | "markdown"
  output: string
  packedFiles: number
  totalChars: number
  estimatedTokens: number
  redactedSecrets: number
}

export interface MarkItDownResult {
  markdown: string
  formatDetected: string
  sourceName: string
  originalChars: number
  outputChars: number
}

export interface ReaFinding {
  kind: "sink" | "network" | "storage" | "auth" | "secret-pattern" | "script" | "info"
  severity: "info" | "review" | "high"
  summary: string
  evidence: string
  location?: string
}

export interface ReaAnalysisResult {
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
  findings: ReaFinding[]
  recoveredGraph: Array<{ from: string; to: string; relation: string }>
  limitations: string[]
  unknowns: string[]
  verifiedChecks: string[]
}

export interface BrowserSnapshot {
  url: string
  finalUrl: string
  title: string
  markdown: string
  usedDaemon: boolean
  interactiveElements: Array<{ tag: string; label: string; href?: string }>
  statusCode: number
  contentType: string
}

export function estimateTokens(text: string): number {
  if (!text) return 0
  return Math.max(1, Math.ceil(text.length / 4))
}

// ---------------------------------------------------------------------------
// 1. LLMLingua-inspired Prompt Compressor
// ---------------------------------------------------------------------------
const FILLER_PHRASES = [
  /\bplease\s+(?:kindly\s+)?/gi,
  /\bi\s+would\s+(?:really\s+)?like\s+(?:you\s+to\s+|for\s+you\s+to\s+)/gi,
  /\bcould\s+you\s+(?:please\s+)?/gi,
  /\bcan\s+you\s+(?:please\s+)?/gi,
  /\bi\s+want\s+you\s+to\s+/gi,
  /\bmake\s+sure\s+(?:that\s+)?you\s+/gi,
  /\bin\s+order\s+to\s+/gi,
  /\bfor\s+the\s+purpose\s+of\s+/gi,
  /\bas\s+a\s+matter\s+of\s+fact,?\s*/gi,
  /\bit\s+is\s+important\s+(?:to\s+note\s+)?that\s+/gi,
  /\bfeel\s+free\s+to\s+/gi,
  /\bbasically,?\s*/gi,
  /\bactually,?\s*/gi,
  /\bliterally\s+/gi,
  /\bvery\s+(?=[a-z])/gi,
  /\breally\s+(?=[a-z])/gi,
  /\bjust\s+(?=(?:add|build|create|make|show|use|include|keep|make|fix)\b)/gi,
]

export function compressPromptLLMLingua(raw: string): CompressionResult {
  const original = raw.trim()
  const originalChars = original.length
  const originalTokensEst = estimateTokens(original)

  if (originalChars < 48) {
    return {
      text: original,
      originalChars,
      compressedChars: originalChars,
      originalTokensEst,
      compressedTokensEst: originalTokensEst,
      savedPct: 0,
      applied: false,
    }
  }

  // Protect fenced code blocks, inline code, URLs, and quoted literals verbatim
  const protectedSlots: string[] = []
  const stash = (match: string) => {
    const token = `__CR_SLOT_${protectedSlots.length}__`
    protectedSlots.push(match)
    return token
  }

  let working = original
    .replace(/```[\s\S]*?```/g, stash)
    .replace(/`[^`\n]+`/g, stash)
    .replace(/https?:\/\/[^\s"'<>]+/g, stash)
    .replace(/"[^"\n]{2,200}"/g, stash)

  for (const re of FILLER_PHRASES) {
    working = working.replace(re, (m) =>
      /order to|purpose of/i.test(m) ? "to " : "",
    )
  }

  // Collapse repeated punctuation & whitespace while keeping line structure
  working = working
    .replace(/[ \t]{2,}/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .replace(/!{2,}/g, "!")
    .replace(/\?{2,}/g, "?")

  // Deduplicate exact repeated non-empty lines
  const seenLines = new Set<string>()
  const dedupedLines = working.split("\n").filter((line) => {
    const trimmed = line.trim()
    if (!trimmed) return true
    const key = trimmed.toLowerCase()
    if (seenLines.has(key)) return false
    seenLines.add(key)
    return true
  })

  let restored = dedupedLines.join("\n").trim()
  restored = restored.replace(/__CR_SLOT_(\d+)__/g, (_, i) => protectedSlots[Number(i)] ?? "")

  const compressedChars = restored.length
  const compressedTokensEst = estimateTokens(restored)
  const savedPct =
    originalChars > 0
      ? Math.max(0, Math.round(((originalChars - compressedChars) / originalChars) * 100))
      : 0

  const useCompressed = compressedChars > 0 && compressedChars < originalChars
  return {
    text: useCompressed ? restored : original,
    originalChars,
    compressedChars: useCompressed ? compressedChars : originalChars,
    originalTokensEst,
    compressedTokensEst: useCompressed ? compressedTokensEst : originalTokensEst,
    savedPct: useCompressed ? savedPct : 0,
    applied: useCompressed,
  }
}

// ---------------------------------------------------------------------------
// 2. Caveman-inspired Concise Output Directive
// ---------------------------------------------------------------------------
export const CAVEMAN_OUTPUT_DIRECTIVE = `CONCISE OUTPUT POLICY (Caveman mode):
- Drop filler greetings, hedging, apologies, and repetitive prose.
- Keep summaries, checks, and explanations crisp, direct, and technical (short active sentences).
- Keep ALL code, identifiers, file paths, commands, URLs, and error strings byte-for-byte intact.`

// ---------------------------------------------------------------------------
// 3. Repomix-inspired Codebase Packer with Secret Redaction
// ---------------------------------------------------------------------------
const SECRET_PATTERNS: Array<{ name: string; regex: RegExp }> = [
  { name: "OPENAI_KEY", regex: /\bsk-[A-Za-z0-9_-]{20,}\b/g },
  { name: "GOOGLE_API_KEY", regex: /\bAIza[0-9A-Za-z_-]{30,}\b/g },
  { name: "GITHUB_TOKEN", regex: /\b(?:ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9]{20,}\b/g },
  { name: "AWS_ACCESS_KEY", regex: /\bAKIA[0-9A-Z]{16}\b/g },
  { name: "SLACK_TOKEN", regex: /\bxox[baprs]-[0-9A-Za-z-]{10,}\b/g },
  { name: "PRIVATE_KEY", regex: /-----BEGIN [A-Z ]+ PRIVATE KEY-----[\s\S]*?-----END [A-Z ]+ PRIVATE KEY-----/g },
]

function redactSecrets(input: string): { text: string; count: number } {
  let count = 0
  let text = input
  for (const p of SECRET_PATTERNS) {
    text = text.replace(p.regex, () => {
      count += 1
      return `[REDACTED:${p.name}]`
    })
  }
  return { text, count }
}

function escapeXmlAttr(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
}

export function packFilesRepomix(
  files: ToolkitFile[],
  options?: { title?: string; format?: "xml" | "markdown"; maxCharsPerFile?: number },
): RepomixPackResult {
  const format = options?.format ?? "xml"
  const maxPerFile = options?.maxCharsPerFile ?? 12_000
  const safeFiles = files.filter((f) => f && typeof f.path === "string" && typeof f.content === "string")
  let redactedSecrets = 0

  const treeLines = safeFiles.map((f) => `  - ${f.path} (${f.language || "text"})`).join("\n")

  if (format === "markdown") {
    const sections = safeFiles.map((f) => {
      const cleaned = redactSecrets(f.content.slice(0, maxPerFile))
      redactedSecrets += cleaned.count
      const lang = (f.language || "").replace(/[^a-z0-9_-]/gi, "")
      return `## File: ${f.path}\n\`\`\`${lang}\n${cleaned.text}\n\`\`\``
    })
    const output = [
      `# Repomix Snapshot${options?.title ? ` — ${options.title}` : ""}`,
      `Packed Files: ${safeFiles.length}`,
      `## Directory Structure\n${treeLines}`,
      ...sections,
    ].join("\n\n")
    return {
      format,
      output,
      packedFiles: safeFiles.length,
      totalChars: output.length,
      estimatedTokens: estimateTokens(output),
      redactedSecrets,
    }
  }

  const fileBlocks = safeFiles.map((f) => {
    const cleaned = redactSecrets(f.content.slice(0, maxPerFile))
    redactedSecrets += cleaned.count
    const safeBody = cleaned.text.replace(/]]>/g, "]]]]><![CDATA[>")
    return `<file path="${escapeXmlAttr(f.path)}" language="${escapeXmlAttr(f.language || "text")}">\n<![CDATA[\n${safeBody}\n]]>\n</file>`
  })

  const output = [
    `<repomix_bundle title="${escapeXmlAttr(options?.title || "Code Red Project")}" files="${safeFiles.length}">`,
    `<file_summary>Packed by Code Red Repomix engine with automatic secret redaction (${redactedSecrets} redacted).</file_summary>`,
    `<directory_structure>\n${treeLines}\n</directory_structure>`,
    `<files>`,
    ...fileBlocks,
    `</files>`,
    `</repomix_bundle>`,
  ].join("\n")

  return {
    format,
    output,
    packedFiles: safeFiles.length,
    totalChars: output.length,
    estimatedTokens: estimateTokens(output),
    redactedSecrets,
  }
}

// ---------------------------------------------------------------------------
// 4. TokenSave-inspired Semantic Symbol Graph Indexer
// ---------------------------------------------------------------------------
export function buildTokenSaveGraph(files: ToolkitFile[]): SymbolGraphResult {
  const lines: string[] = []
  let rawChars = 0
  let symbolCount = 0

  for (const file of files.slice(0, 12)) {
    const content = file.content || ""
    rawChars += content.length
    const symbols: string[] = []
    const imports: string[] = []

    const exportRe = /export\s+(?:default\s+)?(?:async\s+)?(function|class|const|let|interface|type|enum)\s+([A-Za-z_][A-Za-z0-9_]*)/g
    let m: RegExpExecArray | null
    while ((m = exportRe.exec(content)) !== null) {
      symbols.push(`${m[1]} ${m[2]}`)
    }

    const fnRe = /(?:^|\n)\s*(?:async\s+)?function\s+([A-Za-z_][A-Za-z0-9_]*)\s*\(/g
    while ((m = fnRe.exec(content)) !== null) {
      const label = `fn ${m[1]}()`
      if (!symbols.some((s) => s.includes(m![1]))) symbols.push(label)
    }

    const idRe = /id=["']([A-Za-z][A-Za-z0-9_-]{1,36})["']/g
    const domIds = new Set<string>()
    while ((m = idRe.exec(content)) !== null && domIds.size < 10) {
      domIds.add(`#${m[1]}`)
    }

    const impRe = /import\s+(?:[^'"]+\s+from\s+)?['"]([^'"]+)['"]/g
    while ((m = impRe.exec(content)) !== null && imports.length < 8) {
      imports.push(m[1])
    }

    const routeRe = /\.(?:get|post|put|patch|delete)\(\s*['"](\/[^'"]+)['"]/g
    const routes: string[] = []
    while ((m = routeRe.exec(content)) !== null && routes.length < 8) {
      routes.push(m[1])
    }

    symbolCount += symbols.length + domIds.size + routes.length
    const parts = [`[${file.path}] (${content.length} chars)`]
    if (symbols.length) parts.push(`  symbols: ${symbols.slice(0, 14).join(", ")}`)
    if (domIds.size) parts.push(`  dom: ${Array.from(domIds).join(", ")}`)
    if (routes.length) parts.push(`  routes: ${routes.join(", ")}`)
    if (imports.length) parts.push(`  imports: ${imports.join(", ")}`)
    lines.push(parts.join("\n"))
  }

  const summary = lines.length
    ? `TOKENSAVE SYMBOL GRAPH (${files.length} files):\n${lines.join("\n")}`
    : ""

  return {
    summary,
    indexedFiles: files.length,
    symbolCount,
    rawChars,
    graphChars: summary.length,
  }
}

// ---------------------------------------------------------------------------
// 5. MarkItDown-inspired Universal Document-to-Markdown Converter
// ---------------------------------------------------------------------------
function decodeEntities(text: string): string {
  return text
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&#(\d+);/g, (_, n) => {
      const code = Number(n)
      return Number.isFinite(code) && code > 0 && code < 0x10ffff
        ? String.fromCodePoint(code)
        : ""
    })
}

export function htmlToMarkdown(html: string): string {
  let out = html
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/<script[\s\S]*?<\/script>/gi, "")
    .replace(/<style[\s\S]*?<\/style>/gi, "")
    .replace(/<noscript[\s\S]*?<\/noscript>/gi, "")
    .replace(/<svg[\s\S]*?<\/svg>/gi, "")
    .replace(/<head[\s\S]*?<\/head>/gi, "")

  // Headings
  out = out.replace(/<h([1-6])[^>]*>([\s\S]*?)<\/h\1>/gi, (_, lvl, inner) => {
    const clean = decodeEntities(inner.replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ").trim()
    return clean ? `\n\n${"#".repeat(Number(lvl))} ${clean}\n\n` : ""
  })

  // Code blocks
  out = out.replace(/<pre[^>]*>([\s\S]*?)<\/pre>/gi, (_, inner) => {
    const clean = decodeEntities(inner.replace(/<[^>]+>/g, "")).trim()
    return clean ? `\n\n\`\`\`\n${clean}\n\`\`\`\n\n` : ""
  })
  out = out.replace(/<code[^>]*>([\s\S]*?)<\/code>/gi, (_, inner) => {
    const clean = decodeEntities(inner.replace(/<[^>]+>/g, "")).trim()
    return clean ? `\`${clean}\`` : ""
  })

  // Links (only keep http/https/relative)
  out = out.replace(
    /<a\b[^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi,
    (_, href: string, inner: string) => {
      const label = decodeEntities(inner.replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ").trim()
      const safeHref = /^(?:https?:\/\/|\/|#)/i.test(href.trim()) ? href.trim() : ""
      if (!label) return ""
      return safeHref ? `[${label}](${safeHref})` : label
    },
  )

  // Lists & paragraphs
  out = out
    .replace(/<li[^>]*>([\s\S]*?)<\/li>/gi, (_, inner) => {
      const clean = decodeEntities(inner.replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ").trim()
      return clean ? `\n- ${clean}` : ""
    })
    .replace(/<tr[^>]*>([\s\S]*?)<\/tr>/gi, (_match: string, inner: string) => {
      const cells = Array.from(inner.matchAll(/<t[hd][^>]*>([\s\S]*?)<\/t[hd]>/gi)).map((c) =>
        decodeEntities((c[1] || "").replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ").trim(),
      )
      return cells.length ? `\n| ${cells.join(" | ")} |` : ""
    })
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(?:p|div|section|article|header|footer|main|aside|blockquote)>/gi, "\n\n")
    .replace(/<[^>]+>/g, " ")

  out = decodeEntities(out)
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n[ \t]+/g, "\n")
    .replace(/[ \t]{2,}/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim()

  return out
}

function csvToMarkdownTable(csvText: string): string {
  const rows = csvText
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .slice(0, 80)
  if (rows.length === 0) return ""
  const splitRow = (line: string) => {
    const delimiter = line.includes("\t") && !line.includes(",") ? "\t" : ","
    const cells: string[] = []
    let cur = ""
    let inQuotes = false
    for (let i = 0; i < line.length; i++) {
      const ch = line[i]
      if (ch === '"') {
        inQuotes = !inQuotes
      } else if (ch === delimiter && !inQuotes) {
        cells.push(cur.trim().replace(/\|/g, "\\|"))
        cur = ""
      } else {
        cur += ch
      }
    }
    cells.push(cur.trim().replace(/\|/g, "\\|"))
    return cells
  }
  const header = splitRow(rows[0])
  const sep = header.map(() => "---")
  const body = rows.slice(1).map((r) => `| ${splitRow(r).join(" | ")} |`)
  return [`| ${header.join(" | ")} |`, `| ${sep.join(" | ")} |`, ...body].join("\n")
}

function extractZipEntriesMarkdown(buffer: Buffer, fileName: string): string {
  const entries: Array<{ name: string; content: string }> = []
  let eocdOffset = -1
  for (let i = Math.max(0, buffer.length - 65558); i <= buffer.length - 22; i++) {
    if (buffer.readUInt32LE(i) === 0x06054b50) eocdOffset = i
  }
  if (eocdOffset === -1) return ""

  const cdOffset = buffer.readUInt32LE(eocdOffset + 16)
  const totalEntries = buffer.readUInt16LE(eocdOffset + 10)
  let ptr = cdOffset
  const lower = fileName.toLowerCase()

  for (let idx = 0; idx < totalEntries && ptr + 46 <= buffer.length; idx++) {
    if (buffer.readUInt32LE(ptr) !== 0x02014b50) break
    const method = buffer.readUInt16LE(ptr + 10)
    const compSize = buffer.readUInt32LE(ptr + 20)
    const nameLen = buffer.readUInt16LE(ptr + 28)
    const extraLen = buffer.readUInt16LE(ptr + 30)
    const commentLen = buffer.readUInt16LE(ptr + 32)
    const localOffset = buffer.readUInt32LE(ptr + 42)
    const name = buffer.subarray(ptr + 46, ptr + 46 + nameLen).toString("utf8")
    ptr += 46 + nameLen + extraLen + commentLen

    if (!name.endsWith(".xml") || localOffset + 30 > buffer.length) continue
    if (buffer.readUInt32LE(localOffset) !== 0x04034b50) continue

    const isRelevant = lower.endsWith(".docx")
      ? name.startsWith("word/document") || name.startsWith("word/header") || name.startsWith("word/footer")
      : lower.endsWith(".xlsx")
        ? name.startsWith("xl/sharedStrings") || name.startsWith("xl/worksheets/sheet")
        : lower.endsWith(".pptx")
          ? name.startsWith("ppt/slides/slide")
          : true
    if (!isRelevant) continue

    const localNameLen = buffer.readUInt16LE(localOffset + 26)
    const localExtraLen = buffer.readUInt16LE(localOffset + 28)
    const start = localOffset + 30 + localNameLen + localExtraLen
    const slice = buffer.subarray(start, start + compSize)
    try {
      const raw =
        method === 0 ? slice : method === 8 ? zlib.inflateRawSync(slice) : null
      if (!raw) continue
      const xml = raw.toString("utf8")
      const clean = decodeEntities(
        xml
          .replace(/<\/(w:p|a:p|row|tr|t|si)>/g, "\n")
          .replace(/<[^>]+>/g, " ")
          .replace(/[ \t]+/g, " ")
          .replace(/\n\s*\n+/g, "\n")
          .trim(),
      )
      if (clean) entries.push({ name, content: clean })
    } catch {
      // Skip malformed entry
    }
  }

  return entries
    .sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }))
    .map((e) => `## ${e.name}\n\n${e.content}`)
    .join("\n\n")
}

export function convertToMarkdownMarkItDown(params: {
  fileName: string
  mimeType?: string
  contentText?: string
  base64?: string
}): MarkItDownResult {
  const lower = params.fileName.toLowerCase()
  const mime = (params.mimeType || "").toLowerCase()
  const rawBytes = params.base64 ? Buffer.from(params.base64, "base64") : null
  const text = params.contentText ?? (rawBytes ? rawBytes.toString("utf8") : "")
  const originalChars = rawBytes ? rawBytes.length : text.length

  let markdown = ""
  let formatDetected = "text"

  if (lower.endsWith(".docx") || lower.endsWith(".xlsx") || lower.endsWith(".pptx")) {
    formatDetected = lower.split(".").pop() || "ooxml"
    markdown = rawBytes ? extractZipEntriesMarkdown(rawBytes, params.fileName) : text
  } else if (lower.endsWith(".html") || lower.endsWith(".htm") || mime.includes("text/html")) {
    formatDetected = "html"
    markdown = htmlToMarkdown(text)
  } else if (lower.endsWith(".csv") || lower.endsWith(".tsv") || mime.includes("csv")) {
    formatDetected = lower.endsWith(".tsv") ? "tsv" : "csv"
    markdown = csvToMarkdownTable(text)
  } else if (lower.endsWith(".json") || mime.includes("application/json")) {
    formatDetected = "json"
    try {
      const parsed = JSON.parse(text)
      markdown = `\`\`\`json\n${JSON.stringify(parsed, null, 2)}\n\`\`\``
    } catch {
      markdown = `\`\`\`json\n${text}\n\`\`\``
    }
  } else if (lower.endsWith(".xml") || mime.includes("xml")) {
    formatDetected = "xml"
    markdown = decodeEntities(text.replace(/<[^>]+>/g, " ").replace(/[ \t]+/g, " ").replace(/\n{3,}/g, "\n\n").trim())
  } else if (lower.endsWith(".md") || mime.includes("markdown")) {
    formatDetected = "markdown"
    markdown = text.trim()
  } else {
    formatDetected = "plain-text"
    markdown = text.trim()
  }

  const trimmed = `# ${params.fileName}\n\n${markdown}`.slice(0, 120_000)
  return {
    markdown: trimmed,
    formatDetected,
    sourceName: params.fileName,
    originalChars,
    outputChars: trimmed.length,
  }
}

// ---------------------------------------------------------------------------
// 6. REA-inspired Evidence-First Static Reverse Engineering Engine
// ---------------------------------------------------------------------------
export function analyzeCodeREA(
  content: string,
  targetName = "input-bundle",
): ReaAnalysisResult {
  const src = content.slice(0, 250_000)
  const findings: ReaFinding[] = []
  const routes = new Set<string>()
  const endpoints = new Set<string>()
  const imports = new Set<string>()
  const storageKeys = new Set<string>()
  const eventHandlers = new Set<string>()
  const externalHosts = new Set<string>()
  const recoveredGraph: Array<{ from: string; to: string; relation: string }> = []

  let m: RegExpExecArray | null

  // Imports & dependencies
  const impRe = /(?:import\s+(?:[^'"]+\s+from\s+)?|require\()\s*['"]([^'"]+)['"]/g
  while ((m = impRe.exec(src)) !== null && imports.size < 25) {
    imports.add(m[1])
    recoveredGraph.push({ from: targetName, to: m[1], relation: "imports" })
  }

  // Express / router routes
  const routeRe = /\.(?:get|post|put|patch|delete)\(\s*['"](\/[^'"]+)['"]/g
  while ((m = routeRe.exec(src)) !== null && routes.size < 25) {
    routes.add(m[1])
    recoveredGraph.push({ from: targetName, to: m[1], relation: "exposes-route" })
  }

  // Fetch / WebSocket / XMLHttpRequest endpoints
  const netRe = /(?:fetch|axios\.\w+|new\s+WebSocket)\(\s*['"`]([^'"`\s]+)['"`]/g
  while ((m = netRe.exec(src)) !== null && endpoints.size < 25) {
    endpoints.add(m[1])
    recoveredGraph.push({ from: targetName, to: m[1], relation: "calls-endpoint" })
  }

  // External hosts
  const hostRe = /https?:\/\/([a-zA-Z0-9.-]+(?::\d+)?)/g
  while ((m = hostRe.exec(src)) !== null && externalHosts.size < 20) {
    externalHosts.add(m[1].toLowerCase())
  }

  // Storage keys
  const storageRe = /(?:localStorage|sessionStorage)\.(?:getItem|setItem|removeItem)\(\s*['"`]([^'"`]+)['"`]/g
  while ((m = storageRe.exec(src)) !== null && storageKeys.size < 20) {
    storageKeys.add(m[1])
  }

  // Event listeners
  const evtRe = /addEventListener\(\s*['"]([a-zA-Z]+)['"]/g
  while ((m = evtRe.exec(src)) !== null && eventHandlers.size < 20) {
    eventHandlers.add(m[1])
  }

  // Script tags count
  const scriptsCount = (src.match(/<script\b/gi) || []).length

  // Security & DOM sink checks (evidence-first)
  const checkRules: Array<{
    regex: RegExp
    kind: ReaFinding["kind"]
    severity: ReaFinding["severity"]
    summary: string
  }> = [
    {
      regex: /\beval\s*\(|\bnew\s+Function\s*\(/g,
      kind: "sink",
      severity: "high",
      summary: "Dynamic code execution sink detected (eval / new Function).",
    },
    {
      regex: /\.innerHTML\s*=|\.outerHTML\s*=|document\.write\s*\(/g,
      kind: "sink",
      severity: "review",
      summary: "Raw HTML DOM sink detected; confirm inputs are escaped or static.",
    },
    {
      regex: /dangerouslySetInnerHTML/g,
      kind: "sink",
      severity: "review",
      summary: "React dangerouslySetInnerHTML usage detected; confirm sanitization.",
    },
    {
      regex: /\b(?:sk-[A-Za-z0-9_-]{20,}|AIza[0-9A-Za-z_-]{30,}|ghp_[A-Za-z0-9]{20,})\b/g,
      kind: "secret-pattern",
      severity: "high",
      summary: "Potential hardcoded secret/API key pattern detected.",
    },
    {
      regex: /crypto\.subtle|WebCrypto|timingSafeEqual|HMAC/gi,
      kind: "auth",
      severity: "info",
      summary: "Cryptographic primitive or constant-time check observed.",
    },
    {
      regex: /localStorage|sessionStorage|indexedDB/g,
      kind: "storage",
      severity: "info",
      summary: "Client-side persistence surface observed.",
    },
  ]

  for (const rule of checkRules) {
    const match = rule.regex.exec(src)
    if (match) {
      const start = Math.max(0, match.index - 24)
      const end = Math.min(src.length, match.index + match[0].length + 40)
      const snippet = src.slice(start, end).replace(/\s+/g, " ").trim()
      findings.push({
        kind: rule.kind,
        severity: rule.severity,
        summary: rule.summary,
        evidence: snippet,
      })
    }
  }

  const hasHigh = findings.some((f) => f.severity === "high")
  const hasReview = findings.some((f) => f.severity === "review")
  const riskLevel: ReaAnalysisResult["riskLevel"] = hasHigh
    ? "high"
    : hasReview
      ? "review"
      : "clean"

  const verifiedChecks: string[] = []
  if (!findings.some((f) => f.kind === "sink" && f.severity === "high")) {
    verifiedChecks.push("[REA] Zero eval() / new Function() execution sinks observed")
  } else {
    verifiedChecks.push("[REA] Flagged dynamic execution sink for manual review")
  }
  if (!findings.some((f) => f.kind === "secret-pattern")) {
    verifiedChecks.push("[REA] Zero hardcoded secret token patterns observed")
  }
  if (externalHosts.size === 0) {
    verifiedChecks.push("[REA] Self-contained artifact (0 external hosts referenced)")
  } else {
    verifiedChecks.push(`[REA] Observed ${externalHosts.size} external host reference(s)`)
  }
  if (eventHandlers.size > 0) {
    verifiedChecks.push(
      `[REA] Interactive surface mapped (${Array.from(eventHandlers).slice(0, 4).join(", ")})`,
    )
  }

  return {
    targetName,
    riskLevel,
    evidence: {
      routes: Array.from(routes),
      endpoints: Array.from(endpoints),
      imports: Array.from(imports),
      storageKeys: Array.from(storageKeys),
      eventHandlers: Array.from(eventHandlers),
      externalHosts: Array.from(externalHosts),
      scriptsCount,
    },
    findings,
    recoveredGraph: recoveredGraph.slice(0, 30),
    limitations: [
      "Static source inspection only; does not execute runtime payloads or decompile native binaries.",
      "Obfuscated or dynamically constructed URLs/calls may evade regex evidence recovery.",
    ],
    unknowns: [
      ...(externalHosts.size > 0
        ? ["Server-side behavior and headers of external hosts are unobserved."]
        : []),
      ...(scriptsCount > 0 && endpoints.size === 0
        ? ["Whether runtime scripts construct network requests dynamically is unknown."]
        : []),
      "Runtime auth enforcement outside the provided artifact cannot be verified statically.",
    ],
    verifiedChecks,
  }
}

// ---------------------------------------------------------------------------
// 7. Browser Use Safe URL Extractor (with strict SSRF protection) & Optional Daemon
// ---------------------------------------------------------------------------
function isPrivateOrBlockedIp(ip: string): boolean {
  if (net.isIPv4(ip)) {
    const parts = ip.split(".").map(Number)
    if (parts.length !== 4 || parts.some((n) => !Number.isFinite(n))) return true
    const [a, b] = parts
    if (a === 0 || a === 10 || a === 127) return true
    if (a === 169 && b === 254) return true
    if (a === 172 && b >= 16 && b <= 31) return true
    if (a === 192 && b === 168) return true
    if (a === 100 && b >= 64 && b <= 127) return true
    if (a >= 224) return true
    return false
  }
  if (net.isIPv6(ip)) {
    const lower = ip.toLowerCase()
    if (lower === "::1" || lower === "::") return true
    if (lower.startsWith("fc") || lower.startsWith("fd") || lower.startsWith("fe80:")) return true
    if (lower.startsWith("::ffff:")) {
      const mapped = lower.slice(7)
      return isPrivateOrBlockedIp(mapped)
    }
    return false
  }
  return true
}

export async function validateSafePublicUrl(rawUrl: string): Promise<URL> {
  const parsed = new URL(rawUrl.trim())
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    throw new Error("Only http:// and https:// public URLs are allowed.")
  }
  if (parsed.username || parsed.password) {
    throw new Error("Embedded URL credentials are not permitted.")
  }
  const host = parsed.hostname.toLowerCase()
  if (
    host === "localhost" ||
    host.endsWith(".localhost") ||
    host.endsWith(".local") ||
    host.endsWith(".internal") ||
    host === "metadata.google.internal"
  ) {
    throw new Error("Blocked private or internal hostname.")
  }
  if (net.isIP(host)) {
    if (isPrivateOrBlockedIp(host)) {
      throw new Error("Blocked private, loopback, or reserved IP address.")
    }
    return parsed
  }
  const lookups = await dns.lookup(host, { all: true, verbatim: true })
  if (lookups.length === 0) {
    throw new Error("Could not resolve target hostname.")
  }
  for (const addr of lookups) {
    if (isPrivateOrBlockedIp(addr.address)) {
      throw new Error("Target resolves to a restricted private network address.")
    }
  }
  return parsed
}

export async function fetchBrowserSnapshot(rawUrl: string): Promise<BrowserSnapshot> {
  const safeUrl = await validateSafePublicUrl(rawUrl)

  // Optional external Browser Use daemon integration (configured via server env)
  const daemonUrl = process.env.BROWSER_USE_API_URL?.trim()
  if (daemonUrl && /^https?:\/\//i.test(daemonUrl)) {
    try {
      const controller = new AbortController()
      const timer = setTimeout(() => controller.abort(), 12_000)
      const daemonRes = await fetch(`${daemonUrl.replace(/\/$/, "")}/snapshot`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: safeUrl.toString() }),
        signal: controller.signal,
      })
      clearTimeout(timer)
      if (daemonRes.ok) {
        const payload = (await daemonRes.json()) as {
          title?: string
          markdown?: string
          html?: string
          interactiveElements?: Array<{ tag: string; label: string; href?: string }>
        }
        const md = payload.markdown || (payload.html ? htmlToMarkdown(payload.html) : "")
        if (md) {
          return {
            url: safeUrl.toString(),
            finalUrl: safeUrl.toString(),
            title: payload.title || safeUrl.hostname,
            markdown: md.slice(0, 16_000),
            usedDaemon: true,
            interactiveElements: (payload.interactiveElements || []).slice(0, 20),
            statusCode: 200,
            contentType: "text/markdown",
          }
        }
      }
    } catch {
      // Fall through cleanly to built-in safe fetch + MarkItDown perception
    }
  }

  let currentUrl = safeUrl
  let response: Response | null = null
  for (let hop = 0; hop < 3; hop++) {
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), 10_000)
    try {
      response = await fetch(currentUrl.toString(), {
        redirect: "manual",
        signal: controller.signal,
        headers: {
          "User-Agent": "CodeRed-BrowserUse-Adapter/1.0",
          Accept: "text/html,text/plain,application/json,text/markdown;q=0.9",
        },
      })
    } finally {
      clearTimeout(timer)
    }

    if (response.status >= 300 && response.status < 400) {
      const loc = response.headers.get("location")
      if (!loc) break
      const next = new URL(loc, currentUrl)
      currentUrl = await validateSafePublicUrl(next.toString())
      continue
    }
    break
  }

  if (!response) {
    throw new Error("No response received from target URL.")
  }

  const contentType = response.headers.get("content-type") || "text/plain"
  const rawBuffer = Buffer.from(await response.arrayBuffer())
  const capped = rawBuffer.subarray(0, 512_000).toString("utf8")

  const titleMatch = capped.match(/<title[^>]*>([\s\S]*?)<\/title>/i)
  const title = titleMatch
    ? decodeEntities(titleMatch[1].replace(/\s+/g, " ").trim())
    : currentUrl.hostname

  const interactiveElements: Array<{ tag: string; label: string; href?: string }> = []
  const linkRe = /<a\b[^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi
  let lm: RegExpExecArray | null
  while ((lm = linkRe.exec(capped)) !== null && interactiveElements.length < 14) {
    const label = decodeEntities(lm[2].replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ").trim()
    if (label && label.length <= 60) {
      interactiveElements.push({
        tag: "a",
        label,
        href: /^https?:\/\//i.test(lm[1]) ? lm[1] : undefined,
      })
    }
  }
  const btnRe = /<button\b[^>]*>([\s\S]*?)<\/button>/gi
  let bm: RegExpExecArray | null
  while ((bm = btnRe.exec(capped)) !== null && interactiveElements.length < 20) {
    const label = decodeEntities(bm[1].replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ").trim()
    if (label && label.length <= 48) {
      interactiveElements.push({ tag: "button", label })
    }
  }

  const markdown = contentType.toLowerCase().includes("html")
    ? htmlToMarkdown(capped)
    : capped

  return {
    url: safeUrl.toString(),
    finalUrl: currentUrl.toString(),
    title,
    markdown: markdown.slice(0, 14_000),
    usedDaemon: false,
    interactiveElements,
    statusCode: response.status,
    contentType,
  }
}

export function extractUrlsFromPrompt(prompt: string): string[] {
  const matches = prompt.match(/https?:\/\/[^\s"'<>)\]]+/gi) || []
  return Array.from(new Set(matches.map((u) => u.replace(/[.,;]+$/, "")))).slice(0, 2)
}

// ---------------------------------------------------------------------------
// 8. llama.cpp Local OpenAI-Compatible Inference Router
// ---------------------------------------------------------------------------
export function getLlamaCppConfig(): { configured: boolean; baseUrl: string; model: string } {
  const raw = process.env.LLAMA_CPP_BASE_URL?.trim() || ""
  const valid = Boolean(raw && /^https?:\/\//i.test(raw))
  return {
    configured: valid,
    baseUrl: valid ? raw.replace(/\/$/, "") : "",
    model: process.env.LLAMA_CPP_MODEL?.trim() || "local-model",
  }
}

export async function callLlamaCppChat(params: {
  systemInstruction: string
  userPrompt: string
  jsonMode?: boolean
}): Promise<{ text: string; model: string } | null> {
  const cfg = getLlamaCppConfig()
  if (!cfg.configured) return null

  const endpoint = cfg.baseUrl.endsWith("/v1")
    ? `${cfg.baseUrl}/chat/completions`
    : `${cfg.baseUrl}/v1/chat/completions`

  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 30_000)
  try {
    const res = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      signal: controller.signal,
      body: JSON.stringify({
        model: cfg.model,
        messages: [
          { role: "system", content: params.systemInstruction },
          { role: "user", content: params.userPrompt },
        ],
        temperature: 0.4,
        ...(params.jsonMode ? { response_format: { type: "json_object" } } : {}),
      }),
    })
    if (!res.ok) return null
    const data = (await res.json()) as {
      model?: string
      choices?: Array<{ message?: { content?: string } }>
    }
    const text = data.choices?.[0]?.message?.content?.trim()
    if (!text) return null
    return { text, model: data.model || cfg.model }
  } catch {
    return null
  } finally {
    clearTimeout(timer)
  }
}

// ---------------------------------------------------------------------------
// 9, 10, 11. Automatic Catalog Matchers (Awesome MCP, Self-Hosted, Awesome)
// ---------------------------------------------------------------------------
function scoreByKeywords(queryLower: string, keywords: string[]): number {
  let score = 0
  for (const kw of keywords) {
    if (queryLower.includes(kw.toLowerCase())) {
      score += kw.includes("-") || kw.length >= 6 ? 2 : 1
    }
  }
  return score
}

export function matchCatalogsForPrompt(prompt: string): {
  matchedMcp: McpServerEntry[]
  matchedSelfHosted: SelfHostedAlternative[]
  matchedAwesome: AwesomeListEntry[]
} {
  const q = prompt.toLowerCase()

  const matchedMcp = MCP_SERVER_CATALOG.map((item) => ({
    item,
    score: scoreByKeywords(q, item.keywords),
  }))
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 4)
    .map((x) => x.item)

  const matchedSelfHosted = SELF_HOSTED_CATALOG.map((item) => ({
    item,
    score: scoreByKeywords(q, item.keywords),
  }))
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 3)
    .map((x) => x.item)

  const matchedAwesome = AWESOME_LIST_CATALOG.map((item) => ({
    item,
    score: scoreByKeywords(q, item.keywords),
  }))
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 3)
    .map((x) => x.item)

  return {
    matchedMcp: matchedMcp.length > 0 ? matchedMcp : MCP_SERVER_CATALOG.slice(0, 2),
    matchedSelfHosted,
    matchedAwesome: matchedAwesome.length > 0 ? matchedAwesome : [AWESOME_LIST_CATALOG[0]],
  }
}

export function buildMcpConfigJson(servers: McpServerEntry[]): string {
  const mcpServers: Record<string, { command: string; args: string[]; env?: Record<string, string> }> = {}
  for (const s of servers) {
    mcpServers[s.name] = {
      command: s.command,
      args: s.args,
      ...(s.envKeys?.length
        ? { env: Object.fromEntries(s.envKeys.map((k) => [k, `\${${k}}`])) }
        : {}),
    }
  }
  return JSON.stringify({ mcpServers }, null, 2)
}
