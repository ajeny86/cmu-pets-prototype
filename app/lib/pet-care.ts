/* What a pet's profile suggests, by animal: a lizard gets no grooming, walks, leash or microchip reminder. */

import { PRODUCTS, SERVICES, type Product, type Service } from "@/lib/demo-data"

type Kind = "dog" | "cat" | "other"

export const careKind = (species: string): Kind => {
  const sp = species.trim().toLowerCase()
  return sp === "dog" ? "dog" : sp === "cat" ? "cat" : "other"
}

/** Microchips are the usual way back home for dogs, cats and ferrets; for a lizard or a fish it's no to-do. */
export const chipMatters = (species: string) => ["dog", "cat", "ferret"].includes(species.trim().toLowerCase())

/** Tabs on the pet profile. The demo shop and the vaccination services are for dogs and cats only. */
export const careTabs = (species: string) =>
  careKind(species) === "other" ? (["Health", "Care services"] as const) : (["Vaccinations", "Health", "Products", "Care services"] as const)

const SERVICE_TOPICS: Record<Kind, string[]> = {
  dog: ["Vet visit", "Grooming", "Dog walking", "Training", "Pet sitting", "Insurance"],
  cat: ["Vet visit", "Grooming", "Pet sitting", "Insurance"],
  other: ["Vet visit", "Pet sitting"],
}

/** One service per topic that suits the animal. */
export const careServices = (species: string): Service[] =>
  SERVICE_TOPICS[careKind(species)].map((t) => SERVICES.find((x) => x.topic === t)).filter((x): x is Service => !!x)

const PRODUCT_CATS: Record<Kind, string[]> = {
  dog: ["Food", "Treats", "Toys", "Leashes & collars"],
  cat: ["Food", "Treats", "Toys", "Litter"],
  other: [],
}

export const careProducts = (species: string): Product[] => {
  const k = careKind(species)
  return PRODUCTS.filter((x) => PRODUCT_CATS[k].includes(x.cat))
    .filter((x) => (k === "dog" ? !/cats/i.test(x.size) : k === "cat" ? !/rope|training/i.test(x.title) : true))
    .slice(0, 4)
}
