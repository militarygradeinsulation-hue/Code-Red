import * as React from "react"
import DOMPurify from "dompurify"
import {
  ArrowDown,
  ArrowUp,
  Check,
  Copy,
  Download,
  Eye,
  EyeOff,
  Film,
  Image as ImageIcon,
  Layers,
  Loader2,
  Palette,
  RefreshCw,
  Type,
  Video,
} from "lucide-react"
import type { AgentSignal } from "./CodeRedWorkspace"
import {
  copyToClipboard,
  downloadBlob,
  downloadTextFile,
  sanitizeFilename,
} from "../utils/download"

interface VisualArtifact {
  kind: "image" | "video"
  model: string
  title: string
  caption: string
  palette: string[]
  width: number
  height: number
  svgMarkup?: string
  htmlScene?: string
  durationSec?: number
}

interface EditableSvgLayer {
  index: number
  id: string
  name: string
  visible: boolean
  fillOverride: string
}

interface EditableSvgText {
  index: number
  text: string
}

interface ParsedSvgState {
  attrs: Array<{ name: string; value: string }>
  defsHtml: string
  layers: Array<EditableSvgLayer & { outerHtml: string }>
  texts: EditableSvgText[]
}

interface VisualVideoStudioProps {
  onAgentSignal: (signal: AgentSignal) => void
  onLog: (entry: string) => void
}

const STYLE_PRESETS = [
  "Obsidian & Crimson Cybernetic Poster",
  "Monochrome Technical Blueprint & Schematics",
  "Neon Synthwave Grid & Telemetry Waves",
  "Minimalist Geometric Bauhaus Architecture",
]

const ACCENT_SWATCHES = ["#ff1f2d", "#f5f3f0", "#fbbf24", "#34d399", "#38bdf8", "#a855f7"]

function sanitizeSvg(rawSvg: string): string {
  return DOMPurify.sanitize(rawSvg, { USE_PROFILES: { svg: true } })
}

function parseEditableSvg(cleanSvg: string): ParsedSvgState | null {
  try {
    const parser = new DOMParser()
    const doc = parser.parseFromString(cleanSvg, "image/svg+xml")
    const root = doc.querySelector("svg")
    if (!root) return null

    const attrs = Array.from(root.attributes).map((a) => ({
      name: a.name,
      value: a.value,
    }))

    const defsEl = root.querySelector("defs")
    const defsHtml = defsEl ? defsEl.outerHTML : ""

    const directChildren = Array.from(root.children).filter(
      (el) => el.tagName.toLowerCase() !== "defs",
    )

    const layers: Array<EditableSvgLayer & { outerHtml: string }> = directChildren.map(
      (el, idx) => {
        const tag = el.tagName.toLowerCase()
        const id = el.getAttribute("id") || `layer_${idx + 1}`
        const name =
          el.getAttribute("data-layer-name") ||
          el.getAttribute("id")?.replace(/[_-]+/g, " ") ||
          `${tag.toUpperCase()} Layer ${idx + 1}`
        const visible = el.getAttribute("display") !== "none"
        return {
          index: idx,
          id,
          name,
          visible,
          fillOverride: "",
          outerHtml: el.outerHTML,
        }
      },
    )

    const texts: EditableSvgText[] = Array.from(root.querySelectorAll("text")).map(
      (t, idx) => ({
        index: idx,
        text: (t.textContent || "").trim(),
      }),
    )

    return { attrs, defsHtml, layers, texts }
  } catch {
    return null
  }
}

function serializeEditedSvg(state: ParsedSvgState): string {
  const doc = document.implementation.createDocument("http://www.w3.org/2000/svg", "svg", null)
  const root = doc.documentElement
  for (const a of state.attrs) {
    root.setAttribute(a.name, a.value)
  }

  const parser = new DOMParser()
  if (state.defsHtml) {
    const defsDoc = parser.parseFromString(
      `<svg xmlns="http://www.w3.org/2000/svg">${state.defsHtml}</svg>`,
      "image/svg+xml",
    )
    const defsNode = defsDoc.querySelector("defs")
    if (defsNode) root.appendChild(doc.importNode(defsNode, true))
  }

  for (const layer of state.layers) {
    const layerDoc = parser.parseFromString(
      `<svg xmlns="http://www.w3.org/2000/svg">${layer.outerHtml}</svg>`,
      "image/svg+xml",
    )
    const el = layerDoc.documentElement.firstElementChild
    if (!el) continue
    if (!layer.visible) {
      el.setAttribute("display", "none")
    } else if (el.getAttribute("display") === "none") {
      el.removeAttribute("display")
    }
    if (layer.fillOverride) {
      el.setAttribute("fill", layer.fillOverride)
      el.querySelectorAll("path,rect,circle,polygon,text").forEach((child) => {
        if (child.getAttribute("fill") && child.getAttribute("fill") !== "none") {
          child.setAttribute("fill", layer.fillOverride)
        }
      })
    }
    root.appendChild(doc.importNode(el, true))
  }

  const textEls = Array.from(root.querySelectorAll("text"))
  state.texts.forEach((t, idx) => {
    if (textEls[idx]) {
      textEls[idx].textContent = t.text
    }
  })

  return sanitizeSvg(new XMLSerializer().serializeToString(root))
}

function injectRecorderBridge(htmlScene: string, durationSec: number): string {
  const bridgeScript = `<script>
window.addEventListener("message", function (ev) {
  if (!ev.data || ev.data.type !== "cr-start-record") return;
  var canvas = document.getElementById("stage") || document.querySelector("canvas");
  if (!canvas || typeof canvas.captureStream !== "function" || typeof MediaRecorder === "undefined") {
    window.parent.postMessage({ type: "cr-record-error", error: "Canvas MediaRecorder unavailable in this browser." }, "*");
    return;
  }
  try {
    var stream = canvas.captureStream(30);
    var mime = MediaRecorder.isTypeSupported("video/webm;codecs=vp9")
      ? "video/webm;codecs=vp9"
      : "video/webm";
    var recorder = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 4000000 });
    var chunks = [];
    recorder.ondataavailable = function (e) { if (e.data && e.data.size > 0) chunks.push(e.data); };
    recorder.onstop = function () {
      var blob = new Blob(chunks, { type: "video/webm" });
      blob.arrayBuffer().then(function (buf) {
        window.parent.postMessage({ type: "cr-record-done", buffer: buf, mimeType: "video/webm" }, "*", [buf]);
      });
    };
    recorder.start();
    setTimeout(function () {
      if (recorder.state !== "inactive") recorder.stop();
    }, ${(Math.min(20, Math.max(3, durationSec)) * 1000).toFixed(0)});
  } catch (err) {
    window.parent.postMessage({ type: "cr-record-error", error: String(err && err.message || err) }, "*");
  }
});
</script>`

  if (htmlScene.includes("</body>")) {
    return htmlScene.replace("</body>", `${bridgeScript}</body>`)
  }
  return `${htmlScene}\n${bridgeScript}`
}

export function VisualVideoStudio({ onAgentSignal, onLog }: VisualVideoStudioProps) {
  const [kind, setKind] = React.useState<"image" | "video">("image")
  const [prompt, setPrompt] = React.useState(
    "Orbital zero-trust telemetry sphere rotating above an obsidian cybernetic grid",
  )
  const [style, setStyle] = React.useState(STYLE_PRESETS[0])
  const [aspectRatio, setAspectRatio] = React.useState<"16:9" | "1:1" | "9:16">("16:9")
  const [durationSec, setDurationSec] = React.useState(8)
  const [loading, setLoading] = React.useState(false)
  const [recording, setRecording] = React.useState(false)
  const [error, setError] = React.useState<string | null>(null)
  const [artifact, setArtifact] = React.useState<VisualArtifact | null>(null)
  const [parsedSvg, setParsedSvg] = React.useState<ParsedSvgState | null>(null)
  const [copied, setCopied] = React.useState(false)

  const iframeRef = React.useRef<HTMLIFrameElement | null>(null)

  const liveSvgMarkup = React.useMemo(() => {
    if (parsedSvg) return serializeEditedSvg(parsedSvg)
    if (artifact?.svgMarkup) return sanitizeSvg(artifact.svgMarkup)
    return ""
  }, [parsedSvg, artifact])

  React.useEffect(() => {
    const onMessage = (ev: MessageEvent) => {
      if (!ev.data || typeof ev.data !== "object") return
      if (ev.data.type === "cr-record-done" && ev.data.buffer) {
        setRecording(false)
        const blob = new Blob([ev.data.buffer], { type: ev.data.mimeType || "video/webm" })
        const name = `${sanitizeFilename(artifact?.title || "codered-motion")}.webm`
        downloadBlob(blob, name)
        onLog(`Exported video file: ${name}`)
        onAgentSignal({
          state: "speaking",
          note: `Exported ${name}`,
          ripple: true,
          durationMs: 2200,
        })
      } else if (ev.data.type === "cr-record-error") {
        setRecording(false)
        setError(ev.data.error || "Video export failed.")
      }
    }
    window.addEventListener("message", onMessage)
    return () => window.removeEventListener("message", onMessage)
  }, [artifact, onAgentSignal, onLog])

  const generateVisual = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!prompt.trim() || loading) return
    setLoading(true)
    setError(null)
    onLog(
      kind === "image"
        ? "Synthesizing editable layered SVG via Shard Vector..."
        : "Synthesizing 60fps Canvas motion scene via Crimson Pulse...",
    )
    onAgentSignal({
      state: "thinking",
      note: kind === "image" ? "Composing editable SVG layers" : "Synthesizing 60fps Canvas motion",
      ripple: true,
    })

    try {
      const res = await fetch("/api/studio/visual-studio", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          kind,
          prompt: prompt.trim(),
          style,
          aspectRatio,
          durationSec,
          model: "cr-crimson-pulse",
        }),
      })
      const data = await res.json()
      if (!res.ok) {
        throw new Error(data.error || `HTTP ${res.status}`)
      }
      const nextArtifact = data as VisualArtifact
      if (nextArtifact.kind === "image" && nextArtifact.svgMarkup) {
        const clean = sanitizeSvg(nextArtifact.svgMarkup)
        nextArtifact.svgMarkup = clean
        setParsedSvg(parseEditableSvg(clean))
      } else {
        setParsedSvg(null)
      }
      setArtifact(nextArtifact)
      if (data.fallbackUsed) {
        onLog("Primary engine busy — rendered via lower-tier fallback engine")
      }
      onLog(`Rendered ${data.title} (${data.width}x${data.height})`)
      onAgentSignal({
        state: "speaking",
        note: `Visual ready: ${data.title}`,
        ripple: true,
        durationMs: 2400,
      })
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Visual generation failed"
      setError(msg)
      onLog(`WARNING: ${msg}`)
      onAgentSignal({
        state: "error",
        note: msg,
        pulse: true,
        durationMs: 2600,
      })
    } finally {
      setLoading(false)
    }
  }

  const toggleLayerVisibility = (idx: number) => {
    setParsedSvg((prev) =>
      prev
        ? {
            ...prev,
            layers: prev.layers.map((l, i) => (i === idx ? { ...l, visible: !l.visible } : l)),
          }
        : prev,
    )
  }

  const moveLayer = (idx: number, dir: -1 | 1) => {
    setParsedSvg((prev) => {
      if (!prev) return prev
      const nextIdx = idx + dir
      if (nextIdx < 0 || nextIdx >= prev.layers.length) return prev
      const copy = [...prev.layers]
      const [item] = copy.splice(idx, 1)
      copy.splice(nextIdx, 0, item)
      return { ...prev, layers: copy }
    })
  }

  const setLayerFill = (idx: number, color: string) => {
    setParsedSvg((prev) =>
      prev
        ? {
            ...prev,
            layers: prev.layers.map((l, i) =>
              i === idx ? { ...l, fillOverride: l.fillOverride === color ? "" : color } : l,
            ),
          }
        : prev,
    )
  }

  const updateTextNode = (idx: number, value: string) => {
    setParsedSvg((prev) =>
      prev
        ? {
            ...prev,
            texts: prev.texts.map((t, i) => (i === idx ? { ...t, text: value } : t)),
          }
        : prev,
    )
  }

  const downloadPngFromSvg = () => {
    if (!liveSvgMarkup || !artifact) return
    const svgBlob = new Blob([liveSvgMarkup], {
      type: "image/svg+xml;charset=utf-8",
    })
    const url = URL.createObjectURL(svgBlob)
    const img = new Image()
    img.onload = () => {
      const canvas = document.createElement("canvas")
      canvas.width = artifact.width || 1280
      canvas.height = artifact.height || 720
      const ctx = canvas.getContext("2d")
      if (ctx) {
        ctx.fillStyle = "#050507"
        ctx.fillRect(0, 0, canvas.width, canvas.height)
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
        canvas.toBlob((pngBlob) => {
          if (pngBlob) {
            const name = `${sanitizeFilename(artifact.title)}.png`
            downloadBlob(pngBlob, name)
            onLog(`Downloaded PNG image: ${name}`)
          }
        }, "image/png")
      }
      URL.revokeObjectURL(url)
    }
    img.onerror = () => {
      URL.revokeObjectURL(url)
      setError("Could not rasterize SVG to PNG; try downloading SVG directly.")
    }
    img.src = url
  }

  const handleRecordVideo = () => {
    if (!iframeRef.current?.contentWindow || recording) return
    setRecording(true)
    setError(null)
    onLog(`Recording ${artifact?.durationSec ?? durationSec}s WebM video from live Canvas...`)
    iframeRef.current.contentWindow.postMessage({ type: "cr-start-record" }, "*")
  }

  const handleCopyCode = async () => {
    const code = kind === "image" ? liveSvgMarkup : artifact?.htmlScene
    if (!code) return
    const ok = await copyToClipboard(code)
    if (ok) {
      setCopied(true)
      onLog("Copied visual source code to clipboard")
      window.setTimeout(() => setCopied(false), 1800)
    }
  }

  return (
    <div className="mt-5 space-y-4">
      <form
        onSubmit={generateVisual}
        className="rounded-[4px] border border-[#ff1f2d] bg-[#070709] p-4 sm:p-5 shadow-[0_0_32px_rgba(255,31,45,0.08)]"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-800/90 pb-3">
          <div className="flex items-center gap-2 font-mono text-xs">
            <button
              type="button"
              onClick={() => setKind("image")}
              className={`inline-flex items-center gap-1.5 rounded-[3px] px-3 py-1.5 transition-colors ${
                kind === "image"
                  ? "bg-[#ff1f2d] text-[#050507] font-bold"
                  : "border border-zinc-800 bg-[#0d0c10] text-zinc-300 hover:text-white"
              }`}
            >
              <ImageIcon className="h-3.5 w-3.5" />
              <span>Editable Vector Layers (SVG + PNG)</span>
            </button>
            <button
              type="button"
              onClick={() => setKind("video")}
              className={`inline-flex items-center gap-1.5 rounded-[3px] px-3 py-1.5 transition-colors ${
                kind === "video"
                  ? "bg-[#ff1f2d] text-[#050507] font-bold"
                  : "border border-zinc-800 bg-[#0d0c10] text-zinc-300 hover:text-white"
              }`}
            >
              <Video className="h-3.5 w-3.5" />
              <span>Motion Video (Canvas → WebM)</span>
            </button>
          </div>
          <span className="font-mono text-[10px] tracking-[0.12em] text-zinc-400 uppercase">
            Engine: {kind === "image" ? "Shard Vector" : "Crimson Pulse"}
          </span>
        </div>

        <textarea
          rows={2}
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
          placeholder={
            kind === "image"
              ? "Describe the multi-layered vector artwork or editable infographic to generate..."
              : "Describe the 60fps animated motion scene to render & export..."
          }
          className="mt-3 w-full resize-none bg-transparent font-mono text-sm text-zinc-100 placeholder:text-zinc-500 focus:outline-none"
        />

        <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5 font-mono text-xs">
            <select
              aria-label="Visual style"
              value={style}
              onChange={(e) => setStyle(e.target.value)}
              className="h-9 rounded-[4px] border border-zinc-700 bg-[#0d0c10] px-2.5 text-xs text-zinc-200 focus:border-[#ff1f2d] focus:outline-none"
            >
              {STYLE_PRESETS.map((s) => (
                <option key={s} value={s} className="bg-[#0d0c10]">
                  {s}
                </option>
              ))}
            </select>

            <select
              aria-label="Aspect ratio"
              value={aspectRatio}
              onChange={(e) => setAspectRatio(e.target.value as "16:9" | "1:1" | "9:16")}
              className="h-9 rounded-[4px] border border-zinc-700 bg-[#0d0c10] px-2.5 text-xs text-zinc-200 focus:border-[#ff1f2d] focus:outline-none"
            >
              <option value="16:9">16:9 Widescreen</option>
              <option value="1:1">1:1 Square</option>
              <option value="9:16">9:16 Vertical</option>
            </select>

            {kind === "video" && (
              <select
                aria-label="Video duration"
                value={durationSec}
                onChange={(e) => setDurationSec(Number(e.target.value))}
                className="h-9 rounded-[4px] border border-zinc-700 bg-[#0d0c10] px-2.5 text-xs text-zinc-200 focus:border-[#ff1f2d] focus:outline-none"
              >
                <option value={5}>5s Loop</option>
                <option value={8}>8s Loop</option>
                <option value={12}>12s Loop</option>
                <option value={15}>15s Loop</option>
              </select>
            )}
          </div>

          <button
            type="submit"
            disabled={loading}
            className="inline-flex h-9 items-center gap-2 rounded-[3px] bg-[#ff1f2d] px-5 font-mono text-xs font-bold tracking-[0.08em] text-[#050507] transition-colors hover:bg-[#ff3b4a] disabled:opacity-60 whitespace-nowrap"
          >
            {loading ? <RefreshCw className="h-3.5 w-3.5 animate-spin" /> : null}
            <span>{kind === "image" ? "GENERATE LAYERS →" : "RENDER MOTION →"}</span>
          </button>
        </div>
      </form>

      {error && (
        <div className="rounded-[4px] border border-[#ff1f2d]/60 bg-[#ff1f2d]/10 px-4 py-2.5 font-mono text-xs text-[#ff6b75]">
          {error}
        </div>
      )}

      <div className="rounded-[4px] border border-zinc-800 bg-[#070709] p-4">
        {!artifact ? (
          <div className="flex h-[260px] flex-col items-center justify-center text-center">
            <Film className="h-10 w-10 text-[#ff1f2d]/70" />
            <p className="mt-2 font-mono text-xs text-zinc-400">
              Compose editable multi-layer SVG graphics with live layer/text editing or exportable 60fps WebM motion.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-800/80 pb-3">
              <div>
                <h3 className="font-mono text-sm font-semibold text-white">{artifact.title}</h3>
                <p className="font-mono text-[11px] text-zinc-400">{artifact.caption}</p>
              </div>
              <div className="flex flex-wrap items-center gap-2 font-mono text-[11px]">
                {artifact.palette?.slice(0, 5).map((hex) => (
                  <span
                    key={hex}
                    title={hex}
                    className="inline-block h-4 w-4 rounded-[2px] border border-zinc-700"
                    style={{ backgroundColor: hex }}
                  />
                ))}
                <button
                  type="button"
                  onClick={handleCopyCode}
                  className="inline-flex items-center gap-1 rounded-[2px] border border-zinc-700 bg-zinc-900 px-2.5 py-1 text-zinc-200 hover:border-zinc-500"
                >
                  {copied ? <Check className="h-3 w-3 text-emerald-400" /> : <Copy className="h-3 w-3" />}
                  <span>{copied ? "Copied" : "Copy Source"}</span>
                </button>
                {artifact.kind === "image" && liveSvgMarkup && (
                  <>
                    <button
                      type="button"
                      onClick={() =>
                        downloadTextFile(
                          liveSvgMarkup,
                          `${sanitizeFilename(artifact.title)}.svg`,
                          "image/svg+xml;charset=utf-8",
                        )
                      }
                      className="inline-flex items-center gap-1 rounded-[2px] border border-zinc-700 bg-zinc-900 px-2.5 py-1 text-zinc-200 hover:border-zinc-500"
                    >
                      <Download className="h-3 w-3" />
                      <span>.SVG</span>
                    </button>
                    <button
                      type="button"
                      onClick={downloadPngFromSvg}
                      className="inline-flex items-center gap-1 rounded-[2px] bg-[#ff1f2d] px-2.5 py-1 font-bold text-[#050507] hover:bg-[#ff3b4a]"
                    >
                      <Download className="h-3 w-3" />
                      <span>.PNG</span>
                    </button>
                  </>
                )}
                {artifact.kind === "video" && artifact.htmlScene && (
                  <>
                    <button
                      type="button"
                      onClick={() =>
                        downloadTextFile(
                          artifact.htmlScene!,
                          `${sanitizeFilename(artifact.title)}.html`,
                          "text/html;charset=utf-8",
                        )
                      }
                      className="inline-flex items-center gap-1 rounded-[2px] border border-zinc-700 bg-zinc-900 px-2.5 py-1 text-zinc-200 hover:border-zinc-500"
                    >
                      <Download className="h-3 w-3" />
                      <span>.HTML</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleRecordVideo}
                      disabled={recording}
                      className="inline-flex items-center gap-1.5 rounded-[2px] bg-[#ff1f2d] px-3 py-1 font-bold text-[#050507] hover:bg-[#ff3b4a] disabled:opacity-60"
                    >
                      {recording ? (
                        <Loader2 className="h-3 w-3 animate-spin" />
                      ) : (
                        <Download className="h-3 w-3" />
                      )}
                      <span>
                        {recording
                          ? `Recording ${artifact.durationSec ?? durationSec}s...`
                          : "Export .WebM"}
                      </span>
                    </button>
                  </>
                )}
              </div>
            </div>

            {artifact.kind === "image" && liveSvgMarkup ? (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
                <div className="lg:col-span-8 flex justify-center overflow-hidden rounded-[2px] border border-zinc-800 bg-[#050507] p-3">
                  <div
                    className="w-full max-h-[420px] flex items-center justify-center [&>svg]:max-h-[390px] [&>svg]:w-auto [&>svg]:h-auto"
                    dangerouslySetInnerHTML={{ __html: liveSvgMarkup }}
                  />
                </div>

                {/* Live Editable SVG Layers & Text Inspector */}
                <div className="lg:col-span-4 rounded-[3px] border border-zinc-800 bg-[#0b0a0e] p-3 space-y-3 font-mono text-xs max-h-[420px] overflow-y-auto">
                  <div className="flex items-center gap-1.5 text-[10px] uppercase tracking-[0.14em] text-zinc-400">
                    <Layers className="h-3.5 w-3.5 text-[#ff1f2d]" />
                    <span>Editable SVG Layers ({parsedSvg?.layers.length ?? 0})</span>
                  </div>

                  {parsedSvg?.layers.map((layer, idx) => (
                    <div
                      key={`${layer.id}-${idx}`}
                      className="rounded-[2px] border border-zinc-800 bg-[#050507] p-2 space-y-1.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate text-[11px] text-zinc-200">{layer.name}</span>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => moveLayer(idx, -1)}
                            disabled={idx === 0}
                            title="Move layer up"
                            className="p-1 text-zinc-400 hover:text-white disabled:opacity-30"
                          >
                            <ArrowUp className="h-3 w-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() => moveLayer(idx, 1)}
                            disabled={idx === parsedSvg.layers.length - 1}
                            title="Move layer down"
                            className="p-1 text-zinc-400 hover:text-white disabled:opacity-30"
                          >
                            <ArrowDown className="h-3 w-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() => toggleLayerVisibility(idx)}
                            title={layer.visible ? "Hide layer" : "Show layer"}
                            className="p-1 text-zinc-300 hover:text-[#ff3b4a]"
                          >
                            {layer.visible ? (
                              <Eye className="h-3.5 w-3.5" />
                            ) : (
                              <EyeOff className="h-3.5 w-3.5 text-zinc-600" />
                            )}
                          </button>
                        </div>
                      </div>
                      <div className="flex items-center gap-1">
                        <Palette className="h-3 w-3 text-zinc-500 mr-1" />
                        {ACCENT_SWATCHES.map((hex) => (
                          <button
                            key={hex}
                            type="button"
                            onClick={() => setLayerFill(idx, hex)}
                            title={`Tint layer ${hex}`}
                            className={`h-3.5 w-3.5 rounded-[2px] border ${
                              layer.fillOverride === hex ? "border-white scale-110" : "border-zinc-700"
                            }`}
                            style={{ backgroundColor: hex }}
                          />
                        ))}
                      </div>
                    </div>
                  ))}

                  {parsedSvg && parsedSvg.texts.length > 0 && (
                    <div className="pt-2 border-t border-zinc-800 space-y-2">
                      <div className="flex items-center gap-1.5 text-[10px] uppercase tracking-[0.14em] text-zinc-400">
                        <Type className="h-3.5 w-3.5 text-[#ff1f2d]" />
                        <span>Live SVG Typography</span>
                      </div>
                      {parsedSvg.texts.map((t, idx) => (
                        <input
                          key={idx}
                          type="text"
                          value={t.text}
                          onChange={(e) => updateTextNode(idx, e.target.value)}
                          className="w-full rounded-[2px] border border-zinc-800 bg-[#050507] px-2 py-1 text-[11px] text-zinc-100 focus:border-[#ff1f2d] focus:outline-none"
                        />
                      ))}
                    </div>
                  )}
                </div>
              </div>
            ) : artifact.htmlScene ? (
              <div className="overflow-hidden rounded-[2px] border border-zinc-800 bg-[#050507]">
                <iframe
                  ref={iframeRef}
                  title={artifact.title}
                  sandbox="allow-scripts"
                  srcDoc={injectRecorderBridge(
                    artifact.htmlScene,
                    artifact.durationSec ?? durationSec,
                  )}
                  className="h-[360px] w-full border-0 bg-[#050507]"
                />
              </div>
            ) : null}
          </div>
        )}
      </div>
    </div>
  )
}
