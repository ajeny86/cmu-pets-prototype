/* Pet photo → what the local vision model sees (kind, breed, adult size). The photo goes only to Ollama on
   this computer. POST { image: "data:image/jpeg;base64,…" } → PhotoLook; 503 when the local model isn't there. */

import { ollamaLookAt } from "@/lib/ai/ollama"
import { withBreedFacts } from "@/lib/breeds/infer"

const MAX_CHARS = 3_000_000 // a shrunk photo is ~50–150 KB; this is plenty

export async function POST(request: Request) {
  let image = ""
  try {
    image = String(((await request.json()) as { image?: unknown }).image ?? "")
  } catch {
    return Response.json({ error: "Bad request" }, { status: 400 })
  }
  const m = /^data:image\/(jpeg|png);base64,([A-Za-z0-9+/=]+)$/.exec(image)
  if (!m || image.length > MAX_CHARS) return Response.json({ error: "Send a JPEG or PNG photo as a data URL" }, { status: 400 })
  try {
    return Response.json(withBreedFacts(await ollamaLookAt(m[2], request.signal)))
  } catch (e) {
    return Response.json({ error: "Local AI unavailable", detail: String(e).slice(0, 300) }, { status: 503 })
  }
}
