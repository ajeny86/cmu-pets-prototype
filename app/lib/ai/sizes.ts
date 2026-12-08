/* Size from what the photo model sees. A photo has no scale, so this is the size the breed (or the
   animal) usually is — shown as "✧ please check", never as a fact. A puppy of a large breed reads as large. */

import { adultSize, recogniseBreed } from "@/lib/breeds/lookup"

export type Size = "Small" | "Medium" | "Large"

/** The 118 dog classes of the photo model (ImageNet 151–268), in order, with the size the breed usually is.
    Small: up to ~10 kg · Medium: ~10–25 kg · Large: over ~25 kg. */
const DOGS: [string, "S" | "M" | "L"][] = [
  ["Chihuahua", "S"], ["Japanese spaniel", "S"], ["Maltese dog", "S"], ["Pekinese", "S"], ["Shih-Tzu", "S"],
  ["Blenheim spaniel", "S"], ["papillon", "S"], ["toy terrier", "S"], ["Rhodesian ridgeback", "L"], ["Afghan hound", "L"],
  ["basset", "M"], ["beagle", "M"], ["bloodhound", "L"], ["bluetick", "L"], ["black-and-tan coonhound", "L"],
  ["Walker hound", "L"], ["English foxhound", "L"], ["redbone", "L"], ["borzoi", "L"], ["Irish wolfhound", "L"],
  ["Italian greyhound", "S"], ["whippet", "M"], ["Ibizan hound", "M"], ["Norwegian elkhound", "M"], ["otterhound", "L"],
  ["Saluki", "M"], ["Scottish deerhound", "L"], ["Weimaraner", "L"], ["Staffordshire bullterrier", "M"], ["American Staffordshire terrier", "M"],
  ["Bedlington terrier", "M"], ["Border terrier", "S"], ["Kerry blue terrier", "M"], ["Irish terrier", "M"], ["Norfolk terrier", "S"],
  ["Norwich terrier", "S"], ["Yorkshire terrier", "S"], ["wire-haired fox terrier", "S"], ["Lakeland terrier", "S"], ["Sealyham terrier", "S"],
  ["Airedale", "L"], ["cairn", "S"], ["Australian terrier", "S"], ["Dandie Dinmont", "S"], ["Boston bull", "S"],
  ["miniature schnauzer", "S"], ["giant schnauzer", "L"], ["standard schnauzer", "M"], ["Scotch terrier", "S"], ["Tibetan terrier", "M"],
  ["silky terrier", "S"], ["soft-coated wheaten terrier", "M"], ["West Highland white terrier", "S"], ["Lhasa", "S"], ["flat-coated retriever", "L"],
  ["curly-coated retriever", "L"], ["golden retriever", "L"], ["Labrador retriever", "L"], ["Chesapeake Bay retriever", "L"], ["German short-haired pointer", "L"],
  ["vizsla", "L"], ["English setter", "L"], ["Irish setter", "L"], ["Gordon setter", "L"], ["Brittany spaniel", "M"],
  ["clumber", "L"], ["English springer", "M"], ["Welsh springer spaniel", "M"], ["cocker spaniel", "M"], ["Sussex spaniel", "M"],
  ["Irish water spaniel", "L"], ["kuvasz", "L"], ["schipperke", "S"], ["groenendael", "L"], ["malinois", "L"],
  ["briard", "L"], ["kelpie", "M"], ["komondor", "L"], ["Old English sheepdog", "L"], ["Shetland sheepdog", "S"],
  ["collie", "L"], ["Border collie", "M"], ["Bouvier des Flandres", "L"], ["Rottweiler", "L"], ["German shepherd", "L"],
  ["Doberman", "L"], ["miniature pinscher", "S"], ["Greater Swiss Mountain dog", "L"], ["Bernese mountain dog", "L"], ["Appenzeller", "M"],
  ["EntleBucher", "M"], ["boxer", "L"], ["bull mastiff", "L"], ["Tibetan mastiff", "L"], ["French bulldog", "S"],
  ["Great Dane", "L"], ["Saint Bernard", "L"], ["Eskimo dog", "L"], ["malamute", "L"], ["Siberian husky", "L"],
  ["dalmatian", "L"], ["affenpinscher", "S"], ["basenji", "M"], ["pug", "S"], ["Leonberg", "L"],
  ["Newfoundland", "L"], ["Great Pyrenees", "L"], ["Samoyed", "L"], ["Pomeranian", "S"], ["chow", "M"],
  ["keeshond", "M"], ["Brabancon griffon", "S"], ["Pembroke", "M"], ["Cardigan", "M"], ["toy poodle", "S"],
  ["miniature poodle", "S"], ["standard poodle", "L"], ["Mexican hairless", "M"],
]
export const FIRST_DOG = 151

const NAME: Record<"S" | "M" | "L", Size> = { S: "Small", M: "Medium", L: "Large" }
const LETTER: Record<Size, "S" | "M" | "L"> = { Small: "S", Medium: "M", Large: "L" }
// the breed knowledge base (lib/breeds) decides when it knows the breed, so the photo and the words agree;
// the letters above only cover the model's classes it doesn't have
for (const d of DOGS) {
  const known = adultSize(recogniseBreed(d[0])).size
  if (known) d[1] = LETTER[known]
}
const BY_NAME = new Map(DOGS.map(([n, s]) => [n.toLowerCase(), NAME[s]]))

/** The size a breed the photo model knows usually is ("Labrador Retriever" → Large). */
export const dogBreedSize = (breed: string) => adultSize(recogniseBreed(breed)).size ?? BY_NAME.get(breed.trim().toLowerCase()) ?? null

/** Every dog breed the model weighs votes for its size, so a mixed breed still gets one
    ("40% Labrador, 30% golden retriever" → Large). Too close to call → null, and Clue asks. */
export function dogSizeVote(p: (classIndex: number) => number, sure = 0.6): Size | null {
  const sum = { S: 0, M: 0, L: 0 }
  DOGS.forEach(([, s], i) => (sum[s] += p(FIRST_DOG + i)))
  const total = sum.S + sum.M + sum.L
  if (total <= 0) return null
  const [best, v] = (Object.entries(sum) as ["S" | "M" | "L", number][]).sort((a, b) => b[1] - a[1])[0]
  return v / total >= sure ? NAME[best] : null
}

/** Dogs the photo model doesn't know (dachshund, podengo, mixed breeds) come out as one of these look-alikes,
    sure of itself ("redbone 57%" for a dachshund) — so their size can't be trusted: Clue asks instead. */
const LOOKALIKES = new Set([
  "Rhodesian ridgeback", "basset", "beagle", "bloodhound", "bluetick", "black-and-tan coonhound", "Walker hound",
  "English foxhound", "redbone", "Italian greyhound", "whippet", "Weimaraner", "vizsla", "Doberman", "miniature pinscher",
].map((n) => DOGS.findIndex(([d]) => d === n) + FIRST_DOG))
export const sizeUntrusted = (classIndex: number) => LOOKALIKES.has(classIndex)
