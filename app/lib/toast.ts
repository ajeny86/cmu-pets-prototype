"use client"

import { useSyncExternalStore } from "react"

type Toast = { id: number; text: string; action?: { label: string; run: () => void } }

let current: Toast | null = null
let timer: ReturnType<typeof setTimeout> | undefined
const listeners = new Set<() => void>()
const emit = () => listeners.forEach((l) => l())

/** Short message at the bottom of the screen (prototype `toast`), optionally with one action ("Undo"). */
export function toast(text: string, action?: Toast["action"]) {
  current = { id: Date.now(), text, action }
  emit()
  clearTimeout(timer)
  timer = setTimeout(dismissToast, action ? 6000 : 2600)
}

export function dismissToast() {
  clearTimeout(timer)
  current = null
  emit()
}

export function useToast() {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l)
      return () => listeners.delete(l)
    },
    () => current,
    () => null
  )
}
