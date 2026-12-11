/* "Why can't I post for social media?": Clue answers from what the sharing form still needs, never with a guess
   (`npm test`). */
import { test } from "node:test"
import assert from "node:assert/strict"
import { asksAboutSharing, shareAnswer } from "@/lib/share-needs"

test("questions about the post or the poster are recognised", () => {
  assert.ok(asksAboutSharing("Why I can't post for social media?"))
  assert.ok(asksAboutSharing("why can’t I make a poster"))
  assert.ok(asksAboutSharing("the poster doesn't work"))
  assert.ok(asksAboutSharing("How do I make a post?"))
  assert.ok(!asksAboutSharing("show me vets nearby"))
  assert.ok(!asksAboutSharing("my dog is a poodle"))
})

test("the answer names exactly what is missing", () => {
  const a = shareAnswer(["contact", "photo"])
  assert.match(a.say, /a phone number or an email and a photo of your pet/)
  assert.doesNotMatch(a.say, /your name/)
  assert.deepEqual(a.mark, ["a phone number or an email", "a photo of your pet"])
  assert.match(shareAnswer(["name"]).say, /still need your name\./)
  assert.match(shareAnswer([]).say, /Everything’s ready/)
  assert.match(shareAnswer(null).say, /Create a post or printable poster/)
  assert.doesNotMatch(shareAnswer(null).say, /privacy/i)
})
