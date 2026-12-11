/* Clue on the lost-pet report: the conversation, driven by the app's own rules (no LLM needed, so it also works
   offline and on Vercel). Every function takes the draft and returns the next draft; the draft — fields,
   conversation and progress — is the single source of truth for Clue and the form (spec §7, §11).

   Agreed flow: say what's already known → what Clue can do → photo first (it fills colour and size) →
   only the missing of the 5 things needed to search (animal, where, when, size, colour) → optional exact spot
   → "ready to search", with optional details for a better search. */

import { isoDay, type FieldKey } from "@/lib/ai/engine"
import {
  cap,
  draftHasContent,
  field,
  reportProgress,
  searchOutdated,
  sizeMatters,
  setField,
  setTimeChip,
  setTimeDate,
  type ConvoMsg,
  type LostDraft,
  type ReqKey,
} from "@/lib/ai/story"
import { adultSize, recogniseBreed } from "@/lib/breeds/lookup"
import { isYoung, sizeQuestion } from "@/lib/breeds/infer"
import { toColour } from "@/lib/lost-pets/query"
import { uid } from "@/lib/store"
import { understandMessage } from "@/lib/report/understand"
import { wholeArea } from "@/lib/report/places"

export type Ctx = {
  signedIn: boolean
  /** The signed-in member's saved pet, if any. */
  profilePet: string | null
  profileSpecies?: string | null
  /** The member's saved pets this report could be about (not contradicted by what was said). */
  pets?: { id: string; name: string }[]
}

export type Stage = "profile" | "photo" | ReqKey | "precision" | "complete"

/** What Clue can do, shown with the first message (icons: public/assets/icons). `wide`: the line on a computer, where
    the list is shown without the second lines. */
export const BENEFITS = (pet: string) => [
  {
    icon: "search-found-pets",
    title: "Search found pets",
    wide: "Search found pets nearby",
    sub: "Check reports of pets found nearby.",
  },
  {
    icon: "add-to-database",
    title: `Add ${pet} to our database`,
    wide: `Add ${pet} to our database`,
    sub: "Finders can match their pet to yours.",
  },
  {
    icon: "make-a-poster",
    title: "Make a poster",
    wide: "Create a printable poster",
    sub: "A clear, ready-to-print notice.",
  },
  {
    icon: "post-on-social-media",
    title: "Share on social media",
    wide: "Make a post for social media",
    sub: "Reach more people around you.",
  },
]

export const OPTIONS: Partial<Record<FieldKey, string[]>> = {
  species: ["Dog", "Cat", "Bird", "Rabbit", "Other"],
  size: ["Small", "Medium", "Large"],
  colour: ["Black", "White", "Brown", "Ginger", "Grey", "Cream"],
  coat: ["Short", "Long", "Curly", "Wiry"],
  sex: ["Male", "Female"],
}

/** Which report field answers a stage's question. */
export const FIELD_OF: Partial<Record<Stage, FieldKey>> = {
  species: "species",
  location: "lost",
  precision: "lost",
  time: "time",
  size: "size",
  colour: "colour",
}

/* ---------- small helpers ---------- */

const say = (
  text: string,
  kind?: ConvoMsg["kind"],
  data?: ConvoMsg["data"]
): ConvoMsg => ({ id: uid(), from: "clue", text, kind, data })
const me = (text: string, voice?: number): ConvoMsg => ({
  id: uid(),
  from: "me",
  text,
  ...(voice ? { voice } : {}),
})
const push = (d: LostDraft, ...m: ConvoMsg[]) =>
  void (d.convo = [...(d.convo ?? []), ...m])
const has = (d: LostDraft, step: string) => !!d.steps?.includes(step)
const addStep = (d: LostDraft, step: string) =>
  void (d.steps = [...new Set([...(d.steps ?? []), step])])
/** Answering anything closes the earlier messages' buttons. */
const closeCards = (d: LostDraft) =>
  void (d.convo = (d.convo ?? []).map((m) =>
    (m.kind || m.data?.signIn) && !m.done && m.kind !== "saved"
      ? { ...m, done: true }
      : m
  ))
const touch = (d: LostDraft) => ((d.updatedAt = Date.now()), d)

export const petName = (d: LostDraft) =>
  d.pet || (d.species ? `your ${d.species}` : "your pet")
const possessive = (d: LostDraft) =>
  d.pet ? `${d.pet}’s` : d.species ? `your ${d.species}’s` : "your pet’s"
const pronoun = (d: LostDraft) =>
  field(d, "sex").v === "Male"
    ? "his"
    : field(d, "sex").v === "Female"
      ? "her"
      : "its"
const andList = (xs: string[]) =>
  xs.length < 2 ? xs.join("") : `${xs.slice(0, -1).join(", ")} and ${xs.at(-1)}`

/** "Max’s colour and size", "where and when Max went missing and Max’s size"… */
function missingText(d: LostDraft) {
  const m = reportProgress(d).missing
  const visual = m.filter((k) => k === "colour" || k === "size")
  const parts: string[] = []
  if (m.includes("species")) parts.push("the animal")
  const where = m.includes("location"),
    when = m.includes("time")
  if (where && when) parts.push(`where and when ${petName(d)} went missing`)
  else if (where) parts.push(`where ${petName(d)} went missing`)
  else if (when) parts.push(`when ${petName(d)} went missing`)
  if (visual.length) parts.push(`${possessive(d)} ${visual.join(" and ")}`)
  return andList(parts)
}

/** The photo question: what's still missing — or, when nothing is, why a photo still helps. */
function photoAsk(d: LostDraft) {
  const m = missingText(d)
  return m
    ? `To start, I need ${m} — the easiest way is a photo.`
    : `I have what I need to start. A photo of ${petName(d)} makes it much easier for finders — want to add one?`
}

/** "today", "yesterday", or the date as the report has it. */
export function whenShort(d: LostDraft) {
  const t = field(d, "time")
  if (!t.v) return ""
  const y = new Date()
  y.setDate(y.getDate() - 1)
  if (t.date === isoDay(new Date()))
    return t.chip && t.chip !== "Today" ? t.chip : "today"
  if (t.date === isoDay(y)) return "yesterday"
  return t.v.split(" · ")[0]
}

/** The usual adult size of a breed, from the shared knowledge base (lib/breeds) — so Clue doesn't ask what the
    breed already says. null for a mixed breed, a cross or a family of different sizes ("poodle"). */
export function sizeFromBreed(breed?: string | null) {
  return adultSize(recogniseBreed(breed)).size
}

/** Fill the size from the breed, marked ✧ to check, if it's still empty. Returns it. */
function sizeFromPhoto(d: LostDraft) {
  if (!sizeMatters(d)) return null // only dogs differ in size
  if (isYoung(d)) return null // a photo shows the breed's adult size, not this puppy's: Clue asks
  // a breed the user (or the profile) gave wins; then the photo's own verdict, which is null when it can't
  // be trusted (a dachshund read as a "redbone") — so a breed the photo guessed never sets the size by itself
  const b = field(d, "breed")
  const size =
    (b.fromPhoto ? null : sizeFromBreed(b.v)) ??
    (d.photoSize !== undefined ? d.photoSize : sizeFromBreed(d.photoBreed)) // drafts made before photoSize existed
  if (size && !field(d, "size").v)
    Object.assign(field(d, "size"), { v: size, s: "check", fromPhoto: true })
  return size
}

/* ---------- what Clue asks now ---------- */

export function stageOf(d: LostDraft): Stage {
  if (!d.lostPhoto && !d.photoChoice) return "photo"
  const { missing } = reportProgress(d)
  for (const k of [
    "species",
    "location",
    "time",
    "size",
    "colour",
  ] as ReqKey[]) {
    if (missing.includes(k)) return k
    // once there's a place, offer the exact spot — optional, asked once
    if (k === "location" && !has(d, "precision") && !d.lostPin)
      return "precision"
  }
  return "complete"
}

function question(d: LostDraft, stage: Stage, ctx: Ctx): ConvoMsg {
  const n = petName(d)
  switch (stage) {
    case "profile":
      return say(
        `Is this about ${ctx.profilePet}? I can take the details and the photo from ${ctx.profilePet}’s profile.`,
        "profile"
      )
    case "photo":
      return say(photoAsk(d), "photo")
    case "species":
      return say("What kind of animal is it?", "chips", { k: "species" })
    case "location":
      return say(`Where did ${n} go missing? Mark it on the map, or tell me — type or say a street, a park or a landmark. Roughly is fine.`, "location", {
        mode: "ask",
      })
    case "precision": {
      const lost = field(d, "lost").v
      // the city came from the pet's profile (home), not from the owner: just ask where
      if (d.fromPet && !lost && !d.lostPin)
        return say(`Where did ${n} go missing? Mark it on the map, or tell me — type or say a street, a park or a landmark. Roughly is fine.`, "location", {
          mode: "ask",
          place: field(d, "city").v,
        })
      const place = [lost, field(d, "city").v]
        .filter(Boolean)
        .join(", ")
      // a whole town, park or neighbourhood (or just the city) is too wide to search from
      const area = lost ? wholeArea(lost) : null
      const big = area?.name ?? (lost ? undefined : field(d, "city").v)
      // a park, a town or a whole neighbourhood: offer its map to mark the spot, or keep it roughly in that area
      const what =
        area?.kind === "park" ? `${big} is a huge park` : area?.kind === "town" ? `${big} is a whole town` : `${big} is a big area`
      return big
        ? say(
            `${what}. Want to mark the exact spot on its map? Or I can keep it roughly in this area — people nearby will still see your report.`,
            "location",
            { mode: "area", place: big }
          )
        : say(`I’ve noted ${place}. Want to mark the exact spot? Approximate is fine.`, "location", { mode: "precision", place })
    }
    case "time":
      return say(`When did ${n} go missing? Roughly is fine.`, "date")
    case "size":
      return say(sizeQuestion(d, n), "chips", { k: "size" })
    case "colour":
      return say(
        `And ${d.pet ? pronoun(d) : `${n}’s`} colour? Describe it any way you like — mixed colours and spots are fine.`,
        "chips",
        { k: "colour", hint: "or say it: “grey-brown with white spots”" }
      )
    default:
      if (searchOutdated(d))
        return say(
          "Your report has been updated.\n\nYou can check for potential matches using the updated information.",
          "complete",
          { again: true }
        )
      if (d.search?.ranAt)
        return say(
          "Your search is saved. You can go back to your potential matches any time.",
          "complete",
          { back: true }
        )
      return say(
        "I have enough information to start looking for your pet.\n\nI’ll first check existing reports of found and spotted animals. If we don’t find your pet, we can publish your report so more people can help.",
        "complete"
      )
  }
}

/** Ask the next thing — unless it's already the open question. `again` re-asks after other details came in. */
function proceed(d: LostDraft, ctx: Ctx, again = false) {
  const stage = stageOf(d)
  const last = [...(d.convo ?? [])]
    .reverse()
    .find((m) => m.from === "clue" && m.kind !== "saved")
  if (last && !last.done && last.data?.stage === stage && !again) return
  if (stage === "complete" && last?.kind === "complete" && !last.done) return
  const q = question(d, stage, ctx)
  q.data = { ...q.data, stage }
  if (again && !["complete", "photo", "profile"].includes(stage))
    q.text = `Now, back to my question. ${q.text}`
  push(d, q)
}

/* ---------- the first messages ---------- */

export const CONVO_V = 3

export function startConversation(draft: LostDraft, ctx: Ctx): LostDraft {
  const d = structuredClone(draft)
  if (d.convo?.length && d.convoV === CONVO_V) return d
  d.convo = []
  d.steps = []
  d.convoV = CONVO_V
  const said = d.transcript.trim()
  // a signed-in owner's own pet: the report is already filled in from the pet's profile — say what came from it,
  // then go straight to what's still missing (where, when, a dog's size), with the same "what we can do" as everyone
  if (ctx.signedIn && d.fromPet) {
    const n = petName(d)
    push(d, say(`I’m sorry ${n} is missing. I’ve filled in the report from ${n}’s profile — I only need a few more details.`, undefined, { hero: true }))
    // what Clue can do, then the first question as its own message, with its own buttons
    push(d, say("", undefined, { benefits: true }))
    const stage = stageOf(d)
    const q = question(d, stage, ctx)
    q.data = { ...q.data, stage }
    push(d, q)
    return touch(d)
  }
  // what they said is already in the report card above — no need to repeat it here
  // a guest may already have an account: remind them first, so they don't type everything twice
  const hello = said
    ? `I’m sorry ${petName(d)} is missing.`
    : "Hi, I’m Clue. I’ll help you find your pet."
  const signIn = ctx.signedIn
    ? " Let’s get the search started."
    : ` If you already have a buddy account, sign in — I’ll fill in the report from your pet’s profile. If not, let’s continue.`
  push(d, say(hello + signIn, undefined, { hero: true, signIn: !ctx.signedIn }))
  {
    const intro = said
      ? photoAsk(d)
      : "To start, I need 5 things: the animal, where and when it went missing, its colour and size. A photo gives me most of it."
    push(
      d,
      say(intro, "photo", { benefits: true, stage: "photo", fresh: !said })
    )
  }
  return touch(d)
}

/* ---------- the search: things the owner can ask Clue for at any time ---------- */

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
const NOT_BACK = /(never|not|n['’]t)\s+(come|came|been|got)?\s*(back|home)|не вернул|не нашл/i
const REUNITED =
  /\b(found (him|her|them|it|my (dog|cat|pet|rabbit|bird|puppy|kitten|parrot|turtle))|(my|our) (dog|cat|pet|rabbit|bird|puppy|kitten|parrot|turtle|lizard|gecko) (is|was|has been|got|'s) (found|back|home)|(he|she|it|they) (was|were|has been|have been|got) found|(he|she|it|they)(['’]s| is| are) (back|home|safe)|is back( home)?|came back( home)?|got (him|her|them|it|my \w+) back|(is|are) safe now|safe and sound)\b|нашёлся|нашелся|нашлась|нашли (его|её|ее)|я (его|её|ее) нашл|вернул(ся|ась) домой|снова дома|уже дома/i

/** "I found Max", "Max is back home", "Max was found", "my dog is found", "I got my dog back", "My cat is safe now". */
export function saysReunited(d: LostDraft, text: string) {
  if (NOT_BACK.test(text)) return false
  if (REUNITED.test(text)) return true
  const n = d.pet.trim()
  return !!n && new RegExp(`\\bfound ${esc(n)}\\b|\\b${esc(n)}(['’]s| is| was| has been) (back|home|safe|found)`, "i").test(text)
}

type Go = "matches" | "saved" | "publish" | "again" | "about"
const ASKS: [Go, RegExp][] = [
  ["again", /check (again|for (new )?matches)|search again|look again|run (it|the search) again|проверь (снова|ещё|еще|заново)|поищи (снова|ещё|еще)|искать заново/i],
  ["publish", /\bpublish|опубликуй|опубликовать|публикац/i],
  ["saved", /\bsaved\b|save[sd]? for later|сохранённ|сохраненн/i],
  ["about", /\bwhy\b|почему|where (was )?(it|he|she) (was )?found|где (его|её|ее)? ?нашли|contact|написать|связаться|not my (pet|dog|cat)|не мо[йя]/i],
  ["matches", /\bmatch(es)?\b|results|совпадени|результат|кандидат/i],
]

/** A request about the search ("show my matches", "publish my report", "check again"), or null. */
function searchAsk(d: LostDraft, text: string): ConvoMsg | null {
  const go = ASKS.find(([, re]) => re.test(text))?.[0]
  if (!go) return null
  const searched = !!d.search?.ranAt
  if (go === "publish") {
    if (d.submitted) return say("Your report is already published. You can see it in your search workspace.", "search", { go: "workspace" })
    if (!reportProgress(d).ready) return null
    return say("I can publish your report so more people can help. You’ll check it and confirm first — nothing is published without you.", "search", { go })
  }
  if (!searched) return null
  if (go === "again") return say("I’ll check the found and spotted reports again with your report as it is now.", "search", { go })
  if (go === "saved") {
    const n = (d.search?.matches ?? []).filter((m) => m.status === "saved" || m.status === "contacted").length
    return n
      ? say(`You’ve saved ${n} animal${n > 1 ? "s" : ""} to check later.`, "search", { go })
      : say("You haven’t saved any matches yet. Use “Save for later” on a match you’re not sure about.", "search", { go: "matches" })
  }
  if (go === "matches") {
    const n = (d.search?.matches ?? []).filter((m) => m.status !== "dismissed").length
    return say(n ? "Here are your potential matches." : "There are no potential matches in your list right now.", "search", { go })
  }
  return say(
    "Open a match to see why it could be your pet, where it was found and what we don’t know yet. From there you can contact the finder, save it for later, or tell me it’s not your pet.",
    "search",
    { go: "matches" }
  )
}

/** "Not yet": the search goes on. */
export function keepSearching(draft: LostDraft, text: string): LostDraft {
  const d = structuredClone(draft)
  closeCards(d)
  push(d, me(text), say("Okay — your search continues. I’m here whenever you need me."))
  return touch(d)
}

/* ---------- the user writes or speaks (§8, §10) ---------- */

const label = (d: LostDraft, k: FieldKey) =>
  k === "lost"
    ? "where"
    : k === "time"
      ? "when"
      : field(d, k).label.toLowerCase()

export function userSays(
  draft: LostDraft,
  ctx: Ctx,
  text: string,
  voice?: number
): LostDraft {
  const d = structuredClone(draft)
  closeCards(d)
  push(d, me(text, voice))

  if (d.pending) {
    if (/^\s*(yes|yeah|ok|sure|update|да|ага|обнови|sim)/i.test(text))
      return resolve(d, ctx, true)
    if (/^\s*(no|keep|нет|оставь|n[ãa]o)/i.test(text))
      return resolve(d, ctx, false)
  }
  // the pet is home: only the owner can end the search — Clue asks first
  if (draftHasContent(d) && saysReunited(d, text)) {
    push(
      d,
      say(
        `That’s wonderful news! I’m so glad ${d.pet || petName(d)} is back home.\n\nWould you like to complete your search?`,
        "reunited"
      )
    )
    return touch(d)
  }
  const ask = searchAsk(d, text)
  if (ask) {
    push(d, ask)
    return touch(d)
  }
  const stage = stageOf(d)
  if (
    /^\s*(that'?s all|that is all|nothing else|no more|done|всё|все(?=$|[\s.!,])|больше ничего|это всё|é tudo|nada mais)/i.test(
      text
    ) &&
    stage === "complete"
  ) {
    proceed(d, ctx, true)
    return touch(d)
  }

  const asked = FIELD_OF[stage] ?? null
  const r = understandMessage(d, text, asked)
  const next = r.draft
  // typing instead of the buttons: carry on without the profile / describe instead of a photo
  if (stage === "profile") addStep(next, "profile")
  if (stage === "photo" && r.saved.length) next.photoChoice = "describe"
  // the exact place inside the area they named: a refinement, not a change to confirm ("Rua da Pena" → "Rua da Pena, Sintra")
  if (stage === "precision" && r.conflict?.k === "lost") {
    const area = wholeArea(r.conflict.from)?.name ?? r.conflict.from
    const to = r.conflict.to.toLowerCase().includes(area.toLowerCase()) ? r.conflict.to : `${r.conflict.to}, ${area}`
    Object.assign(field(next, "lost"), { v: to, s: "ok", fromPhoto: false })
    next.saidPlace = to
    r.saved.push("lost")
    r.conflict = null
  }
  // a whole park or neighbourhood said for the first time: ask about its map before moving on;
  // said again after that question, it's kept as it is
  const askedArea = [...(d.convo ?? [])].reverse().find((m) => m.from === "clue")?.data?.mode === "area"
  const bigNow = !next.lostPin && !!wholeArea(field(next, "lost").v)
  if (
    stage === "precision" &&
    r.saved.some((k) => k === "lost" || k === "city") &&
    (!bigNow || askedArea)
  )
    addStep(next, "precision")

  if (r.conflict) {
    const k = r.conflict.k
    next.pending = r.conflict
    push(
      next,
      say(
        r.conflict.why
          ? `${r.conflict.why} You said ${r.conflict.from} — change ${label(next, k)} to ${r.conflict.to}? If ${petName(next)} is different, keep ${r.conflict.from}.`
          : `You said ${r.conflict.from} before — update ${label(next, k)} to ${r.conflict.to}?`,
        "confirm",
        { ...r.conflict }
      )
    )
    return touch(next)
  }
  if (r.unsure)
    push(
      next,
      say(
        "That’s okay — I’ve noted it as not sure. You can change it any time."
      )
    )
  else if (r.saved.length)
    push(
      next,
      say(
        `Got it — ${r.saved.map((k) => `${label(next, k)}: ${field(next, k).inferred ? "✧ " : ""}${field(next, k).v}`).join(" · ")}.${unheardEmail(text, r.saved)}${
          r.saved.includes("size") && field(next, "size").inferred
            ? ` ✧ ${field(next, "size").why} That’s the usual size for the breed — change it if ${petName(next)} is different.`
            : ""
        }`,
        "saved",
        { count: r.saved.length }
      )
    )
  else
    push(
      next,
      say(
        unheardEmail(text, r.saved).trim() ||
          "I didn’t catch a detail in that — could you say it another way? The buttons work too."
      )
    )
  proceed(
    next,
    ctx,
    r.saved.some((k) => k !== asked) && !!asked && !r.saved.includes(asked)
  )
  return touch(next)
}

/** An email was said but no address could be read from it ("my email is @van.com", a voice note that lost it):
    the rest is kept, and he asks for the email again. */
function unheardEmail(text: string, saved: FieldKey[]) {
  return /\be-?mail\b|@/i.test(text) && !saved.includes("email")
    ? " I couldn’t make out your email address — could you say it again, or write it like name@example.com?"
    : ""
}

function resolve(d: LostDraft, ctx: Ctx, accept: boolean): LostDraft {
  const p = d.pending!
  d.pending = null
  if (accept) {
    if (p.k === "time")
      Object.assign(field(d, "time"), {
        v: p.to,
        s: "ok",
        chip: null,
        date: null,
        part: null,
        exact: null,
      })
    else Object.assign(d, setField(d, p.k, p.to))
    push(d, say(`Updated — ${label(d, p.k)}: ${p.to}.`, "saved", { count: 1 }))
  } else push(d, say(`Okay, I’ll keep ${p.from}.`))
  proceed(d, ctx, true)
  return touch(d)
}

/* ---------- buttons under Clue's messages ---------- */

export type Action =
  | { type: "profile"; to: "used" | "other" }
  | { type: "photo"; to: "added" | "describe" }
  | { type: "chip"; k: FieldKey; value: string }
  | { type: "date"; chip?: string; date?: string; part?: string | null }
  | { type: "location"; to: "pinned" | "approx" }
  | { type: "confirm"; accept: boolean }
  | { type: "welcome"; to: "continue" }

export function answer(
  draft: LostDraft,
  ctx: Ctx,
  action: Action,
  text: string
): LostDraft {
  let d = structuredClone(draft)
  closeCards(d)
  push(d, me(text))
  switch (action.type) {
    case "profile":
      addStep(d, "profile")
      if (action.to === "used") sizeFromPhoto(d)
      if (action.to === "used")
        push(
          d,
          say(
            `I’ve added ${possessive(d)} details and photo from the profile.`,
            "saved",
            { count: 1 }
          )
        )
      break
    case "photo":
      if (action.to === "added") {
        d.photoChoice = "photo"
        const seen: string[] = []
        if (d.photoKind) seen.push(d.photoKind.toLowerCase())
        const c = toColour(d.photoColour)
        if (c && !field(d, "colour").v)
          Object.assign(field(d, "colour"), {
            v: cap(c),
            s: "check",
            fromPhoto: true,
          })
        if (c) seen.push(c)
        if (d.photoBreed && !field(d, "breed").v)
          Object.assign(field(d, "breed"), {
            v: d.photoBreed,
            s: "check",
            fromPhoto: true,
          })
        const size = sizeFromPhoto(d)
        if (size) seen.push(size.toLowerCase())
        const coat = field(d, "coat")
        if (coat.fromPhoto && coat.v) seen.push(`a ${coat.v.toLowerCase()} coat`)
        push(
          d,
          say(
            seen.length
              ? `I can see ${andList(seen)}${d.photoBreed ? ` — looks like a ${d.photoBreed}` : ""} ✧ please check.`
              : "Thanks — I couldn’t read much from this photo, so a few quick questions."
          )
        )
      } else d.photoChoice = "describe"
      break
    case "chip":
      d = setField(d, action.k, action.value)
      break
    case "date":
      d = action.chip
        ? setTimeChip(d, action.chip)
        : setTimeDate(d, action.date!, action.part ?? null)
      break
    case "location":
      addStep(d, "precision")
      d.approxLocation = action.to === "approx"
      break
    case "confirm":
      return resolve(d, ctx, action.accept)
    case "welcome":
      proceed(d, ctx, true)
      return touch(d)
  }
  proceed(d, ctx)
  return touch(d)
}

/** "Add more details" — the optional ones still empty. */
export function askMore(draft: LostDraft, text: string): LostDraft {
  const d = structuredClone(draft)
  closeCards(d)
  push(d, me(text))
  const empty = (
    ["traits", "collar", "chip", "breed", "name", "age", "sex"] as FieldKey[]
  )
    .filter((k) => !field(d, k).v)
    .map((k) => field(d, k).label.toLowerCase())
  push(
    d,
    say(
      empty.length
        ? `Tell me anything that helps people recognise ${petName(d)}: ${empty.join(", ")}. Say “that’s all” when you’re done.`
        : `Tell me anything else you remember about ${petName(d)}.`
    )
  )
  return touch(d)
}

/** What the form can change, to tell whether anything was added while Clue was away. */
export const formSnapshot = (d: LostDraft) => JSON.stringify([d.fields.map((f) => f.v), d.lostPhoto?.length ?? 0, d.lostPin])

const RESUMED = "Welcome back to Clue — I’ve got what you added in the form."

/** Clue's repeats with nothing from the owner in between: the same text again, or an old "welcome back to Clue". */
function tidy(convo: ConvoMsg[]) {
  const out: ConvoMsg[] = []
  for (const m of convo) {
    if (m.from === "clue" && (m.text === RESUMED || m.data?.resumed)) continue
    if (m.from === "clue") {
      // the same Clue message since the owner last said something: keep only the newest (it has the buttons)
      const since = out.slice(out.map((x) => x.from).lastIndexOf("me") + 1)
      const dup = since.find((x) => x.from === "clue" && x.text === m.text)
      if (dup) out.splice(out.indexOf(dup), 1)
    }
    out.push(m)
  }
  return out
}

/** Clears repeats that piled up in an older conversation (opening the report shows it clean). */
export function tidyConversation(draft: LostDraft): LostDraft {
  if (!draft.convo?.length) return draft
  const convo = tidy(draft.convo)
  return convo.length === draft.convo.length ? draft : { ...draft, convo }
}

/** The report card's Edit (a phone's panel, the computer's editor) while Clue is asking: remember the report as it is,
    so Clue can tell afterwards what was added there (a photo, a place…) and not ask for it again. */
export const markCardEdit = (d: LostDraft): LostDraft =>
  (d.mode ?? "clue") === "clue" && d.convo?.length && !d.formSnap ? { ...d, formSnap: formSnapshot(d) } : d

/** Back from the card's Edit: Clue goes on from what's in the report now. */
export const afterCardEdit = (d: LostDraft, ctx: Ctx): LostDraft =>
  (d.mode ?? "clue") === "clue" && d.formSnap ? resume(d, ctx, "Thanks — I’ve got what you added to the report.") : d

/** Back to Clue after the form (§11): continue from what's in the report — no repeated greetings or questions.
    Says "I've got what you added" only when the form really changed. */
export function resume(draft: LostDraft, ctx: Ctx, note = "Thanks — I’ve got what you added in the form."): LostDraft {
  const d = structuredClone(draft)
  d.mode = "clue"
  if (!d.convo?.length) return startConversation(d, ctx)
  const changed = !!d.formSnap && d.formSnap !== formSnapshot(d)
  delete d.formSnap
  d.convo = tidy(d.convo)
  if (!changed) return d
  closeCards(d) // the next question gets asked below: only that one keeps its buttons
  push(d, say(note, undefined, { resumed: true }))
  proceed(d, ctx)
  return touch(d)
}

/** §16: coming back to an unfinished report. */
/** Just signed in on a report that isn't from a pet's profile: Clue offers the member's pets — nothing is filled in
    until they pick one. Asked once. */
export function offerPets(draft: LostDraft, ctx: Ctx): LostDraft {
  const pets = ctx.pets ?? []
  if (!ctx.signedIn || !pets.length || draft.fromPet || (draft.convo ?? []).some((m) => m.kind === "profile")) return draft
  const d = structuredClone(draft)
  closeCards(d)
  const text =
    pets.length === 1
      ? `You’re signed in. Is this about ${pets[0].name}? I can fill in the report from ${pets[0].name}’s profile.`
      : "You’re signed in. Is this about one of your pets? I can fill in the report from their profile."
  push(d, say(text, "profile", { stage: "profile" }))
  return touch(d)
}

/** Back to an unfinished report: what's still needed, then the next question again, with its buttons — so the report
    never just hangs there. */
export function welcomeBack(draft: LostDraft, ctx: Ctx): LostDraft {
  const d = structuredClone(draft)
  closeCards(d)
  d.convo = (d.convo ?? []).filter((m) => m.kind !== "welcome") // never pile up
  const stage = stageOf(d)
  const left = missingText(d)
  push(
    d,
    say(
      stage === "complete"
        ? `Welcome back! ${possessive(d).replace(/^./, (c) => c.toUpperCase())} report has everything I need.`
        : left
          ? `Welcome back! Let’s finish ${possessive(d)} report — I still need ${left}.`
          : `Welcome back! Let’s finish ${possessive(d)} report.`,
      "welcome"
    )
  )
  proceed(d, ctx)
  return touch(d)
}
