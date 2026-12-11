/* Breed → the report's species and size, on the draft every mode shares (Clue's conversation, the rule-based
   fallback, the manual form, the edit window). One function, so they all behave the same:

   - It only fills an empty field, or replaces its own earlier suggestion (or a photo's): never a value the owner
     gave or confirmed. A different value from the owner comes back as `conflict` — Clue asks before changing it.
   - What it fills is a suggestion about the breed, not a fact about this animal: `s: "check"` (shown ✧), and
     `inferred: "breed"` + `why` say where it came from. Editing the field makes it the owner's own value.
   - No size when it can't be told: a mixed breed, a cross, a family of different sizes ("poodle"), or a puppy —
     Clue then asks how big the pet is. Size is only kept for dogs (only dogs are asked and matched by size). */

import type { Field, FieldKey } from "@/lib/ai/engine"
import type { Hair } from "@/lib/ai/ollama"
import type { LostDraft, PendingChange } from "@/lib/ai/story"
import type { PhotoLook } from "@/lib/ai/ollama"
import {
  adultSize,
  breedSpecies,
  recogniseBreed,
  type BreedRead,
} from "@/lib/breeds/lookup"

export type BreedNote = {
  reason: "young" | "mixed" | "group" | "varies" | "ambiguous"
  label: string
}

const DOG =
  /\b(dog|puppy|pup|hound)|собак|п[её]с\b|щен|\b(c[aã]o|cachorr|cadel)/i
const CAT = /\b(cat|kitten|kitty)|кош|кот|\b(gat[oa]|gatinh)/i
const speciesOf = (v: string) =>
  DOG.test(v) ? "dog" : CAT.test(v) ? "cat" : v.trim() ? "other" : null

/** A puppy or a kitten, from the age (or a breed typed as "labrador puppy"): its size now isn't its adult size. */
export function isYoung(d: Pick<LostDraft, "fields">) {
  const get = (k: FieldKey) => d.fields.find((f) => f.k === k)?.v ?? ""
  const age = get("age").toLowerCase()
  const said = `${age} ${get("breed")}`.toLowerCase()
  if (
    /\b(young|puppy|pup|kitten)\b|filhot|cachorrinh|gatinh|щен|котён|котен|молод/.test(
      said
    )
  )
    return true
  if (/\d+\s*(weeks?|wks?|semanas?|недел)/.test(age)) return true
  const months = age.match(
    /(\d+(?:[.,]\d+)?)\s*(months?|mos?\b|m[eê]s|meses|мес)/
  )
  if (months) return parseFloat(months[1].replace(",", ".")) < 12
  const years = age.match(
    /(\d+(?:[.,]\d+)?)\s*(years?|yrs?|y\.?o|anos?|год|лет)/
  )
  if (years) return parseFloat(years[1].replace(",", ".")) < 1
  return false
}

const suggestion = (f: Field) => !f.v || f.inferred === "breed" || !!f.fromPhoto

function clear(d: LostDraft, f: Field) {
  Object.assign(f, {
    v: "",
    s: f.req ? "missing" : "optional",
    fromPhoto: false,
  })
  delete f.inferred
  delete f.why
  if (f.k === "species") d.species = null
}

function suggest(f: Field, v: string, why: string) {
  Object.assign(f, { v, s: "check", fromPhoto: true, inferred: "breed", why })
}

/** Applies what the breed field says to the draft, in place. Returns a size the owner gave that the breed
    contradicts (for Clue to ask about), or null. */
export function applyBreed(d: LostDraft): {
  read: BreedRead | null
  conflict: (PendingChange & { key: string }) | null
} {
  const get = (k: FieldKey) => d.fields.find((f) => f.k === k)
  const breedF = get("breed")
  const spF = get("species")
  const sizeF = get("size")
  if (!breedF || !spF || !sizeF) return { read: null, conflict: null }
  const read = recogniseBreed(breedF.v)
  const bSpecies = breedSpecies(read)
  let conflict: (PendingChange & { key: string }) | null = null

  // species: a breed only belongs to one
  let clash = false
  if (bSpecies) {
    const label = bSpecies === "dog" ? "Dog" : "Cat"
    if (suggestion(spF)) {
      if (spF.v.toLowerCase() !== bSpecies || spF.inferred !== "breed") {
        suggest(spF, label, `${read!.label} is a ${bSpecies} breed.`)
        d.species = bSpecies
      }
    } else if (speciesOf(spF.v) !== bSpecies) clash = true // the owner said "cat", the breed is a dog's: trust neither
  } else if (spF.inferred === "breed") clear(d, spF)

  const species = clash ? null : (bSpecies ?? speciesOf(spF.v))
  const young = isYoung(d)
  const { size, why } =
    clash || young ? { size: null, why: "" } : adultSize(read)

  if (size && species === "dog") {
    if (suggestion(sizeF)) {
      if (sizeF.v !== size || sizeF.why !== why) suggest(sizeF, size, why)
    } else if (sizeF.v.toLowerCase() !== size.toLowerCase())
      conflict = {
        k: "size",
        from: sizeF.v,
        to: size,
        why,
        key: `${read!.label}|${sizeF.v.toLowerCase()}`,
      }
  } else if (sizeF.inferred === "breed" || (young && sizeF.fromPhoto)) {
    // the breed no longer says it (changed, mixed, a puppy) — and a photo reads a puppy as its breed's adult size
    clear(d, sizeF)
  }

  const note: BreedNote | null =
    species !== "dog" || sizeF.v
      ? null
      : young
        ? { reason: "young", label: read?.label ?? "" }
        : read && !size
          ? {
              reason: read.kind === "breed" ? "varies" : read.kind,
              label: read.label,
            }
          : null
  if (note) d.breedNote = note
  else delete d.breedNote
  return { read, conflict }
}

/** How Clue asks for the size when the breed can't tell it. */
export function sizeQuestion(d: Pick<LostDraft, "breedNote">, name: string) {
  const n = d.breedNote
  if (!n) return `How big is ${name}?`
  switch (n.reason) {
    case "young":
      return `Young animals grow fast, so I can’t tell from the breed — how big is ${name} now?`
    case "mixed":
      return `Mixed breeds vary a lot in size — how big is ${name}?`
    case "group":
      return `${n.label} comes in different sizes — how big is ${name}?`
    case "varies":
      return `${n.label}s vary a lot in size — how big is ${name}?`
    case "ambiguous":
      return `I’m not sure which breed ${name} is (${n.label}) — how big is ${name}?`
  }
}

/** The model names the breed; the size comes from the breed knowledge base (lib/breeds), not from the model.
    A breed of another species than the animal it saw is dropped: one of the two is wrong. */
export function withBreedFacts(look: PhotoLook): PhotoLook {
  const read = recogniseBreed(look.breed)
  if (!read) return look
  const sp = breedSpecies(read)
  if (sp && look.kind && look.kind.toLowerCase() !== sp)
    return { ...look, breed: null }
  const known = adultSize(read).size
  return {
    ...look,
    kind: look.kind ?? (sp === "dog" ? "Dog" : sp === "cat" ? "Cat" : null),
    breed: read.kind === "breed" ? read.breed.name : look.breed,
    // the knowledge base's adult size for a known breed; the model's own estimate when the breed can't say (mixed, poodle…)
    size: known ?? look.size,
  }
}

/** A breed's usual coat — for a photo when the vision model didn't say. Null when the breed doesn't tell (mixed,
    cats of no breed, breeds with several coats such as dachshunds). */
export function coatOfBreed(breed: string | null | undefined): Hair | null {
  const b = (breed ?? "").toLowerCase()
  if (!b || /mix|cross|dachshund/.test(b)) return null
  if (
    /poodle|doodle|bichon|water dog|cockapoo|cavapoo|curly|bedlington|kerry blue|lagotto/.test(
      b
    )
  )
    return "Curly"
  if (
    /schnauzer|airedale|scottish|cairn|west highland|westie|wire|border terrier|irish wolfhound|wirehair/.test(
      b
    )
  )
    return "Wiry"
  if (/sphynx|hairless|xoloitzcuintli|chinese crested/.test(b))
    return "Hairless"
  if (
    /maltese|shih|lhasa|yorkshire|afghan|rough collie|pekingese|havanese|pomeranian|spitz|samoyed|keeshond|papillon|chow|newfoundland|bernese|saint bernard|leonberger|golden retriever|setter|cocker|spaniel|persian|maine coon|ragdoll|norwegian forest|siberian cat|long ?hair/.test(
      b
    )
  )
    return "Long"
  if (
    /labrador|beagle|boxer|pug|dobermann|doberman|pinscher|greyhound|whippet|pointer|weimaraner|vizsla|bulldog|staffordshire|pit ?bull|dalmatian|rottweiler|podengo|jack russell|great dane|cane corso|mastiff|basset|bloodhound|boston|french|ridgeback|siamese|british shorthair|bengal|abyssinian|short ?hair/.test(
      b
    )
  )
    return "Short"
  return null
}
