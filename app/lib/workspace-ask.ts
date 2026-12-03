/* What the owner asked Clue on the search screen, as one action the page can carry out.
   Read by the local model when there is one (app/api/clue/workspace), otherwise by the rules below — the same action
   either way, so the page behaves the same on Vercel (no model) and on a computer with Ollama. */

import type { WorkspaceTool } from "@/lib/ai/story"
import type { TravelMode } from "@/lib/routing"

/** A found or spotted animal that looks like the owner's pet, as Clue lists it (numbered 1, 2, 3 … in this order). */
export type Lookalike = {
  key: string
  title: string
  kind: "found" | "spotted"
  place: string
  /** Where a found animal is now: "With the finder", "At a shelter" … */
  now: string | null
  breed: string | null
  colour: string | null
}

export type WsAction = "show" | "route" | "contact" | "tool" | "answer"

export type WsAsk = {
  action: WsAction
  /** Index into the lookalikes (0-based); null = not one in particular. */
  animal: number | null
  /** "The closest one": the lookalike nearest to where you are. */
  closest: boolean
  /** A place to go to (route): a street, a park, a landmark. */
  place: string | null
  /** Route to where the pet went missing. */
  lastSeen: boolean
  mode: TravelMode | null
  tool: WorkspaceTool | null
  /** The model's own short answer (action "answer" only). */
  reply: string | null
}

export const WS_TOOLS: WorkspaceTool[] = ["matches", "saved", "map", "share", "poster", "help", "steps", "edit", "recheck", "publish"]
const MODES: TravelMode[] = ["walking", "driving", "transit"]

/** Keeps only what the page understands from whatever the model sent. */
export function cleanAsk(raw: unknown, count: number): WsAsk | null {
  if (!raw || typeof raw !== "object") return null
  const r = raw as Record<string, unknown>
  const action = r.action as WsAction
  if (!["show", "route", "contact", "tool", "answer"].includes(action)) return null
  const n = typeof r.animal === "number" ? Math.round(r.animal) : Number.NaN
  const str = (v: unknown, max: number) => (typeof v === "string" && v.trim() ? v.trim().slice(0, max) : null)
  const tool = WS_TOOLS.includes(r.tool as WorkspaceTool) ? (r.tool as WorkspaceTool) : null
  if (action === "tool" && !tool) return null
  return {
    action,
    // the model counts from 1, as Clue's list does
    animal: n >= 1 && n <= count ? n - 1 : null,
    closest: r.closest === true,
    place: str(r.place, 80),
    lastSeen: r.last_seen === true,
    mode: MODES.includes(r.mode as TravelMode) ? (r.mode as TravelMode) : null,
    tool,
    reply: str(r.reply, 500),
  }
}

/* ---------- the rules (no model) ---------- */

const norm = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()

export const ROUTE_RE =
  /\b(route|directions?|road|(the )?way (to|there)|path to|how (do|can|should|would) i (get|go|reach)|get (there|to)|take me|navigate|lead me|guide me|walk me)\b|маршрут|добрат|дорог|проложи|построй|прострой/i
export const TO_LAST_SEEN =
  /last seen|went missing|where (he|she|it|they|\w+) (was|were|got) lost|пропал|потерял|где (его|её|ее) видели последн/i
const CONTACT_RE = /\b(contact|connect|message|write to|reach|get in touch|call|phone|talk to|speak (to|with)|email|text)\b|связ|напиш|позвон/i
const WHO_RE = /\b(finder|owner|person|people|someone|whoever|who (found|saw|spotted|has|took))\b/i
const SHOW_RE = /\b(show|list|give|find|see|where|which|any|are there|links?|open)\b/i
const ANIMAL_RE =
  /\b(similar|look(s|ing)? like|like (mine|my|him|her)|match(es)?|potential|candidates?|lookalikes?|found|spotted|(the|that|this|an?|one|which|those|these|other)( \w+){0,3} (dogs?|cats?|animals?|pets?|ones?|rabbits?|birds?)|first|second|third|fourth|fifth|closest|nearest|it|him|her|them)\b/i
/** Words that point back at the owner's own report ("a route to Max from the report"). */
const LISTING_RE = /\b(report|listing|ad|advert|announcement|poster)\b|объявлен/i
/** Not the owner's own pet but one of the lookalikes. */
const LOOKALIKE_RE = /similar|look(s|ing)? like|match|found|spotted|first|second|third|closest|nearest|lookalike/i
const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
/** The owner means their own pet (its name, "my dog"), not one of the lookalikes. */
export function ownPet(t: string, pet: string) {
  const named = !!pet.trim() && !/^your /i.test(pet) && new RegExp(`\\b${escapeRe(pet.trim())}('s)?\\b`, "i").test(t)
  return (named || /\bmy (dog|cat|pet|puppy|kitten|bird|rabbit)\b/i.test(t)) && !LOOKALIKE_RE.test(t)
}
/** A place the owner can't mean as a place: their pet's name or their report. */
export const notAPlace = (q: string, pet: string) =>
  LISTING_RE.test(q) || (!!pet.trim() && q.toLowerCase().includes(pet.trim().toLowerCase())) || /^my (dog|cat|pet)/i.test(q)
const HELP_RE = /\bvets?\b|veterinar|shelters?|clinic|pet ?shops?/i
const ORDINALS: [RegExp, number][] = [
  [/\b(first|1st|number one|#?1)\b/i, 0],
  [/\b(second|2nd|number two|#?2)\b/i, 1],
  [/\b(third|3rd|number three|#?3)\b/i, 2],
  [/\b(fourth|4th|#?4)\b/i, 3],
  [/\b(fifth|5th|#?5)\b/i, 4],
]

export function modeIn(t: string): TravelMode | null {
  if (/\b(walk(ing)?|on foot|by foot)\b|пешком/i.test(t)) return "walking"
  if (/\b(car|drive|driving|taxi|uber)\b|машин|авто/i.test(t)) return "driving"
  if (/\b(bus|metro|subway|tram|train|public transport|transit)\b|автобус|метро|трамва|общественн/i.test(t)) return "transit"
  return null
}

/** The place in a route request: what follows "at / in / near / to …" (or "в / на / у / возле …"), up to a comma. */
export function routePlace(t: string) {
  const m = t.match(
    /(?:\b(?:at|in|near|on|by|to|around|towards?)\s+|(?:^|\s)(?:в|во|на|у|возле|около|до|к)\s+)(.+?)(?=\s*(?:[,.!?;]|$|\s(?:and|then|build|make|show|give|please|by|on|walking|driving|и|прострой|построй|проложи|покажи)\b))/i
  )
  const q = (m?.[1] ?? "")
    .replace(/^(the|a)\s+/i, "")
    .replace(/\b(there|here|please)\b/gi, "")
    .trim()
  return /^(me|it|there|here|him|her|them|foot|car)$/i.test(q) ? "" : q
}

/** Which lookalike the words point to: "the second one", "the one in Estrela", "the black dachshund", "it" (the one just
    talked about). null when nothing narrows it down. */
export function whichAnimal(t: string, list: Lookalike[], focus: number | null): number | null {
  const w = norm(t)
  for (const [re, i] of ORDINALS) if (re.test(w) && i < list.length) return i
  // a place named in the request
  const byPlace = list.findIndex((a) =>
    norm(a.place)
      .replace(/\(.*?\)/g, "")
      .split(/[,·]/)
      .map((x) => x.trim())
      .some((x) => x.length >= 4 && w.includes(x))
  )
  if (byPlace >= 0) return byPlace
  // a breed or colour named in the request
  const byLook = list.findIndex((a) =>
    [a.breed, a.colour].some((x) => x && norm(x).split(/\s+/).some((y) => y.length >= 4 && !/^(and|with)$/.test(y) && w.includes(y)))
  )
  if (byLook >= 0) return byLook
  if (focus != null && /\b(it|him|her|that one|this one|that (dog|cat|animal|pet)|this (dog|cat|animal|pet))\b/i.test(t)) return focus
  return null
}

/** The rules: what to do with one request, or null when it isn't about the lookalikes, routes or contacts. */
export function readAsk(t: string, list: Lookalike[], focus: number | null, pet = ""): WsAsk | null {
  const base: WsAsk = { action: "answer", animal: null, closest: false, place: null, lastSeen: false, mode: modeIn(t), tool: null, reply: null }
  const about = ANIMAL_RE.test(t)
  const animal = whichAnimal(t, list, focus)
  const closest = /\b(closest|nearest)\b/i.test(t)
  const lastSeen = TO_LAST_SEEN.test(t)
  if (CONTACT_RE.test(t) && (about || WHO_RE.test(t) || animal != null))
    return { ...base, action: "contact", animal, closest }
  if (ROUTE_RE.test(t)) {
    // "a route to Max", "to my dog", "from the report": where the pet went missing
    if (lastSeen || ownPet(t, pet)) return { ...base, action: "route", lastSeen: true }
    if (about || animal != null) return { ...base, action: "route", animal, closest }
    const found = routePlace(t)
    const place = notAPlace(found, pet) ? "" : found
    return { ...base, action: "route", place: place || null, lastSeen: lastSeen || !place }
  }
  if (about && !HELP_RE.test(t) && (SHOW_RE.test(t) || /similar|look(s|ing)? like|on the map/i.test(t)))
    return { ...base, action: "show", animal, closest }
  return null
}

/* ---------- the model ---------- */

/** What the local model is told: the actions, and the animals Clue can talk about. */
export function intentPrompt(pet: string, list: Lookalike[], focus: number | null) {
  const animals = list.length
    ? list
        .map(
          (a, i) =>
            `${i + 1}. ${a.title} · ${a.kind === "found" ? `found, ${a.now ?? "someone has it"}` : "spotted only, nobody has it"} · ${a.place}`
        )
        .join("\n")
    : "(none yet)"
  return `You read one message from the owner of a lost pet on the buddy app's search screen and decide what the app does. Reply with JSON only.
${pet} is missing: not at home, the owner is searching for ${pet}.

Animals that look like ${pet}, best first:
${animals}
${focus != null ? `The animal being talked about just now: number ${focus + 1}.` : ""}

Actions:
- "show": they want to see animals like their pet, similar ones or potential matches — as a list, links or on the map. Always "show" (never tool "map") when they mean these animals. animal = the number if they mean one, else null.
- "route": directions, a route, the road or the way somewhere. animal = the number if it's to one of the animals above (closest = true for "the closest one"); place = a street, park or landmark they name; last_seen = true for where ${pet} went missing — also for "a route to ${pet}", "to my dog" or "from my report", since ${pet} is missing and the report says where.
- "contact": get in touch with, message, call or connect with the finder, the person who saw it, the shelter or the vet that has one of the animals. animal = the number, or null for the best one.
- "tool": only when they ask to open, make or do one of these things: tool = matches (the list of potential matches), saved (saved matches), map, share (a social media post), poster (a printed poster), help (vets, shelters, pet shops nearby), steps (what to do next), edit (change the report), recheck (check for matches again), publish (publish the report).
- "answer": anything else, including questions and advice ("what should I do if…", "is it normal…"). reply = a short, kind, practical answer in English, 1 to 3 sentences, with real advice.
mode: "walking" (walk, on foot), "driving" (car, drive, taxi), "transit" (bus, metro, tram, train, public transport), or null.
"The first", "the second", "number 3" mean the numbers above. "It", "that one", "this dog" mean the animal being talked about. "Similar to mine", "like my dog", "looks like ${pet}" mean the animals above.
Never invent animals, places, phone numbers, emails or links.`
}

/** The JSON shape the model must answer in (Ollama structured outputs). */
export const INTENT_SCHEMA = {
  type: "object",
  properties: {
    action: { type: "string", enum: ["show", "route", "contact", "tool", "answer"] },
    animal: { type: ["integer", "null"] },
    closest: { type: "boolean" },
    place: { type: ["string", "null"] },
    last_seen: { type: "boolean" },
    mode: { type: ["string", "null"], enum: ["walking", "driving", "transit", null] },
    tool: { type: ["string", "null"], enum: [...WS_TOOLS, null] },
    reply: { type: ["string", "null"] },
  },
  required: ["action", "animal", "closest", "place", "last_seen", "mode", "tool", "reply"],
} as const
