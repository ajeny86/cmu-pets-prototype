/* How the computer's Clue column was left — hidden, beside the page (split) or across the whole window (expanded) —
   and how wide. Kept in a cookie, so a reload opens the page the same way: the server reads it (app/layout) and the
   first paint already has the column (or not), with no jump. Not personal data: just the view. */

export const CLUE_COOKIE = "buddy-clue-view"
export const CLUE_MIN = 320
// 10 % wider than the first try (400 px)
export const CLUE_START = 440
// the divider's own strip, between the page and Clue's column
export const CLUE_GRIP = 20
export type ClueMode = "split" | "hidden" | "expanded"
export type ClueView = { mode: ClueMode; w: number }

/** The column's width: what the person set — but when the window narrows, the page beside it keeps at least ~700 px
    (the column gives way down to MIN), and below that the page shrinks; it never goes under the column */
export const clueCol = (w: number) => `min(${w}px, max(${CLUE_MIN}px, 100vw - 720px))`

/** "split:440" → the view; anything else → the default (split, 440 px) */
export function readClueView(v: string | undefined): ClueView {
  const [m, n] = (v ?? "").split(":")
  const mode: ClueMode = m === "hidden" || m === "expanded" ? m : "split"
  const w = Number(n)
  return { mode, w: Number.isFinite(w) && w >= CLUE_MIN && w <= 2000 ? Math.round(w) : CLUE_START }
}

export function saveClueView(v: ClueView) {
  document.cookie = `${CLUE_COOKIE}=${v.mode}:${Math.round(v.w)}; path=/; max-age=31536000; samesite=lax`
}
