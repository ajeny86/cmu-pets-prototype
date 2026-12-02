"use client"

import "leaflet/dist/leaflet.css"

import L from "leaflet"
import { useEffect } from "react"
import { Circle, MapContainer, Marker, Polyline, TileLayer, Tooltip, useMap, useMapEvents } from "react-leaflet"

import type { MapProps, Pin, PinKind } from "@/components/buddy/map"

const COLOURS: Record<PinKind, string> = {
  lost: "#f37cff",
  found: "#10288b",
  seen: "#b02fc0",
  last: "#b02fc0",
  mine: "#f37cff",
  vet: "#05a544",
  shelter: "#175a54",
  shop: "#9ea8cc",
  me: "#10288b",
}

/** A dot in the pin's colour; an AI match gets a pink ✧ badge, a saved one a ★, the open one a bigger ring. */
const icon = (p: Pin) => {
  const size = p.kind === "last" || p.kind === "mine" ? 22 : p.active ? 24 : 18
  const ring = p.active ? "box-shadow:0 0 0 4px rgb(16 40 139/.25),0 2px 6px rgb(16 40 139/.35)" : "box-shadow:0 2px 6px rgb(16 40 139/.35)"
  const badge = (txt: string, bg: string, right: number) =>
    `<span style="position:absolute;top:-9px;right:${right}px;display:grid;place-items:center;width:15px;height:15px;border-radius:50%;background:${bg};color:#fff;font-size:9px;font-weight:800;border:1.5px solid #fff;line-height:1">${txt}</span>`
  return L.divIcon({
    className: "",
    html: `<span style="position:relative;display:block;width:${size}px;height:${size}px;border-radius:50%;background:${COLOURS[p.kind]};border:3px solid #fff;${ring}">${p.ai ? badge("✧", "#f37cff", -10) : ""}${p.saved ? badge("★", "#175a54", p.ai ? 6 : -10) : ""}</span>`,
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

export default function MapInner({ center, zoom = 14, pins = [], circle, circles = [], path, onPick, fit, onMoveEnd, onPinClick, recenter }: MapProps) {
  return (
    <MapContainer center={center} zoom={zoom} scrollWheelZoom={false} className="size-full" attributionControl>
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
          zIndexOffset={p.active ? 1000 : p.ai ? 500 : 0}
          eventHandlers={p.id && onPinClick ? { click: () => onPinClick(p.id!) } : undefined}
          keyboard={!!p.id}
        >
          {p.label && (
            <Tooltip direction="top" offset={[0, -10]} permanent={p.permanent}>
              {p.label}
            </Tooltip>
          )}
        </Marker>
      ))}
    </MapContainer>
  )
}
