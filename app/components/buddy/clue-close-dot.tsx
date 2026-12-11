"use client"

import { X } from "lucide-react"
import { hidePhoneClue } from "@/lib/phone-mode"
import { cn } from "@/lib/utils"

/** The lost report's "Ask Clue" (Figma M · L04): a small white round × on the button's corner hides Clue */
export function ClueCloseDot({ className }: { className?: string }) {
  return (
    <button
      type="button"
      aria-label="Hide Clue"
      onClick={hidePhoneClue}
      className={cn(
        "grid size-5 cursor-pointer place-items-center rounded-full bg-white text-[#8e89ae] shadow-[0_2px_6px_rgb(16_40_139/0.18)] outline-none hover:text-[#6b3fb0] focus-visible:shadow-[0_0_0_3px_#765f9a]",
        className
      )}
    >
      <X size={12} strokeWidth={2.6} aria-hidden />
    </button>
  )
}
