/* How far to search for a lost pet: one rule for the maps and for matching (agreed with the team).
   Cats stay close (indoor cats usually hide within a few houses, cats that go out within ~500 m); small or scared
   dogs mostly within ~1 km; medium and large dogs within 1.5–3 km, sometimes more. The circle grows each day.
   When only an area is known ("Sintra", "Jamor Park"), the circle is at least as big as that area. */

import { field, type LostDraft } from "@/lib/ai/story"
import { wholeArea, type Area } from "@/lib/report/places"

type Rule = { start: number; perDay: number; max: number; who: string }

/** km on the first day, km added each day, the most it grows to. */
const RULES = {
  cat: { start: 0.5, perDay: 0.25, max: 1.5, who: "a cat" },
  smallDog: { start: 1, perDay: 0.5, max: 3, who: "a small dog" },
  dog: { start: 2, perDay: 1, max: 5, who: "a dog" },
} satisfies Record<string, Rule>

/** The smallest circle that still covers an area named instead of a spot. */
const AREA_KM: Record<Area["kind"] | "city", number> = { park: 1, neighbourhood: 1, town: 3, city: 3 }

export type RadiusInput = {
  species?: string | null
  size?: string | null
  /** Days since it went missing (0 = today). */
  daysAgo?: number | null
  /** Only an area is known, not a spot. */
  area?: Area["kind"] | "city" | null
}

function ruleFor(species?: string | null, size?: string | null): Rule {
  const sp = (species || "").toLowerCase()
  if (/cat|kitten|кош|кот/.test(sp)) return RULES.cat
  if (/dog|puppy|собак|пёс|пес|щен/.test(sp)) return /small|little|tiny|маленьк/i.test(size || "") ? RULES.smallDog : RULES.dog
  if (/bird|parrot|птиц|попуга/.test(sp)) return RULES.dog // birds fly: search as wide as for a dog
  if (sp) return RULES.cat // rabbits, turtles, hamsters… stay close and hide
  return RULES.dog // not known yet: the wider circle
}

/** The search radius in km, with a short reason for the map caption. */
export function searchRadius(i: RadiusInput) {
  const r = ruleFor(i.species, i.size)
  const days = Math.max(0, Math.floor(i.daysAgo ?? 0))
  const byAnimal = Math.min(r.max, r.start + r.perDay * days)
  const byArea = i.area ? AREA_KM[i.area] : 0
  const km = Math.round(Math.max(byAnimal, byArea) * 10) / 10
  const why =
    byArea > byAnimal
      ? "the whole area you named — mark the exact spot to narrow it"
      : days
        ? `how far ${r.who} usually goes in ${days + 1} days — it grows each day`
        : `how far ${r.who} usually goes on the first day — it grows each day`
  return { km, why }
}

const DAY = 864e5

/** Days since the report's "missing since" (a picked date, "Yesterday", or today). */
export function daysSinceLost(d: LostDraft, now = Date.now()) {
  const t = field(d, "time")
  if (t.date) return Math.max(0, Math.floor((now - new Date(t.date + "T12:00").getTime()) / DAY))
  return t.chip === "Yesterday" || /^yesterday/i.test(t.v) ? 1 : 0
}

/** The radius for a lost-pet report. */
export function searchRadiusFor(d: LostDraft) {
  const lost = field(d, "lost").v
  const area = d.lostPin ? null : lost ? (wholeArea(lost)?.kind ?? null) : field(d, "city").v ? "city" : null
  return searchRadius({
    species: field(d, "species").v || d.species,
    size: field(d, "size").v,
    daysAgo: daysSinceLost(d),
    area,
  })
}
