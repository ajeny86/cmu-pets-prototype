"use client"

/* Clue's routing: a free-text message → the right part of the app (prototype `#askGuide`). */

import {
  applyProfile,
  draftHasContent,
  field,
  freshDraft,
  petLabel,
  understand,
  type Intent,
  type LostDraft,
} from "@/lib/ai/story"
import { readEdit, type EditPlan } from "@/lib/edit-intent"
import {
  markReportChosen,
  onePerPet,
  openDraft,
  similarDraft,
  similarReport,
} from "@/lib/drafts"
import { SEARCH, allSearches, completeSearch, openSearch } from "@/lib/lost-search"
import { lostPathFor, petForMessage, petStatus } from "@/lib/pet-status"
import { mentionsName } from "@/lib/names"
import { understandMessage } from "@/lib/report/understand"
import { freshFound, getState, signUp, update } from "@/lib/store"
import { toast } from "@/lib/toast"

/** The lost-pet form. A message about a lost pet always lands here, filled in from what was said. */
export const REPORT_PATH = "/lost-found/lost/report"

/** A question about a topic ("how do I find a lost cat?"), not someone telling us what happened. */
export function isQuestion(text: string) {
  const t = text.trim().toLowerCase()
  return (
    /\?\s*$/.test(t) ||
    /^(how|what|why|where|when|which|who|can|could|should|is|are|do|does|will|would|как|что|почему|зачем|где|когда|какой|какая|какие|можно|нужно|стоит|сколько|come|o que|como|porque|onde|quando|posso|devo)\b/.test(
      t
    )
  )
}

/** Demo sign-in (no password): the member's saved pet fills in only what the report is still missing. */
export function signInDemo() {
  if (!getState().profile)
    signUp({
      name: "Demo member",
      email: "member@example.com",
      phone: "+351 900 000 000",
      city: "Lisbon",
    })
  update((s) => {
    if (s.pets[0])
      s.draft = applyProfile(
        s.draft,
        s.pets[0],
        s.profile?.phone || "",
        s.profile?.email || ""
      ).draft
    s.draft.memberAsked = true
  })
}

/** The sign-in page, coming back to `back` (this page) afterwards. */
export const signInPath = (back: string) =>
  `/signin?next=${encodeURIComponent(back)}`

/** Where to go after signing in or creating an account: the page that sent them (only a path on this site), else `fallback`. */
export function backPath(fallback: string) {
  const next =
    typeof window === "undefined"
      ? null
      : new URLSearchParams(window.location.search).get("next")
  return next && next.startsWith("/") && !next.startsWith("//")
    ? next
    : fallback
}

/** Signs out; the contact and home the profile put into the open report go too. */
export function signOutDemo() {
  update((s) => {
    const p = s.profile
    s.profile = null
    s.draft.memberAsked = true
    for (const f of s.draft.fields) {
      const fromProfile =
        (f.k === "contact" && !!p && (f.v === p.phone || f.v === p.email)) ||
        (f.k === "home" && f.v.startsWith("Saved in your profile"))
      if (fromProfile) Object.assign(f, { v: "", s: "optional" })
    }
  })
}

/** "Yes" / "no" typed as an answer, in the app's languages. */
// (\b doesn't see Cyrillic letters as word characters, so the word end is spelled out)
const END = String.raw`(?=$|[\s.,!?;:)])`
const YES = new RegExp(
  String.raw`^\s*(yes|yeah|yep|sure|i am|да|ага|конечно|зарегистрирован[аы]?|sim)${END}`,
  "i"
)
const NO = new RegExp(
  String.raw`^\s*(no|nope|not yet|i'?m not|нет|не зарегистрирован[аы]?|não|nao)${END}`,
  "i"
)
export const saysYes = (t: string) => YES.test(t)
export const saysNo = (t: string) => NO.test(t)

export const INTENT_PATH: Record<NonNullable<Intent>, string> = {
  lost: "/lost-found/lost/report",
  found: "/lost-found/found",
  adoption: "/adoption",
  services: "/services",
  shop: "/shop",
}

/** What Clue says about each part of the site, and its button. */
const OFFER: Record<"adoption" | "services" | "shop", [string, string]> = {
  adoption: [
    "Wonderful! Here are the animals looking for a new home.",
    "Open Adoption",
  ],
  services: [
    "Here are vets, grooming and other care for your pet.",
    "Open Services & Care",
  ],
  shop: [
    "Here’s the Shop — food, toys and everyday essentials.",
    "Open the Shop",
  ],
}

/** Starts a new lost report (a new draft_id) from a message — everything the person said goes into its fields
    (animal, name, breed, colour, size, when, where…); nothing is made up. */
export function startLostReport(message: string) {
  markReportChosen()
  update((s) => {
    const d = understandMessage(freshDraft(), message, null).draft
    d.transcript = message.trim()
    s.draft = d
    s.pending = null
  })
}

/** Seen but maybe not taken: "I saw a dog alone in Jamor Park" — found and spotted are different reports. */
const SEEN =
  /\b(saw|seen|spotted|noticed)\b|видел|видела|заметил|заметила|\bvi\b|avistei/i
const TOOK =
  /\b(took|taken|have (it|him|her)|with me|picked (it|him|her)? ?up|caught|brought|found)\b|забрал|забрала|взял|взяла|у меня|поймал|нашёл|нашел|нашла|peguei|encontrei/i
const ANIMAL =
  /\b(dog|cat|puppy|kitten|bird|parrot|rabbit|pet|animal)s?\b|собак|кошк|кот|пёс|пес|щен|котён|котен|птиц|попуга|кролик|живот|\b(cão|cao|gato|animal)\b/i

export type Plan =
  | { kind: "go"; path: string }
  /** Looks like a draft they already have: continue it, or start a new one? */
  | { kind: "duplicate"; draftId: string; pet: string; text: string }
  /** Saw an animal: did they take it with them, or only see it? */
  | { kind: "found-or-seen"; text: string }
  /** A signed-in owner with several pets: which one is missing? */
  | { kind: "which-pet"; text: string; pets: { id: string; name: string }[] }
  /** "Check my report" with several: which one — a published search or a draft? */
  | {
      kind: "which-report"
      reports: { id: string; label: string; draft: boolean }[]
    }
  /** Clue answers and offers the way there — he never opens a page by himself: the person taps the button.
      `to` does what's needed (starts the report, opens the search…) and gives the page. */
  | {
      kind: "offer"
      say: string
      button: string
      to: () => string
      /** A part of the site (adoption, services, shop): when it is right there on the page, Clue points at it there
          instead of giving a button */
      path?: string
      label?: string
      /** What the person has said about this subject so far, so their next message adds to it (planFollowUp) */
      story?: string
      /** A lost or found report Clue is offering */
      about?: "lost" | "found"
      /** Clue isn't sure yet what they need: the next message is read together with this one */
      unclear?: true
      /** A follow-up on a part of the site: what Clue says about it stays, even when he points at it on the page */
      more?: true
      /** What to do is clear and the button does it: Clue's own words stand (the local model doesn't rewrite them into
          general advice) */
      exact?: true
      /** The button does it right here (Clue asked first): what he says once it's done, and the "not now" answer */
      done?: string
      no?: string
      /** …or, once it's done, what he offers next (a guest: create an account) */
      then?: Plan
    }
  /** "Take me to the shop": Clue answers with a link to that part of the site. */
  | {
      kind: "link"
      path: string | null
      label: string
      /** A view of the page the person is on (a filter): Clue switches it there himself instead of pointing at it */
      apply?: true
      /** what Clue says once he has done it ("Opening the message to the finder.") */
      doneSay?: string
    }
  /** The contact form is open and the person wants another email or name: only in this message, or in the profile
      too? Clue asks first — he never changes the profile on his own */
  | {
      kind: "where-change"
      field: "email" | "name"
      value?: string
      at: string
      /** the other one changed in the same message ("my name is Marina, my email is …"): goes the same way */
      also?: { field: "email" | "name"; value: string }
      /** an email was said but couldn't be made out: asked for again once this is answered */
      unheard?: true
    }
  /** Something Clue just did on the page for the person (pressed one of its buttons): what he says about it */
  | {
      kind: "did"
      say: string
      /** the page he asked it on: what he waits for counts only there */
      at?: string
      /** the form's details Clue still waits for (his next message is read for them) */
      need?: ("name" | "email")[]
      /** what his words ask the person to give or type, picked out in colour ("your password") */
      mark?: string[]
    }
  /** "She's not my cat" on a report's page: remove it from the search, or save it if they aren't sure */
  | {
      kind: "not-mine"
      id: string
      animal: string
      done?: "removed" | "saved" | "unsaved"
    }
  /** A change to the owner's own details (a pet's name, home area, phone): Clue asks before making it. */
  | EditPlan

/** "Max is back home", "my dog was found", "she came back" (on her page): one of the owner's pets that is lost (or
    has an unpublished lost report) is home again. Clue is glad and offers to close the search: the report comes off
    the map and the pet's profile is "At home" again. "I found a dog" alone is someone else's animal, not this. */
const BACK = /\b(found|back|home|returned|turned up|showed up)\b|нашл|вернул/i
const OURS =
  /\b(my|our)\b|\b(she|he|it|they)\b|\b(is|are|came|got|went) (back|home)\b|\bback home\b|\breturned\b|мо[йяеи]\b|наш/i

/** "My dog is found" about the person's own lost report that isn't a saved pet's — a guest's, most of all. Clue is
    glad and offers to close the search; then, to a guest, a free account (the pet's profile saved for next time). */
function searchBackHome(text: string): Plan | null {
  if (!BACK.test(text)) return null
  const s = getState()
  const open = [
    ...(draftHasContent(s.draft) && !s.draft.fromPet ? [s.draft] : []),
    ...allSearches(s).filter((d) => !d.fromPet && d.id !== s.draft.id && draftHasContent(d)),
  ]
  if (!open.length) return null
  const named = open.find((d) => d.pet && mentionsName(text, d.pet))
  const d = named ?? (OURS.test(text) && open.length === 1 ? open[0] : undefined)
  if (!d?.id) return null
  const id = d.id
  const name = d.pet || ""
  const who = name || "your pet"
  const guest = !s.profile
  return {
    kind: "offer",
    // an account keeps the closed report in its archive; a guest's is deleted
    say: `I’m so glad ${name || "your pet"} was found! I’ll ${guest ? "close your lost report" : "move your lost report to your archive"}${
      d.submitted ? ": it comes off the search map" : ""
    }. Shall I do it?`,
    button: "Yes, do it",
    no: "Not yet",
    done: `Done: the search is closed and the report is in your archive. Welcome home${name ? `, ${name}` : ""}!`,
    then: guest
      ? {
          kind: "offer",
          say: `Done: the search is closed. Welcome home${name ? `, ${name}` : ""}! If you like, create a free account: ${who}’s profile is saved, you get care reminders, and if ${who} ever goes missing again, the report fills in by itself.`,
          button: "Create account",
          to: () => "/signup",
          exact: true,
        }
      : undefined,
    to: () => {
      const now = getState()
      if (!allSearches(now).some((x) => x.id === id) && now.draft.id !== id) return SEARCH.home
      openSearch(id)
      completeSearch()
      return SEARCH.home
    },
    exact: true,
  }
}

function petBackHome(text: string, petId?: string): Plan | null {
  const s = getState()
  if (!s.profile) return null
  if (!BACK.test(text)) return null
  const lost = s.pets.filter((p) => petStatus(s, p).kind !== "home")
  if (!lost.length) return null
  const named = lost.find((p) => p.name && mentionsName(text, p.name))
  const ours = OURS.test(text)
  const pet =
    named ??
    (ours
      ? (lost.find((p) => p.id === petId) ??
        (lost.length === 1 ? lost[0] : undefined))
      : undefined)
  if (!pet) return null
  const st = petStatus(s, pet)
  if (st.kind === "home") return null
  const published = st.kind === "lost"
  return {
    kind: "offer",
    say: `I’m so glad ${pet.name} was found! I’ll mark ${pet.name} as found: ${pet.name}’s profile is active again and the lost report goes to your archive${
      published ? ` and off the search map` : ""
    }. Shall I do it?`,
    button: "Yes, do it",
    no: "Not yet",
    done: `Done: ${pet.name} is marked as found, the profile is active again and the report is in your archive. Welcome home, ${pet.name}!`,
    to: () => {
      // pressed again after the search is already closed: just the profile
      if (petStatus(getState(), pet).kind === "home") return `/pets/${pet.id}`
      openSearch(st.id)
      completeSearch()
      return `/pets/${pet.id}`
    },
    exact: true,
  }
}

/** Reads a message from Home and decides what Clue does next. Unclear messages go to "Where to?". */
export function planMessage(typed: string, petId?: string): Plan {
  // "his name isn't Max, it's Shippy", "I moved to Amadora": a change to the owner's details, read before anything else
  const edit = readEdit(typed, petId)
  if (edit) return edit
  // "open Max's profile", "my profile", "настройки": straight there
  const page = pageFor(typed)
  if (page) {
    // a fresh start there: no "You asked: …" left over from an earlier message
    if (page.path)
      update((s) => {
        s.query = null
      })
    return { kind: "link", ...page }
  }
  const { text, fixes, intent } = understand(typed)
  if (fixes.length)
    toast("Understood: " + fixes.map(([a, b]) => `“${a}” → “${b}”`).join(", "))
  // "Max is back home", "my dog was found": the owner's own lost pet — close its search, the profile is "At home" again;
  // a guest (or a report not tied to a saved pet): close that search
  const home = petBackHome(text, petId) ?? searchBackHome(text)
  if (home) return home
  // "I want to check my report": the report they have — never a new one
  const mine = myReport(text)
  if (mine) return mine
  // "show me sighted reports", "only found ones": the reports list with that filter
  const view = reportsView(text)
  if (view) return view
  if (intent === "lost") {
    // a signed-in owner: the report fills in from the pet's profile, so only when and where are left
    const found = petForMessage(getState(), text)
    // on a pet's own page, "she's lost" is about that pet: no "which one?"
    const here = found.kind === "ask" ? found.pets.find((p) => p.id === petId) : undefined
    const mine: typeof found = here ? { kind: "pet", pet: here } : found
    if (mine.kind === "pet") {
      const pet = mine.pet
      // the owner's own pet: mark it as lost here and fill in its report (Mark as lost on the pet's profile)
      return {
        kind: "offer",
        say: `I’m so sorry ${pet.name} is missing. Let’s mark ${pet.name} as lost and fill in the report together. I’ll take everything I can from ${pet.name}’s profile, so only when and where are left.`,
        button: `Mark ${pet.name} as lost`,
        to: () => lostPathFor(pet, text),
        exact: true,
      }
    }
    if (mine.kind === "ask")
      return {
        kind: "which-pet",
        text,
        pets: mine.pets.map((p) => ({ id: p.id, name: p.name })),
      }
    const candidate = understandMessage(freshDraft(), text, null).draft
    // the same pet already has a published search: open it instead of a second report
    const live = similarReport(candidate)
    if (live) {
      const name = live.draft.pet || "Your pet"
      return {
        kind: "offer",
        say: `${name} already has a published report — let’s carry on with that search instead of starting a new one.`,
        button: "Open the search",
        to: () => (openSearch(live.id), SEARCH.workspace),
      }
    }
    const dup = similarDraft(candidate)
    if (dup?.id)
      return {
        kind: "duplicate",
        draftId: dup.id,
        pet: dup.pet || (dup.species ? `your ${dup.species}` : "your pet"),
        text,
      }
    // nothing is started until they tap: the report then fills in from what they said
    return {
      kind: "offer",
      say: "I’m so sorry your pet is missing. Let’s fill in a lost pet report together — I’ll guide you step by step.",
      button: "Report a lost pet",
      to: () => (startLostReport(text), REPORT_PATH),
      about: "lost",
      story: text,
    }
  }
  if (
    (intent === "found" || (!intent && ANIMAL.test(text))) &&
    SEEN.test(text) &&
    !TOOK.test(text)
  )
    return { kind: "found-or-seen", text }
  if (intent === "found")
    return {
      kind: "offer",
      say: "Thank you for helping! Let’s report the animal you found — I’ll guide you step by step.",
      button: "Report a found animal",
      to: () => goFound(text, false),
      about: "found",
      story: text,
    }
  if (intent) {
    const [say, button] = OFFER[intent]
    return {
      kind: "offer",
      say,
      button,
      path: INTENT_PATH[intent],
      label: button.replace(/^Open /, ""),
      story: text,
      to: () => {
        update((s) => {
          s.query = text
          s.pending = null
        })
        return INTENT_PATH[intent]
      },
    }
  }
  return {
    kind: "offer",
    say: "I’m not sure what you need yet. Tell me a little more — or see where I can take you.",
    button: "Show me the options",
    to: () => {
      update((s) => {
        s.pending = text
      })
      return "/where-to"
    },
    unclear: true,
    story: text,
  }
}

// …or animals in the plural ("show me found dogs", "lost cats nearby") — "I found a cat" is one's own find
const REPORTS_WORD =
  /\breports\b|\bones\b|\bonly\b|\bfilter|\blistings?\b|\b(found|spotted|sighted|seen|lost|missing|reunited) (dogs|cats|animals|pets|birds|rabbits)\b|отч[её]т|объявлен|только/i
const VIEW_STATUS: [
  RegExp,
  "found" | "sighted" | "lost" | "reunited" | null,
  string,
][] = [
  [
    /\b(sighted|sightings?|spotted|seen)\b|замечен|видел/i,
    "sighted",
    "sighted",
  ],
  [/\breunited\b|воссоедин|вернул|нашлись/i, "reunited", "reunited"],
  [/\b(found)\b|найден/i, "found", "found"],
  [/\b(lost|missing)\b|потерян|пропа/i, "lost", "lost"],
  [/\ball\b|\bevery\b|\bclear\b|\breset\b|все\b|всё\b|сброс/i, null, "all"],
]

/** On the reports list itself the status words alone are enough ("Sighted and found", "lost, reunited"): nothing
    else said but the statuses and a few small words. "I found a cat" there is still a found animal, not a filter. */
const ONLY_STATUSES =
  /^(?:\s|[,.&+!/]|\b(?:and|or|plus|both|show|me|the|only|just|filters?|ones|please|pick|select|choose|turn|on)\b|\b(?:sighted|sightings?|spotted|seen|reunited|found|lost|missing)\b)+$/i

/** "Show me sighted reports", "only found ones", "все объявления": a filter of the lost & found reports list —
    several at once too ("sighted and found reports"; on the list itself just "Sighted and found"). Asking to report
    something ("I lost my dog", "report a found cat") is not — those need the word "reports"/"only"/… */
function reportsView(text: string): Plan | null {
  const onList =
    typeof window !== "undefined" &&
    window.location.pathname === "/lost-found/reports"
  if (!REPORTS_WORD.test(text) && !(onList && ONLY_STATUSES.test(text)))
    return null
  // "I want to report my lost dog", "my reports": not a filter
  if (/\bmy\b|\bмо[ийяеи]/i.test(text) || /\breport (a|my|the)\b/i.test(text))
    return null
  const hits = VIEW_STATUS.filter(([re]) => re.test(text))
  if (!hits.length) return null
  // every status named, in the filters' order (as the list's own links write them)
  const order = ["found", "sighted", "lost", "reunited"] as const
  const picked = order.filter((k) => hits.some(([, st]) => st === k))
  const words = picked.map((k) => hits.find(([, st]) => st === k)![2])
  if (!picked.length || picked.length === 4)
    return {
      kind: "link",
      path: "/lost-found/reports",
      label: "all reports",
      apply: true,
    }
  return {
    kind: "link",
    path: `/lost-found/reports?status=${picked.join(",")}`,
    label: `${words.join(" and ")} reports`,
    apply: true,
  }
}

/** What a lost report has gained from a follow-up: "Harry", "a beagle", "Estrela"… */
const FOLLOW_FIELDS = [
  "name",
  "species",
  "breed",
  "colour",
  "size",
  "sex",
  "age",
  "lost",
  "time",
  "collar",
  "traits",
] as const

/** "I lost my pet" + "his name is Harry" → "I lost my pet. his name is Harry" */
const joinSaid = (before: string, more: string) =>
  before ? `${before.replace(/[.!?\s]*$/, "")}. ${more}` : more

/** Clue keeps the subject of the conversation. His last answer was about something — a lost or found report, a part
    of the site, or he wasn't sure yet — and the person says more ("his name is Harry", "for a puppy", "near
    Estrela"): it adds to that subject instead of starting over. A new subject (another intent, another part of the
    site) is not a follow-up: null, and planMessage reads it afresh. */
export function planFollowUp(prev: Plan | null, typed: string): Plan | null {
  if (!prev || (prev.kind !== "offer" && prev.kind !== "link")) return null
  const said = typed.trim()
  if (!said || pageFor(said)) return null
  // a filter is a request of its own ("now show all reports"), and nothing adds to a filter he already switched
  if (reportsView(said) || (prev.kind === "link" && prev.apply)) return null
  const { intent } = understand(said)

  // he wasn't sure yet: everything said so far, read together, may be clear now
  if (prev.kind === "offer" && prev.unclear) {
    const p = planMessage(joinSaid(prev.story ?? "", said))
    return p.kind === "offer" && p.unclear
      ? {
          ...p,
          say: "Thanks — tell me a little more, or see where I can take you.",
        }
      : p
  }

  // a lost or found report: what they add goes into it
  if (prev.kind === "offer" && prev.about) {
    if (intent && intent !== prev.about) return null
    const story = joinSaid(prev.story ?? "", said)
    if (prev.about === "found")
      return {
        ...prev,
        story,
        say: "Got it — I’ve added that to the report about the animal you found.",
        to: () => goFound(story, false),
      }
    // what this message added to the report: "Harry", "beagle", "brown"
    const before = understandMessage(freshDraft(), prev.story ?? "", null).draft
    const after = understandMessage(freshDraft(), story, null).draft
    const added = FOLLOW_FIELDS.map((k) => {
      const v = field(after, k)?.v
      if (!v || v === field(before, k)?.v) return ""
      // names and breeds keep their capitals; "dog", "brown", "small" read as words
      return k === "name" || k === "breed" ? v : v.toLowerCase()
    })
      .filter(Boolean)
      .slice(0, 3)
    const name = field(after, "name")?.v
    return {
      ...prev,
      story,
      say: added.length
        ? `Got it — ${added.join(", ")}. I’ve added that to your lost pet report.`
        : "Got it — I’ve noted that for your lost pet report.",
      button: name ? `Report ${name} as lost` : "Report a lost pet",
      to: () => (startLostReport(story), REPORT_PATH),
    }
  }

  // a part of the site (the Shop, Adoption, Services & Care): more about what they're looking for there
  const path = prev.path
  if (!path) return null
  if (intent && INTENT_PATH[intent] !== path) return null
  const label = prev.label ?? path
  const story = joinSaid(prev.kind === "offer" ? (prev.story ?? "") : "", said)
  return {
    kind: "offer",
    more: true,
    say: `Got it — I’ll keep that in mind for ${label}.`,
    button: prev.kind === "offer" ? prev.button : `Open ${label}`,
    path,
    label,
    story,
    to: () => {
      update((s) => {
        s.query = story
        s.pending = null
      })
      return path
    },
  }
}

// (\b doesn't see Cyrillic letters as word characters, so Russian words are matched as stems)
/** "take me to", "where is", "отправь меня", "открой", "дай ссылку": asking to be shown a part of the site. */
const NAV =
  /\b(open|show|see|view|look at|visit|go( to)?|take me|send me|bring me|get me|link|navigate|switch to|where('s| is| are| can i find| do i find| to find)|how (do|can) i (get|go|find))\b|отправ|перейд|перейти|открой|открыть|покажи|показать|где\s|ссылк|веди|направь|хочу в\s|хочу на\s|зайти|зайди|попасть|раздел/i
const PAGE_WORD =
  /\b(profile|page|card|details|info)\b|профил|профайл|анкет|страниц|карточк/i
const LOST_WORD =
  /\b(lost|missing|ran away|run away|escaped)\b|потерял|пропал|сбежал|убежал/i

/** The site's sections by the words people use for them, in English and Russian. First match wins. */
const SECTIONS: {
  re: RegExp
  path: string
  label: string
  member?: boolean
}[] = [
  {
    re: /lost\s*(&|and|n)\s*found|потеряшк|бюро находок|раздел\S* (потерян|найден)/i,
    path: "/lost-found",
    label: "Lost & Found",
  },
  { re: /\b(cart|basket)\b|корзин/i, path: "/shop/cart", label: "your cart" },
  {
    re: /\badopt(ion|ing)?\b|усынов|приют|взять (собак|кошк|кот|щен|питомц)/i,
    path: "/adoption",
    label: "Adoption",
  },
  {
    re: /\b(services?|care|vets?|veterinar\w*|groom\w*|clinic|walkers?|sitters?|boarding)\b|ветеринар|ветклиник|клиник|груминг|грумер|услуг|уход|выгул|передерж/i,
    path: "/services",
    label: "Services & Care",
  },
  {
    re: /\b(shop|store|buy|food|toys?|treats?)\b|магазин|купить|корм|игрушк|лакомств/i,
    path: "/shop",
    label: "the Shop",
  },
  { re: /\bsettings\b|настройк/i, path: "/settings", label: "Settings" },
  {
    re: /\badd (a |my |new )*pet\b|добав\S* (питомц|животн|собак|кошк)/i,
    path: "/pets",
    label: "Add a pet",
  },
  {
    // "my pets", "both my pets", "the profiles of my pets", "all my animals": the My pets section
    re: /\b(my|our|both|all) (\w+ )?(pets|animals|dogs|cats)\b|\bpets[’']? profiles\b|\bprofiles of (my|our) |мо(и|их) (питомц|животн)/i,
    path: "/pets",
    label: "My pets",
    member: true,
  },
  {
    re: /\b(my )?(profile|account)\b|профил|профайл|аккаунт|личн\S* кабинет/i,
    path: "/profile",
    label: "My profile",
    member: true,
  },
  { re: /\b(sign|log) ?in\b|войти|вход/i, path: "/signin", label: "Sign in" },
  {
    re: /\b(sign ?up|register|create (an )?account)\b|регистрац|зарегистр/i,
    path: "/signup",
    label: "Create account",
  },
  { re: /\bhome( ?page)?\b|main page|главн|домой/i, path: "/", label: "Home" },
]

/** Parts people may ask for that the site doesn't have yet: Clue says they're still being built. */
const COMING: { re: RegExp; label: string }[] = [
  {
    re: /\b(favou?rites?|wishlist|saved items)\b|избранн|понравивш/i,
    label: "Favourites",
  },
  {
    re: /\b(orders?|order history|purchases|deliver\w*)\b|заказ|покупк|доставк/i,
    label: "Orders",
  },
  { re: /\b(messages|inbox)\b|сообщени|переписк/i, label: "Messages" },
  {
    re: /\b(help|faq|support|questions page)\b|помощ|поддержк|частые вопросы|faq/i,
    label: "Help & FAQ",
  },
  { re: /\b(contacts?|contact us)\b|контакт|связаться/i, label: "Contact us" },
  {
    re: /\babout( us| buddy)?\b|о нас|о компании|о сайте/i,
    label: "About buddy",
  },
  {
    re: /\b(blog|news|articles?|tips)\b|блог|новост|стать/i,
    label: "Articles & tips",
  },
  {
    re: /\b(community|forum|events?|meetups?)\b|сообществ|форум|событи|мероприят|встреч/i,
    label: "Community & events",
  },
  {
    re: /\b(payments?|billing|wallet|subscription)\b|оплат|платеж|подписк/i,
    label: "Payments",
  },
  {
    re: /\b(privacy|terms|policy|cookies)\b|конфиденциальн|политик|услови[яй] использования/i,
    label: "Privacy & terms",
  },
  {
    re: /\b(training|trainers?|insurance|passport)\b|дрессир|страхов|паспорт/i,
    label: "That page",
  },
]

/** Words for the same kind of animal ("my puppy" is the dog) */
const SAME_KIND: Record<string, string> = { puppy: "dog", doggy: "dog", kitten: "cat", kitty: "cat", bunny: "rabbit", parrot: "bird" }

/** "my dog's profile", "my lizard", "my gecko": the owner's only pet of that kind or breed (several of them, or none:
    undefined — they say which by name) */
export function petOfKind<P extends { species?: string; breed?: string }>(pets: P[], text: string): P | undefined {
  const said = [...text.toLowerCase().matchAll(/\b(?:my|our)\s+([a-z]+)(?:[’']s)?(?:\s+([a-z]+))?/g)]
  for (const m of said)
    for (const raw of [m[1], m[2] && `${m[1]} ${m[2]}`].filter(Boolean) as string[]) {
      const w = raw.replace(/(?<=[a-z]{3})s$/, "")
      if (/^(pet|animal|profile|page|account|report|search|own|new|other)$/.test(w)) continue
      const kind = SAME_KIND[w] ?? w
      const of = pets.filter((p) => {
        const about = `${p.species ?? ""} ${p.breed ?? ""}`.toLowerCase()
        return new RegExp(`\\b${kind}\\b`).test(about)
      })
      if (of.length === 1) return of[0]
      if (of.length > 1) return undefined
    }
  return undefined
}

/** A part of the site asked for by name — "take me to the shop", "где ветеринары?", "open Max's profile", or just
    "настройки": Clue answers with a link to it. Null for anything else; a lost pet ("Max is lost") goes to his
    report instead. */
function pageFor(text: string): { path: string | null; label: string } | null {
  const s = getState()
  const words = text.trim().split(/\s+/).length
  const asking = NAV.test(text)
  const pet =
    s.pets.find((p) => p.name && mentionsName(text, p.name)) ?? petOfKind(s.pets, text)
  if (
    pet &&
    !LOST_WORD.test(text) &&
    (asking || PAGE_WORD.test(text) || words <= 2) &&
    words <= 8
  )
    return { path: `/pets/${pet.id}`, label: `${pet.name}’s profile` }
  // only when asked to go somewhere, or the message is just the name of the place ("Shop", "настройки")
  if (!asking && words > 3) return null
  for (const x of SECTIONS) {
    if (!x.re.test(text)) continue
    if (x.path !== "/lost-found" && LOST_WORD.test(text)) return null
    if (x.member && !s.profile) return { path: "/signin", label: "Sign in" }
    return { path: x.path, label: x.label }
  }
  // asked for, but not built yet — or "the … page / section" the site doesn't have
  if (!asking && words > 2) return null
  const soon = COMING.find((x) => x.re.test(text))
  if (soon) return { path: null, label: soon.label }
  if (
    asking &&
    /\b(page|section|tab)\b|страниц|раздел|вкладк/i.test(text) &&
    !LOST_WORD.test(text)
  )
    return { path: null, label: "That page" }
  return null
}

const MY_REPORT =
  /\b(my|our|the) (own )?(lost[- ](pet|dog|cat) )?(report|listing|ad|search|draft)s?\b|мо[йёеи] (отч[её]т|объявлени|черновик)|мои (отч[её]ты|объявления)/i
const TO_SEE =
  /\b(check|see|view|open|show|find|look at|go to|continue|edit|finish|where is|where's|review)\b|провер|посмотр|покаж|открой|найди|где|продолж|доделат|законч|редакт/i

/** Where "check my report" goes: the one report they have, or Clue asks which one. Null when they have none (or
    didn't ask about theirs). */
function myReport(text: string): Plan | null {
  if (!MY_REPORT.test(text) || !TO_SEE.test(text)) return null
  const s = getState()
  const live = s.reports.filter(
    (r) => r.draft.submitted && r.status !== "reunited"
  )
  const drafts = onePerPet(s.drafts)
  if (live.length + drafts.length === 0) return null
  if (live.length + drafts.length === 1) {
    const one = live[0]?.draft ?? drafts[0]
    const name = petLabel(one).replace(/^your /, "")
    return {
      kind: "offer",
      say: live.length
        ? `Here’s the search for ${name}.`
        : `Here’s your report for ${name} — it isn’t published yet.`,
      button: live.length ? "Open the search" : "Open my report",
      to: () => openReport(live[0]?.id ?? drafts[0].id!, !live.length),
    }
  }
  const label = (d: LostDraft) => petLabel(d).replace(/^your /, "Your ")
  return {
    kind: "which-report",
    reports: [
      ...live.map((r) => ({
        id: r.id,
        label: `${label(r.draft)} · search`,
        draft: false,
      })),
      ...drafts.map((d) => ({
        id: d.id!,
        label: `${label(d)} · not published`,
        draft: true,
      })),
    ],
  }
}

/** Opens one of the owner's reports: a published one in its search, a draft where it was left. */
export function openReport(id: string, draft: boolean) {
  if (draft) {
    openDraft(id)
    return REPORT_PATH
  }
  openSearch(id)
  return SEARCH.workspace
}

/** Found (has the animal) or spotted (only saw it): the message goes along as the report's notes,
    and what it says (animal, place, time) fills the empty fields — "I saw a black dog near Jamor Park this morning". */
export function goFound(text: string, seenOnly: boolean) {
  const read = understandMessage(freshDraft(), text, null).draft
  const v = (k: Parameters<typeof field>[1]) => field(read, k)?.v.trim() ?? ""
  const breed = v("breed")
  const animal = [v("species"), breed && `looks like a ${breed}`, v("colour")]
    .filter(Boolean)
    .join(" · ")
  update((s) => {
    s.pending = null
    if (s.found.submitted) s.found = freshFound() // a new report, its own draft_id
    const f = s.found
    if (!f.notes) f.notes = text
    if (seenOnly) f.now = "seen"
    if (!f.animal && animal) f.animal = animal
    if (!f.spot && v("lost")) {
      f.spot = v("lost")
      f.spotLL = f.spotLL ?? read.lostPin
    }
    if (!f.time && v("time")) f.time = v("time")
  })
  return seenOnly ? "/lost-found/found/sighting" : INTENT_PATH.found
}

const FIND_LOST =
  /(how (to|do i|can i|should i) (find|look for|search for)|where (to|should i|do i) (look|search)|как (найти|искать|отыскать|разыскать)|где (искать|найти)|что делать.{0,30}(потерял|пропал|сбежал)|como (encontrar|procurar))/
const URGENT =
  /urgent|bleed|poison|breath|emergenc|seizure|hit by a car|срочно|кров|отрав|не дыш|задыха|судорог|сбила машин|urgente|sangr|envenen/

/** Clue's chat reply, built on the same intent detection. */
export function chatReply(typed: string) {
  const { text, intent: detected } = understand(typed)
  const v = text.toLowerCase()
  // "how do I find my lost cat?" is about a lost pet, not a found one
  const intent: Intent = isQuestion(v) && FIND_LOST.test(v) ? "lost" : detected
  if (intent === "lost")
    return {
      text: "Sorry to hear that. I’ll start a lost report from what you told me — check it and I’ll search nearby.",
      links: [{ href: REPORT_PATH, label: "Open the report" }],
      intent,
      text2: text,
    }
  if (URGENT.test(v))
    return {
      text: "If it’s urgent, go to a 24h vet right away. Here are the nearest ones.",
      links: [{ href: "/services", label: "Services & Care" }],
      intent: "services" as const,
    }
  if (intent === "found")
    return {
      text: "Thank you for helping! Take a photo and I’ll create the found report.",
      links: [{ href: "/lost-found/found", label: "I found a pet" }],
      intent,
    }
  if (intent === "adoption")
    return {
      text: "Lovely! Here are pets looking for a home near you.",
      links: [{ href: "/adoption", label: "See adoption" }],
      intent,
    }
  if (intent === "services")
    return {
      text: URGENT.test(v)
        ? "If it’s urgent, go to a 24h vet right away. Here are the nearest ones."
        : "Good question for a vet or a carer. I’ve picked options near you.",
      links: [{ href: "/services", label: "Services & Care" }],
      intent,
    }
  if (intent === "shop")
    return {
      text: "I can help with that — here’s what’s in the shop.",
      links: [{ href: "/shop", label: "Open the shop" }],
      intent,
    }
  if (/^(hi|hello|hey|привет|olá|ola)\b/.test(v))
    return {
      text: "Hi! Tell me what happened, or what you’re looking for.",
      intent,
    }
  if (/thank|спасибо|obrigad/.test(v))
    return {
      text: "You’re welcome! I’m here if you need anything else.",
      intent,
    }
  return {
    text: "I’m not sure I understood. I can help with lost & found pets, adoption, care and the shop — which one?",
    links: [
      { href: "/lost-found", label: "Lost & Found" },
      { href: "/adoption", label: "Adoption" },
      { href: "/services", label: "Services" },
      { href: "/shop", label: "Shop" },
    ],
    intent,
  }
}
