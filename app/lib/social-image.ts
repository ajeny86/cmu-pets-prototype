"use client"

/* The missing-pet announcement as a picture, drawn on a canvas from the saved report: ready to share to stories
   (1080×1920) or a feed (1080×1350). Made on this device; nothing is uploaded or posted. */

import { cap, field, type LostDraft } from "@/lib/ai/story"
import { clean, missingDate, ownMarks } from "@/lib/lost-search"
import { toSpecies } from "@/lib/lost-pets/query"

export type PostFormat = "story" | "post" | "poster"
export const POST_SIZE: Record<PostFormat, { w: number; h: number; label: string }> = {
  story: { w: 1080, h: 1920, label: "Story" },
  post: { w: 1080, h: 1350, label: "Feed post" },
  poster: { w: 1240, h: 1754, label: "Poster (A4)" },
}

const C = { navy: "#10288B", muted: "#5a6696", magenta: "#B02FC0", bg: "#fbeafd", soft: "#F5D8FA", white: "#ffffff" }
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

/** What goes on the picture: the report's clean values only. */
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

/** Lines of `text` that fit `width`, at most `max` (the last one ends with … if cut). */
function wrap(ctx: CanvasRenderingContext2D, text: string, width: number, max: number) {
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
  if (out.length <= max) return out
  const cut = out.slice(0, max)
  let last = cut[max - 1]
  while (last && ctx.measureText(`${last}…`).width > width) last = last.slice(0, -1)
  cut[max - 1] = `${last.trimEnd()}…`
  return cut
}

/** Draws the announcement and returns it as a PNG. */
export async function drawMissingPost(card: PostCard, format: PostFormat): Promise<Blob> {
  const { w: W, h: H } = POST_SIZE[format]
  // stories hide the top and bottom ~220px under the app's own buttons; a poster gets a print margin
  const L = { story: { top: 230, bottom: 250, k: 1.2, photo: 860, lines: 4 }, post: { top: 64, bottom: 64, k: 1, photo: 560, lines: 3 }, poster: { top: 90, bottom: 90, k: 1.3, photo: 820, lines: 4 } }[format]
  const canvas = document.createElement("canvas")
  canvas.width = W
  canvas.height = H
  const ctx = canvas.getContext("2d")!
  const family = getComputedStyle(document.body).fontFamily || "sans-serif"
  const font = (size: number, weight = 700) => `${weight} ${size}px ${family}`
  try {
    await Promise.all([document.fonts.load(font(40, 800)), document.fonts.load(font(40, 700)), document.fonts.load(font(40, 500))])
  } catch {}

  const pad = format === "poster" ? 90 : 72
  const inner = W - pad * 2
  const { top, bottom } = L

  ctx.fillStyle = C.bg
  ctx.fillRect(0, 0, W, H)

  // tag: MISSING DOG
  let y = top
  const tag = `MISSING ${card.species === "pet" ? "PET" : card.species.toUpperCase()}`
  const ts = format === "poster" ? 1.4 : 1
  const th = Math.round(84 * ts)
  ctx.font = font(Math.round(46 * ts), 800)
  const tagW = ctx.measureText(tag).width + 64 * ts
  ctx.fillStyle = C.magenta
  ctx.beginPath()
  ctx.roundRect(pad, y, tagW, th, th / 2)
  ctx.fill()
  ctx.fillStyle = C.white
  ctx.textBaseline = "middle"
  ctx.fillText(tag, pad + 32 * ts, y + th / 2 + 2)
  ctx.textBaseline = "alphabetic"
  y += th + 36

  // contact block, anchored at the bottom
  const k = L.k
  const values = [card.phone, card.email].filter(Boolean)
  if (!values.length) values.push("[your phone or email]")
  const valueSize = Math.round(58 * k)
  const pillH = Math.round(176 * k) + (values.length - 1) * Math.round(valueSize * 1.2)
  const footH = 70
  const pillY = H - bottom - footH - pillH
  const body = Math.round(40 * k)
  const lh = Math.round(body * 1.35)
  const title = card.name || `Have you seen this ${card.species}?`
  const titleSize = card.name ? Math.round(104 * k) : Math.round(64 * k)

  // the text under the photo needs about this much room
  ctx.font = font(titleSize, 800)
  const titleLines = wrap(ctx, title, inner, 2)
  ctx.font = font(body, 500)
  const detailLines = card.details.flatMap((t) => wrap(ctx, t, inner, 2)).slice(0, L.lines)
  const whereLines = [card.place && `Last seen near ${card.place}`, card.since && `Missing since ${card.since}`].filter(Boolean) as string[]
  const titleH = titleLines.length * titleSize * 1.08 + 20
  const textH = titleH + detailLines.length * lh + (whereLines.length ? 18 + whereLines.length * lh : 0) + 48
  const photoH = Math.max(300, Math.min(L.photo, pillY - y - textH))

  // photo, cover-cropped
  const img = card.photo ? await loadImage(card.photo) : null
  ctx.save()
  ctx.beginPath()
  ctx.roundRect(pad, y, inner, photoH, 44)
  ctx.clip()
  if (img) {
    // fill the frame only when little of the photo is lost; a tall photo is shown whole, so the head isn't cut off
    const cover = Math.max(inner / img.width, photoH / img.height)
    const kept = (inner * photoH) / (img.width * cover * img.height * cover)
    const s = kept >= 0.85 ? cover : Math.min(inner / img.width, photoH / img.height)
    if (kept < 0.85) {
      ctx.fillStyle = C.soft
      ctx.fillRect(pad, y, inner, photoH)
    }
    ctx.drawImage(img, pad + (inner - img.width * s) / 2, y + (photoH - img.height * s) / 2, img.width * s, img.height * s)
  } else {
    ctx.fillStyle = C.soft
    ctx.fillRect(pad, y, inner, photoH)
    ctx.font = `${Math.min(280, photoH * 0.6)}px ${family}`
    ctx.textAlign = "center"
    ctx.textBaseline = "middle"
    ctx.fillText(EMOJI[card.species] ?? "🐾", W / 2, y + photoH / 2)
    ctx.textAlign = "left"
    ctx.textBaseline = "alphabetic"
  }
  ctx.restore()
  // the text sits in the middle of what's left above the contact
  y += photoH + Math.max(36, (pillY - y - photoH - textH) / 2 + 36)

  // name, or the question when the pet has none
  ctx.fillStyle = C.navy
  ctx.font = font(titleSize, 800)
  for (const l of titleLines) {
    y += titleSize * 0.85
    ctx.fillText(l, pad, y)
    y += titleSize * 0.23
  }
  y += 20

  // what it looks like
  ctx.font = font(body, 500)
  for (const l of detailLines) {
    ctx.fillText(l, pad, y + body)
    y += lh
  }
  if (whereLines.length) {
    y += 18
    ctx.font = font(body, 700)
    ctx.fillStyle = C.magenta
    for (const l of whereLines) {
      ctx.fillText(wrap(ctx, l, inner, 1)[0], pad, y + body)
      y += lh
    }
  }

  // contact
  ctx.fillStyle = C.navy
  ctx.beginPath()
  ctx.roundRect(pad, pillY, inner, pillH, 44)
  ctx.fill()
  ctx.fillStyle = C.white
  ctx.font = font(Math.round(36 * k), 500)
  const how = card.phone && card.email ? "Contact" : card.phone ? "Call or text" : card.email ? "Email" : "Contact"
  const askY = pillY + Math.round(68 * k)
  ctx.fillText(wrap(ctx, `Seen ${card.name || "this pet"}? ${how} ${card.contactName}`, inner - 96, 1)[0], pad + 48, askY)
  values.forEach((v, i) => {
    let size = valueSize
    ctx.font = font(size, 800)
    while (size > 30 && ctx.measureText(v).width > inner - 96) ctx.font = font((size -= 2), 800)
    ctx.fillText(v, pad + 48, askY + Math.round(valueSize * 1.2) * (i + 1))
  })

  // footer
  ctx.fillStyle = C.muted
  ctx.font = font(32, 700)
  ctx.fillText("Please share — every view helps", pad, H - bottom - 14)
  ctx.textAlign = "right"
  ctx.fillStyle = C.navy
  ctx.font = font(36, 800)
  ctx.fillText("buddy", W - pad, H - bottom - 14)
  ctx.textAlign = "left"

  return new Promise((ok, fail) => canvas.toBlob((b) => (b ? ok(b) : fail(new Error("no image"))), "image/png"))
}
