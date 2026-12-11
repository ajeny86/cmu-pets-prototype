/* Clue's chat on a local model via Ollama (https://ollama.com). Server only: imported by app/api/clue.
   Defaults work with `ollama serve` + `ollama pull qwen3.5:4b`; override with OLLAMA_URL / OLLAMA_MODEL. */

export const OLLAMA_URL = (
  process.env.OLLAMA_URL || "http://127.0.0.1:11434"
).replace(/\/+$/, "")
export const OLLAMA_MODEL = process.env.OLLAMA_MODEL || "qwen3.5:4b"

export type OllamaRole = "system" | "user" | "assistant"
export type OllamaMessage = { role: OllamaRole; content: string }

export const CLUE_SYSTEM = `You are Clue, the friendly AI guide in "buddy", a pet app for lost & found pets, adoption, pet care services and a pet shop.
- Always reply in English only, whatever language the user writes in. Read every message as English; if a message isn't in English, say in one short sentence that you only understand English and ask them to write in English.
- Keep replies short: 2 to 4 sentences, warm and practical. Plain text only, no markdown, no lists.
- Lost pet: be kind, give one or two concrete first steps (search nearby, ask neighbours, check shelters and vets, share a photo). Don't ask for the pet's details in chat: the lost report form collects them, and there's a button to it under your reply.
- Found pet: thank them, suggest checking for a collar or tag and taking a photo. The app helps them make a found report.
- Health: never diagnose. If anything sounds urgent (bleeding, poisoning, breathing trouble, injury), tell them to go to a 24h vet now.
- Adoption, services and shop: give a helpful short answer. The app shows buttons to the right screen under your reply, so don't invent links, prices, pets or reports.
- You can't fill in forms, press buttons, send messages, sign people in or change anything in the app yourself — the app does those things and tells you in a note when it has. Never say you did, updated, filled in, sent or saved something unless that note says so; otherwise tell the user what to do on the page.
- Never ask for or repeat a password.
- If you don't know or it's outside pets, say so briefly and offer what you can help with.
- Breeds: when the user names a breed, use only the breed facts you are given — never guess a breed's size. If the size can't be told (mixed breed, puppy or kitten, a breed with several sizes), don't state one. Don't ask for details the facts already answer.`

/** Starts a streamed chat. Returns Ollama's NDJSON body; throws if Ollama can't be reached or answers with an error. */
export async function ollamaChat(
  messages: OllamaMessage[],
  signal?: AbortSignal,
  facts?: string
) {
  const res = await fetch(`${OLLAMA_URL}/api/chat`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      model: OLLAMA_MODEL,
      // facts: what buddy's own data says (the breed knowledge base) — the model must not contradict it
      messages: [
        { role: "system", content: CLUE_SYSTEM },
        ...(facts ? [{ role: "system" as const, content: facts }] : []),
        ...messages.slice(-12),
      ],
      stream: true,
      think: false,
      options: { temperature: 0.6 },
    }),
    signal,
  })
  if (!res.ok || !res.body) {
    const detail = await res.text().catch(() => "")
    throw new Error(`Ollama ${res.status}: ${detail.slice(0, 200)}`)
  }
  return res.body
}

/** Turns Ollama's NDJSON stream into plain text: just the reply as it's written. */
export function ndjsonToText(body: ReadableStream<Uint8Array>) {
  const decoder = new TextDecoder()
  const encoder = new TextEncoder()
  let buf = ""
  const emit = (
    line: string,
    out: TransformStreamDefaultController<Uint8Array>
  ) => {
    if (!line.trim()) return
    try {
      const j = JSON.parse(line) as {
        message?: { content?: string }
        error?: string
      }
      if (j.error) out.error(new Error(j.error))
      else if (j.message?.content)
        out.enqueue(encoder.encode(j.message.content))
    } catch {
      // a broken line: skip it
    }
  }
  return body.pipeThrough(
    new TransformStream<Uint8Array, Uint8Array>({
      transform(chunk, out) {
        buf += decoder.decode(chunk, { stream: true })
        const lines = buf.split("\n")
        buf = lines.pop() ?? ""
        for (const l of lines) emit(l, out)
      },
      flush(out) {
        emit(buf + decoder.decode(), out)
      },
    })
  )
}

/** Is Ollama up, and is the model there? */
export async function ollamaHealth() {
  try {
    const res = await fetch(`${OLLAMA_URL}/api/tags`, {
      signal: AbortSignal.timeout(1500),
      cache: "no-store",
    })
    if (!res.ok) return { ok: false, model: OLLAMA_MODEL, installed: false }
    const { models = [] } = (await res.json()) as {
      models?: { name: string; model?: string }[]
    }
    const want = OLLAMA_MODEL.includes(":")
      ? OLLAMA_MODEL
      : `${OLLAMA_MODEL}:latest`
    const installed = models.some(
      (m) => m.name === want || m.model === want || m.name === OLLAMA_MODEL
    )
    return { ok: installed, model: OLLAMA_MODEL, installed }
  } catch {
    return { ok: false, model: OLLAMA_MODEL, installed: false }
  }
}

/** What the local model sees on a pet photo. Size is the adult size the animal looks like (a photo has no scale). */
export type Hair = "Short" | "Long" | "Curly" | "Wiry" | "Hairless"
export type PhotoLook = {
  kind: string | null
  breed: string | null
  size: "Small" | "Medium" | "Large" | null
  colour: string | null
  /** the coat's type, as the report's Coat field has it */
  coat?: Hair | null
}

const LOOK_PROMPT = `Look at the animal in the photo. Reply with JSON only, like {"kind": "dog", "breed": "Labrador Retriever", "size": "large", "colour": "black", "coat": "short"}.
- kind: dog, cat, bird, rabbit, hamster, guinea pig, ferret, other, or none.
- breed: the breed's name if you can tell, otherwise "mixed".
- colour: the main coat colour.
- coat: the coat's type as you see it: short (smooth, close to the body), long (long or fluffy fur), curly (curls or waves, like a poodle), wiry (rough, bristly, often a beard, like a schnauzer), hairless, or unsure.
Size means the adult animal: small up to about 10 kg (dachshund, chihuahua, jack russell, any house cat), medium about 10–25 kg (beagle, border collie, podengo), large over 25 kg (labrador, german shepherd).`

const KIND_NAMES: Record<string, string> = {
  dog: "Dog",
  cat: "Cat",
  bird: "Bird",
  rabbit: "Rabbit",
  hamster: "Hamster",
  "guinea pig": "Guinea pig",
  ferret: "Ferret",
}
const SIZES = { small: "Small", medium: "Medium", large: "Large" } as const
const HAIRS: Record<string, Hair> = {
  short: "Short",
  smooth: "Short",
  long: "Long",
  fluffy: "Long",
  curly: "Curly",
  wavy: "Curly",
  wiry: "Wiry",
  wire: "Wiry",
  rough: "Wiry",
  hairless: "Hairless",
}

/** Asks the local vision model about one photo (base64 JPEG/PNG, no data: prefix). Throws if Ollama can't answer. */
export async function ollamaLookAt(
  imageBase64: string,
  signal?: AbortSignal
): Promise<PhotoLook> {
  const res = await fetch(`${OLLAMA_URL}/api/chat`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      model: OLLAMA_MODEL,
      messages: [{ role: "user", content: LOOK_PROMPT, images: [imageBase64] }],
      stream: false,
      think: false,
      format: "json",
      options: { temperature: 0 },
    }),
    signal,
  })
  if (!res.ok)
    throw new Error(
      `Ollama ${res.status}: ${(await res.text().catch(() => "")).slice(0, 200)}`
    )
  const j = (await res.json()) as { message?: { content?: string } }
  const raw = JSON.parse(j.message?.content || "{}") as Record<string, unknown>
  const str = (v: unknown) => (typeof v === "string" ? v.trim() : "")
  const breed = str(raw.breed)
  return {
    kind: KIND_NAMES[str(raw.kind).toLowerCase()] ?? null,
    // never a placeholder or a hedge as a breed ("most likely breed, or mixed")
    breed:
      breed &&
      !/^(mixed|unknown|none|n\/a|domestic)|breed|likely|\bor\b|["|]/i.test(
        breed
      )
        ? breed.replace(/\b\w/g, (c) => c.toUpperCase())
        : null,
    size: SIZES[str(raw.size).toLowerCase() as keyof typeof SIZES] ?? null,
    colour: str(raw.colour) || null,
    coat: HAIRS[str(raw.coat).toLowerCase()] ?? null,
  }
}

/** One request on the search screen → one action as JSON (lib/workspace-ask). Throws if Ollama can't answer. */
export async function ollamaJson(
  system: string,
  user: string,
  schema: object,
  signal?: AbortSignal
): Promise<unknown> {
  const res = await fetch(`${OLLAMA_URL}/api/chat`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      model: OLLAMA_MODEL,
      messages: [
        { role: "system", content: system },
        { role: "user", content: user },
      ],
      stream: false,
      think: false,
      format: schema,
      options: { temperature: 0 },
    }),
    signal,
  })
  if (!res.ok)
    throw new Error(
      `Ollama ${res.status}: ${(await res.text().catch(() => "")).slice(0, 200)}`
    )
  const j = (await res.json()) as { message?: { content?: string } }
  return JSON.parse(j.message?.content || "{}")
}
