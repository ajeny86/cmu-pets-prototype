"use client"

/* Unfinished lost-pet reports (drafts): open, delete, and spot a likely duplicate before starting a new one. */

import { field, freshDraft, type LostDraft } from "@/lib/ai/story"
import { getState, update } from "@/lib/store"

/** Unfinished drafts, newest first. */
export const unfinished = (drafts: LostDraft[]) =>
  drafts
    .filter((d) => !d.submitted)
    .sort((a, b) => (b.updatedAt ?? 0) - (a.updatedAt ?? 0))

/* The report screen asks "you already have a draft — continue it or start a new one?" when it opens and drafts
   exist. Places that have already picked the report (a draft from Home, Mark as lost, back from sign-in) say so here. */
const CHOSEN = "buddy:report-chosen"
export const markReportChosen = () => sessionStorage.setItem(CHOSEN, "1")
/** True once after `markReportChosen()`. */
export function takeReportChosen() {
  const v = sessionStorage.getItem(CHOSEN) === "1"
  sessionStorage.removeItem(CHOSEN)
  return v
}
export const reportChosen = () => sessionStorage.getItem(CHOSEN) === "1"

/* A draft opened to continue it (Continue on Home, or in "continue or start a new one?"): Clue then says what's still
   needed and asks the next thing, instead of leaving the report hanging. */
const RESUME = "buddy:report-resume"
export const resumeAsked = () => sessionStorage.getItem(RESUME) === "1"
export const clearResume = () => sessionStorage.removeItem(RESUME)

/** Continue a draft exactly where it was left: its data, photos, conversation and mode. Never makes a new one. */
export function openDraft(id: string) {
  markReportChosen()
  sessionStorage.setItem(RESUME, "1")
  update((st) => {
    const d = st.drafts.find((x) => x.id === id)
    if (d) st.draft = structuredClone(d)
  })
}

/** Throw away the open report and start an empty one: "Clear all" and "Start over" — the old one isn't kept as a draft. */
export function clearOpenDraft() {
  update((st) => {
    const old = st.draft.id
    st.drafts = st.drafts.filter((x) => x.id !== old)
    st.draft = freshDraft()
  })
}

export function deleteDraft(id: string) {
  update((st) => {
    st.drafts = st.drafts.filter((x) => x.id !== id)
    if (st.draft.id === id) st.draft = freshDraft()
  })
}

const norm = (v: string) => v.trim().toLowerCase()

/** A saved draft that looks like the same report: same animal plus at least two more matching details —
    never by the name alone (spec §14). */
export function similarDraft(candidate: LostDraft): LostDraft | null {
  const sp = norm(field(candidate, "species").v)
  if (!sp) return null
  const keys = ["name", "breed", "colour", "lost", "city", "time"] as const
  let best: { d: LostDraft; score: number } | null = null
  for (const d of unfinished(getState().drafts)) {
    if (d.id === candidate.id || norm(field(d, "species").v) !== sp) continue
    const score = keys.filter((k) => {
      const a = norm(field(candidate, k).v)
      const b = norm(field(d, k).v)
      return (
        a &&
        b &&
        (a === b || (k === "time" && a.split(" · ")[0] === b.split(" · ")[0]))
      )
    }).length
    if (score >= 2 && (!best || score > best.score)) best = { d, score }
  }
  return best?.d ?? null
}
