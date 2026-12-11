"use client"

/* Computer (≥ 1280 px): Desktop / Report editor / Shared modal (Figma D · Shared · Edit report modal, 1608:7044).
   One editor for every "Edit report" on a computer — the report screen, the search page, the publish page, Clue's
   "Edit my report". It opens over the current page with the report's data; the header and the buttons stay put and
   only the form scrolls. Save keeps the changes; Cancel, × or Escape put the report back as it was.
   Phone and tablet keep their own edit panels. */

import { useEffect, useRef, useState } from "react"
import { cn } from "@/lib/utils"
import { CITIES, PLACES, dayLabel, isoDay, partOfHour, type LatLng } from "@/lib/ai/engine"
import { field, isAnimal, isDone, requiredKeys, setField, setTimeDate, type FieldKey, type LostDraft } from "@/lib/ai/story"
import { OPTIONS } from "@/lib/report/clue"
import { usePhotoBusy } from "@/lib/photo-busy"
import { getState, update, useBuddy } from "@/lib/store"
import { toast } from "@/lib/toast"
import { DEFAULT_CENTER } from "@/lib/demo-data"
import { BuddyMap, spotLabel } from "@/components/buddy/map"
import { SectionStatus } from "@/components/buddy/desktop"
import { addLostPhoto, centerFor, setDraft, useCurrentLocation } from "@/components/buddy/lost-report"
import { markCardEdit } from "@/lib/report/clue"

const EDIT_REPORT = "buddy:edit-report"
/** Sent when the editor closes after Save, so an open conversation with Clue can catch up. */
export const REPORT_EDITED = "buddy:report-edited"

/** On a computer, opens the shared editor and returns true; on a phone or tablet returns false (the caller opens its own panel). */
export function openReportEditor() {
  if (typeof window === "undefined" || !window.matchMedia("(min-width: 1280px)").matches) return false
  window.dispatchEvent(new Event(EDIT_REPORT))
  return true
}

/** Mounted once in the layout: listens for "Edit report" from any page. */
export function ReportEditorHost() {
  const [snap, setSnap] = useState<LostDraft | null>(null)
  useEffect(() => {
    const open = () => {
      // the snapshot is taken first, so Cancel / Escape also forget the mark below
      setSnap(structuredClone(getState().draft))
      // while Clue is asking: remember the report as it is, so Clue can see afterwards what was added here
      update((s) => {
        s.draft = markCardEdit(s.draft)
      })
    }
    window.addEventListener(EDIT_REPORT, open)
    return () => window.removeEventListener(EDIT_REPORT, open)
  }, [])
  return snap ? <ReportEditor snap={snap} onClose={() => setSnap(null)} /> : null
}

const NEEDED: Record<string, string> = {
  species: "Animal",
  location: "Area / city",
  time: "Missing since",
  size: "Size",
  colour: "Main colour",
  breed: "Breed or type",
  coat: "Coat",
  photo: "Photo",
  email: "Email",
}

function ReportEditor({ snap, onClose }: { snap: LostDraft; onClose: () => void }) {
  const d = useBuddy().draft
  const box = useRef<HTMLDivElement>(null)
  // a published report sends its match emails here, so it needs one
  const emailReq = !!d.submitted
  const req = requiredKeys(d)
  const missing = [
    ...req.filter((k) => !isDone(d, k)),
    ...(emailReq && !field(d, "email").v.trim() ? ["email"] : []),
  ]
  // an unfinished report saves whatever is there (a photo alone too) — the missing things are only a hint;
  // a published report is on the map, so it keeps everything it needs
  const blocking = d.submitted ? missing : []
  const isReq = (k: string) => (req as string[]).includes(k) || (k === "email" && emailReq)
  const cancel = () => {
    update((s) => {
      s.draft = snap
    })
    onClose()
  }
  const save = () => {
    if (blocking.length) return
    setDraft((x) => ({ ...x, updatedAt: Date.now() }))
    toast("Your report has been updated")
    onClose()
    window.dispatchEvent(new Event(REPORT_EDITED))
  }
  useEffect(() => {
    box.current?.focus()
    const was = document.body.style.overflow
    document.body.style.overflow = "hidden"
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return
      update((s) => {
        s.draft = snap
      })
      onClose()
    }
    window.addEventListener("keydown", onKey)
    return () => {
      document.body.style.overflow = was
      window.removeEventListener("keydown", onKey)
    }
  }, [snap, onClose])

  const name = d.pet?.trim()
  const animalDone = (["species", "size", "colour", "breed", "coat"] as const).every((k) => !req.includes(k) || isDone(d, k))
  const seenDone = isDone(d, "location") && isDone(d, "time")
  const contactDone = emailReq ? !!field(d, "email").v.trim() : !!(field(d, "email").v.trim() || field(d, "contact").v.trim())

  return (
    <div className="fixed inset-0 z-[950] grid place-items-center bg-[rgb(77_92_170/0.4)] p-6">
      <div
        ref={box}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-labelledby="edit-report-title"
        className="flex max-h-[min(740px,calc(100svh-48px))] w-[976px] max-w-full flex-col overflow-hidden rounded-[28px] bg-white shadow-[0_24px_60px_rgb(40_40_120/0.22)] outline-none"
      >
        <header className="flex min-h-[104px] shrink-0 items-center justify-between gap-6 border-b border-[#e1e4ea] px-8 py-4">
          <div className="flex flex-col gap-1 text-navy">
            <h2 id="edit-report-title" className="text-[28px] leading-[37px] font-bold">
              Edit report
            </h2>
            <p className="text-[16px] leading-[25px]">
              Update {name ? `${name}’s` : "your"} report. Changes are saved when you confirm.
            </p>
          </div>
          <button
            type="button"
            aria-label="Close without saving"
            onClick={cancel}
            className="grid size-10 shrink-0 cursor-pointer place-items-center rounded-[20px] text-[28px] leading-none text-navy hover:bg-[#f1ebfb]"
          >
            ×
          </button>
        </header>

        <div className="flex min-h-0 flex-1 flex-col gap-6 overflow-y-auto px-8 pt-6 pb-8">
          <PhotoRow d={d} />

          <Section done={animalDone} title="Animal details" />
          <div className="grid grid-cols-2 gap-6">
            <Species d={d} />
            <TextCell d={d} k="name" label="Name" placeholder="Your pet’s name" />
            <TextCell d={d} k="breed" label="Breed or type" req={isReq("breed")} placeholder="e.g. Labrador, small terrier, mixed" />
            <TextCell d={d} k="sex" label="Sex" list="re-sex" placeholder="Male or female" />
            <TextCell d={d} k="size" label="Size" req={isReq("size")} list="re-size" placeholder="Small, medium or large" />
            <TextCell d={d} k="colour" label="Main colour" req={isReq("colour")} list="re-colour" placeholder="e.g. black, ginger, brown and white" />
            <TextCell d={d} k="coat" label="Coat" req={isReq("coat")} list="re-coat" placeholder="Short, long, curly or wiry" />
            <TextCell d={d} k="age" label="Age" placeholder="e.g. 3 years, puppy" />
            <TextCell d={d} k="traits" label="Special marks" wide placeholder="Marks or character — e.g. white spot on chest, shy" />
            <TextCell d={d} k="collar" label="Collar" placeholder="Add collar details" />
            <TextCell d={d} k="chip" label="Microchip" placeholder="Add microchip number" />
          </div>

          <Section done={seenDone} title="Last seen" />
          <LastSeen d={d} />

          <Section done={contactDone} title="Contact details" />
          <div className="grid grid-cols-2 gap-6">
            <TextCell d={d} k="email" label="Email" req={emailReq} type="email" placeholder="Add your email" />
            <TextCell d={d} k="contact" label="Phone" type="tel" placeholder="Add phone number" />
            <TextCell d={d} k="home" label="Home location" wide placeholder="Optional · kept private" />
          </div>
          <p className="text-[15px] leading-6 text-navy">
            Your home location stays private. Contact details follow your report’s visibility settings.
          </p>
        </div>

        <footer className="flex min-h-[88px] shrink-0 items-center justify-between gap-6 border-t border-[#e1e4ea] px-8 py-4">
          {missing.length ? (
            <p className="text-[15px] leading-6 font-semibold text-[#a32cf0]">
              {d.submitted ? "Still needed" : "Still needed to start the search"}: {missing.map((k) => NEEDED[k] ?? k).join(", ")}
            </p>
          ) : (
            <p className="text-[15px] leading-6 text-navy">* Required fields</p>
          )}
          <div className="flex shrink-0 gap-3">
            <button
              type="button"
              onClick={cancel}
              // Figma 1606:858: Cancel is the quiet, underlined (tertiary) action beside Save changes
              className="h-12 w-[124px] cursor-pointer rounded-[14px] text-[16px] font-bold text-navy underline decoration-1 underline-offset-4 hover:bg-[#f2edfa] hover:text-[#a133e5]"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={save}
              disabled={blocking.length > 0}
              className="h-12 w-[180px] cursor-pointer rounded-[12px] bg-[#10288b] text-[16px] font-bold text-white hover:bg-[#203b9c] disabled:cursor-not-allowed disabled:opacity-45 disabled:hover:bg-[#10288b]"
            >
              Save changes
            </button>
          </div>
        </footer>
      </div>

      <datalist id="re-species">{OPTIONS.species!.filter((o) => o !== "Other").map((o) => <option key={o} value={o} />)}</datalist>
      <datalist id="re-size">{OPTIONS.size!.map((o) => <option key={o} value={o} />)}</datalist>
      <datalist id="re-colour">{OPTIONS.colour!.map((o) => <option key={o} value={o} />)}</datalist>
      <datalist id="re-coat">{OPTIONS.coat!.map((o) => <option key={o} value={o} />)}</datalist>
      <datalist id="re-sex">{OPTIONS.sex!.map((o) => <option key={o} value={o} />)}</datalist>
      <datalist id="re-cities">{CITIES.map((c) => <option key={c} value={c} />)}</datalist>
      <datalist id="re-places">{PLACES.map((c) => <option key={c} value={c} />)}</datalist>
    </div>
  )
}

function Section({ done, title }: { done: boolean; title: string }) {
  return (
    <h3 className="flex items-center gap-2.5 text-[21px] leading-[30px] font-bold text-navy">
      <SectionStatus done={done} />
      {title}
    </h3>
  )
}

/** Desktop / Report editor / Labelled field: the label over a 48 px field — white while empty, faint lilac once filled. */
const INPUT =
  "h-12 w-full rounded-[14px] border border-[#d9cfea] px-4 text-[17px] leading-6 text-navy outline-none placeholder:text-[#69649a] focus:border-navy focus:shadow-[0_0_0_3px_rgb(16_40_139/0.12)]"

function Cell({ label, req, wide, children, note }: { label: string; req?: boolean; wide?: boolean; children: React.ReactNode; note?: React.ReactNode }) {
  return (
    <label className={cn("flex min-w-0 flex-col gap-2", wide && "col-span-2")}>
      <span className="text-[15px] leading-[22px] font-semibold text-navy">
        {label}
        {req && " *"}
      </span>
      {children}
      {note}
    </label>
  )
}

function TextCell({
  d,
  k,
  label,
  req,
  wide,
  list,
  type = "text",
  placeholder,
}: {
  d: LostDraft
  k: FieldKey
  label: string
  req?: boolean
  wide?: boolean
  list?: string
  type?: string
  placeholder?: string
}) {
  const v = field(d, k).v
  return (
    <Cell label={label} req={req} wide={wide}>
      <input
        type={type}
        value={v}
        list={list}
        placeholder={placeholder}
        aria-required={req}
        onChange={(e) => setDraft((x) => setField(x, k, e.target.value))}
        className={cn(INPUT, v ? "bg-[#faf8fe]" : "bg-white")}
      />
    </Cell>
  )
}

/** Animal: only a real kind of animal counts ("SD" doesn't). */
function Species({ d }: { d: LostDraft }) {
  const v = field(d, "species").v
  const wrong = !!v.trim() && !isAnimal(v)
  return (
    <Cell
      label="Animal"
      req
      note={wrong && <span className="text-[14px] leading-5 font-semibold text-[#a32cf0]">“{v.trim()}” isn’t a kind of animal we know — e.g. dog, cat, turtle, parrot.</span>}
    >
      <input
        value={v}
        list="re-species"
        placeholder="Dog, cat, bird…"
        aria-required
        aria-invalid={wrong}
        onChange={(e) => setDraft((x) => setField(x, "species", e.target.value))}
        className={cn(INPUT, v ? "bg-[#faf8fe]" : "bg-white", wrong && "border-[#a32cf0]")}
      />
    </Cell>
  )
}

/** The report's photo with the pet's name; Change photo reads the new one the same way the report screen does. */
function PhotoRow({ d }: { d: LostDraft }) {
  const busy = usePhotoBusy()
  const file = useRef<HTMLInputElement>(null)
  return (
    <div className="flex items-center gap-5">
      {d.lostPhoto ? (
        // eslint-disable-next-line @next/next/no-img-element -- the owner's own photo (a data URL)
        <img src={d.lostPhoto} alt="" className="size-24 shrink-0 rounded-[18px] object-cover" />
      ) : (
        <span className="grid size-24 shrink-0 place-items-center rounded-[18px] bg-[#f3eefc]">
          {/* eslint-disable-next-line @next/next/no-img-element -- small static icon */}
          <img src="/assets/desktop/report-document.svg" alt="" width={40} height={40} />
        </span>
      )}
      <div className="flex flex-col items-start gap-1.5 text-navy">
        <b className="text-[24px] leading-[33px] font-bold">{d.pet?.trim() || "Your pet"}</b>
        <span className="text-[16px] leading-[25px]">
          {d.lostPhoto ? "Photo used in your report" : "No photo yet — a photo helps people recognise your pet"}
        </span>
        <button
          type="button"
          disabled={busy}
          onClick={() => file.current?.click()}
          className="cursor-pointer text-[17px] leading-[26px] font-bold underline decoration-1 underline-offset-4 hover:text-[#8052c1] disabled:cursor-wait disabled:opacity-60"
        >
          {busy ? "Reading the photo…" : d.lostPhoto ? "Change photo" : "Add a photo"}
        </button>
        <input
          ref={file}
          type="file"
          accept="image/*"
          hidden
          onChange={(e) => {
            const f = e.target.files?.[0]
            e.target.value = ""
            if (f) addLostPhoto(f)
          }}
        />
      </div>
    </div>
  )
}

/** Last seen: the area, the day and time, the spot — typed, marked on the map or taken from where you are now. */
function LastSeen({ d }: { d: LostDraft }) {
  const t = field(d, "time")
  const day = t.date ?? ""
  const hm = t.exact ?? t.v.match(/\b(\d{1,2}:\d{2})\b/)?.[1] ?? ""
  const setWhen = (date: string, time: string) =>
    setDraft((x) => {
      const n = setTimeDate(x, date)
      if (time) {
        const f = field(n, "time")
        f.exact = time
        f.part = partOfHour(Number(time.split(":")[0]))
        f.v = dayLabel(f)
      }
      return n
    })
  const [map, setMap] = useState(false)
  const [center, setCenter] = useState<LatLng>(d.lostPin ?? DEFAULT_CENTER)
  const pin = (ll: LatLng, name: string | null) =>
    setDraft((x) => {
      const n = setField(x, "lost", name || field(x, "lost").v || "Spot marked on the map")
      n.lostPin = ll
      return n
    })
  const here = useCurrentLocation((ll, name) => {
    pin(ll, name)
    setCenter(ll)
    setMap(true)
  })
  const link = "cursor-pointer text-[17px] leading-[26px] font-bold text-navy underline decoration-1 underline-offset-4 hover:text-[#8052c1]"
  const needLoc = !isDone(d, "location")
  return (
    <>
      <div className="grid grid-cols-2 gap-6">
        <TextCell d={d} k="city" label="Area / city" req={needLoc || !!field(d, "city").v} list="re-cities" placeholder="Start typing a city…" />
        <Cell label="Missing since" req note={!day && t.v ? <span className="text-[14px] leading-5 text-d-secondary">Now: {t.v}</span> : null}>
          <span className={cn("flex h-12 items-center gap-2 rounded-[14px] border border-[#d9cfea] px-4 focus-within:border-navy focus-within:shadow-[0_0_0_3px_rgb(16_40_139/0.12)]", t.v ? "bg-[#faf8fe]" : "bg-white")}>
            <input
              type="date"
              aria-label="Day"
              max={isoDay(new Date())}
              value={day}
              onChange={(e) => e.target.value && setWhen(e.target.value, hm)}
              className="min-w-0 flex-1 bg-transparent text-[17px] leading-6 text-navy outline-none"
            />
            <input
              type="time"
              aria-label="Time"
              value={hm}
              onChange={(e) => setWhen(day || isoDay(new Date()), e.target.value)}
              className="w-[112px] bg-transparent text-[17px] leading-6 text-navy outline-none"
            />
          </span>
        </Cell>
        <TextCell d={d} k="lost" label="Last seen location" wide list="re-places" placeholder="Street, park or landmark" />
      </div>
      <div className="-mt-2 flex gap-6">
        <button
          type="button"
          aria-expanded={map}
          className={link}
          onClick={async () => {
            if (!map) setCenter(await centerFor(d))
            setMap(!map)
          }}
        >
          {map ? "Hide the map" : "Mark on the map"}
        </button>
        <button type="button" className={link} onClick={here}>
          Use my current location
        </button>
      </div>
      {map && (
        <BuddyMap
          className="h-[280px] shrink-0"
          center={center}
          zoom={15}
          hint={`Click where ${d.pet?.trim() || "your pet"} was last seen`}
          pins={d.lostPin ? [{ ll: d.lostPin, kind: "lost" }] : []}
          onPick={async (ll) => pin(ll, await spotLabel(ll, field(d, "lost").v))}
        />
      )}
    </>
  )
}
