"use client"

import { useSyncExternalStore } from "react"

/** Is a big AI-Clue already on the page (an image marked data-big-clue that is shown)? Then the small assistant
    doesn't repeat his avatar. Read when the assistant opens; false while the page is drawn on the server. */
const shown = () => [...document.querySelectorAll("[data-big-clue]")].some((el) => el.getClientRects().length > 0)
const noSubscribe = () => () => {}
export function useBigClueShown() {
  return useSyncExternalStore(noSubscribe, shown, () => false)
}
