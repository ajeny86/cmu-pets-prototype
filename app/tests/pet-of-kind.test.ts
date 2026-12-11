/* "Show me my dog's profile", "my lizard", "my gecko": Clue finds the owner's pet by its kind or breed (`npm test`). */
import { test } from "node:test"
import assert from "node:assert/strict"
import { petOfKind } from "@/lib/guide"

const pets = [
  { name: "Max", species: "Dog", breed: "Dachshund" },
  { name: "Pip", species: "Lizard", breed: "Leopard gecko" },
]

test("the pet is found by its kind or breed", () => {
  assert.equal(petOfKind(pets, "I want to see my dog's profile")?.name, "Max")
  assert.equal(petOfKind(pets, "I want to see my lizard's profile")?.name, "Pip")
  assert.equal(petOfKind(pets, "show my gecko")?.name, "Pip")
  assert.equal(petOfKind(pets, "open my puppy")?.name, "Max")
})

test("no pet when none or several fit", () => {
  assert.equal(petOfKind(pets, "my cat"), undefined)
  assert.equal(petOfKind(pets, "I want to see 2 profiles of my pets"), undefined)
  assert.equal(petOfKind([...pets, { name: "Rex", species: "Dog" }], "my dog"), undefined)
})
