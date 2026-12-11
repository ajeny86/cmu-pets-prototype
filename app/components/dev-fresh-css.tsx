"use client"

import { useEffect } from "react"

/**
 * Local development only (never in a build): Safari kept showing an old copy of the dev server's stylesheet after a
 * reload — the file keeps one name while its content changes — so new styles looked lost on screen while the code
 * was fine. After each page load this fetches every stylesheet again, bypassing the browser's cache, and if what the
 * page shows differs from what the server sends now, loads the fresh one. A page restored from the back/forward
 * cache is reloaded for the same reason.
 */
export function DevFreshCss() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "development") return
    const onShow = (e: PageTransitionEvent) => {
      if (e.persisted) location.reload()
    }
    window.addEventListener("pageshow", onShow)
    const serialize = (rules: CSSRuleList) =>
      Array.from(rules, (r) => r.cssText).join("\n")
    const links = Array.from(
      document.querySelectorAll<HTMLLinkElement>(
        'link[rel="stylesheet"][href*="/_next/static/"]'
      )
    )
    for (const link of links) {
      void (async () => {
        try {
          const fresh = await (
            await fetch(link.href, { cache: "reload" })
          ).text()
          const sheet = new CSSStyleSheet()
          sheet.replaceSync(fresh)
          const shown = link.sheet
          if (!shown || serialize(shown.cssRules) === serialize(sheet.cssRules))
            return
          const url = new URL(link.href)
          url.searchParams.set("fresh", String(Date.now()))
          link.href = url.toString()
        } catch {
          // dev only: if the check fails, the page simply keeps what it has
        }
      })()
    }
    return () => window.removeEventListener("pageshow", onShow)
  }, [])
  return null
}
