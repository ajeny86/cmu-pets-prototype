"use client"

import "leaflet/dist/leaflet.css"

import L from "leaflet"
import { useEffect } from "react"
import {
  Circle,
  MapContainer,
  Marker,
  Polyline,
  TileLayer,
  Tooltip,
  useMap,
  useMapEvents,
} from "react-leaflet"

import type { MapProps, Pin, PinKind } from "@/components/buddy/map"

const COLOURS: Record<PinKind, string> = {
  lost: "#f37cff",
  found: "#10288b",
  spotted: "#8090cb",
  seen: "#b02fc0",
  last: "#b02fc0",
  mine: "#f37cff",
  vet: "#05a544",
  shelter: "#175a54",
  shop: "#5241c0",
  me: "#10288b",
  you: "#10288b",
  drop: "#ffffff",
}

/** A dot in the pin's colour; an AI match gets a magenta edge and ✧ badge, a saved one a ★, the open one a bigger ring.
    The colours match the search map's filters: lost pink, found navy, spotted periwinkle, AI magenta. */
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

/** Where you are: a navy dot in a soft halo, as map apps show it. */
const youIcon = () =>
  L.divIcon({
    className: "",
    html: `<span style="display:block;width:16px;height:16px;border-radius:50%;background:#10288b;border:3px solid #fff;box-shadow:0 0 0 7px rgb(16 40 139/.18),0 2px 6px rgb(16 40 139/.35)"></span>`,
    iconSize: [16, 16],
    iconAnchor: [8, 8],
    tooltipAnchor: [0, -6],
  })

/** A spot tapped on the map: a small white pin with a navy edge — not one of the round report dots. */
const dropIcon = () =>
  L.divIcon({
    className: "",
    html: `<span style="position:relative;display:block;width:26px;height:34px;filter:drop-shadow(0 2px 4px rgb(16 40 139/.35))"><svg width="26" height="34" viewBox="0 0 26 34" style="position:absolute;inset:0;z-index:0"><path d="M13 33C13 33 2 20.5 2 12.5a11 11 0 1 1 22 0C24 20.5 13 33 13 33z" fill="#fff" stroke="#10288b" stroke-width="2.5"/><circle cx="13" cy="12.5" r="4" fill="#10288b"/></svg></span>`,
    iconSize: [26, 34],
    iconAnchor: [13, 33],
    tooltipAnchor: [0, -30],
  })

const icon = (p: Pin) => {
  if (p.kind === "mine") return lastSeenIcon(p)
  if (p.kind === "you") return youIcon()
  if (p.kind === "drop") return dropIcon()
  // colour only — no signs inside the dots
  const edge = p.ai ? "#b02fc0" : "#fff"
  const size = p.kind === "last" ? 22 : p.active ? 24 : 18
  const ring = p.active
    ? "box-shadow:0 0 0 4px rgb(16 40 139/.25),0 2px 6px rgb(16 40 139/.35)"
    : "box-shadow:0 2px 6px rgb(16 40 139/.35)"
  const badge = (txt: string, bg: string, right: number) =>
    `<span style="position:absolute;top:-9px;right:${right}px;display:grid;place-items:center;width:15px;height:15px;border-radius:50%;background:${bg};color:#fff;font-size:9px;font-weight:800;border:1.5px solid #fff;line-height:1">${txt}</span>`
  return L.divIcon({
    className: "",
    html: `<span style="position:relative;display:block;width:${size}px;height:${size}px;border-radius:50%;background:${COLOURS[p.kind]};border:${p.ai ? 4 : 3}px solid ${edge};${ring}">${p.ai ? badge("✧", "#b02fc0", -10) : ""}${p.saved ? badge("★", "#175a54", p.ai ? 6 : -10) : ""}</span>`,
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
  })
}

function Clicks({
  onPick,
  onMoveEnd,
}: {
  onPick?: MapProps["onPick"]
  onMoveEnd?: MapProps["onMoveEnd"]
}) {
  const map = useMapEvents({
    click: (e) => onPick?.([e.latlng.lat, e.latlng.lng]),
    moveend: () => {
      const c = map.getCenter()
      onMoveEnd?.([c.lat, c.lng], map.getZoom())
    },
  })
  return null
}

/** The still map (on the page, not full screen) still moves by hand, without stealing the page's scroll:
    a mouse grabs and drags it (the wheel keeps scrolling the page); a finger swiped quickly scrolls the page,
    a finger held still for a moment grabs the map and then drags it. Leaflet's own dragging stays off, because
    it would take every touch for the map. */
const HOLD_MS = 350

function StillDrag() {
  const map = useMap()
  useEffect(() => {
    const el = map.getContainer()
    el.classList.add("buddy-still")
    let last: { x: number; y: number } | null = null
    let moved = 0
    const pan = (x: number, y: number) => {
      if (!last) return
      moved += Math.abs(x - last.x) + Math.abs(y - last.y)
      map.panBy([last.x - x, last.y - y], { animate: false })
      last = { x, y }
    }
    // a drag that ends on a pin isn't a tap on it
    const swallowClick = (e: MouseEvent) => {
      e.stopPropagation()
      e.preventDefault()
    }
    const done = () => {
      if (moved > 4) {
        el.addEventListener("click", swallowClick, {
          capture: true,
          once: true,
        })
        setTimeout(
          () =>
            el.removeEventListener("click", swallowClick, { capture: true }),
          0
        )
      }
      last = null
      el.classList.remove("buddy-grabbing")
    }

    // mouse
    const onMouseMove = (e: MouseEvent) => pan(e.clientX, e.clientY)
    const onMouseUp = () => {
      done()
      window.removeEventListener("mousemove", onMouseMove)
      window.removeEventListener("mouseup", onMouseUp)
    }
    const onMouseDown = (e: MouseEvent) => {
      if (
        e.button !== 0 ||
        (e.target as HTMLElement).closest(".leaflet-control")
      )
        return
      e.preventDefault() // no text selection while dragging
      last = { x: e.clientX, y: e.clientY }
      moved = 0
      el.classList.add("buddy-grabbing")
      window.addEventListener("mousemove", onMouseMove)
      window.addEventListener("mouseup", onMouseUp)
    }

    // touch: hold, then drag
    let timer: ReturnType<typeof setTimeout> | undefined
    let start: { x: number; y: number } | null = null
    const onTouchStart = (e: TouchEvent) => {
      clearTimeout(timer)
      if (
        e.touches.length !== 1 ||
        (e.target as HTMLElement).closest(".leaflet-control")
      )
        return
      const t = e.touches[0]
      start = { x: t.clientX, y: t.clientY }
      timer = setTimeout(() => {
        if (!start) return
        last = start
        moved = 0
        el.classList.add("buddy-grabbing")
        navigator.vibrate?.(10)
      }, HOLD_MS)
    }
    const onTouchMove = (e: TouchEvent) => {
      const t = e.touches[0]
      if (!t) return
      if (last && e.touches.length === 1) {
        e.preventDefault() // held: the map moves, the page stays
        pan(t.clientX, t.clientY)
      } else if (
        start &&
        Math.abs(t.clientX - start.x) + Math.abs(t.clientY - start.y) > 8
      ) {
        clearTimeout(timer) // a quick swipe: the page scrolls
        start = null
      }
    }
    const onTouchEnd = () => {
      clearTimeout(timer)
      start = null
      if (last) done()
    }
    const noMenu = (e: Event) => e.preventDefault() // a long press opens no "save image" menu

    el.addEventListener("mousedown", onMouseDown)
    el.addEventListener("touchstart", onTouchStart, { passive: true })
    el.addEventListener("touchmove", onTouchMove, { passive: false })
    el.addEventListener("touchend", onTouchEnd)
    el.addEventListener("touchcancel", onTouchEnd)
    el.addEventListener("contextmenu", noMenu)
    return () => {
      clearTimeout(timer)
      onMouseUp()
      el.classList.remove("buddy-still", "buddy-grabbing")
      el.removeEventListener("mousedown", onMouseDown)
      el.removeEventListener("touchstart", onTouchStart)
      el.removeEventListener("touchmove", onTouchMove)
      el.removeEventListener("touchend", onTouchEnd)
      el.removeEventListener("touchcancel", onTouchEnd)
      el.removeEventListener("contextmenu", noMenu)
    }
  }, [map])
  return null
}

function Recenter({
  center,
  zoom,
  fit,
  recenter,
  fitBottom = 28,
}: Pick<MapProps, "center" | "zoom" | "fit" | "recenter" | "fitBottom">) {
  const map = useMap()
  // re-centre only when the values change, not on every render (keeps the user's pan)
  const key = JSON.stringify([center, zoom, fit, recenter, fitBottom])
  useEffect(() => {
    const [c, z, f, , b] = JSON.parse(key) as [
      MapProps["center"],
      number | undefined,
      MapProps["fit"],
      unknown,
      number,
    ]
    if (f && f.length > 1)
      map.fitBounds(L.latLngBounds(f), {
        paddingTopLeft: [28, 28],
        paddingBottomRight: [28, b],
        maxZoom: 16,
      })
    else map.setView(c, z ?? map.getZoom())
  }, [map, key])
  return null
}

export default function MapInner({
  center,
  zoom = 14,
  pins = [],
  circle,
  circles = [],
  path,
  route = [],
  fitBottom,
  onPick,
  fit,
  onMoveEnd,
  onPinClick,
  recenter,
  wheelZoom = false,
  still = false,
}: MapProps) {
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
      zoomControl
      className="size-full"
      attributionControl
    >
      <TileLayer
        url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        maxZoom={19}
        attribution="© OpenStreetMap"
      />
      <Recenter
        center={center}
        zoom={zoom}
        fit={fit}
        recenter={recenter}
        fitBottom={fitBottom}
      />
      <Clicks onPick={onPick} onMoveEnd={onMoveEnd} />
      {still && <StillDrag />}
      {circle && (
        <Circle
          center={circle.center}
          radius={circle.radius}
          pathOptions={{
            color: "#b02fc0",
            weight: 1.5,
            fillColor: "#f37cff",
            fillOpacity: 0.14,
          }}
        />
      )}
      {circles.map((c, i) => (
        <Circle
          key={`${c.style}-${i}`}
          center={c.center}
          radius={c.radius}
          pathOptions={
            c.style === "around"
              ? {
                  color: "#8090cb",
                  weight: 1.5,
                  dashArray: "3 5",
                  fillColor: "#8090cb",
                  fillOpacity: 0.07,
                }
              : c.style === "predicted"
                ? {
                    color: "#b02fc0",
                    weight: 1.5,
                    dashArray: "5 6",
                    fillColor: "#f37cff",
                    fillOpacity: 0.1,
                  }
                : {
                    color: "#10288b",
                    weight: 1.5,
                    fillColor: "#9ea8cc",
                    fillOpacity: 0.08,
                  }
          }
        />
      ))}
      {path && path.length > 1 && (
        <Polyline
          positions={path}
          pathOptions={{ color: "#b02fc0", weight: 3, dashArray: "6 6" }}
        />
      )}
      {/* a route from where you are: navy with a white edge, its walking parts dotted */}
      {route.map((r, i) => (
        <Polyline
          key={`route-edge-${i}`}
          positions={r.path}
          pathOptions={{
            color: "#ffffff",
            weight: 9,
            opacity: 0.9,
            lineCap: "round",
            lineJoin: "round",
          }}
        />
      ))}
      {route.map((r, i) => (
        <Polyline
          key={`route-${i}`}
          positions={r.path}
          pathOptions={{
            color: "#10288b",
            weight: 5,
            lineCap: "round",
            lineJoin: "round",
            ...(r.walk ? { dashArray: "1 9" } : {}),
          }}
        />
      ))}
      {pins.map((p, i) => (
        <Marker
          key={`${p.id ?? p.kind}-${i}-${p.ll[0]}`}
          position={p.ll}
          icon={icon(p)}
          zIndexOffset={
            p.kind === "mine" || p.kind === "drop"
              ? 2000
              : p.kind === "you"
                ? 1500
                : p.active
                  ? 1000
                  : p.ai
                    ? 500
                    : 0
          }
          eventHandlers={
            p.id && onPinClick ? { click: () => onPinClick(p.id!) } : undefined
          }
          keyboard={!!p.id}
        >
          {p.label && (
            <Tooltip
              direction="top"
              offset={
                p.kind === "mine" || p.kind === "you" || p.kind === "drop"
                  ? [0, 0]
                  : [0, -10]
              }
              permanent={p.permanent}
              className={p.kind === "mine" ? "buddy-last-seen" : undefined}
            >
              {p.label}
            </Tooltip>
          )}
        </Marker>
      ))}
    </MapContainer>
  )
}
