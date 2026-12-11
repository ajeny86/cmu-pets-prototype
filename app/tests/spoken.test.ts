/* What the microphone hears, written as people type it (lib/spoken.ts): `npm test`. */
import { test } from "node:test"
import assert from "node:assert/strict"
import { spokenToWritten as w } from "@/lib/spoken"

test("numbers said in words are written as digits", () => {
  assert.equal(w("I lost two dogs"), "I lost 2 dogs")
  assert.equal(w("she is twenty five years old"), "she is 25 years old")
  assert.equal(w("twenty-one"), "21")
  assert.equal(w("one hundred and five metres"), "105 metres")
  assert.equal(w("three thousand two hundred"), "3200")
  assert.equal(w("about two point five kilos"), "about 2.5 kilos")
  assert.equal(w("Seven."), "7.")
  assert.equal(w("one year old"), "1 year old")
})

test("digits said one by one make one number", () => {
  assert.equal(w("my phone is nine one two three four five six seven eight"), "my phone is 912345678")
})

test("an email said aloud is written as an email", () => {
  assert.equal(w("email is one at one dot com"), "email is 1@1.com")
  assert.equal(w("maria dot silva at gmail dot com"), "maria.silva@gmail.com")
  assert.equal(w("my email is alex at example dot co dot uk"), "my email is alex@example.co.uk")
})

test("words that only look like numbers stay words", () => {
  assert.equal(w("the white one"), "the white one")
  assert.equal(w("which one is mine"), "which one is mine")
  assert.equal(w("no one saw him"), "no one saw him")
  assert.equal(w("lost at the park"), "lost at the park")
  assert.equal(w("someone often waits"), "someone often waits")
  assert.equal(w("I have 3 cats"), "I have 3 cats")
})
