"use client"

import { useSyncExternalStore } from "react"

import { CLUE_PANEL_EVENT } from "@/components/buddy/desktop"

/* Is the split workspace's Clue column open on this page ("split" or "expanded")? ClueWorkspace keeps
   <html data-clue-panel> up to date and says so with CLUE_PANEL_EVENT. */
const subscribe = (on: () => void) => {
  window.addEventListener(CLUE_PANEL_EVENT, on)
  return () => window.removeEventListener(CLUE_PANEL_EVENT, on)
}
const read = () => {
  const m = document.documentElement.dataset.cluePanel
  return m === "split" || m === "expanded"
}

export function useCluePanelOpen() {
  return useSyncExternalStore(subscribe, read, () => false)
}
