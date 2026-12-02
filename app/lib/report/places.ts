/* Areas Clue knows by name in a message ("in Alfama", "in Sintra", "Jamor Park"): the demo database's
   neighbourhoods plus the big towns and parks around Lisbon and Porto. A place that is only an area — not a
   street or a spot — is too wide to search from, so Clue asks for an address or a pin (see clue.ts). */

import type { LatLng } from "@/lib/ai/engine"
import { AREAS } from "@/lib/lost-pets/db"

export type Area = { name: string; ll: LatLng; city: string | null; kind: "neighbourhood" | "town" | "park"; aka: string[] }

const EXTRA: Area[] = [
  { name: "Sintra", ll: [38.8029, -9.3817], city: null, kind: "town", aka: ["Синтра", "Синтре"] },
  { name: "Cascais", ll: [38.6979, -9.4215], city: null, kind: "town", aka: ["Кашкайш", "Каскайс"] },
  { name: "Estoril", ll: [38.7057, -9.3977], city: null, kind: "town", aka: ["Эшторил", "Эсторил"] },
  { name: "Carcavelos", ll: [38.6911, -9.3367], city: null, kind: "town", aka: ["Каркавелуш"] },
  { name: "Oeiras", ll: [38.697, -9.3017], city: null, kind: "town", aka: ["Оэйраш", "Оейраш"] },
  { name: "Amadora", ll: [38.7538, -9.2308], city: null, kind: "town", aka: ["Амадора", "Амадоре"] },
  { name: "Queluz", ll: [38.7566, -9.2545], city: null, kind: "town", aka: ["Келуш"] },
  { name: "Odivelas", ll: [38.793, -9.1838], city: null, kind: "town", aka: ["Одивелаш"] },
  { name: "Loures", ll: [38.8309, -9.1685], city: null, kind: "town", aka: ["Лоуреш"] },
  { name: "Almada", ll: [38.679, -9.1569], city: null, kind: "town", aka: ["Алмада", "Алмаде"] },
  { name: "Matosinhos", ll: [41.1844, -8.6963], city: null, kind: "town", aka: ["Матозиньюш"] },
  { name: "Vila Nova de Gaia", ll: [41.1239, -8.6118], city: null, kind: "town", aka: ["Gaia", "Гая", "Гайя"] },
  { name: "Foz do Douro", ll: [41.1527, -8.6743], city: "Porto", kind: "neighbourhood", aka: ["Foz", "Фош"] },
  { name: "Jamor Park", ll: [38.7083, -9.2471], city: null, kind: "park", aka: ["Jamor", "Parque do Jamor", "Жамор", "Жамур"] },
  { name: "Monsanto", ll: [38.729, -9.189], city: "Lisbon", kind: "park", aka: ["Parque de Monsanto", "Монсанту", "Монсанто"] },
  { name: "Parque da Cidade", ll: [41.1696, -8.6767], city: "Porto", kind: "park", aka: ["City Park Porto"] },
]

export const KNOWN_AREAS: Area[] = [
  ...Object.values(AREAS).map((a): Area => ({ name: a.name, ll: a.ll as LatLng, city: a.city, kind: "neighbourhood", aka: a.aka.split("|") })),
  ...EXTRA,
]

const fold = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/ё/g, "е")
const word = (name: string) => new RegExp(`(^|[^\\p{L}])${fold(name).replace(/[-\s]+/g, "[-\\s]+")}\\p{L}{0,2}($|[^\\p{L}])`, "u")

/** The area a message names, as a whole word ("lost him in Sintra", "в Алфаме"). Longer names first. */
export function areaIn(text: string): Area | null {
  const t = fold(text)
  const names = KNOWN_AREAS.flatMap((a) => [a.name, ...a.aka].map((n) => [n, a] as const)).sort((x, y) => y[0].length - x[0].length)
  return names.find(([n]) => word(n).test(t))?.[1] ?? null
}

const FILLER = /\b(the|park|parque|do|da|dos|das|de|area|neighbourhood|neighborhood|district|town|centre|center|парк|район)\b/g
const bare = (s: string) => fold(s).replace(FILLER, " ").replace(/[^\p{L}]+/gu, " ").trim()

/** The place is just an area ("Sintra", "Jamor Park", "Alfama") — not a street or a spot inside it. */
export function wholeArea(place: string): Area | null {
  const p = bare(place)
  if (!p) return null
  return KNOWN_AREAS.find((a) => [a.name, ...a.aka].some((n) => bare(n) === p)) ?? null
}
