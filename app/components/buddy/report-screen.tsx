"use client"

/* Report a lost pet — one report, two ways to fill it: talk to Clue, or fill in the form yourself.
   Both read and write the same draft, so switching keeps everything. Clue's side runs on the app's own rules
   (lib/report/clue.ts) — no AI service needed, and the form always works without it. */

import { setPhoneMode } from "@/lib/phone-mode"
import { useCityFromMap } from "@/lib/report/city-lookup"
import { ChevronDown } from "lucide-react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { useEffect, useRef, useState, useSyncExternalStore } from "react"
import { createPortal } from "react-dom"

import { cn } from "@/lib/utils"
import {
  openReportEditor,
  REPORT_EDITED,
} from "@/components/buddy/report-editor"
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
  setField,
  type ConvoMsg,
  type FieldKey,
  type ReqKey,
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
  afterCardEdit,
  markCardEdit,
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
import {
  ClueCalm,
  DeskChatHead,
  DESK_GLASS_SECONDARY,
  DESK_ICON_HOVER,
  DESK_INPUT_STATES,
  DESK_LINK,
  DESK_LINK_XL,
  deskBtn,
  DeskPencil,
  DESK_SEND,
  ReportThumb,
  SectionStatus,
  SendGlyph,
} from "@/components/buddy/desktop"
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
  stillNeeded,
  useCurrentLocation,
} from "@/components/buddy/lost-report"
import { BuddyMap, spotLabel } from "@/components/buddy/map"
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

/** The draft choice the page is asking right now, so Clue's column asks the same — not the last report's
    conversation — while it is open (null: no choice asked) */
type DraftChoice = { drafts: LostDraft[]; pick: (id: string | null) => void }
let draftChoice: DraftChoice | null = null
const choiceSubs = new Set<() => void>()
const setDraftChoice = (c: DraftChoice | null) => {
  draftChoice = c
  choiceSubs.forEach((f) => f())
}
const useDraftChoice = () =>
  useSyncExternalStore(
    (f) => (choiceSubs.add(f), () => void choiceSubs.delete(f)),
    () => draftChoice,
    () => null
  )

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
  return (
    <>
      <CityFromMap />
      <ReportFlow chosen={chosen} resumed={resumed} />
    </>
  )
}

/** Area / city filled from the map for a "Last seen" place Clue doesn't know by name (lib/report/city-lookup). */
function CityFromMap() {
  useCityFromMap(useBuddy().draft)
  return null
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
  // Clue's column asks the same choice while the page asks it
  useEffect(() => {
    setDraftChoice({ drafts, pick: onPick })
    return () => setDraftChoice(null)
  }, [drafts, onPick])
  const text =
    drafts.length === 1
      ? `You already have a report you started — ${draftTitle(drafts[0])}. Continue editing it, or start a new one?`
      : `You already have ${drafts.length} reports you started. Continue one of them, or start a new one?`
  return (
    // computer (≥ 1280 px): Desktop · redis D · S01 (Figma 1243:2841) — the calm Clue, his bubble beside him and
    // each draft as a line with its buttons
    <div className="flex w-full flex-col gap-3 pt-2 pb-4 xl:gap-0 xl:pt-0">
      <BackLink href="/lost-found">Lost & Found</BackLink>
      <h1 className="text-h1 xl:mt-[30px] xl:text-[46px] xl:leading-[60px] xl:font-bold xl:tracking-[-1.26px]">
        Report a lost pet
      </h1>
      {/* with Clue's column open the big Clue steps aside (globals.css): then no room is kept for him, and his words
          are plain text under the title — no bubble pointing at nobody — with the drafts right under them */}
      <div className="mt-[109px] hidden items-start gap-[42px] pl-[30px] xl:flex xl:[body:has([data-clue-column=split])_&]:mt-6 xl:[body:has([data-clue-column=split])_&]:gap-0 xl:[body:has([data-clue-column=split])_&]:pl-0">
        <ClueCalm width={285} />
        <div className="mt-[101px] flex min-w-0 flex-col xl:[body:has([data-clue-column=split])_&]:mt-0">
          <div className="relative w-[780px] max-w-full rounded-[20px] border border-[#d8c8ee] bg-white px-7 py-6 text-[18px] leading-[28px] text-d-secondary xl:[body:has([data-clue-column=split])_&]:border-0 xl:[body:has([data-clue-column=split])_&]:bg-transparent xl:[body:has([data-clue-column=split])_&]:p-0">
            {/* eslint-disable-next-line @next/next/no-img-element -- small static shape */}
            <img
              src="/assets/desktop/clue-tail-left.svg"
              alt=""
              aria-hidden
              width={21}
              height={28}
              className="absolute top-[71px] -left-[14px] xl:[body:has([data-clue-column=split])_&]:hidden"
            />
            {/* Figma D · S01: a heading, then what there is and what to do */}
            <b className="block text-[24px] leading-[33px] font-bold text-d-title">
              Let’s pick up where you left off.
            </b>
            <span className="mt-3 block text-[16px] leading-6">
              {drafts.length === 1
                ? `You already have a draft report for ${drafts[0].pet?.trim() || draftTitle(drafts[0])}.`
                : `You already have ${drafts.length} draft reports.`}
              <br />
              {drafts.length === 1
                ? "Continue editing it, or start a new report."
                : "Continue one of them, or start a new report."}
            </span>
          </div>
          <ul className="mt-[15px] ml-[52px] flex flex-col gap-4 xl:[body:has([data-clue-column=split])_&]:mt-8 xl:[body:has([data-clue-column=split])_&]:ml-0">
            {drafts.map((x, i) => (
              <li key={x.id} className="flex items-center gap-6">
                <span className="flex w-[200px] min-w-0 flex-col gap-2">
                  <b className="truncate text-[24px] leading-[33px] font-bold text-d-title">
                    {draftTitle(x)}
                  </b>
                  <span className="text-[15px] text-d-secondary">
                    Draft · {draftUpdated(x.updatedAt)}
                  </span>
                </span>
                {/* Desktop / Buttons / Button: Primary (underlined) and Secondary */}
                <button
                  type="button"
                  className={cn(
                    i === 0 ? deskBtn.primary : deskBtn.secondary,
                    "xl:h-11 xl:w-[200px] xl:underline xl:decoration-1 xl:underline-offset-4"
                  )}
                  onClick={() => onPick(x.id!)}
                >
                  Continue editing
                </button>
                {i === 0 && (
                  <button
                    type="button"
                    className={cn(deskBtn.secondary, "xl:h-11 xl:w-[200px]")}
                    onClick={() => onPick(null)}
                  >
                    Start a new report
                  </button>
                )}
              </li>
            ))}
          </ul>
        </div>
      </div>
      <div className="flex items-end gap-2 xl:hidden">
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
      <ul className="flex flex-col gap-2 xl:hidden">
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
        className="self-start xl:hidden"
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
  const [fullConvo, setFullConvo] = useState(false)
  // computer: the shared report editor saved or closed — Clue catches up with what was added there
  useEffect(() => {
    const on = () => act((x) => afterCardEdit(x, ctxNow()))
    window.addEventListener(REPORT_EDITED, on)
    return () => window.removeEventListener(REPORT_EDITED, on)
  }, [])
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
      setCardBottom(
        (parseFloat(getComputedStyle(el).top) || 0) + el.offsetHeight
      )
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
    // computer (≥ 1280 px): Desktop · redis D · L02–L05 (Figma 1243:2039) — the report card and Clue in a column on
    // the left that stays in view, the tabs, Clue's messages and the message box on the right
    // computer: one column of the form's width (880), centred — with Clue hidden or beside it
    <div
      className="flex w-full flex-col gap-3 pt-2 pb-4 xl:mx-auto xl:max-w-[880px] xl:gap-0 xl:pt-4"
      style={{ "--card-bottom": `${cardBottom}px` } as React.CSSProperties}
    >
      <BackLink href="/lost-found">Lost & Found</BackLink>
      <div className="xl:mt-6">
        {/* computer: the design system's Heading 2 — 28/36 Bold, so the page's title doesn't compete with the buddy
            logo above it; the sections under it step down to 20 and 18 (Figma: Typography · Manrope scale) */}
        <h1 className="text-h1 lg:text-[44px] lg:leading-[48px] lg:tracking-[-1.4px] xl:text-[28px] xl:leading-[36px] xl:font-bold xl:tracking-[-0.5px]">
          Report a lost pet
        </h1>
        <p className="mt-1 text-[14.5px] leading-[20px] text-muted-foreground lg:mt-2 lg:text-[18px] lg:leading-[24px] lg:text-sub xl:mt-2 xl:text-[16px] xl:leading-[24px] xl:text-d-secondary">
          Create a report and get help to find your pet faster.
        </p>
      </div>
      {/* computer: the form itself is the report (Clue fills it from his column), so no "Your report" card beside it */}
      <div className="contents xl:mt-[34px] xl:block">
        {/* phone, as on the computer: the form itself is the report — no "Your report" card over it */}
        <div className="contents max-md:hidden xl:hidden">
          <div
            ref={cardRef}
            className="sticky top-2 z-30 md:top-20 xl:static xl:w-full"
          >
            <ReportCard
              d={d}
              open={cardOpen}
              setOpen={(v) => {
                // while Clue is asking, what's added in the card (a photo…) must reach Clue: it then skips that question
                act(v ? markCardEdit : (x) => afterCardEdit(x, ctxNow()))
                setCardOpen(v)
              }}
            />
          </div>
          {/* Clue, big, under the report card — the one speaking in the dialog beside */}
          {/* (a computer: Clue talks in his column beside the page — the page shows the form) */}
        </div>
        <div className="contents xl:flex xl:max-w-[880px] xl:min-w-0 xl:flex-col xl:gap-6">
          {/* phone: no Clue / form switch — the page is the form, and AI Mode (the toggle under the header) is the report's
          conversation with Clue, who fills the form in as they talk (the computer's Clue column) */}
          <PhoneClueHint />
          <div className="contents max-md:hidden xl:hidden">
            <ModeSwitch
              mode={down ? "manual" : mode}
              onClue={toClue}
              onManual={toManual}
            />
          </div>
          {down && (
            <div className="flex items-center gap-3 rounded-card bg-white p-4 shadow-soft">
              <Clue
                state="no-results"
                width={56}
                alt=""
                className="xl:hidden"
              />
              <ClueCalm width={64} className="hidden xl:block" />
              <div className="flex flex-col gap-2 text-[13px]">
                <b className="text-[15px]">Clue is temporarily unavailable</b>
                Your report is saved — carry on in the form, or try again.
                <div className="flex gap-2">
                  <Button
                    size="sm"
                    onClick={() => (setDown(false), toManual())}
                  >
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
          {mode === "clue" && !down && (
            // phone and tablet: the conversation here; a computer has it in Clue's column (ReportCluePanel) and shows the
            // form, which fills in as they talk
            <div className="contents max-md:hidden xl:hidden">
              <DeskReportHelps />
              <div className="hidden justify-end xl:-mt-2 xl:flex">
                <button
                  type="button"
                  aria-expanded={fullConvo}
                  onClick={() => setFullConvo(!fullConvo)}
                  className={cn(DESK_LINK, "text-[16px] leading-6 xl:mr-4")}
                >
                  {fullConvo
                    ? "Show the latest messages"
                    : "View full conversation"}
                </button>
              </div>
              <Conversation
                full={fullConvo}
                d={d}
                onEdit={() => {
                  if (openReportEditor()) return
                  act(markCardEdit)
                  setCardOpen(true)
                }}
                onSpot={() => setSpot(true)}
              />
              {/* asked where the conversation is, right above where you type */}
              <SameReport d={d} />
              <InputBar
                onSend={(text) => act((x) => userSays(x, ctxNow(), text))}
              />
              {/* a computer: the privacy line sits under the message box (on a phone it follows Clue's first messages) */}
              {(d.convo ?? []).some((m) => m.data?.benefits) && (
                <p className="mt-1 hidden items-center justify-center gap-2 text-[15px] text-sub lg:flex xl:mt-0.5 xl:justify-start xl:gap-3 xl:text-[13px] xl:text-d-secondary">
                  {/* eslint-disable-next-line @next/next/no-img-element -- small static icon */}
                  <img
                    src="/assets/icons/lock.svg"
                    alt=""
                    width={20}
                    height={20}
                    className="shrink-0 xl:hidden"
                  />
                  {/* eslint-disable-next-line @next/next/no-img-element -- small static icon */}
                  <img
                    src="/assets/desktop/lock.svg"
                    alt=""
                    width={19}
                    height={25}
                    className="hidden shrink-0 xl:block"
                  />
                  Your information and photos stay private and are only used for
                  the search.
                </p>
              )}
            </div>
          )}
          <div
            className={cn(
              "contents",
              mode === "clue" && !down && "hidden max-md:contents xl:contents"
            )}
          >
            {/* a computer asks it only in Clue's column (ReportCluePanel), not over the form */}
            <div className="contents max-md:hidden xl:hidden">
              <SameReport d={d} beside={false} />
            </div>
            <div id="report-form" className="contents xl:block xl:scroll-mt-24">
              <ManualForm d={d} onClue={toClue} />
            </div>
          </div>
          {spot && <SpotPicker d={d} onClose={() => setSpot(false)} />}
        </div>
      </div>
    </div>
  )
}

/** Phone: one line over the form — Clue fills it in from a conversation, in AI Mode (as the computer's Clue column
    beside the form). */
function PhoneClueHint() {
  return (
    <p className="mb-2 text-[14px] leading-5 text-d-secondary md:hidden">
      Or tell AI-Clue what happened — he fills in this form as you answer.{" "}
      <button
        type="button"
        onClick={() => setPhoneMode("ai")}
        className="cursor-pointer font-semibold text-navy underline underline-offset-4"
      >
        Switch to AI Mode
      </button>
    </p>
  )
}

/** Computer: Clue's column on the lost report page. The report's own conversation is here — photo, questions, his
    choices — and every answer goes straight into the form on the page, which the owner sees fill in beside it. */
export function ReportCluePanel({
  className,
  wide = false,
  compact = false,
}: {
  className?: string
  wide?: boolean
  /** phone, Classic Mode: the small Clue at the page's foot — no "Working on" line (his bar says it) */
  compact?: boolean
}) {
  const s = useBuddy()
  const ready = useHydrated()
  const d = s.draft
  const [spot, setSpot] = useState(false)
  // the conversation carries on here, even when the form was used before
  useEffect(() => {
    if (ready && (getState().draft.mode ?? "clue") !== "clue")
      act((x) => resume(x, ctxNow()))
  }, [ready])
  const choice = useDraftChoice()
  if (!ready) return null
  if (choice)
    return (
      <DraftChoiceInColumn choice={choice} wide={wide} className={className} />
    )
  return (
    <div
      className={cn(
        "flex min-h-0 flex-col gap-4",
        // expanded: everything in one column up to 1200 px wide; the messages scroll on the whole width
        wide &&
          "[&>*:not([data-conv])]:mx-auto [&>*:not([data-conv])]:w-full [&>*:not([data-conv])]:max-w-[min(1200px,calc(100%-48px))]",
        className
      )}
    >
      <DeskChatHead />
      {!compact && (
        <p className="-mt-1 text-[13px] leading-[18px] font-semibold text-d-secondary">
          Working on · <b className="font-bold text-[#6b3fb0]">Lost pet report</b>
        </p>
      )}
      <Conversation
        fill
        wide={wide}
        d={d}
        onEdit={() => {
          // phone: the form is the page — Classic Mode, with Clue still at hand (small)
          setPhoneMode("classic")
          requestAnimationFrame(() =>
            document
              .getElementById("report-form")
              ?.scrollIntoView({ behavior: "smooth", block: "start" })
          )
        }}
        onSpot={() => setSpot(true)}
      />
      <SameReport d={d} />
      <InputBar onSend={(text) => act((x) => userSays(x, ctxNow(), text))} />
      {spot && <SpotPicker d={d} onClose={() => setSpot(false)} />}
    </div>
  )
}

/** Clue's column while the page asks which draft to continue: he asks the same, with the same choices; a typed
    answer ("Rex", "the cat", "a new one") picks too */
function DraftChoiceInColumn({
  choice,
  wide,
  className,
}: {
  choice: DraftChoice
  wide: boolean
  className?: string
}) {
  const { drafts, pick } = choice
  const [unsure, setUnsure] = useState(false)
  const answer = (text: string) => {
    const t = text.toLowerCase()
    if (/\b(new|start|another|fresh)\b/.test(t)) return pick(null)
    const hit = drafts.filter((x) => {
      const name = (x.pet || field(x, "name").v || "").toLowerCase().trim()
      const sp = (field(x, "species").v || x.species || "").toLowerCase()
      return (
        (name && t.includes(name)) || (sp && new RegExp(`\\b${sp}\\b`).test(t))
      )
    })
    if (hit.length === 1) return pick(hit[0].id!)
    setUnsure(true)
  }
  return (
    <div
      className={cn(
        "flex min-h-0 flex-col gap-4",
        wide &&
          "[&>*]:mx-auto [&>*]:w-full [&>*]:max-w-[min(1200px,calc(100%-48px))]",
        className
      )}
    >
      <DeskChatHead />
      <p className="-mt-1 text-[13px] leading-[18px] font-semibold text-d-secondary">
        Working on · <b className="font-bold text-[#6b3fb0]">Lost pet report</b>
      </p>
      <div className="clue-scroll flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto">
        <div
          className={cn(
            "speech-left relative flex flex-col gap-1.5 rounded-[22px] rounded-bl-md bg-white py-3 pr-4 pl-4 text-[15px] leading-[21px] text-navy shadow-soft",
            DESK_BUBBLE
          )}
        >
          <ClueTail />
          <ClueName />
          <p>
            Let’s pick up where you left off.{" "}
            {drafts.length === 1
              ? `You already have a draft report for ${draftTitle(drafts[0])}. Continue editing it, or start a new report?`
              : `You already have ${drafts.length} draft reports. Which one shall we continue — or start a new report?`}
          </p>
          {unsure && (
            <p>
              Which one? Tell me the pet’s name or the animal, or press a
              button.
            </p>
          )}
        </div>
        <div className="flex flex-col gap-2">
          {drafts.map((x, i) => (
            <button
              key={x.id}
              type="button"
              className={cn(
                i === 0 ? deskBtn.primary : deskBtn.secondary,
                "w-full"
              )}
              onClick={() => pick(x.id!)}
            >
              Continue {draftTitle(x)}
            </button>
          ))}
          <button
            type="button"
            className={cn(deskBtn.secondary, "w-full")}
            onClick={() => pick(null)}
          >
            Start a new report
          </button>
        </div>
      </div>
      <InputBar photos={false} onSend={answer} />
    </div>
  )
}

/** "This looks like the report you already started for Max — continue that one?" Asked as soon as the report being
    filled in is clearly the same pet as another one (its name and animal, or the animal and two more details), so
    the same pet doesn't end up with several reports. */
/** A new report that looks like one the owner already has — the same name and animal, or the same animal and breed
    (one owner rarely loses two dachshunds at once): Clue asks before a second report of the same pet is made. A
    published search comes first, then a draft. (A saved pet is offered by Clue's own "Is this about Max?".) */
function SameReport({ d, beside = true }: { d: LostDraft; beside?: boolean }) {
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
  const buttons = (desk: boolean) => (
    <div
      className={cn(
        "flex flex-wrap gap-2",
        desk ? cn("hidden gap-1.5 pl-1 xl:flex", REPLIES_DESK) : "xl:hidden"
      )}
    >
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
      <Button size="sm" variant="outline" onClick={() => notTheSame(other.id!)}>
        No, it’s another pet
      </Button>
    </div>
  )
  return (
    // ≥ 1280 px: one more of Clue's messages in the dialog — no second, small Clue; the big one in the column
    // beside is the one speaking (the same bubble and quick-answer plates as his other questions)
    <div
      ref={ref}
      className="flex items-end gap-2 xl:flex-col xl:items-stretch xl:gap-4"
      role="status"
    >
      {/* (phone: the same — Clue once, by his first message; no tail to a Clue that isn't there) */}
      <Clue
        state="thinking"
        width={56}
        alt="Clue"
        className="shrink-0 max-md:hidden xl:hidden"
      />
      <div className="speech-left relative mb-1 flex max-w-[460px] flex-col gap-2.5 rounded-[22px] rounded-bl-md bg-white px-4 py-3 text-[14.5px] leading-[20px] text-navy shadow-soft max-md:mb-0 max-md:shadow-soft max-md:[filter:none] max-md:after:hidden xl:mb-0 xl:w-fit xl:max-w-[640px] xl:min-w-[360px] xl:gap-[10px] xl:self-start xl:rounded-[24px] xl:border xl:border-[#d8c8ee] xl:pt-[18px] xl:pr-[70px] xl:pb-5 xl:pl-6 xl:text-[17px] xl:leading-[26px] xl:text-d-title xl:[filter:none] xl:after:hidden">
        {/* the tail points at the big Clue beside — the form has none, so no tail there */}
        {beside && <ClueTail />}
        <span className="hidden text-[16px] leading-[22px] font-semibold text-navy xl:block">
          Clue
        </span>
        <p>{text}</p>
        {buttons(false)}
      </div>
      {buttons(true)}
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
  // computer, a member's report (Figma D · M02): "Your report" and Edit on top, then the pet's photo with its name,
  // what it is and its colour, then when and where, and "Saved automatically" in green
  const member = !!(d.lostPhoto && d.pet)
  const editBtn = (cls: string) => (
    <button
      type="button"
      aria-expanded={open}
      onClick={() => openReportEditor() || setOpen(!open)}
      className={cn(DESK_LINK, cls)}
    >
      <DeskPencil />
      {open ? "Done" : "Edit"}
    </button>
  )
  const what = [field(d, "species").v, field(d, "size").v]
    .filter((v) => v && v !== "Not sure")
    .join(" · ")
  const colour = field(d, "colour").v
  const whenWhere = [
    cap(whenShort(d)),
    field(d, "lost").v || field(d, "city").v,
  ]
    .filter(Boolean)
    .join(" · ")
  return (
    // computer: Desktop / Lost flow / Report summary — mint glass, the document icon (or the photo) beside the title,
    // what's known under it and Edit with a pencil
    <section className="rounded-[22px] bg-lost-soft px-3.5 lg:rounded-[26px] lg:px-7 xl:min-h-[230px] xl:rounded-[24px] xl:border xl:border-white/70 xl:bg-[linear-gradient(127deg,rgb(255_255_255/0.85)_13.4%,rgb(255_255_255/0.35)_51.5%,rgb(255_255_255/0.2)_86.6%),linear-gradient(#cdeadb,#cdeadb)] xl:p-[23px] xl:shadow-[0_12px_16px_rgb(117_97_206/0.12),inset_0_1px_5px_rgb(255_255_255/0.55)] xl:hover:bg-[linear-gradient(123deg,rgb(255_255_255/0.4)_13.4%,rgb(255_255_255/0.05)_50%,rgb(255_255_255/0.1)_86.6%),linear-gradient(#90d5b4,#90d5b4)]">
      {member && (
        <div className="hidden xl:flex xl:flex-col xl:gap-4">
          <div className="flex items-center justify-between gap-3">
            <b className="text-[20px] leading-[30px] font-bold text-d-title">
              Your report
            </b>
            {editBtn("")}
          </div>
          <div className="flex items-center gap-3">
            <PetPhoto
              src={d.lostPhoto}
              emoji={speciesEmoji(d.species)}
              size={54}
              className="rounded-[10px]"
            />
            <span className="flex min-w-0 flex-col">
              <b className="text-[20px] leading-[28px] font-bold text-d-title">
                {d.pet}
              </b>
              {what && (
                <span className="text-[15px] leading-[21px] text-d-secondary">
                  {what}
                </span>
              )}
              {colour && colour !== "Not sure" && (
                <span className="text-[15px] leading-[21px] text-d-secondary">
                  {colour}
                </span>
              )}
            </span>
          </div>
          {whenWhere && (
            <span className="text-[16px] leading-6 text-d-secondary">
              {whenWhere}
            </span>
          )}
          <span className="text-[15px] leading-5 text-[#20865a]">
            Saved automatically
          </span>
        </div>
      )}
      <div
        className={cn(
          "flex items-center gap-3 py-3 lg:gap-5 lg:py-4 xl:grid xl:grid-cols-[auto_minmax(0,1fr)] xl:items-center xl:gap-x-4 xl:gap-y-0 xl:py-0",
          member && "xl:hidden"
        )}
      >
        <span className={d.lostPhoto ? "shrink-0" : "shrink-0 xl:hidden"}>
          <PetPhoto
            src={d.lostPhoto}
            emoji={speciesEmoji(d.species)}
            size={60}
            className={d.lostPhoto ? undefined : "bg-transparent"}
          />
        </span>
        {/* computer: no photo yet → the shared empty-pet placeholder (Desktop / Report thumbnail), never another pet's photo */}
        {!d.lostPhoto && (
          <ReportThumb photo={null} className="hidden xl:grid" />
        )}
        <span className="flex min-w-0 flex-1 flex-col xl:contents">
          <b
            className={cn(
              "truncate text-[16px] lg:text-[20px] lg:leading-[26px] xl:leading-[30px] xl:font-bold xl:whitespace-normal xl:text-d-title",
              d.pet ? "xl:text-[20px]" : "xl:text-[22px]"
            )}
          >
            Your report{d.pet ? `: ${d.pet}` : ""}
          </b>
          {f.length > 0 && (
            <span className="text-[13px] leading-[17px] font-bold lg:text-[15px] lg:leading-[21px] xl:col-span-2 xl:mt-[27px] xl:leading-[26px] xl:font-normal xl:text-d-secondary">
              {f.join(" · ")}
            </span>
          )}
          <span
            className={cn(
              "text-[11.5px] text-muted-foreground lg:text-[14px] xl:col-span-2 xl:text-[15px] xl:leading-[20px]",
              f.length
                ? "xl:leading-[26px] xl:text-d-secondary"
                : "xl:mt-[29px] xl:text-d-secondary"
            )}
          >
            {f.length || d.lostPhoto
              ? "Saved automatically"
              : "Nothing added yet"}
          </span>
        </span>
        <button
          type="button"
          aria-expanded={open}
          onClick={() => openReportEditor() || setOpen(!open)}
          className={cn(
            "flex cursor-pointer items-center gap-1 self-start text-[13.5px] font-bold lg:gap-1.5 lg:self-center lg:text-[17px] xl:col-span-2 xl:justify-self-start",
            DESK_LINK_XL,
            f.length ? "xl:mt-0" : "xl:mt-[31px]"
          )}
        >
          {/* eslint-disable-next-line @next/next/no-img-element -- small static icon */}
          <img
            src="/assets/edit.svg"
            alt=""
            width={16}
            height={16}
            className="lg:size-5 xl:hidden"
          />
          <DeskPencil className="hidden xl:block" />
          {open ? "Done" : "Edit"}
        </button>
      </div>
      {open && (
        <div className="-mx-3 flex max-h-[62svh] flex-col gap-3 overflow-y-auto px-3 pb-3 md:max-h-[calc(100svh-180px)] xl:mt-4 xl:max-h-[calc(100svh-260px)] xl:pb-0">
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
        className={primary ? cn("w-full", DESK_REPLY_SECONDARY) : "w-fit"}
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
              className={primary ? "brightness-0 invert xl:hidden" : ""}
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
    "flex-1 cursor-pointer rounded-full px-3 py-2 text-[13.5px] font-bold transition-colors lg:flex-none lg:rounded-none lg:border-b-[3px] lg:border-transparent lg:bg-transparent lg:px-3 lg:pt-1 lg:pb-2 lg:text-[18px] lg:text-navy lg:hover:bg-transparent lg:aria-selected:border-[#b584fd] " +
    // computer: Desktop / Mode tab — lilac plates; the chosen one a stronger lilac with navy text
    // (Figma D · L02 / L04: Desktop / Controls / Choice — the chosen way a lilac pill, the other just its navy words)
    "xl:h-11 xl:rounded-full xl:border-b-0 xl:bg-white xl:px-[25px] xl:py-0 xl:text-[16px] xl:text-[#10288b] xl:hover:bg-[#f2edfa] xl:hover:text-[#10288b] xl:aria-selected:bg-[#e6daf8] xl:aria-selected:text-[#10288b] xl:aria-selected:hover:bg-[#e6daf8]"
  return (
    <div
      role="tablist"
      aria-label={label}
      className="flex gap-1 lg:gap-8 xl:gap-3"
    >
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
        <span className="hidden lg:inline xl:hidden">With Clue</span>
        <span className="hidden xl:inline">With AI-Clue</span>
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

/** Computer (Figma D · L04 / L05): the optional details folded into three sections; the heading + chevron opens one. */
const DESK_GROUPS: { title: string; hint: string; keys: FieldKey[] }[] = [
  {
    title: "Identifying details",
    hint: "Name, breed, age, microchip",
    keys: ["name", "breed", "sex", "age", "chip", "collar"],
  },
  {
    title: "Appearance",
    hint: "Coat and special marks",
    keys: ["coat", "traits"],
  },
  {
    title: "Contact details",
    hint: "Email, phone, home area",
    keys: ["email", "contact", "home"],
  },
]

function ManualForm({ d, onClue }: { d: LostDraft; onClue: () => void }) {
  const rest = d.fields.map((f) => f.k).filter((k) => !NEEDED.includes(k))
  return (
    <div className="flex flex-col gap-3 xl:gap-4">
      {/* computer: the photo first — Clue asks for it first, since it fills in most of the form (optional) */}
      {/* (phone: the same — the photo first, then what the search needs, then the folded details) */}
      <section className="hidden flex-col gap-3 max-md:mb-4 max-md:flex xl:mb-8 xl:flex">
        {/* type scale: Section 20/28 Bold; the note Body compact 16/24 */}
        <h2 className="text-[20px] leading-[28px] font-bold text-navy">
          Photo
        </h2>
        <p className="-mt-1.5 text-[16px] leading-[24px] text-d-secondary">
          Optional — but the quickest start: AI-Clue fills in the animal, its
          colour and other visible details from it.
        </p>
        <DeskPhoto d={d} />
      </section>
      <h2 className="text-section max-md:text-[20px] max-md:leading-[28px] max-md:font-bold max-md:text-navy xl:text-[20px] xl:leading-[28px] xl:font-bold xl:text-navy">
        Needed to start the search
      </h2>
      <ReportFields d={d} keys={NEEDED} />
      {/* right under the required fields — not after all the optional ones */}
      <NextStep d={d} />
      <h2 className="mt-4 text-section max-md:mt-5 max-md:text-[20px] max-md:leading-[28px] max-md:font-bold max-md:text-navy xl:mt-5 xl:text-[20px] xl:leading-[28px] xl:font-bold xl:text-navy">
        <span className="max-md:hidden xl:hidden">Photo and more details</span>
        <span className="hidden max-md:inline xl:inline">More details</span>
      </h2>
      <p className="-mt-2 text-[13px] text-muted-foreground max-md:-mt-1.5 max-md:text-[16px] max-md:leading-[24px] max-md:text-d-secondary xl:-mt-1.5 xl:text-[16px] xl:leading-[24px] xl:text-d-secondary">
        Optional — they help people recognise your pet.
      </p>
      <div className="max-md:hidden xl:hidden">
        <PhotoRow d={d} />
      </div>
      <div className="max-md:hidden xl:hidden">
        <ReportFields d={d} keys={rest} />
      </div>
      <div className="hidden flex-col max-md:mt-1 max-md:flex max-md:gap-3 xl:mt-2 xl:flex xl:gap-2">
        {DESK_GROUPS.map((g, i) => (
          <DeskSection
            key={g.title}
            d={d}
            title={g.title}
            hint={g.hint}
            // a field that isn't in any group still has a place: the first one
            keys={
              i === 0
                ? [
                    ...g.keys,
                    ...rest.filter(
                      (k) => !DESK_GROUPS.some((x) => x.keys.includes(k))
                    ),
                  ]
                : g.keys
            }
          />
        ))}
      </div>
      <Button
        variant="outline"
        className="self-center max-md:hidden xl:hidden"
        onClick={onClue}
      >
        <span aria-hidden>✧ </span>Continue with Clue
      </Button>
      <ReviewAndPublish d={d} />
    </div>
  )
}

/** One folded group of optional details. It opens by itself when it holds a field the search still needs. */
function DeskSection({
  d,
  title,
  hint,
  keys,
}: {
  d: LostDraft
  title: string
  hint: string
  keys: FieldKey[]
}) {
  const needs = keys.some((k) => stillNeeded(d, k))
  const [open, setOpen] = useState(needs)
  const shown = open || needs
  return (
    <section className="flex flex-col">
      {/* the heading and the chevron beside it are one toggle (Figma: no Expand / Collapse link at the far right) */}
      {/* phone: a row like Home's topics (Figma 1984:34040) — white, rounded 18, a soft shadow; the title, what is in
          it, and the chevron at the right edge. What opens comes under the row, not inside it. */}
      <h3 className="flex min-h-[52px] items-center">
        <button
          type="button"
          aria-expanded={shown}
          onClick={() => setOpen(!shown)}
          className="group flex cursor-pointer items-center gap-2 text-left text-[18px] leading-[28px] font-semibold text-navy outline-none focus-visible:rounded-md focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#765f9a] max-md:min-h-14 max-md:w-full max-md:gap-3 max-md:rounded-[18px] max-md:bg-white max-md:px-4 max-md:py-2.5 max-md:shadow-[0_10px_14px_rgb(16_40_139/0.1)] max-md:transition-shadow max-md:hover:shadow-[0_10px_20px_rgb(16_40_139/0.16)] max-md:focus-visible:rounded-[18px] max-md:focus-visible:outline-offset-2"
        >
          <span className="flex min-w-0 flex-col max-md:flex-1">
            <span className="max-md:text-[16px] max-md:leading-6 max-md:font-bold max-md:tracking-[-0.3px] max-md:text-[#101036]">
              {title}
            </span>
            <span className="hidden truncate text-[14px] leading-5 font-normal text-[#514b7a] max-md:block">
              {hint}
            </span>
          </span>
          <ChevronDown
            size={20}
            aria-hidden
            className={cn(
              "shrink-0 text-d-secondary transition-transform group-hover:text-[#10288b] max-md:text-[#8e89ae]",
              !shown && "-rotate-90"
            )}
          />
          <span className="sr-only">{shown ? " (collapse)" : " (expand)"}</span>
        </button>
      </h3>
      {shown && (
        <div className="max-md:mt-3">
          <ReportFields d={d} keys={keys} />
        </div>
      )}
    </section>
  )
}

/** Computer (Figma D · L04 / L05 / M02b): the photo, or an empty frame, with a line on what it's for and one action. */
/** Figma: Desktop / Shared / Add photo — a small button, 36 high, 13 px bold; Change and Remove take its shape */
const PHOTO_BTN =
  "inline-flex h-9 cursor-pointer items-center gap-2 rounded-[12px] border pr-4 pl-3 text-[13px] font-bold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#765f9a] disabled:cursor-default disabled:opacity-60"

function DeskPhoto({ d }: { d: LostDraft }) {
  const busy = usePhotoBusy()
  const file = useRef<HTMLInputElement>(null)
  const pick = () => file.current?.click()
  return (
    <div className="hidden items-center gap-5 max-md:flex max-md:gap-4 xl:flex">
      {d.lostPhoto ? (
        // eslint-disable-next-line @next/next/no-img-element -- the owner's own photo (a data URL or the profile photo)
        <img
          src={d.lostPhoto}
          alt=""
          className="size-28 shrink-0 rounded-[18px] object-cover"
        />
      ) : (
        <ReportThumb
          photo={null}
          size={112}
          className="size-28 shrink-0 rounded-[18px] bg-[#f1ebfc] [&_img]:size-16"
        />
      )}
      <div className="flex min-w-0 flex-col items-start gap-3">
        {busy ? (
          <PhotoLoading />
        ) : (
          <p className="text-[17px] leading-[26px] text-d-secondary max-md:text-[16px] max-md:leading-6">
            {d.photoNote ??
              (d.lostPhoto
                ? d.submitted
                  ? "It’s shown on your published report."
                  : "It stays private until you publish."
                : d.submitted
                  ? "A photo helps people recognise your pet. It’s shown on your published report."
                  : "A photo helps people recognise your pet. It stays private until you publish.")}
          </p>
        )}
        {d.lostPhoto ? (
          // the same small buttons as "Add photo": Change (the edit pencil) and Remove (the destructive colour). What
          // was filled in from the photo stays — the owner can change those fields.
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              disabled={busy}
              onClick={pick}
              className={cn(
                PHOTO_BTN,
                "border-[#ddcfef] bg-[#f2edfa] text-d-title hover:bg-[#e9e0f8]"
              )}
            >
              <DeskPencil className="size-4 text-navy" />
              Change
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                const was = getState().draft
                setDraft((x) => ({
                  ...x,
                  lostPhoto: null,
                  photoNote: null,
                  photoChoice: undefined,
                }))
                toast("Photo removed", {
                  label: "Undo",
                  run: () =>
                    setDraft((x) => ({
                      ...x,
                      lostPhoto: was.lostPhoto,
                      photoNote: was.photoNote,
                      photoChoice: was.photoChoice,
                    })),
                })
              }}
              className={cn(
                PHOTO_BTN,
                "border-[#e3c3cc] bg-white text-[#9b2e49] hover:bg-[#fceef2]"
              )}
            >
              Remove
            </button>
          </div>
        ) : (
          // Figma: Desktop / Shared / Add photo — lilac, 36 high, a camera and the label
          <button
            type="button"
            disabled={busy}
            onClick={pick}
            className={cn(
              PHOTO_BTN,
              "border-[#ddcfef] bg-[#f2edfa] text-d-title hover:bg-[#e9e0f8]"
            )}
          >
            {/* eslint-disable-next-line @next/next/no-img-element -- small static icon */}
            <img
              src="/assets/desktop/add-photo-camera.svg"
              alt=""
              width={20}
              height={20}
            />
            Add photo
          </button>
        )}
        <input
          ref={file}
          type="file"
          accept="image/*"
          hidden
          onChange={async (e) => {
            const f = e.target.files?.[0]
            e.target.value = ""
            if (!f) return
            await addLostPhoto(f)
            setDraft((x) => ({ ...x, photoChoice: "photo" }))
          }}
        />
      </div>
    </div>
  )
}

/** Computer (Figma D · L04 / L05): "Review & publish my report" at the end of the form, a secondary button. Until the
    search can start it points back to what's still missing; after that it sits beside "Search for my pet". */
function ReviewAndPublish({ d }: { d: LostDraft }) {
  const ready = reportProgress(d).ready
  // once the search can start, it sits beside "Search for my pet" (NextStep) — not twice on the page
  if (d.submitted || ready) return null
  return (
    <button
      type="button"
      aria-describedby="still-needed"
      onClick={() => {
        const line = document.getElementById("still-needed")
        line?.scrollIntoView({ behavior: "smooth", block: "center" })
        toast("Fill in what’s needed to start the search first")
      }}
      className={cn(
        deskBtn.secondary,
        "mt-8 hidden self-start xl:inline-flex xl:w-64"
      )}
    >
      Review & publish my report
    </button>
  )
}

/** The form's search button: the full width on a phone; on a tablet or computer a normal-sized button under the
    inputs (148px = the label column + gap of the field rows), not a bar across the whole form. */
const WIDE_ONLY_ON_PHONE =
  "md:min-w-64 md:self-start md:px-8 xl:h-12 xl:w-64 xl:self-start xl:text-[16px]"

/** What's still missing, in the computer's sentence. */
const DESK_MISSING: Record<ReqKey, string> = {
  species: "the animal",
  location: "where your pet was last seen",
  time: "when your pet went missing",
  photo: "a photo",
  breed: "the breed or type",
  size: "size",
  colour: "main colour",
  coat: "the coat",
}
const andList = (xs: string[]) =>
  xs.length < 2
    ? xs.join("")
    : `${xs.slice(0, -1).join(", ")} and ${xs[xs.length - 1]}`

/** What happens next: "all set — search", or what's still needed. Once ready it sticks under the report card,
    so the one "Search for my pet" stays in reach while the optional fields scroll up beneath it. */
function NextStep({ d }: { d: LostDraft }) {
  const router = useRouter()
  const p = reportProgress(d)
  // not ready yet: the button is there but can't be pressed, and the line above it says what's still missing
  if (!p.ready)
    return (
      <div className="flex flex-col gap-2 pt-2 pb-3 md:pl-[148px] xl:gap-[19px] xl:pl-0">
        {/* the fields by the names they have in the form, so they're easy to find above */}
        <p
          id="still-needed"
          className="text-[14px] text-foreground xl:text-[14px] xl:text-[#38816b]"
        >
          <span className="xl:hidden">
            To start the search, fill in:{" "}
            <b className="text-magenta">
              {p.missing
                .map((k) =>
                  // either of the two place fields (or a pin) is enough
                  k === "location" ? "Area / city or Last seen" : REQ_LABEL[k]
                )
                .join(", ")}
            </b>
          </span>
          {/* computer (Figma D · L04 / M02b): one plain sentence — "To start the search, add size and main colour." */}
          <span className="hidden xl:inline">
            To start the search, add{" "}
            {andList(p.missing.map((k) => DESK_MISSING[k]))}.
          </span>
        </p>
        <Button
          variant="green"
          disabled
          aria-describedby="still-needed"
          // computer (Figma: Desktop / Buttons / Button · Disabled): grey, 256 × 48
          className={WIDE_ONLY_ON_PHONE}
        >
          {publishesNow(d)
            ? "Publish on the map & search"
            : "Search for my pet"}
        </Button>
      </div>
    )
  const outdated = searchOutdated(d)
  return (
    // computer: in place under the required fields (not stuck to the top), two actions that don't compete —
    // the search (green, the main one) and the report (white glass, secondary)
    <div className="sticky top-[var(--card-bottom)] z-20 -mx-1 flex flex-col gap-2 bg-tint/90 px-1 pt-2 pb-3 backdrop-blur-xl md:pl-[148px] xl:static xl:mx-0 xl:gap-[19px] xl:bg-transparent xl:px-0 xl:pl-0 xl:backdrop-blur-none">
      <p className="flex items-center gap-2 text-[14px] font-bold text-teal xl:text-[16px] xl:leading-[24px] xl:font-normal xl:text-[#188166]">
        <span
          className="grid size-[18px] place-items-center rounded-full bg-match-soft text-[11px] font-extrabold xl:hidden"
          aria-hidden
        >
          ✓
        </span>
        {/* computer: the design system's thin green check (Desktop / Status / Section completion) */}
        <SectionStatus done size={20} className="hidden xl:block" />
        {outdated
          ? "Your report has been updated."
          : "All required fields are filled."}
        <span className="hidden xl:inline">Your details are saved.</span>
      </p>
      <div className="contents xl:flex xl:flex-wrap xl:items-center xl:gap-3">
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
        {!d.submitted && (
          <button
            type="button"
            onClick={() => router.push(SEARCH.publish)}
            className={cn(deskBtn.secondary, "hidden xl:inline-flex xl:w-64")}
          >
            Review & publish my report
          </button>
        )}
      </div>
    </div>
  )
}

/* ---------- the conversation ---------- */

function Conversation({
  d,
  onEdit,
  onSpot,
  full = false,
  fill = false,
  wide = false,
}: {
  d: LostDraft
  onEdit: () => void
  onSpot: () => void
  /** a computer: the whole conversation, not just the latest messages in their window */
  full?: boolean
  /** in Clue's column: the messages take the column's height and scroll there */
  fill?: boolean
  /** Clue expanded to the whole width: the messages use the width (up to 1200 px, in the middle on a very wide
      screen), so the owner's answers, the input and the scrollbar line up at the right edge */
  wide?: boolean
}) {
  const end = useRef<HTMLDivElement>(null)
  const box = useRef<HTMLDivElement>(null)
  // a computer (Figma D · L02 / L03): the messages scroll in their own window, so the latest is followed there
  // without moving the page; elsewhere (and with the whole conversation open) the page follows them
  const follow = (smooth: boolean) => {
    const el = box.current
    if (el && el.scrollHeight > el.clientHeight + 1) {
      el.scrollTo({
        top: el.scrollHeight,
        behavior: smooth ? "smooth" : "auto",
      })
      return
    }
    end.current?.scrollIntoView({
      behavior: smooth ? "smooth" : "auto",
      block: "end",
    })
  }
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
      // a computer: the window opens at the latest message; the page itself stays at the top
      const el = box.current
      if (el && el.scrollHeight > el.clientHeight + 1)
        el.scrollTop = el.scrollHeight
      else if (answered) end.current?.scrollIntoView({ block: "end" })
      return
    }
    if (before && msgs.length > before) follow(true)
  }, [msgs.length, answered])
  // a photo can take half a minute to load and read: Clue says so, so the page doesn't look frozen
  useEffect(() => {
    if (busy) follow(true)
  }, [busy])
  return (
    <div
      ref={box}
      data-conv
      className={cn(
        "flex flex-col gap-2 py-1 lg:gap-6 xl:-mx-5 xl:gap-4 xl:px-5 xl:py-1",
        // (Figma: "Conversation viewport · Vertical scroll" — 224 px on a 950 px screen, more on a taller one)
        fill
          ? cn(
              // the left padding keeps the bubbles' tails and shadows from being cut off
              "clue-scroll min-h-0 flex-1 overflow-x-clip overflow-y-auto overscroll-contain xl:mx-0 xl:pr-2 xl:pl-3",
              // phone: the list runs to the screen's edges, so the bubbles' shadows aren't cut off at the sides
              "max-md:-mx-5 max-md:px-5",
              // right: less by the scrollbar and the answer's tail, so the owner's answers end where the input ends
              wide &&
                "xl:pr-[max(3px,calc((100%-1200px)/2-21px))] xl:pl-[max(24px,calc((100%-1200px)/2))]"
            )
          : !full &&
              "xl:max-h-[max(224px,calc(100svh-726px))] xl:overflow-x-clip xl:overflow-y-auto xl:overscroll-contain"
      )}
      aria-live="polite"
    >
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
          className="speech-left flex max-w-[min(90%,520px)] items-center gap-2.5 self-start rounded-[22px] rounded-bl-md bg-white px-4 py-3 text-[15px] leading-[21px] text-navy shadow-soft lg:ml-[214px] lg:px-6 lg:py-4 lg:text-[17px] lg:leading-[25px] xl:ml-0 xl:max-w-[640px] xl:rounded-[24px] xl:border xl:border-[#d8c8ee] xl:text-d-title xl:[filter:none] xl:after:hidden"
        >
          <Spinner className="size-5 text-pink-ink" />
          Loading your photo… Please wait, I’m looking at it — it can take up to
          half a minute.
        </p>
      )}
      {/* scrolled to stays above the sticky input bar */}
      <div ref={end} className="scroll-mb-24 xl:-mt-6" />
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
        "absolute top-2.5 right-2.5 grid size-9 cursor-pointer place-items-center rounded-full bg-tint text-navy hover:bg-tint-2 aria-pressed:bg-navy aria-pressed:text-white xl:top-[15px] xl:right-[23px] xl:rounded-[18px] xl:bg-transparent xl:hover:bg-d-glass xl:aria-pressed:bg-d-hover xl:aria-pressed:text-navy",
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

/** Computer (Figma D · L02 / L03, Desktop / Report / Persistent benefits 1788:10539): what the report does, always above
    the conversation — four lines with small icons, not a message from AI-Clue. */
const REPORT_HELPS = [
  { icon: "report-help-search", text: "Search found pets nearby" },
  { icon: "report-help-database", text: "Add your pet to our database" },
  { icon: "report-help-poster", text: "Create a printable poster" },
  { icon: "report-help-share", text: "Make a post for social media" },
]
function DeskReportHelps() {
  return (
    <section
      aria-labelledby="report-helps"
      className="hidden flex-col gap-3 rounded-[24px] bg-[#f5f0fc] px-6 py-5 xl:flex"
    >
      <h2
        id="report-helps"
        className="text-[20px] leading-7 font-bold text-[#10288b]"
      >
        Here’s how your report helps
      </h2>
      <ul className="flex flex-col gap-2">
        {REPORT_HELPS.map((b) => (
          <li
            key={b.icon}
            className="flex items-center gap-3 text-[17px] leading-[26px] text-d-secondary"
          >
            <span className="grid size-6 shrink-0 place-items-center">
              {/* eslint-disable-next-line @next/next/no-img-element -- small static icon from the design system */}
              <img
                src={`/assets/desktop/${b.icon}.svg`}
                alt=""
                className="max-h-6 max-w-6"
              />
            </span>
            {b.text}
          </li>
        ))}
      </ul>
    </section>
  )
}

/** Phone: the computer's report benefits (DeskReportHelps), as what AI-Clue and the owner can do together */
function PhoneTogether({ pet }: { pet: string }) {
  const items = [
    { icon: "report-help-search", text: "Search found pets nearby" },
    { icon: "report-help-database", text: `Add ${pet} to our database` },
    { icon: "report-help-poster", text: "Create a printable poster" },
    { icon: "report-help-share", text: "Make a post for social media" },
  ]
  return (
    <section
      aria-label="What we can do together"
      className="hidden flex-col gap-2.5 rounded-[22px] bg-[#f5f0fc] px-5 py-4 max-md:flex"
    >
      <b className="text-[17px] leading-6 font-bold text-[#10288b]">
        Here’s what we can do together
      </b>
      <ul className="flex flex-col gap-1.5">
        {items.map((b) => (
          <li
            key={b.icon}
            className="flex items-center gap-3 text-[15px] leading-[22px] text-d-secondary"
          >
            <span className="grid size-6 shrink-0 place-items-center">
              {/* eslint-disable-next-line @next/next/no-img-element -- small static icon from the design system */}
              <img
                src={`/assets/desktop/${b.icon}.svg`}
                alt=""
                className="max-h-6 max-w-6"
              />
            </span>
            {b.text}
          </li>
        ))}
      </ul>
    </section>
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
        // phone: narrower than the screen, a gap on the right (the hello keeps its place beside the big Clue)
        !m.data?.hero && "max-md:max-w-[85%]",
        DESK_BUBBLE,
        // a computer: the hello's tail points at Clue beside it; the others keep the tail at the bottom corner
        m.data?.hero ? "speech-desk-hello" : "lg:rounded-bl-md",
        // ≥ 1280 px: the hello is the lilac panel (Clue introduction and capabilities), the rest white bubbles with
        // a lavender outline tail pointing left, at Clue in the column beside
        !!m.data?.hero &&
          "xl:border-[#e5daf4] xl:bg-[#f5f0fc] xl:text-d-secondary"
      )}
    >
      {!m.data?.hero && <ClueTail />}
      <ClueName />
      <p className={cn("whitespace-pre-line", asking && "lg:hidden xl:block")}>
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
        <span className="text-[11.5px] font-bold text-green xl:-mt-[13px] xl:text-[17px] xl:leading-[26px] xl:font-normal xl:text-d-secondary">
          ✓ Saved to your report
        </span>
      )}
      {help.length > 0 && (
        <div className="mt-3 hidden flex-col gap-3 lg:flex xl:mt-[5px] xl:gap-[19px]">
          <b className="text-[18px] leading-[24px] font-bold xl:text-d-title">
            Here’s how I can help
          </b>
          <ul className="flex flex-col gap-2 xl:grid xl:grid-cols-2 xl:gap-x-6 xl:gap-y-6">
            {help.map((b) => (
              <li
                key={b.icon}
                className="flex items-center gap-4 xl:gap-[16px]"
              >
                {/* eslint-disable-next-line @next/next/no-img-element -- decorative static illustration */}
                <img
                  src={`/assets/icons/${b.icon}.svg`}
                  alt=""
                  width={52}
                  height={52}
                  className="shrink-0 xl:hidden"
                />
                {/* eslint-disable-next-line @next/next/no-img-element -- decorative static illustration */}
                <img
                  src={`/assets/desktop/${HELP_ICON[b.icon] ?? "help-search"}.svg`}
                  alt=""
                  width={52}
                  height={52}
                  className="hidden shrink-0 xl:block"
                />
                <span className="text-[17px] leading-[25px] xl:text-[15px] xl:leading-[20px] xl:text-d-title">
                  {b.wide}
                </span>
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
      // a computer (Figma D · L02 / L03): no hello here — "Here’s how your report helps" stays above the conversation
      <div className="flex items-end gap-2 lg:items-start lg:gap-6 xl:hidden">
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
          className="hidden shrink-0 lg:block xl:hidden"
        />
        <div className="mb-3 max-w-[min(100%,420px)] lg:mb-0 lg:max-w-none lg:min-w-0 lg:flex-1">
          {bubble}
        </div>
      </div>
    )
  // what Clue can do, then the photo question — a message in the dialog like the others
  if (m.data?.benefits)
    return (
      // a computer: with no question and no photo choice everything in it is hidden — so is the gap it would leave
      <div
        className={cn(
          "flex flex-col gap-2 lg:gap-4 xl:gap-6",
          !m.text && !(!m.done && m.kind === "photo") && "xl:hidden"
        )}
      >
        {/* phone, AI Mode: the computer's "Here's how your report helps" (lilac plate, small icons, one line each),
            said as Clue's offer — what we can do together; his question follows in its own bubble */}
        <PhoneTogether pet={d.pet || "your pet"} />
        <div
          className={cn(
            "speech-left relative flex max-w-[min(90%,520px)] flex-col gap-3 max-md:max-w-[85%]",
            !m.text && "max-md:hidden",
            "rounded-[22px] rounded-bl-md bg-white py-3.5 pr-14 pl-4 text-[15px] leading-[21px] text-navy shadow-soft lg:max-w-none",
            DESK_BUBBLE,
            DESK_INDENT,
            DESK_FIT,
            // a computer: the list is in the hello above, so with nothing to ask this bubble isn't shown
            !m.text && "lg:hidden",
            "lg:rounded-bl-md"
          )}
        >
          <ClueTail />
          <ClueName />
          <b className="text-[16.5px] leading-[22px] max-md:hidden lg:hidden">
            Here’s what we can do together:
          </b>
          <ul className="flex flex-col gap-2.5 max-md:hidden lg:hidden">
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
            <p
              className={cn(
                "font-bold max-md:font-normal lg:-mt-1.5 xl:mt-0 xl:font-normal",
                asking && "lg:hidden xl:block"
              )}
            >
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
    <div className={cn("flex flex-col gap-2 xl:gap-6", DESK_INDENT)}>
      <div className={cn("max-w-[min(90%,520px)] lg:max-w-none", DESK_FIT)}>
        {bubble}
      </div>
      {!m.done && <Replies m={m} d={d} onSpot={onSpot} onEdit={onEdit} />}
    </div>
  )
}

/* a computer (≥ 1024 px): a big Clue on the left, his messages in a column beside him */
const DESK_CLUE = 190
const DESK_INDENT = "lg:ml-[214px] xl:ml-0"
const DESK_BUBBLE =
  "lg:gap-1 lg:rounded-[26px] lg:py-4 lg:pr-16 lg:pl-6 lg:text-[17px] lg:leading-[25px] " +
  // ≥ 1280 px: Desktop / Lost flow / Clue required details — white, a lilac outline, no shadow, no corner tail
  "xl:gap-[10px] xl:rounded-[24px] xl:border xl:border-[#d8c8ee] xl:pt-[18px] xl:pr-[70px] xl:pb-5 xl:pl-6 xl:text-d-secondary xl:[filter:none] xl:after:hidden"
/** ≥ 1280 px: Desktop / Clue / Adaptive message — as wide as its text (360–640 px), never stretched across the column */
const DESK_FIT = "xl:w-fit xl:min-w-[360px] xl:max-w-[640px] xl:self-start"

/** Figma D · L02: a reply to AI-Clue as a Secondary button — matte silver glass, navy words, lilac glass on hover. */
const DESK_REPLY_SECONDARY = cn(
  "xl:h-12 xl:w-[190px] xl:rounded-[14px] xl:text-[16px] xl:leading-6 xl:font-bold xl:no-underline",
  DESK_GLASS_SECONDARY
)

/** Clue's quick answers on a computer (Figma D · L03 "Show Estrela map" / "Keep it as it is"): 48 high — the main
    one a Secondary button (matte silver glass, lilac glass on hover), the rest lilac plates. */
const REPLIES_DESK =
  "xl:gap-4 xl:pl-0 xl:[&_button]:h-12 xl:[&_button]:rounded-[14px] xl:[&_button]:px-6 xl:[&_button]:text-[16px] xl:[&_button]:leading-6 xl:[&_button]:font-bold xl:[&_button]:text-[#10288b] xl:[&_button:not([data-variant=default]):not([data-variant=green])]:bg-[#e7deff] xl:[&_button:not([data-variant=default]):not([data-variant=green])]:shadow-none xl:[&_button:not([data-variant=default]):not([data-variant=green]):hover]:bg-d-hover xl:[&_button[aria-pressed=true]]:bg-[#e6daf8] xl:[&_button[data-variant=default]]:border xl:[&_button[data-variant=default]]:border-[rgb(148_140_170/0.35)] xl:[&_button[data-variant=default]]:bg-transparent xl:[&_button[data-variant=default]]:bg-[linear-gradient(180deg,rgb(255_255_255/0.78),rgb(234_232_241/0.7))] xl:[&_button[data-variant=default]]:shadow-[0_2px_8px_rgb(81_75_122/0.1),inset_0_1px_0_rgb(255_255_255/0.7)] xl:[&_button[data-variant=default]]:backdrop-blur-[12px] xl:[&_button[data-variant=default]]:transition-[color,box-shadow,border-color] xl:[&_button[data-variant=default]:hover]:border-[rgb(96_66_184/0.45)] xl:[&_button[data-variant=default]:hover]:bg-[linear-gradient(180deg,rgb(140_110_216/0.9),rgb(117_86_200/0.94))] xl:[&_button[data-variant=default]:hover]:text-white xl:[&_button[data-variant=default]:hover]:shadow-[0_3px_10px_rgb(96_66_184/0.2),inset_0_1px_0_rgb(255_255_255/0.22)]"

/** the help list's icons on a computer (Desktop / Icon / …) */
const HELP_ICON: Record<string, string> = {
  "search-found-pets": "help-search",
  "add-to-database": "help-database",
  "make-a-poster": "help-poster",
  "post-on-social-media": "help-share",
}

/** You / Blue speech tail: the owner's messages point right on a computer. */
function YouTail() {
  return (
    // eslint-disable-next-line @next/next/no-img-element -- small static shape
    <img
      src="/assets/desktop/you-tail.svg"
      alt=""
      aria-hidden
      width={20}
      height={28}
      className="absolute top-[18px] -right-[19px] hidden xl:block"
    />
  )
}

/** Clue / Lavender outline speech tail: on a computer it points left from the lower corner, at Clue in the column beside. */
function ClueTail() {
  return (
    // eslint-disable-next-line @next/next/no-img-element -- small static shape
    <img
      src="/assets/desktop/clue-tail.svg"
      alt=""
      aria-hidden
      width={21}
      height={28}
      className="absolute bottom-[25px] -left-[19px] hidden xl:block"
    />
  )
}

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
    <div className="hidden flex-col gap-1 lg:flex xl:hidden">
      <p className="text-[19px] leading-[26px] font-extrabold xl:text-[17px] xl:font-normal xl:text-d-title">
        {head}
      </p>
      {rest && (
        <p className="text-[16px] leading-[23px] text-sub xl:text-[17px] xl:leading-[26px] xl:text-d-title">
          {rest}
        </p>
      )}
    </div>
  )
}

/** Who is speaking, over each of Clue's bubbles on a computer. */
function ClueName() {
  return (
    <span className="hidden text-[15px] leading-[20px] font-extrabold lg:block xl:text-[16px] xl:leading-[22px] xl:font-semibold xl:text-navy">
      <span className="xl:hidden">Clue</span>
      <span className="hidden xl:inline">AI-Clue</span>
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
    <div className="grid grid-cols-2 gap-2.5 xl:flex xl:gap-4">
      <PhotoButton
        primary
        label="Upload photo"
        onDone={() => say({ type: "photo", to: "added" }, "Photo added")}
      />
      <Button
        variant="outline"
        // computer (Figma D · L02): Upload photo and Answer questions — two Secondary buttons, the words underlined
        className={cn("w-full", DESK_REPLY_SECONDARY)}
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
      <p className="speech-right max-w-[80%] self-end rounded-[20px] rounded-br-md bg-navy px-3.5 py-2.5 text-[14px] leading-[19px] text-white xl:mr-[19px] xl:max-w-[520px] xl:rounded-[20px] xl:px-5 xl:py-[17px] xl:text-[18px] xl:leading-[26px] xl:after:hidden">
        {m.text}
        <YouTail />
      </p>
    )
  return (
    <div className="flex max-w-[80%] flex-col items-end gap-1 self-end">
      <span className="speech-right rounded-[20px] rounded-br-md bg-navy px-3.5 py-2.5 text-[14px] text-white xl:mr-[19px] xl:rounded-[20px] xl:px-5 xl:py-[17px] xl:text-[18px] xl:leading-[26px] xl:after:hidden">
        Voice message · {fmtSec(m.voice)}
        <YouTail />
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
  const wrap = cn("flex flex-wrap gap-1.5 pl-1", REPLIES_DESK)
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
        <div className="flex max-w-[min(90%,520px)] flex-col gap-1.5 xl:w-full xl:max-w-[440px] xl:gap-3">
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
          {/* phone and tablet: white pills under the main one; a computer: two white-glass Secondary buttons side by
              side under it, so the green search stays the one main action */}
          <Button
            variant="outline"
            size="sm"
            className="w-full xl:hidden"
            onClick={onEdit}
          >
            Review & edit report
          </Button>
          <Button
            variant="outline"
            size="sm"
            className="w-full xl:hidden"
            onClick={() => act((x) => askMore(x, "Add more details"))}
          >
            Add more details
          </Button>
          <div className="hidden xl:flex xl:flex-wrap xl:gap-3">
            <button
              type="button"
              className={cn(
                deskBtn.secondary,
                "xl:flex-[1_1_auto] xl:whitespace-nowrap"
              )}
              onClick={onEdit}
            >
              Review & edit report
            </button>
            <button
              type="button"
              className={cn(
                deskBtn.secondary,
                "xl:flex-[1_1_auto] xl:whitespace-nowrap"
              )}
              onClick={() => act((x) => askMore(x, "Add more details"))}
            >
              Add more details
            </button>
          </div>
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
      <div className={cn("flex flex-wrap gap-1.5 pl-1", REPLIES_DESK)}>
        <Pill className={chip} primary onClick={onSpot}>
          <span className="xl:hidden">
            <span className="max-md:hidden" aria-hidden>
              🗺{" "}
            </span>
            Show the map of {place || "the area"}
          </span>
          <span className="hidden xl:inline">
            {place ? `Show ${place} map` : "Show the map"}
          </span>
        </Pill>
        <Pill
          className={chip}
          onClick={() =>
            say(
              { type: "location", to: "approx" },
              "Keep it roughly in this area"
            )
          }
        >
          Keep it roughly here
        </Pill>
      </div>
    )
  // a computer: Desktop / Action / Underlined link — plain links under Clue's question, no plates
  const link =
    "cursor-pointer text-[17px] leading-[26px] font-bold text-navy underline decoration-1 underline-offset-4 hover:text-[#8052c1]"
  return (
    <>
      <div className="hidden gap-6 xl:flex">
        {mode === "precision" ? (
          <>
            <button type="button" className={link} onClick={onSpot}>
              Mark the exact spot
            </button>
            <button
              type="button"
              className={link}
              onClick={() =>
                say({ type: "location", to: "approx" }, "Approximate is fine")
              }
            >
              Approximate is fine
            </button>
          </>
        ) : (
          <>
            <button type="button" className={link} onClick={onSpot}>
              Mark on the map
            </button>
            <button type="button" className={link} onClick={here}>
              Use my current location
            </button>
          </>
        )}
      </div>
      <div
        className={cn("flex flex-wrap gap-1.5 pl-1 xl:hidden", REPLIES_DESK)}
      >
        {mode === "precision" ? (
          <>
            <Pill className={chip} onClick={onSpot}>
              <span className="max-md:hidden" aria-hidden>
                📍{" "}
              </span>
              Mark the exact spot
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
              <span className="max-md:hidden" aria-hidden>
                🗺{" "}
              </span>
              Mark on the map
            </Pill>
            <Pill className={chip} onClick={here}>
              <span className="max-md:hidden" aria-hidden>
                📍{" "}
              </span>
              Use my current location
            </Pill>
          </>
        )}
      </div>
    </>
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
          <span className="hidden md:inline xl:hidden" aria-hidden>
            📅
          </span>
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
  const [name, setName] = useState<{ at: LatLng; text: string } | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  // the place the owner named ("Jamor"): a spot inside it with no street is shown as that place
  const said = field(d, "lost").v
  const label = async (c: LatLng) =>
    setName({ at: c, text: await spotLabel(c, said) })
  useEffect(() => {
    void centerFor(getState().draft).then((c) => {
      setCenter(c)
      setAt(c)
      void label(c)
    })
    // once, when the map opens
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  const moved = (c: LatLng) => {
    setAt(c)
    clearTimeout(timer.current)
    timer.current = setTimeout(() => void label(c), 500)
  }
  // the field shows the spot's address, or the place with "spot marked on the map" — never the coordinates,
  // which stay in the report (lostPin) for the search
  const confirmSpot = async () => {
    if (!at) return
    const place = name && name.at === at ? name.text : await spotLabel(at, said)
    setDraft((x) => {
      const n = setField(x, "lost", place, "ok")
      n.lostPin = at
      n.approxLocation = false
      return n
    })
    say({ type: "location", to: "pinned" }, `📍 ${place}`)
    onClose()
  }
  // on the body, over everything: inside the phone's AI Mode screen the tab bar would cover "Confirm this spot"
  return createPortal(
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
          // a tap puts the pin there too (the map glides to it), not only dragging the map under the pin
          onPick={(ll) => setCenter(ll)}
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
          Tap the spot, or move the map so the pin is on it.
        </span>
        <span className="text-[14px] font-bold">
          <span className="hidden md:inline xl:hidden" aria-hidden>
            📍{" "}
          </span>
          {name?.text ?? "Finding the address…"}
        </span>
        <Button onClick={confirmSpot}>Confirm this spot</Button>
      </div>
    </div>,
    document.body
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
        photos ? "pl-2" : "pl-4",
        // computer: the message box of the design (white, lilac outline, 64 high)
        "xl:min-h-16 xl:gap-3 xl:rounded-[20px] xl:border xl:border-[#dfd4f6] xl:py-3 xl:pr-3 xl:shadow-[0_8px_20px_rgb(117_97_206/0.08)]",
        DESK_INPUT_STATES,
        photos ? "xl:pl-[11px]" : "xl:pl-5"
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
            className={cn("group/cam", DESK_ICON_HOVER)}
          >
            {/* eslint-disable-next-line @next/next/no-img-element -- small static icon */}
            <img
              src="/assets/icons/camera.svg"
              alt=""
              width={22}
              height={22}
              className={cn(busy && "opacity-40", "xl:hidden")}
            />
            {/* eslint-disable-next-line @next/next/no-img-element -- small static icon */}
            <img
              src="/assets/desktop/camera.svg"
              alt=""
              width={22}
              height={22}
              className={cn(
                busy && "opacity-40",
                "hidden xl:block xl:group-hover/cam:hidden"
              )}
            />
            {/* hover: the filled camera (Figma 1625:552) */}
            {/* eslint-disable-next-line @next/next/no-img-element -- small static icon */}
            <img
              src="/assets/desktop/camera-filled.svg"
              alt=""
              width={22}
              height={22}
              className={cn(
                busy && "opacity-40",
                "hidden xl:group-hover/cam:block"
              )}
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
        className="h-10 min-w-0 flex-1 bg-transparent text-[15px] outline-none placeholder:text-[#767fa3] xl:text-[17px] xl:text-d-title xl:placeholder:text-d-secondary"
      />
      <MicButton value={v} onText={setV} />
      <Button
        type="submit"
        size="icon-sm"
        aria-label="Send"
        className={cn("size-10", DESK_SEND)}
      >
        <SendGlyph phone={<ArrowRightIcon />} />
      </Button>
    </form>
  )
}
