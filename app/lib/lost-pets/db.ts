/* The lost & found pets database. No real people, phone numbers, emails or addresses — places are public
   landmarks and neighbourhoods. Dates are stored as "days ago".
   Read by lib/lost-pets/query.ts → the AI connector (/api/mcp), the REST API (/api/lost-pets) and /lost-found/reports. */

import type { LatLng } from "@/lib/ai/engine"

export type Species = "dog" | "cat" | "bird" | "rabbit" | "other"
export type Size = "small" | "medium" | "large"
/** found: someone has the animal · sighted: seen, not caught · lost: an owner is looking · reunited: case closed */
export type Status = "found" | "sighted" | "lost" | "reunited"

export type PetReport = {
  id: string
  status: Status
  species: Species
  breed: string | null
  /** Only known for lost pets, or from a tag. */
  name: string | null
  /** One base colour for matching: black, white, cream, grey, dark grey, brown, ginger, green… */
  colour: string
  /** How the reporter described it. */
  coat: string
  size: Size
  sex: "male" | "female" | null
  age: string | null
  marks: string | null
  collar: string | null
  /** "Chip read by a vet", "No chip found", or null if not checked. */
  chip: string | null
  area: keyof typeof AREAS
  /** A landmark in the area. */
  place: string
  daysAgo: number
  /** Hour of day it was found / seen / lost (0–23). */
  hour: number
  description: string
  /** Where the animal is now (found reports). */
  now: string | null
  /** A real photo under public/ (e.g. "/assets/reports/F-2101.jpg"); without one the API serves an illustration. */
  photo?: string
}

/** Neighbourhoods the demo knows, with an approximate centre and other spellings (Russian). */
export const AREAS = {
  alfama: { name: "Alfama", city: "Lisbon", ll: [38.7114, -9.1306], aka: "Алфама|Альфама" },
  baixa: { name: "Baixa", city: "Lisbon", ll: [38.7108, -9.1371], aka: "Байша|Байxa" },
  chiado: { name: "Chiado", city: "Lisbon", ll: [38.7107, -9.1424], aka: "Шиаду|Шиадо|Чиадо" },
  "bairro-alto": { name: "Bairro Alto", city: "Lisbon", ll: [38.7128, -9.1457], aka: "Байру-Алту|Байро Альто|Байру Алту" },
  "principe-real": { name: "Príncipe Real", city: "Lisbon", ll: [38.7167, -9.1484], aka: "Принсипи-Реал|Принсипе Реал|Принсипи Реал" },
  estrela: { name: "Estrela", city: "Lisbon", ll: [38.7134, -9.1597], aka: "Эштрела|Эстрела|Эштрэла" },
  "campo-de-ourique": { name: "Campo de Ourique", city: "Lisbon", ll: [38.7178, -9.1668], aka: "Кампу-ди-Орики|Кампо де Орике|Кампу де Орики" },
  alcantara: { name: "Alcântara", city: "Lisbon", ll: [38.7046, -9.1771], aka: "Алкантара" },
  belem: { name: "Belém", city: "Lisbon", ll: [38.6979, -9.2064], aka: "Белен|Белем" },
  graca: { name: "Graça", city: "Lisbon", ll: [38.7169, -9.1307], aka: "Граса|Граса" },
  arroios: { name: "Arroios", city: "Lisbon", ll: [38.7276, -9.1366], aka: "Арройуш|Арройос" },
  "avenidas-novas": { name: "Avenidas Novas", city: "Lisbon", ll: [38.7372, -9.1477], aka: "Авенидаш-Новаш|Авенидас Новас" },
  alvalade: { name: "Alvalade", city: "Lisbon", ll: [38.7517, -9.1408], aka: "Алваладе" },
  benfica: { name: "Benfica", city: "Lisbon", ll: [38.7506, -9.2003], aka: "Бенфика" },
  "parque-das-nacoes": { name: "Parque das Nações", city: "Lisbon", ll: [38.7681, -9.0947], aka: "Парк наций|Парке-даш-Насоеш|Парк Наций" },
  ribeira: { name: "Ribeira", city: "Porto", ll: [41.1406, -8.6131], aka: "Рибейра" },
  boavista: { name: "Boavista", city: "Porto", ll: [41.1579, -8.6291], aka: "Боавишта|Боависта" },
} satisfies Record<string, { name: string; city: string; ll: LatLng; aka: string }>

export type AreaKey = keyof typeof AREAS

/** The reports. Empty for now: the demo animals were removed — real reports go here.
    The old demo set is in git history (commit 1e03ec0) if it's ever needed again. */
export const REPORTS: PetReport[] = []
