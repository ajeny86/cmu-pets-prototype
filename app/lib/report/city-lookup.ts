"use client"

/* Area / city from the map, for a "Last seen" place Clue doesn't know by name (lib/report/places has the ones it
   does). OpenStreetMap Nominatim — the same service the report's map already uses to find and name places, so the
   place the owner typed or pinned goes nowhere new. Only an unambiguous answer counts: every match for the place
   lies in one town, or the pin itself is in one. */

import { useEffect } from "react"
import type { LatLng } from "@/lib/ai/engine"
import { field, fillCity, type LostDraft } from "@/lib/ai/story"
import { cityFor } from "@/lib/report/places"
import { getState, update } from "@/lib/store"

type Address = {
  city?: string
  town?: string
  municipality?: string
  village?: string
  county?: string
}

const osm = (path: string): Promise<unknown> =>
  fetch(
    `https://nominatim.openstreetmap.org/${path}&format=json&addressdetails=1&accept-language=en`
  )
    .then((r) => (r.ok ? r.json() : null))
    .catch(() => null)

/** The town an OSM address is in — a city, a town, else the municipality ("Cruz Quebrada" → Oeiras). */
const townOf = (a?: Address) => a?.city || a?.town || a?.municipality || null

const cache = new Map<string, Promise<string | null>>()

/** The one town all the map's matches for a place lie in; null when there are none or they disagree. Portugal only:
    the demo's reports are in Lisbon and Porto. */
export function townOfPlace(place: string): Promise<string | null> {
  const k = place.trim().toLowerCase()
  if (!cache.has(k))
    cache.set(
      k,
      osm(
        `search?limit=5&countrycodes=pt&q=${encodeURIComponent(place.trim())}`
      ).then((j) => {
        const towns = new Set(
          (Array.isArray(j) ? j : [])
            .map((r: { address?: Address }) => townOf(r.address))
            .filter(Boolean)
        )
        return towns.size === 1 ? ([...towns][0] as string) : null
      })
    )
  return cache.get(k)!
}

/** The town a pin is in. */
export function townAt(ll: LatLng): Promise<string | null> {
  const k = `${ll[0].toFixed(4)},${ll[1].toFixed(4)}`
  if (!cache.has(k))
    cache.set(
      k,
      osm(`reverse?zoom=12&lat=${ll[0]}&lon=${ll[1]}`).then((j) =>
        townOf((j as { address?: Address } | null)?.address)
      )
    )
  return cache.get(k)!
}

/** On the report page: while Area / city is empty (or holds an earlier ✧ suggestion from the place), it is filled
    from the map — the pin's town, or the one town the typed place is in. Places Clue knows by name are filled at
    once, without the map (setField / understandMessage → fillCity). */
export function useCityFromMap(d: LostDraft) {
  const lost = field(d, "lost").v.trim()
  const city = field(d, "city")
  const pin = d.lostPin
  const mine = !!city.v && city.inferred !== "place"
  const known = !!cityFor(lost)
  const pinKey = pin ? `${pin[0]},${pin[1]}` : ""
  useEffect(() => {
    if (mine || known || (!pin && lost.length < 3)) return
    let live = true
    const t = setTimeout(async () => {
      const town = pin ? await townAt(pin) : await townOfPlace(lost)
      if (!live) return
      const cur = getState().draft
      // the place changed meanwhile: its own lookup will answer
      if (field(cur, "lost").v.trim() !== lost) return
      const next = structuredClone(cur)
      const c = field(next, "city")
      let changed = false
      if (town)
        changed = fillCity(
          next,
          town,
          pin
            ? `The pin on the map is in ${town}.`
            : `${lost} is in ${town}, on the map.`
        )
      else if (c.inferred === "place") {
        // an earlier place's town no longer fits, and this one can't be told
        Object.assign(c, { v: "", s: c.req ? "missing" : "optional" })
        delete c.inferred
        delete c.why
        changed = true
      }
      if (changed)
        update((s) => {
          s.draft = next
        })
    }, 900)
    return () => {
      live = false
      clearTimeout(t)
    }
    // pinKey stands for the pin
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lost, pinKey, mine, known])
}
