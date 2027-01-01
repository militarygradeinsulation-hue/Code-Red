import * as React from "react"
import { RotateCcw, Sparkles, X } from "lucide-react"
import { PARTICLE_AGENT_STATES, type ParticleAgentState } from "./ui/particle-agent"
import { BUILD_PRESETS, COMMUNITY_TEMPLATES } from "../data/codered"
import type { SandboxBuild } from "./CodeRedWorkspace"

interface WorkspaceModalProps {
  tab: "projects" | "memory" | "settings" | null
  manualOverride: ParticleAgentState | null
  onSelectOverride: (s: ParticleAgentState | null) => void
  onLoadBuild: (b: SandboxBuild) => void
  onReplayGlitch: () => void
  onOpenPricing: () => void
  onClose: () => void
}

export function WorkspaceModal({
  tab,
  manualOverride,
  onSelectOverride,
  onLoadBuild,
  onReplayGlitch,
  onOpenPricing,
  onClose,
}: WorkspaceModalProps) {
  if (!tab) return null

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
    >
      <div className="relative w-full max-w-2xl rounded-xl border border-zinc-800 bg-[#0b0b0f] p-6 shadow-2xl">
        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          className="absolute right-4 top-4 rounded-md p-1.5 text-zinc-400 hover:bg-zinc-800 hover:text-white transition-colors"
        >
          <X className="h-4 w-4" />
        </button>

        {tab === "projects" && (
          <div>
            <h2 className="text-lg font-bold text-white">Projects &amp; Security Blueprints</h2>
            <p className="mt-1 text-xs text-zinc-400">
              Load any saved workspace module or community template straight into the sandbox.
            </p>
            <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-3 max-h-[360px] overflow-y-auto pr-1">
              {Object.entries(BUILD_PRESETS).map(([k, item]) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => {
                    onLoadBuild({
                      kind: k as SandboxBuild["kind"],
                      title: item.previewTitle,
                      prompt: item.prompt,
                      code: item.code,
                      checks: item.checks,
                    })
                    onClose()
                  }}
                  className="rounded-lg border border-zinc-800 bg-[#111116] p-3.5 text-left hover:border-red-500/50 transition-colors"
                >
                  <p className="text-xs font-semibold text-white">{item.label}</p>
                  <p className="mt-1 text-[11px] text-zinc-400 line-clamp-2">{item.prompt}</p>
                </button>
              ))}
              {COMMUNITY_TEMPLATES.map((tpl) => (
                <button
                  key={tpl.id}
                  type="button"
                  onClick={() => {
                    onLoadBuild({
                      kind: "custom",
                      title: tpl.title,
                      prompt: tpl.summary,
                      code: tpl.code,
                      checks: [tpl.summary, `${tpl.creditsUsed} credits · Verified`],
                    })
                    onClose()
                  }}
                  className="rounded-lg border border-zinc-800 bg-[#111116] p-3.5 text-left hover:border-red-500/50 transition-colors"
                >
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-semibold text-white">{tpl.title}</p>
                    <Sparkles className="h-3.5 w-3.5 text-red-500 shrink-0" />
                  </div>
                  <p className="mt-1 text-[11px] text-zinc-400 line-clamp-2">{tpl.summary}</p>
                </button>
              ))}
            </div>
          </div>
        )}

        {tab === "memory" && (
          <div>
            <h2 className="text-lg font-bold text-white">Sentinel Agent Memory &amp; States</h2>
            <p className="mt-1 text-xs text-zinc-400">
              Leave on Auto to let Sentinel react naturally to what you type, say, or ask, or lock a visual state below.
            </p>
            <div className="mt-4 flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => onSelectOverride(null)}
                className={`rounded-md px-3 py-1.5 text-xs font-medium ${
                  manualOverride === null
                    ? "bg-red-600 text-white"
                    : "border border-zinc-800 bg-zinc-900 text-zinc-300 hover:text-white"
                }`}
              >
                Auto (Reactive)
              </button>
              {PARTICLE_AGENT_STATES.map((st) => (
                <button
                  key={st.id}
                  type="button"
                  onClick={() => onSelectOverride(st.id)}
                  title={st.note}
                  className={`rounded-md px-3 py-1.5 text-xs font-medium ${
                    manualOverride === st.id
                      ? "bg-zinc-100 text-zinc-950"
                      : "border border-zinc-800 bg-zinc-900 text-zinc-300 hover:text-white"
                  }`}
                >
                  {st.label}
                </button>
              ))}
            </div>
          </div>
        )}

        {tab === "settings" && (
          <div className="space-y-4">
            <div>
              <h2 className="text-lg font-bold text-white">Environment Settings</h2>
              <p className="mt-1 text-xs text-zinc-400">
                Manage failure recovery tests and credit billing settings.
              </p>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-zinc-800 bg-[#111116] p-4">
              <div>
                <p className="text-sm font-medium text-white">Self-Healing Breach &amp; Rebuild Test</p>
                <p className="text-xs text-zinc-400">
                  Simulate an integrity failure and watch Code Red recover automatically.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  onClose()
                  onReplayGlitch()
                }}
                className="inline-flex items-center gap-1.5 rounded-lg bg-red-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-red-500 transition-colors"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>Simulate Crash</span>
              </button>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-zinc-800 bg-[#111116] p-4">
              <div>
                <p className="text-sm font-medium text-white">Plans &amp; Credit Billing</p>
                <p className="text-xs text-zinc-400">
                  Code Red Core ($10/mo · 300 credits), Pro ($25/mo · 750 credits), or Business Defense.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  onClose()
                  onOpenPricing()
                }}
                className="rounded-lg border border-zinc-700 bg-zinc-900 px-3.5 py-2 text-xs font-semibold text-white hover:border-zinc-500 transition-colors"
              >
                View Plans
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
