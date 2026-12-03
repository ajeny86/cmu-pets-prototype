/* GET /api/lost-pets/search — public, read-only: published reports, no personal details.
   ?q=ginger cat Arroios            free text
   &status=found,sighted            one or more (sighted = spotted); all by default
   &species=cat &breed=siamese &colour=ginger &size=small
   &area=Arroios &city=Lisbon       a neighbourhood (or a landmark in it), a city
   &since=7d &until=2026-12-01      when it was found / seen / lost
   &limit=10                        up to 50
   Each result has a page url and, when there is one, a public photo_url. */

import { CORS, siteOrigin } from "@/lib/lost-pets/origin"
import { filterReports, reportJson } from "@/lib/lost-pets/query"

export async function GET(request: Request) {
  const p = new URL(request.url).searchParams
  const origin = siteOrigin(request)
  const limit = Math.min(50, Math.max(1, Number(p.get("limit")) || 10))
  const { results, ignored } = filterReports({
    q: p.get("q"),
    status: p.get("status"),
    species: p.get("species"),
    breed: p.get("breed"),
    colour: p.get("colour") ?? p.get("color"),
    size: p.get("size"),
    area: p.get("area"),
    city: p.get("city"),
    since: p.get("since"),
    until: p.get("until"),
  })
  return Response.json(
    {
      count: Math.min(limit, results.length),
      total: results.length,
      ...(ignored.length ? { ignored_filters: ignored } : {}),
      results: results.slice(0, limit).map((r) => reportJson(r, origin)),
    },
    { headers: { ...CORS, "Cache-Control": "no-store" } }
  )
}

export function OPTIONS() {
  return new Response(null, { status: 204, headers: CORS })
}
