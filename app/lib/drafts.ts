"use client"

/* Unfinished lost-pet reports (drafts): open, delete, and spot a likely duplicate before starting a new one. */

import { field, freshDraft, type LostDraft } from "@/lib/ai/story"
import { getState, update, type BuddyState, type LostReport } from "@/lib/store"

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

/** Continue a draft exactly where it was left: its data, photos, conversation and mode. Never makes a new one.
    Other unfinished drafts of the same pet (copies started by mistake) are folded into it: what they add fills
    its gaps, and they're gone — one report per pet. */
export function openDraft(id: string) {
  markReportChosen()
  sessionStorage.setItem(RESUME, "1")
  update((st) => {
    const d = st.drafts.find((x) => x.id === id)
    if (!d) return
    foldCopies(st, d)
    st.draft = structuredClone(d)
  })
}

/** "Yes, it's the same report": the report just started goes into the one already there (its gaps filled from what
    was just said) and the new copy is gone. */
export function continueInstead(id: string) {
  update((st) => {
    const d = st.drafts.find((x) => x.id === id)
    if (!d) return
    const copy = st.draft
    fill(d, copy)
    st.drafts = st.drafts.filter((x) => x.id !== copy.id)
    foldCopies(st, d)
    st.draft = structuredClone(d)
  })
}

/** "Open Max's search": the pet already has a published report — the copy just started is dropped. */
export function dropOpenCopy() {
  update((st) => {
    const old = st.draft.id
    st.drafts = st.drafts.filter((x) => x.id !== old)
    // closed too, or saving the open report would put the copy straight back
    st.draft = freshDraft()
  })
}

/** "No, it's another pet": not asked again for that report. */
export function notTheSame(otherId: string) {
  update((st) => {
    st.draft.notSame = [...(st.draft.notSame ?? []), otherId]
  })
}

/** What `into` is missing, from `from`: the report's fields, the photo, the pin, the name. */
function fill(into: LostDraft, from: LostDraft) {
  for (const f of from.fields) {
    const g = into.fields.find((x) => x.k === f.k)
    if (g && !g.v && f.v) Object.assign(g, structuredClone(f))
  }
  into.pet ||= from.pet
  into.species ??= from.species
  into.lostPhoto ??= from.lostPhoto
  into.lostPin ??= from.lostPin
  into.fromPet ??= from.fromPet
}

function foldCopies(st: BuddyState, d: LostDraft) {
  const copies = unfinished(st.drafts).filter(
    (x) => x.id !== d.id && petOf(x) && petOf(x) === petOf(d)
  )
  for (const c of copies) fill(d, c)
  st.drafts = st.drafts.filter((x) => !copies.includes(x))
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

const norm = (v: string | null | undefined) => (v ?? "").trim().toLowerCase()
const speciesOf = (d: LostDraft) => norm(field(d, "species").v || d.species)

/** "max|dog": the same name and the same animal is the same pet; empty when either isn't known yet. */
const petOf = (d: LostDraft) => {
  const n = norm(d.pet || field(d, "name").v)
  const sp = speciesOf(d)
  return n && sp ? `${n}|${sp}` : ""
}

/** The breed, as said or as read from the photo; empty when it says nothing ("mixed", "not sure"). */
const cleanBreed = (v: string | null | undefined) => {
  const b = norm(v).replace(/\s*\(.*?\)/g, "")
  return /^(mixed|mix|mongrel|unknown|not sure|don.?t know|no idea|-)?$/.test(b)
    ? ""
    : b
}
const breedOf = (d: LostDraft) =>
  cleanBreed(field(d, "breed")?.v || d.photoBreed)
/** The same breed: "dachshund" and "miniature dachshund" count as one. */
const sameBreed = (x: string, y: string) =>
  !!x && !!y && (x === y || x.includes(y) || y.includes(x))
const nameOf = (d: LostDraft) => norm(d.pet || field(d, "name").v)
/** Both have a name and the names differ: two pets, whatever else they share. */
const twoNames = (a: LostDraft, b: LostDraft) =>
  !!nameOf(a) && !!nameOf(b) && nameOf(a) !== nameOf(b)
/** The same animal and the same breed. One owner rarely loses two dachshunds at once, so a new report of the same
    breed is most likely the same pet — worth asking. */
const sameKind = (a: LostDraft, b: LostDraft) =>
  !!speciesOf(a) &&
  speciesOf(a) === speciesOf(b) &&
  sameBreed(breedOf(a), breedOf(b))

/** How alike two reports of the same animal are: the same pet (name and animal) counts most, then the same breed,
    then each matching detail. 0 for another animal, or when they're named differently. */
function likeness(a: LostDraft, b: LostDraft) {
  const sp = speciesOf(a)
  if (!sp || speciesOf(b) !== sp || twoNames(a, b)) return 0
  if (petOf(a) && petOf(a) === petOf(b)) return 10
  if (sameKind(a, b)) return 5
  const keys = ["name", "breed", "colour", "lost", "city", "time"] as const
  return keys.filter((k) => {
    const x = norm(field(a, k).v)
    const y = norm(field(b, k).v)
    return (
      x &&
      y &&
      (x === y || (k === "time" && x.split(" · ")[0] === y.split(" · ")[0]))
    )
  }).length
}

/** A saved draft that looks like the same report: the same pet (its name and animal), the same animal and breed, or
    the same animal with at least two more matching details. Not one the owner already said is another pet. */
export function similarDraft(candidate: LostDraft): LostDraft | null {
  let best: { d: LostDraft; score: number } | null = null
  for (const d of unfinished(getState().drafts)) {
    if (d.id === candidate.id || candidate.notSame?.includes(d.id!)) continue
    const score = likeness(candidate, d)
    if (score >= 2 && (!best || score > best.score)) best = { d, score }
  }
  return best?.d ?? null
}

/** A published search that looks like the same pet — the same name and animal, or the same animal and breed:
    "Max already has a report". */
export function similarReport(candidate: LostDraft): LostReport | null {
  return (
    getState().reports.find(
      (r) =>
        r.id !== candidate.id &&
        r.status !== "reunited" &&
        r.draft.submitted &&
        !candidate.notSame?.includes(r.id) &&
        !twoNames(r.draft, candidate) &&
        ((!!petOf(candidate) && petOf(r.draft) === petOf(candidate)) ||
          sameKind(r.draft, candidate))
    ) ?? null
  )
}

/** One row per pet: the newest unfinished draft of each (older copies of the same pet are folded in when it's
    opened). */
export const onePerPet = (drafts: LostDraft[]) =>
  unfinished(drafts).filter(
    (d, i, all) =>
      !petOf(d) || all.findIndex((x) => petOf(x) === petOf(d)) === i
  )
