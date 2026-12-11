"use client"

/* The owner's search after the report (spec "Lost Pet Report, Initial AI Matching & Successful Search Flow"):
   searching → potential matches → details → contact the finder → publish → Search Workspace → "My pet is found".
   Clue and the form share this one report and its matches. Nothing is published, sent or deleted without the owner.
   Buttons follow the design system (Figma "buddy · Design System" → Pill button): green for search,
   navy for the main action (publish, send, complete), white for the rest; pink only for Clue. */

import Image from "next/image"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { useEffect, useRef, useState, useSyncExternalStore } from "react"

import { cn } from "@/lib/utils"
import { openReportEditor } from "@/components/buddy/report-editor"
import type { LatLng } from "@/lib/ai/engine"
import { cap, field, petLabel, reportProgress, searchOutdated, type SearchMatch } from "@/lib/ai/story"
import { fmtKm } from "@/lib/demo-data"
import { REPORT_PATH } from "@/lib/guide"
import {
  activeMatches,
  candidateFor,
  clearWelcome,
  completeSearch,
  contactFinder,
  deleteSearch,
  dismissMatch,
  findPotentialMatches,
  inWorkspace,
  matchFor,
  publishSearch,
  removeSaved,
  saveMatch,
  saveSearchResult,
  SEARCH,
  setOutcome,
  undoDismiss,
  unavailable,
  unsaveMatch,
  viewMatch,
  welcomeInfo,
} from "@/lib/lost-search"
import { getState, update, useBuddy, useHydrated } from "@/lib/store"
import { usePhone } from "@/lib/use-xl"
import { markReportChosen } from "@/lib/drafts"
import { toast } from "@/lib/toast"
import { Clue, type ClueState } from "@/components/buddy/clue"
import { ChevronDown } from "lucide-react"
import { CONTACT_FILL, CONTACT_MESSAGE, type ContactDetails } from "@/lib/contact-fill"
import { BookmarkIcon, ClueCalm, ClueGlass, DESK_BOOKMARK, DESK_GLASS_SECONDARY, DESK_LINK, deskBtn, deskDialog, DeskNoPhoto, DeskPencil, DotsLoading, ReportThumb, StatusTag } from "@/components/buddy/desktop"
import { DeskClueHelp } from "@/components/buddy/ai"
import { PetPhoto, speciesEmoji } from "@/components/buddy/kit"
import { ArrowRightIcon } from "@/components/buddy/icons"
import { withoutDemoNote } from "@/components/buddy/pet-reports"
import { centerFor } from "@/components/buddy/lost-report"
import { BackLink, PageTitle } from "@/components/buddy/page-title"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"

/* ---------- shared bits ---------- */

// computer (≥ 1280 px): Desktop / Button / Draft choice — 44 high, 12 px corners; navy, or white with a grey rim
export const linkBtn =
  "inline-flex h-12 items-center justify-center rounded-full px-[22px] text-[15px] font-semibold transition-all xl:h-12 xl:min-w-[200px] xl:rounded-[14px] xl:px-5 xl:text-[16px] xl:font-bold xl:outline-none"
// computer: Desktop / Buttons / Button — Primary (navy) and Secondary (white, lilac-grey outline), Figma 1702:9685
export const navyBtn = cn(
  linkBtn,
  "bg-navy text-white shadow-btn hover:bg-primary-hover xl:bg-[#10288b] xl:shadow-none xl:hover:bg-[#203b9c] xl:active:bg-[#0b1d66] xl:focus-visible:shadow-[inset_0_0_0_3px_#765f9a]"
)
export const whiteBtn = cn(
  linkBtn,
  "bg-white/85 text-navy shadow-[0_4px_12px_rgb(16_40_139/0.07)] hover:bg-white",
  DESK_GLASS_SECONDARY
)
/** Phone: a question over the page (Figma 2079:22653) — the white card, the title and text in the profile's look, and
    the two buttons one under the other at full width: Primary navy above, Secondary white below. */
export const phoneDialog = {
  card: "max-md:gap-0 max-md:rounded-[24px] max-md:p-6 max-md:font-(family-name:--font-manrope)",
  title: "max-md:text-[20px] max-md:leading-[26px] max-md:font-bold max-md:tracking-[-0.3px] max-md:text-[#050133]",
  text: "max-md:mt-3 max-md:text-[15px] max-md:leading-[23px] max-md:text-[#514b7a]",
  row: "max-md:mt-6 max-md:flex-col-reverse max-md:flex-nowrap max-md:gap-[17px]",
  primary: "max-md:h-12 max-md:w-full max-md:rounded-[24px] max-md:bg-[#0b1d66] max-md:text-[15px] max-md:font-semibold max-md:text-white max-md:shadow-[0_6px_7px_rgb(16_40_139/0.3)] max-md:hover:bg-[#10288b]",
  secondary: "max-md:h-12 max-md:w-full max-md:rounded-[24px] max-md:border-0 max-md:bg-white max-md:text-[15px] max-md:font-semibold max-md:text-[#0b1d66] max-md:shadow-[0_4px_6px_rgb(16_40_139/0.07)] max-md:hover:bg-[#f8f7ff]",
}
export const textBtn = "cursor-pointer text-[13.5px] font-bold text-navy underline-offset-2 hover:underline xl:text-[15px]"
export const inputCls =
  "w-full rounded-[14px] bg-white px-3 py-2.5 text-[14.5px] text-navy shadow-[0_2px_8px_rgb(16_40_139/0.05)] outline-none placeholder:text-periwinkle-2 focus:shadow-[inset_0_0_0_1.5px_var(--navy)]"
/** Phone, the search screens: the computer's looks (Desktop / Buttons, the Clue bubble with a lilac outline) */
const PHONE_DESK_BUBBLE =
  "max-md:rounded-[20px] max-md:border max-md:border-[#d8c8ee] max-md:px-5 max-md:py-4 max-md:text-[16px] max-md:leading-6 max-md:text-d-secondary max-md:shadow-none max-md:[filter:none] max-md:after:hidden"
const PHONE_DESK_NAVY =
  "max-md:h-12 max-md:rounded-[14px] max-md:bg-[#10288b] max-md:text-[16px] max-md:font-bold max-md:shadow-none max-md:active:bg-[#0b1d66]"
// the computer's glass secondary button (DESK_GLASS_SECONDARY), pressed in its violet
const PHONE_DESK_GLASS =
  "max-md:h-12 max-md:rounded-[14px] max-md:border max-md:border-[rgb(148_140_170/0.35)] max-md:bg-transparent max-md:bg-[linear-gradient(180deg,rgb(255_255_255/0.78),rgb(234_232_241/0.7))] max-md:text-[16px] max-md:font-bold max-md:text-[#10288b] max-md:shadow-[0_2px_8px_rgb(81_75_122/0.1),inset_0_1px_0_rgb(255_255_255/0.7)] max-md:backdrop-blur-[12px] max-md:active:bg-[linear-gradient(180deg,rgb(140_110_216/0.9),rgb(117_86_200/0.94))] max-md:active:text-white"
export const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/

/** Clue says something: the small Clue and a speech bubble (the same look as on the report screen). */
export function ClueSays({
  children,
  state = "hello",
  className,
  bare,
  bubbleClassName,
  phoneDesk,
}: {
  children: React.ReactNode
  state?: ClueState
  className?: string
  /** computer: no Clue beside the bubble (the screen shows a big one of its own) */
  bare?: boolean
  bubbleClassName?: string
  /** phone too: the computer's bubble (white, lilac outline, no tail); with `bare`, no small Clue (a big one above) */
  phoneDesk?: boolean
}) {
  return (
    // computer: the glass Clue (132) and a white bubble with a lilac outline, its tail pointing back at him
    <div className={cn("flex items-end gap-2 xl:items-start xl:gap-6", className)}>
      <Clue state={state} width={64} alt="Clue" className={cn("shrink-0 xl:hidden", phoneDesk && bare && "max-md:hidden")} />
      {!bare && <ClueGlass width={132} className="hidden -scale-x-100 xl:block" />}
      <div
        className={cn(
          "relative max-w-[min(100%,560px)] rounded-[22px] rounded-bl-md bg-white speech-left px-4 py-3 text-[15px] leading-[21px] whitespace-pre-line text-navy shadow-soft xl:mt-1.5 xl:max-w-[600px] xl:rounded-[20px] xl:border xl:border-[#d8c8ee] xl:px-6 xl:py-5 xl:text-[18px] xl:leading-[26px] xl:text-d-secondary xl:shadow-none xl:[filter:none] xl:after:hidden",
          phoneDesk && PHONE_DESK_BUBBLE,
          bubbleClassName
        )}
      >
        {/* eslint-disable-next-line @next/next/no-img-element -- small static shape */}
        <img src="/assets/desktop/clue-tail-left.svg" alt="" aria-hidden width={21} height={28} className="absolute top-[51px] -left-[14px] hidden xl:block" />
        {children}
      </div>
    </div>
  )
}

export function fmtWhen(at: number) {
  const d = new Date(at)
  const today = new Date()
  const y = new Date()
  y.setDate(y.getDate() - 1)
  const day =
    d.toDateString() === today.toDateString()
      ? "Today"
      : d.toDateString() === y.toDateString()
        ? "Yesterday"
        : d.toLocaleDateString("en-GB", { day: "numeric", month: "short" })
  return `${day}, ${d.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })}`
}

export const kindLabel = (k: "found" | "spotted") => (k === "found" ? "Found" : "Spotted")
/** Design system tags: Lost pink · Found navy · Other green (a sighting) · Match teal (the match's state). */
export const kindTag = (k: "found" | "spotted") => (k === "found" ? "found" : "other") as "found" | "other"
export const finderWord = (k: "found" | "spotted") => (k === "found" ? "finder" : "reporter")

/** Set while "My pet is found" ends the search, so the page it was on doesn't send the owner back to an empty report. */
let ending = false
/** Call right before ending or deleting the open search and leaving its page. */
export const markEnding = () => void (ending = true)

/** The open report, once the saved state is read. Pages after the report send people back to it when there's none. */
export function useOpenSearch(needSearch = true) {
  const s = useBuddy()
  const ready = useHydrated()
  const router = useRouter()
  const d = s.draft
  const missing = ready && (!reportProgress(d).ready || (needSearch && !d.search))
  useEffect(() => {
    if (missing && !ending) router.replace(REPORT_PATH)
  }, [missing, router])
  return { s, d, ready: ready && !missing, router }
}

export function NoPhoto({ size = 96, className }: { size?: number; className?: string }) {
  return (
    <div
      className={cn("flex shrink-0 flex-col items-center justify-center gap-0.5 rounded-[14px] bg-tint text-center text-[10.5px] leading-[13px] font-semibold text-periwinkle-2", className)}
      style={{ width: size, height: size }}
      aria-label="No photo available"
    >
      <span className="text-[20px] leading-none opacity-60" aria-hidden>
        🐾
      </span>
      No photo
    </div>
  )
}

/* ---------- "My pet is found" ---------- */

/** The owner ends the search. Before publication it deletes the saved search; after, it also closes the public report. */
export function CompleteDialog({ open, onClose, viaMatch }: { open: boolean; onClose: () => void; viaMatch?: string }) {
  const router = useRouter()
  const s = useBuddy()
  const published = !!s.draft.submitted
  // an account keeps the closed report in its archive; a guest's is deleted
  const keep = !!s.profile
  if (!open) return null
  return (
    <div className={cn("fixed inset-0 z-[900] grid place-items-center bg-navy/30 p-5", deskDialog.overlay)} role="dialog" aria-modal="true" aria-labelledby="complete-title">
      <div className={cn("flex w-full max-w-[380px] flex-col gap-3 rounded-[24px] bg-white p-5 shadow-[0_20px_50px_rgb(16_40_139/0.25)]", phoneDialog.card, deskDialog.card)}>
        <div className={cn("flex items-center", deskDialog.head)}>
          <ClueGlass width={48} className="hidden xl:block" />
          <h2 id="complete-title" className={cn("text-[18px] font-extrabold", phoneDialog.title, deskDialog.title)}>
            {published ? "Close your lost pet report?" : "Complete your search?"}
          </h2>
        </div>
        <p className={cn("text-sm text-muted-foreground", phoneDialog.text, deskDialog.text)}>
          {published
            ? `Your report will be removed from the search map and ${keep ? "kept in your archive" : "deleted"}, and you will stop receiving notifications about potential matches.`
            : keep
              ? "Your pet is back home. We’ll end the search and keep the report in your archive."
              : "Your pet is back home. We’ll delete your saved search report and end the search."}
        </p>
        <div className={cn("flex flex-wrap justify-end gap-2", phoneDialog.row, deskDialog.row)}>
          <Button variant="outline" className={cn(phoneDialog.secondary, deskDialog.btn, deskDialog.white)} onClick={onClose}>
            {published ? "Keep searching" : "Cancel"}
          </Button>
          <Button
            className={cn(phoneDialog.primary, deskDialog.btn)}
            onClick={() => {
              ending = true
              router.push(SEARCH.home)
              completeSearch(viaMatch)
              onClose()
            }}
          >
            {published ? "Yes, close my report" : "Complete search"}
          </Button>
        </div>
      </div>
    </div>
  )
}

/** "Is Max lost?": Mark as lost asks first, then opens the report, already filled in from the pet's profile. */
export function MarkLostDialog({ name, open, onClose, onGo }: { name: string; open: boolean; onClose: () => void; onGo: () => void }) {
  if (!open) return null
  return (
    <div className={cn("fixed inset-0 z-[900] grid place-items-center bg-navy/30 p-5", deskDialog.overlay)} role="dialog" aria-modal="true" aria-labelledby="mark-lost-title">
      <div className={cn("flex w-full max-w-[380px] flex-col gap-3 rounded-[24px] bg-white p-5 shadow-[0_20px_50px_rgb(16_40_139/0.25)]", phoneDialog.card, deskDialog.card)}>
        <div className={cn("flex items-center", deskDialog.head)}>
          <ClueGlass width={48} className="hidden xl:block" />
          <h2 id="mark-lost-title" className={cn("text-[18px] font-extrabold", phoneDialog.title, deskDialog.title)}>
            Is {name} lost?
          </h2>
        </div>
        <p className={cn("text-sm text-muted-foreground", phoneDialog.text, deskDialog.text)}>
          I’m so sorry. Let’s mark {name} as lost and make a report. Most of it is filled in from {name}’s profile: you only add
          where and when {name} was last seen.
        </p>
        <div className={cn("flex flex-wrap justify-end gap-2", phoneDialog.row, deskDialog.row)}>
          <Button variant="outline" className={cn(phoneDialog.secondary, deskDialog.btn, deskDialog.white)} onClick={onClose}>
            Cancel
          </Button>
          <Button className={cn(phoneDialog.primary, deskDialog.btn)} onClick={onGo}>
            Go to the report
          </Button>
        </div>
      </div>
    </div>
  )
}

/** "Delete this report?": for a report the owner no longer needs. Asks first; can't be undone. */
export function DeleteSearchDialog({ id, onClose, onDeleted }: { id: string | null; onClose: () => void; onDeleted?: () => void }) {
  const s = useBuddy()
  if (!id) return null
  const published = s.reports.some((r) => r.id === id)
  return (
    <div className="fixed inset-0 z-[900] grid place-items-center bg-navy/30 p-5" role="dialog" aria-modal="true" aria-labelledby="delete-search-title">
      <div className="flex w-full max-w-[380px] flex-col gap-3 rounded-[24px] bg-white p-5 shadow-[0_20px_50px_rgb(16_40_139/0.25)]">
        <h2 id="delete-search-title" className="text-[18px] font-extrabold">
          Delete this report?
        </h2>
        <p className="text-sm text-muted-foreground">
          {published ? "It will be removed from the search map. " : ""}Your report, photos and potential matches will be permanently deleted.
        </p>
        <div className="flex flex-wrap justify-end gap-2">
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button
            className="bg-magenta hover:bg-magenta/90"
            onClick={() => {
              deleteSearch(id)
              onClose()
              toast("Report deleted")
              onDeleted?.()
            }}
          >
            Delete report
          </Button>
        </div>
      </div>
    </div>
  )
}

export function PetIsFoundButton({ viaMatch, className, children = "My pet is found" }: { viaMatch?: string; className?: string; children?: React.ReactNode }) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <Button variant="outline" className={className} onClick={() => setOpen(true)}>
        {children}
      </Button>
      <CompleteDialog open={open} onClose={() => setOpen(false)} viaMatch={viaMatch} />
    </>
  )
}

/* ---------- searching ---------- */

export function SearchingMatches() {
  return usePhone() ? <PhoneSearching /> : <SearchingAnyScreen />
}

/** Phone (Figma M · 1985:34235), after Publish or Continue without publishing: what happened to the report (published,
    or saved and not published — it can still be published on the next page), Clue with his magnifier, what he's
    checking, then one button: Go to my search. Matching runs here; this page doesn't leave on its own, so it can be
    read. */
function PhoneSearching() {
  const { d, ready } = useOpenSearch(false)
  const [state, setState] = useState<"busy" | "done" | "failed">("busy")
  const [run, setRun] = useState(0)
  const started = useRef(-1)
  useEffect(() => {
    if (!ready || started.current === run) return
    started.current = run
    const draft = getState().draft
    const known = !!(draft.lostPin || field(draft, "lost").v || field(draft, "city").v)
    ;(async () => {
      try {
        const from: LatLng | null = known ? await centerFor(draft) : null
        // Clue is shown searching for a moment even when matching is quick, so the page can be read (Figma 1985:34235)
        const [found] = await Promise.all([findPotentialMatches(draft, from), new Promise((r) => setTimeout(r, 2500))])
        saveSearchResult(found)
        setState("done")
      } catch (e) {
        console.error("Matching failed", e)
        saveSearchResult(null, "Matching failed")
        setState("failed")
      }
    })()
  }, [ready, run])
  if (!ready) return null
  const published = !!d.submitted
  const n = petLabel(d)
  return (
    // (room at the end for Clue's "Ask Clue", which floats over the bottom right)
    <div className="flex flex-col items-center pt-10 pb-24 text-center" role="status">
      <h1 className="text-[24px] leading-8 font-bold text-[#0b1d66]">
        {published ? "Your report was published!" : "Your report is saved"}
      </h1>
      <Clue state={state === "failed" ? "no-results" : "search"} width={160} alt="Clue is searching" className="mt-12" />
      <h2 className="mt-4 text-[18px] leading-6 font-bold text-[#0b1d66]">
        {state === "failed" ? "Something went wrong" : state === "done" ? "First check is done" : "Searching for potential matches"}
      </h2>
      <p className="mt-1 max-w-[280px] text-[13px] leading-[18px] text-[#514b7a]">
        {state === "failed"
          ? "I couldn’t check the reports just now. This is a technical problem — it doesn’t mean there are no matches. Your report is saved."
          : state === "done"
            ? `I checked the found and spotted animals reported so far against ${n}. I’ll keep checking new reports as they come in.`
            : `I’m checking the found and spotted animals reported so far against ${n}: how they look first, then where and when they were seen.`}
      </p>
      {!published && state !== "failed" && (
        <p className="mt-3 max-w-[280px] text-[13px] leading-[18px] font-semibold text-[#514b7a]">
          It isn’t published yet — you can still publish it on the next page.
        </p>
      )}
      <div className="mt-10 flex w-full flex-col gap-4">
        {state === "failed" ? (
          <>
            <button
              type="button"
              onClick={() => {
                setState("busy")
                setRun(run + 1)
              }}
              className="h-12 w-full cursor-pointer rounded-[24px] bg-[#0b1d66] text-[15px] font-semibold text-white shadow-[0_6px_7px_rgb(16_40_139/0.3)] outline-none hover:bg-[#10288b] focus-visible:shadow-[0_0_0_3px_#765f9a]"
            >
              Try again
            </button>
            <Link
              href={REPORT_PATH}
              onClick={markReportChosen}
              className="grid h-12 w-full place-items-center rounded-[24px] bg-white text-[15px] font-semibold text-[#0b1d66] shadow-[0_4px_6px_rgb(16_40_139/0.07)] outline-none hover:bg-[#f8f7ff] focus-visible:shadow-[0_0_0_3px_#765f9a]"
            >
              Back to my report
            </Link>
          </>
        ) : (
          <>
            {/* one way on: the search itself (its page shows the matches and what to do next) */}
            <Link
              href={SEARCH.workspace}
              className="grid h-12 w-full place-items-center rounded-[24px] bg-[#0b1d66] text-[15px] font-semibold text-white shadow-[0_6px_7px_rgb(16_40_139/0.3)] outline-none hover:bg-[#10288b] focus-visible:shadow-[0_0_0_3px_#765f9a]"
            >
              Go to my search
            </Link>
          </>
        )}
      </div>
    </div>
  )
}

function SearchingAnyScreen() {
  const { d, ready, router } = useOpenSearch(false)
  const [failed, setFailed] = useState(false)
  const [run, setRun] = useState(0)
  const started = useRef(-1)
  useEffect(() => {
    if (!ready || started.current === run) return
    started.current = run
    const draft = getState().draft
    const known = !!(draft.lostPin || field(draft, "lost").v || field(draft, "city").v)
    ;(async () => {
      try {
        const from: LatLng | null = known ? await centerFor(draft) : null
        const found = await findPotentialMatches(draft, from)
        saveSearchResult(found)
        router.replace(inWorkspace(getState().draft) ? SEARCH.workspace : SEARCH.matches)
      } catch (e) {
        console.error("Matching failed", e)
        saveSearchResult(null, "Matching failed")
        setFailed(true)
      }
    })()
  }, [ready, run, router])
  if (!ready) return null
  if (failed)
    return (
      <div className="flex flex-col items-center gap-4 pt-6 text-center">
        <Clue state="no-results" width={130} alt="Clue" className="xl:hidden" />
        <ClueCalm width={180} className="hidden xl:block" />
        <PageTitle title="Something went wrong">
          I couldn’t check the reports just now. This is a technical problem — it doesn’t mean there are no matches. Your report is saved.
        </PageTitle>
        <div className="flex w-full flex-col gap-2 md:w-auto md:flex-row">
          <Button
            variant="green"
            onClick={() => {
              setFailed(false)
              setRun(run + 1)
            }}
          >
            Try again
          </Button>
          <Link href={REPORT_PATH} className={whiteBtn}>
            Back to my report
          </Link>
        </div>
      </div>
    )
  return (
    // computer (≥ 1280 px): Desktop · redis D · L06 (Figma 1243:2912) — the calm Clue, three dots, centred text
    <div className="flex flex-col items-center gap-4 pt-6 text-center xl:gap-0 xl:pt-[103px]" role="status">
      <Clue state="loading" width={140} alt="Clue is searching" className="xl:hidden" />
      <ClueCalm width={256} className="hidden scale-x-100 xl:block" />
      <DotsLoading className="mt-6 hidden xl:flex" />
      <PageTitle
        title="Searching for potential matches..."
        className="xl:mt-4 xl:[&_h1]:text-[35px] xl:[&_h1]:leading-[46px] xl:[&_h1]:tracking-[-0.7px] xl:[&_h1]:text-d-title xl:[&_p]:mx-auto xl:[&_p]:mt-4 xl:[&_p]:max-w-[500px] xl:[&_p]:text-[18px]"
      >
        I’m checking the found and spotted animals reported so far against {petLabel(d)}: how they look first, then where and when they were seen.
      </PageTitle>
      <p className="text-xs text-muted-foreground xl:mt-5 xl:text-[14px] xl:text-d-secondary">
        {d.lostPhoto ? "Comparing photos runs on this device — the first time it can take a few seconds. " : ""}
        {d.submitted ? "" : "Your report isn’t published."}
      </p>
    </div>
  )
}

/* ---------- the list ---------- */

/** Opened from Home (?from=home): "Not my pet" and Back return to Home, not to the search. */
export function useFromHome() {
  return useSyncExternalStore(
    () => () => {},
    () => new URLSearchParams(window.location.search).get("from") === "home",
    () => false
  )
}

export function useDismiss() {
  return (key: string, from: LatLng | null = null) => {
    dismissMatch(key, from)
    toast("Match dismissed.", { label: "Undo", run: () => undoDismiss(key) })
  }
}

/** The matches straight on the page, a thin line between them — no cards or frames around them. */
export function MatchList({ matches, fresh }: { matches: SearchMatch[]; /** show the New tag on these (the workspace decides what's new) */ fresh?: boolean }) {
  return (
    // computer: Desktop / Matches / Result card — two columns of pale lilac cards
    // a phone (Figma M · L07, 2079:15901): one white card per match, 16 px apart, no lines
    <div className="flex flex-col divide-y divide-line border-y border-line max-md:gap-4 max-md:divide-y-0 max-md:border-y-0 xl:grid xl:grid-cols-2 xl:gap-6 xl:divide-y-0 xl:border-y-0">
      {matches.map((m) => (
        <PhoneMatchCard key={`p-${m.key}`} m={m} fresh={fresh} />
      ))}
      {matches.map((m) => (
        <MatchRow key={m.key} m={m} fresh={fresh} />
      ))}
    </div>
  )
}

/** The semantic tags of the phone match card (Figma M · L07): a pale lilac one for what it is, a blue one for New. */
const PHONE_TAG = "flex h-6 shrink-0 items-center rounded-[8px] border px-[9px] text-[12px] leading-[18px] font-semibold whitespace-nowrap text-[#101036]"

/** A phone (Figma M · L07 · Potential matches, 2079:15901): a white card — the photo, the tags and how far, the bookmark
    to save it, the title, when and where, why it's here, then Not my pet (pink) and View details →. */
function PhoneMatchCard({ m, fresh }: { m: SearchMatch; fresh?: boolean }) {
  const s = useBuddy()
  const dismiss = useDismiss()
  const c = candidateFor(s, m.key)
  const gone = unavailable(s, m.key)
  const isNew = m.status === "new" && (fresh ?? !m.viewed)
  const away = awayText(m.km)
  const why = m.relevance.split(" · ").filter(Boolean)
  return (
    <article className="relative flex flex-col gap-3 rounded-[18px] bg-white p-4 shadow-[0_10px_14px_rgb(16_40_139/0.1)] md:hidden">
      <div className="flex gap-3.5 pr-7">
        {c?.photo ? <PetPhoto src={c.photo} size={77} className="rounded-[8px]" /> : <NoPhoto size={77} className="bg-[#e7dffa] text-[#6b637f]" />}
        <div className="flex min-w-0 flex-1 flex-col gap-1.5">
          <span className="flex flex-wrap items-center gap-x-1.5 gap-y-1">
            <span className={cn(PHONE_TAG, "border-[#dfd9fc] bg-[#f8f7ff]")}>{kindLabel(m.card.kind)}</span>
            {isNew && <span className={cn(PHONE_TAG, "border-[#10288b] bg-[#a4b6ff]")}>New</span>}
            {m.status === "contacted" && <span className={cn(PHONE_TAG, "border-[#dfd9fc] bg-[#f8f7ff]")}>Contacted</span>}
            {away && <span className="text-[12px] text-[#514b7a]">{away}</span>}
          </span>
          <b className="text-[15px] leading-5 font-bold text-[#0b1d66]">{m.card.title}</b>
          <span className="text-[12px] leading-4 text-[#514b7a]">
            {fmtWhen(m.card.at)} · {m.card.place}
          </span>
          {!gone && why.length > 0 && (
            <span className="flex gap-1 text-[12.2px] leading-[17px] text-[#0b1d66]">
              <span aria-hidden>✧</span>
              <span className="flex flex-col">
                {why.map((w) => (
                  <span key={w}>{w}</span>
                ))}
              </span>
            </span>
          )}
        </div>
      </div>
      {gone ? (
        <div className="flex flex-col gap-1">
          <b className="text-[14px] text-[#0b1d66]">{gone === "reunited" ? "Pet reunited" : "Report no longer available"}</b>
          <span className="text-[12px] text-[#514b7a]">{gone === "reunited" ? "This animal is back with its family." : "This report has been closed or removed."}</span>
          <button type="button" className="cursor-pointer self-start text-[13.5px] font-bold text-[#d741a6]" onClick={() => removeSaved(m.key)}>
            Remove from saved
          </button>
        </div>
      ) : (
        <>
          <div className="flex items-center justify-between gap-3">
            <button type="button" className="cursor-pointer text-[13.5px] font-bold text-[#d741a6] outline-none focus-visible:underline" onClick={() => dismiss(m.key)}>
              Not my pet
            </button>
            <Link href={SEARCH.match(m.key)} className="flex items-center gap-1.5 text-[13.5px] font-bold text-[#0b1d66] outline-none focus-visible:underline">
              View details <ArrowRightIcon size={16} />
            </Link>
          </div>
          <SaveBookmark m={m} className="absolute top-2.5 right-2.5 size-9 text-[#101036]" />
        </>
      )}
    </article>
  )
}

function MatchRow({ m, fresh }: { m: SearchMatch; fresh?: boolean }) {
  const s = useBuddy()
  const dismiss = useDismiss()
  const c = candidateFor(s, m.key)
  const gone = unavailable(s, m.key)
  const size = 72
  return (
    <article className="flex flex-col gap-2 py-4 max-md:hidden xl:min-h-[296px] xl:gap-0 xl:rounded-[18px] xl:border xl:border-[#e3d9ef] xl:bg-[#faf8fe] xl:p-[19px] xl:pb-[15px]">
      <div className="flex gap-3 xl:gap-5">
        <span className="contents xl:hidden">{c?.photo ? <PetPhoto src={c.photo} size={size} /> : <NoPhoto size={size} />}</span>
        <span className="hidden xl:block">{c?.photo ? <PetPhoto src={c.photo} size={144} className="rounded-[12px]" /> : <DeskNoPhoto size={144} />}</span>
        <div className="flex min-w-0 flex-1 flex-col gap-1 xl:gap-0">
          <span className="hidden text-[14px] leading-[22px] font-bold text-[#43856d] xl:block">
            {[
              kindLabel(m.card.kind),
              m.status === "saved" && "Saved",
              m.status === "contacted" && (m.contact?.outcome === "unsure" ? "Contacted · unsure" : "Contacted · waiting for a reply"),
              m.status === "new" && (fresh ?? !m.viewed) && "New",
            ]
              .filter(Boolean)
              .join(" · ")}
          </span>
          <span className="flex flex-wrap items-center gap-1.5 xl:hidden">
            <Badge variant={kindTag(m.card.kind)} className="text-[11px]">
              {kindLabel(m.card.kind)}
            </Badge>
            {m.status === "saved" && <Badge variant="match" className="text-[11px]">★ Saved</Badge>}
            {m.status === "contacted" && (
              <Badge variant="match" className="text-[11px]">
                ✉ Contacted{m.contact?.outcome === "unsure" ? " · unsure" : " · waiting for a reply"}
              </Badge>
            )}
            {m.status === "new" && (fresh ?? !m.viewed) && <Badge variant="match" className="text-[11px]">New</Badge>}
          </span>
          <b className="text-[15px] leading-[19px] font-extrabold xl:mt-2 xl:text-[20px] xl:leading-[28px] xl:font-bold xl:text-d-title">{m.card.title}</b>
          <span className="text-xs leading-4 text-muted-foreground xl:hidden">
            {fmtWhen(m.card.at)} · {m.card.place}
            {m.km != null ? ` · ${fmtKm(m.km)} away` : ""}
          </span>
          <span className="mt-auto hidden text-[14px] leading-[22px] text-d-secondary xl:block">
            {fmtWhen(m.card.at)}
            <br />
            {m.card.place}
            {m.km != null ? ` · ${fmtKm(m.km)} away` : ""}
          </span>
          {!gone && <span className="text-[12.5px] leading-[17px] text-navy xl:hidden">✧ {m.relevance}</span>}
        </div>
      </div>
      {!gone && <span className="mt-[18px] hidden text-[14px] leading-[22px] text-[#76519e] xl:block">{m.relevance}</span>}
      {gone ? (
        <div className="flex flex-col gap-1">
          <b className="text-sm">{gone === "reunited" ? "Pet reunited" : "Report no longer available"}</b>
          <span className="text-xs text-muted-foreground">
            {gone === "reunited" ? "This animal is back with its family." : "This report has been closed or removed."}
          </span>
          <button type="button" className={cn(textBtn, "self-start text-magenta")} onClick={() => removeSaved(m.key)}>
            Remove from saved
          </button>
        </div>
      ) : (
        <div className="flex flex-wrap gap-x-4 gap-y-1.5 xl:mt-auto xl:grid xl:grid-cols-3 xl:gap-1 xl:pt-[34px] xl:[&>*]:h-10 xl:[&>*]:justify-self-start xl:[&>*]:px-1 xl:[&>*]:text-left xl:[&>*]:text-navy">
          <Link href={SEARCH.match(m.key)} className={cn(textBtn, "inline-flex items-center")}>
            View details
          </Link>
          {m.status === "new" && (
            <button type="button" className={textBtn} onClick={() => saveMatch(m.key)}>
              Save for later
            </button>
          )}
          {m.status === "saved" && (
            <button type="button" className={textBtn} onClick={() => unsaveMatch(m.key)}>
              Unsave
            </button>
          )}
          <button type="button" className={cn(textBtn, "text-muted-foreground")} onClick={() => dismiss(m.key)}>
            Not my pet
          </button>
        </div>
      )}
    </article>
  )
}

/* ---------- computer: Potential matches (Figma D · L07 / L07b, 1871:12026) ----------
   Two columns of result cards: View details (primary), a bookmark in the top right corner to save, and Not my pet
   (secondary) that asks first. "Yes, hide" hides that one report from this search for good (it is never suggested
   again, even after a refresh); other reports stay. Phones and tablets keep their own list. */

/** "0 m away" reads oddly: an animal reported in the very area is "In the same area". */
export const awayText = (km: number | null | undefined) =>
  km == null ? "" : km < 0.1 ? "In the same area" : `${fmtKm(km)} away`

/** Not your pet? · the shared red-accent confirmation (Figma 1865:11977). */
export function HideMatchDialog({ open, onCancel, onConfirm }: { open: boolean; onCancel: () => void; onConfirm: () => void }) {
  useEffect(() => {
    if (!open) return
    const esc = (e: KeyboardEvent) => e.key === "Escape" && onCancel()
    window.addEventListener("keydown", esc)
    return () => window.removeEventListener("keydown", esc)
  }, [open, onCancel])
  if (!open) return null
  return (
    <div className="fixed inset-0 z-[900] grid place-items-center bg-[rgb(77_92_170/0.4)] p-6" role="dialog" aria-modal="true" aria-labelledby="hide-match-title" aria-describedby="hide-match-text">
      <div className="flex w-full max-w-[480px] flex-col gap-5 rounded-[24px] border border-[#9b2e49] bg-white p-8 shadow-[0_24px_60px_rgb(40_40_120/0.22)]">
        <h2 id="hide-match-title" className="text-[24px] leading-8 font-bold text-[#10288b]">
          Not your pet?
        </h2>
        <p id="hide-match-text" className="text-[17px] leading-[26px] text-[#10288b]">
          This animal will be hidden from your search results. Are you sure?
        </p>
        <div className="flex gap-3">
          <button type="button" autoFocus onClick={onCancel} className={cn(deskBtn.secondary, "w-[130px]")}>
            Cancel
          </button>
          <button type="button" onClick={onConfirm} className={cn(deskBtn.destructive, "w-[160px]")}>
            Yes, hide
          </button>
        </div>
      </div>
    </div>
  )
}

/** "Not my pet": on a computer it asks first (HideMatchDialog); on a phone or tablet it hides at once with Undo, as before. */
export function useHideMatch(after?: () => void) {
  const dismiss = useDismiss()
  const [ask, setAsk] = useState<{ key: string; from: LatLng | null } | null>(null)
  const hide = (key: string, from: LatLng | null = null) => {
    if (window.matchMedia("(min-width: 1280px)").matches) setAsk({ key, from })
    else {
      dismiss(key, from)
      after?.()
    }
  }
  const dialog = (
    <HideMatchDialog
      open={!!ask}
      onCancel={() => setAsk(null)}
      onConfirm={() => {
        if (ask) dismissMatch(ask.key, ask.from)
        setAsk(null)
        toast("Hidden from your search results.")
        after?.()
      }}
    />
  )
  return { hide, dialog }
}

/** Save · Bookmark: saves the match for later, or takes it off the saved list. A contacted match stays saved. */
export function SaveBookmark({ m, from = null, className }: { m: SearchMatch; from?: LatLng | null; className?: string }) {
  const saved = m.status === "saved" || m.status === "contacted"
  return (
    <button
      type="button"
      aria-pressed={saved}
      disabled={m.status === "contacted"}
      title={m.status === "contacted" ? "Saved · you contacted the finder" : saved ? "Saved" : "Save"}
      aria-label={saved ? "Saved — remove from saved" : "Save this match"}
      onClick={() => {
        if (m.status === "saved") {
          unsaveMatch(m.key)
          toast("Removed from saved.")
        } else if (m.status === "new") {
          saveMatch(m.key, from)
          toast("Saved.")
        }
      }}
      className={cn(DESK_BOOKMARK, className)}
    >
      <BookmarkIcon filled={saved} />
    </button>
  )
}

function DeskMatchCard({ m, fresh, onHide }: { m: SearchMatch; fresh?: boolean; onHide: (key: string) => void }) {
  const s = useBuddy()
  const c = candidateFor(s, m.key)
  const gone = unavailable(s, m.key)
  const isNew = m.status === "new" && (fresh ?? !m.viewed)
  const tag = [kindLabel(m.card.kind), m.status === "contacted" && "Contacted", isNew && "New"].filter(Boolean).join(" · ")
  const away = awayText(m.km)
  return (
    <article className="relative flex min-h-[296px] flex-col rounded-[18px] border border-[#e3d9ef] bg-[#faf8fe] p-5 pb-[18px] transition-colors hover:border-[#cdbbe6]">
      <div className="flex gap-5 pr-10">
        {c?.photo ? <PetPhoto src={c.photo} size={144} className="rounded-[12px]" /> : <DeskNoPhoto size={144} />}
        <div className="flex min-w-0 flex-1 flex-col">
          <span className={cn("self-start rounded-full px-[9px] text-[12px] leading-6 font-semibold text-white", m.card.kind === "found" ? "bg-[#178244]" : "bg-[#5a6696]")}>{tag}</span>
          <b className="mt-1.5 text-[20px] leading-7 font-bold text-d-title">{m.card.title}</b>
          <span className="mt-auto pt-3 text-[14px] leading-[22px] text-[#514b7a]">{fmtWhen(m.card.at)}</span>
          <span className="text-[14px] leading-[22px] text-[#514b7a]">
            {m.card.place}
            {away ? ` · ${away}` : ""}
          </span>
        </div>
      </div>
      {gone ? (
        <div className="mt-[18px] flex flex-col gap-1">
          <b className="text-[16px] text-d-title">{gone === "reunited" ? "Pet reunited" : "Report no longer available"}</b>
          <span className="text-[14px] leading-[22px] text-[#514b7a]">
            {gone === "reunited" ? "This animal is back with its family." : "This report has been closed or removed."}
          </span>
          <button type="button" className={cn(deskBtn.secondary, "mt-3 h-10 self-start")} onClick={() => removeSaved(m.key)}>
            Remove from saved
          </button>
        </div>
      ) : (
        <>
          <p className="mt-[18px] text-[14px] leading-[22px] text-[#514b7a]">{m.relevance}</p>
          <div className="mt-auto flex gap-4 pt-6">
            <Link href={SEARCH.match(m.key)} className={cn(deskBtn.primary, "h-10 w-[160px]")}>
              View details
            </Link>
            <button type="button" className={cn(deskBtn.secondary, "h-10 w-[160px]")} onClick={() => onHide(m.key)}>
              Not my pet
            </button>
          </div>
          <SaveBookmark m={m} className="absolute top-3 right-3" />
        </>
      )}
    </article>
  )
}

/** The whole Potential matches page on a computer (the guest's list and the one opened from the workspace). */
export function DeskMatches({ matches, fresh, outdated }: { matches: SearchMatch[]; fresh?: boolean; outdated?: boolean }) {
  const s = useBuddy()
  const { hide, dialog } = useHideMatch()
  const n = matches.filter((m) => !unavailable(s, m.key)).length
  return (
    <div className="hidden flex-col xl:flex">
      <BackLink href={SEARCH.workspace} className="text-[14px] leading-[22px] font-normal text-[#10288b]">
        Back to search
      </BackLink>
      <h1 className="mt-[34px] text-[46px] leading-[54px] font-bold text-[#10288b]">Potential matches</h1>
      <p className="mt-8 text-[17px] leading-[26px] text-[#514b7a]">
        {n} potential match{n === 1 ? "" : "es"}
      </p>
      {outdated && (
        <div className="mt-6">
          <Outdated />
        </div>
      )}
      <div className="mt-6 grid grid-cols-2 gap-6">
        {matches.map((m) => (
          <DeskMatchCard key={m.key} m={m} fresh={fresh} onHide={hide} />
        ))}
      </div>
      <section className="mt-14 flex flex-col items-start gap-4">
        <h2 className="text-[24px] leading-8 font-bold text-[#10288b]">Haven’t found your pet?</h2>
        <Link href={SEARCH.workspace} className={cn(deskBtn.secondary, "w-[176px]")}>
          Back to search
        </Link>
      </section>
      {dialog}
      <DeskClueHelp />
    </div>
  )
}

function PublishPrompt({
  title = "Still haven’t found your pet?",
  after,
  bare,
}: {
  title?: string
  /** computer: a second button beside Publish */
  after?: React.ReactNode
  /** computer: only the buttons (Clue has just said it all) */
  bare?: boolean
}) {
  return (
    <section className={cn("flex flex-col gap-2 pt-2 xl:gap-3 xl:pt-3", bare && "xl:pt-0")}>
      <b className={cn("text-[17px] font-extrabold max-md:text-[20px] max-md:leading-7 max-md:font-bold max-md:text-d-title xl:text-[24px] xl:leading-[32px] xl:font-bold xl:text-d-title", bare && "max-md:hidden xl:hidden")}>{title}</b>
      <p className={cn("text-[13.5px] leading-[19px] text-muted-foreground max-md:text-[16px] max-md:leading-6 max-md:text-d-secondary xl:text-[17px] xl:leading-[25px] xl:text-d-secondary", bare && "max-md:hidden xl:hidden")}>Publish your report so more people can help you find your pet.</p>
      {/* phone and computer: Publish and the second button together (the phone stacks them) */}
      <div className="contents max-md:flex max-md:flex-col max-md:gap-3 xl:flex xl:gap-4">
        <Link href={SEARCH.publish} className={cn(navyBtn, "mt-1 xl:mt-0", PHONE_DESK_NAVY)}>
          Publish my report
        </Link>
        {after && <span className="hidden max-md:contents xl:contents">{after}</span>}
      </div>
    </section>
  )
}

export function PotentialMatches() {
  const { s, d, ready, router } = useOpenSearch()
  if (!ready || !d.search) return null
  const x = d.search
  const list = activeMatches(x)
  const dismissed = x.matches.length - list.length
  const n = list.filter((m) => !unavailable(s, m.key)).length
  const published = !!d.submitted
  const ws = inWorkspace(d)
  const said =
    x.error && !x.ranAt
      ? "I couldn’t check for matches because of a technical problem — it doesn’t mean there are none. Please try again."
      : n
        ? `I’ve found ${n} animal${n > 1 ? "s" : ""} that could be your pet. Take a look at the result${n > 1 ? "s" : ""}.`
        : dismissed
          ? "None of the current matches appear to be your pet.\n\nYour report is ready to publish. Publishing it will help more people identify your pet and allow us to notify you about new potential matches."
          : "I haven’t found any potential matches yet.\n\nYour report is ready to publish so more people can help. I’ll also keep checking new reports for potential matches once your report is published."
  const none = !list.length && !(x.error && !x.ranAt)
  const [head, ...more] = said.split("\n\n")
  const rest = more.join("\n\n")
  const desk = list.length > 0 && !(x.error && !x.ranAt)
  return (
    <>
    {desk && <DeskMatches matches={list} outdated={searchOutdated(d)} />}
    {/* computer (≥ 1280 px): with results, the D · L07 page above; no results (L08), the big Clue below */}
    <div className={cn("flex flex-col gap-4 xl:gap-8", desk && "xl:hidden")}>
      <BackLink href={ws ? SEARCH.workspace : REPORT_PATH}>{ws ? `Search for ${d.pet?.trim() || "your pet"}` : "My report"}</BackLink>
      <PageTitle title="Potential matches" className="xl:-mt-2 xl:[&_h1]:text-[46px] xl:[&_h1]:leading-[54px]" />
      {/* computer, no matches (L08): a big Clue on the left, everything else in a column beside him */}
      <div className={cn("contents", none && "xl:grid xl:grid-cols-[minmax(0,410px)_minmax(0,1fr)] xl:items-start")}>
        {none && <ClueCalm width={280} className="hidden xl:mt-[-8px] xl:ml-[70px] xl:block" />}
        {/* phone, no matches: the computer's big Clue, above what he says */}
        {none && <Clue state="no-results" width={150} alt="Clue" className="self-center md:hidden" />}
        <div className={cn("contents", none && "xl:flex xl:flex-col xl:gap-6 xl:pt-[115px]")}>
          <ClueSays
            state={n ? "search" : "no-results"}
            bare={none}
            phoneDesk
            bubbleClassName={none ? "xl:mt-0 xl:max-w-[780px] xl:py-[22px] xl:text-[16px] xl:leading-[24px]" : "xl:max-w-[340px] xl:text-[16px] xl:leading-[24px]"}
          >
            {none ? (
              <>
                <span className="max-md:mb-2 max-md:block max-md:text-[20px] max-md:leading-7 max-md:font-bold max-md:text-d-title xl:mb-2 xl:block xl:text-[20px] xl:leading-[28px] xl:font-bold xl:text-d-title">{head}</span>
                <span className="max-md:hidden xl:hidden">{"\n\n"}</span>
                {rest}
              </>
            ) : (
              said
            )}
          </ClueSays>
          {x.error && !x.ranAt && (
            <Button variant="green" onClick={() => router.push(SEARCH.searching)}>
              Try again
            </Button>
          )}
          {searchOutdated(d) && <Outdated />}
          {list.length > 0 && (
            <MatchList matches={list} />
          )}
          {!published && (
            <PublishPrompt
              bare={none}
              title={n ? "Still haven’t found your pet?" : "Publish your report"}
              after={
                <Link href={SEARCH.workspace} className={cn(whiteBtn, "xl:w-[300px]", PHONE_DESK_GLASS)}>
                  {ws ? "Back to search workspace" : "Continue to search workspace"}
                </Link>
              }
            />
          )}
          <Link
            href={SEARCH.workspace}
            className={cn(
              published ? navyBtn : whiteBtn,
              published ? cn("xl:w-[300px] xl:self-start", PHONE_DESK_NAVY) : "max-md:hidden xl:hidden"
            )}
          >
            {ws ? "Back to search workspace" : "Continue to search workspace"}
          </Link>
          <div className="flex flex-wrap items-center justify-center gap-x-5 gap-y-2 pt-1 max-md:justify-start max-md:gap-x-6 xl:-mt-1 xl:justify-start xl:gap-x-6 xl:pt-0">
            <Link href={REPORT_PATH} className={cn(textBtn, "max-md:text-[15px] xl:w-[200px]")}>
              View & edit report
            </Link>
            <PetIsFoundButton className="h-10 max-md:h-10 max-md:border-0 max-md:bg-transparent max-md:px-0 max-md:text-[15px] max-md:shadow-none max-md:hover:bg-transparent max-md:hover:underline xl:h-10 xl:w-[200px] xl:justify-start xl:bg-transparent xl:px-0 xl:text-[15px] xl:shadow-none xl:hover:bg-transparent xl:hover:underline xl:hover:shadow-none" />
          </div>
          <p className="text-center text-xs text-muted-foreground max-md:text-left max-md:text-[13px] max-md:leading-5 max-md:text-[#77738d] xl:-mt-1 xl:text-left xl:text-[14px] xl:leading-[22px] xl:text-[#77738d]">Clue only suggests animals that could be your pet — you decide whether it’s yours.</p>
        </div>
      </div>
    </div>
    </>
  )
}

/** The report changed after the last search: offer to check again (it never re-runs by itself). */
export function Outdated() {
  const router = useRouter()
  return (
    <div className="flex flex-col gap-2">
      <ClueSays>{"Your report has been updated.\n\nYou can check for potential matches using the updated information."}</ClueSays>
      <Button variant="green" className="self-start" onClick={() => router.push(SEARCH.searching)}>
        Check for matches again
      </Button>
    </div>
  )
}

/* ---------- one match ---------- */

/** computer: the contact form's fields (Figma: lilac fields with a soft rim, 48 high) */
const LABEL_DESK = "flex flex-col gap-1 text-[13px] font-bold xl:gap-2 xl:text-[15px] xl:text-d-title"
const INPUT_DESK =
  "xl:h-12 xl:rounded-[14px] xl:border-[1.5px] xl:border-[#9482b0] xl:bg-[#faf8fe] xl:px-[14.5px] xl:text-[16px] xl:font-normal xl:text-d-title xl:shadow-none xl:placeholder:text-[#6b637f] xl:hover:border-[#765f9a] xl:focus:border-[#7046dc] xl:focus:shadow-[0_0_0_3px_rgb(112_70_220/0.15)] xl:aria-invalid:border-[#a32cf0]"

/** "Contact the finder": Name, Email and Message, all required (marked and explained in the alarm colour). On a match
    page it folds under its own title; on a found report's page (`bare`) it opens under "Is this your pet?", which
    already says what it is for. `send` keeps the message (no server: on this device). Clue fills it (CONTACT_FILL). */
/** A phone (Figma M · L08, 2079:16234): bold navy labels, white fields with a pale lilac line, a full-width navy Send. */
const PHONE_LABEL = "max-md:gap-2 max-md:text-[14px] max-md:font-bold max-md:text-[#0b1d66]"
const PHONE_INPUT =
  "max-md:h-12 max-md:rounded-[16px] max-md:border-[1.5px] max-md:border-[#dfd9fc] max-md:bg-white max-md:px-4 max-md:text-[16px] max-md:font-semibold max-md:text-[#514b7a] max-md:shadow-none"

export function ContactForm({
  kind,
  send,
  scroll,
  bare,
  onSent,
  onCancel,
}: {
  kind: "found" | "spotted"
  send: (msg: ContactDetails) => void
  scroll?: boolean
  bare?: boolean
  onSent: () => void
  /** a "Cancel" beside "Send message" that closes the form (the report's page) */
  onCancel?: () => void
}) {
  const s = useBuddy()
  const ref = useRef<HTMLFormElement>(null)
  // opened by Clue ("contact the finder"): bring the form into view
  useEffect(() => {
    if (scroll) ref.current?.scrollIntoView({ behavior: "smooth", block: "start" })
  }, [scroll])
  const d = s.draft
  const [name, setName] = useState(d.search?.contactName || s.profile?.name || "")
  const [email, setEmail] = useState(field(d, "email").v || s.profile?.email || "")
  const [message, setMessage] = useState(CONTACT_MESSAGE)
  const [tried, setTried] = useState(false)
  const ok = name.trim() && EMAIL.test(email.trim()) && message.trim()
  const who = finderWord(kind)
  // computer: open at first, and it folds like the section above it ("Collapse section"); what's typed stays
  const [open, setOpen] = useState(true)
  // a phone folds too: the heading with its triangle stays, the rest hides (tablet: always open)
  const fold = !open && "max-md:hidden xl:hidden"
  // Clue writes in the name and email the person tells him (and unfolds the form)
  useEffect(() => {
    const fill = (e: Event) => {
      const got = (e as CustomEvent<Partial<ContactDetails>>).detail ?? {}
      setOpen(true)
      if (got.name) setName(got.name)
      if (got.email) setEmail(got.email)
      if (got.message) setMessage(got.message)
    }
    window.addEventListener(CONTACT_FILL, fill)
    return () => window.removeEventListener(CONTACT_FILL, fill)
  }, [])
  return (
    <form
      ref={ref}
      id="contact"
      noValidate
      className="flex flex-col gap-3 scroll-mt-24 border-t border-line pt-5 max-md:gap-4 max-md:border-[#dfd9fc] max-md:pt-6 xl:gap-4 xl:border-t-0 xl:pt-0"
      onSubmit={(e) => {
        e.preventDefault()
        setTried(true)
        if (!ok) return
        send({ name: name.trim(), email: email.trim(), message: message.trim() })
        toast(`Message sent to the ${who}`)
        onSent()
      }}
    >
      {!bare && (
        <div>
          <h2 className="text-section max-md:hidden xl:hidden">Contact {who}</h2>
          <h2 className="md:hidden">
            <button
              type="button"
              aria-expanded={open}
              onClick={() => setOpen(!open)}
              className="flex w-full cursor-pointer items-center justify-between gap-3 text-left text-[18px] leading-6 font-semibold tracking-[-0.44px] text-[#050133] outline-none focus-visible:underline"
            >
              Contact {who}
              <ChevronDown aria-hidden className={cn("size-5 shrink-0 text-[#0b1d66] transition-transform", open && "rotate-180")} strokeWidth={2.2} />
            </button>
          </h2>
          <FoldHead className="hidden xl:flex" open={open} onToggle={() => setOpen(!open)} title={`Contact the ${who}`} />
          <p className={cn("mt-1 text-[13.5px] leading-[19px] text-muted-foreground max-md:mt-2 max-md:text-[14px] max-md:leading-5 max-md:text-[#514b7a] xl:mt-3 xl:mb-1 xl:text-[17px] xl:leading-[26px] xl:text-d-secondary", fold)}>
            Send a message to the person who {kind === "found" ? "found" : "saw"} this animal. You don’t need an account.
          </p>
        </div>
      )}
      {/* computer: name and email side by side */}
      <div className={cn("contents xl:grid xl:grid-cols-2 xl:items-start xl:gap-5", fold)}>
      <label className={cn(LABEL_DESK, PHONE_LABEL)}>
        <span>
          Name <span aria-hidden className="text-magenta max-md:text-[#a32cf0] xl:text-[#a32cf0]">*</span>
        </span>
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          autoComplete="name"
          required
          aria-required
          className={cn(inputCls, INPUT_DESK, PHONE_INPUT)}
          aria-invalid={tried && !name.trim()}
        />
        {tried && !name.trim() && <span className="text-xs font-semibold text-magenta xl:text-[14px] xl:font-normal xl:text-[#a32cf0]">Add your name so the {who} knows who is writing.</span>}
      </label>
      <label className={cn(LABEL_DESK, PHONE_LABEL)}>
        <span>
          Email <span aria-hidden className="text-magenta max-md:text-[#a32cf0] xl:text-[#a32cf0]">*</span>
        </span>
        <input
          required
          aria-required
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          autoComplete="email"
          className={cn(inputCls, INPUT_DESK, PHONE_INPUT)}
          aria-invalid={tried && !EMAIL.test(email.trim())}
        />
        {tried && !EMAIL.test(email.trim()) && <span className="text-xs font-semibold text-magenta xl:text-[14px] xl:font-normal xl:text-[#a32cf0]">Add an email address so we can tell you when they reply.</span>}
      </label>
      </div>
      <label className={cn(LABEL_DESK, PHONE_LABEL, fold)}>
        <span>
          Message <span aria-hidden className="text-magenta max-md:text-[#a32cf0] xl:text-[#a32cf0]">*</span>
        </span>
        <textarea
          required
          aria-required
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          rows={4}
          className={cn(inputCls, "resize-y", INPUT_DESK, "xl:h-[110px] xl:py-3 xl:leading-[24px]", PHONE_INPUT, "max-md:h-[120px] max-md:resize-none max-md:py-3 max-md:leading-6 max-md:font-bold max-md:text-[#0b1d66]")}
          aria-invalid={tried && !message.trim()}
        />
        {tried && !message.trim() && <span className="text-xs font-semibold text-magenta xl:text-[14px] xl:font-normal xl:text-[#a32cf0]">Write a few words to the {who}.</span>}
      </label>
      <p className={cn("text-xs text-muted-foreground max-md:text-[12.5px] max-md:leading-[17px] max-md:text-[#514b7a] xl:text-[14px] xl:leading-[22px] xl:text-[#77738d]", fold)}><span className="text-magenta max-md:text-[#a32cf0] xl:text-[#a32cf0]">*</span> Required. Your email address won’t be shared with the {who}. We’ll notify you when you receive a reply.</p>
      {/* computer: a secondary button — Contact the finder above is the page's main action */}
      <div className={cn("flex flex-wrap items-center gap-3 max-md:flex-col max-md:items-stretch", fold)}>
        <Button
          type="submit"
          className={cn(
            "xl:h-12 xl:w-[240px] xl:self-start xl:rounded-[12px] xl:text-[16px]",
            deskBtn.secondary,
            "max-md:h-12 max-md:w-full max-md:rounded-[24px] max-md:border-0 max-md:bg-[#0b1d66] max-md:text-[15px] max-md:font-semibold max-md:text-white max-md:shadow-[0_6px_7px_rgb(16_40_139/0.3)] max-md:hover:bg-[#13277d]"
          )}
        >
          Send message
        </Button>
        {onCancel && (
          <button type="button" onClick={onCancel} className={deskBtn.tertiary}>
            Cancel
          </button>
        )}
      </div>
    </form>
  )
}

/** Computer: a section's title that folds it — the title and a chevron beside it (down: open, right: folded), and a
    short note under the title ("2 matching details"). */
function FoldHead({ title, note, open, onToggle, className }: { title: string; note?: string; open: boolean; onToggle: () => void; className?: string }) {
  return (
    <div className={cn("flex-col gap-1", className)}>
      <h2>
        <button
          type="button"
          aria-expanded={open}
          onClick={onToggle}
          className="group flex cursor-pointer items-center gap-2 text-left text-[24px] leading-[32px] font-bold text-d-title outline-none focus-visible:rounded-md focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#765f9a]"
        >
          {title}
          <ChevronDown
            size={24}
            aria-hidden
            className={cn("shrink-0 text-d-secondary transition-transform group-hover:text-[#10288b]", !open && "-rotate-90")}
          />
          <span className="sr-only">{open ? " (collapse)" : " (expand)"}</span>
        </button>
      </h2>
      {note && <p className="text-[15px] leading-[22px] text-d-secondary">{note}</p>}
    </div>
  )
}

const NOTE_DESK = "AI-Clue can suggest a match. Only you can tell whether it’s your pet — a vet can confirm it by scanning the microchip."
const NOTE = "Clue can only suggest a match. Only you can tell whether it’s your pet — a vet can confirm it by scanning the microchip."
/** computer: the three actions under a match, in a row (Figma: Desktop / Button / Draft choice, 48 high) */
const DESK_ACT = "xl:h-12 xl:min-w-[272px] xl:rounded-[12px] xl:px-6 xl:text-[16px] xl:font-bold"
const DESK_OUT = "xl:h-12 xl:w-[240px] xl:rounded-[12px] xl:text-[16px] xl:font-bold xl:ring-0"
const DESK_ACT_WHITE = "xl:border xl:border-[#c7cad5] xl:bg-white xl:text-navy xl:shadow-none"

/** One line in "Why…" / "Differences…": a small coloured mark, then the text.
    Teal ✓ = matches (the design system's Match colour) · magenta ≠ = differs · periwinkle ? = not known. */
function Point({ kind, children }: { kind: "yes" | "no" | "unknown"; children: React.ReactNode }) {
  const mark = {
    yes: ["✓", "bg-match-soft text-teal"],
    no: ["≠", "bg-topic-pink text-magenta"],
    unknown: ["?", "bg-tint text-periwinkle-2"],
  }[kind]
  return (
    // computer: the mark is just a coloured sign (green ✓ / ?, magenta ≠), the text quiet violet
    <li className={cn("flex items-start gap-2.5 xl:gap-3 xl:text-[17px] xl:leading-[25px] xl:text-d-secondary", kind === "unknown" ? "text-muted-foreground" : "text-navy")}>
      <span
        className={cn(
          "mt-px grid size-[18px] shrink-0 place-items-center rounded-full text-[11px] leading-none font-extrabold xl:mt-0 xl:block xl:size-auto xl:w-5 xl:bg-transparent xl:text-[17px] xl:leading-[25px] xl:font-bold",
          mark[1],
          kind === "no" ? "xl:text-magenta" : "xl:text-[#43856d]"
        )}
        aria-hidden
      >
        {mark[0]}
      </span>
      <span>{children}</span>
    </li>
  )
}

/** A phone (Figma M · L08 · Match details, 2079:16096): back, the title with what it is and the bookmark, the found
    animal's whole photo (never the owner's own pet — they know it), its facts on a white plate, why it could be the pet
    and what differs on a lilac glass plate, then the owner's two choices. */
function PhoneMatchTop({
  m,
  backHref,
  backText,
  photo,
  facts,
  pet,
  lostPin,
  actions,
}: {
  m: SearchMatch
  backHref: string
  backText: string
  photo: string | null
  facts: [string, string][]
  pet: string
  lostPin: LatLng | null
  actions: React.ReactNode
}) {
  const head = "flex items-center gap-2 text-[16px] leading-6 font-bold tracking-[-0.48px] text-[#101036]"
  const sparkles = (
    // eslint-disable-next-line @next/next/no-img-element -- the design system's AI Sparkles icon
    <img src="/assets/desktop/action-sparkles.svg" alt="" width={24} height={24} className="size-6 shrink-0" />
  )
  return (
    <div className="flex flex-col gap-5 font-(family-name:--font-manrope) md:hidden">
      <div className="flex flex-col gap-3">
        <BackLink href={backHref} className="text-[13px] font-semibold text-[#514b7a]">
          {backText}
        </BackLink>
        <div className="flex items-start gap-2.5">
          <h1 className="min-w-0 flex-1 text-[18px] leading-6 font-semibold tracking-[-0.44px] text-[#050133]">{m.card.title}</h1>
          <span className="mt-px flex h-6 shrink-0 items-center rounded-[8px] border border-[#dfd9fc] bg-[#f8f7ff] px-[9px] text-[12px] leading-[18px] font-semibold text-[#101036]">
            {m.status === "contacted" ? "Contacted" : kindLabel(m.card.kind)}
          </span>
          {m.status !== "contacted" && <SaveBookmark m={m} from={lostPin} className="-mt-1.5 -mr-1.5 size-9 shrink-0 text-[#101036]" />}
        </div>
      </div>
      {photo ? (
        // eslint-disable-next-line @next/next/no-img-element -- report photos, often data: URLs
        <img src={photo} alt="" className="h-auto max-h-[420px] w-full rounded-[18px] object-contain" />
      ) : (
        <NoPhoto size={160} className="aspect-[16/10] h-auto! w-full! rounded-[18px] bg-[#e7dffa] text-[#6b637f]" />
      )}
      <dl className="grid grid-cols-[109px_minmax(0,1fr)] gap-x-3 gap-y-3 rounded-[18px] bg-white px-[22px] py-5 text-[14px] leading-[19px] text-[#0b1d66] shadow-[0_10px_14px_rgb(16_40_139/0.1)]">
        {facts
          .filter(([, v]) => v)
          .map(([k, v]) => (
            <div key={k} className="contents">
              <dt className="font-bold">{k}</dt>
              <dd>{v}</dd>
            </div>
          ))}
      </dl>
      <section className="flex flex-col gap-4 rounded-[18px] border-[1.5px] border-white/80 bg-[linear-gradient(139deg,rgb(255_255_255/0.8)_13%,rgb(255_255_255/0.4)_87%),linear-gradient(#e9e1fc,#e9e1fc)] px-[18px] py-5 shadow-[0_12px_16px_rgb(117_97_206/0.12),inset_0_1px_5px_rgb(255_255_255/0.55)]">
        <h2 className={head}>
          {sparkles}
          {m.fromMap ? "What looks the same" : "Why this could be your pet"}
        </h2>
        {m.fromMap && <p className="-mt-2 text-[13px] leading-[18px] text-[#514b7a]">You opened this report on the map — AI didn’t suggest it as a potential match.</p>}
        <ul className="flex flex-col gap-2.5 text-[14px] leading-[19px]">
          {(m.reasons.length ? m.reasons : [m.fromMap ? "Nothing we could compare matches yet" : `Same kind of animal, reported around where ${pet} went missing`]).map((r) => (
            <Point key={r} kind="yes">
              {r}
            </Point>
          ))}
        </ul>
        {(m.differences.length > 0 || m.unknown.length > 0) && (
          <>
            <h2 className={cn(head, "mt-2")}>
              {sparkles}
              Differences and unknown information
            </h2>
            <ul className="flex flex-col gap-2.5 text-[14px] leading-[19px]">
              {m.differences.map((r) => (
                <Point key={r} kind="no">
                  {r}
                </Point>
              ))}
              {m.unknown.map((r) => (
                <Point key={r} kind="unknown">
                  {r}
                </Point>
              ))}
            </ul>
          </>
        )}
      </section>
      {actions}
    </div>
  )
}

export function MatchDetails({ matchKey, contact: asked = false }: { matchKey: string; contact?: boolean }) {
  const { s, d, ready, router } = useOpenSearch()
  const home = useFromHome()
  const back = home ? "/" : inWorkspace(d) ? SEARCH.workspace : SEARCH.matches
  // computer: "Not my pet" asks first (Figma 1880:12232), then goes back; a phone hides it at once with Undo
  const { hide, dialog: hideDialog } = useHideMatch(() => router.push(back))
  const [contact, setContact] = useState(asked)
  const [why, setWhy] = useState(false)
  // a stored match, or a report opened from the map that AI didn't suggest (compared on the spot)
  const m = matchFor(s, d, matchKey, d.lostPin)
  const stored = !!d.search?.matches.some((x) => x.key === matchKey)
  const seen = !!m?.viewed
  useEffect(() => {
    if (ready && stored && !seen) viewMatch(matchKey)
  }, [ready, stored, seen, matchKey])
  if (!ready) return null
  if (!m || m.status === "dismissed")
    return (
      <div className="flex flex-col gap-4">
        <BackLink href={back}>Back</BackLink>
        <ClueSays state="no-results">This match isn’t in your list any more.</ClueSays>
        <Link href={back} className={navyBtn}>
          {inWorkspace(d) ? "Back to search workspace" : "Potential matches"}
        </Link>
      </div>
    )
  const c = candidateFor(s, m.key)
  const gone = unavailable(s, m.key)
  const who = finderWord(m.card.kind)
  const n = petLabel(d)
  // [label, phone text, computer text]: on a computer the distance reads "In the same area" rather than "0 m"
  const away = awayText(m.km)
  const facts: [string, string, string?][] = [
    ["When", fmtWhen(m.card.at)],
    ["Where", `${m.card.place}${m.km != null ? ` · ${fmtKm(m.km)} from where ${n} went missing` : ""}`, `${m.card.place}${away ? ` · ${away}` : ""}`],
    [
      "Circumstances",
      m.card.kind === "found"
        ? `Found — ${c?.now ? c.now.toLowerCase() : `the ${who} has the animal`}`
        : "Only seen — nobody has the animal; it may still be nearby",
    ],
  ]
  if (c?.description) facts.unshift(["Description", c.description])
  if (c?.collar) facts.push(["Collar", c.collar])
  if (c?.chip) facts.push(["Microchip", c.chip])
  return (
    // computer (≥ 1280 px): Desktop · redis D · L09 (Figma 1243:3466) — the photo and "About this animal" side by side,
    // the comparison on one panel, the actions in a row
    // computer: Figma D · L09 (1880:12182) — "Could this be Max?", only the found animal's photo, its report beside it,
    // the comparison on one panel, Contact (primary) and Not my pet (secondary); Save is the bookmark in the top right
    <div className="flex flex-col gap-4 md:grid md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] md:items-start md:gap-8 xl:relative xl:flex xl:items-stretch xl:gap-0">
      {/* a phone (Figma M · L08 · Match details, 2079:16096) — only the found animal's photo: the owner knows their own pet */}
      <PhoneMatchTop
        m={m}
        backHref={back}
        backText={home ? "Home" : inWorkspace(d) ? `Search for ${d.pet?.trim() || "your pet"}` : "Potential matches"}
        photo={c?.photo ?? null}
        facts={[
          ["Animal", c?.species ?? ""],
          ["Colour", c?.colourText || c?.colour || ""],
          ["Size", c?.size ?? ""],
          ["Where", `${m.card.place}${m.km != null ? ` · ${fmtKm(m.km)} from where ${n} went missing` : ""}`],
          ["When", fmtWhen(m.card.at)],
          ["Now", m.card.kind === "found" ? (c?.now ?? `The ${who} has the animal`) : "Only seen — it may still be nearby"],
          ["Collar", c?.collar ?? ""],
          ["Microchip", c?.chip ?? ""],
        ]}
        pet={n}
        lostPin={d.lostPin ?? null}
        actions={
          !gone && m.status !== "contacted" && !contact ? (
            <div className="flex flex-col gap-3">
              <button
                type="button"
                data-clue-action="contact-form"
                onClick={() => {
                  setContact(true)
                  document.getElementById("contact")?.scrollIntoView({ behavior: "smooth", block: "start" })
                }}
                className="flex h-12 cursor-pointer items-center justify-center rounded-[24px] bg-[#0b1d66] px-5 text-[15px] font-semibold text-white shadow-[0_6px_7px_rgb(16_40_139/0.3)] outline-none focus-visible:shadow-[0_0_0_3px_#765f9a]"
              >
                Looks like my pet — contact {who}
              </button>
              <button
                type="button"
                onClick={() => hide(m.key, d.lostPin)}
                className="flex h-12 cursor-pointer items-center justify-center rounded-[24px] bg-white text-[15px] font-semibold text-[#0b1d66] shadow-[0_4px_6px_rgb(16_40_139/0.07)] outline-none focus-visible:shadow-[0_0_0_3px_#765f9a]"
              >
                Not my pet
              </button>
            </div>
          ) : null
        }
      />
      <div className="flex flex-col gap-4 max-md:hidden xl:contents">
        <BackLink href={back}>{home ? "Home" : inWorkspace(d) ? `Search for ${d.pet?.trim() || "your pet"}` : "Potential matches"}</BackLink>
        {/* computer: the status sits on the photo (below); only "AI-Clue match" stays over the title */}
        {!m.fromMap && <p className="hidden text-[14px] leading-[22px] text-[#514b7a] xl:mt-[30px] xl:block">AI-Clue match</p>}
        <div className="flex flex-wrap items-center gap-1.5 xl:hidden">
          <Badge variant={kindTag(m.card.kind)}>{kindLabel(m.card.kind)}</Badge>
          {!m.fromMap && <Badge variant="ai">✧ AI match</Badge>}
          {m.status === "saved" && <Badge variant="match">★ Saved</Badge>}
          {m.status === "contacted" && <Badge variant="match">✉ Contacted</Badge>}
        </div>
        <PageTitle
          title={
            <>
              <span className="xl:hidden">{m.card.title}</span>
              <span className="hidden xl:inline">Could this be {n}?</span>
            </>
          }
          className="xl:mt-[30px] xl:max-w-[1100px] xl:[&_h1]:text-[38px] xl:[&_h1]:leading-[46px] xl:[&_h1]:text-[#10288b]"
        />
        <div className="contents xl:mt-[30px] xl:grid xl:grid-cols-[350px_minmax(0,1fr)] xl:items-start xl:gap-6">
          <div className="grid grid-cols-2 gap-3 xl:flex xl:flex-col xl:gap-4">
            <figure className="flex flex-col gap-1 xl:flex-col-reverse xl:gap-4">
              <div className="relative">
                {c?.photo ? (
                  <PetPhoto src={c.photo} size={160} className="aspect-square h-auto! w-full! xl:rounded-[20px]" />
                ) : (
                  <>
                    <NoPhoto size={160} className="aspect-square h-auto! w-full! xl:hidden" />
                    <DeskNoPhoto size={400} className="hidden xl:flex xl:rounded-[20px]" />
                  </>
                )}
                {/* computer: the green (found) or grey-blue (spotted) tag on the photo's top left corner */}
                <span
                  className={cn(
                    "absolute top-3 left-3 hidden rounded-full px-[9px] text-[12px] leading-6 font-semibold text-white shadow-[0_2px_6px_rgb(16_40_139/0.18)] xl:inline-block",
                    m.card.kind === "found" ? "bg-[#178244]" : "bg-[#5a6696]"
                  )}
                >
                  {[kindLabel(m.card.kind), m.status === "new" && !seen && "New", m.status === "contacted" && "Contacted"].filter(Boolean).join(" · ")}
                </span>
              </div>
              <figcaption className="text-xs font-semibold text-muted-foreground xl:text-[20px] xl:leading-7 xl:font-bold xl:text-[#10288b]">
                <span className="xl:hidden">This animal</span>
                <span className="hidden xl:inline">{m.card.kind === "found" ? "Found animal" : "Spotted animal"}</span>
              </figcaption>
            </figure>
            {/* computer: only the found animal's photo — the owner's own pet isn't repeated (Figma 1880:12232) */}
            <figure className="flex flex-col gap-1 xl:hidden">
              <PetPhoto src={d.lostPhoto} emoji={speciesEmoji(d.species)} size={160} className="aspect-square h-auto! w-full! xl:rounded-[14px]" />
              <figcaption className="text-xs font-semibold text-muted-foreground xl:text-[14px] xl:leading-[22px] xl:font-normal xl:text-[#77738d]">{d.pet ? d.pet : "Your pet"}</figcaption>
            </figure>
          </div>
          <div className="contents xl:flex xl:flex-col xl:pl-6">
            <h2 className="hidden text-[24px] leading-8 font-bold text-[#10288b] xl:block">{m.card.title}</h2>
            {c?.description && <p className="hidden text-[17px] leading-[26px] text-[#514b7a] xl:mt-4 xl:block">{withoutDemoNote(c.description)}</p>}
            <dl className="grid grid-cols-[104px_minmax(0,1fr)] gap-x-3 gap-y-2.5 text-[14px] leading-[19px] xl:mt-2 xl:grid-cols-1 xl:gap-y-0 xl:text-[17px] xl:leading-[26px]">
              {facts.map(([k, v, desk]) => (
                <div key={k} className={cn("contents", k === "Description" && "xl:hidden")}>
                  <dt className="pt-px text-xs font-semibold text-muted-foreground xl:mt-4 xl:pt-0 xl:text-[14px] xl:leading-[22px] xl:font-bold xl:text-[#10288b]">{k}</dt>
                  <dd className="text-navy xl:mt-2.5 xl:text-[#514b7a]">
                    {desk ? (
                      <>
                        <span className="xl:hidden">{v}</span>
                        <span className="hidden xl:inline">{desk}</span>
                      </>
                    ) : (
                      v
                    )}
                  </dd>
                </div>
              ))}
            </dl>
            {/* computer: the owner's three choices right under the facts, always in view: Contact the finder (primary),
                Save (secondary, the bookmark filled in navy once saved) and Not my pet */}
            {!gone && m.status !== "contacted" && (
              <div className="hidden xl:mt-6 xl:flex xl:flex-wrap xl:items-center xl:gap-x-4 xl:gap-y-3">
                <Button
                  data-clue-action="contact-form"
                  className={cn(deskBtn.primary, "xl:px-7")}
                  onClick={() => {
                    setContact(true)
                    document.getElementById("contact")?.scrollIntoView({ behavior: "smooth", block: "start" })
                  }}
                >
                  Contact the {who}
                </Button>
                <Button
                  variant="secondary"
                  aria-pressed={m.status === "saved"}
                  className="xl:h-12 xl:gap-2 xl:px-5 xl:text-[16px] xl:text-[#10288b]"
                  onClick={() => {
                    if (m.status === "saved") {
                      unsaveMatch(m.key)
                      toast("Removed from saved.")
                    } else {
                      saveMatch(m.key, d.lostPin)
                      toast("Saved.")
                    }
                  }}
                >
                  <BookmarkIcon filled={m.status === "saved"} />
                  {m.status === "saved" ? "Saved" : "Save"}
                </Button>
                <button type="button" className={cn(deskBtn.tertiary, "xl:hover:no-underline")} onClick={() => hide(m.key, d.lostPin)}>
                  Not my pet
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      <div className="flex flex-col gap-4 xl:contents">
        {gone && (
          <div className="flex flex-col gap-1 xl:mt-8">
            <b className="text-magenta">{gone === "reunited" ? "Pet reunited" : "Report no longer available"}</b>
            <span className="text-sm text-muted-foreground">
              {gone === "reunited" ? "This animal is back with its family." : "This report has been closed or removed."}
            </span>
            <button
              type="button"
              className={cn(textBtn, "self-start text-magenta")}
              onClick={() => {
                removeSaved(m.key)
                router.push(back)
              }}
            >
              Remove from saved
            </button>
          </div>
        )}
        {/* computer: once you're writing to the finder (or have), the comparison folds into one line */}
        {(contact || m.status === "contacted") && (
          // a section of its own, like "Contact the finder" below it: its title, how much it holds, and the toggle on the
          // right of the title
          <FoldHead
            className="hidden xl:mt-10 xl:flex"
            open={why}
            onToggle={() => setWhy(!why)}
            title={m.fromMap ? "What looks the same" : `Why this could be ${n}`}
            note={m.reasons.length > 0 ? `${m.reasons.length} matching detail${m.reasons.length > 1 ? "s" : ""}` : undefined}
          />
        )}
        {/* computer: why / differences side by side on one glass panel, Clue's note at its foot */}
        <div
          className={cn(
            "contents max-md:hidden xl:mt-8 xl:grid xl:grid-cols-[minmax(0,1fr)_1px_minmax(0,1fr)] xl:gap-x-4 xl:gap-y-6 xl:rounded-[20px] xl:border xl:border-[#e1d6ef] xl:bg-linear-to-r xl:from-[rgb(248_245_253/0.85)] xl:via-[rgb(238_229_248/0.7)] xl:to-[rgb(249_246_253/0.86)] xl:px-7 xl:pt-7 xl:pb-4 xl:shadow-[0_6px_22px_rgb(117_86_154/0.04)]",
            (contact || m.status === "contacted") && (why ? "xl:mt-4" : "xl:hidden")
          )}
        >
        <section className="flex flex-col gap-2.5 xl:gap-4">
          <h2
            className={cn(
              "text-section xl:text-[24px] xl:leading-[32px] xl:font-bold xl:text-d-title",
              // the section's title is already over the panel
              (contact || m.status === "contacted") && "xl:sr-only"
            )}
          >
            {m.fromMap ? (
              "What looks the same"
            ) : (
              <>
                <span className="xl:hidden">Why this could be your pet</span>
                <span className="hidden xl:inline">Why this could be {n}</span>
              </>
            )}
          </h2>
          {m.fromMap && <p className="-mt-1 text-[13px] leading-[18px] text-muted-foreground xl:text-[15px] xl:leading-[22px]">You opened this report on the map — AI didn’t suggest it as a potential match.</p>}
          <ul className="flex flex-col gap-2 text-[14px] leading-[19px] xl:gap-4">
            {(m.reasons.length ? m.reasons : [m.fromMap ? "Nothing we could compare matches yet" : "Same kind of animal, reported around the right place and time"]).map((r) => (
              <Point key={r} kind="yes">
                {r}
              </Point>
            ))}
          </ul>
        </section>
        <span aria-hidden className="hidden bg-[#d8cce7] xl:block" />
        {(m.differences.length > 0 || m.unknown.length > 0) && (
          <section className="flex flex-col gap-2.5 xl:gap-4">
            <h2 className="text-section xl:text-[22px] xl:leading-[30px] xl:font-bold xl:text-d-title">Differences and unknown information</h2>
            <ul className="flex flex-col gap-2 text-[14px] leading-[19px] xl:gap-4">
              {m.differences.map((r) => (
                <Point key={r} kind="no">
                  {r}
                </Point>
              ))}
              {m.unknown.map((r) => (
                <Point key={r} kind="unknown">
                  {r}
                </Point>
              ))}
            </ul>
          </section>
        )}
        <p className="hidden text-[15px] leading-[23px] text-[#666371] xl:col-span-3 xl:block xl:pt-2">{NOTE_DESK}</p>
        </div>

        {/* phone: the choices under the comparison (a computer has them under the animal's facts, above) */}
        {!gone && m.status !== "contacted" && (
          <div className="flex flex-col gap-2 max-md:hidden xl:hidden">
            <Button
              data-clue-action="contact-form"
              className={cn(deskBtn.primary, "xl:w-[233px]")}
              onClick={() => {
                setContact(true)
                // already open: bring it into view
                document.getElementById("contact")?.scrollIntoView({ behavior: "smooth", block: "start" })
              }}
            >
              <span className="xl:hidden">Looks like my pet — contact {who}</span>
              <span className="hidden xl:inline">Contact the {who}</span>
            </Button>
            {m.status === "saved" ? (
              <Button variant="outline" className={cn(DESK_ACT, DESK_ACT_WHITE, "xl:hidden")} onClick={() => unsaveMatch(m.key)}>
                Saved for later ✓ · Unsave
              </Button>
            ) : (
              <Button
                variant="outline"
                className={cn(DESK_ACT, DESK_ACT_WHITE, "xl:hidden")}
                onClick={() => {
                  saveMatch(m.key, d.lostPin)
                  toast("Saved for later")
                }}
              >
                I’m not sure — save for later
              </Button>
            )}
            <button
              type="button"
              className={cn(textBtn, "self-center py-2 text-muted-foreground", deskBtn.tertiary, "xl:self-auto xl:py-0 xl:hover:no-underline")}
              onClick={() => hide(m.key, d.lostPin)}
            >
              Not my pet
            </button>
          </div>
        )}
        {hideDialog}
        {contact && m.status !== "contacted" && (
          <div className="contents xl:mt-8 xl:block">
            {/* it opens just now (the button, or Clue): bring it into view — the button's own scroll finds nothing yet */}
            <ContactForm kind={m.card.kind} send={(msg) => contactFinder(m.key, msg)} scroll onSent={() => setContact(false)} />
          </div>
        )}
        {m.status === "contacted" && m.contact && (
          <div className="contents xl:mt-8 xl:block">
            <Contacted m={m} published={!!d.submitted} />
          </div>
        )}
        <p className="text-xs text-muted-foreground max-md:text-[12.5px] max-md:leading-4 max-md:text-[#514b7a] xl:hidden">{NOTE}</p>
        <p className="hidden text-[12px] leading-[18px] text-d-secondary xl:mt-6 xl:block">Demo report · Synthetic test data. No real animal incident or contact.</p>
      </div>
    </div>
  )
}

/** After the message: the search goes on until the owner says how it went. */
function Contacted({ m, published }: { m: SearchMatch; published: boolean }) {
  const router = useRouter()
  const home = useFromHome()
  const dismiss = useDismiss()
  const [found, setFound] = useState(false)
  const o = m.contact!.outcome
  const opt = (on: boolean) => cn("h-11", on && "bg-tint ring-2 ring-navy/20")
  return (
    // computer (Figma D · L10): your message as a navy bubble on the right; the outcome buttons in a row
    <section className="flex flex-col gap-3 border-t border-line pt-5 xl:gap-4 xl:border-t-0 xl:pt-0">
      <div className="xl:flex xl:flex-col">
        <b className="text-sm text-teal xl:text-[26px] xl:leading-[36px] xl:font-bold xl:text-d-title">
          <span className="xl:hidden">✉ Message sent · {fmtWhen(m.contact!.at)}</span>
          <span className="hidden xl:inline">Conversation with the {finderWord(m.card.kind)}</span>
        </b>
        <span className="hidden text-[15px] leading-[22px] text-[#77738d] xl:mt-1 xl:block">Conversation started · {fmtWhen(m.contact!.at)}</span>
        <p className="mt-2 border-l-[3px] border-teal/40 pl-3 text-[14px] leading-[19px] text-navy italic xl:relative xl:mt-6 xl:ml-auto xl:max-w-[620px] xl:rounded-[20px] xl:rounded-br-md xl:border-l-0 xl:bg-navy xl:px-5 xl:py-4 xl:text-[17px] xl:leading-[26px] xl:text-white xl:not-italic">
          <span className="hidden pb-1 text-[13px] leading-[18px] font-bold text-white/80 xl:block">You</span>
          <span className="xl:hidden">“</span>
          {m.contact!.message}
          <span className="xl:hidden">”</span>
        </p>
        <p className="mt-1 text-xs text-muted-foreground xl:mt-6 xl:text-[15px] xl:leading-[22px] xl:text-[#77738d]">
          We’ll notify you at {m.contact!.email} when you receive a reply. Your search continues meanwhile.
        </p>
      </div>
      <h2 className="text-section xl:mt-4 xl:text-[20px] xl:leading-[28px] xl:font-bold xl:text-d-title">
        <span className="xl:hidden">How did it go?</span>
        <span className="hidden xl:inline">Once you’ve confirmed whether it’s your pet</span>
      </h2>
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 xl:flex xl:flex-wrap xl:gap-4">
        <Button className={cn("h-11", DESK_OUT, "xl:bg-[#23875a] xl:hover:bg-[#1c7a4f] xl:hover:shadow-none")} onClick={() => setFound(true)}>
          Pet reunited
        </Button>
        <Button
          variant="outline"
          className={cn("h-11", DESK_OUT, DESK_ACT_WHITE)}
          onClick={() => {
            dismiss(m.key)
            router.push(home ? "/" : inWorkspace(getState().draft) ? SEARCH.workspace : SEARCH.matches)
          }}
        >
          Not my pet
        </Button>
        <Button variant="outline" className={cn(opt(o === "waiting"), DESK_OUT, DESK_ACT_WHITE, "xl:hidden")} onClick={() => setOutcome(m.key, "waiting")}>
          Waiting for a reply
        </Button>
        <Button variant="outline" className={cn(opt(o === "unsure"), DESK_OUT, DESK_ACT_WHITE, "xl:hidden")} onClick={() => setOutcome(m.key, "unsure")}>
          Still unsure
        </Button>
      </div>
      {/* computer (Figma L10): only Pet reunited and Not my pet, then a link to publish while the report is private */}
      {!published && (
        <Link href={SEARCH.publish} className="hidden self-start text-[14px] leading-[22px] font-bold text-navy underline underline-offset-4 xl:mt-2 xl:block">
          Publish your report so more people can help →
        </Link>
      )}
      {!published && o === "waiting" && (
        <p className="text-xs text-muted-foreground xl:hidden">
          While you wait, you can{" "}
          <Link href={SEARCH.publish} className="font-bold text-navy underline">
            publish your report
          </Link>{" "}
          so more people can help.
        </p>
      )}
      <CompleteDialog open={found} onClose={() => setFound(false)} viaMatch={m.key} />
    </section>
  )
}

/* ---------- publish ---------- */

export function PublishReport() {
  const phone = usePhone()
  return (
    // every way back to the report from here (Review & edit, the back link, Continue without publishing) opens this
    // report itself, not "continue one of your reports or start a new one?"
    <div
      className="contents"
      onClickCapture={(e) => {
        const a = (e.target as HTMLElement).closest("a")
        if (a && new URL(a.href).pathname === REPORT_PATH) markReportChosen()
      }}
    >
      {phone ? <PhonePublish /> : <PublishAnyScreen />}
    </div>
  )
}

function PublishAnyScreen() {
  const { s, d, ready, router } = useOpenSearch(false)
  const known = field(d, "email").v || s.profile?.email || ""
  const [email, setEmail] = useState("")
  const [agree, setAgree] = useState(false)
  // computer (Figma L11): match emails are a separate, optional choice — on by default, as in the design
  const [alerts, setAlerts] = useState(true)
  const [tried, setTried] = useState(false)
  useEffect(() => {
    if (ready && d.submitted) router.replace(SEARCH.workspace)
  }, [ready, d.submitted, router])
  if (!ready || d.submitted) return null
  const value = email || known
  const emailOk = EMAIL.test(value.trim())
  const n = petLabel(d)
  const sp = (field(d, "species").v || d.species || "pet").toLowerCase()
  const name = d.pet || "your pet"
  const desk = () => window.matchMedia("(min-width: 1280px)").matches
  return (
    // computer (≥ 1280 px): Desktop · L11 (Figma 1692:4172) — the report summary on the left; what becomes public and the
    // consent first, the optional match emails after, then Publish (Primary) and Continue without publishing (Secondary)
    // (Figma 1692:4172: the back link 31 px under the header, then 24 px between the title, its line and the form)
    <div className="flex flex-col gap-4 xl:-mt-[9px] xl:gap-6">
      <BackLink href={d.search ? SEARCH.matches : REPORT_PATH}>{d.search ? "Potential matches" : "My report"}</BackLink>
      <PageTitle title="Publish your report" className="xl:[&_h1]:text-[36px] xl:[&_h1]:leading-[45px] xl:[&_h1]:font-bold xl:[&_h1]:tracking-normal xl:[&_h1]:text-[#10288b] xl:[&>p]:mt-6 xl:[&>p]:text-[17px] xl:[&>p]:leading-[26px] xl:[&>p]:tracking-normal xl:[&>p]:text-[#514b7a]">
        <span className="xl:hidden">Your report goes on the buddy search map, so people who find or see {n} can recognise it.</span>
        <span className="hidden xl:inline">Help people recognise {cap(n)} and contact you through buddy.</span>
      </PageTitle>
      <div className="contents xl:grid xl:grid-cols-[300px_minmax(0,780px)] xl:items-start xl:gap-12">
      <DeskReportSummary
        title={`Your report${d.pet ? `: ${d.pet}` : ""}`}
        lines={[
          // the same facts as the report card on the report screen
          // (Figma L11: the breed when known, else the animal; size; colour — then where it was last seen)
          [field(d, "breed").v.trim() || field(d, "species").v, field(d, "size").v, field(d, "colour").v].filter((v) => v && v !== "Not sure").join(" · "),
          (field(d, "lost").v || field(d, "city").v) ? `Last seen ${[field(d, "lost").v, field(d, "city").v].filter(Boolean).join(", ")}` : "",
        ]}
        photo={d.lostPhoto}
      />
      <article className="flex items-center gap-3 rounded-[22px] bg-lost-soft p-3.5 xl:hidden">
        <PetPhoto src={d.lostPhoto} emoji={speciesEmoji(sp)} size={72} className={d.lostPhoto ? undefined : "bg-transparent"} />
        <div className="flex min-w-0 flex-1 flex-col gap-0.5 text-xs text-muted-foreground">
          <Badge variant="lost" className="text-[11px]">Lost {sp}</Badge>
          <b className="text-base font-extrabold text-navy">{cap(n)}</b>
          {field(d, "time").v && <span>📅 {field(d, "time").v}</span>}
          <span>📍 {[field(d, "lost").v, field(d, "city").v].filter(Boolean).join(", ") || "Place not set"}</span>
        </div>
        <Link href={REPORT_PATH} className="shrink-0 self-start text-xs font-bold underline">
          Review & edit
        </Link>
      </article>
      <form
        className="flex flex-col gap-3 xl:gap-5"
        noValidate
        onSubmit={(e) => {
          e.preventDefault()
          setTried(true)
          if (desk()) {
            // computer: only the consent is required; an email is needed only for the optional match emails
            const typed = value.trim()
            if (!agree || (alerts && !emailOk) || (typed && !emailOk)) return
            publishSearch(emailOk ? typed : "", alerts && emailOk)
          } else {
            if (!emailOk || !agree) return
            publishSearch(value.trim())
          }
          toast("Your report is published")
          router.replace(SEARCH.workspace)
        }}
      >
        <h2 className="hidden xl:block xl:text-[20px] xl:leading-[29px] xl:font-bold xl:text-[#10288b]">What will be public</h2>
        <p className="hidden xl:block xl:max-w-[760px] xl:text-[17px] xl:leading-[26px] xl:text-[#514b7a]">
          {cap(name)}’s photo, description and the approximate area where {name} went missing. Your email and home address stay private.
        </p>
        {/* computer: the consent comes first; the phone keeps its order (email, then the tick) */}
        <label className="hidden cursor-pointer items-start gap-3.5 py-3 text-[16px] leading-[24px] text-[#514b7a] xl:flex">
          <input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} className={DESK_CHECK} aria-describedby={tried && !agree ? "publish-agree-error" : undefined} />
          <span>I agree to publish this report on the buddy search map.</span>
        </label>
        {tried && !agree && (
          <span id="publish-agree-error" className="hidden xl:-mt-4 xl:block xl:text-[14px] xl:font-semibold xl:text-[#9b2e49]">
            Tick the box to publish.
          </span>
        )}
        <h2 className="hidden xl:block xl:text-[20px] xl:leading-[29px] xl:font-bold xl:text-[#10288b]">Email notifications · Optional</h2>
        {!known && (
          <div className="xl:hidden">
            <ClueSays>To publish your report and receive notifications about potential matches, please add your email address. No account needed.</ClueSays>
          </div>
        )}
        <label className="flex flex-col gap-1 text-[13px] font-bold xl:gap-5 xl:text-[14px] xl:leading-[23px] xl:font-normal xl:text-[#514b7a]">
          <span className="xl:hidden">Email</span>
          <span className="hidden xl:inline">You can publish without email alerts.</span>
          <input
            type="email"
            value={value}
            onChange={(e) => setEmail(e.target.value)}
            autoComplete="email"
            placeholder="you@example.com"
            aria-label="Email"
            className={cn(inputCls, INPUT_DESK, "xl:h-12 xl:w-[560px] xl:max-w-full xl:rounded-[14px] xl:border-[1.5px] xl:border-[#9482b0] xl:bg-[#faf8fe] xl:px-4 xl:text-[16px] xl:text-d-title")}
            aria-invalid={tried && !emailOk && (!!value.trim() || alerts)}
          />
          <span className="text-xs font-normal text-muted-foreground xl:hidden">Only for notifications about your search. It isn’t shown on the map or to finders.</span>
          {tried && !emailOk && (
            <span className="text-xs font-semibold text-magenta xl:hidden">Add a valid email address.</span>
          )}
          {tried && !emailOk && (!!value.trim() || alerts) && (
            <span className="hidden xl:-mt-3 xl:block xl:text-[14px] xl:font-semibold xl:text-[#9b2e49]">
              {value.trim() ? "Add a valid email address." : "Add your email, or untick the match emails."}
            </span>
          )}
        </label>
        <label className="hidden cursor-pointer items-start gap-3.5 py-3 text-[16px] leading-[24px] text-[#514b7a] xl:flex">
          <input type="checkbox" checked={alerts} onChange={(e) => setAlerts(e.target.checked)} className={DESK_CHECK} />
          <span>Email me when there are new potential matches.</span>
        </label>
        <label className="flex cursor-pointer items-start gap-2.5 rounded-[16px] bg-white/80 p-3 text-[13.5px] leading-[19px] shadow-soft xl:hidden">
          <input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} className="mt-0.5 size-4 shrink-0 accent-navy" />
          <span>
            I agree to publish this report on the buddy search map and to get emails about potential matches. My email and home stay private; people contact me through buddy.
          </span>
        </label>
        {tried && !agree && <span className="-mt-1 text-xs font-semibold text-magenta xl:hidden">Tick the box to publish.</span>}
        <div className="contents xl:flex xl:gap-4">
          {/* computer (Figma S03): Disabled until the consent is ticked */}
          <Button
            type="submit"
            aria-disabled={!agree}
            className={cn(deskBtn.primary, "xl:w-[280px] xl:aria-disabled:cursor-not-allowed")}
          >
            Publish my report
          </Button>
          <Link href={d.search ? SEARCH.workspace : REPORT_PATH} className={cn(whiteBtn, deskBtn.secondary, "xl:w-[280px]")}>
            Continue without publishing
          </Link>
        </div>
        {/* Figma says "edit or unpublish"; buddy has no Unpublish yet, so only what exists is promised */}
        <p className="hidden xl:block xl:text-[14px] xl:leading-[23px] xl:text-[#514b7a]">You can edit your report later.</p>
      </form>
      </div>
    </div>
  )
}

/** Phone (Figma M · Publish, 1984:33258): the report as a small card (photo, name, Lost, when and where, Review & edit),
    a line, then the owner's details as the report form's rows — Email and Name required, Phone and Home location
    optional — the consent on its own card, Publish my report and Continue without publishing. */
function PhonePublish() {
  const { s, d, ready, router } = useOpenSearch(false)
  const member = s.profile
  const [email, setEmail] = useState<string | null>(null)
  const [owner, setOwner] = useState<string | null>(null)
  const [phoneNo, setPhoneNo] = useState<string | null>(null)
  const [home, setHome] = useState<string | null>(null)
  const [agree, setAgree] = useState(false)
  const [tried, setTried] = useState(false)
  // published here: on to "Your report was published!" — not to the search, as for a report published before
  const justPublished = useRef(false)
  useEffect(() => {
    if (ready && d.submitted && !justPublished.current) router.replace(SEARCH.workspace)
  }, [ready, d.submitted, router])
  if (!ready || d.submitted) return null
  // what's typed here, else what the report or the account already has
  const v = {
    email: email ?? (field(d, "email").v || member?.email || ""),
    owner: owner ?? (d.owner || member?.name || ""),
    phone: phoneNo ?? (field(d, "contact").v || member?.phone || ""),
    home: home ?? field(d, "home").v,
  }
  const emailOk = EMAIL.test(v.email.trim())
  const ownerOk = !!v.owner.trim()
  const n = petLabel(d)
  const title = d.pet?.trim() || cap(n)
  const when = field(d, "time").v
  const where = [field(d, "lost").v, field(d, "city").v].filter(Boolean).join(", ")
  const rows: {
    k: keyof typeof v
    label: string
    req?: boolean
    hint: string
    type?: string
    auto?: string
    set: (x: string) => void
    error?: string
  }[] = [
    { k: "email", label: "Email", req: true, hint: "For publishing and match alerts", type: "email", auto: "email", set: setEmail, error: tried && !emailOk ? (v.email.trim() ? "Add a valid email address." : "Add your email.") : "" },
    { k: "owner", label: "Name", req: true, hint: "Pet owner name", auto: "name", set: setOwner, error: tried && !ownerOk ? "Add your name." : "" },
    { k: "phone", label: "Phone", hint: "Optional · shown only to finders", type: "tel", auto: "tel", set: setPhoneNo },
    { k: "home", label: "Home location", hint: "Optional · kept private", auto: "street-address", set: setHome },
  ]
  return (
    <div className="flex flex-col">
      <BackLink href={d.search ? SEARCH.matches : REPORT_PATH} className="text-[#a5a1be]">
        {d.search ? "Potential matches" : "My report"}
      </BackLink>
      <h1 className="mt-3 text-[18px] leading-7 font-semibold tracking-[-0.44px] text-[#050133]">Publish your report</h1>
      <p className="mt-1 text-[14px] leading-[20px] text-[#514b7a]">
        Your report goes on the buddy search map, so people who find or see {n} can recognise it.
      </p>

      <article className="mt-5 flex items-center gap-4 rounded-[18px] bg-[#f8f7ff] p-4 shadow-[0_10px_14px_rgb(16_40_139/0.1)]">
        {d.lostPhoto ? (
          // eslint-disable-next-line @next/next/no-img-element -- the owner's own photo (a data URL or the profile photo)
          <img src={d.lostPhoto} alt="" className="size-[72px] shrink-0 rounded-[14px] object-cover" />
        ) : (
          <ReportThumb photo={null} any size={72} className="size-[72px] shrink-0 rounded-[14px] bg-[#f1ebfc] [&_img]:size-9" />
        )}
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <div className="flex items-start gap-2">
            <b className="min-w-0 truncate text-[18px] leading-7 font-bold text-[#0b1d66]">{title}</b>
            <StatusTag status="lost" compact className="mt-0.5">
              Lost
            </StatusTag>
            <Link
              href={REPORT_PATH}
              className="mt-1 ml-auto shrink-0 text-[12.5px] leading-5 font-bold text-[#0b1d66] underline underline-offset-2"
            >
              Review & edit
            </Link>
          </div>
          {when && <span className="text-[13px] leading-[18px] text-[#514b7a]">{when}</span>}
          <span className="text-[13px] leading-[18px] text-[#514b7a]">{where || "Place not set"}</span>
        </div>
      </article>

      {/* a line between the report and the owner's details: two sections */}
      <div aria-hidden className="mt-6 h-px bg-[#dfd9fc]" />

      <form
        noValidate
        className="mt-6 flex flex-col"
        onSubmit={(e) => {
          e.preventDefault()
          setTried(true)
          if (!emailOk || !ownerOk || !agree) return
          update((x) => {
            x.draft.owner = v.owner.trim()
            for (const [k, val] of [["contact", v.phone], ["home", v.home]] as const) {
              const f = field(x.draft, k)
              if (val.trim() && f.v !== val.trim()) Object.assign(f, { v: val.trim(), s: "ok" })
            }
          })
          justPublished.current = true
          publishSearch(v.email.trim())
          router.replace(SEARCH.searching)
        }}
      >
        <h2 className="text-[18px] leading-[26px] font-medium tracking-[-0.44px] text-[#050133]">
          {member ? "Check your contact details" : "Since you don’t have an account, fill in your data now"}
        </h2>
        <p className="mt-1.5 text-[14px] leading-[20px] text-[#514b7a]">
          So we can contact you and you can check on updates on {n}.
        </p>
        <div className="mt-5 flex flex-col gap-4">
          {rows.map((r) => (
            <div key={r.k} className="grid grid-cols-[104px_minmax(0,1fr)] items-start gap-x-2.5">
              <label htmlFor={`publish-${r.k}`} className="pt-[10px] text-[12.5px] leading-[18px] font-bold text-[#514b7a]">
                {r.label}
                {r.req && <span className="ml-1.5 text-[#8120bd]">*</span>}
              </label>
              <div className="flex min-w-0 flex-col gap-1">
                <input
                  id={`publish-${r.k}`}
                  type={r.type ?? "text"}
                  value={v[r.k]}
                  onChange={(e) => r.set(e.target.value)}
                  autoComplete={r.auto}
                  placeholder={r.hint}
                  required={r.req}
                  aria-invalid={!!r.error || undefined}
                  aria-describedby={r.error ? `publish-${r.k}-error` : undefined}
                  className="h-[38px] w-full rounded-[14px] border border-[#dfd9fc] bg-white px-3 text-[14.5px] font-semibold text-[#0b1d66] outline-none placeholder:text-[12px] placeholder:font-normal placeholder:text-[#6b637f] focus:border-[#0b1d66] aria-invalid:border-[#8120bd]"
                />
                {r.error && (
                  <span id={`publish-${r.k}-error`} className="text-[12px] font-semibold text-[#8120bd]">
                    {r.error}
                  </span>
                )}
              </div>
            </div>
          ))}
        </div>
        <label className="mt-8 flex cursor-pointer items-start gap-3 rounded-[18px] bg-white px-4 py-3.5 text-[13.2px] leading-[19px] text-[#0b1d66] shadow-[0_10px_14px_rgb(16_40_139/0.1)]">
          <input
            type="checkbox"
            checked={agree}
            onChange={(e) => setAgree(e.target.checked)}
            aria-describedby={tried && !agree ? "publish-agree-error" : undefined}
            className="mt-0.5 size-4 shrink-0 cursor-pointer rounded-[3px] accent-[#0b1d66]"
          />
          <span>
            I agree to publish this report on the buddy search map and to get emails about potential matches. My email
            and home stay private; people contact me through buddy.
          </span>
        </label>
        {tried && !agree && (
          <span id="publish-agree-error" className="mt-2 text-[12px] font-semibold text-[#8120bd]">
            Tick the box to publish.
          </span>
        )}
        <button
          type="submit"
          className="mt-6 h-12 w-full cursor-pointer rounded-[24px] bg-[#0b1d66] text-[15px] font-semibold text-white shadow-[0_6px_7px_rgb(16_40_139/0.3)] outline-none hover:bg-[#10288b] focus-visible:shadow-[0_0_0_3px_#765f9a]"
        >
          Publish my report
        </button>
        {/* room under the last button for Clue's "Ask Clue", which floats over the page's bottom right; the report stays
            unpublished and Clue searches anyway (Figma 1985:34235, "you can still publish it on the next page") */}
        <Link
          href={SEARCH.searching}
          className="mt-4 mb-24 grid h-12 w-full place-items-center rounded-[24px] bg-white text-[15px] font-semibold text-[#0b1d66] shadow-[0_4px_6px_rgb(16_40_139/0.07)] outline-none hover:bg-[#f8f7ff] focus-visible:shadow-[0_0_0_3px_#765f9a]"
        >
          Continue without publishing
        </Link>
      </form>
    </div>
  )
}

/** computer: a 22 px DS checkbox — navy when ticked, a lilac outline when not, the keyboard focus ring. */
const DESK_CHECK =
  "mt-px size-[22px] shrink-0 cursor-pointer rounded-[5px] accent-[#10288b] focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-[#765f9a]"

/** computer: Desktop / Lost flow / Report summary status (Figma 1454:627) — Unpublished lilac (hover darkens it):
    the report's own photo or the empty-pet icon, the status tag, a line or two and Edit (back to the report). */
function DeskReportSummary({ title, lines, photo }: { title: string; lines: string[]; photo?: string | null }) {
  const router = useRouter()
  return (
    <section className="hidden min-h-[230px] flex-col rounded-[24px] border border-[#c89ae9] bg-[#e7ccfa] p-[23px] transition-colors hover:bg-[#dcb8f6] xl:flex">
      <div className="flex items-center gap-4">
        <ReportThumb photo={photo} />
        <b className="text-[22px] leading-[30px] font-bold text-[#653097]">{title}</b>
      </div>
      <StatusTag status="unpublished" className="mt-3.5">
        Unpublished
      </StatusTag>
      <p className="mt-4 text-[13px] leading-[18px] text-[#514b7a]">
        {lines.filter(Boolean).map((l) => (
          <span key={l} className="block">
            {l}
          </span>
        ))}
      </p>
      <button
        type="button"
        onClick={() => openReportEditor() || router.push(REPORT_PATH)}
        className={cn(DESK_LINK, "mt-auto pt-4 text-[15px] leading-[24px]")}
      >
        <DeskPencil />
        Edit
      </button>
    </section>
  )
}

/* ---------- success ---------- */

/** Phone: the navy Primary at its own width, not across the page (Figma 2079:22653) */
const WELCOME_PRIMARY =
  "max-md:h-12 max-md:w-auto max-md:rounded-[24px] max-md:bg-[#0b1d66] max-md:px-6 max-md:text-[15px] max-md:font-semibold max-md:text-white max-md:shadow-[0_6px_7px_rgb(16_40_139/0.3)] max-md:hover:bg-[#10288b]"

export function WelcomeHome() {
  const ready = useHydrated()
  const router = useRouter()
  const member = !!useBuddy().profile
  useEffect(() => void (ending = false), [])
  if (!ready) return null
  const info = welcomeInfo()
  const name = info?.name?.trim()
  const done = () => clearWelcome()
  return (
    // computer (≥ 1280 px): Desktop · redis D · L15 / L15b (Figma 1243:6336, 1243:7680) — Clue with heart eyes and his
    // speech side by side; for a guest, the account invitation on a glass card under them
    // phone: the profile pages' look — Manrope, a 24 px title, grey-violet text, buttons of their own size (Figma 2079:22653)
    <div className="flex flex-col items-center gap-4 pt-6 text-center max-md:gap-5 max-md:pt-4 max-md:font-(family-name:--font-manrope) xl:gap-7 xl:pt-9">
      <Clue state="success" width={160} alt="Clue is happy" className="max-md:w-[120px]! xl:hidden" />
      <PageTitle
        title={name ? `Welcome home, ${name}!` : "We’re so glad your pet is back home!"}
        className="xl:hidden [&>h1]:max-md:text-[24px] [&>h1]:max-md:leading-[30px] [&>h1]:max-md:font-bold [&>h1]:max-md:tracking-[-0.44px] [&>h1]:max-md:text-[#050133] [&>p]:max-md:text-[15px] [&>p]:max-md:leading-[23px] [&>p]:max-md:text-[#514b7a]"
      >
        Your search is complete{info?.archived ? " and the report is in your archive" : ""}.
        {info?.published ? " Your lost pet report has been removed from the map, and match notifications have been stopped." : ""}
      </PageTitle>
      <div className={cn("hidden items-center justify-center gap-6 text-left xl:flex", member && "xl:mt-[52px]")}>
        <Image src="/assets/desktop/clue-hearts.png" alt="Clue is happy" width={160} height={160} priority className="size-40 shrink-0" />
        <div className="relative flex min-h-[182px] w-[560px] flex-col justify-center gap-2 py-6 pr-8 pl-12">
          {/* eslint-disable-next-line @next/next/no-img-element -- the speech shape */}
          <img src="/assets/desktop/welcome-speech.svg" alt="" aria-hidden className="absolute inset-0 size-full" />
          {/* (Figma L15 / L15b: Heading 2 28/36; the pet is home, the report closed and off the map, no more match emails) */}
          <h1 className="relative text-[28px] leading-[36px] font-bold text-[#a133e5]">{name ? `Welcome home, ${name}!` : "We’re so glad your pet is back home!"}</h1>
          <p className="relative text-[17px] leading-[26px] text-[#514b7a]">
            {name ? `${name} is back home.` : "Your pet is back home."} Your report is now {info?.archived ? "in your archive" : "closed"}
            {info?.published ? " and no longer appears on the map. Match notifications have stopped." : "."}
          </p>
        </div>
      </div>
      {!member && (
        <section className="flex w-full max-w-[460px] flex-col gap-3 border-t border-line pt-5 text-left max-md:rounded-[18px] max-md:border-0 max-md:bg-white max-md:p-5 max-md:shadow-[0_10px_14px_rgb(16_40_139/0.1)] xl:max-w-[760px] xl:gap-6 xl:rounded-[24px] xl:border xl:border-[#e5d9f8] xl:bg-[linear-gradient(152.7deg,rgb(255_255_255/0.94)_0%,rgb(242_235_255/0.42)_32%,rgb(219_204_245/0.6)_71%)] xl:p-8 xl:shadow-[0_8px_14px_rgb(102_69_166/0.1),inset_0_2px_3px_rgb(255_255_255/0.95)]">
          <h2 className="text-section max-md:text-[18px] max-md:font-semibold max-md:tracking-[-0.44px] max-md:text-[#050133] xl:text-[24px] xl:leading-[32px] xl:font-bold xl:text-d-title">There’s more to buddy</h2>
          <p className="text-[14px] leading-[19px] text-muted-foreground max-md:text-[#514b7a] xl:-mt-4 xl:text-[17px] xl:leading-[26px] xl:text-d-secondary">Create a free account and discover more ways to care for your pet.</p>
          <ul className="flex flex-col gap-2 text-[14px] leading-[19px] text-navy max-md:text-[#101036] xl:gap-3.5 xl:text-[17px] xl:leading-[26px] xl:text-d-title">
            {[
              ["Create your pet’s profile", "benefit-paw"],
              ["Discover pet-friendly services nearby", "benefit-heart"],
              ["Be better prepared if your pet goes missing again — your pet’s profile fills in a lost report for you", "benefit-health"],
            ].map(([t, icon]) => (
              <li key={t} className="flex items-start gap-2.5 xl:items-center xl:gap-4">
                <span className="mt-px grid size-[18px] shrink-0 place-items-center rounded-full bg-match-soft text-[11px] font-extrabold text-teal xl:hidden" aria-hidden>
                  ✓
                </span>
                {/* eslint-disable-next-line @next/next/no-img-element -- small static icon (Figma: Desktop / Welcome home / Account benefit) */}
                <img src={`/assets/desktop/${icon}.svg`} alt="" aria-hidden width={28} height={28} className="hidden size-7 shrink-0 object-contain p-px xl:block" />
                {t}
              </li>
            ))}
          </ul>
          <div className="flex flex-col gap-2 pt-1 max-md:flex-row max-md:flex-wrap max-md:gap-3 max-md:pt-2 md:flex-row xl:gap-4 xl:pt-0">
            <Link href="/signup" onClick={done} className={cn(navyBtn, WELCOME_PRIMARY, "xl:h-12 xl:flex-1")}>
              Create free account
            </Link>
            <Button
              variant="outline"
              className="max-md:h-12 max-md:rounded-[24px] max-md:border-0 max-md:bg-white max-md:px-6 max-md:text-[15px] max-md:font-semibold max-md:text-[#0b1d66] max-md:shadow-[0_4px_6px_rgb(16_40_139/0.07)] xl:h-12 xl:flex-1 xl:rounded-[12px] xl:border xl:border-[#c7cad5] xl:text-[16px] xl:shadow-none"
              onClick={() => {
                done()
                router.push("/")
              }}
            >
              Back to home
            </Button>
          </div>
        </section>
      )}
      {member && (
        // computer (Figma D · L15b): only Clue and his message — no buttons under them; the header takes them on
        <Button
          className={cn("w-full md:w-auto xl:hidden", WELCOME_PRIMARY)}
          onClick={() => {
            done()
            router.push("/")
          }}
        >
          Back to home
        </Button>
      )}
    </div>
  )
}
