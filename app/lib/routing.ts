/* Routes drawn on buddy's own map, from where you are to a spot: on foot, by car or by public transport.
   Free, keyless services, called straight from the browser (your location goes only to them, never to buddy's server):
   - on foot and by car: OSRM on the OpenStreetMap community servers (routing.openstreetmap.de, FOSSGIS);
   - public transport: Transitous (api.transitous.org), community transit routing across Europe.
   Demo use: one request per tap, nothing in the background. */

import type { LatLng } from "@/lib/ai/engine"
import { kmBetween } from "@/lib/demo-data"

export type TravelMode = "walking" | "driving" | "transit"

export const TRAVEL_MODES: [TravelMode, string][] = [
  ["walking", "Walk"],
  ["driving", "Drive"],
  ["transit", "Public transport"],
]

/** One part of a public-transport trip: "Walk 5 min", "Bus 738 · 6 min". */
export type RouteLeg = {
  walk: boolean
  label: string
  minutes: number
  from?: string
  to?: string
  path: LatLng[]
}

export type BuiltRoute = {
  mode: TravelMode
  /** Line pieces to draw; walking parts of a transit trip are dotted. */
  parts: { path: LatLng[]; walk: boolean }[]
  km: number
  minutes: number
  /** Public transport: the trip in steps, and when to leave. */
  legs?: RouteLeg[]
  leaveAt?: string
  credit: string
}

const OSRM: Record<"walking" | "driving", string> = {
  walking: "https://routing.openstreetmap.de/routed-foot/route/v1/driving",
  driving: "https://routing.openstreetmap.de/routed-car/route/v1/driving",
}

/** Google's encoded polyline, at the given precision (Transitous sends 7 or 6). */
function decode(s: string, precision = 5): LatLng[] {
  const f = 10 ** precision
  const out: LatLng[] = []
  let i = 0,
    lat = 0,
    lng = 0
  while (i < s.length) {
    for (const k of [0, 1]) {
      let shift = 0,
        res = 0,
        b: number
      do {
        b = s.charCodeAt(i++) - 63
        res |= (b & 0x1f) << shift
        shift += 5
      } while (b >= 0x20)
      const d = res & 1 ? ~(res >> 1) : res >> 1
      if (k === 0) lat += d
      else lng += d
    }
    out.push([lat / f, lng / f])
  }
  return out
}

const pathKm = (p: LatLng[]) =>
  p.slice(1).reduce((s, x, i) => s + kmBetween(p[i], x), 0)

const MODE_NAME: Record<string, string> = {
  BUS: "Bus",
  TRAM: "Tram",
  SUBWAY: "Metro",
  METRO: "Metro",
  RAIL: "Train",
  REGIONAL_RAIL: "Train",
  REGIONAL_FAST_RAIL: "Train",
  SUBURBAN: "Train",
  HIGHSPEED_RAIL: "Train",
  LONG_DISTANCE: "Train",
  FERRY: "Ferry",
  FUNICULAR: "Funicular",
  AERIAL_LIFT: "Cable car",
  COACH: "Coach",
}

type TransitousLeg = {
  mode: string
  duration: number
  routeShortName?: string
  from?: { name?: string }
  to?: { name?: string }
  legGeometry?: { points: string; precision?: number }
}

/** A route from → to, or null when the service has none (e.g. no public transport between the two). Throws when the
    service can't be reached. */
export async function buildRoute(
  from: LatLng,
  to: LatLng,
  mode: TravelMode,
  signal?: AbortSignal
): Promise<BuiltRoute | null> {
  if (mode !== "transit") {
    const url = `${OSRM[mode]}/${from[1]},${from[0]};${to[1]},${to[0]}?overview=full&geometries=geojson&steps=false`
    const r = await fetch(url, { signal })
    if (!r.ok) throw new Error(`routing ${r.status}`)
    const j = await r.json()
    const best = j?.routes?.[0]
    if (j?.code !== "Ok" || !best) return null
    const path = (best.geometry.coordinates as [number, number][]).map(
      ([lng, lat]) => [lat, lng] as LatLng
    )
    return {
      mode,
      parts: [{ path, walk: mode === "walking" }],
      km: best.distance / 1000,
      minutes: Math.max(1, Math.round(best.duration / 60)),
      credit: "Route: OSRM · © OpenStreetMap contributors",
    }
  }
  const url = `https://api.transitous.org/api/v1/plan?fromPlace=${from[0]},${from[1]}&toPlace=${to[0]},${to[1]}`
  const r = await fetch(url, { signal })
  if (!r.ok) throw new Error(`transit ${r.status}`)
  const j = await r.json()
  const its = (j?.itineraries ?? []) as {
    duration: number
    startTime?: string
    legs: TransitousLeg[]
  }[]
  // the quickest of the next few departures that actually uses public transport
  const trip = its
    .slice(0, 5)
    .filter((it) => it.legs.some((l) => l.mode !== "WALK"))
    .sort((a, b) => a.duration - b.duration)[0]
  if (!trip) return null
  const legs: RouteLeg[] = trip.legs.map((l) => {
    const walk = l.mode === "WALK"
    const name = walk
      ? "Walk"
      : [MODE_NAME[l.mode] ?? "Transit", l.routeShortName]
          .filter(Boolean)
          .join(" ")
    return {
      walk,
      label: name,
      minutes: Math.max(1, Math.round(l.duration / 60)),
      from: l.from?.name,
      to: l.to?.name,
      path: l.legGeometry?.points
        ? decode(l.legGeometry.points, l.legGeometry.precision ?? 7)
        : [],
    }
  })
  const parts = legs
    .filter((l) => l.path.length > 1)
    .map((l) => ({ path: l.path, walk: l.walk }))
  return {
    mode,
    parts,
    km: parts.reduce((s, p) => s + pathKm(p.path), 0),
    minutes: Math.max(1, Math.round(trip.duration / 60)),
    legs,
    leaveAt: trip.startTime
      ? new Date(trip.startTime).toLocaleTimeString("en-GB", {
          hour: "2-digit",
          minute: "2-digit",
        })
      : undefined,
    credit: "Route: Transitous · © OpenStreetMap contributors",
  }
}
