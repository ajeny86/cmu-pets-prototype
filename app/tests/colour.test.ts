/* The main colour as the owner describes it: a mix or markings are kept as said (`npm test`). */
import { test } from "node:test"
import assert from "node:assert/strict"
import { freshDraft, setField, type LostDraft } from "@/lib/ai/story"
import { understandMessage } from "@/lib/report/understand"
import { toColour } from "@/lib/lost-pets/query"

const colour = (d: LostDraft) => d.fields.find((f) => f.k === "colour")!.v
const reply = (text: string, asked: "colour" | null = "colour") => colour(understandMessage(freshDraft(), text, asked).draft)

test("a colour mix said to Clue is saved as said", () => {
  assert.equal(reply("black and white"), "Black and white")
  assert.equal(reply("Black and white."), "Black and white")
  assert.equal(reply("She is brown with white spots"), "Brown with white spots")
  assert.equal(reply("it's grey tabby"), "Grey tabby")
  assert.equal(reply("ginger"), "Ginger")
})

test("any colour description is kept as said — mixes, markings, shades, rare coat names", () => {
  for (const said of [
    "Brown and white",
    "Brown, white and black spots",
    "White with a few black spots on her back",
    "Mostly brown with a white chest",
    "Dark brown with lighter paws",
    "Brown/white",
    "Black & tan",
    "Tortoiseshell",
    "Sandy with dark ears",
  ]) {
    assert.equal(reply(said.toLowerCase()), said)
    assert.equal(reply(`I lost my ${said.toLowerCase()} dog in Estrela yesterday`, null), said)
  }
  // a collar's or the eyes' colour is not the coat's
  assert.equal(reply("black with a red collar"), "Black")
  assert.equal(reply("white with blue eyes", null), "White")
})

test("a colour mix inside a longer story is kept too", () => {
  assert.equal(reply("I lost my black and white cat in Estrela yesterday", null), "Black and white")
  // a collar's colour is not the animal's
  assert.doesNotMatch(reply("my brown dog with a red collar", null), /red/i)
})

test("the search still reads the main colour from a mix; the form keeps what was typed", () => {
  assert.equal(toColour("Black and white"), "black")
  assert.equal(colour(setField(freshDraft(), "colour", "black and white with a pink nose")), "black and white with a pink nose")
})

test("a colour given while Clue asks about the spot is not taken as the place", () => {
  let d = understandMessage(freshDraft(), "I lost my cat in Estrela", null).draft
  const place = d.fields.find((f) => f.k === "lost")!.v
  const r = understandMessage(d, "Black and white", "lost")
  d = r.draft
  assert.equal(r.conflict, null) // Clue doesn't ask "change the place to Black and white?"
  assert.equal(d.fields.find((f) => f.k === "lost")!.v, place)
  assert.equal(colour(d), "Black and white")
})
