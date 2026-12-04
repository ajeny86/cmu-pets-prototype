"use client"

/* Clue reads "his name isn't Max, it's Shippy", "I moved to Amadora", "my new phone is …" as a change to the owner's
   own details — not as a lost pet. He never changes anything on his own: he says what he understood and asks first. */

import { field } from "@/lib/ai/story"
import { getState, update, type BuddyState, type MyPet } from "@/lib/store"

export type EditOp =
  | { op: "pet-name"; petId: string; name: string }
  | { op: "home"; place: string }
  | { op: "phone"; phone: string }

export type EditPlan =
  /** Clue understood the change: he asks before making it. */
  | { kind: "edit"; question: string; yes: string; op: EditOp }
  /** A change Clue can't make from the message alone: he opens the right form. */
  | { kind: "edit-open"; question: string; path: string; label: string }
  /** A new name, but for which pet? */
  | {
      kind: "rename-which"
      name: string | null
      pets: { id: string; name: string }[]
    }

// (\b doesn't see Cyrillic letters as word characters, so Russian words are matched as stems)
const LOST =
  /\b(lost|missing|ran away|run away|escaped|stolen)\b|потерял|пропал|сбежал|убежал|украли/i
const CHANGE =
  /\b(rename|call (him|her|them|it)|change|changed|update|fix|correct|edit|actually|wrong|new|not|isn'?t|moved)\b|переимен|измени|изменил|поменя|исправ|смени|обнови|на самом деле|неправильн|(^|\s)не(\s|$)|нов(ый|ая|ое)/i
const NAME_TALK =
  /\b(name|named|rename|called|call (him|her|them|it))\b|кличк|зовут|имя|назов|назвать/i
const HOME_TALK =
  /\b(address|moved|move|live|living|home area|relocated)\b|адрес|переехал|переезд|живу|место жительства/i
const PHONE_TALK = /\b(phone|mobile|number)\b|телефон|номер/i
const EMAIL_TALK = /\b(e-?mail)\b|почт|имейл|мейл/i
const PHONE = /\+?\d[\d\s().-]{6,}\d/

/** Words that are never a pet's new name. */
const STOP = new Set(
  (
    "not no the a an my his her its it is are be now actually really called named name please just new old wrong right " +
    "dog cat pet puppy kitten bird rabbit " +
    "не нет а но и мой моя моё мое моего моей мою его её ее их теперь сейчас это на в правильно кличка имя зовут " +
    "собака собаки собаку пёс пес кот кошка кошки котик питомец питомца животное животного пожалуйста"
  ).split(" ")
)

const cap = (w: string) => w.charAt(0).toUpperCase() + w.slice(1)
const own = (s: BuddyState) => s.pets.map((p) => p.name.trim().toLowerCase())

/** The pet the message names, else the one pet of the kind it names, else the only pet. */
function whichPet(s: BuddyState, text: string): MyPet | MyPet[] {
  const t = ` ${text.toLowerCase()} `
  const named = s.pets.find(
    (p) =>
      p.name &&
      new RegExp(
        `[^\\p{L}]${p.name.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`,
        "u"
      ).test(t)
  )
  if (named) return named
  const kinds: [RegExp, string][] = [
    [/\b(dog|puppy)\b|собак|пёс|пес|щен/, "dog"],
    [/\b(cat|kitten)\b|кошк|кот/, "cat"],
    [/\b(gecko|lizard)\b|геккон|ящериц/, "gecko"],
  ]
  for (const [re, kind] of kinds) {
    if (!re.test(t)) continue
    const same = s.pets.filter((p) =>
      `${p.species} ${p.breed}`.toLowerCase().includes(kind)
    )
    if (same.length === 1) return same[0]
  }
  return s.pets.length === 1 ? s.pets[0] : s.pets
}

/** The new name: the last word after "is / to / it's / called / а / в / на / зовут …" that isn't a pet's own name. */
function newName(s: BuddyState, text: string): string | null {
  const taken = own(s)
  const after =
    /(?:^|[\s,;(])(?:to|is|it'?s|its|as|called|named|be|call\s+(?:him|her|them|it)|а|в|на|зовут|кличка|теперь)\s+["“«'‘]?([\p{L}][\p{L}'’-]*)|[:—–]\s*["“«'‘]?([\p{L}][\p{L}'’-]*)/giu
  let best: string | null = null
  for (const m of text.matchAll(after)) {
    const w = (m[1] ?? m[2]).replace(/['’-]+$/, "")
    if (
      w.length < 2 ||
      STOP.has(w.toLowerCase()) ||
      taken.includes(w.toLowerCase())
    )
      continue
    best = cap(w)
  }
  return best
}

/** The new home area: what follows "to / is / in / в / на" after the word for home, up to the end of the sentence. */
function newPlace(text: string): string | null {
  const at = text.search(HOME_TALK)
  const rest = at < 0 ? text : text.slice(at)
  const m = rest.match(
    /(?:^|[\s,])(?:to|is|in|now|it'?s|в|на|:|—)\s+(.+?)(?:[.!?]|$)/iu
  )
  if (!m) return null
  const place = m[1]
    .replace(/^(now|it'?s|is|теперь|сейчас)\s+/i, "")
    .replace(/\s+(now|теперь|сейчас)$/i, "")
    .trim()
  if (
    !place ||
    place.length > 80 ||
    /^(changed|different|new|wrong|old|another|изменил|другой|новый)/i.test(
      place
    )
  )
    return null
  return cap(place)
}

/** A change to the owner's own details, or null when the message is about something else. */
export function readEdit(typed: string): EditPlan | null {
  const s = getState()
  const text = typed.trim()
  if (!s.profile || LOST.test(text) || !CHANGE.test(text)) return null

  if (
    NAME_TALK.test(text) &&
    s.pets.length &&
    !/\bmy name\b|меня зовут|моё имя|мое имя/i.test(text)
  ) {
    const pet = whichPet(s, text)
    const name = newName(s, text)
    if (Array.isArray(pet))
      return {
        kind: "rename-which",
        name,
        pets: pet.map((p) => ({ id: p.id, name: p.name })),
      }
    if (!name)
      return {
        kind: "edit-open",
        question: `What should ${pet.name}’s new name be? Type it — “call ${pet.species.toLowerCase() === "dog" ? "him" : "them"} Shippy” — or change it in ${pet.name}’s profile.`,
        path: `/pets/${pet.id}?edit`,
        label: `Edit ${pet.name}’s profile`,
      }
    return {
      kind: "edit",
      question: `Do you want to change ${pet.name}’s name to ${name}?`,
      yes: `Yes, change it to ${name}`,
      op: { op: "pet-name", petId: pet.id, name },
    }
  }

  if (PHONE_TALK.test(text) && !HOME_TALK.test(text)) {
    const phone = text.match(PHONE)?.[0].trim()
    if (phone)
      return {
        kind: "edit",
        question: `Do you want to change your phone number to ${phone}?`,
        yes: "Yes, change it",
        op: { op: "phone", phone },
      }
    return {
      kind: "edit-open",
      question:
        "What’s your new phone number? Type it, or change it in your profile.",
      path: "/profile?edit",
      label: "Edit my profile",
    }
  }

  if (HOME_TALK.test(text)) {
    const place = newPlace(text)
    const pets = s.pets.map((p) => p.name)
    const also = pets.length
      ? ` I’ll update it for ${pets.join(" and ")} too, so a report starts from the right place.`
      : ""
    if (place)
      return {
        kind: "edit",
        question: `Do you want to change your home area to ${place}?${also}`,
        yes: "Yes, change it",
        op: { op: "home", place },
      }
    return {
      kind: "edit-open",
      question:
        "Where do you live now? Type the town or area — “I moved to Amadora” — or change it in your profile.",
      path: "/profile?edit",
      label: "Edit my profile",
    }
  }

  if (EMAIL_TALK.test(text))
    return {
      kind: "edit-open",
      question: "You can change your email in your profile.",
      path: "/profile?edit",
      label: "Edit my profile",
    }
  return null
}

/** Makes a change the owner agreed to; returns what Clue says after. */
export function applyEdit(op: EditOp): string {
  let said = "Done."
  update((s) => {
    if (op.op === "pet-name") {
      const p = s.pets.find((x) => x.id === op.petId)
      if (!p) return
      const was = p.name
      p.name = op.name
      // an open report started from this pet takes the new name too; a published one keeps what was published
      for (const d of [s.draft, ...s.drafts])
        if (d.fromPet === p.id && !d.submitted) {
          const f = field(d, "name")
          if (f) f.v = op.name
          d.pet = op.name
        }
      said = `Done — ${was} is now ${op.name}.`
    } else if (op.op === "home") {
      if (s.profile) s.profile.city = op.place
      for (const p of s.pets) p.city = op.place
      said = `Done — your home area is now ${op.place}.`
    } else if (s.profile) {
      s.profile.phone = op.phone
      said = `Done — your phone number is now ${op.phone}.`
    }
  })
  return said
}
