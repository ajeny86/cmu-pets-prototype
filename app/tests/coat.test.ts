/* The coat's type from a photo's breed, when the vision model doesn't say (`npm test`). */
import { test } from "node:test"
import assert from "node:assert/strict"
import { coatOfBreed } from "@/lib/breeds/infer"

test("a breed's usual coat: short, long, curly, wiry", () => {
  assert.equal(coatOfBreed("Toy Poodle"), "Curly")
  assert.equal(coatOfBreed("Labradoodle"), "Curly")
  assert.equal(coatOfBreed("Miniature Schnauzer"), "Wiry")
  assert.equal(coatOfBreed("Airedale Terrier"), "Wiry")
  assert.equal(coatOfBreed("Labrador Retriever"), "Short")
  assert.equal(coatOfBreed("Beagle"), "Short")
  assert.equal(coatOfBreed("Golden Retriever"), "Long")
  assert.equal(coatOfBreed("Shih-Tzu"), "Long")
})

test("no guess when the breed doesn't tell", () => {
  assert.equal(coatOfBreed(null), null)
  assert.equal(coatOfBreed("Mixed"), null)
  assert.equal(coatOfBreed("Standard Dachshund"), null) // smooth, long or wire
})
