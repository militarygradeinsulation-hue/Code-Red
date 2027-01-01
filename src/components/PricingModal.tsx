import * as React from "react"
import { ArrowUpRight, Check, X } from "lucide-react"
import { LiquidMetalButton } from "./ui/liquid-metal-button"
import { CREDIT_COMPARISON } from "../data/codered"

interface PricingModalProps {
  open: boolean
  onClose: () => void
  onSelectPlan: (mode: "core" | "pro" | "sales") => void
}

export function PricingModal({ open, onClose, onSelectPlan }: PricingModalProps) {
  const [view, setView] = React.useState<"plans" | "compare">("plans")

  if (!open) return null

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="cr-pricing-title"
    >
      <div className="relative my-8 w-full max-w-5xl rounded-xl border border-zinc-800 bg-[#0b0b0f] p-6 sm:p-8 shadow-2xl">
        <button
          type="button"
          onClick={onClose}
          aria-label="Close pricing"
          className="absolute right-5 top-5 rounded-md p-1.5 text-zinc-400 transition-colors hover:bg-zinc-800 hover:text-white"
        >
          <X className="h-4 w-4" />
        </button>

        <div className="flex flex-col justify-between gap-4 pr-8 md:flex-row md:items-end">
          <div>
            <h2 id="cr-pricing-title" className="text-2xl font-bold tracking-tight text-white">
              Code Red Plans &amp; Credits
            </h2>
            <p className="mt-1 text-sm text-zinc-400">
              Flat monthly build credits with zero-drop checkpointing and full TypeScript export.
            </p>
          </div>

          <div className="flex items-center gap-1 self-start rounded-lg border border-zinc-800 bg-[#121217] p-1">
            <button
              type="button"
              onClick={() => setView("plans")}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                view === "plans" ? "bg-zinc-100 text-zinc-950" : "text-zinc-400 hover:text-white"
              }`}
            >
              Monthly Plans
            </button>
            <button
              type="button"
              onClick={() => setView("compare")}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                view === "compare" ? "bg-zinc-100 text-zinc-950" : "text-zinc-400 hover:text-white"
              }`}
            >
              Compare $25 Budget
            </button>
          </div>
        </div>

        {view === "plans" ? (
          <div className="mt-7 grid grid-cols-1 gap-5 md:grid-cols-3">
            {/* Core $10/mo */}
            <div className="flex flex-col justify-between rounded-xl border border-zinc-800 bg-[#101015] p-6">
              <div>
                <p className="text-xs font-mono text-zinc-400">Individual Security Builder</p>
                <h3 className="mt-1.5 text-lg font-bold text-white">Code Red Core</h3>
                <div className="mt-3 flex items-baseline gap-1.5">
                  <span className="font-display text-3xl font-bold text-white tabular-nums">$10</span>
                  <span className="text-xs text-zinc-400">/ month</span>
                </div>
                <p className="mt-2 text-xs text-zinc-400 tabular-nums">
                  300 flat security build credits every month.
                </p>
                <ul className="mt-5 space-y-2.5 border-t border-zinc-800/80 pt-4 text-xs text-zinc-300">
                  <li className="flex items-center gap-2">
                    <Check className="h-3.5 w-3.5 shrink-0 text-red-500" />
                    <span>Live visual &amp; sandbox builds</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <Check className="h-3.5 w-3.5 shrink-0 text-red-500" />
                    <span>Connection-drop checkpoint recovery</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <Check className="h-3.5 w-3.5 shrink-0 text-red-500" />
                    <span>Unlimited export to Lovable &amp; GitHub</span>
                  </li>
                </ul>
              </div>
              <button
                type="button"
                onClick={() => onSelectPlan("core")}
                className="mt-6 w-full rounded-lg border border-zinc-700 bg-zinc-900 px-4 py-2 text-xs font-semibold text-white transition-colors hover:border-zinc-500 hover:bg-zinc-800"
              >
                Start with Core
              </button>
            </div>

            {/* Pro $25/mo */}
            <div className="flex flex-col justify-between rounded-xl border border-red-500/60 bg-[#140b0e] p-6">
              <div>
                <p className="text-xs font-mono text-red-400">Most Popular · 7.5x Value</p>
                <h3 className="mt-1.5 text-lg font-bold text-white">Code Red Pro</h3>
                <div className="mt-3 flex items-baseline gap-1.5">
                  <span className="font-display text-3xl font-bold text-white tabular-nums">$25</span>
                  <span className="text-xs text-zinc-400">/ month</span>
                </div>
                <p className="mt-2 text-xs text-zinc-300 tabular-nums">
                  750 flat credits / month (vs 100 Lovable Pro &amp; 75 Hercules Pro).
                </p>
                <ul className="mt-5 space-y-2.5 border-t border-red-900/40 pt-4 text-xs text-zinc-200">
                  <li className="flex items-center gap-2">
                    <Check className="h-3.5 w-3.5 shrink-0 text-red-400" />
                    <span>750 flat monthly build &amp; audit credits</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <Check className="h-3.5 w-3.5 shrink-0 text-red-400" />
                    <span>Automated OWASP &amp; CVE sweep</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <Check className="h-3.5 w-3.5 shrink-0 text-red-400" />
                    <span>Sentinel + Aegis multi-model routing</span>
                  </li>
                </ul>
              </div>
              <LiquidMetalButton
                variant="crimson"
                className="mt-6 w-full"
                onClick={() => onSelectPlan("pro")}
              >
                <span>Start with Pro</span>
                <ArrowUpRight className="h-3.5 w-3.5" />
              </LiquidMetalButton>
            </div>

            {/* Business Defense */}
            <div className="flex flex-col justify-between rounded-xl border border-zinc-800 bg-[#101015] p-6">
              <div>
                <p className="text-xs font-mono text-zinc-400">Enterprise Security &amp; SOC</p>
                <h3 className="mt-1.5 text-lg font-bold text-white">Business Defense</h3>
                <div className="mt-3 flex items-baseline gap-1.5">
                  <span className="font-display text-3xl font-bold text-white">Tailored</span>
                </div>
                <p className="mt-2 text-xs text-zinc-400">
                  Custom infrastructure &amp; dedicated enclaves for security teams.
                </p>
                <ul className="mt-5 space-y-2.5 border-t border-zinc-800/80 pt-4 text-xs text-zinc-300">
                  <li className="flex items-center gap-2">
                    <Check className="h-3.5 w-3.5 shrink-0 text-red-500" />
                    <span>SAML SSO, SCIM &amp; granular RBAC</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <Check className="h-3.5 w-3.5 shrink-0 text-red-500" />
                    <span>Private VPC model routing</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <Check className="h-3.5 w-3.5 shrink-0 text-red-500" />
                    <span>99.99% uptime SLA &amp; audit streaming</span>
                  </li>
                </ul>
              </div>
              <button
                type="button"
                onClick={() => onSelectPlan("sales")}
                className="mt-6 w-full rounded-lg border border-zinc-700 bg-zinc-900 px-4 py-2 text-xs font-semibold text-white transition-colors hover:border-zinc-500 hover:bg-zinc-800"
              >
                Talk to Sales
              </button>
            </div>
          </div>
        ) : (
          <div className="mt-7 rounded-xl border border-zinc-800 bg-[#101015] p-6">
            <h3 className="text-base font-semibold text-white">
              Credits delivered per $25/month budget
            </h3>
            <p className="mt-1 text-xs text-zinc-400">
              Prototype, test, and harden software on Code Red before exporting clean code anywhere.
            </p>
            <div className="mt-5 space-y-4">
              {CREDIT_COMPARISON.map((row) => {
                const pct = Math.round((row.credits / 750) * 100)
                return (
                  <div key={row.name} className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className={row.highlight ? "font-semibold text-white" : "text-zinc-400"}>
                        {row.name}
                      </span>
                      <span className="font-mono tabular-nums text-zinc-300">
                        {row.credits} credits · {row.price}
                      </span>
                    </div>
                    <div className="cr-hatch-track h-3.5 w-full overflow-hidden border border-zinc-800/80">
                      <div
                        className={`h-full transition-all duration-500 ${
                          row.highlight ? "cr-dither-bar" : "bg-zinc-600/80"
                        }`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                )
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
