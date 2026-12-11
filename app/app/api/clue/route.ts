/* Clue chat → local Ollama. POST streams the reply as plain text; GET says whether the model is available. */

import type { ChatMsg } from "@/lib/store"
import {
  ndjsonToText,
  ollamaChat,
  ollamaHealth,
  type OllamaMessage,
} from "@/lib/ai/ollama"
import { breedFacts } from "@/lib/breeds/lookup"

export async function GET() {
  return Response.json(await ollamaHealth())
}

export async function POST(request: Request) {
  let messages: OllamaMessage[]
  let context = ""
  try {
    const body = (await request.json()) as {
      messages?: ChatMsg[]
      context?: { page?: unknown; note?: unknown }
    }
    // Clue's column beside a page: the page and what the app shows under his reply, so his words match it
    const page =
      typeof body.context?.page === "string"
        ? body.context.page.slice(0, 80)
        : ""
    const note =
      typeof body.context?.note === "string"
        ? body.context.note.slice(0, 800)
        : ""
    if (page || note)
      context = [
        page &&
          `The user is talking to you in the side column next to the "${page}" page of the app, and can see both. Here keep every reply to one or two short sentences: answer only what they just said, never repeat advice you already gave, and bring up vets or health only if they did.`,
        note,
      ]
        .filter(Boolean)
        .join("\n")
    messages = (body.messages ?? [])
      .filter((m) => m && typeof m.text === "string" && m.text.trim())
      .map((m) => ({
        role: m.from === "me" ? "user" : "assistant",
        content: m.text.slice(0, 2000),
      }))
  } catch {
    return Response.json({ error: "Bad request" }, { status: 400 })
  }
  if (!messages.length || messages.at(-1)?.role !== "user") {
    return Response.json(
      { error: "The last message must be from the user" },
      { status: 400 }
    )
  }

  try {
    // the breed the user named (in the last few messages), from the knowledge base — not from the model's memory
    const said = messages
      .filter((m) => m.role === "user")
      .slice(-3)
      .map((m) => m.content)
      .join("\n")
    const facts = [breedFacts(said), context].filter(Boolean).join("\n\n")
    const body = await ollamaChat(messages, request.signal, facts || undefined)
    return new Response(ndjsonToText(body), {
      headers: {
        "Content-Type": "text/plain; charset=utf-8",
        "Cache-Control": "no-store",
      },
    })
  } catch (e) {
    return Response.json(
      { error: "Local AI unavailable", detail: String(e) },
      { status: 503 }
    )
  }
}
