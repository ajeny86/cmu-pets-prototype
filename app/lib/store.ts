"use client"

/* Everything the app remembers, saved in this browser's localStorage (no server).
   Read with `useBuddy()`, change with `update(draft => { ... })`. */

import { useSyncExternalStore } from "react"

import type { LatLng } from "@/lib/ai/engine"
import { DEMO_PROFILE_PET, draftHasContent, freshDraft, newDraftId, type LostDraft, type ProfilePet } from "@/lib/ai/story"

/** `photo`: the owner's picture, when they have one (otherwise their initials are shown). */
export type Profile = { name: string; email: string; phone: string; city: string; photo?: string }
export type MyPet = ProfilePet & { id: string }

export type LostReport = {
  id: string
  createdAt: number
  draft: LostDraft
  status: "searching" | "match" | "no-match" | "reunited"
  match: import("@/lib/match").MatchResult | null
  /** Owner said the suggested match wasn't their pet. */
  rejected?: boolean
}

export type FoundNow = "with" | "home" | "seen"
export type FoundDraft = {
  photo: string | null
  reading: { kind: string | null; breed?: string | null; colour: string | null; look: string; failed?: boolean; guess?: string } | null
  animal: string
  collar: string
  notes: string
  spot: string
  spotLL: LatLng | null
  time: string
  now: FoundNow | null
  /** "I only saw it": the way it went, last point = last seen. */
  route: LatLng[]
  /** draft_id, made once; the report it becomes keeps it. */
  id?: string
  submitted?: boolean
  updatedAt?: number
}

export const foundHasContent = (f: FoundDraft) => !!(f.photo || f.animal || f.notes || f.spot)
/** A message an owner sent to the finder (internal messaging: the owner's email is never shown to the finder). */
export type InboxMsg = { from: string; text: string; at: number; /** the owner's search (draft_id), to delete it with the search */ search?: string }
export type FoundReport = FoundDraft & { id: string; createdAt: number; code: string; inbox?: InboxMsg[] }

export type ChatMsg = { from: "me" | "ai"; text: string; links?: { href: string; label: string }[] }
export type Request = { id: string; kind: "booking" | "visit"; title: string; at: number }

/** Anonymous numbers about finished searches: no names, contacts, photos, places, ids or descriptions. */
export type SearchStat = { animal: string; days: number; outcome: "Reunited" | "Closed — reunion not confirmed"; ai: "Yes" | "No" | "Unknown" }

export type Settings = { matchAlerts: boolean; sightingAlerts: boolean; newsletter: boolean }

export type BuddyState = {
  v: 1
  profile: Profile | null
  pets: MyPet[]
  /** Lost report being written (the open one). */
  draft: LostDraft
  /** Unfinished lost reports, by draft_id — the open draft is kept in here automatically. */
  drafts: LostDraft[]
  /** An unclear message from Home, waiting for "where to?". */
  pending: string | null
  /** The message that sent someone to Adoption / Services / Shop. */
  query: string | null
  reports: LostReport[]
  currentReport: string | null
  found: FoundDraft
  foundReports: FoundReport[]
  currentFound: string | null
  chat: ChatMsg[]
  requests: Request[]
  cart: Record<string, number>
  favourites: string[]
  settings: Settings
  stats: SearchStat[]
  /** The test account's starting set this device was last reset to (see signInTestAccount). */
  seeded?: string
}

export const freshFound = (): FoundDraft => ({
  id: newDraftId(),
  photo: null,
  reading: null,
  animal: "",
  collar: "",
  notes: "",
  spot: "",
  spotLL: null,
  time: "",
  now: null,
  route: [],
})

export const CHAT_HELLO: ChatMsg = {
  from: "ai",
  text: "Hi! I can help with lost & found pets, adoption, care and the shop. What do you need?",
  links: [
    { href: "/lost-found/lost", label: "I lost a pet" },
    { href: "/lost-found/found", label: "I found a pet" },
  ],
}

export function initialState(): BuddyState {
  return {
    v: 1,
    profile: null,
    pets: [],
    draft: freshDraft(),
    drafts: [],
    pending: null,
    query: null,
    reports: [],
    currentReport: null,
    found: freshFound(),
    foundReports: [],
    currentFound: null,
    chat: [CHAT_HELLO],
    requests: [],
    cart: {},
    favourites: [],
    settings: { matchAlerts: true, sightingAlerts: true, newsletter: false },
    stats: [],
  }
}

const KEY = "buddy:v1"
const SERVER = initialState()
let state: BuddyState | null = null
const listeners = new Set<() => void>()

function load(): BuddyState {
  if (state) return state
  try {
    const raw = localStorage.getItem(KEY)
    state = raw ? { ...initialState(), ...(JSON.parse(raw) as BuddyState) } : initialState()
  } catch {
    state = initialState()
  }
  return state
}

let saveTimer: ReturnType<typeof setTimeout> | undefined
function save() {
  clearTimeout(saveTimer)
  saveTimer = setTimeout(() => {
    try {
      localStorage.setItem(KEY, JSON.stringify(state))
    } catch {
      // storage full or blocked: drop the photos and try again, the app keeps working
      try {
        const lean = structuredClone(state!)
        lean.reports.forEach((r) => (r.draft.lostPhoto = r.draft.lostPhoto?.startsWith("data:") ? null : r.draft.lostPhoto))
        lean.foundReports.forEach((r) => (r.photo = null))
        localStorage.setItem(KEY, JSON.stringify(lean))
      } catch {}
    }
  }, 150)
}

if (typeof window !== "undefined") {
  window.addEventListener("storage", (e) => {
    if (e.key !== KEY) return
    state = null
    load()
    listeners.forEach((l) => l())
  })
}

export function getState() {
  return load()
}

/** Keeps the open draft in `drafts` under its draft_id: one record per report, updated in place, never copied.
    A published report lives in `reports` instead, and edits to it update that one. */
function syncDraft(s: BuddyState) {
  if (!s.draft.id) s.draft.id = newDraftId()
  const i = s.drafts.findIndex((x) => x.id === s.draft.id)
  if (s.draft.submitted) {
    const r = s.reports.find((x) => x.id === s.draft.id)
    if (r && JSON.stringify(r.draft) !== JSON.stringify(s.draft)) r.draft = structuredClone(s.draft)
  }
  if (s.draft.submitted || !draftHasContent(s.draft)) {
    if (i >= 0 && s.draft.submitted) s.drafts.splice(i, 1)
    return
  }
  const same = (a: LostDraft, b: LostDraft) => JSON.stringify({ ...a, updatedAt: 0 }) === JSON.stringify({ ...b, updatedAt: 0 })
  if (i >= 0 && same(s.drafts[i], s.draft)) return
  s.draft.updatedAt = Date.now()
  const copy = structuredClone(s.draft)
  if (i >= 0) s.drafts[i] = copy
  else s.drafts.unshift(copy)
}

/** Change the saved state. The callback gets a copy it may change in place. */
export function update(fn: (s: BuddyState) => void) {
  const next = structuredClone(load())
  const foundBefore = JSON.stringify(next.found)
  fn(next)
  syncDraft(next)
  if (!next.found.id) next.found.id = newDraftId()
  if (JSON.stringify(next.found) !== foundBefore && !next.found.submitted) next.found.updatedAt = Date.now()
  state = next
  save()
  listeners.forEach((l) => l())
}

/** Publishes the open draft: one report per draft_id — publishing again updates it instead of adding a copy. */
export function submitDraft(st: BuddyState) {
  if (!st.draft.id) st.draft.id = newDraftId()
  const id = st.draft.id
  st.draft.submitted = true
  const i = st.reports.findIndex((r) => r.id === id)
  const report: LostReport = { id, createdAt: i >= 0 ? st.reports[i].createdAt : Date.now(), draft: structuredClone(st.draft), status: "searching", match: null }
  if (i >= 0) st.reports[i] = { ...st.reports[i], draft: report.draft }
  else st.reports.unshift(report)
  st.currentReport = id
  return id
}

/** Saves the found / spotted draft as a report: one per draft_id — saving again updates it instead of adding a copy. */
export function submitFound(st: BuddyState, seen: boolean) {
  if (!st.found.id) st.found.id = newDraftId()
  const id = st.found.id
  const report: FoundReport = { ...structuredClone(st.found), ...(seen ? { now: "seen" as const } : {}), id, createdAt: Date.now(), code: id.slice(-4) }
  const i = st.foundReports.findIndex((r) => r.id === id)
  if (i >= 0) st.foundReports[i] = { ...report, createdAt: st.foundReports[i].createdAt }
  else st.foundReports.unshift(report)
  st.found.submitted = true
  st.currentFound = id
  return id
}

export function resetAll() {
  state = initialState()
  try {
    localStorage.removeItem(KEY)
  } catch {}
  listeners.forEach((l) => l())
}

const subscribe = (l: () => void) => {
  listeners.add(l)
  return () => listeners.delete(l)
}

/** The saved state. On the server and during hydration it's the empty starting state. */
export function useBuddy(): BuddyState {
  return useSyncExternalStore(subscribe, load, () => SERVER)
}

/** True once the browser's saved state has been read (after hydration). */
export function useHydrated() {
  return useSyncExternalStore(
    subscribe,
    () => true,
    () => false
  )
}

export const uid = () => Math.random().toString(36).slice(2, 8) + Date.now().toString(36).slice(-4)

export const isMember = (s: BuddyState) => !!s.profile

export function signUp(profile: Profile, withDemoPet = true) {
  update((s) => {
    s.profile = profile
    if (withDemoPet && !s.pets.length) s.pets.push({ ...DEMO_PROFILE_PET, city: profile.city || DEMO_PROFILE_PET.city, id: uid() })
  })
}

export const currentReport = (s: BuddyState) => s.reports.find((r) => r.id === s.currentReport) ?? null
export const currentFound = (s: BuddyState) => s.foundReports.find((r) => r.id === s.currentFound) ?? null
