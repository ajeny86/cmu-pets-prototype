"use client"

/* Clue reads "his name isn't Max, it's Shippy", "I moved to Amadora", "my new phone is …" as a change to the owner's
   own details — not as a lost pet. He never changes anything on his own: he says what he understood and asks first. */

import { field } from "@/lib/ai/story"
import { mentionsName, sameName } from "@/lib/names"
import { getState, update, type BuddyState, type MyPet } from "@/lib/store"

export type EditOp =
  | { op: "pet-name"; petId: string; name: string }
  | { op: "home"; place: string }
  | { op: "phone"; phone: string }

export type EditPlan =
  /** Clue understood the change: he asks before making it — "yes" (typed or tapped) makes it. */
  | { kind: "edit"; question: string; yes: string; op: EditOp }
  /** Clue knows what to change but not the new value: he asks for it, and the next message is the answer. */
  | {
      kind: "edit-need"
      question: string
      need: "pet-name" | "home" | "phone"
      petId?: string
    }
  /** A change Clue can't make in the chat (the email you sign in with): he points to the form. */
  | { kind: "edit-open"; question: string; path: string; label: string }
  /** A new name, but for which pet? */
  | {
      kind: "rename-which"
      name: string | null
      pets: { id: string; name: string }[]
    }

// (\b doesn't see Cyrillic letters as word characters, so Russian words are matched as stems)
const LOST =
  /\b(lost|missing|ran away|run away|escaped|stolen|found|saw|seen|spotted)\b|потерял|пропал|сбежал|убежал|украли|нашёл|нашел|нашла|видел/i
/** "his", "my dog", "Max": the message is about one of the owner's own pets. */
const OWN_PET =
  /\b(his|her|its|my|our)\b|(^|\s)(его|её|ее|мо[йяеёю]|моего|моей)(\s|$)/i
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

/** The pet the message names, else the one pet of the kind it names, else the only pet. */
function whichPet(s: BuddyState, text: string): MyPet | MyPet[] {
  const t = ` ${text.toLowerCase()} `
  // "Max", "Макс", "Макса": the name however it's written
  const named = s.pets.find((p) => p.name && mentionsName(text, p.name))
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
  const after =
    /(?<=^|[\s,;(])(?:to|is|it'?s|its|as|called|named|be|call\s+(?:him|her|them|it)|а|в|на|зовут|кличка|теперь)\s+(?=["“«'‘]?([\p{L}][\p{L}'’-]*))|[:—–]\s*(?=["“«'‘]?([\p{L}][\p{L}'’-]*))/giu
  let best: string | null = null
  for (const m of text.matchAll(after)) {
    const w = (m[1] ?? m[2]).replace(/['’-]+$/, "")
    if (
      w.length < 2 ||
      STOP.has(w.toLowerCase()) ||
      s.pets.some((p) => sameName(p.name, w))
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

const renameAsk = (pet: MyPet, name: string): EditPlan => ({
  kind: "edit",
  question: `Do you want to change ${pet.name}’s name to ${name}?`,
  yes: `Yes, change it to ${name}`,
  op: { op: "pet-name", petId: pet.id, name },
})
const homeAsk = (s: BuddyState, place: string): EditPlan => {
  const pets = s.pets.map((p) => p.name)
  const also = pets.length
    ? ` I’ll update it for ${pets.join(" and ")} too, so a report starts from the right place.`
    : ""
  return {
    kind: "edit",
    question: `Do you want to change your home area to ${place}?${also}`,
    yes: "Yes, change it",
    op: { op: "home", place },
  }
}
const phoneAsk = (phone: string): EditPlan => ({
  kind: "edit",
  question: `Do you want to change your phone number to ${phone}?`,
  yes: "Yes, change it",
  op: { op: "phone", phone },
})
/** Clue asks to confirm a pet's new name (after the owner picked which pet). */
export function askRename(petId: string, name: string): EditPlan | null {
  const pet = getState().pets.find((p) => p.id === petId)
  return pet ? renameAsk(pet, name) : null
}
/** Clue asks for a pet's new name; the next message is the answer. */
export const askNewName = (pet: { id: string; name: string }): EditPlan => ({
  kind: "edit-need",
  need: "pet-name",
  petId: pet.id,
  question: `What should ${pet.name}’s new name be?`,
})

/** A change to the owner's own details, or null when the message is about something else. `petId`: the pet whose
    page this is — "his name is Bunny" there is about that pet. */
export function readEdit(typed: string, petId?: string): EditPlan | null {
  const s = getState()
  const text = typed.trim()
  if (!s.profile || LOST.test(text)) return null
  const here = s.pets.find((p) => p.id === petId)

  if (
    NAME_TALK.test(text) &&
    s.pets.length &&
    !/\bmy name\b|меня зовут|моё имя|мое имя/i.test(text)
  ) {
    const name = newName(s, text)
    // "his name is Bunny" — a name that isn't any pet's, said about one of yours — is a change too, even without
    // "change" or "rename"
    const about =
      CHANGE.test(text) || (!!name && (OWN_PET.test(text) || !!here))
    if (about) {
      const said = whichPet(s, text)
      const pet = !Array.isArray(said) ? said : (here ?? said)
      if (Array.isArray(pet))
        return {
          kind: "rename-which",
          name,
          pets: pet.map((p) => ({ id: p.id, name: p.name })),
        }
      return name ? renameAsk(pet, name) : askNewName(pet)
    }
  }
  if (!CHANGE.test(text)) return null

  if (PHONE_TALK.test(text) && !HOME_TALK.test(text)) {
    const phone = text.match(PHONE)?.[0].trim()
    return phone
      ? phoneAsk(phone)
      : {
          kind: "edit-need",
          need: "phone",
          question: "What’s your new phone number?",
        }
  }

  if (HOME_TALK.test(text)) {
    const place = newPlace(text)
    return place
      ? homeAsk(s, place)
      : {
          kind: "edit-need",
          need: "home",
          question: "Where do you live now? Tell me the town or area.",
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

/** The answer to Clue's "what should the new name be?" / "where do you live now?": he asks to confirm it. Null when
    the message isn't an answer. */
export function fillEdit(
  asked: Extract<EditPlan, { kind: "edit-need" }>,
  typed: string
): EditPlan | null {
  const s = getState()
  const text = typed.trim().replace(/[.!]+$/, "")
  if (!text) return null
  if (asked.need === "pet-name") {
    const pet = s.pets.find((p) => p.id === asked.petId)
    if (!pet) return null
    const words = text.split(/\s+/)
    const name =
      newName(s, text) ??
      (words.length <= 3 && /^[\p{L}'’ -]+$/u.test(text)
        ? words.map(cap).join(" ")
        : null)
    return name && !sameName(name, pet.name) ? renameAsk(pet, name) : null
  }
  if (asked.need === "home") {
    const place =
      newPlace(text) ??
      (text.length <= 80 && !/[?]/.test(text) ? cap(text) : null)
    return place ? homeAsk(s, place) : null
  }
  const phone = text.match(PHONE)?.[0].trim()
  return phone ? phoneAsk(phone) : null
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
      // the new name goes everywhere the pet is: its unfinished report (the form) and its published one too
      const reports = [s.draft, ...s.drafts, ...s.reports.map((r) => r.draft)]
      for (const d of reports)
        if (
          d.fromPet === p.id ||
          (!d.fromPet && d.pet && sameName(d.pet, was))
        ) {
          const f = field(d, "name")
          if (f && (!f.v || sameName(f.v, was))) f.v = op.name
          if (!d.pet || sameName(d.pet, was)) d.pet = op.name
        }
      said = `Done — ${was} is now ${op.name}, in ${was}’s profile and reports.`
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
