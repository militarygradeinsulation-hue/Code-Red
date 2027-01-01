"use client"

import * as React from "react"
import { z } from "zod"
import { AlertTriangle, CheckCircle2, RotateCcw, ShieldAlert, Terminal } from "lucide-react"

/**
 * Zod schema & 21st.dev motion-gallery manifest adapted for runtime React
 * 4-stage Error-Glitch-Crash-Rebuild simulation (mg-hook-glitch).
 */
export const mgHookGlitchSchema = z.object({
  ink: z.string().default("#f4f4f5"),
  accent: z.string().default("#ff1f2d"),
  secondary: z.string().default("#38bdf8"),
  paper: z.string().default("#050507"),
  errorTitle: z.string().max(48).default("FATAL_EXCEPTION · 0x7F_CHECKPOINT_SEVERED"),
  recoveryTitle: z.string().max(48).default("CHECKPOINT RESTORED · INTEGRITY 100%"),
  settleSeconds: z.number().min(0.6).max(8).default(4.6),
})

export type MgHookGlitchConfig = z.infer<typeof mgHookGlitchSchema>

export type GlitchPhase = "calm" | "glitching" | "crashed" | "rebuilding"

interface ErrorGlitchToCalmProps {
  phase: GlitchPhase
  progress: number
  microGlitch?: boolean
  onSkipToCalm?: () => void
  config?: Partial<MgHookGlitchConfig>
  children: React.ReactNode
}

const CRASH_DUMP = [
  "KERNEL_FAULT [0x00A4]  TLS_SESSION_DESYNC :: edge-iad-04 dropped frame #42",
  "MEMORY_ERR   [0x019F]  DOM_CHECKSUM_MISMATCH :: expected 0x9f4a..b2 got 0x0000",
  "SOCKET_PANIC [0x02C1]  UPSTREAM_GATEWAY_SEVERED :: sandbox runtime halted",
  "  at verifyFrame (runtime/integrity.ts:118:19)",
  "  at commitCheckpoint (runtime/merkle.ts:64:11)",
  "  at CodeRedKernel.tick (kernel/loop.ts:209:7)",
  "[RECOVERY] Isolating faulted memory page & loading signed snapshot #41...",
  "[REBUILD]  Rehydrating workspace modules... OK",
]

export function ErrorGlitchToCalm({
  phase,
  progress,
  microGlitch = false,
  onSkipToCalm,
  config,
  children,
}: ErrorGlitchToCalmProps) {
  const parsed = React.useMemo(() => mgHookGlitchSchema.parse(config ?? {}), [config])
  const isGlitching = phase === "glitching"
  const isCrashed = phase === "crashed"
  const isRebuilding = phase === "rebuilding"
  const isNormal = phase === "calm"

  const visibleDump = React.useMemo(() => {
    if (isNormal || isGlitching) return []
    if (isRebuilding) return CRASH_DUMP
    const crashPct = Math.max(0, Math.min(1, (progress - 28) / 44))
    const count = Math.max(3, Math.min(CRASH_DUMP.length, Math.ceil(crashPct * CRASH_DUMP.length)))
    return CRASH_DUMP.slice(0, count)
  }, [isGlitching, isNormal, isRebuilding, progress])

  const recoverPct = isCrashed
    ? Math.round(Math.max(4, Math.min(82, ((progress - 28) / 44) * 82)))
    : isRebuilding
      ? Math.round(Math.max(82, Math.min(100, 82 + ((progress - 72) / 28) * 18)))
      : 0

  return (
    <div className="relative min-h-screen w-full overflow-x-clip">
      {/* Main Application Content — always mounted so recovery feels instantaneous */}
      <div
        className={`transition-all duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] ${
          isGlitching
            ? "cr-glitch-active brightness-95 contrast-105"
            : isCrashed
              ? "opacity-15 blur-[2px] scale-[0.996] grayscale"
              : isRebuilding
                ? "opacity-95 saturate-95 transition-all duration-700"
                : microGlitch
                  ? "cr-micro-glitch"
                  : "opacity-100 scale-100 filter-none"
        }`}
      >
        {children}
      </div>

      {/* Stage 1: Slightly glitchy pre-crash instability */}
      {isGlitching && (
        <div
          role="status"
          aria-live="polite"
          className="pointer-events-none fixed inset-0 z-50 overflow-hidden"
        >
          {/* Thin hairline fracture bands */}
          <div
            className="absolute inset-x-0 top-[21%] h-[2px] bg-[#ff1f2d]/65 shadow-[0_0_12px_rgba(255,31,45,0.6)]"
            style={{ transform: "translateX(-6px)" }}
          />
          <div
            className="absolute inset-x-0 top-[53%] h-5 border-y border-[#ff1f2d]/25 bg-[#ff1f2d]/[0.05]"
            style={{ transform: "translateX(5px)" }}
          />
          <div
            className="absolute inset-x-0 bottom-[26%] h-[1px] bg-sky-400/45"
            style={{ transform: "translateX(-4px)" }}
          />
          <div
            className="absolute inset-0 opacity-[0.09]"
            style={{
              backgroundImage:
                "repeating-linear-gradient(0deg, rgba(255,255,255,0.14) 0px, rgba(255,255,255,0.14) 1px, transparent 1px, transparent 4px)",
            }}
          />

          {/* Quiet pre-crash warning strip */}
          <div className="fixed top-4 right-5 flex items-center gap-2 border border-[#ff1f2d]/50 bg-[#050507]/90 px-3 py-1.5 font-mono text-[10px] tracking-[0.14em] text-[#ff4452] uppercase backdrop-blur-sm">
            <AlertTriangle className="h-3 w-3 shrink-0" />
            <span>SIGNAL UNSTABLE · {Math.round(progress)}%</span>
          </div>
        </div>
      )}

      {/* Stage 2: Full-viewport obsidian Error Screen & System Crash */}
      {isCrashed && (
        <div
          role="alertdialog"
          aria-modal="true"
          aria-label="Code Red system crash and auto-recovery"
          className="fixed inset-0 z-[70] flex flex-col items-center justify-center bg-[#050507] px-5 py-8 text-zinc-100 overflow-hidden"
        >
          {/* Momentary white-red impact flash on crash entry */}
          <div
            aria-hidden="true"
            className="cr-crash-flash pointer-events-none fixed inset-0 bg-[#ff1f2d]/25"
          />

          {/* Subtle CRT scanlines + halftone corners matching Code Red aesthetic */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 opacity-[0.12]"
            style={{
              backgroundImage:
                "repeating-linear-gradient(0deg, rgba(255,255,255,0.1) 0px, rgba(255,255,255,0.1) 1px, transparent 1px, transparent 3px)",
            }}
          />
          <div
            aria-hidden="true"
            className="cr-halftone-corner-bl pointer-events-none absolute left-0 bottom-0 h-56 w-56 opacity-45"
          />
          <div
            aria-hidden="true"
            className="cr-halftone-corner-br pointer-events-none absolute right-0 bottom-0 h-56 w-56 opacity-45"
          />

          <div className="cr-crash-flicker relative z-10 w-full max-w-2xl border border-[#ff1f2d]/80 bg-[#070709]/95 p-6 sm:p-8 shadow-[0_0_80px_rgba(255,31,45,0.18)]">
            <div className="flex flex-wrap items-start justify-between gap-4 border-b border-zinc-800/90 pb-5">
              <div>
                <div className="flex items-center gap-3">
                  <ShieldAlert className="h-6 w-6 shrink-0 text-[#ff1f2d]" />
                  <h2 className="font-condensed uppercase tracking-[0.04em] text-[#ff1f2d] text-3xl sm:text-5xl leading-none">
                    SYSTEM CRASH
                  </h2>
                </div>
                <p className="mt-2.5 font-mono text-[11px] tracking-[0.14em] text-zinc-200 uppercase">
                  {parsed.errorTitle}
                </p>
                <p className="mt-1.5 font-mono text-xs text-zinc-400">
                  The runtime encountered a fatal integrity fault. Your workspace state is safe—auto-recovery is underway.
                </p>
              </div>

              <span className="cr-blood-tag shrink-0">HALTED</span>
            </div>

            {/* Monospace kernel panic / stack trace dump */}
            <div className="mt-5 rounded-[2px] border border-zinc-800 bg-black/85 p-3.5 sm:p-4 font-mono text-[11px] leading-relaxed overflow-x-auto">
              {visibleDump.map((line, idx) => (
                <div
                  key={idx}
                  className={
                    line.startsWith("[REBUILD]")
                      ? "text-emerald-400"
                      : line.startsWith("[RECOVERY]")
                        ? "text-amber-300"
                        : line.startsWith("  at ")
                          ? "text-zinc-500"
                          : "text-[#ff4452]"
                  }
                >
                  {line}
                </div>
              ))}
              <div className="mt-1 flex items-center gap-1.5 text-zinc-500">
                <span className="text-[#ff1f2d]">&gt;</span>
                <span className="cr-cursor-blink inline-block h-3 w-1.5 bg-[#ff1f2d]" />
              </div>
            </div>

            {/* Hatched recovery progress bar + immediate restore action */}
            <div className="mt-5 flex flex-wrap items-center justify-between gap-4">
              <div className="flex flex-1 min-w-[200px] items-center gap-3">
                <div className="cr-hatch-track h-2.5 flex-1 overflow-hidden border border-zinc-800">
                  <div
                    className="cr-dither-bar h-full transition-all duration-150"
                    style={{ width: `${recoverPct}%` }}
                  />
                </div>
                <span className="font-mono text-[11px] tabular-nums text-zinc-300 w-10 text-right">
                  {recoverPct}%
                </span>
              </div>

              {onSkipToCalm && (
                <button
                  type="button"
                  onClick={onSkipToCalm}
                  className="inline-flex items-center gap-2 rounded-[2px] border border-zinc-700 bg-zinc-900 px-3.5 py-2 font-mono text-[11px] font-semibold tracking-[0.08em] text-zinc-100 uppercase transition-colors hover:border-[#ff1f2d] hover:text-white whitespace-nowrap"
                >
                  <RotateCcw className="h-3.5 w-3.5 text-[#ff1f2d]" />
                  <span>Recover Now</span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Stage 3: Smooth scanline rebuild sweeping back into the live workspace */}
      {isRebuilding && (
        <div
          role="status"
          aria-live="polite"
          className="pointer-events-none fixed inset-0 z-50 overflow-hidden"
        >
          <div className="cr-rebuild-sweep absolute inset-x-0 top-0 h-28 bg-gradient-to-b from-transparent via-[#ff1f2d]/15 to-emerald-400/20 border-b border-emerald-400/60" />

          <div className="pointer-events-auto fixed bottom-6 right-6 left-6 sm:left-auto sm:w-[360px] rounded-[3px] border border-zinc-800 bg-[#070709]/95 px-4 py-3 shadow-2xl backdrop-blur-md">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
                <div className="min-w-0">
                  <p className="font-mono text-[11px] font-semibold tracking-[0.1em] text-zinc-100 truncate">
                    {parsed.recoveryTitle}
                  </p>
                  <p className="font-mono text-[10px] text-zinc-400 truncate">
                    Restoring live workspace state...
                  </p>
                </div>
              </div>
              <span className="font-mono text-[11px] tabular-nums text-emerald-400 shrink-0">
                {recoverPct}%
              </span>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

export function GlitchReplayBanner({
  phase,
  onReplay,
}: {
  phase: GlitchPhase
  onReplay: () => void
}) {
  return (
    <button
      type="button"
      onClick={onReplay}
      disabled={phase !== "calm"}
      className="inline-flex items-center gap-2 rounded-[3px] border border-zinc-800 bg-zinc-900/90 px-4 py-2.5 text-sm font-medium text-zinc-200 transition-all hover:border-[#ff1f2d]/70 hover:bg-zinc-800 hover:text-white disabled:opacity-50 whitespace-nowrap shrink-0"
    >
      {phase === "calm" ? (
        <RotateCcw className="h-4 w-4 text-[#ff1f2d]" />
      ) : phase === "glitching" || phase === "crashed" ? (
        <AlertTriangle className="h-4 w-4 text-[#ff1f2d]" />
      ) : (
        <Terminal className="h-4 w-4 text-emerald-400" />
      )}
      <span>
        {phase === "calm"
          ? "Simulate Crash & Rebuild"
          : phase === "glitching"
            ? "Signal Failing..."
            : phase === "crashed"
              ? "System Crashed..."
              : "Rebuilding..."}
      </span>
    </button>
  )
}
