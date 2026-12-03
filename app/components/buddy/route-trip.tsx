"use client"

/* A route from where you are to a spot, drawn on buddy's own map (lib/routing): the state and the panel over the map.
   Used by the search workspace's map and the "last seen here" map. */

import { useRef, useState } from "react"

import { cn } from "@/lib/utils"
import type { LatLng } from "@/lib/ai/engine"
import { fmtKm } from "@/lib/demo-data"
import {
  buildRoute,
  TRAVEL_MODES,
  type BuiltRoute,
  type TravelMode,
} from "@/lib/routing"
import { textBtn } from "@/components/buddy/lost-search"

/** The route on the map: where to, how, and how far along building it is. */
export type Trip = {
  to: LatLng
  label: string
  mode: TravelMode
  /** Put a pin at the end (a tapped spot, a place Clue found) — the other ends already have one. */
  pin: boolean
  status: "finding" | "ok" | "none" | "noloc" | "error"
  route?: BuiltRoute
}

/** "1 h 12 min", "25 min". */
export const fmtMin = (m: number) =>
  m >= 60
    ? `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ""}`
    : `${m} min`

/** One route at a time: go() asks where you are (each time, so it's current), then the routing service. */
export function useTrip({
  onStart,
  onLocated,
}: { onStart?: () => void; onLocated?: (ll: LatLng) => void } = {}) {
  const [trip, setTrip] = useState<Trip | null>(null)
  // public transport: the steps fold away, so the panel doesn't cover the route
  const [steps, setSteps] = useState(false)
  const req = useRef<AbortController | null>(null)
  const go = (to: LatLng, label: string, mode: TravelMode, pin = false) => {
    req.current?.abort()
    const ctl = new AbortController()
    req.current = ctl
    setSteps(false)
    setTrip({ to, label, mode, pin, status: "finding" })
    onStart?.()
    const done = (patch: Partial<Trip>) =>
      !ctl.signal.aborted && setTrip((t) => (t ? { ...t, ...patch } : t))
    if (!navigator.geolocation) return done({ status: "noloc" })
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        if (ctl.signal.aborted) return
        const from: LatLng = [pos.coords.latitude, pos.coords.longitude]
        onLocated?.(from)
        buildRoute(from, to, mode, ctl.signal)
          .then((route) =>
            done(route ? { status: "ok", route } : { status: "none" })
          )
          .catch(() => done({ status: "error" }))
      },
      () => done({ status: "noloc" }),
      { timeout: 10000, maximumAge: 60000 }
    )
  }
  const end = () => {
    req.current?.abort()
    setTrip(null)
  }
  return { trip, steps, setSteps, go, end }
}

/** The route panel over the map: how (walk / drive / public transport), how long, and — by public transport — the steps. */
export function TripSheet({ t }: { t: ReturnType<typeof useTrip> }) {
  const { trip, steps, setSteps, go, end } = t
  if (!trip) return null
  return (
    <div
      className="absolute inset-x-2 bottom-2 z-[600] flex flex-col gap-2 rounded-[18px] bg-white p-3 shadow-[0_10px_30px_rgb(16_40_139/0.22)]"
      role="dialog"
      aria-label={`Route to ${trip.label}`}
    >
      <button
        type="button"
        onClick={end}
        aria-label="Close"
        className="absolute top-2 right-3 cursor-pointer text-lg leading-none text-muted-foreground hover:text-navy"
      >
        ×
      </button>
      <b className="pr-6 text-[14.5px] leading-[18px]">Route to {trip.label}</b>
      <div
        role="radiogroup"
        aria-label="How are you going"
        className="flex flex-wrap gap-1.5"
      >
        {TRAVEL_MODES.map(([mode, name]) => (
          <button
            key={mode}
            type="button"
            role="radio"
            aria-checked={trip.mode === mode}
            onClick={() => go(trip.to, trip.label, mode, trip.pin)}
            className={cn(
              "cursor-pointer rounded-full px-3 py-1.5 text-[12.5px] font-bold",
              trip.mode === mode
                ? "bg-navy text-white"
                : "bg-tint text-navy hover:bg-tint-2"
            )}
          >
            {name}
          </button>
        ))}
      </div>
      <div
        role="status"
        className="flex flex-col gap-1 text-[13px] leading-[18px]"
      >
        {trip.status === "finding" && (
          <span className="text-muted-foreground">Finding the way…</span>
        )}
        {trip.status === "noloc" && (
          <span className="text-navy">
            I need your location to start the route from where you are. Allow
            location for this site, then{" "}
            <button
              type="button"
              className={textBtn}
              onClick={() => go(trip.to, trip.label, trip.mode, trip.pin)}
            >
              try again
            </button>
            .
          </span>
        )}
        {trip.status === "none" && (
          <span className="text-navy">
            {trip.mode === "transit"
              ? "No public transport between here and there right now — try walking or driving."
              : "I couldn’t find a way there. Try another way of getting there."}
          </span>
        )}
        {trip.status === "error" && (
          <span className="text-navy">
            The route service didn’t answer.{" "}
            <button
              type="button"
              className={textBtn}
              onClick={() => go(trip.to, trip.label, trip.mode, trip.pin)}
            >
              Try again
            </button>
          </span>
        )}
        {trip.status === "ok" && trip.route && (
          <>
            <span className="text-[15px] font-extrabold text-navy">
              {fmtMin(trip.route.minutes)} · {fmtKm(trip.route.km)}
              {trip.route.leaveAt && (
                <span className="font-semibold text-muted-foreground">
                  {" "}
                  · leave at {trip.route.leaveAt}
                </span>
              )}
            </span>
            {trip.route.legs && (
              <button
                type="button"
                aria-expanded={steps}
                onClick={() => setSteps(!steps)}
                className={cn(textBtn, "self-start text-[13px]")}
              >
                {steps
                  ? "Hide the steps ▴"
                  : `Steps: ${trip.route.legs
                      .filter((l) => !l.walk)
                      .map((l) => l.label)
                      .join(", ")} ▾`}
              </button>
            )}
            {trip.route.legs && steps && (
              <ol className="flex flex-col gap-0.5 text-navy">
                {trip.route.legs.map((l, i) => (
                  <li key={i}>
                    <b>{l.label}</b> · {fmtMin(l.minutes)}
                    {!l.walk && l.to ? ` · to ${l.to}` : ""}
                  </li>
                ))}
              </ol>
            )}
            <span className="text-[11.5px] text-muted-foreground">
              {trip.route.credit}
            </span>
          </>
        )}
      </div>
    </div>
  )
}
