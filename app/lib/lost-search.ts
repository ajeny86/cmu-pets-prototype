"use client"

/* AI Matching for a lost pet (spec "Lost Pet Report, Initial AI Matching & Successful Search Flow").
   Compares the owner's report with the found and spotted reports there are now: the database's and the ones made
   on this device. How the animal looks comes first; place and time only add to a visual match — an animal is
   never a match just because it was near. Missing photos or details never rule a report out: they're listed as
   unknown. The AI suggests; only the owner decides whether it's their pet.
   Everything here works on the open report (`state.draft`), which the store keeps in `drafts` (not published)
   or in `reports` (published) under the same draft_id. */

import { LOOKALIKE, type LatLng } from "@/lib/ai/engine"
import { photoSimilarity } from "@/lib/ai/photo"
import { cap, field, freshDraft, petLabel, searchBasis, searchOutdated, sizeMatters, type LostDraft, type LostSearch, type SearchMapSettings, type SearchMatch } from "@/lib/ai/story"
import { fmtKm, kmBetween } from "@/lib/demo-data"
import { compareBreeds, recogniseBreed } from "@/lib/breeds/lookup"
import { AREAS, REPORTS, whereText, type PetReport } from "@/lib/lost-pets/db"
import { reportDate, toColour, toSize, toSpecies } from "@/lib/lost-pets/query"
import { daysSinceLost, searchRadiusFor } from "@/lib/search-radius"
import { getState, submitDraft, update, type BuddyState, type FoundReport, type SearchStat } from "@/lib/store"

const DAY = 864e5

/* ---------- the reports a lost pet is compared with ---------- */

export type Candidate = {
  key: string
  kind: "found" | "spotted"
  species: string | null
  breed: string | null
  colour: string | null
  colourText: string | null
  size: "small" | "medium" | "large" | null
  sex: string | null
  marks: string | null
  collar: string | null
  chip: string | null
  photo: string | null
  place: string
  ll: LatLng | null
  at: number
  description: string
  /** Where the animal is now ("With the finder"), for found reports. */
  now: string | null
  /** The animal went home: the report is closed. */
  reunited: boolean
}

const titleOf = (c: Pick<Candidate, "size" | "colourText" | "colour" | "breed" | "species">) =>
  cap([c.size, (c.colourText || c.colour || "").toLowerCase(), c.breed || c.species || "animal"].filter(Boolean).join(" "))

function fromDb(r: PetReport): Candidate {
  return {
    key: `db:${r.id}`,
    kind: r.status === "found" ? "found" : "spotted",
    species: r.species,
    breed: r.breed,
    colour: r.colour,
    colourText: r.coat,
    size: r.size,
    sex: r.sex,
    marks: r.marks,
    collar: r.collar,
    chip: r.chip,
    photo: r.photo ?? null,
    place: whereText(r),
    ll: AREAS[r.area].ll as LatLng,
    at: reportDate(r).getTime(),
    description: r.description,
    now: r.now,
    reunited: r.status === "reunited",
  }
}

const NOW_TEXT = { with: "With the finder", home: "Taken home by the finder" } as const

function fromLocal(r: FoundReport): Candidate {
  const text = `${r.animal} ${r.notes}`
  const breed = r.reading?.breed || r.animal.match(/looks like an? ([^·]+)/i)?.[1].trim() || null
  const colourText = r.reading?.colour || r.animal.split("·").map((x) => x.trim()).find((x) => toColour(x)) || null
  return {
    key: `local:${r.id}`,
    kind: r.now === "seen" ? "spotted" : "found",
    species: toSpecies(r.reading?.kind) ?? toSpecies(r.animal),
    breed,
    colour: toColour(colourText) ?? toColour(text),
    colourText,
    size: toSize(text),
    sex: /\b(female|girl)\b/i.test(text) ? "female" : /\b(male|boy)\b/i.test(text) ? "male" : null,
    marks: null,
    collar: r.collar || null,
    chip: null,
    photo: r.photo,
    place: r.spot || "Place not given",
    ll: r.spotLL,
    at: r.createdAt,
    description: r.notes || r.animal,
    now: r.now && r.now !== "seen" ? NOW_TEXT[r.now] : null,
    reunited: false,
  }
}

/** Every report a lost pet can be compared with, plus closed ones (to tell a saved match it's no longer available). */
export function candidates(s: BuddyState): Candidate[] {
  return [...REPORTS.filter((r) => r.status !== "lost").map(fromDb), ...s.foundReports.map(fromLocal)]
}

/** Other people's lost pets, for the map's "Other lost pets" layer (the database's; this device's other searches). */
export function otherLost(s: BuddyState, ownId?: string) {
  const db = REPORTS.filter((r) => r.status === "lost").map((r) => ({ key: `db:${r.id}`, species: r.species as string | null, title: titleOf({ size: r.size, colourText: r.coat, colour: r.colour, breed: r.breed, species: r.species }), place: whereText(r), ll: AREAS[r.area].ll as LatLng }))
  const mine = s.reports
    .filter((r) => r.id !== ownId && r.draft.lostPin)
    .map((r) => ({ key: `lost:${r.id}`, species: toSpecies(field(r.draft, "species").v || r.draft.species), title: cap(petLabel(r.draft)), place: field(r.draft, "lost").v || field(r.draft, "city").v, ll: r.draft.lostPin as LatLng }))
  return [...db, ...mine]
}

export const candidateFor = (s: BuddyState, key: string) => candidates(s).find((c) => c.key === key) ?? null

/** Saved or contacted match whose report is gone: closed because the animal went home, or removed. */
export function unavailable(s: BuddyState, key: string): "reunited" | "removed" | null {
  const c = candidateFor(s, key)
  return !c ? "removed" : c.reunited ? "reunited" : null
}

/* ---------- comparing ---------- */

type Lost = {
  species: string | null
  breed: string | null
  colour: string | null
  colourText: string | null
  size: "small" | "medium" | "large" | null
  sex: string | null
  marks: string | null
  collar: string | null
  photo: string | null
  /** Midnight of the day it went missing. */
  since: number
  pet: string
  dog: boolean
}

export function lostOf(d: LostDraft): Lost {
  const v = (k: Parameters<typeof field>[1]) => field(d, k).v.trim() || null
  const since = new Date(Date.now() - daysSinceLost(d) * DAY)
  since.setHours(0, 0, 0, 0)
  const colourText = v("colour") || d.photoColour
  const breed = v("breed") || d.photoBreed
  const own = ownMarks(d)
  return {
    species: toSpecies(v("species") || d.species),
    breed,
    colour: toColour(colourText),
    colourText,
    size: toSize(v("size")),
    sex: /female|girl|самк|девоч|fêmea/i.test(v("sex") || "") ? "female" : /male|boy|самец|мальч|macho/i.test(v("sex") || "") ? "male" : null,
    marks: own,
    collar: v("collar"),
    photo: d.lostPhoto,
    since: since.getTime(),
    pet: petLabel(d),
    dog: sizeMatters(d),
  }
}

/** Special marks, unless they only repeat the breed or colour ("Dachshund, brown" from a photo). */
export function ownMarks(d: LostDraft) {
  const marks = field(d, "traits").v.trim()
  const breed = field(d, "breed").v.trim() || d.photoBreed
  return marks && words(marks).some((w) => !words(breed).includes(w) && !toColour(w)) ? marks : null
}

/** A breed named in a report's description ("a small reddish dachshund…"), when its breed field is empty. */
function breedIn(text: string | null | undefined) {
  const r = recogniseBreed(text)
  return r && r.kind !== "mixed" && r.kind !== "ambiguous" ? r.label : null
}

const STOP = new Set(["with", "white", "black", "brown", "grey", "gray", "small", "large", "very", "little", "some", "that", "this", "have", "near", "left", "right", "on", "the"])
const words = (s: string | null) => (s || "").toLowerCase().split(/[^\p{L}]+/u).filter((w) => w.length > 3 && !STOP.has(w))
const SIZES = ["small", "medium", "large"] as const

export type Evaluated = Omit<SearchMatch, "status" | "prev" | "viewed" | "addedAt" | "contact">

/** Compares one report with the lost pet. null: it can't be this pet, or nothing about it looks like this pet. */
export function evaluate(lost: Lost, c: Candidate, from: LatLng | null, radiusKm: number, sim: number | null, force = false): Evaluated | null {
  if (c.reunited) return null
  if (!force && lost.species && c.species && lost.species !== c.species) return null
  if (!force && c.at < lost.since) return null // reported before the pet went missing
  const reasons: string[] = []
  const differences: string[] = []
  const unknown: string[] = []
  let visual = 0
  let compared = 0
  /** The visual reasons with their weight, for the one-line summary on the card. */
  const top: [number, string][] = []
  const good = (w: number, text: string) => {
    visual += w
    reasons.push(text)
    top.push([w + (/photo/i.test(text) ? 0.5 : 0), text])
  }
  let clash = false
  const seen = c.kind === "found" ? "Found" : "Seen"

  if (!c.species) unknown.push("The report doesn’t say what kind of animal it is")

  // colour
  if (lost.colour && c.colour) {
    compared++
    if (lost.colour === c.colour) {
      good(3, `Same colour: ${(c.colourText || c.colour).toLowerCase()}`)
    } else if (LOOKALIKE.some(([a, b]) => (a === lost.colour && b === c.colour) || (b === lost.colour && a === c.colour))) {
      good(1, `Similar colour — ${lost.colour} and ${c.colour} can look alike in photos`)
    } else {
      clash = true
      differences.push(`Colour: yours is ${(lost.colourText || lost.colour).toLowerCase()}, this one is described as ${(c.colourText || c.colour).toLowerCase()}`)
    }
  } else if (lost.colour) unknown.push("Its colour isn’t mentioned in the report")

  // size — only dogs differ much in size
  if (lost.dog && lost.size && c.size) {
    compared++
    const gap = Math.abs(SIZES.indexOf(lost.size) - SIZES.indexOf(c.size))
    if (!gap) {
      good(1, `Same size: ${c.size}`)
    } else {
      if (gap > 1) clash = true
      differences.push(`Size: yours is ${lost.size}, this one is described as ${c.size}`)
    }
  } else if (lost.dog && lost.size) unknown.push("Its size isn’t mentioned")

  // breed — a guess on both sides. Breeds easily taken for one another (a Labrador and a Golden) are only a
  // difference; two dog breeds nobody mixes up (a dachshund and a spitz) can't be the same pet, whatever the colour
  // and size say. Breeds the knowledge base (lib/breeds) doesn't know: compared by their words.
  const cBreed = c.breed || breedIn(c.description)
  if (lost.breed && cBreed) {
    compared++
    const kb = compareBreeds(lost.breed, cBreed)
    if (kb === "same" || (!kb && words(lost.breed).some((w) => words(cBreed).includes(w)))) {
      good(2, `Looks like the same breed: ${cBreed}`)
    } else if (kb === "different") {
      clash = true
      differences.push(`Breed: yours is a ${lost.breed}, this one looks like a ${cBreed} — a different breed`)
    } else differences.push(`Breed: you said ${lost.breed}, the report says ${cBreed}`)
  }

  // special marks
  if (lost.marks) {
    const hay = words(`${c.marks || ""} ${c.description}`)
    const same = words(lost.marks).filter((w) => hay.includes(w))
    if (same.length) {
      compared++
      good(2.5, `Mentions the same mark: ${same.slice(0, 3).join(", ")}`)
    } else unknown.push(`Your pet’s special marks (${lost.marks}) aren’t mentioned`)
  }

  // collar — collars come off, so it's only ever a difference
  if (lost.collar && !/^(no|none|without|нет|без)/i.test(lost.collar)) {
    if (!c.collar) unknown.push("The report doesn’t say whether it wears a collar")
    else if (/^(no|none|without|нет|без)/i.test(c.collar)) differences.push(`Collar: yours wears one (${lost.collar}), this one had none`)
    else if (words(lost.collar).some((w) => words(c.collar).includes(w))) {
      good(1, `Collar looks the same: ${c.collar}`)
    } else differences.push(`Collar: yours is ${lost.collar}, this one is ${c.collar}`)
  }

  // sex
  if (lost.sex && c.sex) {
    if (lost.sex === c.sex) reasons.push(`Same sex: ${c.sex}`)
    else differences.push(`Sex: yours is ${lost.sex}, this one is described as ${c.sex}`)
  }

  // photos: a hint, never proof
  if (lost.photo && c.photo) {
    if (sim == null) unknown.push("We couldn’t compare the photos this time")
    else {
      compared++
      if (sim >= 0.8) {
        good(3, "The photos look very alike")
      } else if (sim >= 0.65) {
        good(1, "The photos look somewhat alike")
      } else if (sim < 0.45) differences.push("The photos look quite different (photo comparison is only a hint)")
    }
  } else if (!c.photo) unknown.push("No photo in this report, so we couldn’t compare how it looks")
  else unknown.push("Your report has no photo, so we couldn’t compare photos")

  if (!c.chip) unknown.push("Microchip not checked yet — any vet can scan it for free")

  // place and time come second
  const km = from && c.ll ? Math.round(kmBetween(from, c.ll) * 10) / 10 : null
  let near = 0
  if (km == null) unknown.push("The exact place isn’t known")
  else if (km <= radiusKm) {
    near = 1
    reasons.push(km < 0.1 ? `${seen} in the same area where ${lost.pet} went missing` : `${seen} ${fmtKm(km)} from where ${lost.pet} went missing`)
  } else if (km > radiusKm * 3) differences.push(`${seen} ${fmtKm(km)} away — farther than pets usually go`)
  const days = Math.floor((c.at - lost.since) / DAY)
  if (days <= 7) reasons.push(days <= 0 ? `${seen} the day ${lost.pet} went missing` : `${seen} ${days} day${days > 1 ? "s" : ""} after ${lost.pet} went missing`)
  else if (days > 30) differences.push(`${seen} ${days} days after ${lost.pet} went missing`)

  if (lost.species && c.species && lost.species !== c.species) differences.unshift(`Kind of animal: yours is a ${lost.species}, this one is a ${c.species}`)
  if (c.at < lost.since) differences.unshift(`${seen} before ${lost.pet} went missing`)
  const photoTwin = sim != null && sim >= 0.8
  if (clash && !photoTwin && !force) return null
  // looks alike, or nothing about its looks could be checked and it was seen around the right place
  const lookAlike = visual >= 2
  const unchecked = compared === 0 && km != null && km <= radiusKm * 2
  if (!lookAlike && !unchecked && !force) return null

  const relevance = lookAlike
    ? top
        .sort((a, b) => b[0] - a[0])
        .slice(0, 2)
        .map(([, t]) => t)
        .join(" · ")
    : unchecked
      ? `Same kind of animal ${c.kind === "found" ? "found" : "seen"} nearby — we couldn’t check how it looks`
      : "You picked this one on the map — AI didn’t suggest it"
  return {
    key: c.key,
    rank: visual * 10 + near * 3 + (days <= 7 ? 1 : 0),
    relevance,
    reasons,
    differences,
    unknown,
    km,
    card: { kind: c.kind, title: titleOf(c), place: c.place, at: c.at, species: c.species },
  }
}

const timeout = <T,>(p: Promise<T>, ms: number) => Promise.race([p, new Promise<null>((r) => setTimeout(() => r(null), ms))])

/** Runs matching for a report. Throws on a technical failure — that's not the same as "no matches". */
export async function findPotentialMatches(d: LostDraft, from: LatLng | null): Promise<Evaluated[]> {
  const s = getState()
  const lost = lostOf(d)
  const radius = searchRadiusFor(d).km
  const pool = candidates(s).filter((c) => !c.reunited && (!lost.species || !c.species || c.species === lost.species) && c.at >= lost.since)
  const sims = await Promise.all(
    pool.map((c) => (lost.photo && c.photo ? timeout(photoSimilarity(lost.photo, c.photo), 25000).catch(() => null) : Promise.resolve(null)))
  )
  return pool
    .map((c, i) => evaluate(lost, c, from, radius, sims[i]))
    .filter((x): x is Evaluated => !!x)
    .sort((a, b) => b.rank - a.rank || (a.km ?? 99) - (b.km ?? 99))
}

/** Puts a new result together with what the owner already did: unreviewed matches that no longer fit go,
    saved and contacted ones always stay, dismissed ones never come back, new ones are added once. */
export function mergeMatches(old: SearchMatch[], fresh: Evaluated[], now = Date.now()): SearchMatch[] {
  const strip = (e: Evaluated) => e
  const out: SearchMatch[] = []
  for (const m of old) {
    const f = fresh.find((x) => x.key === m.key)
    if (m.status === "dismissed") out.push(m)
    else if (m.status === "saved" || m.status === "contacted") out.push(f ? { ...m, ...strip(f), fromMap: false } : m)
    else if (f) out.push({ ...m, ...strip(f) })
  }
  for (const f of fresh) if (!old.some((m) => m.key === f.key)) out.push({ ...strip(f), status: "new", addedAt: now })
  return out.sort((a, b) => b.rank - a.rank)
}

/* ---------- what the owner does (always on the open report) ---------- */

/** Changes the open search (no-op when there is none). */
export function onSearch(fn: (x: LostSearch, s: BuddyState) => void) {
  update((s) => {
    if (s.draft.search) fn(s.draft.search, s)
  })
}

function onMatch(key: string, fn: (m: SearchMatch, s: BuddyState) => void) {
  onSearch((x, s) => {
    const m = x.matches.find((y) => y.key === key)
    if (m) fn(m, s)
  })
}

/** Saves the result of a search on the report (the same draft_id: never a second report). */
export function saveSearchResult(fresh: Evaluated[] | null, error?: string) {
  update((s) => {
    const d = s.draft
    const now = Date.now()
    const before = d.search
    if (error || !fresh) {
      d.search = { startedAt: before?.startedAt ?? now, ranAt: before?.ranAt ?? 0, basis: before?.basis ?? "", matches: before?.matches ?? [], error: error || "Matching failed", publishedAt: before?.publishedAt, contactName: before?.contactName }
      return
    }
    d.search = {
      ...before,
      startedAt: before?.startedAt ?? now,
      ranAt: now,
      basis: searchBasis(d),
      matches: mergeMatches(before?.matches ?? [], fresh, now),
      error: null,
    }
  })
}

/** A report the owner opened on the map that AI didn't suggest: compared on the spot, not stored until saved or dismissed. */
export function explore(s: BuddyState, d: LostDraft, key: string, from: LatLng | null): SearchMatch | null {
  const c = candidateFor(s, key)
  if (!c) return null
  const e = evaluate(lostOf(d), c, from, searchRadiusFor(d).km, null, true)
  return e ? { ...e, status: "new", addedAt: Date.now(), fromMap: true } : null
}

/** The stored match, or the report compared on the spot (opened from the map). */
export function matchFor(s: BuddyState, d: LostDraft, key: string, from: LatLng | null) {
  return d.search?.matches.find((m) => m.key === key) ?? explore(s, d, key, from)
}

/** Matches still in play: not dismissed. */
export const activeMatches = (x?: LostSearch) => (x?.matches ?? []).filter((m) => m.status !== "dismissed")
export const savedMatches = (x?: LostSearch) => (x?.matches ?? []).filter((m) => m.status === "saved" || m.status === "contacted")

export function viewMatch(key: string) {
  onMatch(key, (m) => void (m.viewed = true))
}

/** Adds a report picked on the map to this search (saved or dismissed), once. */
function ensure(x: LostSearch, s: BuddyState, key: string, from: LatLng | null) {
  let m = x.matches.find((y) => y.key === key)
  if (!m) {
    const e = explore(s, s.draft, key, from)
    if (!e) return null
    m = e
    x.matches.push(m)
  }
  return m
}

export function saveMatch(key: string, from: LatLng | null = null) {
  onSearch((x, s) => {
    const m = ensure(x, s, key, from)
    if (m?.status === "new") m.status = "saved"
  })
}

export function unsaveMatch(key: string) {
  onSearch((x) => {
    const m = x.matches.find((y) => y.key === key)
    if (m?.status !== "saved") return
    // picked on the map, not suggested by AI: unsaving just lets it go
    if (m.fromMap) x.matches = x.matches.filter((y) => y !== m)
    else m.status = "new"
  })
}

/** "Not my pet": out of the list at once, never deleted at the source, never suggested again. */
export function dismissMatch(key: string, from: LatLng | null = null) {
  onSearch((x, s) => {
    const m = ensure(x, s, key, from)
    if (!m || m.status === "dismissed") return
    m.prev = m.status
    m.status = "dismissed"
  })
}

export function undoDismiss(key: string) {
  onSearch((x) => {
    const m = x.matches.find((y) => y.key === key)
    if (m?.status !== "dismissed") return
    m.status = m.prev ?? "new"
    delete m.prev
    if (m.fromMap && m.status === "new") x.matches = x.matches.filter((y) => y !== m)
  })
}

/** "Show them again": every match marked "Not my pet" back on the list, as it was before. */
export function showDismissed() {
  onSearch((x) => {
    for (const m of x.matches.filter((y) => y.status === "dismissed")) {
      m.status = m.prev ?? "new"
      delete m.prev
    }
    x.matches = x.matches.filter((m) => !(m.fromMap && m.status === "new"))
  })
}

/** Saved match whose report was closed or removed: off the saved list. */
export const removeSaved = dismissMatch

/** "Contact finder / reporter": the message goes to the report's internal inbox — the finder never sees the email. */
export function contactFinder(key: string, msg: { name: string; email: string; message: string }) {
  update((s) => {
    const x = s.draft.search
    const m = x ? ensure(x, s, key, s.draft.lostPin) : null
    if (!x || !m) return
    const at = Date.now()
    m.status = "contacted"
    m.contact = { ...msg, at, outcome: "waiting" }
    x.contactName = msg.name
    const email = field(s.draft, "email")
    if (!email.v) Object.assign(email, { v: msg.email, s: "ok" })
    // a report made on this device: its inbox is here too
    const local = key.startsWith("local:") ? s.foundReports.find((r) => `local:${r.id}` === key) : null
    if (local) {
      ;(local.inbox ??= []).push({ from: msg.name, text: msg.message, at, search: s.draft.id })
    }
  })
}

export function setOutcome(key: string, outcome: "waiting" | "unsure") {
  onMatch(key, (m) => {
    if (m.contact) m.contact.outcome = outcome
  })
}

/** Publishes the report: the same draft_id, now on the search map, with match notifications on. */
/** `alerts` — emails about new potential matches; on a computer they are optional (Figma L11), elsewhere always on. */
export function publishSearch(email: string, alerts = true) {
  update((s) => {
    const e = field(s.draft, "email")
    if (email && e.v !== email) Object.assign(e, { v: email, s: "ok" })
    const now = Date.now()
    s.draft.published = true
    s.draft.search = { startedAt: now, ranAt: 0, basis: "", matches: [], ...s.draft.search, publishedAt: now }
    submitDraft(s)
    if (alerts) s.settings.matchAlerts = true
    s.draft.search.alerts = alerts
  })
}

/* ---------- finishing: "My pet is found" ---------- */

const WELCOME = "buddy:welcome-home"

/** Ends the search — "My pet is found" (reunited) or "Delete report" (stopped without a confirmed reunion).
    Keeps anonymous numbers, then takes the report off the map and deletes its matches, drafts and messages.
    Reunited with an account: the report itself goes to the owner's archive (closedSearches) until they delete it. */
function endSearch(outcome: SearchStat["outcome"], viaMatch?: string) {
  let info = { name: "", published: false, archived: false }
  update((s) => {
    const d = s.draft
    const id = d.id
    const x = d.search
    const contacted = (x?.matches ?? []).some((m) => m.status === "contacted")
    s.stats.push({
      animal: toSpecies(field(d, "species").v || d.species) ?? "other",
      days: Math.max(0, Math.round((Date.now() - (x?.startedAt ?? d.updatedAt ?? Date.now())) / DAY)),
      outcome,
      // a suggestion alone isn't success: "Yes" only when the owner says the match was their pet
      ai: outcome !== "Reunited" ? "Unknown" : viaMatch ? "Yes" : contacted ? "Unknown" : "No",
    })
    const archived = outcome === "Reunited" && !!s.profile
    if (archived) {
      s.closedSearches = s.closedSearches ?? []
      s.closedSearches.unshift({
        id: id || String(Date.now()),
        petId: d.fromPet,
        pet: d.pet?.trim() || cap(petLabel(d)),
        species: field(d, "species").v || d.species || "",
        photo: d.lostPhoto ?? null,
        city: field(d, "city").v,
        lost: missingDate(d),
        startedAt: x?.startedAt ?? d.updatedAt ?? Date.now(),
        closedAt: Date.now(),
        published: !!d.submitted,
      })
    }
    info = { name: d.pet, published: !!d.submitted, archived }
    s.drafts = s.drafts.filter((y) => y.id !== id)
    s.reports = s.reports.filter((r) => r.id !== id)
    for (const r of s.foundReports) if (r.inbox) r.inbox = r.inbox.filter((b) => b.search !== id)
    if (s.currentReport === id) s.currentReport = null
    s.draft = freshDraft()
  })
  return info
}

export function completeSearch(viaMatch?: string) {
  const info = endSearch("Reunited", viaMatch)
  try {
    sessionStorage.setItem(WELCOME, JSON.stringify(info))
  } catch {}
}

/** "Delete report": the owner stops searching and the report is deleted; not counted as a reunion. */
export function closeSearch() {
  endSearch("Closed — reunion not confirmed")
}

/** Deletes a closed search from the owner's archive, for good. */
export function deleteClosedSearch(id: string) {
  update((s) => void (s.closedSearches = (s.closedSearches ?? []).filter((r) => r.id !== id)))
}

export function welcomeInfo(): { name: string; published: boolean; archived?: boolean } | null {
  try {
    return JSON.parse(sessionStorage.getItem(WELCOME) || "null")
  } catch {
    return null
  }
}

export function clearWelcome() {
  try {
    sessionStorage.removeItem(WELCOME)
  } catch {}
}

/** Deletes a report the owner no longer needs (not "found" — no statistics): off the map, with its matches and messages. */
export function deleteSearch(id: string) {
  update((s) => {
    s.drafts = s.drafts.filter((y) => y.id !== id)
    s.reports = s.reports.filter((r) => r.id !== id)
    for (const r of s.foundReports) if (r.inbox) r.inbox = r.inbox.filter((b) => b.search !== id)
    if (s.currentReport === id) s.currentReport = null
    if (s.draft.id === id) s.draft = freshDraft()
  })
}

/** One line about where a search stands, for cards ("Published · 2 potential matches"). */
export function searchStatus(d: LostDraft) {
  const x = d.search
  const k = activeMatches(x).length
  const state = d.submitted ? "Published" : "Not published"
  if (!x?.ranAt) return `${state} · not checked yet`
  return `${state} · ${k ? `${k} potential match${k > 1 ? "es" : ""}` : "no matches yet"}`
}

/* ---------- opening a search ---------- */

/** Every search the owner has on this device: unpublished ones (in drafts) and published ones. */
export function allSearches(s: BuddyState) {
  return [...s.drafts.filter((d) => !d.submitted), ...s.reports.map((r) => r.draft)]
}

/** Makes a saved search the open one, as it was left. */
export function openSearch(id: string) {
  update((s) => {
    const d = s.drafts.find((x) => x.id === id) ?? s.reports.find((r) => r.id === id)?.draft
    if (!d) return
    s.draft = structuredClone(d)
    if (d.submitted) s.currentReport = id
  })
}

export const SEARCH = {
  searching: "/lost-found/lost/searching",
  matches: "/lost-found/lost/matches",
  match: (key: string) => `/lost-found/lost/matches/${encodeURIComponent(key)}`,
  publish: "/lost-found/lost/publish",
  workspace: "/lost-found/lost/workspace",
  home: "/lost-found/lost/welcome-home",
}

/** The owner has the workspace: published, or opened it after the first matching. */
export const inWorkspace = (d: LostDraft) => !!(d.submitted || d.search?.lastVisit)

/** Where a search lives once matching ran: the Search Workspace (published or not). */
export const searchHome = (d: LostDraft) => (d.submitted || d.search ? SEARCH.workspace : null)

/* ---------- Search Workspace ---------- */

const VISIT = "buddy:workspace-visit"

/** The workspace keeps Clue's chat, the map settings and the steps on the search record: a report opened there before
    its first check gets an empty one ("not checked yet"), so nothing said or set there is lost. */
export function ensureSearch() {
  if (getState().draft.search) return
  update((s) => {
    s.draft.search ??= { startedAt: Date.now(), ranAt: 0, basis: "", matches: [] }
  })
}

/** Counts a visit to the workspace once per browser session: matches added after the previous visit are "New". */
export function markVisit() {
  const id = getState().draft.id ?? ""
  try {
    if (sessionStorage.getItem(VISIT) === id) return
    sessionStorage.setItem(VISIT, id)
  } catch {}
  onSearch((x) => {
    x.prevVisit = x.lastVisit
    x.lastVisit = Date.now()
  })
}

/** The matches in the workspace's order: new since the last visit, then not reviewed yet (best first), then saved. */
export function matchGroups(x: LostSearch | undefined, gone: (key: string) => boolean) {
  const open = activeMatches(x).filter((m) => m.status === "new" && !m.fromMap && !gone(m.key))
  const isNew = (m: SearchMatch) => !m.viewed && m.addedAt > (x?.prevVisit ?? 0)
  const byRank = (a: SearchMatch, b: SearchMatch) => b.rank - a.rank
  return {
    fresh: open.filter(isNew).sort(byRank),
    unreviewed: open.filter((m) => !isNew(m)).sort(byRank),
    saved: savedMatches(x),
  }
}

/** The search map: found and spotted on, other lost pets off, the pet's species only, AI matches highlighted. */
export const defaultMap = (): SearchMapSettings => ({ animals: "same", found: true, spotted: true, lost: false, help: true, predicted: false, ai: true, radiusKm: 3, v: 2 })
export const mapSettings = (d: LostDraft): SearchMapSettings => {
  const m = d.search?.map
  // settings saved before v2 (the filters changed then) start again from the defaults for what animals are shown
  return { ...defaultMap(), ...m, ...(m && m.v !== 2 ? { found: true, spotted: true, lost: false, v: 2 } : {}) }
}

/** Published reports keep being checked for new matches; a search the owner changed waits for "Check for matches again". */
export function needsAutoCheck(d: LostDraft, now = Date.now()) {
  const x = d.search
  return !!(d.submitted && x?.ranAt && !searchOutdated(d) && now - x.ranAt > 10 * 60e3)
}

/* ---------- recommended next steps ---------- */

export type Step = { id: string; text: string; auto?: boolean; done: boolean; tool?: "matches" | "share" | "poster" | "help" | "publish" | "map" }

/** Adapts to the animal, how long it's been, and what the owner already did. Only facts the app can know tick
    themselves (published, poster made); printing, posting or calling is ticked by the owner. */
export function nextSteps(d: LostDraft, newCount: number): Step[] {
  const x = d.search
  const ticked = (id: string) => !!x?.steps?.[id]
  const sp = toSpecies(field(d, "species").v || d.species)
  const n = petLabel(d)
  const days = daysSinceLost(d)
  const out: Step[] = []
  const add = (id: string, text: string, tool?: Step["tool"]) => out.push({ id, text, done: ticked(id), tool })
  out.push({ id: "publish", text: "Publish your report", auto: true, done: !!d.submitted, tool: d.submitted ? undefined : "publish" })
  if (newCount) out.push({ id: "new-matches", text: `Check ${newCount} new potential match${newCount > 1 ? "es" : ""}`, auto: true, done: false, tool: "matches" })
  // the order the owner works through: tell people (post, poster), then the places that can help, then the street
  add("share", "Share a missing pet post on social media", "share")
  out.push({ id: "poster", text: "Create a missing pet poster", auto: true, done: !!x?.posterAt, tool: "poster" })
  add("vets", "Find vets, shelters and pet shops nearby on the map", "help")
  if (sp === "cat") add("look", days < 2 ? "Check hiding places within a few houses: under cars, in sheds, basements and garages" : "Check hiding places again at dawn and dusk — cats often stay close and quiet")
  else if (sp === "dog") add("look", `Walk nearby streets and parks, calling ${n} calmly`)
  else add("look", "Check nearby hedges, gardens and low hiding places")
  if (days < 2 && (sp === "cat" || sp === "dog")) add("smell", "Leave something that smells of home by the door")
  if (x?.posterAt) add("put-up", `Put up posters near where ${n} went missing and near home`, "help")
  if (days >= 3) add("shelters-visit", `Visit shelters in person — staff may not recognise ${n} from a description`, "help")
  return out
}

export function tickStep(id: string, on: boolean) {
  onSearch((x) => {
    x.steps = { ...x.steps, [id]: on }
  })
}

/* ---------- the social post (from the saved report; nothing is posted by the app) ---------- */

const MONTH = { day: "numeric", month: "long" } as const

/** "1 December" from the report's missing-since; null when not known. */
export function missingDate(d: LostDraft) {
  const t = field(d, "time")
  if (t.date) return new Date(t.date + "T12:00").toLocaleDateString("en-GB", MONTH)
  const days = daysSinceLost(d)
  if (!t.v) return null
  return new Date(Date.now() - days * DAY).toLocaleDateString("en-GB", MONTH)
}

/** Clean values only: no prompts, placeholders or "Not sure". */
export function clean(v: string | null | undefined) {
  const t = (v || "").trim()
  // no placeholders, prompts or bare map coordinates ("Pin 38.7223, -9.1393")
  if (!t || /^(not sure|unknown|n\/a|none|-)$/i.test(t) || /likely|\bor\b.*mixed|placeholder/i.test(t) || /^pin\s+-?\d/i.test(t)) return ""
  return t
}

export function postText(d: LostDraft, contact: { name: string; value: string }) {
  const v = (k: Parameters<typeof field>[1]) => clean(field(d, k).v)
  const sp = (toSpecies(v("species") || d.species) ?? "pet").toUpperCase()
  const name = d.pet?.trim()
  const who = name || `this ${sp.toLowerCase()}`
  const where = [v("lost"), v("city")].filter(Boolean).join(", ")
  const when = missingDate(d)
  const lines = [
    `MISSING ${sp}${name ? ` — ${name.toUpperCase()}` : ""}`,
    "",
    [cap(name || `our ${sp.toLowerCase()}`), "went missing", when ? `on ${when}` : "", where ? `near ${where}` : ""].filter(Boolean).join(" ") + ".",
    [v("breed") || d.photoBreed, v("size") && v("size").toLowerCase(), v("colour") && `${v("colour").toLowerCase()} coat`, v("collar") && `collar: ${v("collar")}`].filter(Boolean).join(", "),
    ownMarks(d) ? `Special marks: ${clean(ownMarks(d))}` : "",
    "",
    `If you’ve seen ${who} or have any information, please contact ${contact.name}.`,
    `Contact: ${contact.value}`,
    "",
    `Please share this post to help bring ${name || "them"} home.`,
  ]
  return lines
    .filter((l, i, a) => l !== "" || (a[i - 1] !== "" && i > 0))
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim()
}
