"use client"

import { useSyncExternalStore } from "react"

/** True on a computer (≥ 1280 px) — for the few words that differ there, such as a placeholder. False while the page
    is drawn on the server, so the phone's words come first. */
const XL = "(min-width: 1280px)"
export function useXl() {
  return useSyncExternalStore(
    (on) => {
      const m = window.matchMedia(XL)
      m.addEventListener("change", on)
      return () => m.removeEventListener("change", on)
    },
    () => window.matchMedia(XL).matches,
    () => false
  )
}
