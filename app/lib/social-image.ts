"use client"

/* The missing-pet announcement as two pictures drawn on a canvas from the one saved report:
   - "post": a square, colourful picture for social media, the photo as large as it can be;
   - "poster": a portrait A4 page for printing — white, big contrasting text, little coloured ink.
   The photo frame takes the photo's own shape (portrait, square or landscape), so nobody's picture is cut to its middle.
   Made on this device; nothing is uploaded or posted. */

import { cap, field, type LostDraft } from "@/lib/ai/story"
import { clean, missingDate, ownMarks } from "@/lib/lost-search"
import { toSpecies } from "@/lib/lost-pets/query"

export type PostFormat = "post" | "poster"
export const POST_SIZE: Record<PostFormat, { w: number; h: number; label: string }> = {
  post: { w: 1080, h: 1080, label: "Social media post" },
  poster: { w: 1240, h: 1754, label: "Printable poster (A4)" },
}

const C = { navy: "#10288B", ink: "#111522", grey: "#4a5168", magenta: "#B02FC0", bg: "#fbeafd", soft: "#F5D8FA", white: "#ffffff" }
const EMOJI: Record<string, string> = { dog: "🐶", cat: "🐱", bird: "🐦", rabbit: "🐰" }

export type PostCard = {
  species: string
  name: string | null
  photo: string | null
  details: string[]
  place: string | null
  since: string | null
  contactName: string
  /** Phone and / or email: whatever the owner chose to show. */
  phone: string
  email: string
}

/** What goes on the pictures: the report's clean values only. */
export function postCard(d: LostDraft, contact: { name: string; phone: string; email: string }): PostCard {
  const v = (k: Parameters<typeof field>[1]) => clean(field(d, k).v)
  const species = toSpecies(v("species") || d.species) ?? "pet"
  const look = [v("breed") || d.photoBreed, v("size") && `${v("size").toLowerCase()} size`, v("colour") && `${v("colour").toLowerCase()} coat`].filter(Boolean).join(" · ")
  const marks = clean(ownMarks(d))
  return {
    species,
    name: d.pet?.trim() || null,
    photo: d.lostPhoto,
    details: [look, marks && cap(marks), v("collar") && `Collar: ${v("collar")}`].filter(Boolean) as string[],
    place: [v("lost"), v("city")].filter(Boolean).join(", ") || null,
    since: missingDate(d),
    contactName: contact.name,
    phone: contact.phone,
    email: contact.email,
  }
}

const loadImage = (src: string) =>
  new Promise<HTMLImageElement | null>((ok) => {
    const img = new Image()
    img.crossOrigin = "anonymous"
    img.onload = () => ok(img)
    img.onerror = () => ok(null)
    img.src = src
  })

/** Every line of `text` at the current font, broken to fit `width`. Never cut: nothing is lost. */
function lines(ctx: CanvasRenderingContext2D, text: string, width: number) {
  const out: string[] = []
  let line = ""
  for (const w of text.split(/\s+/)) {
    const next = line ? `${line} ${w}` : w
    if (ctx.measureText(next).width <= width || !line) line = next
    else {
      out.push(line)
      line = w
    }
  }
  if (line) out.push(line)
  return out
}

type Block = { lines: string[]; size: number; weight: number; color: string; gap: number }

/** A text block that fits `width` in at most `max` lines, shrinking the type down to `min` first; at `min` it takes the lines it needs. */
function block(ctx: CanvasRenderingContext2D, family: string, text: string, width: number, o: { size: number; min: number; max: number; weight: number; color: string; gap?: number }): Block {
  let size = o.size
  let out: string[]
  for (;;) {
    ctx.font = `${o.weight} ${size}px ${family}`
    out = lines(ctx, text, width)
    if (out.length <= o.max || size <= o.min) break
    size -= 2
  }
  return { lines: out, size, weight: o.weight, color: o.color, gap: o.gap ?? 0 }
}
const lh = (b: Block) => Math.round(b.size * 1.2)
const heightOf = (bs: Block[]) => bs.reduce((h, b) => h + b.gap + b.lines.length * lh(b), 0)

function drawBlocks(ctx: CanvasRenderingContext2D, family: string, bs: Block[], x: number, y: number) {
  for (const b of bs) {
    y += b.gap
    ctx.font = `${b.weight} ${b.size}px ${family}`
    ctx.fillStyle = b.color
    for (const l of b.lines) {
      ctx.fillText(l, x, y + b.size * 0.92)
      y += lh(b)
    }
  }
  return y
}

/** The photo frame takes the photo's own shape, as large as fits the box. Only very long or very tall photos are trimmed a little. */
function frameFor(img: HTMLImageElement | null, boxW: number, boxH: number) {
  const r = img ? Math.min(1.8, Math.max(0.62, img.width / img.height)) : 1
  const w = Math.min(boxW, boxH * r)
  return { w: Math.round(w), h: Math.round(w / r) }
}

function drawPhoto(ctx: CanvasRenderingContext2D, family: string, img: HTMLImageElement | null, species: string, x: number, y: number, w: number, h: number, radius: number) {
  ctx.save()
  ctx.beginPath()
  ctx.roundRect(x, y, w, h, radius)
  ctx.clip()
  if (img) {
    const s = Math.max(w / img.width, h / img.height)
    ctx.drawImage(img, x + (w - img.width * s) / 2, y + (h - img.height * s) / 2, img.width * s, img.height * s)
  } else {
    ctx.fillStyle = C.soft
    ctx.fillRect(x, y, w, h)
    ctx.font = `${Math.round(Math.min(w, h) * 0.5)}px ${family}`
    ctx.textAlign = "center"
    ctx.textBaseline = "middle"
    ctx.fillText(EMOJI[species] ?? "🐾", x + w / 2, y + h / 2)
    ctx.textAlign = "left"
    ctx.textBaseline = "alphabetic"
  }
  ctx.restore()
}

/** The value that fits one line of `width`, shrinking from `size` (long emails stay whole). */
function fitOne(ctx: CanvasRenderingContext2D, family: string, text: string, width: number, size: number, weight = 800) {
  ctx.font = `${weight} ${size}px ${family}`
  while (size > 24 && ctx.measureText(text).width > width) ctx.font = `${weight} ${(size -= 2)}px ${family}`
  return size
}

/** Draws the announcement and returns it as a PNG. `desk`: the computer's design (Figma D · L13b / L13c) — a white
    card with a navy headline and contact bar, and a plain black-and-white poster; phones and tablets keep the classic one. */
export async function drawMissingPost(card: PostCard, format: PostFormat, desk = false): Promise<Blob> {
  const { w: W, h: H } = POST_SIZE[format]
  const canvas = document.createElement("canvas")
  canvas.width = W
  canvas.height = H
  const ctx = canvas.getContext("2d")!
  const family = getComputedStyle(document.body).fontFamily || "sans-serif"
  try {
    await Promise.all([800, 700, 500].map((w) => document.fonts.load(`${w} 40px ${family}`)))
  } catch {}
  const img = card.photo ? await loadImage(card.photo) : null
  const headline = `MISSING ${card.species === "pet" ? "PET" : card.species.toUpperCase()}`
  const title = card.name || `Have you seen this ${card.species}?`
  const values = [card.phone, card.email].filter(Boolean)
  if (!values.length) values.push("[your phone or email]")
  const how = card.phone && card.email ? "Contact" : card.phone ? "Call or text" : card.email ? "Email" : "Contact"
  const ask = `Seen ${card.name || `this ${card.species}`}? ${how} ${card.contactName}`

  if (format === "post") (desk ? drawPostDesk : drawPost)()
  else (desk ? drawPosterDesk : drawPoster)()
  return new Promise((ok, fail) => canvas.toBlob((b) => (b ? ok(b) : fail(new Error("no image"))), "image/png"))

  /* Computer · square social post (D · L13b): white, "MISSING DOG" in navy with buddy in green, the photo with the name
     and what it looks like beside it, "Last seen near" in lilac, the date under the photo, the contact on a navy bar. */
  function drawPostDesk() {
    const pad = 62
    const inner = W - pad * 2
    const D = { title: "#101036", sub: "#69649a", lilac: "#8052c1", navy: "#10288b", green: "#12a150" }
    ctx.fillStyle = C.white
    ctx.fillRect(0, 0, W, H)

    // the headline and buddy
    const hs = fitOne(ctx, family, headline, inner - 200, 92)
    ctx.textBaseline = "alphabetic"
    ctx.fillStyle = D.navy
    ctx.font = `700 ${hs}px ${family}`
    ctx.fillText(headline, pad, pad + hs * 0.86)
    ctx.textAlign = "right"
    ctx.fillStyle = D.green
    ctx.font = `700 52px ${family}`
    ctx.fillText("buddy", W - pad, pad + hs * 0.86 - 6)
    ctx.textAlign = "left"

    // the contact bar at the bottom
    const askSize = 42
    const valueSize = 42
    const barH = 36 + askSize * 1.25 + values.length * valueSize * 1.25 + 28
    const barY = H - pad - barH
    ctx.fillStyle = D.navy
    ctx.beginPath()
    ctx.roundRect(pad, barY, inner, barH, 31)
    ctx.fill()
    ctx.fillStyle = C.white
    ctx.font = `700 ${fitOne(ctx, family, ask, inner - 84, askSize, 700)}px ${family}`
    ctx.fillText(ask, pad + 42, barY + 36 + askSize * 0.9)
    values.forEach((v, i) => {
      ctx.font = `700 ${fitOne(ctx, family, v, inner - 84, valueSize, 700)}px ${family}`
      ctx.fillText(v, pad + 42, barY + 36 + askSize * 1.25 + valueSize * 1.25 * (i + 1) - valueSize * 0.3)
    })

    // "Missing since" right above the bar
    const sinceSize = 47
    const sinceY = card.since ? barY - 46 : barY
    if (card.since) {
      ctx.fillStyle = D.sub
      ctx.font = `400 ${fitOne(ctx, family, `Missing since ${card.since}`, inner, sinceSize, 400)}px ${family}`
      ctx.fillText(`Missing since ${card.since}`, pad, sinceY)
    }

    // the photo on the left, the name and the details beside it
    const top = pad + hs + 66
    const boxH = (card.since ? sinceY - sinceSize - 40 : barY - 46) - top
    const f = frameFor(img, Math.min(inner * 0.46, boxH * 1.3), boxH)
    drawPhoto(ctx, family, img, card.species, pad, top, f.w, f.h, 36)
    const tx = pad + f.w + 64
    const tw = W - pad - tx
    const looks = (card.details[0] ?? "").split(" · ").filter(Boolean).map(cap)
    const text = (scale: number) => [
      block(ctx, family, title, tw, { size: Math.round((card.name ? 94 : 56) * scale), min: 34, max: 3, weight: 700, color: D.title }),
      ...looks.map((t, i) => block(ctx, family, t, tw, { size: Math.round(42 * scale), min: 24, max: 2, weight: 400, color: D.sub, gap: i ? 6 : 26 })),
      ...card.details.slice(1, 2).map((t) => block(ctx, family, t, tw, { size: Math.round(32 * scale), min: 22, max: 3, weight: 400, color: D.sub, gap: 10 })),
      ...(card.place ? [block(ctx, family, "Last seen near", tw, { size: Math.round(39 * scale), min: 22, max: 1, weight: 700, color: D.lilac, gap: 34 }), block(ctx, family, card.place, tw, { size: Math.round(47 * scale), min: 24, max: 3, weight: 700, color: D.title, gap: 12 })] : []),
    ]
    let scale = 1
    let bs = text(scale)
    while (heightOf(bs) > boxH && scale > 0.5) bs = text((scale -= 0.05))
    drawBlocks(ctx, family, bs, tx, top + Math.max(0, (Math.min(boxH, f.h) - heightOf(bs)) / 2))
  }

  /* Computer · A4 poster (D · L13c): black on white for any printer — "MISSING DOG" and the name in capitals on the
     left, the photo in the middle, what it looks like, where and when, and the contact in big type. */
  function drawPosterDesk() {
    const pad = 90
    const inner = W - pad * 2
    const ink = "#101036"
    ctx.fillStyle = C.white
    ctx.fillRect(0, 0, W, H)

    let y = 88
    const hs = fitOne(ctx, family, headline, inner, 118, 700)
    ctx.fillStyle = ink
    ctx.font = `700 ${hs}px ${family}`
    ctx.fillText(headline, pad, y + hs * 0.86)
    y += Math.round(hs * 1.4)
    if (card.name) {
      const ns = fitOne(ctx, family, card.name.toUpperCase(), inner, 118, 700)
      ctx.font = `700 ${ns}px ${family}`
      ctx.fillText(card.name.toUpperCase(), pad, y + ns * 0.86)
      y += Math.round(ns * 1.4)
    }
    y += 20

    // the contact at the bottom
    const askSize = 55
    const valueSize = values.length > 1 ? 88 : 110
    const contactH = askSize * 1.3 + values.length * valueSize * 1.2
    const contactY = H - 110 - contactH
    ctx.font = `400 ${fitOne(ctx, family, ask, inner, askSize, 400)}px ${family}`
    ctx.fillText(ask, pad, contactY + askSize)
    values.forEach((v, i) => {
      ctx.font = `700 ${fitOne(ctx, family, v, inner, valueSize, 700)}px ${family}`
      ctx.fillText(v, pad, contactY + askSize * 1.3 + valueSize * 1.2 * (i + 1) - valueSize * 0.2)
    })

    // the text under the photo
    const look = card.details[0] ?? ""
    const text = (scale: number) => [
      ...(look ? [block(ctx, family, cap(look), inner, { size: Math.round(63 * scale), min: 34, max: 2, weight: 700, color: ink })] : []),
      ...card.details.slice(1, 2).map((t) => block(ctx, family, t, inner, { size: Math.round(48 * scale), min: 28, max: 2, weight: 400, color: ink, gap: 10 })),
      ...(card.place ? [block(ctx, family, `Last seen in ${card.place}`, inner, { size: Math.round(63 * scale), min: 34, max: 3, weight: 700, color: ink, gap: 30 })] : []),
      ...(card.since ? [block(ctx, family, `Missing since ${card.since}`, inner, { size: Math.round(55 * scale), min: 30, max: 2, weight: 400, color: ink, gap: 18 })] : []),
    ]
    // the photo takes its own shape first (up to about half the room), the text gets smaller only if it must
    const room = contactY - 70 - y
    const f = frameFor(img, inner * 0.8, Math.min(720, room * 0.45))
    let scale = 1
    let bs = text(scale)
    while (heightOf(bs) > room - f.h - 50 && scale > 0.5) bs = text((scale -= 0.05))
    drawPhoto(ctx, family, img, card.species, (W - f.w) / 2, y, f.w, f.h, 0)
    y += f.h + 50
    drawBlocks(ctx, family, bs, pad, y)
  }

  /* Square social post: a magenta headline band, the photo beside the details, the contact at the bottom. */
  function drawPost() {
    const pad = 56
    const inner = W - pad * 2
    ctx.fillStyle = C.bg
    ctx.fillRect(0, 0, W, H)

    // headline band
    const bandH = 150
    ctx.fillStyle = C.magenta
    ctx.fillRect(0, 0, W, bandH)
    ctx.fillStyle = C.white
    const hs = fitOne(ctx, family, headline, inner - 170, 104)
    ctx.textBaseline = "middle"
    ctx.font = `800 ${hs}px ${family}`
    ctx.fillText(headline, pad, bandH / 2 + 4)
    ctx.textAlign = "right"
    ctx.font = `800 40px ${family}`
    ctx.fillText("buddy", W - pad, bandH / 2 + 4)
    ctx.textAlign = "left"
    ctx.textBaseline = "alphabetic"

    // contact, anchored at the bottom
    const askSize = 32
    const valueSize = 50
    const pillH = 44 + askSize * 1.3 + values.length * valueSize * 1.2 + 28
    const pillY = H - pad - pillH
    ctx.fillStyle = C.navy
    ctx.beginPath()
    ctx.roundRect(pad, pillY, inner, pillH, 36)
    ctx.fill()
    ctx.fillStyle = C.white
    ctx.font = `500 ${fitOne(ctx, family, ask, inner - 88, askSize, 500)}px ${family}`
    ctx.fillText(ask, pad + 44, pillY + 40 + askSize)
    values.forEach((v, i) => {
      ctx.font = `800 ${fitOne(ctx, family, v, inner - 88, valueSize)}px ${family}`
      ctx.fillText(v, pad + 44, pillY + 40 + askSize * 1.3 + valueSize * 1.2 * (i + 1))
    })

    // photo on the left, as tall as the space allows; the details beside it
    const top = bandH + 40
    const boxH = pillY - 36 - top
    const f = frameFor(img, inner * 0.6, boxH)
    const fy = top + (boxH - f.h) / 2
    drawPhoto(ctx, family, img, card.species, pad, fy, f.w, f.h, 32)

    const tx = pad + f.w + 36
    const tw = W - pad - tx
    const text = (scale: number) => [
      block(ctx, family, title, tw, { size: Math.round((card.name ? 76 : 54) * scale), min: 34, max: 3, weight: 800, color: C.navy }),
      ...card.details.slice(0, 2).map((t, i) => block(ctx, family, t, tw, { size: Math.round(30 * scale), min: 22, max: 3, weight: 500, color: C.navy, gap: i ? 6 : 16 })),
      ...(card.place ? [block(ctx, family, "Last seen near", tw, { size: Math.round(26 * scale), min: 20, max: 1, weight: 700, color: C.magenta, gap: 24 }), block(ctx, family, card.place, tw, { size: Math.round(34 * scale), min: 22, max: 4, weight: 800, color: C.magenta, gap: 2 })] : []),
      ...(card.since ? [block(ctx, family, `Missing since ${card.since}`, tw, { size: Math.round(30 * scale), min: 22, max: 2, weight: 700, color: C.magenta, gap: 14 })] : []),
    ]
    let scale = 1
    let bs = text(scale)
    while (heightOf(bs) > boxH && scale > 0.6) bs = text((scale -= 0.05))
    drawBlocks(ctx, family, bs, tx, top + Math.max(0, (boxH - heightOf(bs)) / 2))
  }

  /* A4 poster for printing: white page, a big headline, the photo, large contrasting text and an outlined contact. */
  function drawPoster() {
    const pad = 90
    const inner = W - pad * 2
    ctx.fillStyle = C.white
    ctx.fillRect(0, 0, W, H)

    // headline across the page
    let y = 80
    const hs = fitOne(ctx, family, headline, inner, 200)
    ctx.fillStyle = C.magenta
    ctx.font = `800 ${hs}px ${family}`
    ctx.textAlign = "center"
    ctx.fillText(headline, W / 2, y + hs * 0.8)
    ctx.textAlign = "left"
    y += Math.round(hs * 0.95) + 36

    // footer and contact, anchored at the bottom
    const footY = H - 70
    ctx.fillStyle = C.grey
    ctx.font = `700 30px ${family}`
    ctx.fillText("Please share — every view helps", pad, footY)
    ctx.textAlign = "right"
    ctx.fillStyle = C.navy
    ctx.font = `800 34px ${family}`
    ctx.fillText("buddy", W - pad, footY)
    ctx.textAlign = "left"

    const askSize = 42
    const valueSize = values.length > 1 ? 72 : 92
    const boxH = 56 + askSize * 1.3 + values.length * valueSize * 1.18 + 36
    const boxY = footY - 50 - boxH
    ctx.strokeStyle = C.navy
    ctx.lineWidth = 8
    ctx.beginPath()
    ctx.roundRect(pad + 4, boxY, inner - 8, boxH, 32)
    ctx.stroke()
    ctx.fillStyle = C.ink
    ctx.font = `600 ${fitOne(ctx, family, ask, inner - 112, askSize, 600)}px ${family}`
    ctx.fillText(ask, pad + 56, boxY + 50 + askSize)
    ctx.fillStyle = C.navy
    values.forEach((v, i) => {
      ctx.font = `800 ${fitOne(ctx, family, v, inner - 112, valueSize)}px ${family}`
      ctx.fillText(v, pad + 56, boxY + 50 + askSize * 1.3 + valueSize * 1.18 * (i + 1) - 6)
    })

    // the text under the photo: the address is never cut, the type gets smaller instead
    const text = (scale: number) => [
      block(ctx, family, title, inner, { size: Math.round((card.name ? 110 : 76) * scale), min: 44, max: 2, weight: 800, color: C.ink }),
      ...card.details.slice(0, 3).map((t, i) => block(ctx, family, t, inner, { size: Math.round(42 * scale), min: 28, max: 2, weight: 500, color: C.ink, gap: i ? 4 : 14 })),
      ...(card.place ? [block(ctx, family, `Last seen near ${card.place}`, inner, { size: Math.round(48 * scale), min: 30, max: 3, weight: 800, color: C.ink, gap: 26 })] : []),
      ...(card.since ? [block(ctx, family, `Missing since ${card.since}`, inner, { size: Math.round(48 * scale), min: 30, max: 2, weight: 800, color: C.ink, gap: 6 })] : []),
    ]
    let scale = 1
    let bs = text(scale)
    const room = boxY - 44 - y
    // the photo is the main thing: it gets about 60% of the room, the text gets smaller (still large in print) to make way
    while (room - heightOf(bs) - 44 < room * 0.6 && scale > 0.6) bs = text((scale -= 0.05))
    const photoBox = Math.min(860, room - heightOf(bs) - 44)
    const f = frameFor(img, inner, photoBox)
    drawPhoto(ctx, family, img, card.species, (W - f.w) / 2, y, f.w, f.h, 28)
    y += f.h + 44
    // the text sits in the middle of what's left above the contact
    drawBlocks(ctx, family, bs, pad, y + Math.max(0, (boxY - 44 - y - heightOf(bs)) / 2))
  }
}
