/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import * as React from "react"
import { Menu, X } from "lucide-react"
import { ActionModal } from "./components/ActionModal"
import {
  CodeRedWorkspace,
  type AgentSignal,
  type SandboxBuild,
} from "./components/CodeRedWorkspace"
import { PricingModal } from "./components/PricingModal"
import { WorkspaceModal } from "./components/WorkspaceModal"
import { ErrorGlitchToCalm, GlitchPhase } from "./components/ui/mg-hook-glitch"
import type { ParticleAgentState } from "./components/ui/particle-agent"

function StairPixelMark() {
  return (
    <svg viewBox="0 0 18 18" className="h-4 w-4 shrink-0 text-[#ff1f2d]" fill="currentColor" aria-hidden="true">
      <rect x="2" y="12" width="4" height="4" />
      <rect x="6" y="8" width="4" height="4" />
      <rect x="10" y="4" width="4" height="4" />
      <rect x="6" y="12" width="2" height="2" opacity="0.55" />
      <rect x="10" y="8" width="2" height="2" opacity="0.55" />
    </svg>
  )
}

export default function App() {
  const [phase, setPhase] = React.useState<GlitchPhase>("glitching")
  const [progress, setProgress] = React.useState(0)
  const [microGlitch, setMicroGlitch] = React.useState(false)
  const [recoveryCount, setRecoveryCount] = React.useState(0)
  const [mobileMenuOpen, setMobileMenuOpen] = React.useState(false)

  // Reactive Particle Agent state
  const [agentState, setAgentState] = React.useState<ParticleAgentState>("error")
  const [agentNote, setAgentNote] = React.useState("Isolating integrity fault at edge-iad-04")
  const [agentReply, setAgentReply] = React.useState("")
  const [manualOverride, setManualOverride] = React.useState<ParticleAgentState | null>(null)
  const [rippleKey, setRippleKey] = React.useState(0)
  const [pulseKey, setPulseKey] = React.useState(0)

  const [externalBuild, setExternalBuild] = React.useState<SandboxBuild | null>(null)
  const [workspaceTab, setWorkspaceTab] = React.useState<"projects" | "memory" | "settings" | null>(
    null,
  )
  const [pricingOpen, setPricingOpen] = React.useState(false)
  const [modalState, setModalState] = React.useState<{
    open: boolean
    mode: "core" | "pro" | "sales" | "console"
  }>({ open: false, mode: "core" })

  const revertTimerRef = React.useRef<number | null>(null)
  const sleepTimerRef = React.useRef<number | null>(null)
  const glitchRafRef = React.useRef<number>(0)

  const bumpSleepTimer = React.useCallback(() => {
    if (sleepTimerRef.current) window.clearTimeout(sleepTimerRef.current)
    sleepTimerRef.current = window.setTimeout(() => {
      setAgentState((curr) => (curr === "idle" ? "asleep" : curr))
      setAgentNote((curr) =>
        curr.includes("cursor") || curr.includes("Ready")
          ? "Standing by in low-power perimeter watch"
          : curr,
      )
    }, 26_000)
  }, [])

  const handleAgentSignal = React.useCallback(
    (signal: AgentSignal) => {
      if (revertTimerRef.current) {
        window.clearTimeout(revertTimerRef.current)
        revertTimerRef.current = null
      }
      setAgentState(signal.state)
      setAgentNote(signal.note)
      if (signal.reply !== undefined) setAgentReply(signal.reply)
      if (signal.ripple) setRippleKey((k) => k + 1)
      if (signal.pulse) setPulseKey((k) => k + 1)

      if (signal.durationMs && signal.durationMs > 0) {
        revertTimerRef.current = window.setTimeout(() => {
          setAgentState("idle")
          setAgentNote("Environment ready · Awaiting prompt")
        }, signal.durationMs)
      }
      bumpSleepTimer()
    },
    [bumpSleepTimer],
  )

  React.useEffect(() => {
    const wakeFromSleep = () => {
      setAgentState((curr) => {
        if (curr === "asleep") {
          setAgentNote("Environment ready · Awaiting prompt")
          return "idle"
        }
        return curr
      })
      bumpSleepTimer()
    }
    window.addEventListener("pointerdown", wakeFromSleep, { passive: true })
    window.addEventListener("keydown", wakeFromSleep, { passive: true })
    bumpSleepTimer()
    return () => {
      window.removeEventListener("pointerdown", wakeFromSleep)
      window.removeEventListener("keydown", wakeFromSleep)
      if (sleepTimerRef.current) window.clearTimeout(sleepTimerRef.current)
      if (revertTimerRef.current) window.clearTimeout(revertTimerRef.current)
    }
  }, [bumpSleepTimer])

  const runGlitchToCalm = React.useCallback(() => {
    if (glitchRafRef.current) {
      cancelAnimationFrame(glitchRafRef.current)
      glitchRafRef.current = 0
    }
    setMicroGlitch(false)

    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches
    if (reduced) {
      setPhase("calm")
      setProgress(100)
      setAgentState("idle")
      setAgentNote("Environment ready · Awaiting prompt")
      return () => {}
    }

    setPhase("glitching")
    setProgress(2)
    setAgentState("error")
    setAgentNote("Signal jitter detected · Monitoring frame integrity")

    const start = performance.now()
    const totalMs = 4600
    let enteredCrash = false
    let enteredRebuild = false

    const tick = (now: number) => {
      const elapsed = now - start
      const pct = Math.min(100, (elapsed / totalMs) * 100)
      setProgress(pct)

      if (pct < 28) {
        setPhase("glitching")
      } else if (pct < 72) {
        setPhase("crashed")
        if (!enteredCrash) {
          enteredCrash = true
          setAgentState("error")
          setAgentNote("SYSTEM CRASH · Isolating faulted memory page")
          setPulseKey((k) => k + 1)
        }
      } else if (pct < 100) {
        setPhase("rebuilding")
        if (!enteredRebuild) {
          enteredRebuild = true
          setAgentState("streaming")
          setAgentNote("Rehydrating signed Merkle checkpoint")
        }
      } else {
        glitchRafRef.current = 0
        setPhase("calm")
        setRecoveryCount((c) => c + 1)
        handleAgentSignal({
          state: "speaking",
          note: "Environment ready · Awaiting prompt",
          reply: "Recovered cleanly from crash checkpoint.",
          ripple: true,
          durationMs: 2200,
        })
        return
      }
      glitchRafRef.current = requestAnimationFrame(tick)
    }

    glitchRafRef.current = requestAnimationFrame(tick)
    return () => {
      if (glitchRafRef.current) {
        cancelAnimationFrame(glitchRafRef.current)
        glitchRafRef.current = 0
      }
    }
  }, [handleAgentSignal])

  React.useEffect(() => {
    return runGlitchToCalm()
  }, [runGlitchToCalm])

  // Subtle ambient micro-glitch while calm (respects reduced motion)
  React.useEffect(() => {
    if (phase !== "calm") return
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches
    if (reduced) return

    let active = true
    let pulseTimer = 0
    let resetTimer = 0

    const scheduleNext = () => {
      const delay = 14000 + Math.random() * 8000
      pulseTimer = window.setTimeout(() => {
        if (!active) return
        setMicroGlitch(true)
        resetTimer = window.setTimeout(() => {
          if (!active) return
          setMicroGlitch(false)
          scheduleNext()
        }, 160)
      }, delay)
    }

    scheduleNext()
    return () => {
      active = false
      window.clearTimeout(pulseTimer)
      window.clearTimeout(resetTimer)
    }
  }, [phase])

  const statusLabel =
    phase === "glitching"
      ? "SIGNAL UNSTABLE"
      : phase === "crashed"
        ? "SYSTEM CRASHED"
        : phase === "rebuilding"
          ? "REBUILDING"
          : "SYSTEM READY"

  return (
    <ErrorGlitchToCalm
      phase={phase}
      progress={progress}
      microGlitch={microGlitch}
      onSkipToCalm={() => {
        if (glitchRafRef.current) {
          cancelAnimationFrame(glitchRafRef.current)
          glitchRafRef.current = 0
        }
        setPhase("calm")
        setProgress(100)
        setRecoveryCount((c) => c + 1)
        handleAgentSignal({
          state: "idle",
          note: "Environment ready · Awaiting prompt",
          ripple: true,
        })
      }}
    >
      <div className="min-h-screen flex flex-col bg-[#050507] text-zinc-100">
        {/* Clean App Frame Top Bar matching mockup */}
        <header className="sticky top-0 z-40 border-b border-zinc-800/80 bg-[#070709]/95 backdrop-blur-md">
          <div className="mx-auto flex max-w-6xl items-center justify-between gap-6 px-5 sm:px-8 py-3">
            <div className="flex items-center gap-7">
              <a
                href="#"
                aria-label="Code Red home"
                className="flex items-center gap-2 text-white hover:opacity-90 transition-opacity shrink-0"
              >
                <StairPixelMark />
              </a>

              <nav className="hidden sm:flex items-center gap-7 font-mono text-xs text-zinc-200">
                <button
                  type="button"
                  onClick={() => setWorkspaceTab("projects")}
                  className="hover:text-[#ff3b4a] transition-colors whitespace-nowrap"
                >
                  Projects
                </button>
                <button
                  type="button"
                  onClick={() => setWorkspaceTab("memory")}
                  className="hover:text-[#ff3b4a] transition-colors whitespace-nowrap"
                >
                  Memory
                </button>
                <button
                  type="button"
                  onClick={() => setWorkspaceTab("settings")}
                  className="hover:text-[#ff3b4a] transition-colors whitespace-nowrap"
                >
                  Settings
                </button>
                <button
                  type="button"
                  onClick={() => setPricingOpen(true)}
                  className="text-zinc-400 hover:text-white transition-colors whitespace-nowrap"
                >
                  Pricing
                </button>
              </nav>
            </div>

            <div className="flex items-center gap-5 shrink-0">
              <button
                type="button"
                onClick={runGlitchToCalm}
                title="Simulate system fault & self-healing rebuild"
                className="flex items-center gap-2 font-mono text-[11px] tracking-[0.1em] text-zinc-200 hover:text-white transition-colors whitespace-nowrap"
              >
                <span
                  aria-hidden="true"
                  className={`h-2 w-2 rounded-full ${
                    phase === "rebuilding" ? "bg-amber-400" : "bg-[#ff1f2d]"
                  }`}
                />
                <span>{statusLabel}</span>
              </button>

              {/* Desktop subtle console shortcut matching mockup window rhythm */}
              <div className="hidden sm:flex items-center gap-2.5 text-zinc-500">
                <button
                  type="button"
                  onClick={() => setModalState({ open: true, mode: "console" })}
                  className="font-mono text-[11px] hover:text-white transition-colors"
                  title="Open isolated console"
                >
                  [ □ ]
                </button>
              </div>

              {/* Mobile Menu Toggle */}
              <button
                type="button"
                aria-label="Toggle menu"
                onClick={() => setMobileMenuOpen((v) => !v)}
                className="sm:hidden p-1 text-zinc-300 hover:text-white"
              >
                {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
              </button>
            </div>
          </div>

          {mobileMenuOpen && (
            <div className="sm:hidden border-t border-zinc-800/80 bg-[#070709] px-5 py-3 flex flex-col gap-3 font-mono text-xs text-zinc-200">
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false)
                  setWorkspaceTab("projects")
                }}
                className="text-left hover:text-[#ff3b4a]"
              >
                Projects
              </button>
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false)
                  setWorkspaceTab("memory")
                }}
                className="text-left hover:text-[#ff3b4a]"
              >
                Memory
              </button>
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false)
                  setWorkspaceTab("settings")
                }}
                className="text-left hover:text-[#ff3b4a]"
              >
                Settings
              </button>
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false)
                  setPricingOpen(true)
                }}
                className="text-left hover:text-[#ff3b4a]"
              >
                Pricing
              </button>
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false)
                  setModalState({ open: true, mode: "console" })
                }}
                className="text-left text-[#ff3b4a]"
              >
                Launch Console
              </button>
            </div>
          )}
        </header>

        {/* Primary Workspace */}
        <main className="flex-1 bg-[#050507]">
          <CodeRedWorkspace
            agentState={agentState}
            agentNote={agentNote}
            agentReply={agentReply}
            rippleKey={rippleKey}
            pulseKey={pulseKey}
            manualOverride={manualOverride}
            onManualOverride={setManualOverride}
            onAgentSignal={handleAgentSignal}
            externalBuild={externalBuild}
            recoveryCount={recoveryCount}
          />
        </main>

        <WorkspaceModal
          tab={workspaceTab}
          manualOverride={manualOverride}
          onSelectOverride={setManualOverride}
          onLoadBuild={(b) => {
            setExternalBuild({ ...b })
            const el = document.getElementById("sandbox")
            if (el) el.scrollIntoView({ behavior: "smooth", block: "start" })
          }}
          onReplayGlitch={runGlitchToCalm}
          onOpenPricing={() => setPricingOpen(true)}
          onClose={() => setWorkspaceTab(null)}
        />

        <PricingModal
          open={pricingOpen}
          onClose={() => {
            setPricingOpen(false)
            handleAgentSignal({ state: "idle", note: "Environment ready · Awaiting prompt" })
          }}
          onSelectPlan={(mode) => {
            setPricingOpen(false)
            setModalState({ open: true, mode })
          }}
        />

        <ActionModal
          open={modalState.open}
          mode={modalState.mode}
          onClose={() => {
            setModalState((s) => ({ ...s, open: false }))
            handleAgentSignal({ state: "idle", note: "Environment ready · Awaiting prompt" })
          }}
        />
      </div>
    </ErrorGlitchToCalm>
  )
}
