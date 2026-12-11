"use client"

import dynamic from "next/dynamic"

import { cn } from "@/lib/utils"
import type { LatLng } from "@/lib/ai/engine"
import { areaAt, wholeArea } from "@/lib/report/places"

/** "found": someone has the animal (navy); "spotted": only seen there, nobody took it (periwinkle, with a dotted
    "somewhere around here" circle on the search map). "you": where the person is now (a dot with a halo, as in map
    apps); "drop": a spot tapped on the map. */
export type PinKind = "lost" | "found" | "spotted" | "seen" | "last" | "mine" | "vet" | "shelter" | "shop" | "me" | "you" | "drop"
export type Pin = {
  ll: LatLng
  kind: PinKind
  label?: string
  permanent?: boolean
  /** Tap → onPinClick(id). */
  id?: string
  /** AI suggested it as a potential match: a pink ✧ on top of its usual colour. */
  ai?: boolean
  /** Saved for later: a small ★. */
  saved?: boolean
  /** The one whose card is open. */
  active?: boolean
  /** "mine" (where the owner's pet was last seen): the pet's photo, or its animal emoji, inside a big pin. */
  photo?: string | null
  emoji?: string
}
export type MapProps = {
  center: LatLng
  zoom?: number
  pins?: Pin[]
  circle?: { center: LatLng; radius: number }
  /** More circles: "radius" = the area the owner explores, "predicted" = an estimate, dashed;
      "around" = a spotted animal is somewhere about here, dotted. */
  circles?: { center: LatLng; radius: number; style: "radius" | "predicted" | "around" }[]
  onPinClick?: (id: string) => void
  /** Change it to fly back to `center` / `fit` even when they didn't change. */
  recenter?: number
  path?: LatLng[]
  /** A route to draw (lib/routing): navy, its walking parts dotted. */
  route?: { path: LatLng[]; walk: boolean }[]
  /** Tap on the map → coordinates (mark a point). */
  onPick?: (ll: LatLng) => void
  /** Zoom so these points all fit. */
  fit?: LatLng[]
  /** Room kept free at the bottom when fitting (a panel over the map), in px. */
  fitBottom?: number
  /** The map was dragged or zoomed → its new centre (a fixed pin in the middle, like a taxi app). */
  onMoveEnd?: (center: LatLng, zoom: number) => void
  /** Mouse-wheel zoom: on for a full-screen map; off for maps inside a page, so scrolling the page isn't caught. */
  wheelZoom?: boolean
  /** A map on the page that doesn't take the page's scroll: the wheel and a quick swipe scroll the page; a mouse drags it,
      a finger held on it for a moment drags it; + / − zoom it. */
  still?: boolean
}

const Inner = dynamic(() => import("@/components/buddy/map-inner"), {
  ssr: false,
  loading: () => <div className="grid size-full place-items-center text-xs text-muted-foreground">Loading the map…</div>,
})

/** OpenStreetMap map (Leaflet), loaded in the browser only. */
export function BuddyMap({ className, hint, ...props }: MapProps & { className?: string; hint?: string }) {
  return (
    <div className={cn("relative isolate h-[220px] overflow-hidden rounded-[18px] bg-[#e9ecf5] shadow-soft", className)}>
      <Inner {...props} />
      {hint && (
        <span className="pointer-events-none absolute bottom-2 left-2 z-[500] rounded-full bg-white/90 px-2 py-0.5 text-[11px] font-semibold text-navy">
          {hint}
        </span>
      )}
    </div>
  )
}

export function MapKey({ items }: { items: readonly (readonly [PinKind, string])[] }) {
  const col: Record<PinKind, string> = { lost: "bg-pink", found: "bg-navy", spotted: "bg-periwinkle-2", seen: "bg-magenta", last: "bg-magenta", mine: "bg-pink", vet: "bg-green", shelter: "bg-teal", shop: "bg-[#5241c0]", me: "bg-navy", you: "bg-navy", drop: "bg-white ring-navy!" }
  return (
    <div className="flex flex-wrap gap-x-3 gap-y-1 text-[11.5px] text-muted-foreground">
      {items.map(([k, label]) => (
        <span key={label} className="flex items-center gap-1.5">
          <i className={cn("size-2.5 rounded-full ring-2 ring-white", col[k])} />
          {label}
        </span>
      ))}
    </div>
  )
}

/** Place name ↔ coordinates via OpenStreetMap Nominatim (as in the prototype). */
const geoCache: Record<string, Promise<LatLng | null>> = {}
const osm = (path: string) =>
  fetch(`https://nominatim.openstreetmap.org/${path}&format=json&accept-language=en`)
    .then((r) => (r.ok ? r.json() : null))
    .catch(() => null)

export async function placeLL(q: string | null | undefined, cityLL?: Record<string, LatLng>): Promise<LatLng | null> {
  const k = (q || "").trim().toLowerCase()
  if (!k) return null
  if (cityLL?.[k]) return cityLL[k]
  if (!(k in geoCache))
    geoCache[k] = osm(`search?limit=1&q=${encodeURIComponent(q!)}`).then((j) => (j && j[0] ? [+j[0].lat, +j[0].lon] : null))
  return geoCache[k]
}

/** How a pin is shown to people — never as coordinates (those stay in the report for the search):
    - a spot on a street: its address ("Rua Sousa Martins 12, Arroios");
    - a spot in a park or another place with no street there: the place's name and that the spot is marked
      ("Jamor Park · spot marked on the map");
    - nothing known around: "Spot marked on the map". `said`: the place the owner named, if any ("Jamor"). */
export async function spotLabel(ll: LatLng, said?: string | null): Promise<string> {
  const j = await osm(`reverse?zoom=18&addressdetails=1&lat=${ll[0]}&lon=${ll[1]}`)
  const a = j?.address
  const inside = a?.park || a?.leisure || a?.nature_reserve || a?.garden
  const road = a?.road || a?.pedestrian
  const area = a?.suburb || a?.quarter || a?.neighbourhood || a?.city_district || a?.town || a?.city || a?.village
  if (!inside && road) return [a.house_number ? `${road} ${a.house_number}` : road, area !== road && area].filter(Boolean).join(", ")
  const known = areaAt(ll) ?? (said ? wholeArea(said) : null)
  const name = known?.name ?? inside ?? (said && !/^(pin |spot marked)/i.test(said) ? said : null) ?? area
  return name ? `${name} · spot marked on the map` : "Spot marked on the map"
}

export async function placeName(ll: LatLng): Promise<string | null> {
  const j = await osm(`reverse?zoom=17&lat=${ll[0]}&lon=${ll[1]}`)
  const a = j?.address
  if (!a) return null
  const main = a.road || a.pedestrian || a.footway || a.park || a.leisure || a.square || a.neighbourhood || j.name
  const area = a.suburb || a.quarter || a.neighbourhood || a.city_district || a.city || a.town
  return [main, area !== main && area].filter(Boolean).join(", ") || null
}
