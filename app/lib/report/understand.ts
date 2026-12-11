/* One message → report fields (spec §8 "Non-linear Information Capture", §10 "Confirmation Before Overwriting").
   Breeds come from the shared knowledge base (lib/breeds): the breed fills the species and the usual adult size
   as ✧ suggestions, and a size the owner gave that the breed contradicts is asked about, never replaced.
   Wraps the prototype's story parser (lib/ai/engine.js via parseInto) and adds the fields the AI-assisted report
   needs: breed/type, size, colour, coat, sex, age, collar, character, email and phone.
   A value the user already gave is never replaced here: it comes back as a `conflict` for Clue to confirm. */

import { parseWhen, type FieldKey } from "@/lib/ai/engine"
import { cap, field, fillCity, parseInto, type LostDraft, type PendingChange } from "@/lib/ai/story"
import { toColour, toSize, toSpecies } from "@/lib/lost-pets/query"
import { areaIn } from "@/lib/report/places"
import { applyBreed } from "@/lib/breeds/infer"
import { BREED_NAMES, breedSpecies, isBreedWord, recogniseBreed } from "@/lib/breeds/lookup"

const COATS: [string, RegExp][] = [
  ["Curly", /curly|wavy|кудряв|кучеряв|вьющ|encaracolad/i],
  ["Wiry", /wiry|rough coat|жестк\w* шерст|жёстк\w* шерст/i],
  ["Long, fluffy", /fluffy|пушист|peludo|felpudo/i],
  ["Long", /long[- ]?hair|long coat|long fur|длинн\w* шерст|длинношерст|pelo longo/i],
  ["Short, smooth", /smooth|гладк|гладкошерст/i],
  ["Short", /short[- ]?hair|short coat|short fur|коротк\w* шерст|короткошерст|pelo curto/i],
  ["Hairless", /hairless|бесшерст|sem pelo/i],
]
const SEX: [string, RegExp][] = [
  ["Male", /\b(male|boy)\b|мальчик|кобел|самец|\bmacho\b/i],
  ["Female", /\b(female|girl)\b|девочк|самк|сучк|f[êe]mea/i],
]
const CHARACTER = /afraid|scared|shy|friendly|calm|playful|nervous|anxious|aggressive|bites|gentle|timid|боит|пуглив|ласков|дружелюб|спокойн|игрив|нервн|агрессив|кусается|tímid|timid|medo|meigo/i
const MARKING = /patch|spot|mark|socks|tip|stripe|пятн|носоч|кончик|полоск|mancha/i
const COLLAR = /collar|harness|tag|ошейник|шлейк|жетон|адресник|coleira/i
const EMAIL = /[\w.+-]+@[\w-]+\.[\w.-]+/
const PHONE = /\+?\d[\d\s().-]{7,}\d/
const UNSURE = /^\s*(i\s+)?(don'?t|do not)\s+know|^\s*not sure|^\s*no idea|^\s*не\s+знаю|^\s*не\s+помню|^\s*без понятия|^\s*не уверен|^\s*n[ãa]o sei/i

/** Keys the old story parser understands as "the question being answered". */
const ENGINE_KEYS = new Set<FieldKey>(["species", "name", "time", "city", "lost", "traits", "chip"])

export type Understood = {
  draft: LostDraft
  /** Fields that got a value from this message. */
  saved: FieldKey[]
  /** A different value for a field the user had already filled — needs their confirmation. */
  conflict: PendingChange | null
  /** "I don't know" for the asked field: accepted as is. */
  unsure: boolean
}

const clauses = (t: string) =>
  t
    .split(/[.;!?\n]+|,\s*|\s+(?:and|и|e)\s+(?=(?:he|she|it|his|her|он|она|у него|у неё|у нее|is|has|ele|ela)\b)/i)
    .map((s) => s.trim())
    .filter(Boolean)

/* The colour as the owner describes it — any mix, markings or shades are kept as said, not cut down to one word:
   "black and white", "brown, white and black spots", "white with a few black spots on her back", "tortoiseshell".
   toColour (the search) still reads the main colour from it. */
const SHADE = String.raw`(?:light|dark|pale|deep|bright)(?:er)?`
const TONE = String.raw`(?:(?:${SHADE}|mostly|mainly|partly)[-\s]+)?(?:black|white|brown|ginger|orange|gold(?:en)?|red(?:dish)?|cream|fawn|beige|yellow(?:ish)?|gr[ae]y(?:ish)?|silver|tabby|tan|chocolate|tortoiseshell|tortie|calico|(?:tri|bi)-?colou?r(?:ed)?|multi-?colou?r(?:ed)?|brindle|merle|sable|liver|apricot|blue|green|sandy|chestnut|caramel|honey|rust|charcoal|smoky|blonde?|wheaten|lilac|spotted|striped|speckled|piebald|patchy|${SHADE})\b`
const MARKS = String.raw`(?:spots?|patch(?:es)?|stripes?|markings?|marks?|socks|paws|feet|chest|tips?|face|tail|ears?|belly|legs?|nose|muzzle|mask|bib|blaze)\b`
const FEW = String.raw`(?:(?:a|some|a\s+few|few|small|little|tiny|big|large|lots\s+of)\s+)?`
const WHERE = String.raw`(?:\s+(?:on|around)\s+(?:her|his|its|the)\s+(?:back|chest|face|head|tail|belly|legs?|paws|side|neck|ears?|nose))?`
const COLOUR_RUN = new RegExp(
  String.raw`\b${TONE}(?:[-\s]+(?:${TONE}|${MARKS}))*(?:\s*(?:,|and|&|with|-|\/|or|plus)\s*${FEW}${TONE}(?:[-\s]+(?:${TONE}|${MARKS}))*)*${WHERE}`,
  "gi"
)
/** a collar's, the eyes' or a breed's colour is not the coat's: "with a red collar", "blue eyes" */
const NOT_COAT = /\b(?:(?:with|wearing|has|in)\s+)?(?:(?:a|an|the|her|his|its)\s+)?(?:[\p{L}-]+\s+){0,2}(?:collar|harness|tag|lead|leash|bandana|jumper|coat\s+on)\b|\b(?:[\p{L}-]+\s+){1,2}eyes?\b/giu
const LEAD = /^(?:(?:it|he|she|they)(?:'s|’s| is| was|'re|’re| are| were)|(?:my|our|the|his|her)\s+\w+(?:'s|’s| is| was)?|(?:the\s+)?colou?rs?(?:\s+(?:is|are))?:?|(?:it|he|she)\s+has(?:\s+a)?|kind of|sort of)\s+/i
/** The colour said in a reply: a short answer when Clue asked for the colour, else the longest colour phrase. */
function colourPhrase(raw: string, asked: FieldKey | null): string | null {
  const text = raw.replace(NOT_COAT, " ").replace(/\s+/g, " ").trim()
  // a short answer to "what colour?" is the colour, whatever words it uses ("kind of mousy", "sandy with dark ears");
  // a longer story told instead is read like any other message
  if (asked === "colour") {
    let t = text.replace(/[.!]+$/, "")
    for (let i = 0; i < 3; i++) t = t.replace(LEAD, "")
    if (t && t.split(/\s+/).length <= 10) return cap(t)
  }
  const runs = [...text.matchAll(COLOUR_RUN)]
    .filter((m) => {
      // "golden retriever", "white shepherd": the breed's name, not a colour
      const next = text.slice(m.index! + m[0].length).match(/^\s+([\p{L}-]+)/u)?.[1]
      const breed = next ? recogniseBreed(`${m[0]} ${next}`)?.label.toLowerCase() : null
      return !(breed && breed.includes(m[0].toLowerCase()))
    })
    .map((m) => m[0].trim())
    // a shade alone ("light", "dark") says nothing
    .filter((r) => !new RegExp(String.raw`^${SHADE}$`, "i").test(r))
  const best = runs.sort((a, b) => b.length - a.length)[0]
  return best ? cap(best.toLowerCase()) : null
}

/** Words that only say how big or what colour the animal is (or what breed) — fields of their own, not marks. */
const LOOK_WORD =
  /^(he|she|it|he's|she's|it's|is|was|has|a|an|the|very|quite|really|pretty|rather|and|or|with|of|my|our|dog|cat|puppy|kitten|pup|pet|size|sized|coat|fur|hair|colou?r|colou?red|small|tiny|little|medium|mid|large|big|huge|black|white|brown|grey|gray|golden|ginger|red|reddish|cream|tan|beige|orange|dark|light|он|она|оно|был|была|очень|довольно|и|собака|пёс|пес|кот|кошка|щенок|котёнок|котенок|маленьк\S*|небольш\S*|средн\S*|больш\S*|крупн\S*|рыж\S*|ч[её]рн\S*|бел\S*|коричнев\S*|сер\S*|золотист\S*|бежев\S*|ele|ela|é|pequen\S*|médi\S*|medi\S*|grande|castanh\S*|pret\S*|branc\S*)$/i
const plainLook = (phrase: string) => {
  const words = phrase.toLowerCase().replace(/[’']/g, "'").split(/[\s-]+/).filter(Boolean)
  return words.length > 0 && words.every((w) => LOOK_WORD.test(w) || isBreedWord(w))
}

/** Reads `text` into a copy of the draft. `asked` is the field Clue is asking about, if any. */
export function understandMessage(before: LostDraft, text: string, asked: FieldKey | null): Understood {
  const raw = text.trim()
  // the old parser treats an unmatched reply as "special marks" when nothing is asked — always pass a question
  const { draft: d } = parseInto(before, raw, { merge: true, asked: asked && ENGINE_KEYS.has(asked) ? asked : "species" })
  const F = (k: FieldKey) => field(d, k)
  // the old parser files any phrase with a size or colour word as "special marks" ("He is small", "she's brown");
  // size, colour and breed have their own fields (read below), so keep only real marks there
  {
    const was = field(before, "traits")
    const t = F("traits")
    if (t.v !== was.v) {
      const added = was.v && t.v.startsWith(was.v) ? t.v.slice(was.v.length) : t.v
      const kept = added
        .split(/[.;!?]+\s*|,\s*/)
        .map((x) => x.trim())
        .filter((x) => x && !plainLook(x))
      if (!kept.length) Object.assign(t, structuredClone(was))
      else if (kept.join(", ") !== added.trim()) t.v = was.v ? `${was.v}, ${kept.join(", ")}` : cap(kept.join(", "))
    }
  }
  const set = (k: FieldKey, v: string | null) => {
    if (v && !F(k).v) Object.assign(F(k), { v, s: "ok" })
    else if (v && F(k).v && F(k).v.toLowerCase() !== v.toLowerCase()) Object.assign(F(k), { v, s: "ok" }) // conflict check below
    else if (v && F(k).inferred) Object.assign(F(k), { s: "ok" }) // the owner says the same as the suggestion: confirmed
    if (v) {
      delete F(k).inferred // said by the owner: theirs, not a suggestion
      delete F(k).why
      F(k).fromPhoto = false
    }
  }

  // a reply that only describes the animal ("Black and white", "small, brown") is not a place, even when Clue had
  // just asked about the spot: the old parser files any reply to that question as the place
  const onlyLook = plainLook(raw.replace(/[.,!;]+/g, " "))
  // …and a reply that only says when ("Yesterday", "this morning", "2 days ago") is not a place either
  const onlyWhen =
    !onlyLook && !!parseWhen(raw) && !areaIn(raw) && raw.split(/\s+/).length <= 5 && !/\b(in|at|near|by|on|from|street|park|rua|avenida)\b/i.test(raw)
  if (onlyLook || onlyWhen) {
    for (const k of ["lost", "city"] as FieldKey[]) if (F(k).v !== field(before, k).v) Object.assign(F(k), structuredClone(field(before, k)))
    d.saidPlace = before.saidPlace
  }

  // the old parser files a collar under "microchip / collar": move it
  const chip = F("chip")
  if (chip.v && chip.v !== field(before, "chip").v && COLLAR.test(chip.v) && !/chip|чип/i.test(chip.v)) {
    set("collar", cap(chip.v))
    Object.assign(chip, { ...field(before, "chip") })
  }

  // the old parser guesses the animal from a breed word ("labrador" → dog); the owner's own word for it wins
  // ("my cat Tom, he's a labrador": a cat — the breed then can't be right, and lib/breeds/infer drops its size)
  const spF = F("species")
  const said = toSpecies(raw)
  if (said && said !== "other" && spF.v !== field(before, "species").v && spF.v.toLowerCase() !== said) {
    Object.assign(spF, { v: cap(said), s: "ok" })
    d.species = said
  }

  // the old parser reads "I lost my Labrador" as a pet called Labrador: a breed is not a name
  const nameF = F("name")
  if (nameF.v && nameF.v !== field(before, "name").v && isBreedWord(nameF.v)) {
    Object.assign(nameF, { ...field(before, "name") })
    d.pet = before.pet
  }

  // a name right after the animal or breed: "my black Labrador Max", "моя кошка Мурка"
  if (!F("name").v) {
    // …and a breed with a typo ("my labradoor Max")
    const typed = (raw.match(/[\p{L}-]{4,}/gu) ?? []).filter((w) => !!recogniseBreed(w))
    const words = ["dog", "cat", "puppy", "kitten", "pup", "собака", "собаку", "кошка", "кошку", "кот", "кота", "пёс", "пса", "щенок", "щенка", "cão", "cadela", "gato", "gata", ...BREED_NAMES, ...typed]
    const re = new RegExp(`(?:${words.map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|")})\\s+([A-ZА-ЯЁ][a-zа-яё]{1,})`, "i")
    const m = raw.match(re)
    const STOP = /^(yesterday|today|tonight|this|last|in|at|near|on|and|with|who|that|вчера|сегодня|в|у|и|около|возле|ontem|hoje)$/i
    if (m && /^[A-ZА-ЯЁ]/.test(m[1]) && !STOP.test(m[1]) && !isBreedWord(m[1])) {
      Object.assign(F("name"), { v: m[1], s: "ok" })
      d.pet = m[1]
    }
  }

  const unsure = UNSURE.test(raw)
  // a known area the story parser has no pattern for: "in Alfama", "in Sintra", "в Синтре"
  if (!unsure && !F("lost").v) {
    const area = areaIn(raw)
    if (area) {
      Object.assign(F("lost"), { v: area.name, s: "ok" })
      d.saidPlace = area.name
    }
  }
  if (!unsure) {
    set("breed", recogniseBreed(raw)?.label ?? null)
    set("size", (() => {
      // "puppy" / "kitten" say its age, not its size (lib/lost-pets/query reads them as small)
      const s = toSize(raw.replace(/\b(puppy|pup|kitten)\b|щен\S*|кот[её]н\S*|filhot\S*|cachorrinh\S*/gi, " "))
      return s ? cap(s) : null
    })())
    // the main colour — not a collar's or a marking's ("red collar", "white patch on the chest")
    const colourClause = clauses(raw).find((c) => toColour(c) && !COLLAR.test(c) && !MARKING.test(c))
    const mix = colourPhrase(raw, asked)
    set("colour", mix ?? (colourClause ? cap(toColour(colourClause)!) : null))
    set("coat", COATS.find(([, re]) => re.test(raw))?.[0] ?? null)
    set("sex", SEX.find(([, re]) => re.test(raw))?.[0] ?? null)
    const age = raw.match(/(\d+(?:[.,]\d)?)\s*(years?|yrs?|y\.?o\.?|год[а]?|лет|anos?)/i)
    const months = raw.match(/(\d+)\s*(months?|мес\w*|meses?)/i)
    set("age", age ? `${age[1]} years` : months ? `${months[1]} months` : /\b(puppy|kitten)\b|щен|котён|котен|filhot|cachorrinh/i.test(raw) ? "Young" : /\bsenior\b|\bold\b|пожил|стар/i.test(raw) ? "Senior" : null)
    set("email", raw.match(EMAIL)?.[0] ?? null)
    const phone = raw.replace(EMAIL, "").match(PHONE)?.[0]
    if (phone && phone.replace(/\D/g, "").length >= 9) set("contact", phone.trim())
    const collar = clauses(raw).find((c) => COLLAR.test(c))
    if (collar && !F("collar").v) set("collar", cap(collar.replace(/^(he|she|it)('s| is| has)?\s+(wearing|got)?\s*(a|an)?\s*/i, "").replace(/^(with|wearing)\s+(a|an)\s+/i, "")))
    // character ("afraid of strangers") joins the special marks — adding, not replacing
    const character = clauses(raw).filter((c) => CHARACTER.test(c) && !F("traits").v.toLowerCase().includes(c.toLowerCase()))
    if (character.length) {
      const add = character.map((c) => c.replace(/^(he|she|it)('s| is)\s+/i, "")).join(", ")
      Object.assign(F("traits"), { v: F("traits").v ? `${F("traits").v}, ${add}` : cap(add), s: "ok" })
    }
  }

  // a reply that tells other things ("my email is …, he has a red collar") and names no place is not the place,
  // even when Clue had just asked about the spot
  const toldOther = d.fields.some((f) => f.k !== asked && f.k !== "lost" && f.k !== "city" && f.v !== field(before, f.k).v)
  const placeWords = !!areaIn(raw) || /\b(in|at|near|by|on|from|street|road|park|square|garden|rua|avenida|praça|largo|travessa|beco)\b/i.test(raw.replace(EMAIL, " "))
  if (toldOther && !placeWords) {
    for (const k of ["lost", "city"] as FieldKey[]) if (F(k).v !== field(before, k).v) Object.assign(F(k), structuredClone(field(before, k)))
    d.saidPlace = before.saidPlace
  }

  // a direct answer to the question, when nothing above recognised it ("Luna", "Jamor Park", "about 3 years") —
  // never a whole message that told other things
  if (asked && !unsure && F(asked).v === field(before, asked).v && !(toldOther && asked !== "species")) {
    if (asked === "time") {
      if (!parseWhen(raw)) Object.assign(F("time"), { v: cap(raw), s: "ok", chip: null, date: null, part: null, exact: null })
    } else if (asked === "species") {
      const sp = toSpecies(raw)
      // a breed says the animal (lib/breeds/infer fills it below as a ✧ suggestion); a whole story that told
      // other things ("I lost my labradoor Max yesterday…") is not the name of an animal
      const toldMore = d.fields.some((f) => f.k !== "species" && f.v !== field(before, f.k).v)
      if (sp || (!breedSpecies(recogniseBreed(raw)) && !toldMore)) {
        Object.assign(F("species"), { v: sp ? cap(sp) : cap(raw), s: "ok" })
        d.species = (sp ?? raw).toLowerCase()
      }
    } else if (asked === "size") {
      const s = toSize(raw)
      if (s) set("size", cap(s))
    } else if (asked === "colour") {
      set("colour", colourPhrase(raw, "colour") ?? cap(toColour(raw) ?? raw))
    } else if (asked !== "traits" && !((onlyLook || onlyWhen) && (asked === "lost" || asked === "city"))) {
      Object.assign(F(asked), { v: cap(raw.replace(/[.!]+$/, "")), s: "ok" })
      if (asked === "name") d.pet = F("name").v
      if (asked === "lost") d.saidPlace = F("lost").v
    }
  }
  if (asked && unsure) Object.assign(F(asked), { v: "Not sure", s: "ok" })

  // the town of a place Clue knows ("Jamor" → Oeiras) fills an empty Area / city as a ✧ suggestion
  fillCity(d)

  // what changed — and what would overwrite a value the user had given (spec §10)
  const saved: FieldKey[] = []
  let conflict: PendingChange | null = null
  for (const f of d.fields) {
    const old = field(before, f.k)
    if (f.v === old.v) {
      // the same value, now said by the owner: the ✧ suggestion becomes theirs
      if (old.inferred && !f.inferred) saved.push(f.k)
      continue
    }
    const additive = (f.k === "traits" || f.k === "collar") && !!old.v && f.v.startsWith(old.v)
    // a ✧ suggestion (from the breed, the photo or the place) is replaced without asking
    const replaceable = !old.v || old.fromPhoto || !!old.inferred || old.v === "Not sure" || additive
    if (replaceable) saved.push(f.k)
    else {
      if (!conflict) conflict = { k: f.k, from: old.v, to: f.v }
      Object.assign(f, structuredClone(old)) // keep the saved value until the user says yes
      if (f.k === "name") d.pet = old.v
      if (f.k === "species") d.species = old.v.toLowerCase() || null
    }
  }
  // the breed knowledge base: species and usual adult size as ✧ suggestions (or taken back: mixed, a puppy…)
  const breed = applyBreed(d)
  for (const k of ["species", "size"] as FieldKey[]) {
    if (F(k).inferred && F(k).v !== field(before, k).v && !saved.includes(k)) saved.push(k)
  }
  if (!conflict && breed.conflict && !d.breedAsked?.includes(breed.conflict.key)) {
    const { key, ...change } = breed.conflict
    conflict = change
    d.breedAsked = [...(d.breedAsked ?? []), key]
  }
  return { draft: d, saved, conflict, unsure: unsure && !!asked }
}
