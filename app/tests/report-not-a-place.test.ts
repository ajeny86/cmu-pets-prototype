/* Clue asked about the spot, and the reply told other things: it isn't the place (`npm test`). */
import { test } from "node:test"
import assert from "node:assert/strict"
import { field, freshDraft } from "@/lib/ai/story"
import { understandMessage } from "@/lib/report/understand"

test("a reply with other details and no place words keeps the place", () => {
  const d = freshDraft()
  Object.assign(field(d, "lost"), { v: "Rua da Graça", s: "ok" })
  const r = understandMessage(d, "My email is van@van.com and he has a red collar", "lost")
  assert.equal(field(r.draft, "lost").v, "Rua da Graça")
  assert.equal(field(r.draft, "email").v, "van@van.com")
  assert.match(field(r.draft, "collar").v, /red collar/i)
})

test("a place said as the answer is still the place", () => {
  const d = freshDraft()
  const r = understandMessage(d, "Near the Jardim da Estrela", "lost")
  assert.match(field(r.draft, "lost").v, /Estrela/)
})
