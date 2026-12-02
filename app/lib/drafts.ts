"use client"

/* Unfinished lost-pet reports (drafts): open, delete, and spot a likely duplicate before starting a new one. */

import { field, freshDraft, type LostDraft } from "@/lib/ai/story"
import { getState, update } from "@/lib/store"

/** Unfinished drafts, newest first. */
export const unfinished = (drafts: LostDraft[]) => drafts.filter((d) => !d.submitted).sort((a, b) => (b.updatedAt ?? 0) - (a.updatedAt ?? 0))

/** Continue a draft exactly where it was left: its data, photos, conversation and mode. Never makes a new one. */
export function openDraft(id: string) {
  update((st) => {
    const d = st.drafts.find((x) => x.id === id)
    if (d) st.draft = structuredClone(d)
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
      return a && b && (a === b || (k === "time" && a.split(" · ")[0] === b.split(" · ")[0]))
    }).length
    if (score >= 2 && (!best || score > best.score)) best = { d, score }
  }
  return best?.d ?? null
}
