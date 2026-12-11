/* The photo against what the report says: a cat's photo on a dog's report, a dachshund's on a Labrador's.
   Checked wherever the photo is (the report, its editor, the search workspace), whichever came first: the photo
   or the words. Matching goes by the words, so a wrong one finds nothing. */

import { field, type LostDraft } from "@/lib/ai/story"
import { adultSize, compareBreeds, recogniseBreed } from "@/lib/breeds/lookup"
import { toColour } from "@/lib/lost-pets/query"

export type PhotoClash = { k: "species" | "breed"; card: string; photo: string }

const low = (s: string) => s.trim().toLowerCase()
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)

/** What the photo clearly shows that the report says otherwise: another animal, or a breed nobody would take for
    the report's (a look-alike, a cross or an unknown breed is no clash). Null when they agree. */
export function photoClash(d: LostDraft): PhotoClash | null {
  if (!d.lostPhoto) return null
  const sp = field(d, "species")
  const br = field(d, "breed")
  if (d.photoKind && sp.v.trim() && !sp.fromPhoto && low(sp.v) !== low(d.photoKind))
    return { k: "species", card: sp.v.trim(), photo: d.photoKind }
  if (d.photoBreed && br.v.trim() && !br.fromPhoto && compareBreeds(br.v, d.photoBreed) === "different")
    return { k: "breed", card: br.v.trim(), photo: d.photoBreed }
  return null
}

/** The report keeps what it says: the photo that disagrees goes — the one before it comes back, if it agreed. */
export function dropPhoto(d: LostDraft): LostDraft {
  const none = { lostPhoto: null, photoKind: null, photoBreed: null, photoSize: null, photoColour: null, photoLook: null, photoNote: null, fromProfile: false }
  const back = { ...d, ...(d.photoBefore ?? none), photoBefore: null }
  return photoClash(back) ? { ...back, ...none } : back
}

/** The report filled in again from the photo: the kind, breed, size and colour it shows (✧ to check). */
export function fillFromPhoto(d: LostDraft): LostDraft {
  const next = structuredClone(d)
  const set = (k: Parameters<typeof field>[1], v: string) => Object.assign(field(next, k), { v, s: "check", fromPhoto: true })
  if (d.photoKind) {
    set("species", d.photoKind)
    next.species = low(d.photoKind)
  }
  set("breed", d.photoBreed ?? "")
  const dog = low(d.photoKind ?? field(next, "species").v) === "dog"
  set("size", dog ? (d.photoSize ?? adultSize(recogniseBreed(d.photoBreed)).size ?? "") : "")
  const colour = toColour(d.photoColour)
  if (colour) set("colour", cap(colour))
  if (d.photoLook) set("traits", cap(d.photoLook))
  next.photoBefore = null
  next.pending = null
  return next
}
