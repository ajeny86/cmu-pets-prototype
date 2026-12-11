/* A dachshund's photo on a Labrador's report, a cat's on a dog's: said, and put right from the photo (`npm test`). */
import { test } from "node:test"
import assert from "node:assert/strict"
import { field, freshDraft, type LostDraft } from "@/lib/ai/story"
import { dropPhoto, fillFromPhoto, photoClash } from "@/lib/report/photo-clash"

function draft(species: string, breed: string, photoKind: string, photoBreed: string | null): LostDraft {
  const d = freshDraft()
  Object.assign(field(d, "species"), { v: species, s: "ok" })
  Object.assign(field(d, "breed"), { v: breed, s: "ok" })
  return { ...d, lostPhoto: "data:image/jpeg;base64,AA", photoKind, photoBreed, photoSize: "Small", photoColour: null, photoLook: "" }
}

test("another breed or animal on the photo is a clash", () => {
  assert.equal(photoClash(draft("Dog", "Labrador", "Dog", "Dachshund"))?.k, "breed")
  assert.equal(photoClash(draft("Dog", "", "Cat", null))?.k, "species")
  assert.equal(photoClash(draft("Dog", "Dachshund", "Dog", "Dachshund")), null)
  assert.equal(photoClash(draft("Dog", "Labrador", "Dog", "Golden Retriever")), null) // easily taken for one another
})

test("filled in from the photo, or the report kept and the photo dropped: no clash any more", () => {
  const d = draft("Dog", "Labrador", "Dog", "Dachshund")
  const f = fillFromPhoto(d)
  assert.equal(field(f, "breed").v, "Dachshund")
  assert.equal(field(f, "size").v, "Small")
  assert.equal(photoClash(f), null)
  const kept = dropPhoto(d)
  assert.equal(field(kept, "breed").v, "Labrador")
  assert.equal(kept.lostPhoto, null)
  // the photo before it comes back
  const back = dropPhoto({ ...d, photoBefore: { ...d, lostPhoto: "data:image/jpeg;base64,BB", photoBreed: "Labrador" } })
  assert.equal(back.lostPhoto, "data:image/jpeg;base64,BB")
  assert.equal(photoClash(back), null)
})
