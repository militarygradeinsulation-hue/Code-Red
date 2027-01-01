import "dotenv/config"
import express from "express"
import crypto from "node:crypto"
import fs from "node:fs"
import http from "node:http"
import path from "node:path"
import { fileURLToPath } from "node:url"
import zlib from "node:zlib"
import {
  GoogleGenAI,
  Modality,
  type LiveServerMessage,
} from "@google/genai"
import { WebSocketServer, type WebSocket } from "ws"
import { z } from "zod"
import {
  CAVEMAN_OUTPUT_DIRECTIVE,
  analyzeCodeREA,
  buildMcpConfigJson,
  buildTokenSaveGraph,
  callLlamaCppChat,
  compressPromptLLMLingua,
  convertToMarkdownMarkItDown,
  extractUrlsFromPrompt,
  fetchBrowserSnapshot,
  getLlamaCppConfig,
  matchCatalogsForPrompt,
  packFilesRepomix,
} from "./server-toolkit.ts"

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)

const ALIAS_TO_FREE_TEXT: Record<string, string> = {
  "cr-bloodcore-r4": "gemini-4-hydrogen",
  "cr-crimson-pulse": "gemini-helium",
  "cr-silent-byte": "gemini-3.5-flash-lite",
  "gemini-4-hydrogen": "gemini-4-hydrogen",
  "gemini-helium": "gemini-helium",
  "gemini-3.5-flash-lite": "gemini-3.5-flash-lite",
}

const FREE_TO_ALIAS: Record<string, string> = {
  "gemini-4-hydrogen": "cr-bloodcore-r4",
  "gemini-helium": "cr-crimson-pulse",
  "gemini-3.5-flash-lite": "cr-silent-byte",
}

const FREE_TTS_MODELS = new Set([
  "gemini-3.8-flash-lite-tts",
  "gemini-3.8-flash-tts",
])

let sharedAi: GoogleGenAI | null = null
let sharedV1BetaAi: GoogleGenAI | null = null

function getApiKey(): string {
  const key = process.env.GEMINI_API_KEY?.trim()
  if (!key) {
    const err = new Error(
      "API key is not configured in Settings > Secrets. Please add a valid key.",
    ) as Error & { status?: number }
    err.status = 503
    throw err
  }
  return key
}

function getAi(): GoogleGenAI {
  const apiKey = getApiKey()
  if (!sharedAi) {
    sharedAi = new GoogleGenAI({
      apiKey,
      httpOptions: {
        timeout: 120_000,
        headers: { "User-Agent": "aistudio-build" },
      },
    })
  }
  return sharedAi
}

function getBetaAi(): GoogleGenAI {
  const apiKey = getApiKey()
  if (!sharedV1BetaAi) {
    sharedV1BetaAi = new GoogleGenAI({
      apiKey,
      apiVersion: "v1beta",
      httpOptions: {
        timeout: 120_000,
        headers: { "User-Agent": "aistudio-build" },
      },
    })
  }
  return sharedV1BetaAi
}

function resolveFreeTextModel(model?: string): string {
  if (model && ALIAS_TO_FREE_TEXT[model]) return ALIAS_TO_FREE_TEXT[model]
  return "gemini-helium"
}

function toCodeRedAlias(upstreamModel: string): string {
  return FREE_TO_ALIAS[upstreamModel] ?? "cr-crimson-pulse"
}

const MODEL_FALLBACK_ORDER: Record<string, string[]> = {
  "gemini-4-hydrogen": ["gemini-4-hydrogen", "gemini-helium", "gemini-3.5-flash-lite"],
  "gemini-helium": ["gemini-helium", "gemini-3.5-flash-lite"],
  "gemini-3.5-flash-lite": ["gemini-3.5-flash-lite", "gemini-helium"],
}

function getFallbackChain(primaryModel: string): string[] {
  return MODEL_FALLBACK_ORDER[primaryModel] ?? [primaryModel, "gemini-helium", "gemini-3.5-flash-lite"]
}

function normalizeThinkingLevel(
  model: string,
  requested?: string,
): "minimal" | "low" | "medium" | "high" | undefined {
  if (!requested) return undefined
  if (model === "gemini-3.5-flash-lite") {
    return "minimal"
  }
  if (requested === "minimal" && model === "gemini-4-hydrogen") {
    return "low"
  }
  if (
    requested === "minimal" ||
    requested === "low" ||
    requested === "medium" ||
    requested === "high"
  ) {
    return requested
  }
  return undefined
}

function sanitizeModelNamesInMessage(msg: string): string {
  return msg
    .replace(/models\/gemini-4-hydrogen|gemini-4-hydrogen/gi, "BloodCore R4")
    .replace(/models\/gemini-helium|gemini-helium/gi, "Crimson Pulse")
    .replace(/models\/gemini-3\.5-flash-lite|gemini-3\.5-flash-lite/gi, "Silent Byte")
    .replace(/models\/gemini-3\.8-flash(?:-lite)?-tts|gemini-3\.8-flash(?:-lite)?-tts/gi, "Vox Synth")
    .replace(/models\/gemini-3\.5-transcribe(?:-live)?|gemini-3\.5-transcribe(?:-live)?/gi, "TapWire STT")
    .replace(/models\/gemini-decision-[12]|gemini-decision-[12]/gi, "Sovereign Oracle")
    .replace(/models\/gemini-embedding-2|gemini-embedding-2/gi, "Vector Cipher")
}

function getErrorStatus(err: unknown): number {
  const anyErr = err as {
    status?: number
    statusCode?: number
    error?: { code?: number }
  }
  const rawStatus = anyErr?.status || anyErr?.statusCode || anyErr?.error?.code || 500
  return typeof rawStatus === "number" && rawStatus >= 400 && rawStatus < 600
    ? rawStatus
    : 500
}

function isRetryableModelError(err: unknown): boolean {
  const status = getErrorStatus(err)
  if (status === 429 || status === 500 || status === 502 || status === 503 || status === 504) {
    return true
  }
  const anyErr = err as {
    message?: string
    error?: { message?: string; status?: string }
  }
  const msg = `${anyErr?.error?.status ?? ""} ${anyErr?.error?.message ?? ""} ${anyErr?.message ?? ""}`
  return /(?:503|429|502|504|UNAVAILABLE|RESOURCE_EXHAUSTED|high demand|overloaded|try again later|temporarily|rate limit|capacity|deadline exceeded)/i.test(
    msg,
  )
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

interface InteractionResult {
  id?: string
  output_text?: string
  output_audio?: { data?: string; mime_type?: string }
  steps?: unknown[]
}

const modelCooldownUntil = new Map<string, number>()
const SATURATION_COOLDOWN_MS = 120_000

async function runInteractionWithFallback(
  client: GoogleGenAI,
  primaryModel: string,
  requestedThinking: string | undefined,
  buildRequest: (
    candidateModel: string,
    thinking: "minimal" | "low" | "medium" | "high" | undefined,
  ) => Record<string, unknown>,
): Promise<{
  interaction: InteractionResult
  usedModel: string
  primaryModel: string
  fallbackUsed: boolean
}> {
  const rawChain = getFallbackChain(primaryModel)
  const now = Date.now()
  // Skip tiers known to be saturated within the 2-minute window (always keep final tier available)
  const chain = rawChain.filter((m, idx) => {
    if (idx === rawChain.length - 1) return true
    const until = modelCooldownUntil.get(m) ?? 0
    return now >= until
  })
  let lastErr: unknown

  for (let i = 0; i < chain.length; i++) {
    const candidate = chain[i]
    const hasNextTier = i + 1 < chain.length
    const thinking = normalizeThinkingLevel(candidate, requestedThinking)
    const maxAttemptsForTier = hasNextTier ? 1 : 2

    for (let attempt = 0; attempt < maxAttemptsForTier; attempt++) {
      try {
        const reqPayload = {
          ...buildRequest(candidate, thinking),
          stream: false,
        } as Parameters<GoogleGenAI["interactions"]["create"]>[0] & { stream: false }

        const interactionPromise = client.interactions.create(
          reqPayload,
        ) as unknown as Promise<InteractionResult>
        if (hasNextTier) {
          interactionPromise.catch(() => {})
        }

        const interaction = hasNextTier
          ? await Promise.race<InteractionResult>([
              interactionPromise,
              new Promise<never>((_, reject) =>
                setTimeout(() => {
                  const timeoutErr = new Error(
                    `${candidate} timed out under high demand`,
                  ) as Error & { status?: number }
                  timeoutErr.status = 503
                  reject(timeoutErr)
                }, 25_000),
              ),
            ])
          : await interactionPromise

        modelCooldownUntil.delete(candidate)
        if (candidate !== primaryModel) {
          console.info(
            `[Code Red Fallback] ${primaryModel} saturated -> succeeded on ${candidate}`,
          )
        }
        return {
          interaction,
          usedModel: candidate,
          primaryModel,
          fallbackUsed: candidate !== primaryModel,
        }
      } catch (err) {
        lastErr = err
        if (!isRetryableModelError(err)) {
          throw err
        }
        if (hasNextTier) {
          modelCooldownUntil.set(candidate, Date.now() + SATURATION_COOLDOWN_MS)
        }
        if (attempt + 1 < maxAttemptsForTier) {
          await sleep(450)
          continue
        }
        if (hasNextTier) {
          console.warn(
            `[Code Red Fallback] ${candidate} returned ${getErrorStatus(err)}; falling back to ${chain[i + 1]}`,
          )
          await sleep(120)
        }
      }
    }
  }

  throw lastErr
}

function extractErrorDetails(err: unknown): { status: number; message: string } {
  const anyErr = err as {
    status?: number
    statusCode?: number
    message?: string
    error?: { code?: number; message?: string; status?: string }
  }
  const rawMsg = sanitizeModelNamesInMessage(
    anyErr?.error?.message || anyErr?.message || "Unexpected Code Red engine error",
  )
  const rawStatus = anyErr?.status || anyErr?.statusCode || anyErr?.error?.code || 500
  const status =
    typeof rawStatus === "number" && rawStatus >= 400 && rawStatus < 600
      ? rawStatus
      : 500

  if (status === 400 && /API_KEY_INVALID/i.test(rawMsg)) {
    return {
      status: 400,
      message: "Invalid API key. Please verify your key in Settings > Secrets.",
    }
  }
  if (status === 403) {
    return {
      status: 403,
      message: "Permission denied for the requested Code Red engine. Check Settings > Secrets.",
    }
  }
  if (status === 429) {
    return {
      status: 429,
      message: "All Code Red engines are temporarily rate-limited. Retry in a few seconds.",
    }
  }
  if (status === 503) {
    return {
      status: 503,
      message: "All Code Red fallback tiers are temporarily busy. Please retry in a moment.",
    }
  }
  return { status, message: rawMsg }
}

function parseJsonSafe<T>(rawText: string | undefined): T {
  const text = (rawText ?? "").trim()
  if (!text) throw new Error("Engine returned empty JSON response.")
  try {
    return JSON.parse(text) as T
  } catch {
    const fenced =
      text.match(/```json\s*([\s\S]*?)\s*```/i) ||
      text.match(/([\{\[][\s\S]*[\}\]])/)
    if (fenced?.[1]) {
      return JSON.parse(fenced[1]) as T
    }
    throw new Error("Could not parse structured JSON output from engine.")
  }
}

function extractCitations(steps: unknown[] | undefined): Array<{ title?: string; url: string }> {
  const seen = new Set<string>()
  const sources: Array<{ title?: string; url: string }> = []
  for (const step of steps ?? []) {
    const s = step as {
      type?: string
      content?: Array<{
        type?: string
        annotations?: Array<{ type?: string; url?: string; title?: string }>
      }>
    }
    if (s.type === "model_output") {
      for (const block of s.content ?? []) {
        if (block.type === "text") {
          for (const ann of block.annotations ?? []) {
            if (ann.type === "url_citation" && ann.url && !seen.has(ann.url)) {
              seen.add(ann.url)
              sources.push({ url: ann.url, title: ann.title })
            }
          }
        }
      }
    }
  }
  return sources
}

function extractZipEntriesText(buffer: Buffer): Array<{ name: string; content: string }> {
  const entries: Array<{ name: string; content: string }> = []
  // Scan ZIP End of Central Directory (0x06054b50)
  let eocdOffset = -1
  for (let i = Math.max(0, buffer.length - 65558); i <= buffer.length - 22; i++) {
    if (buffer.readUInt32LE(i) === 0x06054b50) {
      eocdOffset = i
    }
  }
  if (eocdOffset === -1) return entries

  const cdOffset = buffer.readUInt32LE(eocdOffset + 16)
  const totalEntries = buffer.readUInt16LE(eocdOffset + 10)
  let ptr = cdOffset

  for (let idx = 0; idx < totalEntries && ptr + 46 <= buffer.length; idx++) {
    if (buffer.readUInt32LE(ptr) !== 0x02014b50) break
    const compressionMethod = buffer.readUInt16LE(ptr + 10)
    const compressedSize = buffer.readUInt32LE(ptr + 20)
    const fileNameLen = buffer.readUInt16LE(ptr + 28)
    const extraLen = buffer.readUInt16LE(ptr + 30)
    const commentLen = buffer.readUInt16LE(ptr + 32)
    const localHeaderOffset = buffer.readUInt32LE(ptr + 42)
    const name = buffer.subarray(ptr + 46, ptr + 46 + fileNameLen).toString("utf8")
    ptr += 46 + fileNameLen + extraLen + commentLen

    if (!name.endsWith(".xml") || localHeaderOffset + 30 > buffer.length) continue
    if (buffer.readUInt32LE(localHeaderOffset) !== 0x04034b50) continue

    const localNameLen = buffer.readUInt16LE(localHeaderOffset + 26)
    const localExtraLen = buffer.readUInt16LE(localHeaderOffset + 28)
    const dataStart = localHeaderOffset + 30 + localNameLen + localExtraLen
    const slice = buffer.subarray(dataStart, dataStart + compressedSize)

    try {
      const raw =
        compressionMethod === 0
          ? slice
          : compressionMethod === 8
            ? zlib.inflateRawSync(slice)
            : null
      if (!raw) continue
      const xml = raw.toString("utf8")
      const clean = xml
        .replace(/<\/(w:p|a:p|row|tr|t|si)>/g, "\n")
        .replace(/<[^>]+>/g, " ")
        .replace(/&amp;/g, "&")
        .replace(/&lt;/g, "<")
        .replace(/&gt;/g, ">")
        .replace(/&quot;/g, '"')
        .replace(/[ \t]+/g, " ")
        .replace(/\n\s*\n+/g, "\n")
        .trim()
      if (clean) entries.push({ name, content: clean })
    } catch {
      // Ignore unreadable ZIP entry
    }
  }
  return entries
}

function extractOoxmlText(base64: string, fileName: string): string {
  const buf = Buffer.from(base64, "base64")
  const entries = extractZipEntriesText(buf)
  const lower = fileName.toLowerCase()
  const relevant = entries
    .filter((e) => {
      if (lower.endsWith(".docx")) return e.name.startsWith("word/")
      if (lower.endsWith(".xlsx")) return e.name.startsWith("xl/")
      if (lower.endsWith(".pptx")) return e.name.startsWith("ppt/slides/")
      return true
    })
    .sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }))
  return relevant
    .map((e) => `[${e.name}]\n${e.content}`)
    .join("\n\n")
    .slice(0, 120_000)
}

function cosineSimilarity(a: number[], b: number[]): number {
  const len = Math.min(a.length, b.length)
  if (len === 0) return 0
  let dot = 0
  let normA = 0
  let normB = 0
  for (let i = 0; i < len; i++) {
    dot += a[i] * b[i]
    normA += a[i] * a[i]
    normB += b[i] * b[i]
  }
  const denom = Math.sqrt(normA) * Math.sqrt(normB)
  return denom > 0 ? dot / denom : 0
}

const VibeBuildRequestSchema = z.object({
  prompt: z.string().min(1).max(12000),
  mode: z.enum(["BUILD", "REFINE", "EXTEND IDEAS"]).default("BUILD"),
  model: z.string().optional(),
  thinkingLevel: z.enum(["minimal", "low", "medium", "high"]).optional(),
  useSearch: z.boolean().optional(),
  currentBuild: z
    .object({
      title: z.string(),
      summary: z.string().optional(),
      files: z
        .array(
          z.object({
            path: z.string(),
            language: z.string(),
            content: z.string(),
          }),
        )
        .optional(),
    })
    .optional(),
  attachment: z
    .object({
      name: z.string(),
      mimeType: z.string(),
      base64: z.string().max(8_000_000),
    })
    .optional(),
  toolkitOptions: z
    .object({
      llmlingua: z.boolean().default(true),
      caveman: z.boolean().default(true),
      repomix: z.boolean().default(true),
      tokensave: z.boolean().default(true),
      browserUse: z.boolean().default(true),
      reaAudit: z.boolean().default(true),
      preferLocal: z.boolean().default(false),
    })
    .optional(),
})

const AnticipateRequestSchema = z.object({
  prompt: z.string().max(6000),
  currentTitle: z.string().max(240).optional(),
  currentSummary: z.string().max(1500).optional(),
  createdIdeas: z.array(z.string().max(240)).max(20).optional(),
  existingFiles: z.array(z.string().max(120)).max(20).optional(),
})

const VisualStudioSchema = z.object({
  kind: z.enum(["image", "video"]),
  prompt: z.string().min(1).max(6000),
  style: z.string().max(120).optional(),
  aspectRatio: z.enum(["16:9", "1:1", "9:16"]).default("16:9"),
  durationSec: z.number().min(3).max(20).default(8),
  model: z.string().optional(),
})

const LayeredSvgSchema = z.object({
  prompt: z.string().min(1).max(6000),
  style: z.string().max(120).optional(),
  aspectRatio: z.enum(["16:9", "1:1", "9:16"]).default("16:9"),
})

const CreatorChatSchema = z.object({
  model: z.string().optional(),
  systemInstruction: z.string().max(12000).optional(),
  thinkingLevel: z.enum(["minimal", "low", "medium", "high"]).optional(),
  useSearch: z.boolean().optional(),
  useUrlContext: z.boolean().optional(),
  outputFormat: z.enum(["markdown", "json"]).default("markdown"),
  history: z
    .array(
      z.object({
        role: z.enum(["user", "assistant"]),
        text: z.string().max(16000),
      }),
    )
    .max(30)
    .default([]),
  message: z.string().min(1).max(12000),
  attachment: z
    .object({
      mimeType: z.string(),
      base64: z.string().max(8_000_000),
    })
    .optional(),
})

const CreatorArchitectSchema = z.object({
  goal: z.string().min(1).max(4000),
  model: z.string().optional(),
})

const TtsSchema = z.object({
  model: z.string().optional(),
  text: z.string().min(1).max(4000),
  voice: z.enum(["Puck", "Charon", "Kore", "Fenrir", "Zephyr"]).default("Kore"),
  style: z.string().max(240).optional(),
  speakers: z
    .array(
      z.object({
        speaker: z.string().min(1).max(40),
        voice: z.enum(["Puck", "Charon", "Kore", "Fenrir", "Zephyr"]),
      }),
    )
    .max(2)
    .optional(),
})

const TranscribeSchema = z.object({
  audioBase64: z.string().min(1).max(12_000_000),
  mimeType: z.string().min(3).max(60),
  instruction: z.string().max(400).optional(),
})

const DecideQuestionSchema = z.discriminatedUnion("type", [
  z.object({
    id: z.string().regex(/^[A-Za-z0-9_-]{1,64}$/),
    type: z.literal("noul"),
    instructions: z.string().min(1).max(2000),
    trueDescription: z.string().max(400).optional(),
    falseDescription: z.string().max(400).optional(),
  }),
  z.object({
    id: z.string().regex(/^[A-Za-z0-9_-]{1,64}$/),
    type: z.literal("choice"),
    instructions: z.string().min(1).max(2000),
    options: z.record(z.string(), z.string()),
  }),
  z.object({
    id: z.string().regex(/^[A-Za-z0-9_-]{1,64}$/),
    type: z.literal("score"),
    instructions: z.string().min(1).max(2000),
    levels: z.array(z.string().min(1)).min(2).max(15),
  }),
])

const DecideRequestSchema = z.object({
  inputText: z.string().min(1).max(25000),
  image: z
    .object({
      mimeType: z.string(),
      base64: z.string().max(8_000_000),
    })
    .optional(),
  questions: z.array(DecideQuestionSchema).min(1).max(20),
})

const EmbedMatchSchema = z.object({
  queryText: z.string().max(4000).optional(),
  queryImage: z
    .object({
      mimeType: z.string(),
      base64: z.string().max(8_000_000),
    })
    .optional(),
  candidates: z
    .array(
      z.object({
        id: z.string(),
        title: z.string(),
        text: z.string().min(1).max(4000),
        tag: z.string().optional(),
      }),
    )
    .min(1)
    .max(30),
})

const AnalyzeDocSchema = z.object({
  fileName: z.string().min(1).max(240),
  mimeType: z.string().max(180).optional(),
  base64: z.string().min(1).max(25_000_000),
  question: z.string().max(4000).optional(),
  outputMode: z.enum(["summary", "extract", "qa"]).default("summary"),
})

const PublishSchema = z.object({
  title: z.string().min(1).max(120),
  summary: z.string().max(600).optional(),
  customSlug: z.string().max(60).optional(),
  entryHtml: z.string().min(1).max(2_000_000),
  model: z.string().max(60).optional(),
})

interface PublishedSystem {
  slug: string
  title: string
  summary: string
  entryHtml: string
  model: string
  publishedAt: string
  views: number
}

const PUBLISH_STORE_PATH = path.resolve(__dirname, ".codered-published.json")
const publishedStore = new Map<string, PublishedSystem>()

function loadPublishedStore() {
  try {
    if (!fs.existsSync(PUBLISH_STORE_PATH)) return
    const raw = fs.readFileSync(PUBLISH_STORE_PATH, "utf8")
    const list = JSON.parse(raw) as PublishedSystem[]
    if (!Array.isArray(list)) return
    for (const item of list) {
      if (item && typeof item.slug === "string" && typeof item.entryHtml === "string") {
        publishedStore.set(item.slug, item)
      }
    }
  } catch {
    // Ignore unreadable initial publish store
  }
}

function savePublishedStore() {
  try {
    const items = Array.from(publishedStore.values())
      .sort((a, b) => b.publishedAt.localeCompare(a.publishedAt))
      .slice(0, 250)
    const tmp = `${PUBLISH_STORE_PATH}.tmp`
    fs.writeFileSync(tmp, JSON.stringify(items), "utf8")
    fs.renameSync(tmp, PUBLISH_STORE_PATH)
  } catch {
    // Non-fatal persistence error
  }
}

loadPublishedStore()

function sanitizePublishSlug(rawSlug?: string, fallbackTitle?: string): string {
  const hasExplicit = Boolean(rawSlug && rawSlug.trim())
  const seed = (hasExplicit ? rawSlug! : fallbackTitle || "system")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 42)
  let base = seed.length >= 3 ? seed : `cr-${seed || "system"}`
  if (["api", "assets", "src", "public", "new", "admin", "index"].includes(base)) {
    base = `${base}-live`
  }
  if (!hasExplicit) {
    return `${base}-${crypto.randomBytes(2).toString("hex")}`
  }
  return base
}

function escapeHtmlText(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;")
}

function escapeHtmlAttr(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
}

const app = express()
app.use(express.json({ limit: "25mb" }))

app.get("/api/health", (_req, res) => {
  res.json({
    ok: true,
    hasApiKey: Boolean(process.env.GEMINI_API_KEY?.trim()),
    engines: ["cr-bloodcore-r4", "cr-crimson-pulse", "cr-silent-byte"],
  })
})

app.post("/api/studio/vibe-build", async (req, res) => {
  try {
    const parsed = VibeBuildRequestSchema.parse(req.body)
    const opts = {
      llmlingua: parsed.toolkitOptions?.llmlingua ?? true,
      caveman: parsed.toolkitOptions?.caveman ?? true,
      repomix: parsed.toolkitOptions?.repomix ?? true,
      tokensave: parsed.toolkitOptions?.tokensave ?? true,
      browserUse: parsed.toolkitOptions?.browserUse ?? true,
      reaAudit: parsed.toolkitOptions?.reaAudit ?? true,
      preferLocal: parsed.toolkitOptions?.preferLocal ?? false,
    }

    // 1. LLMLingua automatic prompt compression
    const compressed = opts.llmlingua
      ? compressPromptLLMLingua(parsed.prompt)
      : {
          text: parsed.prompt.trim(),
          originalChars: parsed.prompt.trim().length,
          compressedChars: parsed.prompt.trim().length,
          originalTokensEst: Math.max(1, Math.ceil(parsed.prompt.trim().length / 4)),
          compressedTokensEst: Math.max(1, Math.ceil(parsed.prompt.trim().length / 4)),
          savedPct: 0,
          applied: false,
        }

    // 2. Awesome MCP / Self-Hosted / Awesome automatic discovery
    const catalogMatch = matchCatalogsForPrompt(parsed.prompt)

    // 3. Browser Use automatic URL snapshot perception (strict SSRF-guarded)
    let browserContext = ""
    let urlsFetched = 0
    let usedBrowserDaemon = false
    if (opts.browserUse) {
      const promptUrls = extractUrlsFromPrompt(parsed.prompt)
      const snapshots: string[] = []
      for (const u of promptUrls) {
        try {
          const snap = await fetchBrowserSnapshot(u)
          urlsFetched += 1
          usedBrowserDaemon = usedBrowserDaemon || snap.usedDaemon
          snapshots.push(
            `[BROWSER USE SNAPSHOT: ${snap.title} (${snap.finalUrl})]\n${snap.markdown.slice(0, 4500)}`,
          )
        } catch {
          // Skip unreachable or restricted URL cleanly without failing build
        }
      }
      if (snapshots.length > 0) {
        browserContext = `\n\nREFERENCED WEB PAGES:\n${snapshots.join("\n\n")}`
      }
    }

    // 4. MarkItDown automatic conversion for non-image attachments
    let docContext = ""
    let markitdownActive = false
    let markitdownSource: string | undefined
    let markitdownChars = 0
    const isImageAttachment = Boolean(
      parsed.attachment && parsed.attachment.mimeType.toLowerCase().startsWith("image/"),
    )
    if (parsed.attachment && !isImageAttachment) {
      const converted = convertToMarkdownMarkItDown({
        fileName: parsed.attachment.name,
        mimeType: parsed.attachment.mimeType,
        base64: parsed.attachment.base64,
      })
      markitdownActive = true
      markitdownSource = converted.sourceName
      markitdownChars = converted.outputChars
      docContext = `\n\nATTACHED DOCUMENT (MarkItDown):\n${converted.markdown.slice(0, 12_000)}`
    }

    // 5. TokenSave symbol graph + Repomix XML packing for active build context
    let existingContext = ""
    let tsGraph = { indexedFiles: 0, symbolCount: 0, graphChars: 0, rawChars: 0 }
    let repomixStats = { active: false, packedFiles: 0, redactedSecrets: 0 }
    if (parsed.currentBuild?.files?.length) {
      const buildFiles = parsed.currentBuild.files.slice(0, 8)
      const parts: string[] = [
        `Title: ${parsed.currentBuild.title}`,
        `Summary: ${parsed.currentBuild.summary ?? ""}`,
      ]
      if (opts.tokensave) {
        const g = buildTokenSaveGraph(buildFiles)
        tsGraph = {
          indexedFiles: g.indexedFiles,
          symbolCount: g.symbolCount,
          graphChars: g.graphChars,
          rawChars: g.rawChars,
        }
        if (g.summary) parts.push(g.summary)
      }
      if (opts.repomix) {
        const packed = packFilesRepomix(buildFiles, {
          title: parsed.currentBuild.title,
          format: "xml",
          maxCharsPerFile: 4500,
        })
        repomixStats = {
          active: true,
          packedFiles: packed.packedFiles,
          redactedSecrets: packed.redactedSecrets,
        }
        parts.push(packed.output.slice(0, 20_000))
      } else {
        parts.push(
          buildFiles
            .slice(0, 5)
            .map((f) => `--- ${f.path} (${f.language}) ---\n${f.content.slice(0, 4500)}`)
            .join("\n\n"),
        )
      }
      existingContext = `\n\nCURRENT RUNNING SYSTEM:\n${parts.join("\n\n")}`
    }

    const recommendedContext = [
      catalogMatch.matchedMcp.length
        ? `Relevant MCP tools: ${catalogMatch.matchedMcp.map((m) => m.name).join(", ")}`
        : "",
      catalogMatch.matchedSelfHosted.length
        ? `Open-source alternatives: ${catalogMatch.matchedSelfHosted.map((s) => `${s.name} (replaces ${s.replaces})`).join(", ")}`
        : "",
    ]
      .filter(Boolean)
      .join(" | ")

    const systemInstruction = `You are CODE RED VIBE ENGINE, an expert AI systems builder internally powered by Blood-grade systems engineering discipline (zero-unsafe execution, explicit typed effects, lexical safety, and surgical incremental verification).
Your job is to build complete, working, interactive software systems directly inside a browser sandbox from the user's vibe-code prompt.
MODE: ${parsed.mode}.
- If MODE is BUILD: build a complete, interactive, self-contained application or tool matching the request.
- If MODE is REFINE: preserve working parts of the current system and surgically patch or upgrade it according to the prompt.
- If MODE is EXTEND IDEAS: expand the current system with bold new modules, workflows, visualizations, and controls while keeping state cohesive.
${recommendedContext ? `\nECOSYSTEM AWARENESS: ${recommendedContext}` : ""}

INTERNAL ENGINEERING STANDARDS:
- Zero Unsafe: Never use eval(), new Function(), document.write(), or unsafe raw HTML string sinks with untrusted inputs. Always use safe DOM creation (textContent, createElement) or bound state updates.
- Explicit Effects (needs / fails): Explicitly bound what capabilities the system uses (e.g., needs { State, Canvas, WebCrypto, Audio } and fails { ValidationError, QuotaError }) and enforce clean error handling around every action.
- Incremental Verification: Include deterministic edge-case guards, finite-state checks, and clean immutable defaults in generated files.

${opts.caveman ? `${CAVEMAN_OUTPUT_DIRECTIVE}\n` : ""}REQUIREMENTS FOR entryHtml:
- Must be a SINGLE complete, valid HTML5 document (<!doctype html><html>...) with inline <style> and inline <script> (no external build step required; avoid broken external scripts).
- Must render cleanly in dark obsidian (#050507) with crisp typography, responsive layout, zero placeholder alerts, and REAL interactive state (event listeners, local state, interactive controls, charts/canvas/DOM updates).
- Also provide clean modular files in "files" (including "index.html", plus well-structured source files like "src/App.tsx", "src/effects.blood" or "src/logic.ts", and "README.md" representing the system cleanly for copying & downloading).
- In "checks", report 3-5 concrete verified invariants.
- In "anticipatedNext", ALWAYS anticipate 4 smart follow-up features or upgrades the user is likely to want next for THIS exact build so they can click "+ Add Automatically".`

    const textPrompt = `USER REQUEST (${parsed.mode}):\n${compressed.text}${docContext}${browserContext}${existingContext}`

    type VibeBuildPayload = {
      title: string
      summary: string
      entryHtml: string
      checks: string[]
      files: Array<{ path: string; language: string; content: string }>
      anticipatedNext: Array<{
        id: string
        title: string
        description: string
        prompt: string
        category: string
      }>
    }

    const llamaCfg = getLlamaCppConfig()
    let data: VibeBuildPayload | null = null
    let usedModelLabel = ""
    let requestedModelLabel = parsed.model || "cr-bloodcore-r4"
    let fallbackUsed = false
    let usedLocalLlama = false
    let sources: Array<{ title?: string; url: string }> = []

    // 6. Optional llama.cpp local inference path (when user prefers local or cloud fails)
    if (opts.preferLocal && llamaCfg.configured && !isImageAttachment) {
      const localRes = await callLlamaCppChat({
        systemInstruction: `${systemInstruction}\nRespond ONLY with valid JSON containing keys: title, summary, entryHtml, checks, files, anticipatedNext.`,
        userPrompt: textPrompt,
        jsonMode: true,
      })
      if (localRes?.text) {
        try {
          data = parseJsonSafe<VibeBuildPayload>(localRes.text)
          usedModelLabel = `llama.cpp · ${localRes.model}`
          usedLocalLlama = true
        } catch {
          data = null
        }
      }
    }

    if (!data) {
      const ai = getAi()
      const model = resolveFreeTextModel(parsed.model)
      requestedModelLabel = toCodeRedAlias(model)

      const inputPayload =
        isImageAttachment && parsed.attachment
          ? [
              {
                type: "image" as const,
                mime_type: parsed.attachment.mimeType,
                data: parsed.attachment.base64,
              },
              { type: "text" as const, text: textPrompt },
            ]
          : textPrompt

      try {
        const result = await runInteractionWithFallback(
          ai,
          model,
          parsed.thinkingLevel,
          (candidateModel, candidateThinking) => ({
            model: candidateModel,
            input: inputPayload,
            system_instruction: systemInstruction,
            ...(candidateThinking
              ? { generation_config: { thinking_level: candidateThinking } }
              : {}),
            ...(parsed.useSearch ? { tools: [{ type: "google_search" }] } : {}),
            store: false,
            response_format: {
              type: "text",
              mime_type: "application/json",
              schema: {
                type: "object",
                properties: {
                  title: { type: "string", description: "Short clear system title" },
                  summary: { type: "string", description: "1-2 sentence summary of what was built" },
                  entryHtml: {
                    type: "string",
                    description: "Complete self-contained runnable HTML5 document with inline CSS and JS",
                  },
                  checks: {
                    type: "array",
                    items: { type: "string" },
                    description: "3-5 verified engineering & security checks included in this build",
                  },
                  files: {
                    type: "array",
                    items: {
                      type: "object",
                      properties: {
                        path: { type: "string" },
                        language: { type: "string" },
                        content: { type: "string" },
                      },
                      required: ["path", "language", "content"],
                    },
                  },
                  anticipatedNext: {
                    type: "array",
                    items: {
                      type: "object",
                      properties: {
                        id: { type: "string" },
                        title: { type: "string" },
                        description: { type: "string" },
                        prompt: {
                          type: "string",
                          description: "Exact actionable vibe-code instruction to automatically extend this system",
                        },
                        category: { type: "string" },
                      },
                      required: ["id", "title", "description", "prompt", "category"],
                    },
                  },
                },
                required: ["title", "summary", "entryHtml", "checks", "files", "anticipatedNext"],
              },
            },
          }),
        )
        data = parseJsonSafe<VibeBuildPayload>(result.interaction.output_text)
        usedModelLabel = toCodeRedAlias(result.usedModel)
        fallbackUsed = result.fallbackUsed
        sources = extractCitations(result.interaction.steps as unknown[])
      } catch (cloudErr) {
        if (llamaCfg.configured && isRetryableModelError(cloudErr) && !isImageAttachment) {
          const localFallback = await callLlamaCppChat({
            systemInstruction: `${systemInstruction}\nRespond ONLY with valid JSON containing keys: title, summary, entryHtml, checks, files, anticipatedNext.`,
            userPrompt: textPrompt,
            jsonMode: true,
          })
          if (localFallback?.text) {
            data = parseJsonSafe<VibeBuildPayload>(localFallback.text)
            usedModelLabel = `llama.cpp · ${localFallback.model}`
            fallbackUsed = true
            usedLocalLlama = true
          } else {
            throw cloudErr
          }
        } else {
          throw cloudErr
        }
      }
    }

    // 7. REA automatic evidence-first audit on the generated build
    const reaSource = [
      data.entryHtml || "",
      ...(data.files || []).map((f) => f.content || ""),
    ].join("\n")
    const reaResult = opts.reaAudit
      ? analyzeCodeREA(reaSource, data.title || "generated-build")
      : null

    const mergedChecks = Array.from(
      new Set([
        ...(reaResult ? reaResult.verifiedChecks : []),
        ...(Array.isArray(data.checks) ? data.checks : []),
      ]),
    ).slice(0, 8)

    res.json({
      model: usedModelLabel,
      requestedModel: requestedModelLabel,
      fallbackUsed,
      ...data,
      checks: mergedChecks,
      sources,
      pipeline: {
        llmlingua: {
          active: compressed.applied,
          originalTokensEst: compressed.originalTokensEst,
          compressedTokensEst: compressed.compressedTokensEst,
          savedPct: compressed.savedPct,
        },
        tokensave: {
          active: tsGraph.indexedFiles > 0,
          indexedFiles: tsGraph.indexedFiles,
          symbolCount: tsGraph.symbolCount,
          graphChars: tsGraph.graphChars,
          rawChars: tsGraph.rawChars,
        },
        repomix: repomixStats,
        markitdown: {
          active: markitdownActive,
          convertedSource: markitdownSource,
          outputChars: markitdownChars,
        },
        browserUse: {
          active: urlsFetched > 0,
          urlsFetched,
          usedDaemon: usedBrowserDaemon,
        },
        caveman: {
          active: opts.caveman,
        },
        rea: {
          active: Boolean(reaResult),
          findingsCount: reaResult?.findings.length ?? 0,
          evidenceCount:
            (reaResult?.evidence.endpoints.length ?? 0) +
            (reaResult?.evidence.routes.length ?? 0) +
            (reaResult?.evidence.eventHandlers.length ?? 0) +
            (reaResult?.evidence.storageKeys.length ?? 0),
          riskLevel: reaResult?.riskLevel ?? "clean",
        },
        llamaCpp: {
          configured: llamaCfg.configured,
          usedLocal: usedLocalLlama,
        },
        matchedMcp: catalogMatch.matchedMcp,
        matchedSelfHosted: catalogMatch.matchedSelfHosted,
        matchedAwesome: catalogMatch.matchedAwesome,
      },
    })
  } catch (err) {
    if (err instanceof z.ZodError) {
      res.status(400).json({ error: err.issues[0]?.message || "Invalid build request" })
      return
    }
    const { status, message } = extractErrorDetails(err)
    res.status(status).json({ error: message })
  }
})

app.post("/api/studio/anticipate", async (req, res) => {
  try {
    const parsed = AnticipateRequestSchema.parse(req.body)
    const ai = getAi()

    const contextSummary = [
      parsed.prompt.trim() ? `Current Prompt Draft: ${parsed.prompt.trim()}` : "",
      parsed.currentTitle ? `Active System: ${parsed.currentTitle}` : "",
      parsed.currentSummary ? `System Summary: ${parsed.currentSummary}` : "",
      parsed.createdIdeas?.length
        ? `Previously Created Ideas:\n- ${parsed.createdIdeas.join("\n- ")}`
        : "",
      parsed.existingFiles?.length
        ? `Existing Files: ${parsed.existingFiles.join(", ")}`
        : "",
    ]
      .filter(Boolean)
      .join("\n")

    if (!contextSummary) {
      res.json({ suggestions: [] })
      return
    }

    const { interaction } = await runInteractionWithFallback(
      ai,
      "gemini-3.5-flash-lite",
      "minimal",
      (candidateModel, candidateThinking) => ({
        model: candidateModel,
        input: `Analyze what the user is currently building or dreaming up and predict 4 high-leverage "Continue Suggestions" they can click to add automatically.\n\n${contextSummary}`,
        system_instruction:
          "You are a proactive engineering co-pilot inside Code Red. Anticipate logical next features, polish, persistence, interactivity, or security upgrades based on the user's draft or created ideas. Keep titles crisp (3-6 words) and prompts directly executable.",
        ...(candidateThinking
          ? { generation_config: { thinking_level: candidateThinking } }
          : {}),
        store: false,
        response_format: {
          type: "text",
          mime_type: "application/json",
          schema: {
            type: "object",
            properties: {
              suggestions: {
                type: "array",
                items: {
                  type: "object",
                  properties: {
                    id: { type: "string" },
                    title: { type: "string" },
                    description: { type: "string" },
                    prompt: { type: "string" },
                    category: { type: "string" },
                  },
                  required: ["id", "title", "description", "prompt", "category"],
                },
              },
            },
            required: ["suggestions"],
          },
        },
      }),
    )

    const data = parseJsonSafe<{
      suggestions: Array<{
        id: string
        title: string
        description: string
        prompt: string
        category: string
      }>
    }>(interaction.output_text)

    res.json({ suggestions: data.suggestions ?? [] })
  } catch (err) {
    if (err instanceof z.ZodError) {
      res.status(400).json({ error: err.issues[0]?.message || "Invalid anticipation request" })
      return
    }
    const { status, message } = extractErrorDetails(err)
    res.status(status).json({ error: message })
  }
})

app.post("/api/studio/visual-studio", async (req, res) => {
  try {
    const parsed = VisualStudioSchema.parse(req.body)
    const ai = getAi()
    const model = resolveFreeTextModel(parsed.model || "cr-crimson-pulse")

    const viewBoxMap = {
      "16:9": { w: 1280, h: 720 },
      "1:1": { w: 1024, h: 1024 },
      "9:16": { w: 720, h: 1280 },
    }
    const dims = viewBoxMap[parsed.aspectRatio]

    if (parsed.kind === "image") {
      const { interaction, usedModel, fallbackUsed } = await runInteractionWithFallback(
        ai,
        model,
        undefined,
        (candidateModel) => ({
          model: candidateModel,
          input: `Design a rich, museum-grade multi-layered editable SVG artwork (${dims.w}x${dims.h}) for:\n"${parsed.prompt}"\nVisual Style: ${parsed.style || "Obsidian & Crimson Cybernetic Poster"}`,
          system_instruction: `You are Shard Vector, an algorithmic illustrator generating editable, multi-layered standalone SVG files.
Rules for svgMarkup:
- Root <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${dims.w} ${dims.h}" width="${dims.w}" height="${dims.h}">
- Organize artwork into 4 to 7 clean top-level <g id="layer_name" data-layer-name="Readable Layer Name"> groups (e.g. Background Grid, Atmospheric Glow, Primary Geometry, Typography, Telemetry Annotations) so users can toggle, reorder, and recolor layers live.
- Include at least 1-2 clean <text> title/caption elements inside a Typography layer so users can edit text live.
- Use rich <defs> (linearGradient, radialGradient, filter glow, pattern grids/halftones) and dramatic lighting.
- Never use <script>, foreignObject, onload handlers, or external <image href="http..."> URLs.`,
          store: false,
          response_format: {
            type: "text",
            mime_type: "application/json",
            schema: {
              type: "object",
              properties: {
                title: { type: "string" },
                caption: { type: "string" },
                palette: { type: "array", items: { type: "string" } },
                svgMarkup: { type: "string" },
              },
              required: ["title", "caption", "palette", "svgMarkup"],
            },
          },
        }),
      )

      const data = parseJsonSafe<{
        title: string
        caption: string
        palette: string[]
        svgMarkup: string
      }>(interaction.output_text)

      res.json({
        kind: "image",
        model: "cr-shard-vector",
        engineModel: toCodeRedAlias(usedModel),
        fallbackUsed,
        width: dims.w,
        height: dims.h,
        ...data,
      })
      return
    }

    const { interaction, usedModel, fallbackUsed } = await runInteractionWithFallback(
      ai,
      model,
      undefined,
      (candidateModel) => ({
        model: candidateModel,
        input: `Create a smooth 60fps HTML5 Canvas motion-graphics video scene (${dims.w}x${dims.h}, ${parsed.durationSec}s seamless loop) for:\n"${parsed.prompt}"\nVisual Style: ${parsed.style || "Obsidian Cybernetic Motion"}`,
        system_instruction: `You are a creative technologist generating self-contained HTML5 Canvas 2D motion video scenes that run at 60fps and can be recorded via canvas.captureStream().
Rules for htmlScene:
- Return a COMPLETE HTML5 document (<!doctype html>...) containing ONE main <canvas id="stage" width="${dims.w}" height="${dims.h}"></canvas> scaled responsively with CSS (max-width:100%; max-height:100%; object-fit:contain; display:block; margin:auto; background:#050507;).
- Animate purely in requestAnimationFrame using Canvas 2D drawing APIs (particles, gradients, dynamic camera parallax, kinetic typography, waveforms, geometric forms, light trails) in a smooth ${parsed.durationSec}-second loop.
- Do NOT rely on external network assets or fonts so canvas capture never taints!
- Expose window.__SCENE_DURATION = ${parsed.durationSec};`,
        store: false,
        response_format: {
          type: "text",
          mime_type: "application/json",
          schema: {
            type: "object",
            properties: {
              title: { type: "string" },
              caption: { type: "string" },
              palette: { type: "array", items: { type: "string" } },
              htmlScene: { type: "string" },
            },
            required: ["title", "caption", "palette", "htmlScene"],
          },
        },
      }),
    )

    const data = parseJsonSafe<{
      title: string
      caption: string
      palette: string[]
      htmlScene: string
    }>(interaction.output_text)

    res.json({
      kind: "video",
      model: toCodeRedAlias(usedModel),
      requestedModel: toCodeRedAlias(model),
      fallbackUsed,
      width: dims.w,
      height: dims.h,
      durationSec: parsed.durationSec,
      ...data,
    })
  } catch (err) {
    if (err instanceof z.ZodError) {
      res.status(400).json({ error: err.issues[0]?.message || "Invalid visual request" })
      return
    }
    const { status, message } = extractErrorDetails(err)
    res.status(status).json({ error: message })
  }
})

app.post("/api/studio/layered-svg", async (req, res) => {
  try {
    const parsed = LayeredSvgSchema.parse(req.body)
    const ai = getAi()
    const dims =
      parsed.aspectRatio === "1:1"
        ? { w: 1024, h: 1024 }
        : parsed.aspectRatio === "9:16"
          ? { w: 720, h: 1280 }
          : { w: 1280, h: 720 }

    const { interaction, usedModel, fallbackUsed } = await runInteractionWithFallback(
      ai,
      "gemini-helium",
      undefined,
      (candidateModel) => ({
        model: candidateModel,
        input: `Generate an editable layered SVG (${dims.w}x${dims.h}) for:\n"${parsed.prompt}"\nStyle: ${parsed.style || "Obsidian & Crimson Cybernetic"}`,
        system_instruction: `You are Shard Vector. Return JSON with title, caption, palette, and svgMarkup.
svgMarkup MUST have root <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${dims.w} ${dims.h}" width="${dims.w}" height="${dims.h}"> and 5 distinct top-level <g id="..." data-layer-name="..."> layers plus editable <text> nodes. No <script>, no external URLs.`,
        store: false,
        response_format: {
          type: "text",
          mime_type: "application/json",
          schema: {
            type: "object",
            properties: {
              title: { type: "string" },
              caption: { type: "string" },
              palette: { type: "array", items: { type: "string" } },
              svgMarkup: { type: "string" },
            },
            required: ["title", "caption", "palette", "svgMarkup"],
          },
        },
      }),
    )

    const data = parseJsonSafe<{
      title: string
      caption: string
      palette: string[]
      svgMarkup: string
    }>(interaction.output_text)

    res.json({
      model: "cr-shard-vector",
      engineModel: toCodeRedAlias(usedModel),
      fallbackUsed,
      width: dims.w,
      height: dims.h,
      ...data,
    })
  } catch (err) {
    if (err instanceof z.ZodError) {
      res.status(400).json({ error: err.issues[0]?.message || "Invalid layered SVG request" })
      return
    }
    const { status, message } = extractErrorDetails(err)
    res.status(status).json({ error: message })
  }
})

app.post("/api/studio/creator", async (req, res) => {
  try {
    const parsed = CreatorChatSchema.parse(req.body)
    const ai = getAi()
    const model = resolveFreeTextModel(parsed.model)
    const thinking = normalizeThinkingLevel(model, parsed.thinkingLevel)

    const tools: Array<{ type: "google_search" } | { type: "url_context" }> = []
    if (parsed.useSearch) tools.push({ type: "google_search" })
    if (parsed.useUrlContext) tools.push({ type: "url_context" })

    const compressedMsg = compressPromptLLMLingua(parsed.message)
    let browserSnapshotText = ""
    const creatorUrls = extractUrlsFromPrompt(parsed.message)
    if (creatorUrls.length > 0 && parsed.useUrlContext) {
      try {
        const snap = await fetchBrowserSnapshot(creatorUrls[0])
        browserSnapshotText = `\n\n[Browser Use Snapshot: ${snap.title}]\n${snap.markdown.slice(0, 4000)}`
      } catch {
        // Ignore restricted/unreachable URL
      }
    }

    const turnContent: Array<
      | { type: "text"; text: string }
      | { type: "image"; mime_type: string; data: string }
    > = []
    if (parsed.attachment) {
      turnContent.push({
        type: "image",
        mime_type: parsed.attachment.mimeType,
        data: parsed.attachment.base64,
      })
    }
    turnContent.push({ type: "text", text: `${compressedMsg.text}${browserSnapshotText}` })

    const inputSteps =
      parsed.history.length > 0
        ? [
            ...parsed.history.map((msg) =>
              msg.role === "user"
                ? {
                    type: "user_input" as const,
                    content: [{ type: "text" as const, text: msg.text }],
                  }
                : {
                    type: "model_output" as const,
                    content: [{ type: "text" as const, text: msg.text }],
                  },
            ),
            {
              type: "user_input" as const,
              content: turnContent,
            },
          ]
        : parsed.attachment
          ? turnContent
          : `${compressedMsg.text}${browserSnapshotText}`

    const mergedSystemInstruction = [
      parsed.systemInstruction?.trim() || "",
      CAVEMAN_OUTPUT_DIRECTIVE,
    ]
      .filter(Boolean)
      .join("\n\n")

    const { interaction, usedModel, fallbackUsed } = await runInteractionWithFallback(
      ai,
      model,
      parsed.thinkingLevel,
      (candidateModel, candidateThinking) => ({
        model: candidateModel,
        input: inputSteps,
        system_instruction: mergedSystemInstruction,
        ...(candidateThinking
          ? { generation_config: { thinking_level: candidateThinking } }
          : {}),
        ...(tools.length > 0 ? { tools } : {}),
        ...(parsed.outputFormat === "json"
          ? { response_format: { type: "text", mime_type: "application/json" } }
          : {}),
        store: false,
      }),
    )

    const thoughts = (interaction.steps ?? [])
      .filter((s) => (s as { type?: string }).type === "thought")
      .map((s) => {
        const summary = (s as { summary?: Array<{ type?: string; text?: string }> }).summary
        return (summary ?? [])
          .filter((b) => b.type === "text" && b.text)
          .map((b) => b.text)
          .join("")
      })
      .filter(Boolean)
      .join("\n")

    res.json({
      model: toCodeRedAlias(usedModel),
      requestedModel: toCodeRedAlias(model),
      fallbackUsed,
      text: interaction.output_text ?? "",
      thoughts,
      sources: extractCitations(interaction.steps as unknown[]),
    })
  } catch (err) {
    if (err instanceof z.ZodError) {
      res.status(400).json({ error: err.issues[0]?.message || "Invalid creator chat request" })
      return
    }
    const { status, message } = extractErrorDetails(err)
    res.status(status).json({ error: message })
  }
})

app.post("/api/studio/creator-architect", async (req, res) => {
  try {
    const parsed = CreatorArchitectSchema.parse(req.body)
    const ai = getAi()
    const model = resolveFreeTextModel(parsed.model)

    const { interaction, usedModel, fallbackUsed } = await runInteractionWithFallback(
      ai,
      model,
      undefined,
      (candidateModel) => ({
        model: candidateModel,
        input: `Create a reusable Code Red AI Creator blueprint for:\n"${parsed.goal}"`,
        system_instruction:
          "Design an AI agent persona for Code Red with a crisp name, role tagline, detailed systemInstruction, 3 starter test prompts, and a downloadable TypeScript snippet.",
        store: false,
        response_format: {
          type: "text",
          mime_type: "application/json",
          schema: {
            type: "object",
            properties: {
              name: { type: "string" },
              tagline: { type: "string" },
              recommendedModel: { type: "string" },
              systemInstruction: { type: "string" },
              starterPrompts: { type: "array", items: { type: "string" } },
              sdkCode: { type: "string" },
            },
            required: [
              "name",
              "tagline",
              "recommendedModel",
              "systemInstruction",
              "starterPrompts",
              "sdkCode",
            ],
          },
        },
      }),
    )

    const data = parseJsonSafe<{
      name: string
      tagline: string
      recommendedModel: string
      systemInstruction: string
      starterPrompts: string[]
      sdkCode: string
    }>(interaction.output_text)

    res.json({
      ...data,
      model: toCodeRedAlias(usedModel),
      fallbackUsed,
      recommendedModel: toCodeRedAlias(resolveFreeTextModel(data.recommendedModel)),
    })
  } catch (err) {
    if (err instanceof z.ZodError) {
      res.status(400).json({ error: err.issues[0]?.message || "Invalid blueprint request" })
      return
    }
    const { status, message } = extractErrorDetails(err)
    res.status(status).json({ error: message })
  }
})

app.post("/api/studio/tts", async (req, res) => {
  try {
    const parsed = TtsSchema.parse(req.body)
    const audioAi = getBetaAi()
    const model =
      parsed.model && FREE_TTS_MODELS.has(parsed.model)
        ? parsed.model
        : parsed.speakers?.length
          ? "gemini-3.8-flash-tts"
          : "gemini-3.8-flash-lite-tts"

    let interaction: Awaited<ReturnType<GoogleGenAI["interactions"]["create"]>>
    if (parsed.speakers && parsed.speakers.length > 0) {
      try {
        interaction = await audioAi.interactions.create({
          model: "gemini-3.8-flash-tts",
          input: [
            {
              type: "text",
              text: parsed.text,
              annotations: parsed.style
                ? [
                    {
                      type: "speech_metadata",
                      speaker: parsed.speakers[0].speaker,
                      style: parsed.style,
                    },
                  ]
                : undefined,
            },
          ],
          response_format: { type: "audio" },
          generation_config: {
            speech_config: {
              speakers: parsed.speakers,
            },
          },
          store: false,
        })
      } catch (err) {
        if (!isRetryableModelError(err)) throw err
        await sleep(300)
        // Fall back cleanly to single-speaker lite TTS if multi-speaker TTS is saturated
        interaction = await audioAi.interactions.create({
          model: "gemini-3.8-flash-lite-tts",
          input: [
            {
              type: "text",
              text: parsed.text,
              annotations: parsed.style
                ? [{ type: "speech_metadata", style: parsed.style }]
                : undefined,
            },
          ],
          response_format: { type: "audio" },
          generation_config: {
            speech_config: [{ language: "en-US", voice: parsed.voice }],
          },
          store: false,
        })
      }
    } else {
      const ttsCandidates =
        model === "gemini-3.8-flash-tts"
          ? ["gemini-3.8-flash-tts", "gemini-3.8-flash-lite-tts"]
          : ["gemini-3.8-flash-lite-tts", "gemini-3.8-flash-tts"]
      let lastTtsErr: unknown
      let okInteraction: Awaited<ReturnType<GoogleGenAI["interactions"]["create"]>> | null = null
      for (const ttsCandidate of ttsCandidates) {
        try {
          okInteraction = await audioAi.interactions.create({
            model: ttsCandidate,
            input: [
              {
                type: "text",
                text: parsed.text,
                annotations: parsed.style
                  ? [{ type: "speech_metadata", style: parsed.style }]
                  : undefined,
              },
            ],
            response_format: { type: "audio" },
            generation_config: {
              speech_config: [{ language: "en-US", voice: parsed.voice }],
            },
            store: false,
          })
          break
        } catch (err) {
          lastTtsErr = err
          if (!isRetryableModelError(err)) throw err
          await sleep(200)
        }
      }
      if (!okInteraction) throw lastTtsErr
      interaction = okInteraction
    }

    const audio = interaction.output_audio
    if (!audio?.data) {
      throw new Error("Vox Synth returned no audio output.")
    }

    res.json({
      model: "cr-vox-synth",
      mimeType: audio.mime_type || "audio/wav",
      base64: audio.data,
    })
  } catch (err) {
    if (err instanceof z.ZodError) {
      res.status(400).json({ error: err.issues[0]?.message || "Invalid speech synthesis request" })
      return
    }
    const { status, message } = extractErrorDetails(err)
    res.status(status).json({ error: message })
  }
})

app.post("/api/studio/transcribe", async (req, res) => {
  try {
    const parsed = TranscribeSchema.parse(req.body)
    const audioAi = getBetaAi()

    const interaction = await audioAi.interactions.create({
      model: "gemini-3.5-transcribe",
      input: [
        {
          type: "audio",
          data: parsed.audioBase64,
          mime_type: parsed.mimeType,
        },
        {
          type: "text",
          text: parsed.instruction || "Transcribe this audio accurately with clean punctuation.",
        },
      ],
      store: false,
    })

    res.json({
      model: "cr-tapwire-stt",
      transcript: interaction.output_text ?? "",
    })
  } catch (err) {
    if (err instanceof z.ZodError) {
      res.status(400).json({ error: err.issues[0]?.message || "Invalid transcribe request" })
      return
    }
    const { status, message } = extractErrorDetails(err)
    res.status(status).json({ error: message })
  }
})

app.post("/api/studio/decide", async (req, res) => {
  try {
    const parsed = DecideRequestSchema.parse(req.body)
    const decisionsAi = getBetaAi()

    const questionsMap: Record<string, unknown> = {}
    for (const q of parsed.questions) {
      if (q.type === "noul") {
        questionsMap[q.id] = {
          type: "noul",
          instructions: q.instructions,
          ...(q.trueDescription || q.falseDescription
            ? {
                criteria: {
                  true_description: q.trueDescription || "Condition is true.",
                  false_description: q.falseDescription || "Condition is false.",
                },
              }
            : {}),
        }
      } else if (q.type === "choice") {
        questionsMap[q.id] = {
          type: "choice",
          instructions: q.instructions,
          criteria: q.options,
        }
      } else {
        questionsMap[q.id] = {
          type: "score",
          instructions: q.instructions,
          criteria: q.levels,
        }
      }
    }

    const inputPayload = parsed.image
      ? [
          { type: "text" as const, text: `${parsed.inputText}\n` },
          {
            type: "image" as const,
            data: parsed.image.base64,
            mime_type: parsed.image.mimeType,
            resolution: "low" as const,
          },
        ]
      : parsed.inputText

    const result = await decisionsAi.decisions.create({
      model: "gemini-decision-2",
      input: inputPayload,
      questions: questionsMap as Record<string, never>,
    })

    if (!result.answers) {
      throw new Error("Sovereign Oracle blocked or returned empty decision answers.")
    }

    res.json({
      model: "cr-oracle-verdict",
      answers: result.answers,
    })
  } catch (err) {
    if (err instanceof z.ZodError) {
      res.status(400).json({ error: err.issues[0]?.message || "Invalid verdict request" })
      return
    }
    const { status, message } = extractErrorDetails(err)
    res.status(status).json({ error: message })
  }
})

app.post("/api/studio/embed-match", async (req, res) => {
  try {
    const parsed = EmbedMatchSchema.parse(req.body)
    if (!parsed.queryText?.trim() && !parsed.queryImage) {
      res.status(400).json({ error: "Provide queryText or queryImage for Vector Cipher matching." })
      return
    }

    const ai = getAi()
    const queryContents = parsed.queryImage
      ? [
          ...(parsed.queryText?.trim() ? [{ text: parsed.queryText.trim() }] : []),
          {
            inlineData: {
              mimeType: parsed.queryImage.mimeType,
              data: parsed.queryImage.base64,
            },
          },
        ]
      : (parsed.queryText?.trim() ?? "")

    const [queryRes, candRes] = await Promise.all([
      ai.models.embedContent({
        model: "gemini-embedding-2",
        contents: queryContents,
      }),
      ai.models.embedContent({
        model: "gemini-embedding-2",
        contents: parsed.candidates.map((c) => `${c.title}: ${c.text}`),
      }),
    ])

    const queryVec = queryRes.embeddings?.[0]?.values ?? []
    const candVecs = candRes.embeddings ?? []

    if (queryVec.length === 0) {
      throw new Error("Vector Cipher returned empty query embedding.")
    }

    const ranked = parsed.candidates
      .map((cand, idx) => {
        const vec = candVecs[idx]?.values ?? []
        const similarity = cosineSimilarity(queryVec, vec)
        return {
          ...cand,
          similarity: Number(similarity.toFixed(4)),
        }
      })
      .sort((a, b) => b.similarity - a.similarity)

    res.json({
      model: "cr-vector-cipher",
      dimensions: queryVec.length,
      matches: ranked,
    })
  } catch (err) {
    if (err instanceof z.ZodError) {
      res.status(400).json({ error: err.issues[0]?.message || "Invalid match request" })
      return
    }
    const { status, message } = extractErrorDetails(err)
    res.status(status).json({ error: message })
  }
})

app.post("/api/studio/analyze-doc", async (req, res) => {
  try {
    const parsed = AnalyzeDocSchema.parse(req.body)
    const ai = getAi()
    const lower = parsed.fileName.toLowerCase()

    const promptBody =
      parsed.outputMode === "qa" && parsed.question?.trim()
        ? `Answer this question using ONLY facts grounded in the uploaded document "${parsed.fileName}":\n${parsed.question.trim()}`
        : parsed.outputMode === "extract"
          ? `Extract key structured facts, entities, dates, risks, metrics, and action items from "${parsed.fileName}".${parsed.question?.trim() ? `\nFocus on: ${parsed.question.trim()}` : ""}`
          : `Summarize "${parsed.fileName}" with an executive overview, critical findings, risks, and structured metadata.${parsed.question?.trim() ? `\nAlso address: ${parsed.question.trim()}` : ""}`

    let inputBlocks:
      | string
      | Array<
          | { type: "document"; mime_type: string; data: string }
          | { type: "text"; text: string }
        >

    if (lower.endsWith(".pdf") || parsed.mimeType === "application/pdf") {
      inputBlocks = [
        {
          type: "document",
          mime_type: "application/pdf",
          data: parsed.base64,
        },
        {
          type: "text",
          text: promptBody,
        },
      ]
    } else {
      const converted = convertToMarkdownMarkItDown({
        fileName: parsed.fileName,
        mimeType: parsed.mimeType,
        base64: parsed.base64,
      })
      if (!converted.markdown.trim()) {
        res.status(400).json({ error: `Could not extract readable Markdown from ${parsed.fileName}.` })
        return
      }
      inputBlocks = `${promptBody}\n\n--- MARKITDOWN EXTRACT (${parsed.fileName} · ${converted.formatDetected}) ---\n${converted.markdown}`
    }

    const { interaction, usedModel, fallbackUsed } = await runInteractionWithFallback(
      ai,
      "gemini-helium",
      undefined,
      (candidateModel) => ({
        model: candidateModel,
        input: inputBlocks,
        system_instruction:
          "You are Crimson Pulse Document Intelligence inside Code Red. Produce accurate, source-grounded analysis without inventing facts absent from the uploaded file.",
        store: false,
        response_format: {
          type: "text",
          mime_type: "application/json",
          schema: {
            type: "object",
            properties: {
              title: { type: "string" },
              summary: { type: "string" },
              keyPoints: { type: "array", items: { type: "string" } },
              entities: { type: "array", items: { type: "string" } },
              answer: { type: "string" },
            },
            required: ["title", "summary", "keyPoints", "entities", "answer"],
          },
        },
      }),
    )

    const data = parseJsonSafe<{
      title: string
      summary: string
      keyPoints: string[]
      entities: string[]
      answer: string
    }>(interaction.output_text)

    res.json({
      model: toCodeRedAlias(usedModel),
      fallbackUsed,
      fileName: parsed.fileName,
      ...data,
    })
  } catch (err) {
    if (err instanceof z.ZodError) {
      res.status(400).json({ error: err.issues[0]?.message || "Invalid document analysis request" })
      return
    }
    const { status, message } = extractErrorDetails(err)
    res.status(status).json({ error: message })
  }
})

app.post("/api/studio/publish", (req, res) => {
  try {
    const parsed = PublishSchema.parse(req.body)
    const slug = sanitizePublishSlug(parsed.customSlug, parsed.title)
    const item: PublishedSystem = {
      slug,
      title: parsed.title.trim(),
      summary: (parsed.summary ?? "").trim(),
      entryHtml: parsed.entryHtml,
      model: parsed.model?.trim() || "cr-bloodcore-r4",
      publishedAt: new Date().toISOString(),
      views: publishedStore.get(slug)?.views ?? 0,
    }
    publishedStore.set(slug, item)
    savePublishedStore()

    res.json({
      slug: item.slug,
      path: `/cr/${item.slug}`,
      title: item.title,
      summary: item.summary,
      model: item.model,
      publishedAt: item.publishedAt,
      views: item.views,
    })
  } catch (err) {
    if (err instanceof z.ZodError) {
      res.status(400).json({ error: err.issues[0]?.message || "Invalid publish payload" })
      return
    }
    res.status(500).json({ error: "Could not publish Code Red URL." })
  }
})

// ---------------------------------------------------------------------------
// Code Red Arsenal Toolkit Endpoints (Automatic + Interactive Studio)
// ---------------------------------------------------------------------------
app.get("/api/toolkit/status", (_req, res) => {
  const llama = getLlamaCppConfig()
  res.json({
    llamaCpp: {
      configured: llama.configured,
      model: llama.configured ? llama.model : null,
    },
    browserUseDaemon: {
      configured: Boolean(process.env.BROWSER_USE_API_URL?.trim()),
    },
    builtInEngines: [
      "llmlingua",
      "repomix",
      "markitdown",
      "browser-use",
      "awesome-mcp",
      "awesome-selfhosted",
      "rea",
      "caveman",
      "tokensave",
      "awesome",
    ],
  })
})

app.post("/api/toolkit/compress", (req, res) => {
  const schema = z.object({ text: z.string().min(1).max(60_000) })
  const parsed = schema.safeParse(req.body)
  if (!parsed.success) {
    res.status(400).json({ error: "Provide text to compress." })
    return
  }
  res.json(compressPromptLLMLingua(parsed.data.text))
})

app.post("/api/toolkit/repomix", (req, res) => {
  const schema = z.object({
    title: z.string().max(120).optional(),
    format: z.enum(["xml", "markdown"]).default("xml"),
    files: z
      .array(
        z.object({
          path: z.string().min(1).max(200),
          language: z.string().max(40).default("text"),
          content: z.string().max(250_000),
        }),
      )
      .min(1)
      .max(40),
  })
  const parsed = schema.safeParse(req.body)
  if (!parsed.success) {
    res.status(400).json({ error: "Provide at least one valid file to pack." })
    return
  }
  const packed = packFilesRepomix(parsed.data.files, {
    title: parsed.data.title,
    format: parsed.data.format,
  })
  const graph = buildTokenSaveGraph(parsed.data.files)
  res.json({ ...packed, tokenSaveGraph: graph })
})

app.post("/api/toolkit/markitdown", (req, res) => {
  const schema = z.object({
    fileName: z.string().min(1).max(200),
    mimeType: z.string().max(120).optional(),
    contentText: z.string().max(500_000).optional(),
    base64: z.string().max(12_000_000).optional(),
  })
  const parsed = schema.safeParse(req.body)
  if (!parsed.success || (!parsed.data.contentText && !parsed.data.base64)) {
    res.status(400).json({ error: "Provide file content or text to convert." })
    return
  }
  res.json(convertToMarkdownMarkItDown(parsed.data))
})

app.post("/api/toolkit/rea", async (req, res) => {
  const schema = z.object({
    targetName: z.string().max(180).optional(),
    code: z.string().max(300_000).optional(),
    url: z.string().max(500).optional(),
  })
  const parsed = schema.safeParse(req.body)
  if (!parsed.success || (!parsed.data.code?.trim() && !parsed.data.url?.trim())) {
    res.status(400).json({ error: "Provide source code or a public http(s) URL to analyze." })
    return
  }
  try {
    if (parsed.data.url?.trim()) {
      const snap = await fetchBrowserSnapshot(parsed.data.url.trim())
      const analysis = analyzeCodeREA(
        `${snap.markdown}\n${snap.interactiveElements.map((e) => `<${e.tag}>${e.label}</${e.tag}> ${e.href || ""}`).join("\n")}`,
        snap.finalUrl,
      )
      res.json({ ...analysis, snapshotTitle: snap.title, usedDaemon: snap.usedDaemon })
      return
    }
    res.json(analyzeCodeREA(parsed.data.code || "", parsed.data.targetName || "pasted-artifact"))
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : "Could not analyze target." })
  }
})

app.post("/api/toolkit/browser-snapshot", async (req, res) => {
  const schema = z.object({ url: z.string().min(8).max(500) })
  const parsed = schema.safeParse(req.body)
  if (!parsed.success) {
    res.status(400).json({ error: "Provide a valid http(s) URL." })
    return
  }
  try {
    const snap = await fetchBrowserSnapshot(parsed.data.url)
    res.json(snap)
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : "Could not fetch URL." })
  }
})

app.post("/api/toolkit/discover", (req, res) => {
  const schema = z.object({ query: z.string().max(4000).default("") })
  const parsed = schema.safeParse(req.body)
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid discovery query." })
    return
  }
  const matches = matchCatalogsForPrompt(parsed.data.query)
  res.json({
    ...matches,
    mcpConfigJson: buildMcpConfigJson(matches.matchedMcp),
  })
})

app.get("/api/studio/published", (_req, res) => {
  const items = Array.from(publishedStore.values())
    .sort((a, b) => b.publishedAt.localeCompare(a.publishedAt))
    .slice(0, 40)
    .map((item) => ({
      slug: item.slug,
      path: `/cr/${item.slug}`,
      title: item.title,
      summary: item.summary,
      model: item.model,
      publishedAt: item.publishedAt,
      views: item.views,
    }))
  res.json({ items })
})

app.get("/cr/:slug", (req, res) => {
  const rawSlug = String(req.params.slug || "").toLowerCase()
  if (!/^[a-z0-9][a-z0-9-]{1,58}[a-z0-9]$/.test(rawSlug)) {
    res.status(404).type("html").send(`<!doctype html>
<html lang="en">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Code Red · Not Found</title>
<style>body{margin:0;background:#050507;color:#f4f4f5;font-family:ui-monospace,Menlo,monospace;display:grid;place-items:center;min-height:100vh}
.card{border:1px solid #27272a;background:#0b0b0f;padding:28px;border-radius:4px;max-width:460px;text-align:center}
.tag{color:#ff1f2d;font-size:12px;letter-spacing:.15em;text-transform:uppercase}
a{display:inline-block;margin-top:16px;padding:8px 14px;background:#ff1f2d;color:#050507;font-weight:700;text-decoration:none;border-radius:2px;font-size:12px}</style></head>
<body><div class="card"><div class="tag">Code Red // 404</div><h2>Deployment Not Found</h2><p style="color:#a1a1aa;font-size:13px">No published Code Red system exists at this URL.</p><a href="/">Open Code Red Builder</a></div></body></html>`)
    return
  }

  const item = publishedStore.get(rawSlug)
  if (!item) {
    res.status(404).type("html").send(`<!doctype html>
<html lang="en">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Code Red · Not Found</title>
<style>body{margin:0;background:#050507;color:#f4f4f5;font-family:ui-monospace,Menlo,monospace;display:grid;place-items:center;min-height:100vh}
.card{border:1px solid #27272a;background:#0b0b0f;padding:28px;border-radius:4px;max-width:460px;text-align:center}
.tag{color:#ff1f2d;font-size:12px;letter-spacing:.15em;text-transform:uppercase}
a{display:inline-block;margin-top:16px;padding:8px 14px;background:#ff1f2d;color:#050507;font-weight:700;text-decoration:none;border-radius:2px;font-size:12px}</style></head>
<body><div class="card"><div class="tag">Code Red // 404</div><h2>Deployment Not Found</h2><p style="color:#a1a1aa;font-size:13px">No published Code Red system exists at /cr/${escapeHtmlText(rawSlug)}.</p><a href="/">Open Code Red Builder</a></div></body></html>`)
    return
  }

  item.views += 1
  savePublishedStore()

  const safeTitle = escapeHtmlText(item.title)
  const safeSlug = escapeHtmlText(item.slug)
  const safeSrcDoc = escapeHtmlAttr(item.entryHtml)

  res.setHeader("Content-Type", "text/html; charset=utf-8")
  res.setHeader("X-Content-Type-Options", "nosniff")
  res.send(`<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${safeTitle} · Code Red Live</title>
  <style>
    * { box-sizing: border-box; }
    html, body { margin: 0; padding: 0; height: 100%; background: #050507; color: #f4f4f5; overflow: hidden; }
    .cr-bar {
      height: 38px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      padding: 0 14px;
      background: #09090d;
      border-bottom: 1px solid #27272a;
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
      font-size: 11px;
    }
    .cr-left { display: flex; align-items: center; gap: 10px; min-width: 0; }
    .cr-dot { width: 8px; height: 8px; border-radius: 999px; background: #ff1f2d; box-shadow: 0 0 8px #ff1f2d; flex-shrink: 0; }
    .cr-badge { color: #ff2d3a; font-weight: 700; letter-spacing: 0.12em; text-transform: uppercase; flex-shrink: 0; }
    .cr-title { color: #fafafa; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .cr-slug { color: #71717a; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .cr-back {
      color: #e4e4e7;
      text-decoration: none;
      border: 1px solid #3f3f46;
      background: #141418;
      padding: 4px 10px;
      border-radius: 2px;
      font-size: 10px;
      text-transform: uppercase;
      letter-spacing: 0.08em;
      flex-shrink: 0;
    }
    .cr-back:hover { border-color: #ff1f2d; color: #ffffff; }
    iframe {
      display: block;
      width: 100%;
      height: calc(100vh - 38px);
      border: 0;
      background: #050507;
    }
  </style>
</head>
<body>
  <header class="cr-bar">
    <div class="cr-left">
      <span class="cr-dot" aria-hidden="true"></span>
      <span class="cr-badge">CODE RED // LIVE</span>
      <span class="cr-title">${safeTitle}</span>
      <span class="cr-slug">/cr/${safeSlug}</span>
    </div>
    <a class="cr-back" href="/">Open Builder</a>
  </header>
  <iframe title="${safeTitle}" sandbox="allow-scripts allow-forms" srcdoc="${safeSrcDoc}"></iframe>
</body>
</html>`)
})

async function attachLiveWebSocketBridge(
  clientWs: WebSocket,
  channel: "live-voice" | "live-translate" | "live-transcribe",
  query: URLSearchParams,
) {
  let session: Awaited<ReturnType<GoogleGenAI["live"]["connect"]>> | null = null
  let closed = false

  const safeSend = (payload: Record<string, unknown>) => {
    if (clientWs.readyState === 1) {
      clientWs.send(JSON.stringify(payload))
    }
  }

  try {
    const liveAi = getBetaAi()

    if (channel === "live-voice") {
      const voiceName = query.get("voice") || "Zephyr"
      const instruction =
        query.get("instruction") ||
        "You are Redline Voice inside Code Red, a sharp, concise cybersecurity and systems engineering voice copilot."

      session = await liveAi.live.connect({
        model: "gemini-4-live",
        config: {
          responseModalities: [Modality.AUDIO],
          speechConfig: {
            voiceConfig: { prebuiltVoiceConfig: { voiceName } },
          },
          inputAudioTranscription: {},
          outputAudioTranscription: {},
          systemInstruction: instruction,
        },
        callbacks: {
          onopen: () => safeSend({ type: "ready", engine: "cr-redline-voice" }),
          onmessage: (message: LiveServerMessage) => {
            const content = message.serverContent
            if (content?.inputTranscription?.text) {
              safeSend({ type: "inputTranscript", text: content.inputTranscription.text })
            }
            if (content?.outputTranscription?.text) {
              safeSend({ type: "outputTranscript", text: content.outputTranscription.text })
            }
            if (content?.interactionStatus) {
              safeSend({ type: "status", status: content.interactionStatus })
            }
            if (content?.interrupted) {
              safeSend({ type: "interrupted", interrupted: true })
            }
            for (const part of content?.modelTurn?.parts ?? []) {
              if (part.inlineData?.data) {
                safeSend({ type: "audio", audio: part.inlineData.data })
              }
            }
          },
          onerror: (err) => {
            safeSend({ type: "error", message: String((err as { message?: string })?.message || "Live voice error") })
          },
          onclose: () => {
            if (!closed) safeSend({ type: "closed" })
          },
        },
      })
    } else if (channel === "live-translate") {
      const targetLanguageCode = query.get("targetLang") || "es"
      const voiceName = query.get("voice") || ""

      session = await liveAi.live.connect({
        model: "gemini-4-live-translate",
        config: {
          responseModalities: [Modality.AUDIO],
          inputAudioTranscription: {},
          outputAudioTranscription: {},
          translationConfig: {
            targetLanguageCode,
            echoTargetLanguage: false,
          },
          ...(voiceName
            ? {
                speechConfig: {
                  voiceConfig: { prebuiltVoiceConfig: { voiceName } },
                },
              }
            : {}),
        },
        callbacks: {
          onopen: () => safeSend({ type: "ready", engine: "cr-babel-wire", targetLanguageCode }),
          onmessage: (message: LiveServerMessage) => {
            const content = message.serverContent
            if (content?.inputTranscription?.text) {
              safeSend({ type: "inputTranscript", text: content.inputTranscription.text })
            }
            if (content?.outputTranscription?.text) {
              safeSend({ type: "outputTranscript", text: content.outputTranscription.text })
            }
            if (content?.interrupted) {
              safeSend({ type: "interrupted", interrupted: true })
            }
            for (const part of content?.modelTurn?.parts ?? []) {
              if (part.inlineData?.data) {
                safeSend({ type: "audio", audio: part.inlineData.data })
              }
            }
          },
          onerror: (err) => {
            safeSend({ type: "error", message: String((err as { message?: string })?.message || "Live translation error") })
          },
          onclose: () => {
            if (!closed) safeSend({ type: "closed" })
          },
        },
      })
    } else {
      const lang = query.get("lang") || ""
      session = await liveAi.live.connect({
        model: "gemini-3.5-transcribe-live",
        config: {
          responseModalities: [Modality.TEXT],
          inputAudioTranscription: {
            languageCodes: lang ? [lang] : [],
          },
        },
        callbacks: {
          onopen: () => safeSend({ type: "ready", engine: "cr-tapwire-stt" }),
          onmessage: (message: LiveServerMessage) => {
            const content = message.serverContent
            if (content?.interimInputTranscription?.text) {
              safeSend({
                type: "interimTranscript",
                text: content.interimInputTranscription.text,
              })
            }
            if (content?.inputTranscription?.text) {
              safeSend({
                type: "transcript",
                text: content.inputTranscription.text,
              })
            }
          },
          onerror: (err) => {
            safeSend({ type: "error", message: String((err as { message?: string })?.message || "Live transcription error") })
          },
          onclose: () => {
            if (!closed) safeSend({ type: "closed" })
          },
        },
      })
    }
  } catch (err) {
    const { message } = extractErrorDetails(err)
    safeSend({ type: "error", message })
    clientWs.close()
    return
  }

  clientWs.on("message", (raw) => {
    if (!session) return
    try {
      const msg = JSON.parse(raw.toString()) as {
        audio?: string
        video?: string
        text?: string
        contextUpdate?: string
      }
      if (msg.audio) {
        session.sendRealtimeInput({
          audio: { data: msg.audio, mimeType: "audio/pcm;rate=16000" },
        })
      }
      if (msg.video) {
        session.sendRealtimeInput({
          video: { data: msg.video, mimeType: "image/jpeg" },
        })
      }
      if (msg.text && channel === "live-voice") {
        session.sendRealtimeInput({ text: msg.text })
      }
      if (msg.contextUpdate && channel === "live-voice") {
        session.sendContextUpdate({ systemInstruction: msg.contextUpdate })
      }
    } catch {
      // Ignore malformed client WS frame
    }
  })

  const cleanup = () => {
    closed = true
    try {
      session?.close()
    } catch {
      // Ignore close errors
    }
    session = null
  }

  clientWs.on("close", cleanup)
  clientWs.on("error", cleanup)
}

async function startServer() {
  const port = Number(process.env.PORT) || 3000
  const isProd = process.env.NODE_ENV === "production"
  const httpServer = http.createServer(app)
  const wss = new WebSocketServer({ noServer: true })

  httpServer.on("upgrade", (req, socket, head) => {
    const url = new URL(req.url || "/", "http://localhost")
    const pathname = url.pathname
    if (
      pathname !== "/ws/live-voice" &&
      pathname !== "/ws/live-translate" &&
      pathname !== "/ws/live-transcribe"
    ) {
      socket.destroy()
      return
    }
    const channel =
      pathname === "/ws/live-voice"
        ? "live-voice"
        : pathname === "/ws/live-translate"
          ? "live-translate"
          : "live-transcribe"

    wss.handleUpgrade(req, socket, head, (ws) => {
      void attachLiveWebSocketBridge(ws, channel, url.searchParams)
    })
  })

  if (!isProd) {
    const { createServer: createViteServer } = await import("vite")
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false, ws: false, watch: null },
      appType: "spa",
    })
    app.get("/@vite/client", async (_req, res, next) => {
      try {
        const result = await vite.transformRequest("/@vite/client")
        if (!result?.code) return next()
        const safeCode = result.code.replace(
          "transport.connect(createHMRHandler(handleMessage));",
          "/* HMR WebSocket disabled in AI Studio preview */",
        )
        res.setHeader("Content-Type", "application/javascript; charset=utf-8")
        res.send(safeCode)
      } catch (err) {
        next(err)
      }
    })
    app.use(vite.middlewares)
  } else {
    const distDir = path.resolve(__dirname, "dist")
    app.use(express.static(distDir))
    app.get("/{*path}", (req, res, next) => {
      if (req.path.startsWith("/api/")) return next()
      const indexFile = path.join(distDir, "index.html")
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile)
        return
      }
      res.status(404).send("Build not found. Run npm run build first.")
    })
  }

  httpServer.listen(port, "0.0.0.0", () => {
    console.log(`Code Red server listening on http://0.0.0.0:${port}`)
  })
}

startServer().catch((err) => {
  console.error("Failed to start server:", err)
  process.exit(1)
})
