"use client"

import "leaflet/dist/leaflet.css"

import L from "leaflet"
import { useEffect } from "react"
import { Circle, MapContainer, Marker, Polyline, TileLayer, Tooltip, useMap, useMapEvents } from "react-leaflet"

import type { MapProps, Pin, PinKind } from "@/components/buddy/map"

const COLOURS: Record<PinKind, string> = {
  lost: "#f37cff",
  found: "#10288b",
  spotted: "#ffffff",
  seen: "#b02fc0",
  last: "#b02fc0",
  mine: "#f37cff",
  vet: "#05a544",
  shelter: "#175a54",
  shop: "#9ea8cc",
  me: "#10288b",
}

/** A dot in the pin's colour; an AI match gets a magenta edge and ✧ badge, a saved one a ★, the open one a bigger ring.
    The colours match the search map's filters: lost pink, found navy (spotted a navy ring), AI magenta. */
const esc = (v: string) => v.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`)

/** Where the owner's pet was last seen: a map pin in the Lost alarm pink with the pet's photo — the place the search
    starts from, unlike every round dot around it; navy is the app's main colour, so it isn't used here.
    (Leaflet's CSS lifts every svg to z-index 200, hence the explicit z-indexes.) */
const lastSeenIcon = (p: Pin) =>
  L.divIcon({
    className: "",
    html: `<span style="position:relative;display:block;width:36px;height:46px;filter:drop-shadow(0 3px 6px rgb(16 40 139/.3))">
      <svg width="36" height="46" viewBox="0 0 36 46" style="position:absolute;inset:0;z-index:0"><path d="M18 45C18 45 2 28 2 17a16 16 0 1 1 32 0c0 11-16 28-16 28z" fill="#f37cff" stroke="#fff" stroke-width="2.5"/></svg>
      ${
        p.photo
          ? `<img src="${esc(p.photo)}" alt="" style="position:absolute;z-index:1;left:6px;top:5px;width:24px;height:24px;border-radius:50%;object-fit:cover;border:2px solid #fff;background:#fff">`
          : `<span style="position:absolute;z-index:1;left:6px;top:5px;width:24px;height:24px;border-radius:50%;display:grid;place-items:center;background:#fff;font-size:14px;line-height:1">${esc(p.emoji ?? "🐾")}</span>`
      }
    </span>`,
    iconSize: [36, 46],
    iconAnchor: [18, 45],
    tooltipAnchor: [0, -42],
  })

const icon = (p: Pin) => {
  if (p.kind === "mine") return lastSeenIcon(p)
  const edge = p.ai ? "#b02fc0" : p.kind === "spotted" ? "#10288b" : "#fff"
  const size = p.kind === "last" ? 22 : p.active ? 24 : 18
  const ring = p.active ? "box-shadow:0 0 0 4px rgb(16 40 139/.25),0 2px 6px rgb(16 40 139/.35)" : "box-shadow:0 2px 6px rgb(16 40 139/.35)"
  const badge = (txt: string, bg: string, right: number) =>
    `<span style="position:absolute;top:-9px;right:${right}px;display:grid;place-items:center;width:15px;height:15px;border-radius:50%;background:${bg};color:#fff;font-size:9px;font-weight:800;border:1.5px solid #fff;line-height:1">${txt}</span>`
  return L.divIcon({
    className: "",
    html: `<span style="position:relative;display:block;width:${size}px;height:${size}px;border-radius:50%;background:${COLOURS[p.kind]};border:${p.kind === "spotted" || p.ai ? 4 : 3}px solid ${edge};${ring}">${p.ai ? badge("✧", "#b02fc0", -10) : ""}${p.saved ? badge("★", "#175a54", p.ai ? 6 : -10) : ""}</span>`,
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
  })
}

function Clicks({ onPick, onMoveEnd }: { onPick?: MapProps["onPick"]; onMoveEnd?: MapProps["onMoveEnd"] }) {
  const map = useMapEvents({
    click: (e) => onPick?.([e.latlng.lat, e.latlng.lng]),
    moveend: () => {
      const c = map.getCenter()
      onMoveEnd?.([c.lat, c.lng], map.getZoom())
    },
  })
  return null
}

function Recenter({ center, zoom, fit, recenter }: Pick<MapProps, "center" | "zoom" | "fit" | "recenter">) {
  const map = useMap()
  // re-centre only when the values change, not on every render (keeps the user's pan)
  const key = JSON.stringify([center, zoom, fit, recenter])
  useEffect(() => {
    const [c, z, f] = JSON.parse(key) as [MapProps["center"], number | undefined, MapProps["fit"]]
    if (f && f.length > 1) map.fitBounds(L.latLngBounds(f), { padding: [28, 28], maxZoom: 16 })
    else map.setView(c, z ?? map.getZoom())
  }, [map, key])
  return null
}

export default function MapInner({ center, zoom = 14, pins = [], circle, circles = [], path, onPick, fit, onMoveEnd, onPinClick, recenter, wheelZoom = false, still = false }: MapProps) {
  return (
    <MapContainer
      center={center}
      zoom={zoom}
      scrollWheelZoom={wheelZoom && !still}
      dragging={!still}
      touchZoom={!still}
      doubleClickZoom={!still}
      boxZoom={!still}
      keyboard={!still}
      zoomControl={!still}
      className="size-full"
      attributionControl
    >
      <TileLayer url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" maxZoom={19} attribution="© OpenStreetMap" />
      <Recenter center={center} zoom={zoom} fit={fit} recenter={recenter} />
      <Clicks onPick={onPick} onMoveEnd={onMoveEnd} />
      {circle && (
        <Circle center={circle.center} radius={circle.radius} pathOptions={{ color: "#b02fc0", weight: 1.5, fillColor: "#f37cff", fillOpacity: 0.14 }} />
      )}
      {circles.map((c, i) => (
        <Circle
          key={`${c.style}-${i}`}
          center={c.center}
          radius={c.radius}
          pathOptions={
            c.style === "predicted"
              ? { color: "#b02fc0", weight: 1.5, dashArray: "5 6", fillColor: "#f37cff", fillOpacity: 0.1 }
              : { color: "#10288b", weight: 1.5, fillColor: "#9ea8cc", fillOpacity: 0.08 }
          }
        />
      ))}
      {path && path.length > 1 && <Polyline positions={path} pathOptions={{ color: "#b02fc0", weight: 3, dashArray: "6 6" }} />}
      {pins.map((p, i) => (
        <Marker
          key={`${p.id ?? p.kind}-${i}-${p.ll[0]}`}
          position={p.ll}
          icon={icon(p)}
          zIndexOffset={p.kind === "mine" ? 2000 : p.active ? 1000 : p.ai ? 500 : 0}
          eventHandlers={p.id && onPinClick ? { click: () => onPinClick(p.id!) } : undefined}
          keyboard={!!p.id}
        >
          {p.label && (
            <Tooltip direction="top" offset={p.kind === "mine" ? [0, 0] : [0, -10]} permanent={p.permanent} className={p.kind === "mine" ? "buddy-last-seen" : undefined}>
              {p.label}
            </Tooltip>
          )}
        </Marker>
      ))}
    </MapContainer>
  )
}
