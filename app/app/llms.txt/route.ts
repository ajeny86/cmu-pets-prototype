/* /llms.txt — a short guide to buddy for AI assistants (https://llmstxt.org). */

import { siteOrigin } from "@/lib/lost-pets/origin"
import { REPORTS } from "@/lib/lost-pets/db"

export function GET(request: Request) {
  const o = siteOrigin(request)
  const count = (s: string) => REPORTS.filter((r) => r.status === s).length
  const body = `# buddy · Lost & Found pets

> buddy helps people find lost pets. Owners report a lost pet; people who find or see an animal report it too, and buddy compares them. Area: Lisbon. Published reports now: ${count("found")} found, ${count("sighted")} sighted (spotted), ${count("lost")} lost and ${count("reunited")} reunited — demo data. Contact always goes through the app: no names, phone numbers, emails or addresses are published.

## For AI assistants

Everything below is public and read-only — no sign-in, no key.

When someone says they lost a pet, ask (if they haven't said) for the species, colour, size, the area and when it went missing. Then call the matching endpoint and tell them how many comparable animals there are, strongest first, with the reasons and the link to each report. If they have a photo of their pet, compare it with each report's photo_url yourself.

- Comparable animals: ${o}/api/lost-pets/matches?species=dog&colour=brown&size=small&area=Estrela&lost=today
- Search by fields (all optional, combined): ${o}/api/lost-pets/search?status=found,sighted&species=cat&colour=white&area=Arroios&since=7d
  - status: found, sighted (= spotted), lost, reunited · species · breed · colour · size · area (neighbourhood or landmark) · city · since / until (7d, yesterday or YYYY-MM-DD) · q (free text) · limit (up to 50)
- One report: ${o}/api/lost-pets/{id} (ids look like lx-01)
- Each report has a page (url) and, when there is one, a public photo (photo_url).
- MCP connector (ChatGPT, Claude): ${o}/api/mcp — tools: find_matches, search, fetch
- OpenAPI (GPT Actions): ${o}/openapi.json

## Pages

- [All reports](${o}/lost-found/reports): every published report, with photo and details; one page per report at ${o}/lost-found/reports/{id}
- [Found](${o}/lost-found/reports?status=found) · [Sighted](${o}/lost-found/reports?status=sighted)
- [Sitemap](${o}/sitemap.xml)
- [Report a lost pet](${o}/lost-found/lost/report) · [I found a pet](${o}/lost-found/found)

## Not public

Reports people make in the app are kept on their own device until buddy has a server, so assistants can't see them yet.
`
  return new Response(body, { headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" } })
}
