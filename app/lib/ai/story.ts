/* Typed helpers around the ported prototype logic (./engine.js) for the lost-pet report. */

import { applyBreed, type BreedNote } from "@/lib/breeds/infer"
import { cityFor } from "@/lib/report/places"
import {
  autocorrect,
  bindReport,
  cap,
  dayLabel,
  detectIntent,
  isoDay,
  timeFromChip,
  type Field,
  type FieldKey,
  type ReportState,
  type StoryFound,
} from "@/lib/ai/engine"

export type { Field, FieldKey, ReportState, StoryFound }
export type Intent = ReturnType<typeof detectIntent>

export function freshFields(): Field[] {
  // Spec §6 "Conditional Required Fields": always species, last known location and when;
  // plus a photo — or, without one, type/breed, size, main colour and coat (see requiredKeys).
  // `req` marks the always-required ones; the rest depends on the photo choice.
  return [
    { k: "species", label: "Animal", v: "", s: "missing", req: true },
    { k: "city", label: "Area / city", v: "", s: "optional" },
    { k: "lost", label: "Last seen", v: "", s: "optional" },
    { k: "time", label: "Missing since", v: "", s: "missing", req: true },
    { k: "breed", label: "Breed or type", v: "", s: "optional" },
    { k: "size", label: "Size", v: "", s: "optional" },
    { k: "colour", label: "Main colour", v: "", s: "optional" },
    { k: "coat", label: "Coat", v: "", s: "optional" },
    { k: "name", label: "Name", v: "", s: "optional" },
    { k: "sex", label: "Sex", v: "", s: "optional" },
    { k: "age", label: "Age", v: "", s: "optional" },
    { k: "traits", label: "Special marks", v: "", s: "optional" },
    { k: "collar", label: "Collar", v: "", s: "optional" },
    { k: "chip", label: "Microchip", v: "", s: "optional" },
    { k: "email", label: "Email", v: "", s: "optional" },
    { k: "contact", label: "Phone", v: "", s: "optional" },
    { k: "home", label: "Home location", v: "", s: "optional" },
  ]
}

/** One line of the conversation with Clue on the report screen (spec §3–§14). */
export type ConvoMsg = {
  id: string
  from: "clue" | "me"
  text: string
  /** An interactive card inside the conversation; plain text when absent. */
  kind?:
    | "understood"
    | "plan"
    | "profile"
    | "photo"
    | "location"
    | "date"
    | "chips"
    | "confirm"
    | "saved"
    | "complete"
    | "email"
    | "welcome"
    | "unavailable"
    | "reunited"
    | "search"
  /** What the card needs (chip options, the asked field, the pending change…). */
  data?: Record<string, unknown>
  /** The user answered it: its buttons are no longer active. */
  done?: boolean
  /** A voice message: its length in seconds. */
  voice?: number
}

/** A report's photo and what was read from it. */
export type PhotoState = Pick<
  LostDraft,
  "lostPhoto" | "photoKind" | "photoBreed" | "photoSize" | "photoColour" | "photoLook" | "photoNote" | "fromProfile"
>

export type PendingChange = {
  k: FieldKey
  from: string
  to: string
  /** Why Clue suggests it (a breed's usual size). */
  why?: string
}

/* ---------- the search for a lost pet (AI Matching) ---------- */

/** new: not reviewed yet · saved: "save for later" · contacted: the owner wrote to the finder · dismissed: "not my pet". */
export type MatchStatus = "new" | "saved" | "contacted" | "dismissed"
export type ContactOutcome = "waiting" | "unsure"

/** A found or spotted report that could be this pet. It points to the source report (`key`), never copies it:
    `card` only keeps what's needed to say which report it was once the source is closed or removed. */
export type SearchMatch = {
  key: string
  status: MatchStatus
  /** The status before "Not my pet", for Undo. */
  prev?: Exclude<MatchStatus, "dismissed">
  /** Opened at least once. */
  viewed?: boolean
  addedAt: number
  rank: number
  /** One short line: why it's in the list. */
  relevance: string
  reasons: string[]
  differences: string[]
  unknown: string[]
  /** km from where the pet went missing, when both places are known. */
  km: number | null
  card: {
    kind: "found" | "spotted"
    title: string
    place: string
    at: number
    species: string | null
  }
  contact?: {
    name: string
    email: string
    message: string
    at: number
    outcome?: ContactOutcome
  }
  /** Picked by the owner on the map — AI didn't suggest it. */
  fromMap?: boolean
}

export type LostSearch = {
  startedAt: number
  /** The last time matching ran (only when the owner asks: first search, "Check for matches again"). */
  ranAt: number
  /** The report's details the last search used — when they change, Clue offers to check again. */
  basis: string
  matches: SearchMatch[]
  /** Matching couldn't run (a technical failure, not "no matches"). */
  error?: string | null
  publishedAt?: number
  /** The owner's name, kept for the next message to a finder, the post and the poster. */
  contactName?: string
  /* ---- Search Workspace (spec "Search Workspace"): one record, shared by Clue and the form ---- */
  /** Visits to the workspace: matches added after the previous one are "New". */
  prevVisit?: number
  lastVisit?: number
  /** Emails about new potential matches (published reports). Off = unsubscribed; the search goes on. */
  alerts?: boolean
  /** A missing-pet poster was made (the checklist ticks itself; printing it can't be known). */
  posterAt?: number
  /** Next steps the owner ticked by hand. */
  steps?: Record<string, boolean>
  map?: SearchMapSettings
  /** Where to look for vets, shelters and pet shops; the pet's home stays private (never on the report). */
  help?: {
    from: HelpFrom
    ll?: [number, number] | null
    name?: string
    kinds?: HelpKind[]
  }
  /** The pet's home area for Nearby help — private, never published. */
  home?: { ll: [number, number]; name: string } | null
  /** The email shown on the post / poster, only if the owner added one there. */
  postEmail?: string
  /** Clue's conversation in the workspace. */
  chat?: WorkspaceMsg[]
}

export type HelpFrom = "last" | "home" | "me" | "other"
export type HelpKind = "vet" | "shelter" | "shop"
export type SearchMapSettings = {
  animals: "same" | "same+unknown" | "all"
  found: boolean
  spotted: boolean
  lost: boolean
  help: boolean
  /** The likely area it moved in — an estimate, off by default. */
  predicted: boolean
  /** AI's potential matches around, marked ✧. */
  ai?: boolean
  radiusKm: number
  /** No search area: the map shows reports everywhere, not only within `radiusKm`. */
  everywhere?: boolean
  /** More filters: animals of another species, and reports whose species isn't known (off: only the pet's species). */
  otherSpecies?: boolean
  unknownSpecies?: boolean
  /** Only reports seen within this many days; "lost" = since the pet went missing; "date" = since `sinceDate`;
      absent (or the older "any") = since the pet went missing. */
  since?: "any" | "lost" | "1d" | "3d" | "7d" | "30d" | "date"
  /** The day picked for "From a date…": YYYY-MM-DD. */
  sinceDate?: string
  /** Settings version: 2 = other lost pets are off unless the owner turns them on. */
  v?: number
}
/** A tool Clue can open in the workspace — the same component the form uses. */
export type WorkspaceTool =
  | "matches"
  | "saved"
  | "map"
  | "share"
  | "poster"
  | "help"
  | "steps"
  | "edit"
  | "recheck"
  | "found"
  | "publish"
/** route: Clue was asked how to get somewhere — the spot, shown as walk / drive / transit links under the answer. */
/** animals: found / spotted reports Clue talks about (keys, numbered in the chat); contact: with "Contact …" links;
    onMap: the words in the answer that are a link to the map — the place ("where Max was last seen"); onReport: the
    words that open the full report on the page ("your report for Max"). */
export type WorkspaceMsg = {
  id: string
  from: "clue" | "me"
  text: string
  tool?: WorkspaceTool
  route?: { ll: [number, number]; name: string }
  animals?: string[]
  contact?: boolean
  onMap?: string
  onReport?: string
  at: number
}

export type LostDraft = ReportState & {
  /** The owner's name, asked on the phone's Publish screen when there's no account (Figma 1984:33258). */
  owner?: string
  fromProfile?: boolean
  /** The saved pet (MyPet id) this report was started from with "Mark as lost" — its profile shows the status. */
  fromPet?: string
  /** The report screen's conversation (kept with the draft, so it survives switching modes and leaving). */
  convo?: ConvoMsg[]
  mode?: "clue" | "manual"
  /** The form as it was when the owner left Clue for it (so Clue only mentions real changes). */
  formSnap?: string
  /** Steps Clue has already done: "understood", "plan", "profile", "photo". */
  steps?: string[]
  /** The size the photo suggests (breed vote, or the species): filled in as "✧ please check". */
  photoSize?: string | null
  /** Photo or a description instead (spec §5). Undecided until asked. */
  photoChoice?: "photo" | "describe"
  /** Why the size can't be told from the breed (mixed, a puppy…): Clue asks it that way (lib/breeds/infer.ts). */
  breedNote?: BreedNote
  /** Breed-vs-size questions Clue already asked, so it asks each one once. */
  breedAsked?: string[]
  /** A value that would overwrite a saved one — waits for the user's yes (spec §10). */
  pending?: PendingChange | null
  /** The photo before a new one that disagrees with the report (another animal, another breed): put back if the
      owner keeps what the report says (lib/report/photo-clash.ts). */
  photoBefore?: PhotoState | null
  /** The location is an area, not a pinned spot (spec §9.1). */
  approxLocation?: boolean
  published?: boolean
  updatedAt?: number
  /** Version of the conversation's layout; an older one is restarted in the new look (the report's fields stay). */
  convoV?: number
  /** draft_id: made once when the draft is created; every later change updates this same draft. */
  id?: string
  /** Published: on the search map and in `reports`; no longer an unfinished search. */
  submitted?: boolean
  /** Reports the owner said are another pet ("No, it's another pet"): Clue doesn't ask about them again. */
  notSame?: string[]
  /** AI Matching: the potential matches and what the owner did with each. Kept with the report until it's closed. */
  search?: LostSearch
}

/** What a search uses from the report: when any of it changes, the matches may be different. */
export function searchBasis(d: LostDraft) {
  const keys = [
    "species",
    "breed",
    "colour",
    "coat",
    "size",
    "sex",
    "traits",
    "collar",
    "lost",
    "city",
    "time",
  ] as const
  return JSON.stringify([
    keys.map((k) => field(d, k).v),
    d.lostPin,
    d.lostPhoto?.length ?? 0,
    d.photoColour,
    d.photoBreed,
  ])
}

/** The report changed since the last search: Clue offers "Check for matches again" (it never re-runs by itself). */
export const searchOutdated = (d: LostDraft) =>
  !!d.search?.ranAt && d.search.basis !== searchBasis(d)

export const newDraftId = () =>
  `d-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`

/** Has the user put anything into this draft yet? An empty one isn't an "unfinished report". */
export const draftHasContent = (d: LostDraft) =>
  !!(
    d.lostPhoto ||
    d.fields.some((f) => f.v) ||
    d.convo?.some((m) => m.from === "me")
  )

export function freshDraft(): LostDraft {
  return {
    id: newDraftId(),
    fields: freshFields(),
    transcript: "",
    pet: "",
    species: null,
    saidPlace: null,
    place: null,
    skipped: [],
    lostPhoto: null,
    photoNote: null,
    photoKind: null,
    photoBreed: null,
    photoColour: null,
    photoLook: null,
    lostPin: null,
  }
}

export const field = (d: { fields: Field[] }, k: FieldKey) =>
  d.fields.find((f) => f.k === k)!

/** Corrects typos and wrong keyboard layout; returns the text and what was changed. */
export function understand(text: string) {
  const fixed = autocorrect(text)
  return {
    text: fixed,
    fixes: autocorrect.fixes ?? [],
    intent: detectIntent(fixed.toLowerCase()),
  }
}

/** Reads a story into a copy of the draft. `merge` adds to what's there (a reply to Clue's question). */
export function parseInto(
  draft: LostDraft,
  raw: string,
  opts?: { merge?: boolean; asked?: FieldKey | null }
) {
  const d = structuredClone(draft)
  const found = bindReport(d).parseStory(raw, opts)
  return { draft: d, found }
}

export function searchMatch(draft: LostDraft) {
  return bindReport(structuredClone(draft)).searchFound()
}

export const petLabel = (d: LostDraft) =>
  d.pet || (d.species ? "your " + d.species : "your pet")

export const isMissingReq = (d: LostDraft, f: Field) =>
  !!f.req &&
  !f.v &&
  !(f.k === "traits" && d.lostPhoto) &&
  !(f.k === "city" && field(d, "lost").v)

export function counts(d: LostDraft) {
  const ok = d.fields.filter((f) => f.s === "ok" || f.s === "check").length
  const missing = d.fields.filter((f) => isMissingReq(d, f)).length
  return { ok, total: d.fields.length, missing }
}

/* ---------- spec §6: what the report needs before AI matching ---------- */

export type ReqKey =
  | "species"
  | "location"
  | "time"
  | "photo"
  | "breed"
  | "size"
  | "colour"
  | "coat"
export const REQ_LABEL: Record<ReqKey, string> = {
  species: "Animal",
  location: "Where it went missing",
  time: "Missing since",
  photo: "Photo",
  breed: "Breed or type",
  size: "Size",
  colour: "Main colour",
  coat: "Coat",
}

/** Photo or not decided — kept for the photo question; it no longer changes what's required. */
export const describing = (d: LostDraft) =>
  !d.lostPhoto && d.photoChoice === "describe"

/** Only dogs differ in size: cats, rabbits, birds, turtles… are all about the same, so their size isn't asked. */
const DOG = /dog|puppy|собак|пёс|пес|щен|c[aã]o/i
export const sizeMatters = (d?: LostDraft) => {
  const sp = d ? field(d, "species").v || d.species || "" : ""
  return !sp || DOG.test(sp) // not known yet: it may be a dog
}

/** The things needed to start matching (agreed with the design): a finder can always see and say these —
    animal, where, when, colour, and size for a dog. A photo is optional — it only fills them in faster.
    Breed, coat, marks… make the search better. */
export function requiredKeys(d?: LostDraft): ReqKey[] {
  return sizeMatters(d)
    ? ["species", "location", "time", "size", "colour"]
    : ["species", "location", "time", "colour"]
}

/** A kind of animal people may lose — in English, Russian or Portuguese. "SD" or "asdf" isn't one. */
const ANIMAL =
  /\b(dogs?|pupp(y|ies)|pup|hound|cats?|kittens?|kitty|birds?|parrot|budgie|cockatiel|canary|lovebird|pigeon|rabbits?|bunny|hares?|turtle|tortoise|lizard|gecko|iguana|snake|python|hamster|guinea ?pig|ferret|rat|mouse|mice|chinchilla|hedgehog|gerbil|degu|horse|pony|donkey|goat|sheep|pig|chicken|hen|duck|goose|frog|tarantula|spider)\b|собак|пёс|пес(?![а-яё])|щен|кош|кот|птиц|попуга|канар|голуб|кролик|заяц|черепах|ящер|игуан|змея|змей|хомя|морск\S* свин|хорёк|хорек|крыс|мыш|шиншилл|(?<![а-яё])[её]ж(?![а-яё])|[её]жик|песчанк|дегу|лошад|пони|осёл|осел|коз|овц|свинь|кур|утк|гус|лягуш|паук|\b(cão|cao|cachorr|cadela|gat[oa]|pássaro|passaro|papagaio|periquito|canário|coelh|tartaruga|lagart|iguana|cobra|hamster|porquinho|furão|furao|rat[oa]|chinchila|ouriço|cavalo|pónei|burro|cabra|ovelha|porco|galinha|pato|ganso|sapo|aranha)/i

/** The Animal field holds a real kind of animal (or the "Other" choice is still waiting for one). */
export const isAnimal = (v: string) => ANIMAL.test(v.trim())

export function isDone(d: LostDraft, k: ReqKey) {
  if (k === "species") return isAnimal(field(d, "species").v)
  if (k === "location")
    return !!(field(d, "city").v || field(d, "lost").v || d.lostPin)
  if (k === "photo") return !!d.lostPhoto
  return !!field(d, k).v
}

/** "3 of 4" on the report card. */
export function reportProgress(d: LostDraft) {
  const keys = requiredKeys(d)
  const missing = keys.filter((k) => !isDone(d, k))
  return {
    done: keys.length - missing.length,
    total: keys.length,
    missing,
    ready: missing.length === 0,
  }
}

const REQ_ORDER: FieldKey[] = ["species", "name", "time"]
const OPT_ORDER: FieldKey[] = ["city", "lost", "traits", "chip"]

/** What Clue asks next: photo → required fields → (on request) optional ones. */
export function nextAsk(d: LostDraft): FieldKey | "photo" | null {
  if (!d.lostPhoto && !d.skipped.includes("photo")) return "photo"
  const r = REQ_ORDER.find((k) => isMissingReq(d, field(d, k)))
  if (r) return r
  if (d.optionalMode)
    return (
      OPT_ORDER.find((k) => !field(d, k).v && !d.skipped.includes(k)) ?? null
    )
  return null
}

export function question(d: LostDraft, k: FieldKey | "photo") {
  const n = petLabel(d)
  const q: Partial<Record<FieldKey | "photo", string>> = {
    photo: `Add a photo of ${n} — I’ll fill in what I can see.`,
    species: "What kind of animal is it? Dog, cat, bird, rabbit, lizard…",
    name: `What’s ${d.species ? "your " + d.species + "’s" : "your pet’s"} name?`,
    traits: `Anything special about ${n} that a photo can’t show? Marks, collar — or character: shy, friendly…`,
    city: `Which city or area did you lose ${n} in?`,
    time: `When did you last see ${n}? Tap a time, or say it.`,
    lost: "Where exactly? Say a street or park — or mark it on the map.",
    chip: `Does ${n} have a microchip or a collar?`,
  }
  return q[k] ?? ""
}

/** Sets one field from a typed or picked value. */
export function setField(
  d: LostDraft,
  k: FieldKey,
  v: string,
  s: Field["s"] = "ok"
): LostDraft {
  const next = structuredClone(d)
  const f = field(next, k)
  f.v = v
  f.fromPhoto = false
  delete f.ai
  delete f.inferred // typed or picked by the owner: theirs now, not a suggestion
  delete f.why
  f.s = v ? s : f.req ? "missing" : "optional"
  if (k === "name") next.pet = v
  if (k === "species") next.species = v ? v.toLowerCase() : null
  if (k === "lost") {
    next.saidPlace = v || null
    fillCity(next)
  }
  // the breed knowledge base fills (or takes back) the species and size it suggested
  if (k === "breed" || k === "age" || k === "species" || k === "size")
    applyBreed(next)
  return next
}

/** "Last seen" names a place whose town is known ("Jamor" → Oeiras): Area / city is filled in as a ✧ suggestion,
    when it is empty or was filled the same way before (a new place then moves it along; a place with no known
    town takes the suggestion back). A city the owner gave is never touched. `city` — found some other way, e.g. on
    the map (lib/report/city-lookup). Changes the draft in place; returns whether it did. */
export function fillCity(
  d: LostDraft,
  city: string | null = cityFor(field(d, "lost").v),
  why?: string
): boolean {
  const c = field(d, "city")
  if (c.v && c.inferred !== "place") return false
  if (city) {
    if (c.v === city) return false
    Object.assign(c, {
      v: city,
      s: "check",
      fromPhoto: false,
      inferred: "place",
      why: why ?? `${field(d, "lost").v} is in ${city}.`,
    })
    return true
  }
  if (c.inferred === "place" && !field(d, "lost").v) {
    Object.assign(c, { v: "", s: c.req ? "missing" : "optional" })
    delete c.inferred
    delete c.why
    return true
  }
  return false
}

/** Time chips → a concrete day and time ("Just now" → "Sat 28 Nov, 10:15"). */
export function setTimeChip(d: LostDraft, chip: string): LostDraft {
  const next = structuredClone(d)
  const f = field(next, "time")
  const y = new Date()
  y.setDate(y.getDate() - 1)
  Object.assign(f, {
    chip,
    part: null,
    exact: null,
    date: chip === "Yesterday" ? isoDay(y) : isoDay(new Date()),
    s: "ok",
    v:
      chip === "Today"
        ? dayLabel({ date: isoDay(new Date()), part: null, exact: null })
        : timeFromChip(chip),
  })
  return next
}

export function setTimeDate(
  d: LostDraft,
  date: string,
  part: string | null = null
): LostDraft {
  const next = structuredClone(d)
  const f = field(next, "time")
  Object.assign(f, { chip: null, date, part, exact: null, s: "ok" })
  f.v = dayLabel(f)
  return next
}

/** A demo member's saved pet (the prototype's PROFILE). Demo data only. */
export const DEMO_PROFILE_PET = {
  species: "Dog",
  name: "Max",
  photo: "/assets/max.webp",
  breed: "Dachshund (smooth-haired)",
  colour: "Reddish brown",
  traits:
    "Pedigree tattoo on the inside of the hind thigh · friendly, comes when you call “Max!”, afraid of scooters",
  city: "Lisbon",
  chip: "Microchip 900 000 000 000 001",
  home: "Saved in your profile · private",
}

/** A saved pet. `size` (Small / Medium / Large) when the owner gave it — then Clue doesn't ask it for a lost report. */
export type ProfilePet = typeof DEMO_PROFILE_PET & { size?: string }

/** Fills only what the message didn't say; a message about another pet doesn't get the profile pet mixed in. */
export function applyProfile(
  d: LostDraft,
  pet: ProfilePet,
  contact: string,
  email = ""
): { draft: LostDraft; otherPet: boolean } {
  const next = structuredClone(d)
  const F = (k: FieldKey) => field(next, k)
  const nameSaid = F("name").v
  const spSaid = F("species").v
  const otherPet =
    (!!nameSaid && nameSaid.toLowerCase() !== pet.name.toLowerCase()) ||
    (!!spSaid && spSaid.toLowerCase() !== pet.species.toLowerCase())
  const fill = (k: FieldKey, v: string) => {
    if (!F(k).v && v) Object.assign(F(k), { v, s: "ok" })
  }
  fill("home", pet.home)
  fill("city", pet.city)
  if (contact.includes("@")) fill("email", contact)
  else fill("contact", contact)
  fill("email", email)
  if (!otherPet) {
    fill("species", pet.species)
    fill("name", pet.name)
    fill("traits", pet.traits)
    fill("chip", pet.chip)
    fill("breed", pet.breed)
    fill("colour", pet.colour)
    if (pet.size) fill("size", cap(pet.size))
    if (/smooth/i.test(pet.breed)) fill("coat", "Short, smooth")
    next.pet = F("name").v
    next.species = F("species").v.toLowerCase()
    if (!next.lostPhoto) {
      next.lostPhoto = pet.photo
      next.photoNote = `From your profile — ${pet.name}’s photo.`
      next.photoKind = pet.species
      next.photoBreed = pet.breed
      next.photoColour = pet.colour
      next.photoLook = [pet.breed, pet.colour].join(", ")
    }
    if (!next.skipped.includes("photo")) next.skipped.push("photo")
    if (next.lostPhoto) next.photoChoice = "photo"
    next.fromProfile = true
  }
  return { draft: next, otherPet }
}

export { cap }
