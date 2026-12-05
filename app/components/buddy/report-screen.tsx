"use client"

/* Report a lost pet — one report, two ways to fill it: talk to Clue, or fill in the form yourself.
   Both read and write the same draft, so switching keeps everything. Clue's side runs on the app's own rules
   (lib/report/clue.ts) — no AI service needed, and the form always works without it. */

import Link from "next/link"
import { useRouter } from "next/navigation"
import { useEffect, useRef, useState } from "react"

import { cn } from "@/lib/utils"
import { DAY_PARTS, TIME_CHIPS, isoDay, type LatLng } from "@/lib/ai/engine"
import {
  applyProfile,
  cap,
  field,
  freshDraft,
  petLabel,
  reportProgress,
  REQ_LABEL,
  searchOutdated,
  type ConvoMsg,
  type FieldKey,
  type LostDraft,
} from "@/lib/ai/story"
import {
  answer,
  askMore,
  BENEFITS,
  CONVO_V,
  keepSearching,
  OPTIONS,
  petName,
  formSnapshot,
  resume,
  tidyConversation,
  startConversation,
  offerPets,
  userSays,
  welcomeBack,
  whenShort,
  type Action,
  type Ctx,
} from "@/lib/report/clue"
import {
  clearOpenDraft,
  continueInstead,
  dropOpenCopy,
  notTheSame,
  onePerPet,
  openDraft,
  clearResume,
  reportChosen,
  resumeAsked,
  similarDraft,
  similarReport,
  takeReportChosen,
} from "@/lib/drafts"
import { REPORT_PATH, signInPath } from "@/lib/guide"
import {
  SEARCH,
  openSearch,
  publishSearch,
  searchHome,
} from "@/lib/lost-search"
import { CompleteDialog } from "@/components/buddy/lost-search"
import {
  getState,
  update,
  useBuddy,
  useHydrated,
  type MyPet,
} from "@/lib/store"
import { toast } from "@/lib/toast"
import { Clue } from "@/components/buddy/clue"
import { ArrowRightIcon } from "@/components/buddy/icons"
import {
  MicButton,
  PetPhoto,
  PhotoLoading,
  Spinner,
  speciesEmoji,
} from "@/components/buddy/kit"
import { usePhotoBusy } from "@/lib/photo-busy"
import {
  addLostPhoto,
  centerFor,
  Pill,
  ReportFields,
  setDraft,
  useCurrentLocation,
} from "@/components/buddy/lost-report"
import { BuddyMap, placeName } from "@/components/buddy/map"
import { BackLink } from "@/components/buddy/page-title"
import { Button } from "@/components/ui/button"

/* ---------- running Clue: a failure never blocks the report — the form still works ---------- */

let onClueDown: (() => void) | null = null
function act(fn: (d: LostDraft) => LostDraft) {
  try {
    const next = fn(getState().draft)
    update((st) => void (st.draft = next))
  } catch (e) {
    console.error("Clue failed", e)
    onClueDown?.()
  }
}
/** The member's pets this report could be about: not one that contradicts what was already said (another name or
    animal), nor one whose search is already published — for that one Clue asks "Max already has a published report.
    Is this the same pet?" instead of starting a second report from his profile. */
const petsFor = (d: LostDraft) => {
  const s = getState()
  const searching = (id: string) =>
    s.reports.some(
      (r) =>
        r.draft.fromPet === id &&
        r.draft.submitted &&
        r.status !== "reunited" &&
        r.id !== d.id
    )
  return s.profile
    ? s.pets.filter(
        (p) => !searching(p.id) && !applyProfile(d, p, "", "").otherPet
      )
    : []
}
const ctxNow = (): Ctx => {
  const s = getState()
  return {
    signedIn: !!s.profile,
    profilePet: s.pets[0]?.name ?? null,
    profileSpecies: s.pets[0]?.species ?? null,
    pets: petsFor(s.draft).map((p) => ({ id: p.id, name: p.name })),
  }
}

/** "Use Max's profile": the report fills in from that pet's profile — only the fields still empty. */
function fillFromPet(p: MyPet) {
  act((x) => {
    const s = getState()
    const n = applyProfile(
      x,
      p,
      s.profile?.phone || s.profile?.email || "",
      s.profile?.email || ""
    ).draft
    n.fromPet = p.id
    n.memberAsked = true
    return n
  })
  say({ type: "profile", to: "used" }, `Use ${p.name}’s profile`)
}
const say = (a: Action, text: string) =>
  act((x) => answer(x, ctxNow(), a, text))

/** A signed-in owner's own pet ("Mark as lost", or "I lost my pet" with a pet in the profile): the report goes
    straight on the search map. Anyone else searches first, and publishes later if they want to. */
const publishesNow = (d: LostDraft) =>
  !!(d.fromPet && !d.published && getState().profile?.email)

/** "Search for my pet": the draft is already saved (same draft_id) — nothing is published, no email needed.
    For the owner's own pet it's "Publish on the map & search". */
function startSearch(router: ReturnType<typeof useRouter>) {
  const d = getState().draft
  const email = getState().profile?.email
  if (publishesNow(d) && email) {
    publishSearch(email)
    toast(`${petLabel(d)} is marked as lost — the report is on the map`)
  }
  router.push(SEARCH.searching)
}

export function useReadAloud() {
  const [speaking, setSpeaking] = useState<string | null>(null)
  useEffect(() => () => window.speechSynthesis?.cancel(), [])
  const toggle = (id: string, text: string) => {
    const synth = window.speechSynthesis
    if (!synth) return toast("Reading aloud isn’t supported in this browser")
    synth.cancel()
    if (speaking === id) return setSpeaking(null)
    const u = new SpeechSynthesisUtterance(text.replace(/[↑✧]/g, ""))
    u.lang = /[а-яё]/i.test(text) ? "ru-RU" : "en-GB"
    u.onend = u.onerror = () => setSpeaking((cur) => (cur === id ? null : cur))
    setSpeaking(id)
    synth.speak(u)
  }
  return { speaking, toggle }
}

/* ---------- the screen ---------- */

const ON_REPORT = "buddy:on-report"

/** "You already have a draft — continue it or start a new one?" — asked when the report opens and unfinished
    reports exist, so starting again doesn't leave yet another draft behind. Not asked after a reload of this page,
    nor when the report was just picked (a draft from Home, Mark as lost, back from sign-in). */
export function ReportScreen() {
  const ready = useHydrated()
  if (!ready)
    return (
      <p className="py-10 text-center text-sm text-muted-foreground">
        Loading your report…
      </p>
    )
  return <ReportEntry />
}

function ReportEntry() {
  const [offer, setOffer] = useState(() =>
    reportChosen() || sessionStorage.getItem(ON_REPORT)
      ? []
      : onePerPet(getState().drafts).slice(0, 4)
  )
  const [chosen, setChosen] = useState(false)
  // opened with Continue: Clue picks the report up again (what's left, the next question)
  const [resumed, setResumed] = useState(resumeAsked)
  useEffect(() => {
    takeReportChosen()
    clearResume()
    sessionStorage.setItem(ON_REPORT, "1")
    return () => sessionStorage.removeItem(ON_REPORT)
  }, [])
  if (offer.length)
    return (
      <DraftChooser
        drafts={offer}
        onPick={(id) => {
          if (id) {
            openDraft(id)
            takeReportChosen() // chosen here: not a choice for the next visit
            clearResume()
            setResumed(true)
          } else update((st) => void (st.draft = freshDraft()))
          setChosen(true)
          setOffer([])
        }}
      />
    )
  return <ReportFlow chosen={chosen} resumed={resumed} />
}

const draftTitle = (x: LostDraft) => {
  const name = x.pet || field(x, "name").v
  const sp = cap(field(x, "species").v || x.species || "")
  return name
    ? `${name}${sp ? ` · ${sp}` : ""}`
    : sp
      ? `${sp} report`
      : "Lost pet report"
}
const draftUpdated = (t?: number) => {
  if (!t) return "Draft"
  const d = new Date(t)
  const days = Math.round(
    (new Date().setHours(0, 0, 0, 0) - new Date(t).setHours(0, 0, 0, 0)) / 864e5
  )
  return `Updated ${days === 0 ? "today" : days === 1 ? "yesterday" : d.toLocaleDateString("en-GB", { day: "numeric", month: "short" })}`
}

function DraftChooser({
  drafts,
  onPick,
}: {
  drafts: LostDraft[]
  onPick: (id: string | null) => void
}) {
  const text =
    drafts.length === 1
      ? `You already have a report you started — ${draftTitle(drafts[0])}. Continue editing it, or start a new one?`
      : `You already have ${drafts.length} reports you started. Continue one of them, or start a new one?`
  return (
    <div className="flex w-full flex-col gap-3 pt-2 pb-4">
      <BackLink href="/lost-found">Lost & Found</BackLink>
      <h1 className="text-h1">Report a lost pet</h1>
      <div className="flex items-end gap-2">
        <Clue
          state="hello"
          width={120}
          alt="Clue"
          priority
          className="shrink-0"
        />
        <p className="speech-left mb-3 max-w-[420px] rounded-[22px] rounded-bl-md bg-white px-4 py-3 text-[15px] leading-[21px] text-navy shadow-soft">
          {text}
        </p>
      </div>
      <ul className="flex flex-col gap-2">
        {drafts.map((x, i) => (
          <li key={x.id}>
            <button
              type="button"
              onClick={() => onPick(x.id!)}
              className="flex w-full cursor-pointer items-center gap-3 rounded-[22px] bg-white p-3 text-left shadow-soft transition-colors hover:bg-tint"
            >
              <PetPhoto
                src={x.lostPhoto}
                emoji={speciesEmoji(field(x, "species").v || x.species)}
                size={52}
              />
              <span className="flex min-w-0 flex-1 flex-col">
                <b className="truncate text-[15px] text-navy">
                  {draftTitle(x)}
                </b>
                <span className="text-[12.5px] text-muted-foreground">
                  Draft · {draftUpdated(x.updatedAt)}
                </span>
              </span>
              <span
                className={cn(
                  "shrink-0 rounded-full px-4 py-2 text-[13px] font-bold",
                  i === 0 ? "bg-navy text-white" : "bg-tint text-navy"
                )}
              >
                Continue
              </span>
            </button>
          </li>
        ))}
      </ul>
      <Button
        variant="outline"
        className="self-start"
        onClick={() => onPick(null)}
      >
        Start a new report
      </Button>
    </div>
  )
}

function ReportFlow({
  chosen,
  resumed,
}: {
  chosen: boolean
  resumed: boolean
}) {
  const s = useBuddy()
  const ready = useHydrated()
  const d = s.draft
  const mode = d.mode ?? "clue"
  const [cardOpen, setCardOpen] = useState(false)
  const [spot, setSpot] = useState(false)
  const [down, setDown] = useState(false)
  const started = useRef(false)
  // where the sticky report card ends, so the form's "Search for my pet" can stick right under it
  const cardRef = useRef<HTMLDivElement>(null)
  const [cardBottom, setCardBottom] = useState(0)
  useEffect(() => {
    const el = cardRef.current
    if (!el) return
    const measure = () =>
      setCardBottom(parseFloat(getComputedStyle(el).top) + el.offsetHeight)
    const ro = new ResizeObserver(measure)
    ro.observe(el)
    window.addEventListener("resize", measure)
    return () => {
      ro.disconnect()
      window.removeEventListener("resize", measure)
    }
  }, [ready])

  useEffect(() => {
    onClueDown = () => setDown(true)
    return () => void (onClueDown = null)
  }, [])

  // first messages, or "welcome back" to a report left unfinished
  useEffect(() => {
    if (!ready || started.current) return
    started.current = true
    const cur = getState().draft
    const KEY = "buddy:report-visit"
    if (!cur.convo?.length || cur.convoV !== CONVO_V)
      act((x) => startConversation(x, ctxNow()))
    else act(tidyConversation)
    // back from the sign-in page: offer the member's pets (once)
    act((x) => offerPets(x, ctxNow()))
    // "welcome back": when the report was opened with Continue, or after a real break (once — not on every reload).
    // Clue says what's still needed and asks the next thing.
    const kept = !!cur.convo?.length && cur.convoV === CONVO_V
    if (
      kept &&
      (resumed ||
        (!chosen &&
          sessionStorage.getItem(KEY) !== cur.convo![0].id &&
          Date.now() - (cur.updatedAt ?? 0) > 30 * 60e3))
    )
      act((x) => welcomeBack(x, ctxNow()))
    sessionStorage.setItem(KEY, getState().draft.convo?.[0]?.id ?? "")
  }, [ready, chosen, resumed])

  const toManual = () =>
    act((x) =>
      x.mode === "manual"
        ? x
        : { ...x, mode: "manual", formSnap: formSnapshot(x) }
    )
  const toClue = () => {
    setDown(false)
    if (mode !== "clue") act((x) => resume(x, ctxNow()))
  }

  if (!ready)
    return (
      <p className="py-10 text-center text-sm text-muted-foreground">
        Loading your report…
      </p>
    )

  return (
    <div
      className="flex w-full flex-col gap-3 pt-2 pb-4"
      style={{ "--card-bottom": `${cardBottom}px` } as React.CSSProperties}
    >
      <BackLink href="/lost-found">Lost & Found</BackLink>
      <div>
        <h1 className="text-h1 lg:text-[44px] lg:leading-[48px] lg:tracking-[-1.4px]">
          Report a lost pet
        </h1>
        <p className="mt-1 text-[14.5px] leading-[20px] text-muted-foreground lg:mt-2 lg:text-[18px] lg:leading-[24px] lg:text-sub">
          Create a report and get help to find your pet faster.
        </p>
      </div>
      <div ref={cardRef} className="sticky top-2 z-30 md:top-20">
        <ReportCard d={d} open={cardOpen} setOpen={setCardOpen} />
      </div>
      <ModeSwitch
        mode={down ? "manual" : mode}
        onClue={toClue}
        onManual={toManual}
      />
      {down && (
        <div className="flex items-center gap-3 rounded-card bg-white p-4 shadow-soft">
          <Clue state="no-results" width={56} alt="" />
          <div className="flex flex-col gap-2 text-[13px]">
            <b className="text-[15px]">Clue is temporarily unavailable</b>
            Your report is saved — carry on in the form, or try again.
            <div className="flex gap-2">
              <Button size="sm" onClick={() => (setDown(false), toManual())}>
                Continue manually
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={() => setDown(false)}
              >
                Try again
              </Button>
            </div>
          </div>
        </div>
      )}
      {mode === "clue" && !down ? (
        <>
          <Conversation
            d={d}
            onEdit={() => setCardOpen(true)}
            onSpot={() => setSpot(true)}
          />
          {/* asked where the conversation is, right above where you type */}
          <SameReport d={d} />
          <InputBar
            onSend={(text) => act((x) => userSays(x, ctxNow(), text))}
          />
          {/* a computer: the privacy line sits under the message box (on a phone it follows Clue's first messages) */}
          {(d.convo ?? []).some((m) => m.data?.benefits) && (
            <p className="mt-1 hidden items-center justify-center gap-2 text-[15px] text-sub lg:flex">
              {/* eslint-disable-next-line @next/next/no-img-element -- small static icon */}
              <img
                src="/assets/icons/lock.svg"
                alt=""
                width={20}
                height={20}
                className="shrink-0"
              />
              Your information and photos stay private and are only used for the
              search.
            </p>
          )}
        </>
      ) : (
        <>
          <SameReport d={d} />
          <ManualForm d={d} onClue={toClue} />
        </>
      )}
      {spot && <SpotPicker d={d} onClose={() => setSpot(false)} />}
    </div>
  )
}

/** "This looks like the report you already started for Max — continue that one?" Asked as soon as the report being
    filled in is clearly the same pet as another one (its name and animal, or the animal and two more details), so
    the same pet doesn't end up with several reports. */
/** A new report that looks like one the owner already has — the same name and animal, or the same animal and breed
    (one owner rarely loses two dachshunds at once): Clue asks before a second report of the same pet is made. A
    published search comes first, then a draft. (A saved pet is offered by Clue's own "Is this about Max?".) */
function SameReport({ d }: { d: LostDraft }) {
  const router = useRouter()
  const report = d.submitted ? null : similarReport(d)
  const draft = d.submitted || report ? null : similarDraft(d)
  const other = report?.draft ?? draft
  // brought into view when it comes up, so it isn't missed
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (other?.id)
      ref.current?.scrollIntoView({ block: "nearest", behavior: "smooth" })
  }, [other?.id])
  if (!other) return null
  // "Max", else "your dachshund", else "this pet"
  const breed = field(other, "breed").v.trim() || other.photoBreed?.trim() || ""
  const name =
    other.pet?.trim() ||
    field(other, "name").v.trim() ||
    (breed ? `your ${breed.toLowerCase()}` : "this pet")
  const Name = name.charAt(0).toUpperCase() + name.slice(1)
  const text = report
    ? `${Name} already has a published report. Is this the same pet? I’ll open ${name}’s search instead of making a second report.`
    : `This looks like the report you already started for ${name} (${draftUpdated(other.updatedAt).toLowerCase()}). Is it the same pet? I’ll continue that one and add what you’ve just told me.`
  return (
    <div ref={ref} className="flex items-end gap-2" role="status">
      <Clue state="thinking" width={56} alt="Clue" className="shrink-0" />
      <div className="speech-left mb-1 flex max-w-[460px] flex-col gap-2.5 rounded-[22px] rounded-bl-md bg-white px-4 py-3 text-[14.5px] leading-[20px] text-navy shadow-soft">
        <p>{text}</p>
        <div className="flex flex-wrap gap-2">
          <Button
            size="sm"
            onClick={() => {
              if (report) {
                dropOpenCopy()
                openSearch(report.id)
                router.push(SEARCH.workspace)
              } else {
                continueInstead(draft!.id!)
                act((x) => welcomeBack(x, ctxNow()))
              }
            }}
          >
            {report ? `Open ${name}’s search` : "Yes, continue that report"}
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={() => notTheSame(other.id!)}
          >
            No, it’s another pet
          </Button>
        </div>
      </div>
    </div>
  )
}

/* ---------- report card: what's known; tap to review & edit ---------- */

function facts(d: LostDraft) {
  return [
    field(d, "species").v,
    cap(whenShort(d)),
    field(d, "lost").v || field(d, "city").v,
    field(d, "size").v,
    field(d, "colour").v,
  ].filter((v) => v && v !== "Not sure")
}

function ReportCard({
  d,
  open,
  setOpen,
}: {
  d: LostDraft
  open: boolean
  setOpen: (v: boolean) => void
}) {
  const f = facts(d)
  return (
    <section className="rounded-[22px] bg-lost-soft px-3.5 lg:rounded-[26px] lg:px-7">
      <div className="flex items-center gap-3 py-3 lg:gap-5 lg:py-4">
        <PetPhoto
          src={d.lostPhoto}
          emoji={speciesEmoji(d.species)}
          size={60}
          className={d.lostPhoto ? undefined : "bg-transparent"}
        />
        <span className="flex min-w-0 flex-1 flex-col">
          <b className="truncate text-[16px] lg:text-[20px] lg:leading-[26px]">
            Your report{d.pet ? `: ${d.pet}` : ""}
          </b>
          {f.length > 0 && (
            <span className="text-[13px] leading-[17px] font-bold lg:text-[15px] lg:leading-[21px]">
              {f.join(" · ")}
            </span>
          )}
          <span className="text-[11.5px] text-muted-foreground lg:text-[14px]">
            {f.length || d.lostPhoto
              ? "Saved automatically"
              : "Nothing added yet"}
          </span>
        </span>
        <button
          type="button"
          aria-expanded={open}
          onClick={() => setOpen(!open)}
          className="flex cursor-pointer items-center gap-1 self-start text-[13.5px] font-bold lg:gap-1.5 lg:self-center lg:text-[17px]"
        >
          {/* eslint-disable-next-line @next/next/no-img-element -- small static icon */}
          <img
            src="/assets/edit.svg"
            alt=""
            width={16}
            height={16}
            className="lg:size-5"
          />
          {open ? "Done" : "Edit"}
        </button>
      </div>
      {open && (
        <div className="-mx-3 flex max-h-[62svh] flex-col gap-3 overflow-y-auto px-3 pb-3 md:max-h-[calc(100svh-180px)]">
          <PhotoRow d={d} />
          <ReportFields d={d} />
          <div className="flex items-center justify-between">
            <button
              type="button"
              className="cursor-pointer text-[13px] font-semibold text-magenta underline"
              onClick={() => {
                if (
                  !confirm(
                    "Clear the whole report? Everything you added will be deleted."
                  )
                )
                  return
                clearOpenDraft()
                act((x) => startConversation(x, ctxNow()))
                sessionStorage.setItem(
                  "buddy:report-visit",
                  getState().draft.convo?.[0]?.id ?? ""
                )
                setOpen(false)
              }}
            >
              Clear all
            </button>
            <Button variant="outline" size="sm" onClick={() => setOpen(false)}>
              Done
            </Button>
          </div>
        </div>
      )}
    </section>
  )
}

/** `thumb={false}` where the photo is already shown just above, so it isn't there twice. */
export function PhotoRow({
  d,
  thumb = true,
}: {
  d: LostDraft
  thumb?: boolean
}) {
  const busy = usePhotoBusy()
  return (
    <div className="flex items-center gap-3">
      {thumb && (
        <PetPhoto src={d.lostPhoto} emoji={speciesEmoji(d.species)} size={56} />
      )}
      <div className="flex flex-col gap-1">
        {busy ? (
          <PhotoLoading />
        ) : (
          <span className="text-[12.5px] text-muted-foreground">
            {d.photoNote ??
              (d.submitted
                ? "A photo helps people recognise your pet. It’s shown on your published report."
                : "A photo helps people recognise your pet. It stays private until you publish.")}
          </span>
        )}
        <PhotoButton
          label={d.lostPhoto ? "Change photo" : "Add photo"}
          onDone={() => setDraft((x) => ({ ...x, photoChoice: "photo" }))}
        />
      </div>
    </div>
  )
}

function PhotoButton({
  label,
  onDone,
  primary,
}: {
  label: string
  onDone: () => void
  primary?: boolean
}) {
  const ref = useRef<HTMLInputElement>(null)
  const busy = usePhotoBusy()
  return (
    <>
      <Button
        size={primary ? "default" : "sm"}
        variant={primary ? "default" : "outline"}
        className={primary ? "w-full" : "w-fit"}
        disabled={busy}
        aria-busy={busy}
        onClick={() => ref.current?.click()}
      >
        {/* while a photo loads only Clue's message shows a spinner — one, not three */}
        {busy ? (
          "Loading photo…"
        ) : (
          <>
            {/* eslint-disable-next-line @next/next/no-img-element -- small static icon */}
            <img
              src="/assets/icons/camera.svg"
              alt=""
              width={20}
              height={20}
              className={primary ? "brightness-0 invert" : ""}
            />
            {label}
          </>
        )}
      </Button>
      <input
        ref={ref}
        type="file"
        accept="image/*"
        hidden
        onChange={async (e) => {
          const f = e.target.files?.[0]
          e.target.value = ""
          if (!f) return
          await addLostPhoto(f)
          onDone()
        }}
      />
    </>
  )
}

export function ModeSwitch({
  mode,
  onClue,
  onManual,
  manualLabel = "Fill in the form myself",
  label = "How to fill in the report",
}: {
  mode: "clue" | "manual"
  onClue: () => void
  onManual: () => void
  manualLabel?: string
  label?: string
}) {
  // a phone and tablet: a switch — the chosen option is a filled pill (pink for Clue, navy for the form), the other is
  // plain text, no box around the two. A computer (as in the mockup): two words, the chosen one underlined in lilac.
  const tab =
    "flex-1 cursor-pointer rounded-full px-3 py-2 text-[13.5px] font-bold transition-colors lg:flex-none lg:rounded-none lg:border-b-[3px] lg:border-transparent lg:bg-transparent lg:px-3 lg:pt-1 lg:pb-2 lg:text-[18px] lg:text-navy lg:hover:bg-transparent lg:aria-selected:border-[#b584fd]"
  return (
    <div role="tablist" aria-label={label} className="flex gap-1 lg:gap-8">
      <button
        role="tab"
        type="button"
        aria-selected={mode === "clue"}
        onClick={onClue}
        className={cn(
          tab,
          mode === "clue" ? "bg-pink text-white" : "text-navy hover:bg-white/60"
        )}
      >
        <span className="lg:hidden">✧ Clue</span>
        <span className="hidden lg:inline">With Clue</span>
      </button>
      <button
        role="tab"
        type="button"
        aria-selected={mode === "manual"}
        onClick={onManual}
        className={cn(
          tab,
          mode === "manual"
            ? "bg-navy text-white"
            : "text-navy hover:bg-white/60"
        )}
      >
        {manualLabel}
      </button>
    </div>
  )
}

/* ---------- the form ---------- */

const NEEDED: FieldKey[] = ["species", "city", "lost", "time", "size", "colour"]

function ManualForm({ d, onClue }: { d: LostDraft; onClue: () => void }) {
  return (
    <div className="flex flex-col gap-3">
      <h2 className="text-section">Needed to start the search</h2>
      <ReportFields d={d} keys={NEEDED} />
      {/* right under the required fields — not after all the optional ones */}
      <NextStep d={d} />
      <h2 className="mt-4 text-section">Photo and more details</h2>
      <p className="-mt-2 text-[13px] text-muted-foreground">
        Optional — they help people recognise your pet.
      </p>
      <PhotoRow d={d} />
      <ReportFields
        d={d}
        keys={d.fields.map((f) => f.k).filter((k) => !NEEDED.includes(k))}
      />
      <Button variant="outline" className="self-center" onClick={onClue}>
        ✧ Continue with Clue
      </Button>
    </div>
  )
}

/** The form's search button: the full width on a phone; on a tablet or computer a normal-sized button under the
    inputs (148px = the label column + gap of the field rows), not a bar across the whole form. */
const WIDE_ONLY_ON_PHONE = "md:min-w-64 md:self-start md:px-8"

/** What happens next: "all set — search", or what's still needed. Once ready it sticks under the report card,
    so the one "Search for my pet" stays in reach while the optional fields scroll up beneath it. */
function NextStep({ d }: { d: LostDraft }) {
  const router = useRouter()
  const p = reportProgress(d)
  // not ready yet: the button is there but can't be pressed, and the line above it says what's still missing
  if (!p.ready)
    return (
      <div className="flex flex-col gap-2 pt-2 pb-3 md:pl-[148px]">
        {/* the fields by the names they have in the form, so they're easy to find above */}
        <p id="still-needed" className="text-[14px] text-foreground">
          To start the search, fill in:{" "}
          <b className="text-magenta">
            {p.missing
              .map((k) =>
                // either of the two place fields (or a pin) is enough
                k === "location" ? "Area / city or Last seen" : REQ_LABEL[k]
              )
              .join(", ")}
          </b>
        </p>
        <Button
          variant="green"
          disabled
          aria-describedby="still-needed"
          className={WIDE_ONLY_ON_PHONE}
        >
          {publishesNow(d) ? "Publish on the map & search" : "Search for my pet"}
        </Button>
      </div>
    )
  const outdated = searchOutdated(d)
  return (
    <div className="sticky top-[var(--card-bottom)] z-20 -mx-1 flex flex-col gap-2 bg-tint/90 px-1 pt-2 pb-3 backdrop-blur-xl md:pl-[148px]">
      <p className="flex items-center gap-2 text-[14px] font-bold text-teal">
        <span
          className="grid size-[18px] place-items-center rounded-full bg-match-soft text-[11px] font-extrabold"
          aria-hidden
        >
          ✓
        </span>
        {outdated
          ? "Your report has been updated."
          : "All required fields are filled."}
      </p>
      {d.search?.ranAt && !outdated ? (
        <Button
          className={WIDE_ONLY_ON_PHONE}
          onClick={() => router.push(searchHome(d)!)}
        >
          Back to my search
        </Button>
      ) : (
        <Button
          variant="green"
          className={WIDE_ONLY_ON_PHONE}
          onClick={() => startSearch(router)}
        >
          {outdated
            ? "Check for matches again"
            : publishesNow(d)
              ? "Publish on the map & search"
              : "Search for my pet"}
        </Button>
      )}
    </div>
  )
}

/* ---------- the conversation ---------- */

function Conversation({
  d,
  onEdit,
  onSpot,
}: {
  d: LostDraft
  onEdit: () => void
  onSpot: () => void
}) {
  const end = useRef<HTMLDivElement>(null)
  const { speaking, toggle } = useReadAloud()
  const msgs = d.convo ?? []
  // a new report opens at the top, so the title, the report card and Clue's hello are what the owner sees first;
  // a report already started opens at Clue's latest question; after that, new messages are followed
  const seen = useRef<number | null>(null)
  const busy = usePhotoBusy()
  const answered = msgs.some((m) => m.from === "me")
  // the question waiting for an answer: Clue's latest message, while it still asks something
  const last = msgs.at(-1)
  const asking =
    last && last.from !== "me" && last.kind && !last.done ? last.id : null
  useEffect(() => {
    const before = seen.current
    seen.current = msgs.length
    if (before === null) {
      if (answered) end.current?.scrollIntoView({ block: "end" })
      return
    }
    if (before && msgs.length > before)
      end.current?.scrollIntoView({ behavior: "smooth", block: "end" })
  }, [msgs.length, answered])
  // a photo can take half a minute to load and read: Clue says so, so the page doesn't look frozen
  useEffect(() => {
    if (busy) end.current?.scrollIntoView({ behavior: "smooth", block: "end" })
  }, [busy])
  return (
    <div className="flex flex-col gap-2 py-1 lg:gap-6" aria-live="polite">
      {msgs.map((m, i) =>
        m.from === "me" ? (
          <MyMessage key={m.id} m={m} />
        ) : (
          <ClueMessage
            key={m.id}
            m={m}
            d={d}
            withHelp={!!m.data?.hero && !!msgs[i + 1]?.data?.benefits}
            asking={m.id === asking}
            speaking={speaking === m.id}
            onRead={(text) => toggle(m.id, text)}
            onEdit={onEdit}
            onSpot={onSpot}
          />
        )
      )}
      {busy && (
        <p
          role="status"
          className="speech-left flex max-w-[min(90%,520px)] items-center gap-2.5 self-start rounded-[22px] rounded-bl-md bg-white px-4 py-3 text-[15px] leading-[21px] text-navy shadow-soft lg:ml-[214px] lg:px-6 lg:py-4 lg:text-[17px] lg:leading-[25px]"
        >
          <Spinner className="size-5 text-pink-ink" />
          Loading your photo… Please wait, I’m looking at it — it can take up to
          half a minute.
        </p>
      )}
      {/* scrolled to stays above the sticky input bar */}
      <div ref={end} className="scroll-mb-24" />
    </div>
  )
}

/** Read one of Clue's messages aloud: a round speaker in the bubble's corner (the bubble needs `relative pr-14`). */
export function ReadButton({
  speaking,
  onRead,
  className,
}: {
  speaking: boolean
  onRead: () => void
  /** "static" puts it in the line instead of the bubble's corner. */
  className?: string
}) {
  return (
    <button
      type="button"
      onClick={onRead}
      aria-pressed={speaking}
      aria-label={
        speaking ? "Stop reading this message" : "Read this message aloud"
      }
      title={speaking ? "Stop reading" : "Read aloud"}
      className={cn(
        "absolute top-2.5 right-2.5 grid size-9 cursor-pointer place-items-center rounded-full bg-tint text-navy hover:bg-tint-2 aria-pressed:bg-navy aria-pressed:text-white",
        className
      )}
    >
      <svg
        width="20"
        height="20"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden
      >
        <path d="M11 5 6 9H3v6h3l5 4V5Z" />
        {speaking ? (
          <path d="M16 9v6M20 9v6" />
        ) : (
          <path d="M15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13" />
        )}
      </svg>
    </button>
  )
}

function ClueMessage({
  m,
  d,
  withHelp,
  asking,
  speaking,
  onRead,
  onEdit,
  onSpot,
}: {
  m: ConvoMsg
  d: LostDraft
  /** a computer: the hello also lists what Clue can do (the next message then only asks) */
  withHelp?: boolean
  /** a computer: this is what to do next — its first sentence bigger */
  asking?: boolean
  speaking: boolean
  onRead: (text: string) => void
  onEdit: () => void
  onSpot: () => void
}) {
  const points = m.data?.benefits ? BENEFITS(d.pet || "your pet") : []
  const readText = points.length
    ? [
        "Here’s what we can do together.",
        ...points.map((b) => `${b.title}. ${b.sub}`),
        m.text,
      ].join(" ")
    : m.text
  // big enough to see and tap: this is for people who don't see well (spec §13)
  const read = readText && (
    <ReadButton speaking={speaking} onRead={() => onRead(readText)} />
  )
  const help = withHelp ? BENEFITS(d.pet || "your pet") : []
  const bubble = (
    <div
      className={cn(
        "speech-left relative flex flex-col gap-1.5 rounded-[22px] rounded-bl-md bg-white py-3 pr-14 pl-4 text-[15px] leading-[21px] text-navy shadow-soft",
        DESK_BUBBLE,
        // a computer: the hello's tail points at Clue beside it; the others keep the tail at the bottom corner
        m.data?.hero ? "speech-desk-hello" : "lg:rounded-bl-md"
      )}
    >
      <ClueName />
      <p className={cn("whitespace-pre-line", asking && "lg:hidden")}>
        {/* stays a link until they sign in, even after later answers */}
        {m.data?.signIn && !getState().profile ? (
          <SignInLink text={m.text} />
        ) : (
          m.text
        )}
      </p>
      {asking && <AskingText text={m.text} />}
      {m.kind === "understood" && (
        <button
          type="button"
          onClick={onEdit}
          className="cursor-pointer self-start text-[12.5px] font-bold text-pink-ink underline"
        >
          Review & edit
        </button>
      )}
      {m.kind === "saved" && (
        <span className="text-[11.5px] font-bold text-green">
          ✓ Saved to your report
        </span>
      )}
      {help.length > 0 && (
        <div className="mt-3 hidden flex-col gap-3 lg:flex">
          <b className="text-[18px] leading-[24px] font-bold">
            Here’s how I can help
          </b>
          <ul className="flex flex-col gap-2">
            {help.map((b) => (
              <li key={b.icon} className="flex items-center gap-4">
                {/* eslint-disable-next-line @next/next/no-img-element -- decorative static illustration */}
                <img
                  src={`/assets/icons/${b.icon}.svg`}
                  alt=""
                  width={52}
                  height={52}
                  className="shrink-0"
                />
                <span className="text-[17px] leading-[25px]">{b.wide}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
      {read}
    </div>
  )
  // the first message: a big Clue next to it (a computer: bigger, beside a wide bubble)
  if (m.data?.hero)
    return (
      <div className="flex items-end gap-2 lg:items-start lg:gap-6">
        <Clue
          state="hello"
          width={140}
          alt="Clue"
          priority
          className="shrink-0 lg:hidden"
        />
        <Clue
          state="hello"
          width={DESK_CLUE}
          alt="Clue"
          className="hidden shrink-0 lg:block"
        />
        <div className="mb-3 max-w-[min(100%,420px)] lg:mb-0 lg:max-w-none lg:min-w-0 lg:flex-1">
          {bubble}
        </div>
      </div>
    )
  // what Clue can do, then the photo question — a message in the dialog like the others
  if (m.data?.benefits)
    return (
      <div className="flex flex-col gap-2 lg:gap-4">
        <div
          className={cn(
            "speech-left relative flex max-w-[min(90%,520px)] flex-col gap-3 rounded-[22px] rounded-bl-md bg-white py-3.5 pr-14 pl-4 text-[15px] leading-[21px] text-navy shadow-soft lg:max-w-none",
            DESK_BUBBLE,
            DESK_INDENT,
            // a computer: the list is in the hello above, so with nothing to ask this bubble isn't shown
            !m.text && "lg:hidden",
            "lg:rounded-bl-md"
          )}
        >
          <ClueName />
          <b className="text-[16.5px] leading-[22px] lg:hidden">
            Here’s what we can do together:
          </b>
          <ul className="flex flex-col gap-2.5 lg:hidden">
            {points.map((b) => (
              <li key={b.icon} className="flex items-center gap-3">
                {/* eslint-disable-next-line @next/next/no-img-element -- decorative static illustration */}
                <img
                  src={`/assets/icons/${b.icon}.svg`}
                  alt=""
                  width={44}
                  height={44}
                  className="shrink-0"
                />
                <span>
                  <b className="block text-[15px]">{b.title}</b>
                  <span className="text-[13.5px] text-muted-foreground">
                    {b.sub}
                  </span>
                </span>
              </li>
            ))}
          </ul>
          {m.text && (
            <p className={cn("font-bold lg:-mt-1.5", asking && "lg:hidden")}>
              {m.text}
            </p>
          )}
          {m.text && asking && <AskingText text={m.text} />}
          {read}
        </div>
        {!m.done && m.kind === "photo" && (
          <div className="max-w-[min(90%,520px)] lg:max-w-none">
            <PhotoChoice m={m} d={d} />
          </div>
        )}
        <p className="flex max-w-[min(90%,520px)] items-start gap-2 text-[13px] text-muted-foreground lg:hidden">
          {/* eslint-disable-next-line @next/next/no-img-element -- small static icon */}
          <img
            src="/assets/icons/lock.svg"
            alt=""
            width={18}
            height={18}
            className="shrink-0"
          />
          Your information and photos stay private and are only used for the
          search.
        </p>
      </div>
    )
  // later messages: just the bubble — Clue is already shown once at the top of the dialog
  return (
    <div className={cn("flex flex-col gap-2", DESK_INDENT)}>
      <div className="max-w-[min(90%,520px)] lg:max-w-none">{bubble}</div>
      {!m.done && <Replies m={m} d={d} onSpot={onSpot} onEdit={onEdit} />}
    </div>
  )
}

/* a computer (≥ 1024 px): a big Clue on the left, his messages in a column beside him */
const DESK_CLUE = 190
const DESK_INDENT = "lg:ml-[214px]"
const DESK_BUBBLE =
  "lg:gap-1 lg:rounded-[26px] lg:py-4 lg:pr-16 lg:pl-6 lg:text-[17px] lg:leading-[25px]"

/** The question waiting for an answer, on a computer: its first sentence is what to do, a little bigger and bold; the
    rest explains, in plain text. */
function AskingText({ text }: { text: string }) {
  // the first sentence, or what comes before " — "; the rest on its own line
  const dash = text.indexOf(" — ")
  const stop = text.search(/[.?!](\s|$)/)
  let head = text
  let rest = ""
  if (dash > 0 && (stop < 0 || dash < stop)) {
    head = text.slice(0, dash) + "."
    rest = text.slice(dash + 3).trim()
    rest = rest.charAt(0).toUpperCase() + rest.slice(1)
  } else if (stop >= 0) {
    head = text.slice(0, stop + 1)
    rest = text.slice(stop + 1).trim()
  }
  return (
    <div className="hidden flex-col gap-1 lg:flex">
      <p className="text-[19px] leading-[26px] font-extrabold">{head}</p>
      {rest && <p className="text-[16px] leading-[23px] text-sub">{rest}</p>}
    </div>
  )
}

/** Who is speaking, over each of Clue's bubbles on a computer. */
function ClueName() {
  return (
    <span className="hidden text-[15px] leading-[20px] font-extrabold lg:block">
      Clue
    </span>
  )
}

/** "My pet is back home" in the chat: Clue asks before ending anything. */
function ReunitedReplies() {
  const [open, setOpen] = useState(false)
  return (
    <div className="flex flex-wrap gap-1.5 pl-1">
      <Button size="sm" onClick={() => setOpen(true)}>
        Complete search
      </Button>
      <Button
        size="sm"
        variant="outline"
        onClick={() => act((x) => keepSearching(x, "Not yet"))}
      >
        Not yet
      </Button>
      <CompleteDialog open={open} onClose={() => setOpen(false)} />
    </div>
  )
}

/** "…sign in…" in Clue's first message is a lilac link (until they sign in): it opens the sign-in page (email and
    password) and comes back to this report, where Clue offers the member's pets — nothing is filled in by itself. */
function SignInLink({ text }: { text: string }) {
  const i = text.indexOf("sign in")
  if (i < 0) return <>{text}</>
  return (
    <>
      {text.slice(0, i)}
      <Link
        href={signInPath(REPORT_PATH)}
        className="rounded-sm font-bold text-pink-ink underline decoration-pink/60 decoration-2 underline-offset-[3px] transition-colors hover:text-magenta hover:decoration-pink-ink focus-visible:ring-2 focus-visible:ring-pink focus-visible:outline-none"
      >
        sign in
      </Link>
      {text.slice(i + 7)}
    </>
  )
}

/** Upload a photo or describe the pet — two buttons side by side (Figma: Button / navy + white). */
function PhotoChoice({ m, d }: { m: ConvoMsg; d: LostDraft }) {
  const n = petName(d)
  const describe = m.data?.fresh
    ? "Answer questions"
    : `Describe ${d.pet || "my pet"}`
  return (
    <div className="grid grid-cols-2 gap-2.5">
      <PhotoButton
        primary
        label="Upload photo"
        onDone={() => say({ type: "photo", to: "added" }, "Photo added")}
      />
      <Button
        variant="outline"
        className="w-full"
        onClick={() =>
          say(
            { type: "photo", to: "describe" },
            m.data?.fresh
              ? "No photo — answer a few questions"
              : `No photo — I’ll describe ${n}`
          )
        }
      >
        {describe}
      </Button>
    </div>
  )
}

function MyMessage({ m }: { m: ConvoMsg }) {
  const [open, setOpen] = useState(false)
  if (!m.voice)
    return (
      <p className="speech-right max-w-[80%] self-end rounded-[20px] rounded-br-md bg-navy px-3.5 py-2.5 text-[14px] leading-[19px] text-white">
        {m.text}
      </p>
    )
  return (
    <div className="flex max-w-[80%] flex-col items-end gap-1 self-end">
      <span className="speech-right rounded-[20px] rounded-br-md bg-navy px-3.5 py-2.5 text-[14px] text-white">
        Voice message · {fmtSec(m.voice)}
      </span>
      <button
        type="button"
        onClick={() => setOpen(!open)}
        className="cursor-pointer text-[11.5px] font-semibold text-muted-foreground"
      >
        {open ? "Hide transcript" : "View transcript"}
      </button>
      {open && <p className="text-[13px] text-navy italic">“{m.text}”</p>}
    </div>
  )
}

const fmtSec = (s: number) =>
  `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, "0")}`

/** Quick answers under Clue's latest message — the user can always type or speak instead. */
function Replies({
  m,
  d,
  onSpot,
  onEdit,
}: {
  m: ConvoMsg
  d: LostDraft
  onSpot: () => void
  onEdit: () => void
}) {
  const router = useRouter()
  const wrap = "flex flex-wrap gap-1.5 pl-1"
  const chip = "px-3.5 py-2 text-[13px]"
  switch (m.kind) {
    case "photo":
      return (
        <div className="max-w-[min(90%,520px)]">
          <PhotoChoice m={m} d={d} />
        </div>
      )
    case "profile":
      return (
        <div className={wrap}>
          {petsFor(d).map((p) => (
            <Button
              key={p.id}
              size="sm"
              className="pl-1.5"
              onClick={() => fillFromPet(p)}
            >
              <PetPhoto
                src={p.photo || null}
                emoji={speciesEmoji(p.species)}
                size={26}
                className="rounded-full"
              />
              Use {p.name}’s profile
            </Button>
          ))}
          <Button
            size="sm"
            variant="outline"
            onClick={() =>
              say({ type: "profile", to: "other" }, "It’s another pet")
            }
          >
            It’s another pet
          </Button>
        </div>
      )
    case "chips": {
      const k = m.data?.k as FieldKey
      return (
        <div className="flex flex-col gap-1.5">
          <div className={wrap}>
            {OPTIONS[k]?.map((o) => (
              <Pill
                key={o}
                className={chip}
                onClick={() => say({ type: "chip", k, value: o }, o)}
              >
                {o}
              </Pill>
            ))}
          </div>
          {typeof m.data?.hint === "string" && (
            <span className="pl-1 text-[11.5px] text-muted-foreground">
              {m.data.hint}
            </span>
          )}
        </div>
      )
    }
    case "date":
      return <DatePick />
    case "location":
      return (
        <LocationReplies
          mode={(m.data?.mode as "ask" | "precision" | "area") ?? "ask"}
          place={(m.data?.place as string) || ""}
          onSpot={onSpot}
          onHere={(ll, name) => {
            setDraft((x) => ({
              ...x,
              lostPin: ll,
              fields: x.fields.map((f) =>
                f.k === "lost"
                  ? { ...f, v: name ?? "My current location", s: "ok" as const }
                  : f
              ),
            }))
            say(
              { type: "location", to: "pinned" },
              `📍 ${name ?? "My current location"}`
            )
          }}
        />
      )
    case "confirm":
      return (
        <div className={wrap}>
          <Button
            size="sm"
            onClick={() => say({ type: "confirm", accept: true }, "Update")}
          >
            Update
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={() => say({ type: "confirm", accept: false }, "Keep")}
          >
            Keep
          </Button>
        </div>
      )
    case "complete":
      return (
        <div className="flex max-w-[min(90%,520px)] flex-col gap-1.5">
          {m.data?.back ? (
            <Button
              className="w-full"
              onClick={() => router.push(searchHome(d) ?? SEARCH.matches)}
            >
              Back to my search
            </Button>
          ) : (
            <Button
              variant="green"
              className="w-full"
              onClick={() => {
                update((st) => {
                  const x = st.draft.convo?.find((c) => c.id === m.id)
                  if (x) x.done = true
                })
                startSearch(router)
              }}
            >
              {m.data?.again
                ? "Check for matches again"
                : publishesNow(d)
                  ? "Publish on the map & search"
                  : "Search for my pet"}
            </Button>
          )}
          <Button
            variant="outline"
            size="sm"
            className="w-full"
            onClick={onEdit}
          >
            Review & edit report
          </Button>
          <Button
            variant="outline"
            size="sm"
            className="w-full"
            onClick={() => act((x) => askMore(x, "Add more details"))}
          >
            Add more details
          </Button>
        </div>
      )
    case "reunited":
      return <ReunitedReplies />
    case "search": {
      const go = m.data?.go as
        "matches" | "saved" | "publish" | "again" | "workspace"
      const [label, path] =
        go === "again"
          ? ["Check for matches again", SEARCH.searching]
          : go === "publish"
            ? ["Publish my report", SEARCH.publish]
            : go === "saved" || go === "workspace"
              ? [
                  go === "saved"
                    ? "Show saved matches"
                    : "Open search workspace",
                  SEARCH.workspace,
                ]
              : ["Show potential matches", SEARCH.matches]
      return (
        <div className={wrap}>
          {/* green for search, navy for everything else (design system: Pill button) */}
          <Button
            size="sm"
            variant={go === "again" ? "green" : "default"}
            onClick={() => router.push(path)}
          >
            {label}
          </Button>
        </div>
      )
    }
    case "welcome":
      // Clue's next question comes right after this message: only the way out is offered here
      return (
        <div className={wrap}>
          <Button
            size="sm"
            variant="outline"
            onClick={() => {
              if (
                !confirm("Start over? The unfinished report will be cleared.")
              )
                return
              clearOpenDraft()
              act((x) => startConversation(x, ctxNow()))
              sessionStorage.setItem(
                "buddy:report-visit",
                getState().draft.convo?.[0]?.id ?? ""
              )
            }}
          >
            Start over
          </Button>
        </div>
      )
    default:
      return null
  }
}

function LocationReplies({
  mode,
  place,
  onSpot,
  onHere,
}: {
  mode: "ask" | "precision" | "area"
  place: string
  onSpot: () => void
  onHere: (ll: LatLng, name: string | null) => void
}) {
  const here = useCurrentLocation(onHere)
  const chip = "px-3.5 py-2 text-[13px]"
  // a big area ("Jamor"): its map to mark the spot, or keep the area
  if (mode === "area")
    return (
      <div className="flex flex-wrap gap-1.5 pl-1">
        <Pill className={chip} onClick={onSpot}>
          🗺 Show the map of {place || "the area"}
        </Pill>
        <Pill
          className={chip}
          onClick={() =>
            say({ type: "location", to: "approx" }, "Keep it as it is")
          }
        >
          Keep it as it is
        </Pill>
      </div>
    )
  return (
    <div className="flex flex-wrap gap-1.5 pl-1">
      {mode === "precision" ? (
        <>
          <Pill className={chip} onClick={onSpot}>
            📍 Mark the exact spot
          </Pill>
          <Pill
            className={chip}
            onClick={() =>
              say({ type: "location", to: "approx" }, "Approximate is fine")
            }
          >
            Approximate is fine
          </Pill>
        </>
      ) : (
        <>
          <Pill className={chip} onClick={onSpot}>
            🗺 Mark on the map
          </Pill>
          <Pill className={chip} onClick={here}>
            📍 Use my current location
          </Pill>
        </>
      )}
    </div>
  )
}

function DatePick() {
  const [date, setDate] = useState<string | null>(null)
  const today = isoDay(new Date())
  const hour = new Date().getHours()
  const chip = "px-3.5 py-2 text-[13px]"
  const day = (iso: string) =>
    new Date(iso).toLocaleDateString("en-GB", {
      weekday: "short",
      day: "numeric",
      month: "short",
    })
  return (
    <div className="flex flex-col gap-1.5 pl-1">
      <div className="flex flex-wrap gap-1.5">
        {TIME_CHIPS.map((t) => (
          <Pill
            key={t}
            className={chip}
            onClick={() => say({ type: "date", chip: t }, t)}
          >
            {t}
          </Pill>
        ))}
        <label className="flex cursor-pointer items-center gap-1 rounded-full bg-white px-3.5 py-2 text-[13px] font-semibold shadow-[0_2px_6px_rgb(16_40_139/0.07)]">
          📅
          <input
            type="date"
            max={today}
            value={date ?? ""}
            onChange={(e) => setDate(e.target.value || null)}
            aria-label="Pick a date"
            className="w-[120px] bg-transparent text-[12.5px]"
          />
        </label>
      </div>
      {date && (
        <div className="flex flex-wrap gap-1.5">
          {DAY_PARTS.filter((p) => date !== today || p[2] <= hour).map((p) => (
            <Pill
              key={p[0]}
              className={chip}
              onClick={() =>
                say(
                  { type: "date", date, part: p[0] },
                  `${day(date)} · ${p[0].toLowerCase()}`
                )
              }
            >
              {p[0]}
            </Pill>
          ))}
          <Pill
            className={chip}
            onClick={() => say({ type: "date", date, part: null }, day(date))}
          >
            Not sure of the time
          </Pill>
        </div>
      )}
    </div>
  )
}

/* ---------- exact spot, like a taxi app: move the map under a fixed pin ---------- */

function SpotPicker({ d, onClose }: { d: LostDraft; onClose: () => void }) {
  const [center, setCenter] = useState<LatLng | null>(null)
  const [at, setAt] = useState<LatLng | null>(null)
  const [name, setName] = useState<string | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  useEffect(() => {
    void centerFor(getState().draft).then((c) => {
      setCenter(c)
      setAt(c)
    })
  }, [])
  const moved = (c: LatLng) => {
    setAt(c)
    clearTimeout(timer.current)
    timer.current = setTimeout(async () => setName(await placeName(c)), 500)
  }
  const confirmSpot = () => {
    if (!at) return
    const place =
      name ??
      (field(d, "lost").v || `Pin ${at[0].toFixed(4)}, ${at[1].toFixed(4)}`)
    setDraft((x) => ({
      ...x,
      lostPin: at,
      approxLocation: false,
      fields: x.fields.map((f) =>
        f.k === "lost" && !f.v ? { ...f, v: place, s: "ok" as const } : f
      ),
    }))
    say({ type: "location", to: "pinned" }, `📍 ${place}`)
    onClose()
  }
  return (
    <div
      className="fixed inset-0 z-50 bg-[#e9ecf5]"
      role="dialog"
      aria-label="Mark the exact spot"
    >
      {center && (
        <BuddyMap
          className="h-full rounded-none shadow-none"
          center={center}
          zoom={16}
          onMoveEnd={moved}
        />
      )}
      <span
        className="pointer-events-none absolute top-1/2 left-1/2 z-[600] -translate-x-1/2 -translate-y-full text-[40px] leading-none"
        aria-hidden
      >
        📍
      </span>
      <div className="absolute inset-x-3 top-3 z-[600] flex justify-between">
        <Button variant="outline" size="sm" onClick={onClose}>
          ‹ Back
        </Button>
        <Button
          variant="outline"
          size="sm"
          onClick={() => {
            say({ type: "location", to: "approx" }, "Approximate is fine")
            onClose()
          }}
        >
          Approximate is fine
        </Button>
      </div>
      <div className="absolute inset-x-0 bottom-0 z-[600] flex flex-col gap-2 rounded-t-[24px] bg-white p-4 pb-[calc(16px+env(safe-area-inset-bottom))] shadow-[0_-8px_24px_rgb(16_40_139/0.12)] md:mx-auto md:max-w-[520px]">
        <b className="text-[16px]">
          Where exactly did you last see{" "}
          {petLabel(d).replace(/^your /, "your ")}?
        </b>
        <span className="text-[13px] text-muted-foreground">
          Move the map so the pin is on the spot.
        </span>
        <span className="text-[14px] font-bold">
          📍 {name ?? "Finding the address…"}
        </span>
        <Button onClick={confirmSpot}>Confirm this spot</Button>
      </div>
    </div>
  )
}

/* ---------- input: type or dictate into the same box (the words appear as you speak), then send ---------- */

export function InputBar({
  onSend,
  photos = true,
  placeholder = "Type or speak…",
}: {
  onSend: (text: string) => void
  photos?: boolean
  placeholder?: string
}) {
  const [v, setV] = useState("")
  const photo = useRef<HTMLInputElement>(null)
  const busy = usePhotoBusy()
  return (
    <form
      className={cn(
        "sticky bottom-3 z-20 flex items-center gap-1.5 rounded-[26px] bg-white p-2 shadow-lift",
        photos ? "pl-2" : "pl-4"
      )}
      onSubmit={(e) => {
        e.preventDefault()
        if (v.trim()) onSend(v.trim())
        setV("")
      }}
    >
      {photos && (
        <>
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            aria-label={busy ? "Loading photo…" : "Add a photo"}
            disabled={busy}
            onClick={() => photo.current?.click()}
          >
            {/* eslint-disable-next-line @next/next/no-img-element -- small static icon */}
            <img
              src="/assets/icons/camera.svg"
              alt=""
              width={22}
              height={22}
              className={busy ? "opacity-40" : undefined}
            />
          </Button>
          <input
            ref={photo}
            type="file"
            accept="image/*"
            hidden
            onChange={async (e) => {
              const f = e.target.files?.[0]
              e.target.value = ""
              if (!f) return
              await addLostPhoto(f)
              say({ type: "photo", to: "added" }, "Photo added")
            }}
          />
        </>
      )}
      <input
        value={v}
        onChange={(e) => setV(e.target.value)}
        placeholder={placeholder}
        aria-label="Message to Clue"
        className="h-10 min-w-0 flex-1 bg-transparent text-[15px] outline-none placeholder:text-[#767fa3]"
      />
      <MicButton value={v} onText={setV} />
      <Button
        type="submit"
        size="icon-sm"
        aria-label="Send"
        className="size-10"
      >
        <ArrowRightIcon />
      </Button>
    </form>
  )
}
