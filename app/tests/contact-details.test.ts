/* While Clue waits for a name and email to write to the finder, he takes them from what the person says — but a
   request ("Not my pet") is never read as a name (`npm test`). */
import { test } from "node:test"
import assert from "node:assert/strict"
import { detailsIn, formDetailsIn } from "@/lib/contact-fill"

test("a name and an email are picked up", () => {
  assert.deepEqual(detailsIn("Alex Demo, 1@1.com"), { name: "Alex Demo", email: "1@1.com" })
  assert.deepEqual(detailsIn("my name is mary jones"), { name: "Mary Jones" })
  assert.deepEqual(detailsIn("my email is a@b.co"), { email: "a@b.co" })
  assert.deepEqual(detailsIn("My name is Alex, email alex@example.com"), { name: "Alex", email: "alex@example.com" })
  assert.deepEqual(detailsIn("change it to Sasha"), { name: "Sasha" })
  assert.deepEqual(detailsIn("Sasha"), { name: "Sasha" })
})

test("an email said aloud is understood, and is not a name", () => {
  assert.deepEqual(detailsIn("My e-mail van at van dot com."), { email: "van@van.com" })
  assert.deepEqual(detailsIn("john dot smith at gmail dot co dot uk"), { email: "john.smith@gmail.co.uk" })
  assert.deepEqual(detailsIn("Alex Demo, alex at example dot com"), { name: "Alex Demo", email: "alex@example.com" })
  assert.deepEqual(detailsIn("my email is van van dot com"), {})
})

test("a request or an answer is not a name", () => {
  for (const t of ["Not my pet.", "not my cat", "no", "save it", "remove the report", "thanks", "what?", "It is not correct, I won't change on Sasha."])
    assert.deepEqual(detailsIn(t), {}, t)
})

test("a phone and a town for a page's form, never read as a name", () => {
  assert.deepEqual(formDetailsIn("my phone is +351 912 345 678"), { phone: "+351 912 345 678" })
  assert.deepEqual(formDetailsIn("add my phone 900 000 000"), { phone: "900 000 000" })
  assert.deepEqual(formDetailsIn("I live in Porto"), { city: "Porto" })
  assert.deepEqual(formDetailsIn("city: cascais"), { city: "Cascais" })
  assert.deepEqual(formDetailsIn("Alex Demo, 1@1.com, 912345678, I live in Porto"), {
    name: "Alex Demo",
    email: "1@1.com",
    phone: "912345678",
    city: "Porto",
  })
  assert.deepEqual(formDetailsIn("it was 2 days ago"), {})
})
