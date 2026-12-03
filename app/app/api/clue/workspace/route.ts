/* Clue on the search screen → the local model (Ollama) reads what the owner asked and answers with one action
   (lib/workspace-ask). 503 when there is no local model (e.g. on Vercel): the page then reads it by its own rules. */

import { ollamaJson } from "@/lib/ai/ollama"
import { cleanAsk, INTENT_SCHEMA, intentPrompt, notAPlace, type Lookalike } from "@/lib/workspace-ask"

export async function POST(request: Request) {
  let text: string, pet: string, list: Lookalike[], focus: number | null
  try {
    const b = (await request.json()) as { text?: string; pet?: string; animals?: Lookalike[]; focus?: number | null }
    text = String(b.text ?? "").slice(0, 600)
    pet = String(b.pet ?? "your pet").slice(0, 40)
    list = (Array.isArray(b.animals) ? b.animals : []).slice(0, 8)
    focus = typeof b.focus === "number" && b.focus >= 0 && b.focus < list.length ? b.focus : null
  } catch {
    return Response.json({ error: "Bad request" }, { status: 400 })
  }
  if (!text.trim()) return Response.json({ error: "Nothing asked" }, { status: 400 })
  try {
    const raw = await ollamaJson(intentPrompt(pet, list, focus), text, INTENT_SCHEMA, AbortSignal.any([request.signal, AbortSignal.timeout(25000)]))
    const ask = cleanAsk(raw, list.length)
    if (!ask) return Response.json({ error: "Unclear answer" }, { status: 502 })
    // "a route to Max from the report": the pet's name or the report isn't a place — it's where the pet went missing
    if (ask.action === "route" && ask.place && notAPlace(ask.place, pet)) Object.assign(ask, { place: null, lastSeen: true })
    return Response.json(ask, { headers: { "Cache-Control": "no-store" } })
  } catch (e) {
    return Response.json({ error: "Local AI unavailable", detail: String(e).slice(0, 200) }, { status: 503 })
  }
}
