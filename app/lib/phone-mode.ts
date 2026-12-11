"use client"

import { useSyncExternalStore } from "react"

/* Phone (< 768 px): AI Mode or Classic Mode (Figma "Mobile explorations" 1964:13906, Persistent mode toggle).
   The two are equal: AI Mode is the conversation with Clue across the screen, Classic Mode is the page itself — the
   phone's take on the computer's Clue column (expanded or hidden). The choice stays from page to page and after a
   reload, on this device only (not personal data: just the view). */

export type PhoneMode = "ai" | "classic"

const KEY = "buddy:phone-mode"
const EVENT = "buddy:phone-mode"

export function readPhoneMode(): PhoneMode {
  try {
    return localStorage.getItem(KEY) === "ai" ? "ai" : "classic"
  } catch {
    return "classic"
  }
}

export function setPhoneMode(m: PhoneMode) {
  try {
    localStorage.setItem(KEY, m)
  } catch {}
  window.dispatchEvent(new Event(EVENT))
}

function subscribe(cb: () => void) {
  window.addEventListener(EVENT, cb)
  window.addEventListener("storage", cb)
  return () => {
    window.removeEventListener(EVENT, cb)
    window.removeEventListener("storage", cb)
  }
}

/** The phone's mode; Classic on the server and before the page has read it */
export function usePhoneMode(): PhoneMode {
  return useSyncExternalStore(subscribe, readPhoneMode, () => "classic")
}

/* Phone: Clue's look, chosen in Settings (the gear in the header) — "fluffy": the furry Clue of the phone screens;
   "glass": the glass AI-Clue of the computer, with its style. Kept on this device. html[data-look] carries it to the
   CSS (globals.css), which swaps the pictures and colours. */

export type PhoneLook = "fluffy" | "glass"

const LOOK_KEY = "buddy:look"

function readLook(): PhoneLook {
  try {
    return localStorage.getItem(LOOK_KEY) === "glass" ? "glass" : "fluffy"
  } catch {
    return "fluffy"
  }
}

export function setPhoneLook(l: PhoneLook) {
  try {
    localStorage.setItem(LOOK_KEY, l)
  } catch {}
  document.documentElement.dataset.look = l
  window.dispatchEvent(new Event(EVENT))
}

/** Clue's look on the phone; the furry one on the server and before the page has read it */
export function usePhoneLook(): PhoneLook {
  return useSyncExternalStore(subscribe, readLook, () => "fluffy")
}

/** Open Clue's sheet in Classic Mode from the page itself (the lost report's "Ask Clue", Figma M · L04). */
export const OPEN_CLUE_EVENT = "buddy:open-clue"
export function openPhoneClue() {
  window.dispatchEvent(new Event(OPEN_CLUE_EVENT))
}

/* the small Clue over a page (phone, Classic Mode): where he stands (px from the top left) and whether he's hidden
   with his × — then he's an icon in the tab bar until it's tapped. On this device only. */
const FLOAT_KEY = "buddy:clue-float"
export const FLOAT_EVENT = "buddy:clue-float"
export type FloatState = { x?: number; y?: number; hidden?: boolean }

export function readFloat(): FloatState {
  try {
    return JSON.parse(localStorage.getItem(FLOAT_KEY) ?? "{}") as FloatState
  } catch {
    return {}
  }
}
export function writeFloat(next: FloatState) {
  try {
    localStorage.setItem(FLOAT_KEY, JSON.stringify(next))
  } catch {}
  window.dispatchEvent(new Event(FLOAT_EVENT))
}
export const hidePhoneClue = () => writeFloat({ ...readFloat(), hidden: true })

/** Whether Clue was hidden with his × (false on the server) */
export function usePhoneClueHidden(): boolean {
  return useSyncExternalStore(
    (cb) => {
      window.addEventListener(FLOAT_EVENT, cb)
      return () => window.removeEventListener(FLOAT_EVENT, cb)
    },
    () => !!readFloat().hidden,
    () => false
  )
}
