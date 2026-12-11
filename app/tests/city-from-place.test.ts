/* "Last seen" names a place whose town is known: Area / city is filled in as a suggestion (`npm test`). */
import { test } from "node:test"
import assert from "node:assert/strict"
import { field, freshDraft, setField } from "@/lib/ai/story"
import { understandMessage } from "@/lib/report/understand"
import { cityFor } from "@/lib/report/places"

const city = (d: ReturnType<typeof freshDraft>) => field(d, "city")

test("a known park, town or neighbourhood gives its town", () => {
  assert.equal(cityFor("Jamor"), "Oeiras")
  assert.equal(cityFor("Parque do Jamor"), "Oeiras")
  assert.equal(cityFor("Sintra"), "Sintra")
  assert.equal(cityFor("Rua Augusta 10"), null)
})

test("typing the place in the form fills an empty city as a suggestion", () => {
  const d = setField(freshDraft(), "lost", "Jamor")
  assert.equal(city(d).v, "Oeiras")
  assert.equal(city(d).s, "check")
  assert.equal(city(d).inferred, "place")
  // another known place moves the suggestion along; clearing the place takes it back
  assert.equal(city(setField(d, "lost", "Sintra")).v, "Sintra")
  assert.equal(city(setField(d, "lost", "")).v, "")
})

test("a city the owner gave is never replaced", () => {
  const d = setField(setField(freshDraft(), "city", "Lisbon"), "lost", "Jamor")
  assert.equal(city(d).v, "Lisbon")
  assert.equal(city(d).inferred, undefined)
})

test("saying the place to Clue fills the city too", () => {
  const r = understandMessage(freshDraft(), "Jamor", "lost")
  assert.equal(city(r.draft).v, "Oeiras")
  assert.equal(r.conflict, null)
  const s = understandMessage(freshDraft(), "I lost my dog in Jamor park yesterday", null)
  assert.equal(city(s.draft).v, "Oeiras")
})

test("a pin inside a known park or town is shown as that place", async () => {
  const { areaAt } = await import("@/lib/report/places")
  assert.equal(areaAt([38.709, -9.248])?.name, "Jamor Park")
  assert.equal(areaAt([38.8, -9.38])?.name, "Sintra")
  assert.equal(areaAt([40.0, -8.0]), null)
})
