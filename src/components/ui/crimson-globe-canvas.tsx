import * as React from "react"

interface CrimsonGlobeCanvasProps {
  /** Intensifies spin speed and node activity when building/listening/faulted */
  intensity?: "idle" | "active" | "error"
  className?: string
}

/**
 * Halftone stippled crimson globe, node constellation network, and faint
 * binary telemetry rows matching the obsidian Code Red hero aesthetic.
 */
export function CrimsonGlobeCanvas({ intensity = "idle", className = "" }: CrimsonGlobeCanvasProps) {
  const canvasRef = React.useRef<HTMLCanvasElement | null>(null)
  const intensityRef = React.useRef(intensity)
  intensityRef.current = intensity

  React.useEffect(() => {
    const cv = canvasRef.current
    if (!cv) return
    const ctx = cv.getContext("2d")
    if (!ctx) return

    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches
    let w = 0
    let h = 0
    let dpr = 1
    let raf = 0
    let angle = 0.25

    // Fixed seed-like constellation nodes around the globe arc
    const nodes = [
      { x: 0.56, y: 0.34, s: 2.8 },
      { x: 0.44, y: 0.62, s: 3.4 },
      { x: 0.64, y: 0.19, s: 2.4 },
      { x: 0.79, y: 0.12, s: 3.0 },
      { x: 0.87, y: 0.26, s: 2.2 },
      { x: 0.51, y: 0.52, s: 2.0 },
      { x: 0.72, y: 0.42, s: 2.5 },
      { x: 0.62, y: 0.78, s: 2.6 },
    ]
    const edges = [
      [0, 1],
      [0, 2],
      [2, 3],
      [3, 4],
      [0, 6],
      [1, 5],
      [5, 6],
      [1, 7],
      [6, 4],
      [2, 0],
      [3, 6],
    ]

    const binaryRows = [
      "0010011001100010",
      "010110110001011011",
      "0001001101000100",
      "11001010100100101110",
      "0010100100010101",
      "00101010100011011",
      "010010101110",
      "0011000110",
    ]

    const resize = () => {
      const parent = cv.parentElement
      if (!parent) return
      dpr = Math.min(window.devicePixelRatio || 1, 2)
      w = Math.max(1, parent.clientWidth)
      h = Math.max(1, parent.clientHeight)
      cv.width = Math.round(w * dpr)
      cv.height = Math.round(h * dpr)
      cv.style.width = `${w}px`
      cv.style.height = `${h}px`
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    }

    const draw = (t: number) => {
      ctx.clearRect(0, 0, w, h)
      const mode = intensityRef.current
      const bright = mode === "error" ? "#ff3b4a" : mode === "active" ? "#ff2636" : "#ff1f2d"

      // 1. Faint horizontal binary rows fading out toward left edge
      ctx.font = '500 11px "JetBrains Mono", monospace'
      ctx.textBaseline = "top"
      binaryRows.forEach((row, idx) => {
        const y = 26 + idx * 24
        if (y > h - 10) return
        const drift = reduced ? 0 : Math.sin(t * 0.0005 + idx) * 6
        const baseX = Math.max(8, w * 0.14 + drift)
        for (let c = 0; c < row.length; c++) {
          const x = baseX + c * 11
          const fade = Math.max(0.04, Math.min(0.45, (c / row.length) * 0.52 - idx * 0.03))
          const pulse =
            !reduced && mode === "active" && (c + idx + Math.floor(t / 140)) % 11 === 0 ? 0.35 : 0
          ctx.fillStyle = `rgba(255, 31, 45, ${Math.min(0.85, fade + pulse).toFixed(3)})`
          ctx.fillText(row[c], x, y)
        }
      })

      // 2. Halftone stippled crimson globe anchored bottom-right
      const cx = w * 0.77
      const cy = h * 0.76
      const r = Math.min(w * 0.42, h * 0.74)
      const step = 6

      for (let gx = -r; gx <= r; gx += step) {
        for (let gy = -r; gy <= r; gy += step) {
          const dist2 = gx * gx + gy * gy
          if (dist2 > r * r) continue
          const nx = gx / r
          const ny = gy / r
          const nz = Math.sqrt(Math.max(0, 1 - nx * nx - ny * ny))

          // Rotate longitude slightly for continent-like stipple bands
          const lon = Math.atan2(nx, nz) + angle
          const lat = Math.asin(ny)
          const pattern =
            Math.sin(lon * 3.1 + Math.cos(lat * 2.4) * 1.6) * 0.5 +
            Math.cos(lat * 5.2 - lon * 1.7) * 0.5

          // Rim glow + directional shading from top-right
          const light = Math.max(0, nx * 0.45 - ny * 0.55 + nz * 0.45)
          const rim = Math.pow(1 - nz, 1.8)
          const density = Math.min(1, light * 0.72 + rim * 0.85 + (pattern > 0.15 ? 0.25 : -0.18))
          if (density < 0.22) continue

          const dotSize = Math.min(step * 0.72, density * 3.8)
          const alpha = Math.min(0.95, density * (mode === "error" ? 1.15 : 0.92))
          ctx.fillStyle =
            mode === "error" && Math.random() > 0.92
              ? "rgba(255, 190, 195, 0.9)"
              : `rgba(255, 31, 45, ${alpha.toFixed(3)})`
          ctx.fillRect(cx + gx - dotSize * 0.5, cy + gy - dotSize * 0.5, dotSize, dotSize)
        }
      }

      // 3. Dashed node constellation lines radiating across the globe
      ctx.save()
      ctx.strokeStyle = bright
      ctx.lineWidth = 1
      ctx.setLineDash([2, 3])
      edges.forEach(([aIdx, bIdx]) => {
        const a = nodes[aIdx]
        const b = nodes[bIdx]
        const ax = a.x * w
        const ay = a.y * h
        const bx = b.x * w
        const by = b.y * h
        ctx.globalAlpha = mode === "active" ? 0.75 : 0.52
        ctx.beginPath()
        ctx.moveTo(ax, ay)
        ctx.lineTo(bx, by)
        ctx.stroke()
      })
      ctx.restore()

      // 4. Crisp square crimson nodes
      nodes.forEach((n, idx) => {
        const nx = n.x * w
        const ny = n.y * h
        const pulse = reduced ? 0 : Math.sin(t * 0.004 + idx * 1.4) * 0.9
        const sz = n.s + (mode === "active" ? 0.8 : 0) + pulse * 0.35
        ctx.fillStyle = bright
        ctx.fillRect(nx - sz, ny - sz, sz * 2, sz * 2)
      })
    }

    resize()
    if (reduced) {
      draw(0)
      const ro = new ResizeObserver(() => {
        resize()
        draw(0)
      })
      if (cv.parentElement) ro.observe(cv.parentElement)
      return () => ro.disconnect()
    }

    let last = performance.now()
    const loop = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000)
      last = now
      const speed =
        intensityRef.current === "error"
          ? 0.65
          : intensityRef.current === "active"
            ? 0.32
            : 0.1
      angle += dt * speed
      draw(now)
      raf = requestAnimationFrame(loop)
    }
    const ro = new ResizeObserver(resize)
    if (cv.parentElement) ro.observe(cv.parentElement)
    raf = requestAnimationFrame(loop)

    return () => {
      cancelAnimationFrame(raf)
      ro.disconnect()
    }
  }, [])

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className={`pointer-events-none block h-full w-full ${className}`}
    />
  )
}
