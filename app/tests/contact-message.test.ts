/* With the contact form open, what the owner asks Clue to add goes into the message — and a question for Clue himself
   (the nearest vet, "is this my dog?") never does (`npm test`). */
import { test } from "node:test"
import assert from "node:assert/strict"
import { toMessage } from "@/lib/contact-fill"

test("a request to ask or add goes into the message", () => {
  assert.equal(toMessage("Also I want to ask in the manager how is my dog."), "How is the dog doing?")
  assert.equal(toMessage("I also want to ask how my dog is"), "How is the dog doing?")
  assert.equal(toMessage("I want to know if she is healthy"), "Could you tell me if she is healthy?")
  assert.equal(toMessage("Ask about her health"), "Could you tell me about her health?")
  assert.equal(toMessage("Can you add to the message: is my dog healthy?"), "Is the dog healthy?")
  assert.equal(toMessage("add that I can come today"), "I can come today.")
  assert.equal(toMessage("Let them know I can pick her up tonight"), "I can pick her up tonight.")
})

test("a question about the animal is for the finder", () => {
  assert.equal(toMessage("I have a question: How is he? How is my dog?"), "How is the dog doing?")
  assert.equal(toMessage("Is she healthy? Ask them."), "Is she healthy?")
  assert.equal(toMessage("Does she have a collar?"), "Does she have a collar?")
})

test("other messages are not added", () => {
  for (const t of [
    "I want to write to the finder",
    "Look my dog, I want to contact finder.",
    "Not my pet",
    "My name is Sasha Demo",
    "Find a vet",
    "Check again",
    "Where is the nearest vet?",
    "I want to know more about this report",
    "Is this my dog?",
    "How do I contact the finder?",
    "What should I do?",
  ])
    assert.equal(toMessage(t), null, t)
})
