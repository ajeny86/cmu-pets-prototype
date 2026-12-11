/* Clue's column → the local model (Ollama) picks which of the page's buttons or links the person's message asks him to
   press, if any, and says what he did. 503 without a local model (e.g. on Vercel): the column then answers by its rules. */

import { ollamaJson } from "@/lib/ai/ollama"

type Act = { n: number; label: string; kind: string; href?: string }
type Said = { from: string; text: string }

const SCHEMA = {
  type: "object",
  properties: { action: { type: "integer" }, reply: { type: "string" } },
  required: ["action", "reply"],
}

function prompt(page: string, acts: Act[]) {
  const list = acts
    .map((a) => `${a.n}. [${a.kind}${a.href ? ` → ${a.href}` : ""}] ${a.label}`)
    .join("\n")
  return `You are Clue, the assistant in a column beside the "${page}" page of the pet app "buddy". These are the buttons and links on that page right now:
${list}

Read the user's latest message (earlier messages are context). If it clearly asks you to press, open, choose, show, save, contact, filter or go to one of these, set "action" to that item's number and "reply" to one short sentence in English saying what you've just done, for example "Done — I've saved this report." or "Here are the found reports."
If it doesn't clearly ask for one of these — a question, a story, something not on the list — set "action" to 0 and "reply" to "".
Never press anything the user didn't ask for. Answer with JSON only.`
}

export async function POST(request: Request) {
  let text: string, page: string, acts: Act[], history: Said[]
  try {
    const b = (await request.json()) as {
      text?: string
      page?: string
      actions?: Act[]
      history?: Said[]
    }
    text = String(b.text ?? "").slice(0, 600)
    page = String(b.page ?? "this").slice(0, 80)
    acts = (Array.isArray(b.actions) ? b.actions : [])
      .slice(0, 80)
      .map((a) => ({
        n: Number(a.n),
        label: String(a.label).slice(0, 90),
        kind: String(a.kind).slice(0, 10),
        href: a.href ? String(a.href).slice(0, 120) : undefined,
      }))
    history = (Array.isArray(b.history) ? b.history : []).slice(-6)
  } catch {
    return Response.json({ error: "Bad request" }, { status: 400 })
  }
  if (!text.trim() || !acts.length)
    return Response.json({ error: "Nothing to do" }, { status: 400 })
  const user = [
    ...history.map(
      (m) =>
        `${m.from === "me" ? "User" : "Clue"}: ${String(m.text).slice(0, 300)}`
    ),
    `Latest message from the user: ${text}`,
  ].join("\n")
  try {
    const raw = (await ollamaJson(
      prompt(page, acts),
      user,
      SCHEMA,
      AbortSignal.any([request.signal, AbortSignal.timeout(25000)])
    )) as {
      action?: unknown
      reply?: unknown
    }
    const n =
      typeof raw.action === "number" && acts.some((a) => a.n === raw.action)
        ? raw.action
        : 0
    const reply =
      typeof raw.reply === "string" ? raw.reply.trim().slice(0, 300) : ""
    return Response.json(
      { action: n, reply: n ? reply : "" },
      { headers: { "Cache-Control": "no-store" } }
    )
  } catch (e) {
    return Response.json(
      { error: "Local AI unavailable", detail: String(e).slice(0, 200) },
      { status: 503 }
    )
  }
}
