import * as React from "react"

const GLYPHS = "ABCDEFGHJKLMNPQRSTUVWXYZ0123456789#$%&*@"

interface SpecialTextProps {
  text: string
  className?: string
  triggerKey?: number
}

export function SpecialText({ text, className = "", triggerKey = 0 }: SpecialTextProps) {
  const [display, setDisplay] = React.useState(text)

  React.useEffect(() => {
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches
    if (reduced) {
      setDisplay(text)
      return
    }

    let frame = 0
    const totalFrames = Math.max(12, text.length * 2)
    let raf = 0

    const tick = () => {
      frame += 1
      const progress = frame / totalFrames
      const resolvedCount = Math.floor(progress * text.length)

      let next = ""
      for (let i = 0; i < text.length; i++) {
        const ch = text[i]
        if (ch === " ") {
          next += " "
        } else if (i < resolvedCount) {
          next += ch
        } else {
          next += GLYPHS[(i * 7 + frame * 3) % GLYPHS.length]
        }
      }
      setDisplay(next)

      if (frame < totalFrames) {
        raf = requestAnimationFrame(tick)
      } else {
        setDisplay(text)
      }
    }

    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [text, triggerKey])

  return <span className={className}>{display}</span>
}
