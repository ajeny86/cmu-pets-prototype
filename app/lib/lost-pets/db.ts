/* The lost & found pets database. No real people, phone numbers, emails or addresses — places are public
   landmarks and neighbourhoods. Dates are stored as "days ago".
   Read by lib/lost-pets/query.ts → the AI connector (/api/mcp), the REST API (/api/lost-pets) and /lost-found/reports. */

import type { LatLng } from "@/lib/ai/engine"
import { DEMO_LISBON } from "@/lib/lost-pets/demo-lisbon"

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
  /** The reporter's photo (a file in public/), when there is one. */
  photo?: string | null
  /** Test dataset this report came from, so the whole set can be found and removed. */
  dataset?: string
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
  ajuda: { name: "Ajuda", city: "Lisbon", ll: [38.7071, -9.1984], aka: "Ажуда" },
  areeiro: { name: "Areeiro", city: "Lisbon", ll: [38.7425, -9.1335], aka: "Арейру|Арейро" },
  marvila: { name: "Marvila", city: "Lisbon", ll: [38.7448, -9.106], aka: "Марвила" },
  campolide: { name: "Campolide", city: "Lisbon", ll: [38.7307, -9.1627], aka: "Камполиде|Камполиди" },
  "santa-maria-maior": { name: "Santa Maria Maior", city: "Lisbon", ll: [38.7114, -9.1352], aka: "Санта-Мария-Майор|Санта Мария Майор" },
  "sao-vicente": { name: "São Vicente", city: "Lisbon", ll: [38.7172, -9.1265], aka: "Сан-Висенте|Сан Висенте" },
  "santo-antonio": { name: "Santo António", city: "Lisbon", ll: [38.7206, -9.146], aka: "Санту-Антониу|Санто Антонио" },
  lumiar: { name: "Lumiar", city: "Lisbon", ll: [38.77, -9.16], aka: "Лумиар" },
  carnide: { name: "Carnide", city: "Lisbon", ll: [38.76, -9.187], aka: "Карниде|Карниди" },
  ribeira: { name: "Ribeira", city: "Porto", ll: [41.1406, -8.6131], aka: "Рибейра" },
  boavista: { name: "Boavista", city: "Porto", ll: [41.1579, -8.6291], aka: "Боавишта|Боависта" },
} satisfies Record<string, { name: string; city: string; ll: LatLng; aka: string }>

export type AreaKey = keyof typeof AREAS

/** Demo only: where each found animal of the imported Lisbon set is now — the set doesn't say, and it's generated, so it
    isn't edited by hand. It tells an owner whom to contact (through buddy): a shelter, a vet clinic or the finder. */
const DEMO_NOW: Record<string, string> = {
  "lx-01": "At a shelter",
  "lx-03": "With the finder",
  "lx-05": "At a vet clinic",
  "lx-06": "With the finder",
  "lx-08": "At a shelter",
  "lx-09": "With the finder",
  "lx-11": "At a vet clinic",
  "lx-13": "With the finder",
  "lx-14": "At a shelter",
  "lx-16": "With the finder",
  "lx-17": "Taken home by the finder",
}

/** Demo only: the dachshunds, so a dachshund marked lost today has something to compare — one found this morning
    and one spotted within the last hour (they match a pet lost today, the spotted one whatever time today), three spotted a day or two ago (they match only an earlier date, and the
    black one never matches a reddish one). Kept here because the imported set is generated. */
const DEMO_FIX: Record<string, Partial<PetReport>> = {
  "lx-01": { status: "sighted" },
  // spotted within this hour: a report made "today" (any time before now) always has a dachshund seen after it
  "lx-02": { daysAgo: 0, hour: new Date().getHours() },
  "lx-03": { daysAgo: 0, hour: 9 },
  "lx-06": { status: "sighted" },
}

/** The reports: the imported Lisbon test set (lib/lost-pets/demo-lisbon.ts). Real reports go here too.
    The older demo set is in git history (commit 1e03ec0) if it's ever needed again. */
export const REPORTS: PetReport[] = [...DEMO_LISBON]
  .map((r) => ({ ...r, ...DEMO_FIX[r.id] }))
  .map((r) => ({ ...r, now: r.now ?? (r.status === "found" ? (DEMO_NOW[r.id] ?? null) : null) }))

/** "Rossio, Baixa" — or just the area when a report only gives the area (no landmark, no exact spot). */
export const whereText = (r: Pick<PetReport, "place" | "area">) => (r.place ? `${r.place}, ${AREAS[r.area].name}` : `${AREAS[r.area].name} (area only)`)
