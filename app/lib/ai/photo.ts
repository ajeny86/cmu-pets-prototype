/* Photo recognition on the device: MobileNet (ImageNet) in TensorFlow.js, loaded on first use.
   Ported from the prototype's `recognise` / `photoColour` / `shrinkPhoto`. Nothing leaves the browser
   except the one-time model download, which the browser then caches. */

import { KINDS, colourName } from "@/lib/ai/engine"
import { dogSizeVote, sizeUntrusted, type Size } from "@/lib/ai/sizes"
import type { Hair, PhotoLook } from "@/lib/ai/ollama"
import { coatOfBreed } from "@/lib/breeds/infer"

type MobileNet = {
  classify(
    img: HTMLImageElement,
    topk?: number
  ): Promise<{ className: string; probability: number }[]>
  infer(
    img: HTMLImageElement,
    embedding?: boolean
  ): import("@tensorflow/tfjs").Tensor
}

export type Recognition = {
  kind: string | null
  conf?: number
  breed?: string | null
  coat?: "tabby" | null
  /** the coat's type for the report's Coat field (short, long, curly, wiry): the vision model's, or the breed's usual */
  hair?: Hair | null
  /** The size this kind / breed usually is (no scale on a photo): a guess to check, or null to ask. */
  size?: Size | null
  guess?: string
  failed?: boolean
  top?: { className: string; probability: number }[]
  ms?: number
}

let modelP: Promise<MobileNet> | null = null
const CACHE = "indexeddb://buddy-mobilenet-v2"

/** Where the model came from on this page load: the browser's IndexedDB copy, or the network (first time). */
export let modelSource: "cache" | "network" | null = null

export function loadMobilenet() {
  if (!modelP) {
    modelP = (async () => {
      const tf = await import("@tensorflow/tfjs")
      await tf.ready()
      const mobilenet = await import("@tensorflow-models/mobilenet")
      // the saved copy first: after one download the photo AI works offline
      try {
        const m = await mobilenet.load({
          version: 2,
          alpha: 1.0,
          modelUrl: CACHE,
          inputRange: [0, 1],
        })
        modelSource = "cache"
        return m as unknown as MobileNet
      } catch {}
      const m = await mobilenet.load({ version: 2, alpha: 1.0 })
      modelSource = "network"
      try {
        const inner = (
          m as unknown as { model: import("@tensorflow/tfjs").GraphModel }
        ).model
        await inner.save(CACHE)
      } catch {
        // storage blocked or full: it still works, it just downloads again next time
      }
      return m as unknown as MobileNet
    })().catch((e) => {
      modelP = null
      throw e
    })
  }
  return modelP
}

export async function recognise(img: HTMLImageElement): Promise<Recognition> {
  const t0 = performance.now()
  const model = await loadMobilenet()
  const tf = await import("@tensorflow/tfjs")
  const top = await model.classify(img, 10)
  const logits = model.infer(img, false)
  const sm = tf.softmax(logits)
  const probs = Array.from(sm.dataSync())
  logits.dispose()
  sm.dispose()
  const off = probs.length - 1000 // some model versions keep a "background" class at 0
  const p = (i: number) => probs[i + off]
  let best: {
    kind: string
    sum: number
    bi: number
    hasBreeds?: boolean
  } | null = null
  for (const [kind, ranges, hasBreeds] of KINDS) {
    let sum = 0
    let bi = -1
    ranges.forEach(([a, b]) => {
      for (let i = a; i <= b; i++) {
        sum += p(i)
        if (bi < 0 || p(i) > p(bi)) bi = i
      }
    })
    if (!best || sum > best.sum) best = { kind, sum, bi, hasBreeds }
  }
  const ms = Math.round(performance.now() - t0)
  if (!best || best.sum < 0.2)
    return { kind: null, guess: top[0]?.className.split(",")[0], top, ms }
  const hit = top.find((t) => Math.abs(t.probability - p(best.bi)) < 1e-4)
  const raw = hit ? hit.className.split(",")[0].trim() : ""
  const breed =
    best.hasBreeds && raw && p(best.bi) > 0.2
      ? raw.replace(/\b\w/g, (c) => c.toUpperCase())
      : null
  return {
    kind: best.kind,
    conf: best.sum,
    breed:
      breed && !/^(tabby|tiger cat|egyptian cat)$/i.test(breed) ? breed : null,
    coat: /tabby|tiger cat/i.test(raw) ? "tabby" : null,
    size:
      best.kind === "Dog" && !sizeUntrusted(best.bi) ? dogSizeVote(p) : null, // only dogs differ in size
    top,
    ms,
  }
}

/** Main coat colour, read from the centre of the picture where the animal usually is. */
export function photoColour(img: HTMLImageElement) {
  const c = document.createElement("canvas")
  const W = 48
  const H = 48
  c.width = W
  c.height = H
  const x = c.getContext("2d")!
  x.drawImage(img, 0, 0, W, H)
  const px = x.getImageData(W * 0.25, H * 0.25, W * 0.5, H * 0.5).data
  let r = 0
  let g = 0
  let b = 0
  let n = 0
  for (let i = 0; i < px.length; i += 4) {
    r += px[i]
    g += px[i + 1]
    b += px[i + 2]
    n++
  }
  return colourName(r / n, g / n, b / n)
}

/** A small JPEG copy of the photo: fast to analyse and small enough to keep in localStorage. */
export function shrinkPhoto(file: Blob, max = 560): Promise<string> {
  return new Promise((ok) => {
    const url = URL.createObjectURL(file)
    const img = new Image()
    img.onload = () => {
      const k = Math.min(1, max / Math.max(img.width, img.height))
      const c = document.createElement("canvas")
      c.width = Math.round(img.width * k)
      c.height = Math.round(img.height * k)
      c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height)
      try {
        ok(c.toDataURL("image/jpeg", 0.8))
      } catch {
        ok(url)
      }
    }
    img.onerror = () => ok(url)
    img.src = url
  })
}

export function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((ok, bad) => {
    const img = new Image()
    img.crossOrigin = "anonymous"
    img.onload = () => ok(img)
    img.onerror = bad
    img.src = src
  })
}

export type PhotoReading = Recognition & { colour: string | null; look: string }

/** The local vision model (Ollama on this computer, via /api/photo): knows far more breeds than MobileNet
    — a dachshund is a dachshund, and small. Null when it isn't running or takes too long. */
async function lookLocally(img: HTMLImageElement): Promise<PhotoLook | null> {
  try {
    const c = document.createElement("canvas")
    const k = Math.min(
      1,
      560 /
        Math.max(img.naturalWidth || img.width, img.naturalHeight || img.height)
    )
    c.width = Math.round((img.naturalWidth || img.width) * k)
    c.height = Math.round((img.naturalHeight || img.height) * k)
    c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height)
    const res = await fetch("/api/photo", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ image: c.toDataURL("image/jpeg", 0.85) }),
      signal: AbortSignal.timeout(30000),
    })
    return res.ok ? ((await res.json()) as PhotoLook) : null
  } catch {
    return null
  }
}

/** MobileNet answers fast for the kind; the local vision model, when it's there, has the last word on breed and size. */
function merge(r: Recognition, v: PhotoLook | null): Recognition {
  if (!v?.kind) return r
  if (!r.kind)
    return {
      ...r,
      kind: v.kind,
      breed: v.breed,
      size: v.kind === "Dog" ? v.size : null,
      hair: v.coat ?? null,
      failed: false,
    }
  if (r.kind !== v.kind) return r // they disagree on the animal: keep the cautious reading
  return {
    ...r,
    breed: v.breed,
    size: v.kind === "Dog" ? (v.size ?? r.size) : null,
    hair: v.coat ?? null,
  }
}

/** Everything the app reads from one photo: kind, breed, size, colour and a short "look" line. */
export async function readPhoto(src: string): Promise<PhotoReading> {
  const img = await loadImage(src)
  const col = photoColour(img)
  const [fast, local] = await Promise.all([
    recognise(img).catch((): Recognition => ({ kind: null, failed: true })),
    lookLocally(img),
  ])
  const m = merge(fast, local)
  const r = { ...m, hair: m.kind ? (m.hair ?? coatOfBreed(m.breed)) : null }
  const colour = r.kind ? (r.coat === "tabby" ? `${col} tabby` : col) : null
  const look = [r.kind ? r.breed : null, colour].filter(Boolean).join(", ")
  return { ...r, colour, look }
}

/* ---------- comparing two photos (AI Matching) ---------- */

const embeddings = new Map<string, Promise<Float32Array | null>>()

/** The model's "fingerprint" of a photo: its last layer before the labels. Cached per photo. */
function embed(src: string) {
  if (!embeddings.has(src))
    embeddings.set(
      src,
      (async () => {
        try {
          const [img, model] = await Promise.all([
            loadImage(src),
            loadMobilenet(),
          ])
          const t = model.infer(img, true)
          const v = (await t.data()) as Float32Array
          t.dispose()
          return v
        } catch {
          return null
        }
      })()
    )
  return embeddings.get(src)!
}

/** How alike two pet photos look, 0–1 (cosine of their fingerprints); null when it can't be checked.
    A hint, never proof: the same animal in different light can score lower than two look-alikes. */
export async function photoSimilarity(
  a: string,
  b: string
): Promise<number | null> {
  const [x, y] = await Promise.all([embed(a), embed(b)])
  if (!x || !y || x.length !== y.length) return null
  let dot = 0
  let nx = 0
  let ny = 0
  for (let i = 0; i < x.length; i++) {
    dot += x[i] * y[i]
    nx += x[i] * x[i]
    ny += y[i] * y[i]
  }
  return nx && ny ? dot / Math.sqrt(nx * ny) : null
}
