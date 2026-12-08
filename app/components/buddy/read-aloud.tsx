"use client"

import Image from "next/image"
import { useEffect, useState } from "react"

import { cn } from "@/lib/utils"

/** "Read Clue's message aloud" (Figma Desktop / Interactive / Read aloud): the browser's own voice reads the text;
    a second click stops it. */
export function ReadAloud({ text, className }: { text: string; className?: string }) {
  const [on, setOn] = useState(false)
  useEffect(() => () => window.speechSynthesis?.cancel(), [])
  return (
    <button
      type="button"
      aria-label={on ? "Stop reading" : "Read Clue’s message aloud"}
      aria-pressed={on}
      onClick={() => {
        const synth = window.speechSynthesis
        if (!synth) return
        synth.cancel()
        if (on) return setOn(false)
        const u = new SpeechSynthesisUtterance(text)
        u.lang = "en-US"
        u.onend = u.onerror = () => setOn(false)
        setOn(true)
        synth.speak(u)
      }}
      className={cn(
        "grid size-9 shrink-0 cursor-pointer place-items-center rounded-[18px] transition-colors hover:bg-d-glass aria-pressed:animate-pulse aria-pressed:bg-d-hover",
        className
      )}
    >
      <Image src="/assets/desktop/read-aloud.svg" alt="" width={20} height={20} />
    </button>
  )
}
