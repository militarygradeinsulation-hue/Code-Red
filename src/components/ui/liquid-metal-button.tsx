import * as React from "react"

interface LiquidMetalButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  children: React.ReactNode
  variant?: "crimson" | "obsidian"
}

export function LiquidMetalButton({
  children,
  className = "",
  variant = "crimson",
  type = "button",
  ...props
}: LiquidMetalButtonProps) {
  const isCrimson = variant === "crimson"

  return (
    <button
      type={type}
      {...props}
      className={`group relative inline-flex items-center justify-center overflow-hidden rounded-lg p-[1.5px] transition-transform duration-200 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500 focus-visible:ring-offset-2 focus-visible:ring-offset-[#09090b] whitespace-nowrap shrink-0 ${className}`}
    >
      {/* Animated specular liquid-metal rim */}
      <span
        aria-hidden="true"
        className="absolute inset-[-150%] opacity-85 transition-opacity duration-300 group-hover:opacity-100"
        style={{
          animation: "cr-liquid-spin 4.5s linear infinite",
          background: isCrimson
            ? "conic-gradient(from 0deg, #dc2626 0deg, #fca5a5 60deg, #18181b 130deg, #ef4444 220deg, #ffffff 270deg, #18181b 330deg, #dc2626 360deg)"
            : "conic-gradient(from 0deg, #52525b 0deg, #f4f4f5 70deg, #18181b 140deg, #a1a1aa 220deg, #dc2626 270deg, #18181b 330deg, #52525b 360deg)",
        }}
      />
      <span
        className={`relative inline-flex items-center justify-center gap-2 rounded-[7px] px-5 py-2.5 text-sm font-medium transition-colors duration-200 ${
          isCrimson
            ? "bg-[#120708] text-white group-hover:bg-[#1c0a0c]"
            : "bg-[#0e0e12] text-zinc-100 group-hover:bg-[#16161c]"
        }`}
      >
        {children}
      </span>
    </button>
  )
}
