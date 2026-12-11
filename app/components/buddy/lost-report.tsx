"use client"

import { DatePicker } from "@/components/buddy/date-picker"
import { useRouter } from "next/navigation"
import { useRef, useState } from "react"

import { cn } from "@/lib/utils"
import {
  CITIES,
  CITY_LL,
  cap,
  parseWhen,
  PLACES,
  TIME_CHIPS,
  DAY_PARTS,
  isoDay,
  type LatLng,
} from "@/lib/ai/engine"
import {
  counts,
  field,
  freshDraft,
  nextAsk,
  parseInto,
  petLabel,
  question,
  isAnimal,
  requiredKeys,
  setField,
  setTimeChip,
  setTimeDate,
  type Field,
  type FieldKey,
  type LostDraft,
  type PhotoState,
  type ReqKey,
} from "@/lib/ai/story"
import { OPTIONS } from "@/lib/report/clue"
import { readPhoto, shrinkPhoto } from "@/lib/ai/photo"
import { photoClash } from "@/lib/report/photo-clash"
import {
  REPORT_PATH,
  saysNo,
  saysYes,
  signInPath,
  signOutDemo,
} from "@/lib/guide"
import { usePhotoBusy, whilePhotoLoads } from "@/lib/photo-busy"
import { update, useBuddy } from "@/lib/store"
import { toast } from "@/lib/toast"
import { DEFAULT_CENTER } from "@/lib/demo-data"
import { Clue } from "@/components/buddy/clue"
import {
  DESK_GLASS_SECONDARY,
  deskBtn,
  SectionStatus,
} from "@/components/buddy/desktop"
import { useXl } from "@/lib/use-xl"
import {
  AskBar,
  PetPhoto,
  PhotoLoading,
  PhotoPicker,
  speciesEmoji,
} from "@/components/buddy/kit"
import { BuddyMap, placeLL, spotLabel } from "@/components/buddy/map"
import { wholeArea } from "@/lib/report/places"
import { Button } from "@/components/ui/button"

export const setDraft = (fn: (d: LostDraft) => LostDraft) =>
  update((s) => {
    s.draft = fn(s.draft)
  })

/* ---------- photo → what the AI can read from it (prototype analysePhoto) ---------- */
export const addLostPhoto = (file: File) =>
  whilePhotoLoads(() => readLostPhoto(file))

async function readLostPhoto(file: File) {
  const url = await shrinkPhoto(file)
  // the photo it replaces: put back if this one turns out to show another animal or breed and the owner keeps the report
  let before: PhotoState | null = null
  setDraft((d) => {
    before = {
      lostPhoto: d.lostPhoto,
      photoKind: d.photoKind,
      photoBreed: d.photoBreed,
      photoSize: d.photoSize,
      photoColour: d.photoColour,
      photoLook: d.photoLook,
      photoNote: d.photoNote,
      fromProfile: d.fromProfile,
    }
    return {
    ...d,
    lostPhoto: url,
    photoKind: null,
    photoLook: null,
    photoBreed: null,
    photoSize: null,
    photoColour: null,
    photoNote: "Photo added. Clue is looking at it…",
    fromProfile: false,
    }
  })
  const r = await readPhoto(url)
  setDraft((cur) => {
    if (cur.lostPhoto !== url) return cur // photo changed meanwhile
    const d = structuredClone(cur)
    const sp = field(d, "species")
    const notes: string[] = []
    let filledSpecies = false
    if (r.kind) {
      if (sp.v.toLowerCase() === r.kind.toLowerCase()) sp.s = "ok"
      else if (!sp.v || sp.fromPhoto) {
        Object.assign(sp, { v: r.kind, s: "check", fromPhoto: true })
        d.species = r.kind.toLowerCase()
        filledSpecies = true
      } else
        notes.push(`the card says ${sp.v.toLowerCase()}`) // PhotoClashDialog asks which is right
    }
    d.photoBreed = r.kind ? (r.breed ?? null) : null
    d.photoSize = r.kind ? (r.size ?? null) : null
    d.photoColour = r.colour
    d.photoLook = r.look
    d.photoKind = r.kind
    // the coat's type (short, long, curly, wiry) seen on the photo: a ✧ suggestion in an empty Coat field, or in
    // place of an earlier photo's
    const coat = field(d, "coat")
    if (r.hair && (!coat.v || coat.fromPhoto))
      Object.assign(coat, { v: r.hair, s: "check", fromPhoto: true })
    const tr = field(d, "traits")
    if (d.photoLook && !tr.v)
      Object.assign(tr, { v: cap(d.photoLook), s: "check", fromPhoto: true })
    if (r.breed) notes.push(`looks like a ${r.breed}`)
    if (r.failed) notes.push("photo recognition is offline right now")
    else if (!r.kind)
      notes.push(
        "I couldn’t clearly see an animal — a closer photo helps matching"
      )
    d.photoNote =
      (r.kind ? `✧ I see a ${r.kind.toLowerCase()} on the photo.` : "✧") +
      (notes.length ? ` ${cap(notes.join("; "))}.` : "") +
      (filledSpecies ? " Please check." : "")
    if (!d.skipped.includes("photo")) d.skipped.push("photo")
    // another animal or breed than the report says: PhotoClashDialog asks, and can put this photo back
    d.photoBefore = photoClash(d) ? before : null
    return d
  })
  toast(
    r.kind
      ? `AI: it’s a ${r.kind.toLowerCase()}${r.breed ? ` (looks like a ${r.breed})` : ""}`
      : "Photo added · AI will use it to match"
  )
}

export function PhotoBlock({ d }: { d: LostDraft }) {
  const busy = usePhotoBusy()
  return (
    <div className="flex items-center gap-3.5 rounded-card bg-frost p-3 shadow-soft md:bg-white">
      <PetPhoto src={d.lostPhoto} emoji={speciesEmoji(d.species)} size={84} />
      <div className="flex min-w-0 flex-1 flex-col gap-2">
        {busy ? (
          <PhotoLoading />
        ) : (
          <p
            className={cn(
              "text-[13px] leading-[18px]",
              d.photoNote
                ? "font-semibold text-pink-ink"
                : "text-muted-foreground"
            )}
          >
            {d.photoNote ??
              `A photo helps people recognise ${petLabel(d)} — I’ll read what I can see.`}
          </p>
        )}
        <div className="flex flex-wrap gap-2">
          <PhotoPicker
            onFile={addLostPhoto}
            label={d.lostPhoto ? "Change photo" : "Add photo"}
            variant="outline"
            className="h-9 px-3.5 text-[13px]"
          />
          {!d.lostPhoto && !d.skipped.includes("photo") && (
            <Button
              variant="ghost"
              className="h-9 px-3 text-[13px]"
              onClick={() =>
                setDraft((x) => ({ ...x, skipped: [...x.skipped, "photo"] }))
              }
            >
              No photo
            </Button>
          )}
        </div>
      </div>
    </div>
  )
}

/* ---------- the fields, editable in place ---------- */

/** computer (≥ 1280 px): Desktop / Report form / Field — 48 high, a pale lilac fill once something's in it, white
    while empty; a stronger lilac outline on hover, violet with a glow while typing */
const FIELD_DESK =
  " xl:h-12 xl:rounded-[14px] xl:border-[1.5px] xl:border-[#9482b0] xl:bg-[#faf8fe] xl:px-[14.5px] xl:py-0 xl:text-[16px] xl:leading-[22px] xl:font-normal xl:text-d-title xl:shadow-none xl:transition-colors xl:placeholder:text-[#6b637f] xl:placeholder-shown:bg-white xl:hover:border-[#765f9a] xl:focus:border-[#7046dc] xl:focus:shadow-[0_0_0_3px_rgb(112_70_220/0.15)]"
const PLACEHOLDER: Partial<Record<FieldKey, string>> = {
  species: "Dog, cat, bird…",
  name: "Pet’s name",
  breed: "e.g. Labrador, small terrier, mixed",
  size: "Small, medium or large",
  colour: "Main colour",
  coat: "Short, long, curly…",
  sex: "Male or female",
  age: "e.g. 3 years, puppy",
  collar: "e.g. red collar with a tag",
  email: "For publishing and match alerts",
  traits: "Marks or character — e.g. white spot on chest, shy",
  city: "Start typing a city…",
  lost: "Street, park or landmark",
  chip: "Chipped? Number if you have it",
  home: "Optional · kept private",
  contact: "Optional · shown only to finders",
}

/** Required now (spec §6): always animal, last seen and when; plus photo — or, without one, breed, size, colour and coat. */
function isReq(d: LostDraft, k: FieldKey) {
  const req = requiredKeys(d)
  return k === "lost"
    ? req.includes("location") && !field(d, "city").v
    : k === "city"
      ? req.includes("location") && !field(d, "lost").v
      : req.includes(k as ReqKey)
}

/** A field that must still be filled before the search can start (so its folded section opens by itself). */
export const stillNeeded = (d: LostDraft, k: FieldKey) =>
  isReq(d, k) && !field(d, k).v.trim()

/** The mark beside a field. Computer (≥ 1280 px): the shared section icons — green ✓ in a circle when it's done,
    lilac ! in a circle when it's required but still empty (or needs fixing). Phone and tablet keep the small marks. */
function Status({ f, d }: { f: Field; d: LostDraft }) {
  // filled in by AI-Clue (from the photo, the breed, or what was said): his sparkle (Figma M · L04, the ✧ glyph)
  if (f.s === "check" || (f.ai && f.v.trim()))
    return (
      <span
        title={
          f.s === "check"
            ? f.why
              ? `${f.why} Please check.`
              : "Filled by AI — check it"
            : "Filled in by AI-Clue"
        }
        className="grid h-[18px] place-items-center"
      >
        {/* eslint-disable-next-line @next/next/no-img-element -- small static icon */}
        <img
          src="/assets/mobile/ai-sparkle.svg"
          alt=""
          width={12}
          height={12}
        />
      </span>
    )
  const mark = (done: boolean, title: string, small: React.ReactNode) => (
    <span title={title}>
      <span className="xl:hidden">{small}</span>
      <SectionStatus done={done} size={20} className="hidden xl:block" />
    </span>
  )
  if (f.k === "species" && f.v.trim() && !isAnimal(f.v))
    return mark(
      false,
      "Not a kind of animal",
      <span className="text-xs font-bold text-magenta">•</span>
    )
  if (f.s === "ok")
    return mark(
      true,
      "Confirmed",
      <span className="text-xs font-bold text-green">✓</span>
    )
  const pinned = (f.k === "lost" || f.k === "city") && !!d.lostPin
  if (isReq(d, f.k) && !f.v && !pinned)
    return mark(
      false,
      "Needed",
      <span className="text-xs font-bold text-magenta">•</span>
    )
  return <span />
}

function Row({
  f,
  d,
  children,
}: {
  f: Field
  d: LostDraft
  children: React.ReactNode
}) {
  return (
    // computer: the label in a 128 px column, 16 px from the field, on the line of the field itself (not centred on
    // the field + chips + hint, where it lost touch with its field); navy, like the page's title
    <div
      data-row={f.k}
      className="grid grid-cols-[96px_minmax(0,1fr)_14px] items-start gap-2 py-2 md:grid-cols-[140px_minmax(0,1fr)_16px] xl:grid-cols-[128px_minmax(0,1fr)_0px] xl:items-start xl:gap-x-4 xl:gap-y-0 xl:py-[9px]"
    >
      <span
        data-label
        className={cn(
          // type scale: Label 16/24 SemiBold
          "pt-2.5 text-[12.5px] font-bold text-navy-muted xl:text-[16px] xl:leading-[24px] xl:font-semibold xl:tracking-[-0.3px] xl:text-navy",
          // "Missing since" sits on the line of its "Date" label; the others in the middle of their 48 px field
          f.k === "time"
            ? "xl:pt-0"
            : // the size as three chips only (36 px), no box
              f.k === "size" && (!f.v || OPTIONS.size!.includes(f.v))
              ? "xl:pt-1.5"
              : "xl:pt-3"
        )}
      >
        {f.label}
        {/* computer (Figma D · L04 / L05): no * and no ✓ / ! marks beside the fields — the line above the search button says what's missing */}
        {isReq(d, f.k) && (
          <i className="text-magenta not-italic xl:hidden">*</i>
        )}
      </span>
      <div className="flex min-w-0 flex-col gap-1.5 xl:gap-[7px]">
        {children}
      </div>
      <span data-mark className="pt-2.5 xl:hidden">
        <Status f={f} d={d} />
      </span>
    </div>
  )
}

/** Computer placeholders that differ from the phone's (Figma D · L04). */
const PLACEHOLDER_DESK: Partial<Record<FieldKey, string>> = {
  colour: "e.g. black and white",
}

function TextField({
  f,
  list,
  area,
}: {
  f: Field
  d?: LostDraft
  list?: string
  area?: boolean
}) {
  const xl = useXl()
  const hint = (xl && PLACEHOLDER_DESK[f.k]) || PLACEHOLDER[f.k]
  const cls = cn(
    "w-full rounded-[14px] bg-white px-3 py-2 text-[14.5px] font-semibold text-navy shadow-[0_2px_8px_rgb(16_40_139/0.05)] outline-none placeholder:font-normal placeholder:text-periwinkle-2 focus:shadow-[inset_0_0_0_1.5px_var(--navy)]" +
      FIELD_DESK,
    // filled by AI-Clue, to check: a pink rim on the phone. The computer's design system has no such field state
    // (Figma "04 · Input fields": Default, Hover, Focus, Filled) — the field there looks filled like any other
    f.s === "check" && "shadow-[inset_0_0_0_1.5px_var(--pink)]"
  )
  const onChange = (v: string) => setDraft((x) => setField(x, f.k, v))
  const ai = f.s === "check"
  return (
    <AiFilled on={ai}>
      {area ? (
        <textarea
          rows={2}
          value={f.v}
          placeholder={hint}
          onChange={(e) => onChange(e.target.value)}
          data-input
          data-check={ai || undefined}
          className={cn(
            cls,
            "field-sizing-content min-h-[42px] resize-none xl:h-auto xl:min-h-[60px] xl:py-[11px]",
            ai && "xl:pr-11"
          )}
        />
      ) : (
        <input
          value={f.v}
          list={list}
          placeholder={hint}
          onChange={(e) => onChange(e.target.value)}
          data-input
          data-check={ai || undefined}
          className={cn(cls, ai && "xl:pr-11")}
        />
      )}
    </AiFilled>
  )
}

/** Computer: a field AI-Clue filled in (from the photo or the breed) and the owner hasn't checked yet — the design
    system's AI sparkles (Figma: Desktop / Action / Ask, action-sparkles) at the end of the field. Typing or picking
    makes the value the owner's and the mark goes. Phone: the pink rim and ✧ beside the label, as before. */
function AiFilled({
  on,
  children,
}: {
  on: boolean
  children: React.ReactNode
}) {
  if (!on) return <>{children}</>
  return (
    <div className="relative w-full">
      {children}
      <span
        title="Filled in by AI-Clue — please check"
        className="pointer-events-none absolute top-[14px] right-3.5 hidden text-[#8052c1] xl:block"
      >
        <svg
          viewBox="0 0 45.475 43.85"
          width={20}
          height={20}
          aria-hidden
          fill="currentColor"
        >
          <path d="M17.05 8.92502C14.6125 21.1125 12.175 23.55 0.8 25.9875C12.175 28.425 14.6125 30.8625 17.05 43.05C19.4875 30.8625 21.925 28.425 33.3 25.9875C21.925 23.55 19.4875 21.1125 17.05 8.92502ZM36.55 0.800017C35.7375 6.48752 34.1125 8.11252 28.425 9.73752C34.1125 10.55 35.7375 12.175 36.55 17.8625C38.175 12.175 39.8 10.55 44.675 9.73752C39.8 8.11252 38.175 6.48752 36.55 0.800017Z" />
        </svg>
        <span className="sr-only">Filled in by AI-Clue — please check</span>
      </span>
    </div>
  )
}

/** A computer's hint under a field (Figma D · L04: "Choose below or type another animal."). */
function DeskHint({ children }: { children: React.ReactNode }) {
  return (
    <span className="hidden text-[14px] leading-5 text-d-secondary xl:block">
      {children}
    </span>
  )
}

/** 2026-12-01 ⇄ 01/12/2026 */
const toDMY = (iso?: string | null) =>
  iso ? iso.split("-").reverse().join("/") : ""
function fromDMY(text: string): string | null {
  const m = text.trim().match(/^(\d{1,2})[./-](\d{1,2})[./-](\d{4})$/)
  if (!m) return null
  const iso = `${m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}`
  const t = new Date(`${iso}T00:00:00`)
  // a real day, and not one still to come
  return isoDay(t) === iso && iso <= isoDay(new Date()) ? iso : null
}

/** Computer (Figma D · L04 / L05, "Missing since"): the day typed as DD/MM/YYYY or picked in the calendar, the quick
    chips, then the part of the day — optional. Phone and tablet keep their own layout. */
function DeskWhen({ f }: { f: Field }) {
  const today = isoDay(new Date())
  const hour = new Date().getHours()
  const day = f.date ?? null
  const parts = DAY_PARTS.filter((p) => day !== today || p[2] <= hour)
  const [text, setText] = useState(toDMY(day))
  const [seen, setSeen] = useState(day)
  // a chip or the calendar changed the day: show it in the box
  if (seen !== day) {
    setSeen(day)
    setText(toDMY(day))
  }
  const [open, setOpen] = useState(false)
  const wrong = !!text.trim() && !fromDMY(text) && text.trim().length >= 8
  return (
    <div className="hidden flex-col gap-[7px] xl:flex">
      <label
        htmlFor="desk-missing-date"
        className="text-[16px] leading-6 font-semibold text-navy"
      >
        Date
      </label>
      <div className="flex gap-2">
        <input
          id="desk-missing-date"
          inputMode="numeric"
          placeholder="DD/MM/YYYY"
          value={text}
          aria-invalid={wrong}
          aria-describedby="desk-missing-date-hint"
          onChange={(e) => {
            setText(e.target.value)
            const iso = fromDMY(e.target.value)
            if (iso)
              setDraft((x) => setTimeDate(x, iso, iso === day ? f.part : null))
          }}
          className={cn(
            "min-w-0 flex-1" + FIELD_DESK,
            wrong && "xl:border-magenta"
          )}
        />
        <div className="relative shrink-0">
          <button
            type="button"
            id="desk-missing-date-pick"
            aria-haspopup="dialog"
            aria-expanded={open}
            className={cn(deskBtn.secondary, "xl:w-[132px]")}
            onClick={() => setOpen(!open)}
          >
            Pick a date
          </button>
          {open && (
            <DatePicker
              value={day}
              max={today}
              labelledBy="desk-missing-date-pick"
              onPick={(iso) =>
                setDraft((x) =>
                  setTimeDate(x, iso, iso === day ? f.part : null)
                )
              }
              onClose={() => setOpen(false)}
            />
          )}
        </div>
      </div>
      <span
        id="desk-missing-date-hint"
        className={cn(
          "text-[14px] leading-5",
          wrong ? "text-magenta" : "text-d-secondary"
        )}
      >
        {wrong
          ? "That date doesn’t look right — type it as DD/MM/YYYY, not in the future."
          : "DD/MM/YYYY · Type a date or pick it in the calendar."}
      </span>
      <div className="flex flex-wrap gap-2">
        {TIME_CHIPS.map((t) => (
          <Pill
            key={t}
            on={f.chip === t}
            onClick={() => setDraft((x) => setTimeChip(x, t))}
          >
            {t}
          </Pill>
        ))}
      </div>
      <span className="mt-1 text-[16px] leading-6 font-semibold text-navy">
        Part of the day · optional
      </span>
      <div className="flex flex-wrap gap-2">
        {parts.map((p) => (
          <Pill
            key={p[0]}
            on={f.part === p[0]}
            // a second click takes the part back off; with no day yet, the part is for today
            onClick={() =>
              setDraft((x) =>
                setTimeDate(x, day ?? today, f.part === p[0] ? null : p[0])
              )
            }
          >
            {p[0]}
          </Pill>
        ))}
      </div>
    </div>
  )
}

function TimeField({ f, d }: { f: Field; d: LostDraft }) {
  const today = isoDay(new Date())
  const hour = new Date().getHours()
  const parts = f.date
    ? DAY_PARTS.filter((p) => f.date !== today || p[2] <= hour)
    : []
  const [custom, setCustom] = useState(false)
  return (
    <Row f={f} d={d}>
      <DeskWhen f={f} />
      <div className="contents xl:hidden">
        <span
          data-when
          className={cn(
            "pt-2 text-[14.5px] font-semibold xl:pt-[13px] xl:text-[15px] xl:font-bold",
            f.v
              ? "text-navy xl:text-d-title"
              : "text-periwinkle-2 xl:text-[#81799b]"
          )}
        >
          {/* (filled in by AI: his ✧ is beside the field, not in the words) */}
          {f.v || `When did you last see ${petLabel(d)}?`}
        </span>
        <div className="flex flex-wrap gap-1.5 xl:gap-2">
          {TIME_CHIPS.map((t) => (
            <Pill
              key={t}
              on={f.chip === t}
              onClick={() => setDraft((x) => setTimeChip(x, t))}
            >
              {t}
            </Pill>
          ))}
          {/* opens the date box, and closes it again once a date is picked (the date stays, in the line above) */}
          <Pill
            on={custom || (!!f.date && !f.chip)}
            aria-expanded={custom}
            onClick={() => setCustom(!custom)}
          >
            <span className="hidden md:inline xl:hidden" aria-hidden>
              📅{" "}
            </span>
            Pick a date
          </Pill>
        </div>
        {custom && (
          <input
            type="date"
            max={today}
            value={f.date ?? ""}
            onChange={(e) =>
              e.target.value && setDraft((x) => setTimeDate(x, e.target.value))
            }
            data-input
            className={cn(
              "w-fit rounded-[12px] bg-white px-3 py-1.5 text-sm text-navy shadow-soft xl:w-full",
              FIELD_DESK
            )}
          />
        )}
        {parts.length > 0 && !f.chip?.match(/Just now|hours/) && (
          <>
            <span
              data-hint
              className="text-[11.5px] text-muted-foreground xl:text-[14px] xl:text-d-title"
            >
              What part of the day?
            </span>
            <div className="flex flex-wrap gap-1.5 xl:gap-2">
              {parts.map((p) => (
                <Pill
                  key={p[0]}
                  on={f.part === p[0]}
                  onClick={() => setDraft((x) => setTimeDate(x, f.date!, p[0]))}
                >
                  {p[0]}
                </Pill>
              ))}
            </div>
          </>
        )}
      </div>
    </Row>
  )
}

export function Pill({
  on,
  onClick,
  children,
  className,
  primary,
  action,
  "aria-expanded": expanded,
}: {
  on?: boolean
  onClick?: () => void
  children: React.ReactNode
  className?: string
  /** the main answer: navy on a computer */ primary?: boolean
  /** computer: an action (Current location, Mark on map) — a small outlined button, not a choice */ action?: boolean
  /** a button that opens something (Pick a date → the date box) */
  "aria-expanded"?: boolean
}) {
  return (
    <button
      type="button"
      data-variant={primary ? "default" : undefined}
      aria-pressed={!!on}
      aria-expanded={expanded}
      onClick={onClick}
      className={cn(
        "cursor-pointer rounded-full bg-white px-2.5 py-1 text-[12px] font-semibold text-navy shadow-[0_2px_6px_rgb(16_40_139/0.07)] hover:bg-tint aria-pressed:bg-navy aria-pressed:text-white",
        // computer: Desktop / Controls / Choice (Figma 1702:9597) — just the navy word; the chosen one on a lilac pill
        // (never navy: a choice, not an action). An action is Desktop / Buttons / Button, Secondary, compact.
        "xl:h-[34px] xl:rounded-full xl:bg-white xl:px-2.5 xl:py-0 xl:text-[13px] xl:leading-[18px] xl:font-bold xl:text-[#10288b] xl:shadow-none xl:transition-colors xl:hover:bg-[#f2edfa] xl:aria-pressed:bg-[#e6daf8] xl:aria-pressed:text-[#10288b]",
        action && cn("xl:rounded-[14px]", DESK_GLASS_SECONDARY),
        className
      )}
    >
      {children}
    </button>
  )
}

/** Current location → pin + place name. */
export function useCurrentLocation(
  onPin: (ll: LatLng, name: string | null) => void
) {
  return () => {
    if (!navigator.geolocation)
      return toast("Location isn’t available in this browser")
    navigator.geolocation.getCurrentPosition(
      async (p) => {
        const ll: LatLng = [p.coords.latitude, p.coords.longitude]
        onPin(ll, await spotLabel(ll))
      },
      () => toast("Couldn’t get your location — allow it, or mark the map"),
      { enableHighAccuracy: true, timeout: 8000 }
    )
  }
}

export async function centerFor(d: LostDraft): Promise<LatLng> {
  const lost = field(d, "lost").v
  const city = field(d, "city").v
  return (
    d.lostPin ??
    wholeArea(lost)?.ll ?? // "Sintra", "Jamor Park": the area's centre
    (lost ? await placeLL(city ? `${lost}, ${city}` : lost) : null) ??
    (await placeLL(city, CITY_LL)) ??
    DEFAULT_CENTER
  )
}

function PlaceField({ f, d }: { f: Field; d: LostDraft }) {
  const [map, setMap] = useState(false)
  const [center, setCenter] = useState<LatLng>(d.lostPin ?? DEFAULT_CENTER)
  // the pin's coordinates stay in the report for the search; the field shows its address or place, never numbers
  const pin = (ll: LatLng, name: string | null) =>
    setDraft((x) => {
      const n = setField(
        x,
        "lost",
        name || field(x, "lost").v || "Spot marked on the map"
      )
      n.lostPin = ll
      return n
    })
  const here = useCurrentLocation((ll, name) => {
    pin(ll, name)
    setCenter(ll)
    setMap(true)
  })
  return (
    <Row f={f} d={d}>
      <TextField f={f} d={d} list="buddy-places" />
      <div className="flex flex-wrap gap-1.5 xl:gap-2">
        <Pill action onClick={here}>
          <span className="hidden md:inline xl:hidden" aria-hidden>
            📍{" "}
          </span>
          Current location
        </Pill>
        <Pill
          action
          on={map}
          onClick={async () => {
            if (!map) setCenter(await centerFor(d))
            setMap(!map)
          }}
        >
          <span className="hidden md:inline xl:hidden" aria-hidden>
            🗺{" "}
          </span>
          Mark on map
        </Pill>
      </div>
      {map && (
        <BuddyMap
          className="h-[200px]"
          center={center}
          zoom={15}
          hint={`Tap where ${petLabel(d)} was last seen`}
          pins={d.lostPin ? [{ ll: d.lostPin, kind: "lost" }] : []}
          onPick={async (ll) =>
            pin(ll, await spotLabel(ll, field(d, "lost").v))
          }
        />
      )}
    </Row>
  )
}

/** Animal: pick one, or type it. Only a real kind of animal counts ("SD" doesn't) — "Other" asks to type which. */
function SpeciesField({ f, d }: { f: Field; d: LostDraft }) {
  const [other, setOther] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  const main = OPTIONS.species!.filter((o) => o !== "Other")
  const typedOther =
    !!f.v && !main.some((o) => o.toLowerCase() === f.v.trim().toLowerCase())
  const wrong = !!f.v.trim() && !isAnimal(f.v)
  return (
    <Row f={f} d={d}>
      <AiFilled on={f.s === "check"}>
        <input
          ref={input}
          value={f.v}
          placeholder={
            other ? "Which animal? e.g. turtle, hamster" : PLACEHOLDER.species
          }
          onChange={(e) =>
            setDraft((x) => setField(x, "species", e.target.value))
          }
          aria-invalid={wrong}
          data-input
          data-check={f.s === "check" || undefined}
          className={cn(
            "w-full rounded-[14px] bg-white px-3 py-2 text-[14.5px] font-semibold text-navy shadow-[0_2px_8px_rgb(16_40_139/0.05)] outline-none placeholder:font-normal placeholder:text-periwinkle-2 focus:shadow-[inset_0_0_0_1.5px_var(--navy)]" +
              FIELD_DESK,
            wrong &&
              "shadow-[inset_0_0_0_1.5px_var(--magenta)] xl:border-magenta",
            f.s === "check" && "xl:pr-11"
          )}
        />
      </AiFilled>
      <div className="flex flex-wrap gap-1.5 xl:gap-2">
        {main.map((o) => (
          <Pill
            key={o}
            on={f.v.trim().toLowerCase() === o.toLowerCase()}
            onClick={() => {
              setOther(false)
              setDraft((x) => setField(x, "species", o))
            }}
          >
            {o}
          </Pill>
        ))}
        <Pill
          on={other || (typedOther && !wrong)}
          onClick={() => {
            setOther(true)
            if (!typedOther || wrong)
              setDraft((x) => setField(x, "species", ""))
            input.current?.focus()
          }}
        >
          Other
        </Pill>
      </div>
      {wrong ? (
        <span className="text-xs font-semibold text-magenta xl:text-[14px] xl:leading-5">
          “{f.v.trim()}” isn’t a kind of animal we know. Choose one above, or
          type it — e.g. turtle, hamster, parrot.
        </span>
      ) : (
        <DeskHint>Choose below or type another animal.</DeskHint>
      )}
    </Row>
  )
}

export function ReportFields({ d, keys }: { d: LostDraft; keys?: FieldKey[] }) {
  const show = keys ? d.fields.filter((f) => keys.includes(f.k)) : d.fields
  return (
    <div>
      <datalist id="buddy-cities">
        {CITIES.map((c) => (
          <option key={c} value={c} />
        ))}
      </datalist>
      <datalist id="buddy-places">
        {PLACES.map((c) => (
          <option key={c} value={c} />
        ))}
      </datalist>
      {show.map((f) =>
        f.k === "time" ? (
          <TimeField key={f.k} f={f} d={d} />
        ) : f.k === "species" ? (
          <SpeciesField key={f.k} f={f} d={d} />
        ) : f.k === "lost" ? (
          <PlaceField key={f.k} f={f} d={d} />
        ) : (
          <Row key={f.k} f={f} d={d}>
            {/* computer (Figma D · L04): the size is only chosen from the three — the box stays for a size typed or said another way */}
            <div
              className={cn(
                "contents",
                f.k === "size" &&
                  (!f.v || OPTIONS.size!.includes(f.v)) &&
                  "xl:hidden"
              )}
            >
              <TextField
                f={f}
                d={d}
                list={f.k === "city" ? "buddy-cities" : undefined}
                area={f.k === "traits"}
              />
            </div>
            {f.inferred === "breed" && f.why && (
              <span className="text-xs leading-4 font-semibold text-pink-ink">
                ✧ {f.why} The usual size for the breed — change it if{" "}
                {petLabel(d)} is different.
              </span>
            )}
            {OPTIONS[f.k] && (
              <div className="flex flex-wrap gap-1.5 xl:gap-2">
                {OPTIONS[f.k]!.map((o) => (
                  <Pill
                    key={o}
                    on={f.v === o}
                    onClick={() => setDraft((x) => setField(x, f.k, o))}
                  >
                    {o}
                  </Pill>
                ))}
              </div>
            )}
            {f.k === "colour" && (
              <DeskHint>
                Choose below or describe a mix, e.g. black and white.
              </DeskHint>
            )}
          </Row>
        )
      )}
    </div>
  )
}

/* ---------- Clue's dock: one question at a time, the answer is spread over the fields ---------- */
export function ClueDock({
  d,
  onReady,
}: {
  d: LostDraft
  onReady: () => void
}) {
  const s = useBuddy()
  // first thing Clue asks a guest: are you registered? (members' details fill in from the profile)
  const askMember = !s.profile && !d.memberAsked
  const ask = nextAsk(d)
  const ready = counts(d).missing === 0
  const router = useRouter()
  // to the sign-in page (email and password); back here afterwards
  const signIn = () => router.push(signInPath(REPORT_PATH))
  const asGuest = () => setDraft((x) => ({ ...x, memberAsked: true }))
  const send = (text: string) => {
    if (askMember && saysYes(text)) return signIn()
    if (askMember && saysNo(text)) return asGuest()
    sendDetails(text)
  }
  const sendDetails = (text: string) =>
    setDraft((cur) => {
      const asked = ask && ask !== "photo" ? ask : null
      const { draft: next, found } = parseInto(cur, text, {
        merge: true,
        asked,
      })
      // a direct answer to the question ("Luna", "Lisbon") when the parser found nothing for it
      if (asked && !(asked in found) && !(asked === "lost" && found.place)) {
        if (asked === "time") {
          const w = parseWhen(text)
          if (!w)
            Object.assign(field(next, "time"), {
              v: cap(text),
              s: "ok",
              chip: null,
            })
        } else if (asked !== "traits" || !found.traits) {
          return setField(
            next,
            asked,
            asked === "species" || asked === "name" || asked === "city"
              ? cap(text.replace(/[.!]+$/, ""))
              : cap(text)
          )
        }
      }
      return next
    })
  if (askMember)
    return (
      <div className="sticky bottom-[104px] z-10 flex flex-col gap-2 rounded-[24px] bg-white/95 px-3.5 pt-3 pb-3 shadow-[0_10px_30px_rgb(16_40_139/0.14)] backdrop-blur-sm md:top-24 md:bottom-auto md:gap-3 md:p-5">
        <div className="flex items-center gap-2">
          <Clue state="hello" width={40} alt="" />
          <p className="flex-1 text-sm leading-[19px] font-semibold text-navy">
            Are you registered with buddy? If you are, sign in and I’ll add your
            pet’s details from your profile. If not, we’ll carry on.
          </p>
        </div>
        <div className="flex flex-col gap-2">
          <Button className="w-full" onClick={signIn}>
            Yes, sign in
          </Button>
          <Button variant="outline" className="w-full" onClick={asGuest}>
            No, continue as guest
          </Button>
        </div>
        <AskBar
          placeholder="Or type yes / no"
          onSend={send}
          className="shadow-none ring-1 ring-line"
        />
      </div>
    )
  return (
    <div className="sticky bottom-[104px] z-10 flex flex-col gap-2 rounded-[24px] bg-white/95 px-3.5 pt-3 pb-3 shadow-[0_10px_30px_rgb(16_40_139/0.14)] backdrop-blur-sm md:top-24 md:bottom-auto md:gap-3 md:p-5">
      <div className="flex items-center gap-2">
        <Clue state={ready ? "success" : "thinking"} width={40} alt="" />
        <p className="flex-1 text-sm leading-[19px] font-semibold text-navy">
          {ready
            ? ask
              ? question(d, ask)
              : "✓ All set — search now, or add more details."
            : ask
              ? question(d, ask)
              : "Tell me the details by voice or text, and I’ll fill in the form."}
        </p>
        {ask && ask !== "photo" && (
          <button
            type="button"
            className="shrink-0 cursor-pointer text-xs text-muted-foreground underline"
            onClick={() =>
              setDraft((x) => ({ ...x, skipped: [...x.skipped, ask] }))
            }
            hidden={!!field(d, ask).req}
          >
            Skip
          </button>
        )}
      </div>
      <AskBar
        placeholder="Tell me — voice or text"
        onSend={send}
        className="shadow-none ring-1 ring-line"
      />
      {ready && (
        <div className="flex gap-2">
          <Button className="flex-1" onClick={onReady}>
            Continue →
          </Button>
          {!d.optionalMode && (
            <Button
              variant="outline"
              onClick={() => setDraft((x) => ({ ...x, optionalMode: true }))}
            >
              Add more
            </Button>
          )}
        </div>
      )}
    </div>
  )
}

/** The lost report page itself (11 first open → 12 all set → 12b signed in). */
export function LostReportForm() {
  const s = useBuddy()
  const router = useRouter()
  const d = s.draft
  const empty = !d.transcript && d.fields.every((f) => !f.v) && !d.lostPhoto
  const member = !!s.profile
  return (
    <div className="flex flex-col gap-4 md:grid md:grid-cols-[minmax(0,1fr)_340px] md:items-start md:gap-8">
      <div className="flex min-w-0 flex-col gap-4">
        <div className="flex items-center gap-3 rounded-card bg-frost p-3 shadow-soft md:bg-white">
          <span className="grid size-10 place-items-center rounded-full bg-tint text-lg">
            👤
          </span>
          <p className="flex-1 text-[13px] leading-[18px]">
            {member ? (
              <>
                Signed in as <b>{s.profile!.name}</b>
                {d.fromProfile && (
                  <> · {d.pet}’s details are from your profile</>
                )}
              </>
            ) : (
              <>
                Reporting as a <b>guest</b> — no account needed.
              </>
            )}
          </p>
          {member ? (
            <Button
              variant="ghost"
              className="h-8 shrink-0 px-3 text-xs"
              onClick={() => {
                signOutDemo()
                toast(
                  "Signed out · the profile’s phone and home are removed from this report"
                )
              }}
            >
              Sign out
            </Button>
          ) : (
            <Button
              variant="ghost"
              className="h-8 shrink-0 px-3 text-xs"
              onClick={() => router.push(signInPath(REPORT_PATH))}
            >
              Sign in
            </Button>
          )}
        </div>
        <div>
          <h2 className="text-section">
            {empty ? "Let’s find your pet" : `Let’s find ${petLabel(d)}`}
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            {empty
              ? "Add a photo, and I’ll recognise key details. You can then add the rest by voice or text."
              : "Check what I filled in (✧) and add what’s missing."}
          </p>
        </div>
        {d.transcript && (
          <details className="text-xs text-muted-foreground">
            <summary className="cursor-pointer font-semibold">
              See what you told me
            </summary>
            <p className="mt-1 italic">“{d.transcript.trim()}”</p>
          </details>
        )}
        <PhotoBlock d={d} />
        <ReportFields d={d} />
        {!empty && (
          <button
            type="button"
            className="cursor-pointer self-start text-xs font-semibold text-muted-foreground underline"
            onClick={() =>
              confirm("Start a new, empty report?") &&
              setDraft(() => freshDraft())
            }
          >
            Start a new report
          </button>
        )}
      </div>
      <ClueDock
        d={d}
        onReady={() => router.push("/lost-found/lost/location")}
      />
    </div>
  )
}
