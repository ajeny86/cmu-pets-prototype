/* A name and an email told to Clue in one message: the name is kept even when the email can't be made out (`npm test`). */
import { test } from "node:test"
import assert from "node:assert/strict"
import { formDetailsIn } from "@/lib/contact-fill"

test("the name stays when the email is broken", () => {
  assert.deepEqual(formDetailsIn("My name is Marina, my email is @van.com."), { name: "Marina" })
  assert.deepEqual(formDetailsIn("My name is Marina my email is van at van dot com"), { name: "Marina", email: "van@van.com" })
  assert.deepEqual(formDetailsIn("My name is Marina, my email is van@van.com."), { name: "Marina", email: "van@van.com" })
  assert.deepEqual(formDetailsIn("I'm Sasha."), { name: "Sasha" })
})

test("requests are never names", () => {
  assert.equal(formDetailsIn("I'm looking for my dog").name, undefined)
  assert.equal(formDetailsIn("Show me the poster.").name, undefined)
  assert.equal(formDetailsIn("my email is a@b.co").name, undefined)
})
