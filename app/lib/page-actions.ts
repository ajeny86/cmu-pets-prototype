/* Clue's column, computer: what the person can press on the page beside it — every visible button and link in the
   page's <main> — so the local model can do what they ask ("save this report", "show me the found ones", "contact the
   finder") without each command being written in by hand. Browser only. */

export type PageAction = {
  n: number
  label: string
  kind: "link" | "button"
  href?: string
  el: HTMLElement
}

/** Never pressed for the person: they do these themselves */
const SKIP = /\b(sign out|log out|delete)\b/i

/** The buttons and links the person can see on the page now, numbered from 1 (the same thing twice: once) */
export function pageActions(): PageAction[] {
  const seen = new Set<string>()
  const out: PageAction[] = []
  for (const el of document.querySelectorAll<HTMLElement>(
    "main a[href], main button, main [role=button], main summary"
  )) {
    if (
      !el.getClientRects().length ||
      el.closest("aside, [role=status], [aria-hidden=true]")
    )
      continue
    if (
      (el as HTMLButtonElement).disabled ||
      el.getAttribute("aria-disabled") === "true"
    )
      continue
    const text = (
      el.getAttribute("aria-label") ||
      el.innerText ||
      el.title ||
      ""
    )
      .replace(/\s+/g, " ")
      .trim()
    if (!text || SKIP.test(text)) continue
    const pressed =
      el.getAttribute("aria-pressed") === "true" ||
      el.getAttribute("aria-current") === "page"
    const label = (pressed ? `${text} (selected now)` : text).slice(0, 90)
    const href =
      el instanceof HTMLAnchorElement
        ? (el.getAttribute("href") ?? undefined)
        : undefined
    const id = `${label}|${href ?? ""}`
    if (seen.has(id)) continue
    seen.add(id)
    out.push({
      n: out.length + 1,
      label,
      kind: href ? "link" : "button",
      href,
      el,
    })
    if (out.length >= 80) break
  }
  return out
}

/** Presses it as the person would, and lights it up for a moment so they see what happened */
export function press(a: PageAction) {
  a.el.setAttribute("data-clue-spot", "")
  setTimeout(() => a.el.removeAttribute("data-clue-spot"), 4000)
  a.el.click()
  // then into view, after the next frames: a section that opens keeps its heading where it was in a frame of its own,
  // which would stop a scroll started before it. A section's heading goes to the top, so what opened shows under it
  const heading = a.el.closest<HTMLElement>("h1, h2, h3")
  requestAnimationFrame(() =>
    requestAnimationFrame(() => {
      const el = heading ?? a.el
      if (el.isConnected)
        el.scrollIntoView({ behavior: "smooth", block: heading ? "start" : "center" })
    })
  )
}
