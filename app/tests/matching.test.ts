/* Matching without the AI: two dog breeds nobody mixes up are never offered as the same pet (`npm test`). */
import { test } from "node:test"
import assert from "node:assert/strict"
import { compareBreeds } from "@/lib/breeds/lookup"
import { evaluate, lostOf, type Candidate } from "@/lib/lost-search"
import { findMatches } from "@/lib/lost-pets/query"
import { freshDraft, setField } from "@/lib/ai/story"

test("compareBreeds: same, lookalike, clearly different, can't tell", () => {
  assert.equal(compareBreeds("Dachshund", "Miniature Dachshund"), "same")
  assert.equal(compareBreeds("labrador", "Labrador Retriever"), "same")
  assert.equal(compareBreeds("spitz", "Pomeranian"), "same")
  assert.equal(compareBreeds("шпиц", "Pomeranian"), "same")
  assert.equal(compareBreeds("Labrador", "Golden Retriever"), "alike")
  assert.equal(compareBreeds("Pomeranian", "Chihuahua"), "alike")
  assert.equal(compareBreeds("Husky", "Malamute"), "alike")
  assert.equal(compareBreeds("Dachshund", "Pomeranian"), "different")
  assert.equal(compareBreeds("такса", "шпиц"), "different")
  assert.equal(compareBreeds("Dachshund", "Beagle?"), "different")
  assert.equal(compareBreeds("Dachshund", "Dog"), null, "no breed: can't tell")
  assert.equal(compareBreeds("Dachshund", "spitz"), "different")
  assert.equal(compareBreeds("Labrador", "Chihuahua"), "different")
  assert.equal(compareBreeds("Dachshund", "labrador mix"), null, "a cross could be anything")
  assert.equal(compareBreeds("Dachshund", null), null)
  assert.equal(compareBreeds("Siamese", "Persian"), null, "cats: breeds are a guess")
})

const candidate = (over: Partial<Candidate>): Candidate => ({
  key: "test:1",
  kind: "found",
  species: "dog",
  breed: null,
  colour: "brown",
  colourText: "Reddish brown",
  size: "small",
  sex: null,
  marks: null,
  collar: null,
  chip: null,
  photo: null,
  place: "Estrela",
  ll: [38.7135, -9.16],
  at: Date.now() - 1000,
  description: "",
  now: null,
  reunited: false,
  ...over,
})

function redDachshund() {
  let d = freshDraft()
  d = setField(d, "species", "Dog")
  d = setField(d, "breed", "Dachshund")
  d = setField(d, "colour", "Reddish brown")
  d = setField(d, "size", "Small")
  d = setField(d, "time", "Today")
  return lostOf(d)
}

test("a red dachshund is not matched with a red spitz of the same size", () => {
  const lost = redDachshund()
  const from: [number, number] = [38.7135, -9.16]
  assert.equal(evaluate(lost, candidate({ breed: "Pomeranian" }), from, 3, null), null)
  assert.equal(evaluate(lost, candidate({ breed: null, description: "Small fluffy ginger spitz" }), from, 3, null), null, "the breed in the description counts")
})

test("…but a red dachshund still matches a red dachshund, and a dog of no stated breed", () => {
  const lost = redDachshund()
  const from: [number, number] = [38.7135, -9.16]
  const same = evaluate(lost, candidate({ breed: "Dachshund" }), from, 3, null)
  assert.ok(same)
  assert.ok(same.reasons.some((r) => /same breed/i.test(r)))
  assert.ok(evaluate(lost, candidate({ breed: null }), from, 3, null), "no breed in the report: colour and size decide")
})

test("lookalike breeds stay a difference, not an exclusion", () => {
  let d = freshDraft()
  d = setField(d, "species", "Dog")
  d = setField(d, "breed", "Labrador")
  d = setField(d, "colour", "Cream")
  d = setField(d, "size", "Large")
  const e = evaluate(lostOf(d), candidate({ breed: "Golden Retriever", colour: "cream", colourText: "Cream", size: "large" }), [38.7135, -9.16], 3, null)
  assert.ok(e)
  assert.ok(e.differences.some((x) => /Breed/.test(x)))
})

test("very alike photos still override a breed guess (photo models get breeds wrong too)", () => {
  const e = evaluate(redDachshund(), candidate({ breed: "Pomeranian", photo: "x" }), [38.7135, -9.16], 3, 0.9)
  assert.ok(e)
})

test("the matches API drops a clearly different breed", () => {
  const q = { species: "dog", colour: "ginger", size: "small", area: "Estrela", lost: "3 days ago" }
  const all = findMatches(q)
  const spitz = findMatches({ ...q, breed: "Pomeranian" })
  const dachshund = findMatches({ ...q, breed: "Dachshund" })
  const dachshunds = all.matches.filter((m) => /dachshund/i.test(`${m.report.breed} ${m.report.description}`)).length
  assert.ok(dachshunds > 0, "the demo data has ginger dachshunds near Estrela")
  assert.equal(spitz.matches.filter((m) => /dachshund/i.test(`${m.report.breed} ${m.report.description}`)).length, 0)
  const kept = dachshund.matches.map((m) => m.report.breed)
  assert.ok(kept.filter((b) => b === "Dachshund").length === dachshunds, "every dachshund stays")
  assert.ok(!kept.includes("Welsh Corgi") && !kept.includes("Labrador Retriever"), "other breeds go")
})
