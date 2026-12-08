/* Deterministic breed recognition: text → a breed from the knowledge base (lib/breeds/data.ts), a family of
   breeds ("poodle"), or "mixed". No language model: the same answer on this computer, on Vercel and in tests.
   Used by Clue's report conversation, the rule-based fallback, the manual form, the photo readers and the chat. */

import { BREEDS, CROSS_WORDS, GROUPS, LOOKALIKES, MIXED_WORDS, VARIETIES, type Breed, type BreedGroup, type BreedSpecies, type SizeCategory } from "@/lib/breeds/data"

export type BreedRead =
  /** One breed. */
  | { kind: "breed"; breed: Breed; label: string }
  /** A family of breeds ("poodle"): `size` only when every member is the same size. */
  | { kind: "group"; group: BreedGroup; members: Breed[]; species: BreedSpecies; label: string; size: SizeCategory | null }
  /** A cross or a mixed breed: `parents` are the breeds named, if any. */
  | { kind: "mixed"; parents: Breed[]; species: BreedSpecies | null; label: string }
  /** Two or more different breeds and no word saying it's a cross ("labrador or beagle"): can't tell which. */
  | { kind: "ambiguous"; options: Breed[]; species: BreedSpecies | null; label: string }

/* ---------- text → words ---------- */

/** Lower case, no accents, no punctuation: "Cão d’Água" → "cao d agua"; Cyrillic letters stay. */
export function fold(s: string) {
  return s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/ё/g, "е")
    .replace(/[’'`´]/g, " ")
    .replace(/[^a-z0-9а-я*]+/g, " ")
    .trim()
}
const words = (s: string) => fold(s).split(" ").filter(Boolean)

/** Damerau–Levenshtein distance (a swap of two letters counts as one), capped: above `max` returns max + 1. */
function distance(a: string, b: string, max: number) {
  if (Math.abs(a.length - b.length) > max) return max + 1
  const d: number[][] = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)])
  for (let j = 1; j <= b.length; j++) d[0][j] = j
  for (let i = 1; i <= a.length; i++) {
    let best = Infinity
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + cost)
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1)
      best = Math.min(best, d[i][j])
    }
    if (best > max) return max + 1
  }
  return d[a.length][b.length]
}

/** Typos allowed for a name of this many letters: none up to 6 ("boxer" ≠ "boxes", "setter" ≠ "better"),
    one from 7, two from 10 ("rottweiller", "chiuaua" for chihuahua). */
const typos = (letters: number) => (letters >= 10 ? 2 : letters >= 7 ? 1 : 0)
/** Ordinary words a typo away from a breed name: never read as the breed. */
const NOT_A_BREED = new Set(["pointed", "pointing", "painter", "collier", "persia", "bengali", "bengala", "pastoral", "pastors", "galgos"])

type Alias = { words: string[]; compact: string; stem: boolean; target: { breed?: Breed; group?: BreedGroup }; mixed?: "strong" | "weak" }

const ALIASES: Alias[] = (() => {
  const out: Alias[] = []
  const add = (a: string, target: Alias["target"], mixed?: Alias["mixed"]) => {
    const stem = a.endsWith("*")
    const w = words(a.replace(/\*$/, ""))
    if (w.length) out.push({ words: w, compact: w.join(""), stem, target, mixed })
  }
  for (const b of BREEDS) for (const a of new Set(b.aliases)) add(a, { breed: b })
  for (const g of GROUPS) for (const a of g.aliases) add(a, { group: g })
  for (const m of MIXED_WORDS) add(m, {}, "strong")
  for (const m of CROSS_WORDS) add(m, {}, "weak")
  // longest first, so "french bulldog" wins over "bulldog" and "rafeiro do alentejo" over "rafeiro"
  return out.sort((x, y) => y.words.length - x.words.length || y.compact.length - x.compact.length)
})()

/** Every word that is part of a breed name or alias — for telling a breed from a pet's name or a mark. */
export const BREED_WORDS = new Set([...BREEDS.map((b) => b.name), ...GROUPS.map((g) => g.label), ...[...BREEDS, ...GROUPS].flatMap((x) => x.aliases).filter((a) => !a.includes(" ") && !a.endsWith("*"))].flatMap(words))
/** Does this word belong to a breed name ("labrador", "retriever", "podengo")? */
export const isBreedWord = (w: string) => {
  const f = fold(w)
  return BREED_WORDS.has(f) || ALIASES.some((a) => !a.mixed && a.stem && a.words.length === 1 && f.startsWith(a.words[0]))
}

/** Every alias as typed, longest first — to find "my Labrador Max" style names. */
export const BREED_NAMES: string[] = [...new Set([...BREEDS.flatMap((b) => b.aliases), ...GROUPS.flatMap((g) => g.aliases)].map((a) => a.replace(/\*$/, "")))].sort(
  (a, b) => b.length - a.length
)

type Hit = { at: number; len: number; alias: Alias }

/** Finds aliases in the words, longest first; a word is used by one alias only. */
function scan(ws: string[]): Hit[] {
  const used = new Array(ws.length).fill(false)
  const hits: Hit[] = []
  for (const a of ALIASES) {
    const n = a.words.length
    for (let i = 0; i + n <= ws.length; i++) {
      if (used.slice(i, i + n).some(Boolean)) continue
      const span = ws.slice(i, i + n)
      const ok = a.stem && n === 1 ? span[0].startsWith(a.words[0]) : span.every((w, k) => w === a.words[k])
      if (!ok && !a.stem && !a.mixed) {
        // a typo or a missing space: compare without spaces, one word more or less ("shitzu" ≈ "shih tzu")
        const max = typos(a.compact.length)
        if (max > 0) {
          for (const m of [n, n - 1, n + 1]) {
            if (m < 1 || i + m > ws.length || used.slice(i, i + m).some(Boolean)) continue
            const s = ws.slice(i, i + m)
            if (s.some((w) => NOT_A_BREED.has(w))) continue
            const c = s.join("")
            if (c[0] === a.compact[0] && distance(c, a.compact, max) <= max) {
              hits.push({ at: i, len: m, alias: a })
              for (let k = i; k < i + m; k++) used[k] = true
              break
            }
          }
          continue
        }
      }
      if (ok) {
        hits.push({ at: i, len: n, alias: a })
        for (let k = i; k < i + n; k++) used[k] = true
      }
    }
  }
  return hits.sort((x, y) => x.at - y.at)
}

const BY_ID = new Map(BREEDS.map((b) => [b.id, b]))
export const breedById = (id: string) => BY_ID.get(id) ?? null

function groupSize(members: Breed[]): SizeCategory | null {
  const sizes = new Set(members.map((m) => m.size))
  return sizes.size === 1 ? [...sizes][0] : null
}

/** What breed does this text name? null when it names none. Never guesses between different breeds. */
export function recogniseBreed(text: string | null | undefined): BreedRead | null {
  if (!text || !text.trim()) return null
  const ws = words(text)
  // "lab x collie", "labrador/beagle": an x or a slash between two breed words is a cross
  const hits = scan(ws)
  const named = hits.filter((h) => !h.alias.mixed)
  const strong = hits.some((h) => h.alias.mixed === "strong")
  // "mix", "cross", "x" only make a cross together with a breed: "labrador mix", "lab x collie"
  const weak = named.length > 0 && (hits.some((h) => h.alias.mixed === "weak") || /(^|\s)(x|×)(\s|$)/i.test(text.replace(/\d+\s*x\s*\d+/g, "")))
  const mixedWord = strong || weak
  const breeds: Breed[] = []
  const groups: BreedGroup[] = []
  for (const h of named) {
    const t = h.alias.target
    if (t.breed && !breeds.includes(t.breed)) breeds.push(t.breed)
    if (t.group && !groups.includes(t.group)) groups.push(t.group)
  }
  // a breed and the family it belongs to ("Labrador Retriever" never gets here; "Jack Russell terrier" does): the breed
  const looseGroups = groups.filter((g) => !breeds.some((b) => g.members.includes(b.id)))
  const species = (list: { species: BreedSpecies }[]) => {
    const s = new Set(list.map((x) => x.species))
    return s.size === 1 ? [...s][0] : null
  }

  if (mixedWord) {
    const parents = breeds
    const sp = species([...parents, ...looseGroups])
    const named = [...parents.map((p) => shortName(p)), ...looseGroups.map((g) => g.label)]
    return { kind: "mixed", parents, species: sp, label: named.length ? `${named.join(" × ")} mix` : "Mixed breed" }
  }
  if (breeds.length === 1 && !looseGroups.length) {
    const b = breeds[0]
    return { kind: "breed", breed: b, label: b.name }
  }
  if (!breeds.length && looseGroups.length === 1) {
    const g = looseGroups[0]
    const members = g.members.map((id) => BY_ID.get(id)!).filter(Boolean)
    return { kind: "group", group: g, members, species: g.species, label: g.label, size: groupSize(members) }
  }
  if (breeds.length + looseGroups.length > 1) {
    const options = [...breeds, ...looseGroups.flatMap((g) => g.members.map((id) => BY_ID.get(id)!))]
    return { kind: "ambiguous", options, species: species(options), label: [...breeds.map((b) => b.name), ...looseGroups.map((g) => g.label)].join(" or ") }
  }
  return null
}

/** "Labrador Retriever" → "Labrador"; used in labels like "Labrador × Collie mix". */
const shortName = (b: Breed) => b.name.replace(/ (Retriever|Dog|Terrier)$/, "") || b.name

/** The species a breed read points to, if it's clear. */
export const breedSpecies = (r: BreedRead | null): BreedSpecies | null =>
  !r ? null : r.kind === "breed" ? r.breed.species : r.species

const range = (v: [number, number], unit: string) => (v[0] === v[1] ? `${v[0]} ${unit}` : `${v[0]}–${v[1]} ${unit}`)

/** The typical adult size, if the breed says it; and one line saying where it comes from. */
export function adultSize(r: BreedRead | null): { size: SizeCategory | null; why: string } {
  if (!r) return { size: null, why: "" }
  if (r.kind === "breed") {
    const b = r.breed
    if (!b.size) return { size: null, why: `${b.name}s vary a lot in size.` }
    const h = b.cm ? `, ${range(b.cm, "cm")} tall` : ""
    return { size: b.size, why: `Typical adult ${b.name}: ${range(b.kg, "kg")}${h}.` }
  }
  if (r.kind === "group" && r.size) {
    const kg: [number, number] = [Math.min(...r.members.map((m) => m.kg[0])), Math.max(...r.members.map((m) => m.kg[1]))]
    return { size: r.size, why: `Typical adult ${r.label.toLowerCase()}s: ${range(kg, "kg")}.` }
  }
  return { size: null, why: "" }
}

/** The breeds a read could be: one breed, a family's members, the options it couldn't pick between. A cross could
    be anything, so it has none. */
function couldBe(r: BreedRead): Breed[] {
  return r.kind === "breed" ? [r.breed] : r.kind === "group" ? r.members : r.kind === "ambiguous" ? r.options : []
}

/** Two breed names, as the owner and a finder (or a photo) gave them, for matching:
    "same" — the same breed (a family it belongs to, or another size of it); "alike" — different breeds that are easily taken for one
    another (LOOKALIKES); "different" — two dog breeds nobody would mix up (a dachshund and a spitz);
    null — can't tell: a breed missing or unknown, a cross, a cat, or animals of different kinds. */
export function compareBreeds(a: string | null | undefined, b: string | null | undefined): "same" | "alike" | "different" | null {
  const ra = recogniseBreed(a)
  const rb = recogniseBreed(b)
  if (!ra || !rb || breedSpecies(ra) !== "dog" || breedSpecies(rb) !== "dog") return null
  const xs = couldBe(ra)
  const ys = couldBe(rb)
  if (!xs.length || !ys.length) return null
  const together = (lists: string[][]) => xs.some((x) => ys.some((y) => lists.some((l) => l.includes(x.id) && l.includes(y.id))))
  if (xs.some((x) => ys.includes(x)) || together(VARIETIES)) return "same"
  const alike = together(LOOKALIKES)
  return alike ? "alike" : "different"
}

/** Facts for the language model, so it never contradicts the knowledge base. Empty when no breed is named. */
export function breedFacts(text: string): string {
  const r = recogniseBreed(text)
  if (!r) return ""
  const typical = "These are typical for the breed, not facts about this pet; the report marks them for the owner to check."
  switch (r.kind) {
    case "breed": {
      const b = r.breed
      const s = adultSize(r)
      return s.size
        ? `Breed facts from buddy's breed list (use these, don't guess): ${b.name} is a ${b.species} breed; adults are usually ${s.size.toLowerCase()} (${range(b.kg, "kg")}${b.cm ? `, ${range(b.cm, "cm")} at the shoulder` : ""}). ${typical}`
        : `Breed facts from buddy's breed list: ${b.name} is a ${b.species} cross whose size varies a lot, so the owner should say how big their pet is.`
    }
    case "group":
      return r.size
        ? `Breed facts from buddy's breed list: "${r.label}" covers ${r.members.map((m) => m.name).join(", ")}; all are usually ${r.size.toLowerCase()} as adults. ${typical}`
        : `Breed facts from buddy's breed list: "${r.label}" covers breeds of different sizes (${r.members.map((m) => `${m.name}: ${m.size?.toLowerCase()}`).join(", ")}), so the size can't be told from the breed — the owner should say how big their pet is.`
    case "mixed":
      return `Breed facts from buddy's breed list: this is a mixed breed${r.parents.length ? ` (${r.parents.map((p) => p.name).join(" and ")})` : ""}; mixed breeds vary in size, so the owner should say how big their pet is.`
    case "ambiguous":
      return `Breed facts from buddy's breed list: the message names more than one breed (${r.label}); don't assume which one it is.`
  }
}
