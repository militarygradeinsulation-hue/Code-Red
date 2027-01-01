import * as React from "react"
import { CheckCircle2, Shield, X } from "lucide-react"

interface ActionModalProps {
  open: boolean
  mode: "core" | "pro" | "sales" | "console"
  onClose: () => void
}

export function ActionModal({ open, mode, onClose }: ActionModalProps) {
  const [email, setEmail] = React.useState("")
  const [org, setOrg] = React.useState("")
  const [error, setError] = React.useState("")
  const [submitted, setSubmitted] = React.useState(false)

  React.useEffect(() => {
    setError("")
    setSubmitted(false)
  }, [open, mode])

  if (!open) return null

  const copy = {
    core: {
      title: "Start with Code Red Core",
      subtitle: "$10/month · 300 flat credits · Live visual builds & zero-drop recovery",
      cta: "Activate Core Workspace",
    },
    pro: {
      title: "Upgrade to Code Red Pro",
      subtitle: "$25/month · 750 flat credits · Priority CVE audit & multi-model routing",
      cta: "Activate Pro Workspace",
    },
    sales: {
      title: "Talk to Security Sales",
      subtitle: "Business Defense · SSO, SCIM, RBAC, private VPC model routing & SLA",
      cta: "Request Tailored Briefing",
    },
    console: {
      title: "Launch Code Red Console",
      subtitle: "Enter your work email to open an isolated security sandbox.",
      cta: "Open Isolated Sandbox",
    },
  }[mode]

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setError("Please enter a valid work email address.")
      return
    }
    setError("")
    setSubmitted(true)
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="cr-modal-title"
    >
      <div className="relative w-full max-w-md rounded-xl border border-zinc-800 bg-[#0d0d11] p-6 shadow-2xl">
        <button
          type="button"
          onClick={onClose}
          aria-label="Close modal"
          className="absolute right-4 top-4 rounded-md p-1.5 text-zinc-400 transition-colors hover:bg-zinc-800 hover:text-white"
        >
          <X className="h-4 w-4" />
        </button>

        {!submitted ? (
          <>
            <div className="flex items-center gap-2.5">
              <Shield className="h-5 w-5 text-red-500" />
              <h3 id="cr-modal-title" className="text-lg font-semibold text-white">
                {copy.title}
              </h3>
            </div>
            <p className="mt-1.5 text-sm text-zinc-400">{copy.subtitle}</p>

            <form onSubmit={handleSubmit} className="mt-5 space-y-4">
              <div>
                <label htmlFor="cr-email" className="block text-xs font-medium text-zinc-300">
                  Work Email
                </label>
                <input
                  id="cr-email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="secops@company.com"
                  className="mt-1.5 w-full rounded-lg border border-zinc-800 bg-[#141419] px-3.5 py-2.5 text-sm text-white placeholder:text-zinc-500 focus:border-red-500 focus:outline-none"
                />
              </div>

              {mode === "sales" && (
                <div>
                  <label htmlFor="cr-org" className="block text-xs font-medium text-zinc-300">
                    Organization & Compliance Scope
                  </label>
                  <input
                    id="cr-org"
                    type="text"
                    value={org}
                    onChange={(e) => setOrg(e.target.value)}
                    placeholder="Acme Corp · SOC 2 / Private VPC"
                    className="mt-1.5 w-full rounded-lg border border-zinc-800 bg-[#141419] px-3.5 py-2.5 text-sm text-white placeholder:text-zinc-500 focus:border-red-500 focus:outline-none"
                  />
                </div>
              )}

              {error && <p className="text-xs text-red-400">{error}</p>}

              <div className="flex items-center justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="rounded-lg border border-zinc-800 px-4 py-2 text-sm font-medium text-zinc-300 hover:bg-zinc-800 hover:text-white transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-red-600 px-4 py-2 text-sm font-medium text-white hover:bg-red-500 transition-colors"
                >
                  {copy.cta}
                </button>
              </div>
            </form>
          </>
        ) : (
          <div className="py-4 text-center">
            <CheckCircle2 className="mx-auto h-10 w-10 text-emerald-400" />
            <h4 className="mt-3 text-lg font-semibold text-white">Workspace Provisioned</h4>
            <p className="mt-1.5 text-sm text-zinc-400">
              {mode === "sales"
                ? `Our security engineering team will follow up at ${email}.`
                : `Your Code Red encrypted session link has been dispatched to ${email}.`}
            </p>
            <button
              type="button"
              onClick={onClose}
              className="mt-5 rounded-lg bg-zinc-100 px-5 py-2 text-sm font-medium text-zinc-950 hover:bg-white transition-colors"
            >
              Return to Platform
            </button>
          </div>
        )}
      </div>
    </div>
  )
}
