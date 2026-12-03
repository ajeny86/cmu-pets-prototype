"use client"

import { useEffect, useState } from "react"
import type { LatLng } from "@/lib/ai/engine"
import { nearbyHelpOnLand, type HelpPlace } from "@/lib/demo-data"

/** The made-up vets, shelters and pet shops around a spot, all on land; empty until they're placed. */
export function useNearbyHelp(from: LatLng | null | undefined): HelpPlace[] {
  const key = from ? `${from[0]},${from[1]}` : ""
  const [got, setGot] = useState<{ key: string; places: HelpPlace[] }>({ key: "", places: [] })
  useEffect(() => {
    if (!key) return
    let live = true
    nearbyHelpOnLand(key.split(",").map(Number) as LatLng).then((places) => live && setGot({ key, places }))
    return () => {
      live = false
    }
  }, [key])
  return got.key === key ? got.places : []
}
