/* Browser side of Clue's chat: streams a reply from app/api/clue (local Ollama). */

import type { ChatMsg } from "@/lib/store"

export type ClueStatus = { ok: boolean; model: string; installed: boolean }

/** Streams Clue's reply, calling `onChunk` as text arrives. Throws if the local model isn't available. */
export async function streamClue(
  history: ChatMsg[],
  onChunk: (text: string) => void,
  signal?: AbortSignal,
  /** Clue's column beside a page: which page, and what the app shows under his reply (a button, a highlight) */
  context?: { page?: string; note?: string }
) {
  const res = await fetch("/api/clue", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      messages: history.map(({ from, text }) => ({ from, text })),
      context,
    }),
    signal,
  })
  if (!res.ok || !res.body) throw new Error(`Clue ${res.status}`)
  const reader = res.body.getReader()
  const decoder = new TextDecoder()
  let all = ""
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    const t = decoder.decode(value, { stream: true })
    if (t) {
      all += t
      onChunk(t)
    }
  }
  if (!all.trim()) throw new Error("Clue: empty reply")
  return all
}

export async function clueStatus(): Promise<ClueStatus | null> {
  try {
    const res = await fetch("/api/clue", { cache: "no-store" })
    return res.ok ? ((await res.json()) as ClueStatus) : null
  } catch {
    return null
  }
}

/** Clue's column: which of the page's buttons or links (numbered) the message asks him to press — 0 for none — and
    what he says about it. Null when the local model isn't there or can't tell. */
export async function pickAction(
  text: string,
  page: string,
  history: ChatMsg[],
  actions: { n: number; label: string; kind: string; href?: string }[],
  signal?: AbortSignal
): Promise<{ action: number; reply: string } | null> {
  try {
    const res = await fetch("/api/clue/act", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        text,
        page,
        actions,
        history: history.map(({ from, text }) => ({ from, text })),
      }),
      signal,
    })
    return res.ok
      ? ((await res.json()) as { action: number; reply: string })
      : null
  } catch {
    return null
  }
}
