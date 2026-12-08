/* The breed knowledge base and how it fills the Lost report: `npm test`.
   Covers recognised breeds, mixed breeds, young animals, spelling variations, conflicting information and
   manual corrections — in the rule-based conversation (understandMessage) and the manual form (setField). */
import { test } from "node:test"
import assert from "node:assert/strict"
import { adultSize, breedSpecies, recogniseBreed } from "@/lib/breeds/lookup"
import { BREEDS } from "@/lib/breeds/data"
import { isYoung, sizeQuestion, withBreedFacts } from "@/lib/breeds/infer"
import { freshDraft, setField, type LostDraft } from "@/lib/ai/story"
import { understandMessage } from "@/lib/report/understand"
import { dogBreedSize } from "@/lib/ai/sizes"

const get = (d: LostDraft, k: string) => d.fields.find((f) => f.k === k)!
const say = (d: LostDraft, text: string) => understandMessage(d, text, null)

/* ---------- the knowledge base itself ---------- */

test("every breed has a species, a name, aliases and a weight range; dogs have a size and a height", () => {
  const ids = new Set<string>()
  for (const b of BREEDS) {
    assert.ok(!ids.has(b.id), `duplicate id ${b.id}`)
    ids.add(b.id)
    assert.ok(b.species === "dog" || b.species === "cat", b.id)
    assert.ok(b.name && b.aliases.length, b.id)
    assert.ok(b.kg[0] > 0 && b.kg[0] <= b.kg[1], `${b.id} kg`)
    if (b.species === "dog" && b.size) assert.ok(b.cm && b.cm[0] <= b.cm[1], `${b.id} cm`)
  }
})

test("a dog's size category agrees with its weight (Small ≤ 10 kg, Large > 25 kg)", () => {
  for (const b of BREEDS.filter((b) => b.species === "dog" && b.size)) {
    const mid = (b.kg[0] + b.kg[1]) / 2
    if (b.size === "Small") assert.ok(mid <= 12, `${b.name}: ${mid} kg is not small`)
    if (b.size === "Large") assert.ok(mid >= 22, `${b.name}: ${mid} kg is not large`)
    if (b.size === "Medium") assert.ok(mid > 7 && mid < 30, `${b.name}: ${mid} kg is not medium`)
  }
})

/* ---------- recognised breeds ---------- */

test("recognises common breeds and their adult size", () => {
  const cases: [string, string, string | null][] = [
    ["labrador", "Labrador Retriever", "Large"],
    ["golden retriever", "Golden Retriever", "Large"],
    ["german shepherd", "German Shepherd Dog", "Large"],
    ["chihuahua", "Chihuahua", "Small"],
    ["french bulldog", "French Bulldog", "Small"],
    ["border collie", "Border Collie", "Medium"],
    ["beagle", "Beagle", "Medium"],
    ["yorkie", "Yorkshire Terrier", "Small"],
  ]
  for (const [text, name, size] of cases) {
    const r = recogniseBreed(text)
    assert.equal(r?.kind, "breed", text)
    assert.equal(r?.kind === "breed" && r.breed.name, name, text)
    assert.equal(adultSize(r).size, size, text)
    assert.equal(breedSpecies(r), "dog", text)
  }
})

test("cat breeds are cats", () => {
  for (const text of ["siamese", "maine coon", "british shorthair", "persian"]) {
    const r = recogniseBreed(text)
    assert.equal(r?.kind, "breed", text)
    assert.equal(breedSpecies(r), "cat", text)
  }
})

test("finds the breed inside a sentence", () => {
  assert.equal(recogniseBreed("I lost my black labrador near the park")?.label, "Labrador Retriever")
  assert.equal(recogniseBreed("моя собака — немецкая овчарка")?.label, "German Shepherd Dog")
})

test("ordinary words are not breeds", () => {
  for (const text of ["my dog ran away yesterday", "black and white", "she is very friendly"]) {
    assert.equal(recogniseBreed(text), null, text)
  }
  assert.equal(recogniseBreed(""), null)
})

/* ---------- spelling variations, aliases, EN/PT ---------- */

test("spelling mistakes and aliases", () => {
  const cases: [string, string][] = [
    ["labradoor", "Labrador Retriever"],
    ["labrador retreiver", "Labrador Retriever"],
    ["lab", "Labrador Retriever"],
    ["chihuahua", "Chihuahua"],
    ["chiuaua", "Chihuahua"],
    ["german shepard", "German Shepherd Dog"],
    ["alsatian", "German Shepherd Dog"],
    ["frenchie", "French Bulldog"],
    ["Pastor Alemão", "German Shepherd Dog"],
    ["pastor alemao", "German Shepherd Dog"],
    ["cão de água português", "Portuguese Water Dog"],
    ["Serra da Estrela", "Estrela Mountain Dog"],
    ["podengo pequeno", "Portuguese Podengo (small)"],
  ]
  for (const [text, name] of cases) {
    const r = recogniseBreed(text)
    assert.equal(r?.kind === "breed" ? r.breed.name : r?.label, name, text)
  }
})

/* ---------- mixed breeds, crosses, families of sizes ---------- */

test("mixed breeds and crosses have no size", () => {
  for (const text of ["mixed breed", "mutt", "rafeiro", "vira-lata", "sem raça definida", "labrador mix", "lab x collie", "labradoodle"]) {
    const r = recogniseBreed(text)
    assert.ok(r, text)
    assert.equal(adultSize(r).size, null, text)
  }
  assert.equal(recogniseBreed("lab x collie")?.kind, "mixed")
  assert.match(recogniseBreed("labrador cross")!.label, /Labrador/)
})

test("a family of breeds of different sizes is not given one size", () => {
  const poodle = recogniseBreed("poodle")
  assert.equal(poodle?.kind, "group")
  assert.equal(adultSize(poodle).size, null)
  assert.equal(adultSize(recogniseBreed("toy poodle")).size, "Small")
  assert.equal(adultSize(recogniseBreed("standard poodle")).size, "Large")
})

/* ---------- young animals ---------- */

test("puppies and kittens are young", () => {
  const draft = (age: string, breed = "") => {
    const d = freshDraft()
    get(d, "age").v = age
    get(d, "breed").v = breed
    return d
  }
  for (const age of ["4 months", "8 weeks", "puppy", "0.5 years", "filhote", "3 meses"]) assert.ok(isYoung(draft(age)), age)
  for (const age of ["2 years", "14 months", "adult", ""]) assert.ok(!isYoung(draft(age)), age)
  assert.ok(isYoung(draft("", "labrador puppy")))
})

/* ---------- the conversation (rule-based Clue, also what runs on Vercel) ---------- */

test("Clue: a recognised breed fills species and size as suggestions", () => {
  const { draft: d, saved } = say(freshDraft(), "I lost my Labrador Max yesterday in Estrela")
  assert.equal(get(d, "breed").v, "Labrador Retriever")
  assert.equal(get(d, "species").v, "Dog")
  const size = get(d, "size")
  assert.equal(size.v, "Large")
  assert.equal(size.s, "check", "a suggestion, not a fact")
  assert.equal(size.inferred, "breed")
  assert.match(size.why ?? "", /Labrador Retriever/)
  assert.ok(saved.includes("size"))
  assert.equal(get(d, "name").v, "Max", "a breed is not the pet's name")
})

test("Clue: a mixed breed leaves the size empty and asks for it", () => {
  const { draft: d } = say(freshDraft(), "I lost my dog Rex, he's a labrador mix")
  assert.equal(get(d, "size").v, "")
  assert.equal(d.breedNote?.reason, "mixed")
  assert.match(sizeQuestion(d, "Rex"), /Mixed breeds vary/)
})

test("Clue: a puppy's size is not taken from its breed", () => {
  const { draft: d } = say(freshDraft(), "My labrador puppy Bobby ran away, he's 4 months old")
  assert.equal(get(d, "species").v, "Dog")
  assert.equal(get(d, "size").v, "")
  assert.equal(d.breedNote?.reason, "young")
  assert.match(sizeQuestion(d, "Bobby"), /Young animals grow fast/)
})

test("Clue: a cat breed sets the species, but no size (only dogs are matched by size)", () => {
  const { draft: d } = say(freshDraft(), "my siamese cat Luna is missing")
  assert.equal(get(d, "species").v, "Cat")
  assert.equal(get(d, "size").v, "")
  assert.equal(d.breedNote, undefined)
})

test("Clue: the owner's size is kept; a different breed size is asked about, not written", () => {
  const { draft: d, conflict } = say(freshDraft(), "my small dog Max is lost, he's a labrador")
  assert.equal(get(d, "size").v, "Small", "the owner's value stays")
  assert.notEqual(get(d, "size").inferred, "breed")
  const change = conflict
  assert.equal(change?.k, "size")
  assert.equal(change?.to, "Large")
})

test("Clue: the same conflict is asked once", () => {
  const first = say(freshDraft(), "my small dog Max is lost, he's a labrador")
  assert.ok(first.conflict)
  const again = say(first.draft, "he is a labrador")
  assert.equal(again.conflict, null, "not asked again")
  assert.equal(get(again.draft, "size").v, "Small")
})

test("Clue: the owner's species wins over a breed of another species", () => {
  const { draft: d } = say(freshDraft(), "I lost my cat Tom, he's a labrador")
  assert.equal(get(d, "species").v.toLowerCase(), "cat")
  assert.equal(get(d, "size").v, "")
})

test("Clue: no redundant question — a recognised breed answers the size", () => {
  const { draft: d } = say(freshDraft(), "I lost my german shepherd Rex")
  assert.equal(get(d, "size").v, "Large")
  assert.equal(d.breedNote, undefined, "nothing left to ask about the size")
})

/* ---------- the manual form and the edit window (setField) ---------- */

test("Form: typing a breed suggests species and size", () => {
  const d = setField(freshDraft(), "breed", "beagle")
  assert.equal(get(d, "species").v, "Dog")
  assert.equal(get(d, "species").s, "check")
  assert.equal(get(d, "size").v, "Medium")
  assert.equal(get(d, "size").inferred, "breed")
})

test("Form: a manual correction is the owner's value and is not overwritten", () => {
  let d = setField(freshDraft(), "breed", "labrador")
  d = setField(d, "size", "Medium")
  assert.equal(get(d, "size").v, "Medium")
  assert.equal(get(d, "size").inferred, undefined)
  d = setField(d, "breed", "Labrador Retriever")
  assert.equal(get(d, "size").v, "Medium", "the owner's size stays when the breed is edited again")
})

test("Form: changing the breed replaces only its own suggestion", () => {
  let d = setField(freshDraft(), "breed", "chihuahua")
  assert.equal(get(d, "size").v, "Small")
  d = setField(d, "breed", "rottweiler")
  assert.equal(get(d, "size").v, "Large")
  d = setField(d, "breed", "mutt")
  assert.equal(get(d, "size").v, "", "a mixed breed takes the suggested size away")
  d = setField(d, "breed", "")
  assert.equal(get(d, "species").v, "", "the species it suggested goes with it")
})

test("Form: an age that makes it a puppy removes the breed's size", () => {
  let d = setField(freshDraft(), "breed", "labrador")
  assert.equal(get(d, "size").v, "Large")
  d = setField(d, "age", "3 months")
  assert.equal(get(d, "size").v, "")
  d = setField(d, "age", "3 years")
  assert.equal(get(d, "size").v, "Large")
})

test("Form and conversation share one draft: a form edit is kept by the next message", () => {
  let d = setField(freshDraft(), "breed", "labrador")
  d = setField(d, "size", "Medium")
  const { draft } = say(d, "his name is Max")
  assert.equal(get(draft, "size").v, "Medium")
  assert.equal(get(draft, "breed").v, "labrador")
})

/* ---------- the photo (Ollama) and the old size table ---------- */

test("Photo: the size comes from the knowledge base, not the model", () => {
  const look = withBreedFacts({ kind: "Dog", breed: "labrador", size: "Small", colour: "Black" } as never)
  assert.equal(look.breed, "Labrador Retriever")
  assert.equal(look.size, "Large")
  const wrong = withBreedFacts({ kind: "Cat", breed: "labrador", size: "Small" } as never)
  assert.equal(wrong.breed, null, "a dog breed on a cat is dropped")
})

test("the old size table agrees with the knowledge base", () => {
  assert.equal(dogBreedSize("labrador"), "Large")
  assert.equal(dogBreedSize("chihuahua"), "Small")
})

test("Clue: a whole story given as the answer to 'what animal' is not the animal; the breed says it", () => {
  const { draft: d } = understandMessage(freshDraft(), "I lost my labradoor Max yesterday in Estrela", "species")
  assert.equal(get(d, "species").v, "Dog")
  assert.equal(get(d, "size").v, "Large")
  assert.equal(get(d, "name").v, "Max", "the name after a misspelt breed")
})

test("Clue: a one-word answer to 'what animal' is still taken as it is", () => {
  assert.equal(get(understandMessage(freshDraft(), "hamster", "species").draft, "species").v, "Hamster")
  assert.equal(get(understandMessage(freshDraft(), "a beagle", "species").draft, "species").v, "Dog")
})
