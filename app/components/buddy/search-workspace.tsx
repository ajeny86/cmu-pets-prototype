"use client"

/* Search Workspace (spec "Buddy — Search Workspace"): where the owner keeps searching for days or weeks.
   One search record (the report's draft_id) shared by Clue and the form: matches, saved / dismissed ones, map
   settings, checklist and Clue's conversation all live on `draft.search`, so switching modes loses nothing.
   Clue opens the same components the form shows — there is no second version of any tool.
   Nothing is published, posted, sent or deleted without the owner. */

import Link from "next/link"
import { RefreshCw, X } from "lucide-react"
import { DatePicker } from "@/components/buddy/date-picker"
import { GLASS_GREEN } from "@/components/ui/glass"
import { useRouter } from "next/navigation"
import {
  Fragment,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react"

import { cn } from "@/lib/utils"
import { openReportEditor } from "@/components/buddy/report-editor"
import { atBearing, type LatLng } from "@/lib/ai/engine"
import {
  cap,
  field,
  searchOutdated,
  type HelpFrom,
  type HelpKind,
  type LostDraft,
  type SearchMapSettings,
  type SearchMatch,
  type WorkspaceMsg,
  type WorkspaceTool,
} from "@/lib/ai/story"
import { fmtKm, kmBetween } from "@/lib/demo-data"
import { useNearbyHelp } from "@/lib/use-nearby-help"
import { PhoneClueFloat } from "@/components/buddy/phone-mode"
import { REPORT_PATH } from "@/lib/guide"
import { toSpecies } from "@/lib/lost-pets/query"
import {
  activeMatches,
  candidateFor,
  candidates,
  clean,
  closeSearch,
  completeSearch,
  ensureSearch,
  findPotentialMatches,
  lostOf,
  mapSettings,
  markVisit,
  matchGroups,
  missingDate,
  needsAutoCheck,
  nextSteps,
  onSearch,
  postText,
  publishSearch,
  saveMatch,
  saveSearchResult,
  SEARCH,
  tickStep,
  unavailable,
  unsaveMatch,
  showDismissed,
} from "@/lib/lost-search"
import { saysReunited } from "@/lib/report/clue"
import { getState, update, useBuddy, type BuddyState } from "@/lib/store"
import { toast } from "@/lib/toast"
import { Clue } from "@/components/buddy/clue"
import {
  MicButton,
  PetPhoto,
  PhotoLoading,
  speciesEmoji,
} from "@/components/buddy/kit"
import { ArrowRightIcon } from "@/components/buddy/icons"
import { drawMissingPost, postCard, type PostFormat } from "@/lib/social-image"
import {
  addLostPhoto,
  centerFor,
  ReportFields,
} from "@/components/buddy/lost-report"
import { usePhotoBusy } from "@/lib/photo-busy"
import {
  SHARE_OPEN_EVENT,
  setShareNeeds,
  type ShareNeed,
} from "@/lib/share-needs"
import {
  CompleteDialog,
  DeskMatches,
  EMAIL,
  fmtWhen,
  inputCls,
  kindLabel,
  kindTag,
  markEnding,
  MatchList,
  NoPhoto,
  Outdated,
  textBtn,
  useDismiss,
  useOpenSearch,
} from "@/components/buddy/lost-search"
import { BuddyMap, placeLL, type Pin } from "@/components/buddy/map"
import { TRAVEL_MODES, type TravelMode } from "@/lib/routing"
import { readAsk, type Lookalike, type WsAsk } from "@/lib/workspace-ask"
import { TripSheet, useTrip } from "@/components/buddy/route-trip"
import { BackLink } from "@/components/buddy/page-title"
import {
  ClueGlass,
  DESK_HELP_BUTTON,
  DESK_LINK,
  DESK_LINK_XL,
  deskBtn,
  DeskChatHead,
  deskChat,
  deskDialog,
  DeskPencil,
  DESK_SEND,
  DisclosureChevron,
  OPEN_CLUE_EVENT,
  clueX,
  DESK_CLUE_DOCK_AT,
  ReportThumb,
  SectionStatus,
  SectionToggle,
  SendGlyph,
  StatusTag,
} from "@/components/buddy/desktop"
import {
  PhotoRow,
  ReadButton,
  useReadAloud,
} from "@/components/buddy/report-screen"
import { Badge } from "@/components/ui/badge"
import { usePhone, useXl } from "@/lib/use-xl"
import { markReportChosen } from "@/lib/drafts"
import { Button } from "@/components/ui/button"

type Groups = ReturnType<typeof matchGroups>
const plural = (n: number, one: string, many = `${one}es`) =>
  `${n} ${n === 1 ? one : many}`
const speciesOf = (d: LostDraft) =>
  toSpecies(field(d, "species").v || d.species)
/** "Max", or "your dog". */
const nameOrKind = (d: LostDraft) =>
  d.pet?.trim() || `your ${speciesOf(d) ?? "pet"}`

/* ---------- the page ---------- */

/** "Check again" anywhere on this page: the check runs right here (the plate shows "Checking for matches…"), never
    on the Searching screen — that one is only for the first, longer search after publishing. */
const RECHECK_EVENT = "buddy:recheck-here"
const recheckHere = () => window.dispatchEvent(new Event(RECHECK_EVENT))

export function SearchWorkspace() {
  const { s, d, ready, router } = useOpenSearch(false)
  const [center, setCenter] = useState<LatLng | null>(null)
  const [checking, setChecking] = useState(false)
  const [dialog, setDialog] = useState<
    null | "share" | "poster" | "close" | "found"
  >(null)
  const place = `${d.lostPin}|${field(d, "lost").v}|${field(d, "city").v}`

  useEffect(() => {
    if (!ready) return
    ensureSearch()
    markVisit()
  }, [ready])

  useEffect(() => {
    if (!ready) return
    let live = true
    centerFor(getState().draft).then((ll) => live && setCenter(ll))
    return () => {
      live = false
    }
  }, [ready, place])

  // a published report keeps being checked for new matches (never a report the owner changed but didn't re-check)
  const auto = useRef(false)
  // one check at a time: Clue, asked about lookalikes before any check, waits for this one
  const running = useRef<Promise<void> | null>(null)
  const check = () => {
    if (running.current) return running.current
    setChecking(true)
    const now = getState().draft
    running.current = findPotentialMatches(now, now.lostPin ?? center)
      .then((found) => saveSearchResult(found))
      .catch(() => saveSearchResult(null, "Matching failed"))
      .finally(() => {
        running.current = null
        setChecking(false)
      })
    return running.current
  }
  useEffect(() => {
    const on = () => void check()
    window.addEventListener(RECHECK_EVENT, on)
    return () => window.removeEventListener(RECHECK_EVENT, on)
  })
  useEffect(() => {
    if (!ready || !center || auto.current || !needsAutoCheck(getState().draft))
      return
    auto.current = true
    check()
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, when the map's centre is known
  }, [ready, center])
  const phone = usePhone()

  if (!ready) return null
  const base = d.lostPin ?? center
  const groups = matchGroups(d.search, (k) => !!unavailable(s, k))
  const open = (t: WorkspaceTool) => {
    if (t === "matches" || t === "saved") {
      // one match: straight to its card; several: the Potential matches screen
      const all =
        t === "saved"
          ? groups.saved
          : [...groups.fresh, ...groups.unreviewed, ...groups.saved]
      router.push(all.length === 1 ? SEARCH.match(all[0].key) : SEARCH.matches)
    } else if (t === "share" || t === "poster") {
      if (window.matchMedia("(min-width: 1024px)").matches)
        window.dispatchEvent(
          new CustomEvent<PostFormat>(MAKE_EVENT, {
            detail: t === "share" ? "post" : "poster",
          })
        )
      else setDialog(t)
    } else if (t === "found") setDialog("found")
    else if (t === "edit") {
      if (!openReportEditor()) router.push(REPORT_PATH)
    } else if (t === "publish") {
      if (window.matchMedia("(min-width: 1024px)").matches)
        window.dispatchEvent(new Event(PUBLISH_EVENT))
      else router.push(SEARCH.publish)
    } else if (t === "recheck") check()
    else
      document
        .getElementById(`ws-${t}`)
        ?.scrollIntoView({ behavior: "smooth", block: "start" })
  }
  const tools = { d, s, base, groups, onTool: open, checking, check }
  const openMatches = () =>
    open(groups.fresh.length || groups.unreviewed.length ? "matches" : "saved")

  return (
    // computer (≥ 1280 px): Desktop · redis D · L12 / S04b (Figma 1243:4035, 1243:4333) — the report and the matches
    // side by side, the steps and the post/poster on glass panels, Clue's invitation at the foot of the page
    // (Figma 1692:4226: every block 28 px apart, from the back link down)
    // the phone: Figma's font for this page (M · 01 · Home is set in Manrope)
    <div className="flex flex-col gap-5 pb-20 max-md:font-(family-name:--font-manrope) md:pb-24 lg:gap-6 lg:pb-40 xl:gap-7 xl:pb-44">
      {phone ? (
        <PhoneTop
          d={d}
          groups={groups}
          checking={checking}
          onFound={() => setDialog("found")}
          onOpen={openMatches}
        />
      ) : (
        <>
          <BackLink href="/" className="xl:leading-[23px]">
            Home
          </BackLink>
          {/* "My pet is found" belongs to the search, so it sits with its title: under the status on a phone, beside the title on a wide screen.
          On a computer the status moves under the report, in one line, and the title gets a line of its own under it. */}
          <div className="flex flex-col items-start gap-4 md:flex-row md:justify-between md:gap-6 xl:max-w-[1180px]">
            <header className="flex min-w-0 flex-col gap-2 xl:gap-2 xl:pt-0">
              <h1 className="text-h1 max-md:text-[26px] max-md:leading-[32px] max-md:font-bold max-md:tracking-[-0.5px] max-md:text-[#10288b] lg:text-[40px] lg:leading-[44px] lg:tracking-[-1.2px] xl:text-[28px] xl:leading-[36px] xl:font-bold xl:tracking-[-0.5px] xl:text-[#10288b]">
                Search for {nameOrKind(d)}
              </h1>
              <p className="hidden text-[17px] leading-[24px] text-muted-foreground max-md:block max-md:text-[15px] max-md:leading-[22px] max-md:text-d-secondary lg:block xl:text-[16px] xl:leading-[24px] xl:font-normal xl:text-d-secondary">
                <span className="max-md:hidden xl:hidden">
                  Manage your search and find help nearby.
                </span>
                <span className="hidden max-md:inline xl:inline">
                  Review matches, explore nearby reports and find help.
                </span>
              </p>
              <div className="flex flex-col gap-2 max-md:hidden lg:hidden">
                <Publication d={d} />
                <SearchStatus
                  d={d}
                  groups={groups}
                  checking={checking}
                  onOpen={openMatches}
                />
              </div>
            </header>
            <Button
              variant="green"
              size="sm"
              className={cn(
                "h-10 shrink-0 px-5 md:mt-2 lg:h-11 lg:px-6 lg:text-[15px] xl:mt-0 xl:h-12 xl:w-[240px] xl:rounded-[14px] xl:text-[16px]",
                // green glass, like the navy glass of the main buttons (components/ui/glass.ts); the phone too
                GLASS_GREEN,
                PHONE_GLASS_GREEN
              )}
              onClick={() => setDialog("found")}
            >
              My pet is found
            </Button>
          </div>

          <h2 className="hidden text-section lg:mt-2 lg:block lg:text-[24px] lg:leading-[28px] xl:hidden">
            Your report
          </h2>
          {/* computer: the report card (300) and the matches card side by side; what the report opens spans both */}
          <div className="contents xl:grid xl:max-w-[1180px] xl:grid-cols-[300px_minmax(0,848px)] xl:gap-x-8 xl:gap-y-7">
            <ReportSummary
              d={d}
              onShare={() => setDialog("share")}
              onClose={() => setDialog("close")}
            />
            {/* computer: green only when there are potential matches; none yet (or not checked) — lilac glass
            (Figma 1571:5091) */}
            {/* the same glass plate (globals.css glass-card), without a hover of its own: only its buttons are pressed */}
            <div
              style={(() => {
                const tint =
                  !checking &&
                  groups.fresh.length +
                    groups.saved.length +
                    groups.unreviewed.length >
                    0
                    ? "#cdeadb"
                    : "#dfd9fc"
                return {
                  "--glass": tint,
                  "--glass-hover": tint,
                } as React.CSSProperties
              })()}
              className={cn(
                // glass-card itself, not xl:glass-card: the class Home's cards already use, so every browser has it;
                // below a computer the plate is switched off again (the row there has no plate)
                "glass-card hidden flex-col gap-1.5 max-md:flex max-md:rounded-[24px] max-md:p-5 lg:flex xl:col-start-2 xl:row-start-1 xl:min-h-[230px] xl:gap-4 xl:rounded-[24px] xl:p-[23px]",
                // the tablet has no plate (the phone has it, as the computer)
                "md:max-xl:overflow-visible md:max-xl:border-0 md:max-xl:bg-none md:max-xl:shadow-none md:max-xl:hover:border-0 md:max-xl:hover:bg-none md:max-xl:hover:shadow-none"
              )}
            >
              <span className="contents max-md:hidden xl:hidden">
                <SearchStatus
                  d={d}
                  groups={groups}
                  checking={checking}
                  onOpen={openMatches}
                  row
                />
              </span>
              <DeskStatus
                d={d}
                groups={groups}
                checking={checking}
                onOpen={openMatches}
              />
              {d.submitted && <Publication d={d} />}
            </div>
            {searchOutdated(d) && (
              <div className="contents xl:col-span-2 xl:block">
                <Outdated />
              </div>
            )}
          </div>
        </>
      )}

      {/* one page, in the order to work through it; Clue in the bottom right corner for questions.
          On a computer a thin line parts the steps from what's nearby. */}
      {/* computer (Figma 1897:13762, approved order): report and matches, then the filters and the map, then the post
          and poster, then "Haven't found your pet yet?" with the further steps */}
      <div className="flex flex-col gap-10 lg:gap-8 xl:mt-5 xl:gap-12">
        <div className="flex flex-col gap-10 max-md:contents lg:gap-0 lg:border-t lg:border-line lg:pt-8 xl:contents">
          <div
            className={cn(
              "flex flex-col max-md:order-3 max-md:gap-5 xl:order-3 xl:gap-7",
              PHONE_CARD
            )}
          >
            <div className="hidden max-md:flex max-md:flex-col max-md:gap-1 xl:flex xl:flex-col xl:gap-2">
              <h2 className="text-[24px] leading-[32px] font-bold text-d-title max-md:text-[18px] max-md:leading-7 max-md:font-semibold max-md:tracking-[-0.44px] max-md:text-[#050133]">
                Haven’t found your pet yet?
              </h2>
              <p className="text-[16px] leading-[24px] text-d-secondary max-md:mt-1 max-md:text-[13.5px] max-md:leading-[19px] max-md:text-[#514b7a]">
                Here are more ways to help {nameOrKind(d)} get home.
              </p>
            </div>
            <NextSteps {...tools} title="Your steps" />
          </div>
          <div className="max-md:order-2 xl:order-2">
            <SharingSection onTool={open} />
          </div>
        </div>
        <div className="max-md:order-1 lg:border-t lg:border-line lg:pt-8 xl:order-1 xl:border-t-0 xl:pt-0">
          <Nearby {...tools} />
        </div>
        <AskClue {...tools} />
      </div>

      <PostAndPoster
        open={dialog === "share" || dialog === "poster"}
        onClose={() => setDialog(null)}
      />
      <CloseSearchDialog
        open={dialog === "close"}
        onClose={() => setDialog(null)}
      />
      <CompleteDialog
        open={dialog === "found"}
        onClose={() => setDialog(null)}
      />
    </div>
  )
}

/** The phone (Figma M · 01 · Home, 2079:14826): back to My pets with Found on the right, the report in one card, then
    the potential matches in one lilac row with Clue. */
function PhoneTop({
  d,
  groups,
  checking,
  onFound,
  onOpen,
}: {
  d: LostDraft
  groups: Groups
  checking: boolean
  onFound: () => void
  onOpen: () => void
}) {
  const x = d.search
  const { fresh, saved, unreviewed } = groups
  const total = fresh.length + saved.length + unreviewed.length
  const title = d.pet?.trim() || `Your ${speciesOf(d) ?? "pet"}`
  const when = field(d, "time").v
  const where = [field(d, "lost").v, field(d, "city").v]
    .filter(Boolean)
    .join(", ")
  const label = checking
    ? "Checking for matches…"
    : x?.error
      ? "Search unavailable"
      : !x?.ranAt
        ? "Not checked for matches yet"
        : fresh.length
          ? plural(fresh.length, "new potential match")
          : saved.length
            ? `${plural(saved.length, "saved match")} to check`
            : unreviewed.length
              ? `${plural(unreviewed.length, "potential match")} to check`
              : "No potential matches yet"
  const sub = checking
    ? ""
    : x?.error
      ? "Tap to try again"
      : !x?.ranAt
        ? "Tap to check now"
        : ""
  const rowCls =
    "flex min-h-16 w-full cursor-pointer items-center gap-3 rounded-[18px] bg-[#f8f7ff] py-2.5 pr-3 pl-3.5 text-left shadow-[0_10px_14px_rgb(16_40_139/0.1)] outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#765f9a]"
  const rowBody = (
    <>
      <Clue
        state={checking ? "loading" : total ? "search" : "empty"}
        width={46}
        alt=""
      />
      <span className="flex min-w-0 flex-1 flex-col">
        <b
          className={cn(
            "text-[16px] leading-[22px] font-bold text-[#0b1d66]",
            x?.error && !checking && "text-[#8120bd]"
          )}
        >
          {label}
        </b>
        {sub && (
          <span className="text-[12.5px] leading-[17px] text-[#514b7a]">
            {sub}
          </span>
        )}
      </span>
      {!checking && (
        <span
          aria-hidden
          className="grid size-[42px] shrink-0 place-items-center rounded-full bg-white text-[#0b1d66] shadow-[0_6px_7px_rgb(16_40_139/0.3)]"
        >
          <ArrowRightIcon size={18} />
        </span>
      )}
    </>
  )
  return (
    <div className="flex flex-col gap-5">
      <div className="flex items-center justify-between gap-3">
        <BackLink href="/pets" className="text-[#514b7a]">
          My pets
        </BackLink>
        <button
          type="button"
          onClick={onFound}
          aria-label="My pet is found"
          className="h-9 shrink-0 cursor-pointer rounded-[12px] bg-[#b08be4] px-4 text-[13px] font-semibold text-[#0b1d66] shadow-[0_4px_8px_rgb(129_32_189/0.25)] outline-none hover:bg-[#a37ad9] focus-visible:shadow-[0_0_0_3px_#765f9a]"
        >
          Found
        </button>
      </div>
      <article className="flex items-center gap-4 rounded-[18px] bg-white p-4 shadow-[0_10px_14px_rgb(16_40_139/0.1)]">
        {d.lostPhoto ? (
          // eslint-disable-next-line @next/next/no-img-element -- the owner's own photo (a data URL or the profile photo)
          <img
            src={d.lostPhoto}
            alt=""
            className="size-[64px] shrink-0 rounded-[14px] object-cover"
          />
        ) : (
          <ReportThumb
            photo={null}
            any
            size={64}
            className="size-[64px] shrink-0 rounded-[14px] bg-[#f1ebfc] [&_img]:size-8"
          />
        )}
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <div className="flex items-start gap-2.5">
            <b className="min-w-0 truncate text-[16px] leading-6 font-bold text-[#0b1d66]">
              {title}
            </b>
            <StatusTag status="lost" compact>
              Lost
            </StatusTag>
            <Link
              href={REPORT_PATH}
              onClick={() => markReportChosen()}
              className="mt-0.5 ml-auto shrink-0 text-[12px] leading-5 font-bold text-[#0b1d66] underline underline-offset-2"
            >
              Review & edit
            </Link>
          </div>
          {when && (
            <span className="text-[12px] leading-[17px] text-[#514b7a]">
              {when}
            </span>
          )}
          <span className="text-[12px] leading-[17px] text-[#514b7a]">
            {where || "Place not set"}
          </span>
          {!d.submitted && (
            <span className="text-[12px] leading-[17px] text-[#514b7a]">
              Not published yet ·{" "}
              <Link
                href={SEARCH.publish}
                className="font-bold text-[#0b1d66] underline underline-offset-2"
              >
                Publish
              </Link>
            </span>
          )}
        </div>
      </article>
      {total && !checking ? (
        <button type="button" onClick={onOpen} className={rowCls}>
          {rowBody}
        </button>
      ) : checking ? (
        <div role="status" className={cn(rowCls, "cursor-default")}>
          {rowBody}
        </div>
      ) : (
        <button type="button" onClick={recheckHere} className={rowCls}>
          {rowBody}
        </button>
      )}
      {/* check again by hand, whatever the result (new reports come in all the time) */}
      {!checking && !!x?.ranAt && !x?.error && (
        <p className="-mt-2 flex flex-wrap items-center gap-x-1.5 px-1 text-[12.5px] leading-[17px] text-[#514b7a]">
          {/* nothing found: one small line, not a whole screen; always the date and time of the last check */}
          {!total && <span className="w-full">We didn’t find anyone. Try again later.</span>}
          Last checked{" "}
          {new Date(x.ranAt).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })} ·
          <button type="button" onClick={recheckHere}
            className="cursor-pointer font-bold text-[#0b1d66] underline underline-offset-2"
          >
            Check again
          </button>
        </p>
      )}
      {searchOutdated(d) && <Outdated />}
    </div>
  )
}

type ToolProps = {
  d: LostDraft
  s: BuddyState
  base: LatLng | null
  groups: Groups
  onTool: (t: WorkspaceTool) => void
  /** A check for matches running now, and Clue's way to start one (or wait for the one running). */
  checking?: boolean
  check?: () => Promise<void>
}

/* ---------- title area: publication and search status are separate facts ---------- */

function Publication({ d }: { d: LostDraft }) {
  const email = field(d, "email").v
  const alerts = d.search?.alerts !== false
  if (!d.submitted)
    return (
      <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[13.5px]">
        <span className="rounded-full bg-tint px-2.5 py-0.5 text-[12px] font-bold text-navy">
          Report not published
        </span>
        <Link href={SEARCH.publish} className={textBtn}>
          Publish my report
        </Link>
      </p>
    )
  return (
    <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px] text-muted-foreground">
      {/* the alarm colour of the design system's Lost tag: this pet is lost and the report is out */}
      <Badge variant="lost" className="text-[12px]">
        Lost report published
      </Badge>
      <span>
        {alerts
          ? `Match emails${email ? ` to ${email}` : ""}`
          : "Match emails are off"}{" "}
        ·{" "}
        <button
          type="button"
          className={cn(textBtn, "text-[13px]")}
          onClick={() => {
            onSearch((x) => void (x.alerts = !alerts))
            toast(
              alerts
                ? "You won’t get match emails. Your report stays on the map and the search goes on."
                : "Match emails are on again"
            )
          }}
        >
          {alerts ? "Unsubscribe" : "Turn on"}
        </button>
      </span>
    </p>
  )
}

function SearchStatus({
  d,
  groups,
  checking,
  onOpen,
  row,
}: {
  d: LostDraft
  groups: Groups
  checking: boolean
  onOpen: () => void
  /** In one line under the report (a computer): "No potential matches yet. · Last checked … · Check again". */
  row?: boolean
}) {
  const x = d.search
  const n = nameOrKind(d)
  const { fresh, unreviewed, saved } = groups
  let title: string
  let sub = ""
  if (checking) title = "Checking for potential matches..."
  else if (x?.error) {
    title = "Search unavailable"
    sub =
      "We couldn’t check for matches because of a technical problem. It doesn’t mean there are none."
  } else if (!x?.ranAt) title = "Not checked for matches yet"
  else if (fresh.length) {
    title = `${plural(fresh.length, "new potential match")}.`
    sub = `We’ve found animals that could be ${n}.`
  } else if (saved.length)
    title = `${plural(saved.length, "saved match")} to check.`
  else if (unreviewed.length)
    title = `${plural(unreviewed.length, "potential match")} to check.`
  else {
    title = "No potential matches yet."
    sub = d.submitted
      ? "We’ll keep checking new reports and notify you when we find a potential match."
      : ""
  }
  // none left because the owner marked them "Not my pet": said, so it never reads as nothing found
  const hidden = (x?.matches ?? []).filter((m) => m.status === "dismissed").length
  const allHidden = !checking && !!x?.ranAt && !x.error && !fresh.length && !saved.length && !unreviewed.length && hidden > 0
  if (allHidden) {
    title = "No new potential matches."
    sub = `You marked ${plural(hidden, "match", "matches")} “Not my pet”, so ${hidden > 1 ? "they’re" : "it’s"} hidden.`
  }
  return (
    <div
      className={cn(
        "flex flex-col gap-0.5",
        row && "flex-row flex-wrap items-baseline gap-x-2.5 gap-y-1"
      )}
      role="status"
    >
      {!checking && (fresh.length || saved.length || unreviewed.length) ? (
        <button
          type="button"
          onClick={onOpen}
          className="cursor-pointer self-start text-left text-[17px] leading-[22px] font-extrabold text-navy underline decoration-navy/30 underline-offset-4 hover:decoration-navy"
        >
          {title.replace(/\.$/, "")} →
        </button>
      ) : (
        <b
          className={cn(
            "text-[17px] leading-[22px] font-extrabold",
            x?.error && !checking && "text-magenta"
          )}
        >
          {title}
        </b>
      )}
      {sub && (
        <span
          className={cn(
            "text-[13.5px] leading-[19px] text-muted-foreground",
            row && "text-[14.5px]"
          )}
        >
          {sub}
        </span>
      )}
      {allHidden && (
        <button type="button" onClick={showDismissed} className="cursor-pointer self-start text-[13.5px] font-bold text-navy underline underline-offset-2">
          Show {hidden > 1 ? "them" : "it"} again
        </button>
      )}
      {!!x?.ranAt && !x.error && !checking && !searchOutdated(d) && (
        <span
          className={cn(
            "text-xs text-muted-foreground",
            row && "text-[14.5px] before:mr-2.5 before:content-['·']"
          )}
        >
          Last checked {fmtWhen(x.ranAt).toLowerCase()} ·{" "}
          <button type="button" onClick={recheckHere}
            className="cursor-pointer font-bold text-green underline underline-offset-2"
          >
            Check again
          </button>
        </span>
      )}
      {(x?.error || !x?.ranAt) && !checking && (
        <button type="button" onClick={recheckHere}
          className={cn("cursor-pointer", 
            textBtn,
            "mt-1 self-start text-green",
            row && "mt-0 text-[14.5px] underline"
          )}
        >
          {x?.error ? "Try again" : "Check for matches"}
        </button>
      )}
    </div>
  )
}

/** computer: the matches card (Figma "Potential matches · overview") — how many, when last checked, and the two
    actions as buttons. */
function DeskStatus({
  d,
  groups,
  checking,
  onOpen,
}: {
  d: LostDraft
  groups: Groups
  checking: boolean
  onOpen: () => void
}) {
  const x = d.search
  const n = nameOrKind(d)
  const { fresh, unreviewed, saved } = groups
  let title: string
  let sub = ""
  if (checking) title = "Checking for potential matches..."
  else if (x?.error) {
    title = "Search unavailable"
    sub =
      "We couldn’t check for matches because of a technical problem. It doesn’t mean there are none."
  } else if (!x?.ranAt) title = "Not checked for matches yet"
  else if (fresh.length) {
    title = plural(fresh.length, "new potential match")
    sub = `We’ve found animals that could be ${n}.`
  } else if (saved.length)
    title = `${plural(saved.length, "saved match")} to check`
  else if (unreviewed.length)
    title = `${plural(unreviewed.length, "potential match")} to check`
  else {
    title = "No potential matches yet."
    sub = d.submitted
      ? "We’ll keep checking new reports and notify you when we find a potential match."
      : ""
  }
  // none left because the owner marked them "Not my pet": said, so it never reads as nothing found
  const hidden = (x?.matches ?? []).filter((m) => m.status === "dismissed").length
  const allHidden = !checking && !!x?.ranAt && !x.error && !fresh.length && !saved.length && !unreviewed.length && hidden > 0
  if (allHidden) {
    title = "No new potential matches."
    sub = `You marked ${plural(hidden, "match", "matches")} “Not my pet”, so ${hidden > 1 ? "they’re" : "it’s"} hidden.`
  }
  const any = fresh.length || saved.length || unreviewed.length
  const quietCheck = !checking && !!x?.ranAt && !x.error
  return (
    <div className="hidden flex-1 flex-col max-md:flex xl:flex" role="status">
      {/* the same scale as the "Your report" card beside it: title Section 20/28 Bold in the card's colour,
          the line under it Body compact 16/24, the time Small 14/20 in the metadata grey (inline: Safari can keep
          an old stylesheet) */}
      {/* "Check again" is the refresh mark right after the title, in the navy of what can be pressed (DS
          contrast/navy) so it stands apart from the green title */}
      <div className="flex items-center gap-1.5">
        <b
          style={{
            fontSize: 20,
            lineHeight: "28px",
            fontWeight: 700,
            color:
              x?.error && !checking
                ? "#b02fc0"
                : checking || !any
                  ? "#0b1d66"
                  : "#246746",
          }}
        >
          {title}
        </b>
        {quietCheck && (
          <button type="button" onClick={recheckHere}
            aria-label="Check again for matches"
            title="Check again"
            className="-my-1 grid size-9 shrink-0 cursor-pointer place-items-center rounded-full transition-colors outline-none hover:bg-white/50 focus-visible:shadow-[inset_0_0_0_3px_#765f9a]"
            style={{ color: "#10288b" }}
          >
            <RefreshCw className="size-5" strokeWidth={2.2} aria-hidden />
          </button>
        )}
      </div>
      {sub && (
        <p
          className="mt-1.5"
          style={{ fontSize: 16, lineHeight: "24px", color: "#514b7a" }}
        >
          {sub}
        </p>
      )}
      {allHidden && (
        <button
          type="button"
          onClick={showDismissed}
          className="mt-1 cursor-pointer self-start font-bold underline decoration-1 underline-offset-4"
          style={{ fontSize: 16, lineHeight: "24px", color: "#10288b" }}
        >
          Show {hidden > 1 ? "them" : "it"} again
        </button>
      )}
      {!!x?.ranAt && !x.error && !checking && !searchOutdated(d) && (
        <p
          className="mt-1"
          style={{ fontSize: 14, lineHeight: "20px", color: "#686179" }}
        >
          Last checked {fmtWhen(x.ranAt).toLowerCase()}
        </p>
      )}
      {!checking && (any || !quietCheck) ? (
        <div className="mt-auto flex items-center gap-4 pt-6 max-md:flex-wrap max-md:pt-4">
          {any ? (
            // green, as the card: the DS green glass (no lilac on the green plate)
            <button
              type="button"
              onClick={onOpen}
              className={cn(deskBtn.primary, GLASS_GREEN, "w-[180px]")}
            >
              View matches
            </button>
          ) : null}
          {/* never checked, or the check failed: checking is the main action */}
          {!quietCheck && (
            <button type="button" onClick={recheckHere}
              className={cn("cursor-pointer", deskBtn.primary, "w-[220px]")}
            >
              {x?.error ? "Try again" : "Check for matches"}
            </button>
          )}
        </div>
      ) : null}
    </div>
  )
}

/* ---------- the owner's own report: collapsed by default ---------- */

/** "Last seen at …, Lisbon · missing since 3 December" — on the report and on the map's last-seen pin. */
function lastSeenWhere(d: LostDraft) {
  const v = (k: Parameters<typeof field>[1]) => clean(field(d, k).v)
  return [
    /^pin\s+-?\d/i.test(field(d, "lost").v)
      ? "at the spot marked on the map"
      : v("lost"),
    v("city"),
  ]
    .filter(Boolean)
    .join(", ")
}

function lastSeenText(d: LostDraft) {
  const v = (k: Parameters<typeof field>[1]) => clean(field(d, k).v)
  const where = lastSeenWhere(d)
  const when = missingDate(d) || v("time")
  return [where && `Last seen ${where}`, when && `missing since ${when}`]
    .filter(Boolean)
    .join(" · ")
}

const OPEN_REPORT = "buddy:open-report"

/** Published or not, at a glance: green once the report is out on the map, an outline while it isn't. */
function PublishTag({ d }: { d: LostDraft }) {
  return d.submitted ? (
    <Badge variant="other" className="text-[11px]">
      Published
    </Badge>
  ) : (
    <Badge
      variant="outline"
      className="border-magenta bg-transparent text-[11px] text-magenta"
    >
      Not published
    </Badge>
  )
}

/* Whether the full report is open: in this tab's session storage, so a reload keeps it as it was. */
const FULL_REPORT_EVENT = "buddy:full-report"
const fullReportKey = (id: string) => `buddy:full-report:${id}`
function subscribeFullReport(cb: () => void) {
  window.addEventListener(FULL_REPORT_EVENT, cb)
  return () => window.removeEventListener(FULL_REPORT_EVENT, cb)
}
function setFullReportOpen(id: string, next: boolean) {
  try {
    if (next) sessionStorage.setItem(fullReportKey(id), "1")
    else sessionStorage.removeItem(fullReportKey(id))
  } catch {}
  window.dispatchEvent(new Event(FULL_REPORT_EVENT))
}
function useFullReportOpen(id: string) {
  return useSyncExternalStore(
    subscribeFullReport,
    () => {
      try {
        return sessionStorage.getItem(fullReportKey(id)) === "1"
      } catch {
        return false
      }
    },
    () => false
  )
}

/** The quiet links on the report card (Figma 1352:1559 Desktop / Interactive / Edit report): 15 px bold, a 20 px
    pencil 8 px from the word, a thin line under it. */
const CARD_LINK = cn(DESK_LINK, "gap-2 text-[15px] leading-[22px]")

/** The phone (< 768 px): the computer's glass buttons (components/ui/glass.ts and DESK_GLASS_SECONDARY are for
    ≥ 1280 px only), a size smaller — so the search workspace looks as on the computer */
const PHONE_GLASS_GREEN =
  "max-md:h-11 max-md:w-full max-md:rounded-[14px] max-md:border max-md:border-[rgb(255_255_255/0.3)] max-md:bg-[linear-gradient(180deg,rgb(56_168_104/0.9),rgb(23_130_68/0.96))] max-md:text-[15px] max-md:font-bold max-md:text-white max-md:shadow-[0_4px_12px_rgb(23_130_68/0.22),inset_0_1px_0_rgb(255_255_255/0.32)] max-md:active:bg-[linear-gradient(180deg,rgb(24_116_62/0.95),rgb(14_96_50/0.98))]"
/** The phone's lilac plate (the matches row, post or poster): the map section and the last steps sit on it too. */
const PHONE_CARD =
  "max-md:rounded-[18px] max-md:bg-[#f8f7ff] max-md:p-4 max-md:shadow-[0_10px_14px_rgb(16_40_139/0.1)]"

/** The phone's secondary actions, as on the earlier pages (Remove photo, Delete draft): white, a lilac edge, navy words. */
const PHONE_PILL =
  "max-md:rounded-[12px] max-md:border max-md:border-[#dfd9fc] max-md:bg-white max-md:bg-none max-md:text-[13px] max-md:font-semibold max-md:text-[#0b1d66] max-md:shadow-none max-md:hover:bg-[#f8f7ff]"

function ReportSummary({
  d,
  onShare,
  onClose,
}: {
  d: LostDraft
  onShare: () => void
  onClose: () => void
}) {
  // the full report stays open (or closed) across a reload of the page: kept per report for this tab
  const reportId = d.id ?? ""
  const fullOpen = useFullReportOpen(reportId)
  const [editView, setEditView] = useState(false)
  const view: null | "full" | "edit" = editView
    ? "edit"
    : fullOpen
      ? "full"
      : null
  const setView = (v: null | "full" | "edit") => {
    setEditView(v === "edit")
    setFullReportOpen(reportId, v === "full")
  }
  const open = view === "full"
  // Clue's link "your report for Max": the full report opens here, in view
  const box = useRef<HTMLElement>(null)
  useEffect(() => {
    const show = () => {
      setEditView(false)
      setFullReportOpen(reportId, true)
      setTimeout(
        () =>
          box.current?.scrollIntoView({ behavior: "smooth", block: "start" }),
        60
      )
    }
    window.addEventListener(OPEN_REPORT, show)
    return () => window.removeEventListener(OPEN_REPORT, show)
  }, [reportId])
  const editing = view === "edit"
  const v = (k: Parameters<typeof field>[1]) => clean(field(d, k).v)
  const sp = speciesOf(d) ?? "pet"
  const looks = [
    v("breed") || clean(d.photoBreed),
    v("size"),
    v("colour"),
  ].filter(Boolean)
  const when = missingDate(d) || v("time")
  const rows = d.fields.filter((f) => f.k !== "home" && clean(f.v))
  // the card names the pet: its name, else its breed, else what animal it is
  const Sp = sp.charAt(0).toUpperCase() + sp.slice(1)
  const breed = v("breed") || clean(d.photoBreed)
  const who = d.pet?.trim() || breed || Sp
  const looksLine = [who === Sp ? "" : Sp, v("size"), v("colour")]
    .filter(Boolean)
    .join(" · ")
  const where = lastSeenWhere(d)
  // the full report on a computer (Desktop / Reports / Open pet details, Figma 1310:865): short facts three in a
  // row, places and times across the row — [label, value, quiet?]
  const shown = (f: (typeof rows)[number]) =>
    f.k === "time" ? when || clean(f.v) : clean(f.v)
  const pick = (keys: string[]) =>
    keys
      .map((k) => rows.find((f) => f.k === k))
      .filter((f): f is (typeof rows)[number] => !!f)
      .map((f) => [f.label, shown(f), false] as [string, string, boolean])
  // the same sections as the report form (report-screen.tsx NEEDED and DESK_GROUPS)
  const factSections = (
    [
      [
        // a read view, not the form: a plain name for the must-have facts
        "Main details",
        // where first, the date under it (each on its own line), then the animal and its looks in one row
        [
          ...(where
            ? [["Last seen", where, false] as [string, string, boolean]]
            : []),
          ...pick(["time"]),
          ...pick(["species", "size", "colour"]),
        ],
      ],
      [
        "Identifying details",
        pick(["name", "breed", "sex", "age", "chip", "collar"]),
      ],
      ["Appearance", pick(["coat", "traits"])],
      [
        "Contact details",
        [
          ...pick(["email", "contact"]),
          ...(d.search?.home
            ? [
                [
                  "Home area",
                  "Saved privately — never shown on your report",
                  true,
                ] as [string, string, boolean],
              ]
            : []),
        ],
      ],
    ] as [string, [string, string, boolean][]][]
  ).filter(([, list]) => list.length > 0)
  return (
    <section
      ref={box}
      className="flex scroll-mt-24 flex-col gap-3 rounded-[22px] bg-lost-soft p-3.5 max-md:rounded-none max-md:bg-transparent max-md:p-0 lg:rounded-[26px] lg:p-5 xl:contents"
      aria-label="Your lost pet report"
    >
      {/* computer: Desktop / Lost flow / Report summary · status — lilac while unpublished, green once it's out */}
      {/* the same glass plate as the cards on Home (globals.css glass-card): green glass once published, lilac before;
          a shade darker on hover (Figma 1601:5805) */}
      <div
        style={
          (d.submitted
            ? { "--glass": "#cdeadb", "--glass-hover": "#90d5b4" }
            : {
                "--glass": "#dfd9fc",
                "--glass-hover": "#b8a0f3",
              }) as React.CSSProperties
        }
        className="glass-card hidden min-h-[230px] scroll-mt-24 flex-col rounded-[24px] p-[23px] max-md:flex max-md:min-h-0 max-md:p-5 xl:col-start-1 xl:row-start-1 xl:flex"
      >
        {/* Desktop / Lost flow / Report summary · from pet profile (Figma 1601:560): "Your report" with Edit on one
            line, then the pet — its photo beside its name and looks — then where and when, the full report last */}
        <div className="flex items-center gap-3">
          {/* the card's own title in its status colour (Figma 1454:628: lilac while unpublished, green once out),
              so it never reads as the pet's name below it */}
          <b
            // inline colour (Safari can keep an old stylesheet): DS success/text green once out, the active DS
            // purple (filter/purple/base #5241c0) while unpublished
            style={{ color: d.submitted ? "#246746" : "#5241c0" }}
            className="min-w-0 flex-1 text-[20px] leading-[28px] font-bold"
          >
            Your report
          </b>
          <button
            type="button"
            aria-expanded={editing}
            onClick={() =>
              openReportEditor() || setView(editing ? null : "edit")
            }
            className={CARD_LINK}
          >
            <DeskPencil />
            {editing ? "Done" : "Edit"}
          </button>
        </div>
        {/* the pet: a near-square photo beside its name, looks and status, so the card stays short */}
        <div className="mt-3 flex items-center gap-3">
          {/* this report's own photo, or the empty-photo icon (Figma 1886:12570) */}
          <ReportThumb
            photo={d.lostPhoto}
            size={64}
            className="rounded-[10px]"
          />
          <div className="flex min-w-0 flex-1 flex-col items-start">
            <b className="max-w-full truncate text-[17px] leading-[24px] font-bold text-[#0b1d66]">
              {who}
            </b>
            {looksLine && (
              <span className="text-[14px] leading-[20px] text-[#514b7a]">
                {looksLine}
              </span>
            )}
            <StatusTag
              status={d.submitted ? "published" : "unpublished"}
              compact
              className="mt-1.5"
            >
              {d.submitted ? "Published" : "Unpublished"}
            </StatusTag>
          </div>
        </div>
        {(where || when) && (
          <p className="mt-3 text-[14px] leading-[20px] text-[#514b7a]">
            {where && <span className="block">Last seen {where}</span>}
            {when && <span className="block">Missing since {when}</span>}
          </p>
        )}
        {!editing && (
          <button
            type="button"
            aria-expanded={open}
            onClick={() => setView(open ? null : "full")}
            className={cn(CARD_LINK, "mt-auto self-start pt-3")}
          >
            {open ? "Hide full report" : "Full report"}
          </button>
        )}
      </div>
      <div className="flex items-start gap-3 max-md:hidden lg:gap-5 xl:hidden">
        <PetPhoto
          src={d.lostPhoto}
          emoji={speciesEmoji(sp)}
          size={64}
          className={cn(
            "lg:size-[104px]! lg:rounded-[18px]",
            !d.lostPhoto && "bg-transparent"
          )}
        />
        <div className="flex min-w-0 flex-1 flex-col gap-0.5 lg:gap-1">
          <span className="flex flex-wrap items-center gap-1.5 lg:gap-2.5">
            <b className="text-[16px] font-extrabold lg:text-[22px] lg:leading-[26px] lg:tracking-[-0.4px]">
              {d.pet?.trim() || `Your ${sp}`}
            </b>
            <PublishTag d={d} />
          </span>
          {looks.length > 0 && (
            <span className="text-[13.5px] leading-[18px] text-navy lg:text-[16px] lg:leading-[22px]">
              {looks.join(" · ")}
            </span>
          )}
          <span className="text-[12.5px] leading-[17px] text-muted-foreground lg:text-[15px] lg:leading-[21px]">
            {lastSeenText(d)}
          </span>
          {!editing && (
            <button
              type="button"
              aria-expanded={open}
              onClick={() => setView(open ? null : "full")}
              className={cn(
                textBtn,
                "self-start pt-1 text-[13px] lg:text-[15px]"
              )}
            >
              {open ? "Hide full report ▴" : "Full report ▾"}
            </button>
          )}
        </div>
        {/* always visible: the report can be corrected here, then folded back with Done */}
        <button
          type="button"
          aria-expanded={editing}
          onClick={() => openReportEditor() || setView(editing ? null : "edit")}
          className="flex shrink-0 cursor-pointer items-center gap-1 text-[13.5px] font-bold text-navy hover:underline lg:gap-1.5 lg:text-[15px]"
        >
          {/* eslint-disable-next-line @next/next/no-img-element -- small static icon */}
          <img src="/assets/edit.svg" alt="" width={16} height={16} />
          {editing ? "Done" : "Edit"}
        </button>
      </div>
      {editing && (
        <div className="flex flex-col gap-3 xl:col-span-2 xl:row-start-2 xl:rounded-[20px] xl:border xl:border-[#e8dff2] xl:bg-[#faf8fd] xl:p-6">
          <PhotoRow d={d} thumb={false} />
          <ReportFields d={d} />
          <p className="text-xs text-muted-foreground">
            Changes are saved as you type
            {d.submitted ? " and update your published report" : ""}.
          </p>
          <Button
            variant="outline"
            size="sm"
            className="self-end"
            onClick={() => setView(null)}
          >
            Done
          </Button>
        </div>
      )}
      {/* computer: the full report on one glass plate the colour of the card (Desktop / Pet profile / Detail row,
          Figma 1541:3867 — label 16 navy-blue, value 17 navy), the pet on the left, where and when on the right,
          the post or poster and Delete report under them */}
      {open && (
        <div
          style={
            (d.submitted
              ? { "--glass": "#cdeadb", "--glass-hover": "#cdeadb" }
              : {
                  "--glass": "#dfd9fc",
                  "--glass-hover": "#dfd9fc",
                }) as React.CSSProperties
          }
          className="glass-card hidden flex-col gap-4 rounded-[24px] px-6 pt-5 pb-6 xl:col-span-2 xl:row-start-2 xl:flex"
        >
          <div className="flex items-center gap-3">
            <h3 className="min-w-0 flex-1 text-[20px] leading-[28px] font-bold text-[#0b1d66]">
              Full report
            </h3>
            <button
              type="button"
              aria-label="Close the full report"
              onClick={() => setView(null)}
              className="-mt-1 -mr-2 grid size-10 shrink-0 cursor-pointer place-items-center rounded-full text-[#10288b] transition-colors outline-none hover:bg-white/50 focus-visible:shadow-[inset_0_0_0_3px_#765f9a]"
            >
              <X className="size-5" strokeWidth={2} aria-hidden />
            </button>
          </div>
          {factSections.map(([title, list]) => (
            <section key={title} className="flex flex-col gap-1.5">
              {/* DS: Subsection 18/28 SemiBold, navigation/label — as the sections of the report form */}
              <h4
                style={{
                  fontSize: 18,
                  lineHeight: "28px",
                  fontWeight: 600,
                  color: "#0b1d66",
                }}
              >
                {title}
              </h4>
              {/* each label beside its value ("Animal Dog"), three in a row; a long value takes two places */}
              <dl className="grid grid-flow-row-dense grid-cols-3 gap-x-10 gap-y-1.5">
                {list.map(([label, value, quiet]) => (
                  <div
                    key={label}
                    className={cn(
                      "flex min-w-0 items-baseline gap-2",
                      value.length > 26 && "col-span-2"
                    )}
                    // where and when take a whole line each (inline: Safari can keep an old stylesheet)
                    style={
                      label === "Last seen" || label === "Missing since"
                        ? { gridColumn: "1 / -1" }
                        : undefined
                    }
                  >
                    {/* DS: label contrast/metadata grey SemiBold 14, value navigation/label navy; inline so Safari's
                        old stylesheet can't drop them */}
                    <dt
                      className="shrink-0"
                      style={{
                        fontSize: 14,
                        lineHeight: "22px",
                        fontWeight: 600,
                        color: "#686179",
                      }}
                    >
                      {label}
                    </dt>
                    <dd
                      className="min-w-0"
                      style={{
                        fontSize: 16,
                        lineHeight: "22px",
                        fontWeight: 500,
                        color: quiet ? "#514b7a" : "#0b1d66",
                      }}
                    >
                      {value}
                    </dd>
                  </div>
                ))}
              </dl>
            </section>
          ))}
          <div className="flex items-center gap-4 pt-2">
            {/* fix what's read just above: Edit report in white glass (the post and poster have their own section
                below); deleting is the alarm action, white glass with a red-lilac label, and it asks first */}
            <button
              type="button"
              onClick={() => openReportEditor() || setView("edit")}
              className={cn(deskBtn.secondary, "w-[180px]")}
            >
              <DeskPencil />
              Edit report
            </button>
            <button
              type="button"
              onClick={onClose}
              className={cn(deskBtn.destructive, "w-[180px]")}
            >
              Delete report
            </button>
          </div>
        </div>
      )}
      {open && (
        <div className="flex flex-col gap-4 pl-0 md:pl-[76px] xl:hidden">
          <dl className="grid grid-cols-[112px_minmax(0,1fr)] gap-x-3 gap-y-2 text-[14px] leading-[19px]">
            {rows.map((f) => (
              <div key={f.k} className="contents">
                <dt className="pt-px text-xs font-semibold text-muted-foreground">
                  {f.label}
                </dt>
                <dd className="text-navy">
                  {f.k === "time" ? when || clean(f.v) : clean(f.v)}
                </dd>
              </div>
            ))}
            {d.search?.home && (
              <div className="contents">
                <dt className="pt-px text-xs font-semibold text-muted-foreground">
                  Home area
                </dt>
                <dd className="text-muted-foreground">
                  Saved privately — never shown on your report
                </dd>
              </div>
            )}
          </dl>
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" className="h-11" onClick={onShare}>
              Post or poster
            </Button>
          </div>
          <button
            type="button"
            className={cn(textBtn, "self-start text-magenta")}
            onClick={onClose}
          >
            Delete report
          </button>
        </div>
      )}
    </section>
  )
}

function SectionHead({
  title,
  children,
  id,
  titleClass,
  textClass,
}: {
  title: React.ReactNode
  children?: React.ReactNode
  id?: string
  titleClass?: string
  textClass?: string
}) {
  return (
    <div id={id} className="flex scroll-mt-24 flex-col gap-0.5">
      <h2 className={cn("text-section", titleClass)}>{title}</h2>
      {children && (
        <p
          className={cn(
            "text-[13.5px] leading-[19px] text-muted-foreground",
            textClass
          )}
        >
          {children}
        </p>
      )}
    </div>
  )
}

function MatchesSection({ d, groups }: ToolProps) {
  const { fresh, unreviewed } = groups
  const outdated = searchOutdated(d)
  return (
    <section className="flex flex-col gap-3">
      <div className="flex flex-col gap-1">
        <h1 className="text-h1">Potential matches</h1>
        <p className="text-[13.5px] leading-[19px] text-muted-foreground">
          {fresh.length || unreviewed.length
            ? "Found and spotted animals that could be your pet. You don’t have to check them all."
            : d.search?.ranAt
              ? "No potential matches yet."
              : "Not checked yet."}
        </p>
      </div>
      {outdated && <Outdated />}
      {fresh.length > 0 && (
        <div className="flex flex-col gap-1">
          <h3 className="text-[13px] font-extrabold tracking-wide text-teal uppercase">
            New · {fresh.length}
          </h3>
          <MatchList matches={fresh} fresh />
        </div>
      )}
      {unreviewed.length > 0 && (
        <div className="flex flex-col gap-1">
          <h3 className="text-[13px] font-extrabold tracking-wide text-muted-foreground uppercase">
            Not reviewed yet · {unreviewed.length}
          </h3>
          <MatchList matches={unreviewed} fresh={false} />
        </div>
      )}
      {!outdated && (
        <Button
          variant="green"
          className="self-start"
          onClick={recheckHere}
        >
          {d.search?.ranAt ? "Check for matches again" : "Check for matches"}
        </Button>
      )}
      {d.search?.ranAt ? (
        <span className="text-xs text-muted-foreground">
          Last checked {fmtWhen(d.search.ranAt).toLowerCase()}
        </span>
      ) : null}
    </section>
  )
}

/** Potential matches once the owner has the workspace: New · Not reviewed yet · Saved. */
/** The way back from the matches page: a real button, at the top and again under the list. */
const BACK_BTN =
  "flex h-11 items-center gap-2 self-start rounded-full border border-line bg-white px-5 text-[15px] font-bold text-navy hover:bg-tint xl:h-12 xl:rounded-[12px] xl:border-[#c7cad5] xl:px-6 xl:text-[16px] xl:hover:bg-[#f6f3fc]"

/** A check for matches run on the page it's asked on (the matches page has no map to wait for: the report's pin, or the
    place it names). "Check again" anywhere on the page sends RECHECK_EVENT here. */
function useCheckHere() {
  const [checking, setChecking] = useState(false)
  const running = useRef<Promise<void> | null>(null)
  const check = () => {
    if (running.current) return running.current
    setChecking(true)
    const now = getState().draft
    running.current = (now.lostPin ? Promise.resolve(now.lostPin) : centerFor(now))
      .then((ll) => findPotentialMatches(now, ll))
      .then((found) => saveSearchResult(found))
      .catch(() => saveSearchResult(null, "Matching failed"))
      .finally(() => {
        running.current = null
        setChecking(false)
      })
    return running.current
  }
  useEffect(() => {
    const on = () => void check()
    window.addEventListener(RECHECK_EVENT, on)
    return () => window.removeEventListener(RECHECK_EVENT, on)
  })
  return checking
}

export function WorkspaceMatches() {
  const { s, d, ready } = useOpenSearch()
  const checking = useCheckHere()
  const [found, setFound] = useState(false)
  if (!ready) return null
  const groups = matchGroups(d.search, (k) => !!unavailable(s, k))
  const p: ToolProps = { d, s, base: null, groups, onTool: () => {} }
  // the way back is named like the page it goes to ("Search for Max"), at the top and again under the list
  const back = `Search for ${nameOrKind(d)}`
  const all = [...groups.fresh, ...groups.unreviewed, ...groups.saved]
  return (
    <>
      {/* computer: the same Potential matches page as before publishing (Figma D · L07): every match the search still
        offers, saved ones with a filled bookmark */}
      <DeskMatches matches={all} outdated={searchOutdated(d)} />
      {/* a phone (Figma M · L07 · Potential matches, 2079:15901) */}
      <PhoneMatchesPage d={d} all={all} back={back} checking={checking} onFound={() => setFound(true)} />
      <CompleteDialog open={found} onClose={() => setFound(false)} />
      <div className="flex flex-col gap-6 max-md:hidden xl:hidden">
        <Link href={SEARCH.workspace} className={BACK_BTN}>
          ‹ Back to {back}
        </Link>
        <MatchesSection {...p} />
        <SavedSection {...p} />
        <Link href={SEARCH.workspace} className={BACK_BTN}>
          ‹ Back to {back}
        </Link>
      </div>
    </>
  )
}

function PhoneMatchesPage({
  d,
  all,
  back,
  checking,
  onFound,
}: {
  d: LostDraft
  all: SearchMatch[]
  back: string
  checking: boolean
  onFound: () => void
}) {
  const s = useBuddy()
  const n = all.filter((m) => !unavailable(s, m.key)).length
  const x = d.search
  return (
    <div className="flex flex-col gap-6 font-(family-name:--font-manrope) md:hidden">
      <div className="flex flex-col gap-4">
        <BackLink href={SEARCH.workspace} className="text-[13px] font-semibold text-[#514b7a]">
          {back}
        </BackLink>
        <div className="flex flex-col gap-2">
          <h1 className="text-[18px] leading-6 font-semibold tracking-[-0.44px] text-[#050133]">Potential matches</h1>
          <p className="text-[14px] leading-5 text-[#514b7a]">
            {checking
              ? "Checking for matches…"
              : n
                ? `I’ve found ${n} animal${n > 1 ? "s" : ""} that could be your pet. Take a look at the results.`
                : x?.ranAt
                  ? "We didn’t find anyone. Try again later."
                  : "Not checked for matches yet."}
          </p>
        </div>
      </div>
      {searchOutdated(d) && <Outdated />}
      {all.length > 0 && <MatchList matches={all} />}
      {/* when it was last checked, and the way to check again right here */}
      {!checking && (
        <p className="-mt-2 flex flex-wrap items-center gap-x-1.5 px-1 text-[12.5px] leading-[17px] text-[#514b7a]">
          {x?.ranAt ? (
            <>
              Last checked{" "}
              {new Date(x.ranAt).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })} ·
            </>
          ) : null}
          <button type="button" onClick={recheckHere} className="cursor-pointer font-bold text-[#0b1d66] underline underline-offset-2">
            {x?.ranAt ? "Check again" : "Check for matches"}
          </button>
        </p>
      )}
      <section className="flex flex-col gap-3">
        <h2 className="text-[17px] leading-6 font-bold text-[#0b1d66]">Still haven’t found your pet?</h2>
        <p className="text-[13.5px] leading-[19px] text-[#514b7a]">
          {d.submitted
            ? "Keep going with your search: share it and ask at vets, shelters and pet shops nearby."
            : "Publish your report so more people can help you find your pet."}
        </p>
        <Link
          href={d.submitted ? SEARCH.workspace : SEARCH.publish}
          className="mt-1 flex h-12 items-center justify-center rounded-[24px] bg-[#0b1d66] text-[15px] font-semibold text-white shadow-[0_6px_7px_rgb(16_40_139/0.3)] outline-none focus-visible:shadow-[0_0_0_3px_#765f9a]"
        >
          {d.submitted ? `Back to ${back}` : "Publish my report"}
        </Link>
        {!d.submitted && (
          <Link
            href={SEARCH.workspace}
            className="flex h-12 items-center justify-center rounded-[24px] bg-white text-[15px] font-semibold text-[#0b1d66] shadow-[0_4px_6px_rgb(16_40_139/0.07)] outline-none focus-visible:shadow-[0_0_0_3px_#765f9a]"
          >
            Back to {back}
          </Link>
        )}
        <div className="mt-1 flex items-center justify-between gap-3 px-1">
          <Link href={REPORT_PATH} onClick={() => markReportChosen()} className="text-[13.5px] font-bold text-[#0b1d66]">
            View & edit report
          </Link>
          <button
            type="button"
            onClick={onFound}
            className="h-10 cursor-pointer rounded-[14px] bg-[#e7dffa] px-4 text-[15px] font-semibold text-[#0b1d66] outline-none focus-visible:shadow-[0_0_0_3px_#765f9a]"
          >
            My pet is found
          </button>
        </div>
        <p className="mt-1 text-center text-[12px] leading-4 text-[#514b7a]">
          Clue only suggests animals that could be your pet — you decide whether it’s yours.
        </p>
      </section>
    </div>
  )
}

function SavedSection({ groups }: ToolProps) {
  if (!groups.saved.length) return null
  return (
    <section className="flex flex-col gap-2">
      <SectionHead
        id="ws-saved"
        title={`Saved matches · ${groups.saved.length}`}
      >
        Animals you saved to check, and the ones you contacted.
      </SectionHead>
      <MatchList matches={groups.saved} fresh={false} />
    </section>
  )
}

/** A computer: "Make a post" / "Make a poster" (a step, a map card) → that maker opens in place (detail: which). */
const MAKE_EVENT = "buddy:make"

function SharingSection({ onTool }: { onTool: (t: WorkspaceTool) => void }) {
  // a tablet: the one chosen opens right here, under its row; a computer has its own block (DeskSharing)
  const [making, setMaking] = useState<PostFormat | null>(null)
  const desk = useDesk()
  useEffect(() => {
    const open = (e: Event) => setMaking((e as CustomEvent<PostFormat>).detail)
    window.addEventListener(MAKE_EVENT, open)
    return () => window.removeEventListener(MAKE_EVENT, open)
  }, [])
  if (desk) return <DeskSharing />
  return (
    // the phone: the computer's blue glass plate (DeskSharing), its two formats as its buttons
    <section
      id="ws-share"
      style={BLUE_GLASS}
      className="flex scroll-mt-24 flex-col gap-3 max-md:gap-0 lg:mt-3 lg:gap-0 lg:border-t lg:border-line lg:pt-8"
    >
      <div className="max-md:hidden">
        <SectionHead
          title={
            <>
              <span className="max-md:hidden">
                Help more people find your pet
              </span>
              <span className="hidden max-md:inline">
                Create a post or printable poster
              </span>
            </>
          }
          titleClass="max-md:text-[18px] max-md:leading-7 max-md:font-semibold max-md:tracking-[-0.44px] max-md:text-[#050133] lg:text-[24px] lg:leading-[28px] xl:leading-[32px] xl:font-bold xl:text-d-title"
          textClass="max-md:mt-2 max-md:text-[13.5px] max-md:leading-[19px] max-md:text-[#514b7a] lg:text-[15px] lg:leading-[21px] lg:text-sub xl:mt-3 xl:text-[17px] xl:leading-[26px] xl:text-d-secondary"
        >
          <span className="max-md:hidden lg:hidden">
            A square post for social media and an A4 poster to print — both made
            from your report.
          </span>
          <span className="hidden max-md:inline">
            Create a ready-to-share post or a printable poster from your report.
          </span>
          <span className="hidden lg:inline">
            Create sharing materials from your report.
          </span>
        </SectionHead>
      </div>
      <Button
        className="self-start max-md:hidden lg:hidden"
        onClick={() => onTool("share")}
      >
        Make a post or poster
      </Button>
      {/* the phone: a lilac plate (as the matches row above the map) — what it is, then its button */}
      <div className="hidden flex-col gap-3 rounded-[18px] bg-[#f8f7ff] p-4 shadow-[0_10px_14px_rgb(16_40_139/0.1)] max-md:flex">
        <span className="flex flex-col gap-1">
          <b className="text-[18px] leading-7 font-semibold tracking-[-0.44px] text-[#050133]">
            Create a post or poster
          </b>
          <span className="text-[13.5px] leading-[19px] text-[#514b7a]">
            Ready-made from your report.
          </span>
        </span>
        {/* one button: the post and the poster open in the same place */}
        <button
          type="button"
          onClick={() => onTool("share")}
          // as the first step's "Publish report": small, navy
          className="inline-flex h-9 cursor-pointer items-center self-start rounded-[12px] bg-[#0b1d66] px-4 text-[13px] font-semibold text-white outline-none hover:bg-[#10288b] focus-visible:shadow-[0_0_0_3px_#765f9a]"
        >
          Make a post or poster
        </button>
      </div>

      {/* a tablet: one row each — picture, what it is, its button; the one chosen opens under its row */}
      <ul className="mt-2 hidden flex-col lg:flex">
        {SHARE_ROWS.map((r) => (
          <li key={r.format}>
            <div className="flex items-center gap-8 py-6">
              {/* eslint-disable-next-line @next/next/no-img-element -- small static picture */}
              <img
                src={r.pic}
                alt=""
                width={80}
                height={80}
                className="size-20 shrink-0"
              />
              <div className="flex min-w-0 flex-1 flex-col gap-1">
                <h3 className="text-[21px] leading-[26px] font-extrabold tracking-[-0.4px] text-navy">
                  {r.title}
                </h3>
                <p className="text-[16px] leading-[22px] text-sub">{r.text}</p>
                <p className="mt-1 text-[14px] leading-[19px] text-muted-foreground">
                  {r.meta}
                </p>
              </div>
              <Button
                variant={making === r.format ? "default" : "outline"}
                aria-expanded={making === r.format}
                onClick={() => setMaking(making === r.format ? null : r.format)}
                className="h-12 shrink-0 gap-2.5 px-7 text-[16px]"
              >
                {r.button}
                {r.format === "post" ? <ShareIcon /> : <SaveIcon />}
              </Button>
            </div>
            {making === r.format && (
              <div>
                <Maker
                  key={making}
                  format={making}
                  onClose={() => setMaking(null)}
                />
              </div>
            )}
          </li>
        ))}
      </ul>
      <p className="mt-2 hidden text-[15px] leading-[21px] text-sub lg:block">
        Both use your report details. Check your contact information before
        sharing.
      </p>
    </section>
  )
}

/** A computer (Figma 1630:552 "One form, two formats"): one form for both — the contact and the photo — then the two
    formats; each opens its full-size picture (1469:552 / 1469:585) with what to do with it. The form folds away
    ("Collapse section"), leaving the two format buttons. */
function DeskSharing() {
  const d = useBuddy().draft
  const k = usePost()
  const busy = usePhotoBusy()
  const photo = !!d.lostPhoto
  // folded at first, as in Figma L12 ("Expand section"); choosing a format before the form is done opens it
  const [open, setOpen] = useState(false)
  const [shown, setShown] = useState<PostFormat | null>(null)
  const box = useRef<HTMLElement>(null)
  const file = useRef<HTMLInputElement>(null)
  // what the form still needs, for Clue ("why can't I post?" — lib/share-needs.ts); and Clue can open it
  const needs: ShareNeed[] = [
    ...(k.name.trim() ? [] : (["name"] as const)),
    ...((k.ph && k.phoneOk) || (k.em && k.emailOk)
      ? []
      : (["contact"] as const)),
    ...(photo ? [] : (["photo"] as const)),
  ]
  const needsKey = needs.join(",")
  useEffect(() => {
    setShareNeeds(needsKey ? (needsKey.split(",") as ShareNeed[]) : [])
    return () => setShareNeeds(null)
  }, [needsKey])
  useEffect(() => {
    const show = () => {
      setOpen(true)
      box.current?.scrollIntoView({ behavior: "smooth", block: "start" })
    }
    window.addEventListener(SHARE_OPEN_EVENT, show)
    return () => window.removeEventListener(SHARE_OPEN_EVENT, show)
  }, [])
  const removePhoto = () => {
    const was = getState().draft
    update((x) => {
      x.draft = {
        ...x.draft,
        lostPhoto: null,
        photoNote: null,
        photoChoice: undefined,
      }
    })
    toast("Photo removed", {
      label: "Undo",
      run: () =>
        update((x) => {
          x.draft = {
            ...x.draft,
            lostPhoto: was.lostPhoto,
            photoNote: was.photoNote,
            photoChoice: was.photoChoice,
          }
        }),
    })
  }
  // a format chosen before the form is done: the form opens, its marks show what's missing
  /** pressed here (`pin`): the form opens above the buttons, so the section's top stays put and it opens downwards */
  const choose = (f: PostFormat, pin = false) => {
    if (k.check() && photo) return setShown(f)
    if (pin && !open && box.current)
      keepInPlace(box.current, () => setOpen(true))
    else setOpen(true)
    toast(
      photo
        ? "Add your name and a phone number or an email"
        : "Add a photo of your pet"
    )
  }
  const chooseRef = useRef(choose)
  useEffect(() => {
    chooseRef.current = choose
  })
  // "Make a post" / "Make a poster" elsewhere on the page (a step, Clue) comes here
  useEffect(() => {
    const make = (e: Event) => {
      box.current?.scrollIntoView({ behavior: "smooth", block: "start" })
      chooseRef.current((e as CustomEvent<PostFormat>).detail)
    }
    window.addEventListener(MAKE_EVENT, make)
    return () => window.removeEventListener(MAKE_EVENT, make)
  }, [])
  // DS Section 20/28 Bold in navigation/label: a heading inside the section, not pressable
  const sub = "text-[20px] leading-[28px] font-bold text-d-title"
  const pic = shown && k.pics[shown]
  return (
    <section
      ref={box}
      // the same blue glass plate as "Your next steps" (globals.css glass-card, as the matches card), no hover of its own
      style={BLUE_GLASS}
      className="glass-card flex scroll-mt-6 flex-col gap-5 rounded-[24px] p-6"
    >
      <h2
        id="ws-share"
        // a heading on a panel: DS Section 20/28 Bold (24 read too big there); the heading itself folds the section,
        // its chevron beside the words
        className="scroll-mt-24 text-[20px] leading-[28px] font-bold text-d-title"
      >
        <button
          type="button"
          aria-expanded={open}
          onClick={(e) => keepInPlace(e.currentTarget, () => setOpen(!open))}
          className={SECTION_HEAD_BTN}
        >
          Create a post or printable poster
          <DisclosureChevron open={open} className={SECTION_CHEVRON} />
        </button>
      </h2>
      <p className="text-[17px] leading-[26px] text-d-secondary">
        {open
          ? "Use the same contact details and photo for both formats."
          : "Create a ready-to-share post or a printable poster from your report."}
      </p>

      {open && (
        <div className="flex flex-col gap-6">
          <h3 className={cn(sub, "flex items-center gap-2")}>
            <SectionStatus done={k.valid} />
            Contact details
          </h3>
          <ContactFields k={k} what="post or poster" row />
          {/* DS "Photo · required" (Missing / Added), top to bottom as photo fields usually are: the title with its
              ✓ / !, one grey line on what it's for, the 112 px photo (or the empty frame), and right under it quiet
              text actions — Change in the link navy, Remove in the label grey (the destructive colour only on hover;
              Undo in the toast) */}
          <div className="flex flex-col gap-3">
            <div className="flex flex-col gap-1">
              {/* DS Label 16/24 SemiBold, as the contact fields' labels */}
              <b className="flex items-center gap-2 text-[16px] leading-6 font-semibold text-d-title">
                <SectionStatus done={photo} size={20} />
                Photo · required
              </b>
              {busy ? (
                <PhotoLoading />
              ) : (
                <p className="text-[16px] leading-6 text-d-secondary">
                  {photo
                    ? "This photo will appear on your post and printable poster."
                    : "Choose a clear photo so people can recognise your pet."}
                </p>
              )}
            </div>
            <div className="flex flex-col items-start gap-2">
              {photo ? (
                // eslint-disable-next-line @next/next/no-img-element -- the owner's own photo (a data URL)
                <img
                  src={d.lostPhoto!}
                  alt=""
                  width={112}
                  height={112}
                  className="size-28 shrink-0 rounded-[14px] object-cover"
                />
              ) : (
                <ReportThumb
                  photo={null}
                  size={112}
                  className="rounded-[14px] bg-[#f1ebfc] [&_img]:size-12"
                />
              )}
              <div className="flex items-center gap-5">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => file.current?.click()}
                  className={PHOTO_ACTION}
                  style={{ color: "#10288b" }}
                >
                  {photo ? "Change photo" : "Add a photo"}
                </button>
                {photo && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={removePhoto}
                    className={cn(PHOTO_ACTION, "photo-remove")}
                  >
                    Remove
                  </button>
                )}
              </div>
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
        </div>
      )}

      {open && <h3 className={sub}>Choose a format</h3>}
      {/* two Secondary buttons (the design system's), side by side at their own width, open or closed */}
      <div className="flex gap-4">
        {SHARE_ROWS.map((r) => (
          <button
            key={r.format}
            type="button"
            aria-haspopup="dialog"
            onClick={() => choose(r.format, true)}
            className={cn(deskBtn.secondary, "w-[280px]")}
          >
            {r.title}
          </button>
        ))}
      </div>

      {shown && pic && (
        <BigPicture
          url={pic.url}
          alt={shown === "post" ? "Social media post" : "A4 print poster"}
          poster={shown === "poster"}
          onClose={() => setShown(null)}
          actions={<BigActions k={k} format={shown} />}
        />
      )}
    </section>
  )
}

const SHARE_ROWS: {
  format: PostFormat
  pic: string
  title: string
  text: string
  meta: string
  button: string
}[] = [
  {
    format: "post",
    pic: "/assets/icons/sharing-post.png",
    title: "Post for social media",
    text: "A square image to share online and in local groups.",
    meta: "Square · Digital image",
    button: "Make a post",
  },
  {
    format: "poster",
    pic: "/assets/icons/sharing-poster.png",
    title: "Poster for printing",
    text: "An A4 notice to print and put up around your neighbourhood.",
    meta: "A4 · Ready to print",
    button: "Make a poster",
  },
]

/** A computer: the post or the poster, opened in place — the contact to put on it on the left, the picture on the
    right (click it to see it big), and what to do with it. Nothing is posted by the app. */
/** computer: the Maker's actions, 48 high with 12 px corners */
const MAKER_BTN = "xl:h-12 xl:rounded-[12px] xl:px-6 xl:text-[16px]"

function Maker({
  format,
  onClose,
}: {
  format: PostFormat
  onClose: () => void
}) {
  const k = usePost(format)
  return <MakerView k={k} format={format} onClose={onClose} />
}

/** A tablet: the contact, the picture and what to do with it, under the chosen row. */
function MakerView({
  k,
  format,
  onClose,
}: {
  k: Post
  format: PostFormat
  onClose: () => void
}) {
  const [big, setBig] = useState(false)
  const isPost = format === "post"
  const pic = k.pics[format]
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => {
    box.current?.scrollIntoView({ behavior: "smooth", block: "nearest" })
  }, [])
  return (
    <div
      ref={box}
      className="grid scroll-mb-40 grid-cols-[minmax(0,1fr)_auto] gap-x-12 pb-8 pl-28 xl:gap-x-14 xl:pt-2 xl:pb-0 xl:pl-0"
      aria-label={isPost ? "Social media post" : "Printable poster"}
    >
      <div className="flex flex-col gap-4 xl:max-w-[752px] xl:gap-5">
        <div className="flex items-start justify-between gap-4">
          <p className="text-[15px] leading-[21px] text-sub">
            Add the contact to show on the {isPost ? "post" : "poster"}.
          </p>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="shrink-0 cursor-pointer text-2xl leading-none text-muted-foreground hover:text-navy"
          >
            ×
          </button>
        </div>
        <ContactFields k={k} what={isPost ? "post" : "poster"} />
        <div className="flex flex-wrap items-center gap-2.5">
          {isPost ? (
            <>
              <Button
                onClick={k.share}
                disabled={!pic}
                className={cn("h-11 px-6", MAKER_BTN)}
              >
                <ShareIcon />
                Share
              </Button>
              <Button
                variant="outline"
                className={MAKER_BTN}
                onClick={() => k.save("post")}
                disabled={!pic}
              >
                <SaveIcon />
                Save
              </Button>
            </>
          ) : (
            <>
              <Button
                onClick={k.print}
                disabled={!pic}
                className={cn("h-11 px-6", MAKER_BTN)}
              >
                <PrintIcon />
                Print
              </Button>
              <Button
                variant="outline"
                className={MAKER_BTN}
                onClick={() => k.save("poster")}
                disabled={!pic}
              >
                <SaveIcon />
                Save A4
              </Button>
            </>
          )}
          <button
            type="button"
            onClick={() => setBig(true)}
            disabled={!pic}
            className={cn(textBtn, "ml-2 text-[14px] underline xl:text-[15px]")}
          >
            See it full size
          </button>
        </div>
      </div>
      <button
        type="button"
        onClick={() => setBig(true)}
        disabled={!pic}
        aria-label={`See the ${isPost ? "post" : "poster"} full size`}
        className="cursor-zoom-in self-start"
      >
        {pic ? (
          // eslint-disable-next-line @next/next/no-img-element -- a picture drawn on this device (blob: URL)
          <img
            src={pic.url}
            alt=""
            className={cn(
              "rounded-[14px] shadow-lift",
              isPost
                ? "aspect-square w-[260px] xl:w-[340px]"
                : "aspect-[1240/1754] w-[220px] xl:w-[260px]"
            )}
          />
        ) : (
          <div
            className={cn(
              "grid place-items-center rounded-[14px] bg-tint text-xs text-muted-foreground",
              isPost
                ? "aspect-square w-[260px] xl:w-[340px]"
                : "aspect-[1240/1754] w-[220px] xl:w-[260px]"
            )}
          >
            …
          </div>
        )}
      </button>
      {big && pic && (
        <BigPicture
          url={pic.url}
          alt={isPost ? "Social media post" : "A4 print poster"}
          poster={!isPost}
          onClose={() => setBig(false)}
          actions={<BigActions k={k} format={format} />}
        />
      )}
    </div>
  )
}

type Post = ReturnType<typeof usePost>

/** The contact that goes on the post and the poster: a name, then a phone, an email or both. */
function ContactFields({
  k,
  what,
  row,
}: {
  k: Post
  what: string
  row?: boolean
}) {
  const label =
    // computer: DS Label 16/24 SemiBold in navigation/label
    "flex flex-col gap-1 text-[13.5px] font-bold text-navy xl:gap-2 xl:text-[16px] xl:leading-6 xl:font-semibold xl:text-d-title"
  // computer: the design system's form field (48 high, 14 px corners, a lilac rim)
  const field = cn(
    inputCls,
    "xl:h-12 xl:rounded-[14px] xl:border xl:border-[#d9cfea] xl:bg-white xl:px-4 xl:text-[16px] xl:font-normal xl:text-d-title xl:shadow-none xl:not-placeholder-shown:bg-[#faf8fe] xl:placeholder:text-[#81799b] xl:hover:border-[#ad8bd7] xl:focus:border-[#7046dc] xl:focus:shadow-[0_0_0_3px_rgb(112_70_220/0.14)]"
  )
  // a tablet says "(optional)"; a computer marks each one: the name is needed, and a phone or an email (one is enough)
  const opt = (
    <span className="font-normal text-muted-foreground xl:hidden">
      (optional)
    </span>
  )
  const named = !!k.name.trim()
  const reach = (!!k.ph && k.phoneOk) || (!!k.em && k.emailOk)
  // ✓ on a phone or an email that's there and looks right; ! on a wrong one, and on both while neither is there
  const markFor = (v: string, ok: boolean) => (v ? ok : reach ? null : false)
  const mark = (done: boolean | null) =>
    done === null ? null : (
      <SectionStatus done={done} size={20} className="hidden xl:block" />
    )
  const head = "flex items-center gap-2"
  return (
    <>
      {/* a computer: the name, the phone and the email in one row */}
      <div
        className={
          row ? "grid grid-cols-[340fr_388fr_400fr] gap-x-8" : "contents"
        }
      >
        <label className={label}>
          <span className={head}>
            {mark(named)}
            Contact name
          </span>
          <input
            value={k.name}
            onChange={(e) => k.setName(e.target.value)}
            placeholder="First name is enough"
            autoComplete="given-name"
            className={field}
            aria-invalid={k.tried && !k.name.trim()}
          />
        </label>
        <div className={row ? "contents" : "grid grid-cols-2 gap-3 xl:gap-5"}>
          <label className={label}>
            <span className={head}>
              {mark(markFor(k.ph, k.phoneOk))}
              <span>Phone number {opt}</span>
            </span>
            <input
              type="tel"
              value={k.phone}
              onChange={(e) => k.setPhone(e.target.value)}
              placeholder="+351 900 000 000"
              autoComplete="tel"
              className={field}
              aria-invalid={(k.tried && !k.ph && !k.em) || !k.phoneOk}
            />
            {!k.phoneOk && (
              <span className="text-xs font-semibold text-magenta xl:text-[14px] xl:leading-5 xl:text-[#b02fc0]">
                This doesn’t look like a phone number.
              </span>
            )}
          </label>
          <label className={label}>
            <span className={head}>
              {mark(markFor(k.em, k.emailOk))}
              <span>Email {opt}</span>
            </span>
            <input
              type="email"
              value={k.email}
              onChange={(e) => k.setEmail(e.target.value)}
              placeholder="you@example.com"
              autoComplete="email"
              className={field}
              aria-invalid={(k.tried && !k.ph && !k.em) || !k.emailOk}
            />
            {!k.emailOk && (
              <span className="text-xs font-semibold text-magenta xl:text-[14px] xl:leading-5 xl:text-[#b02fc0]">
                This doesn’t look like an email.
              </span>
            )}
          </label>
        </div>
      </div>
      <p className="text-[13px] font-semibold text-magenta xl:text-[16px] xl:leading-6 xl:font-normal xl:text-d-secondary">
        <span className="xl:hidden">
          A phone number, an email or both. Everyone who sees the {what} will
          see this contact.
        </span>
        <span className="hidden xl:inline">
          Add a phone number, an email, or both. Everyone who sees your post or
          poster will see these contact details.
        </span>
      </p>
    </>
  )
}

/** Under the big picture: Share · Save for the post, Print · Save A4 for the poster. */
function BigActions({ k, format }: { k: Post; format: PostFormat }) {
  return format === "post" ? (
    <>
      <button type="button" onClick={k.share} className={BIG_ACT}>
        <ShareIcon />
        Share
      </button>
      <button type="button" onClick={() => k.save("post")} className={BIG_ACT}>
        <SaveIcon />
        Save
      </button>
    </>
  ) : (
    <>
      <button type="button" onClick={k.print} className={BIG_ACT}>
        <PrintIcon />
        Print
      </button>
      <button
        type="button"
        onClick={() => k.save("poster")}
        className={BIG_ACT}
      >
        <SaveIcon />
        Save A4
      </button>
    </>
  )
}

/** Share / Save under the big picture on a computer (Figma "Compact result actions"): navy words with a 24 px icon. */
const BIG_ACT =
  "flex h-11 cursor-pointer items-center gap-2 rounded-[10px] px-3 text-[15px] font-bold text-navy hover:bg-[#f1ebfb] [&_svg]:size-6"

/** The post or the poster big, over the page; a click anywhere, × or Esc closes it. */
function BigPicture({
  url,
  alt,
  poster,
  onClose,
  actions,
}: {
  url: string
  alt: string
  /** the A4 poster: a thin grey edge, square corners; the post: a lilac edge, round corners */
  poster?: boolean
  onClose: () => void
  /** computer: what to do with it, under the picture (Share · Save, Print · Save A4) */
  actions?: React.ReactNode
}) {
  useEffect(() => {
    const esc = (e: KeyboardEvent) => e.key === "Escape" && onClose()
    window.addEventListener("keydown", esc)
    return () => window.removeEventListener("keydown", esc)
  }, [onClose])
  return (
    // computer (Figma 1469:552 post · 1469:585 poster): a white card over a lilac veil — the title and ×, the picture
    // 600 px tall, and what to do with it centred underneath; a click outside still closes it
    <div
      role="dialog"
      aria-modal="true"
      aria-label={alt}
      onClick={onClose}
      className="fixed inset-0 z-[950] grid cursor-zoom-out place-items-center bg-navy/55 p-8 xl:cursor-default xl:bg-[rgb(77_92_170/0.4)] xl:p-6"
    >
      <div
        onClick={(e) => {
          if (window.matchMedia("(min-width: 1280px)").matches)
            e.stopPropagation()
        }}
        className="contents xl:flex xl:w-[678px] xl:flex-col xl:items-center xl:rounded-[24px] xl:border xl:border-[#dcd0ee] xl:bg-white xl:px-[38px] xl:pt-[19px] xl:pb-9 xl:shadow-[0_8px_36px_rgb(52_34_76/0.15)]"
      >
        <div className="hidden w-full items-center justify-between xl:flex">
          <b className="pt-1 text-[24px] leading-8 font-bold text-d-title">
            {alt}
          </b>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="-mr-2 grid size-10 cursor-pointer place-items-center rounded-[10px] text-[28px] leading-none text-[#69649a] hover:bg-[#f1ebfb]"
          >
            ×
          </button>
        </div>
        {/* eslint-disable-next-line @next/next/no-img-element -- a picture drawn on this device (blob: URL) */}
        <img
          src={url}
          alt={alt}
          className={cn(
            "max-h-[calc(100svh-64px)] max-w-full rounded-[16px] shadow-[0_24px_60px_rgb(16_40_139/0.35)] xl:mt-5 xl:max-h-[min(600px,calc(100svh-230px))] xl:max-w-[600px] xl:border-[1.5px] xl:shadow-none",
            poster
              ? "xl:rounded-none xl:border-[#d1d1d8]"
              : "xl:rounded-[27px] xl:border-[#dcd0ee]"
          )}
        />
        {actions && (
          <div className="mt-10 hidden items-center justify-center gap-3 xl:flex">
            {actions}
          </div>
        )}
      </div>
      <button
        type="button"
        onClick={onClose}
        autoFocus
        aria-label="Close"
        className="absolute top-5 right-5 grid size-11 cursor-pointer place-items-center rounded-full bg-white text-2xl leading-none text-navy shadow-soft hover:bg-tint xl:hidden"
      >
        ×
      </button>
    </div>
  )
}

/** The compact card over the map when a marker is tapped. */
/** Four corner arrows: "open full screen". */
function ExpandIcon() {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.4"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      <path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" />
    </svg>
  )
}

/** Ids of the map's own pins (animals use their report keys). */
const LAST = "last-seen"
/** A spot tapped on the map, or one Clue was asked a route to. */
const DROP = "dropped"
/** Clue, a card or a list → the map: a route to a spot, or just the spot (detail: RouteAsk). */
const ROUTE_EVENT = "buddy:route-to"
const PLACE = "place:"
const PLACE_TIP: Record<HelpKind, (n: string) => string> = {
  vet: (n) =>
    `Vets scan found animals for a microchip — if someone brings ${n} in, they can find you.`,
  shelter: (n) =>
    `Found animals are often brought here. Visit or call in, and ask them to look out for ${n}.`,
  shop: (n) => `A good place to ask about ${n} and to put up a poster.`,
}

/** "Build me a route to …" → the map on this page (detail: RouteAsk). Without a mode it only puts the spot on the map. */
type RouteAsk = {
  ll: LatLng
  label: string
  mode?: TravelMode
  pin?: boolean
  /** Asked in Clue's chat: draw it, but stay in the chat — Clue's answer links to the map. */
  quiet?: boolean
  /** The places list's Cancel: take the route off the map. */
  end?: boolean
}
const askRoute = (a: RouteAsk) =>
  window.dispatchEvent(new CustomEvent<RouteAsk>(ROUTE_EVENT, { detail: a }))
/** Clue → the map: open one found or spotted animal's card (detail: its report key). */
const SHOW_EVENT = "buddy:map-show"
type ShowAsk = { key: string; quiet?: boolean }
const askShow = (key: string, quiet = false) =>
  window.dispatchEvent(
    new CustomEvent<ShowAsk>(SHOW_EVENT, { detail: { key, quiet } })
  )
/** Clue's "Show the route on the map": the chat folds away and the map comes into view. */
const scrollToMap = () =>
  document
    .getElementById("ws-map-box")
    ?.scrollIntoView({ behavior: "smooth", block: "center" })

/** How to get somewhere: on foot, by car or by public transport — drawn on buddy's own map, from where you are. */
function Route({
  to,
  label,
  pin,
  className,
  after,
  fold,
}: {
  to: LatLng
  label: string
  pin?: boolean
  className?: string
  after?: () => void
  /** the phone's list of places: "Get directions" first, the ways there under it once asked */
  fold?: boolean
}) {
  const [open, setOpen] = useState(!fold)
  const [picked, setPicked] = useState<TravelMode | null>(null)
  if (!open)
    return (
      <div className={className}>
        <button
          type="button"
          aria-expanded={false}
          onClick={() => setOpen(true)}
          className={cn(
            "inline-flex h-9 cursor-pointer items-center px-4",
            PHONE_PILL
          )}
        >
          Get directions
        </button>
      </div>
    )
  return (
    <div
      className={cn("flex flex-wrap items-center gap-1.5", className)}
      aria-label="Route"
    >
      <span
        className={cn(
          "text-[12px] font-bold text-muted-foreground max-md:text-[#514b7a]",
          fold && "max-md:sr-only"
        )}
      >
        Route:
      </span>
      {TRAVEL_MODES.map(([mode, name]) => (
        <button
          key={mode}
          type="button"
          aria-pressed={fold ? picked === mode : undefined}
          onClick={() => {
            setPicked(mode)
            askRoute({ ll: to, label, mode, pin })
            after?.()
          }}
          className={cn(
            "cursor-pointer rounded-full bg-tint px-2.5 py-1 text-[12.5px] font-bold text-navy hover:bg-tint-2",
            PHONE_PILL,
            "max-md:h-9 max-md:px-3.5 max-md:py-0",
            // the way chosen: navy, as the first step's button
            picked === mode &&
              "max-md:border-[#0b1d66] max-md:bg-[#0b1d66] max-md:text-white max-md:hover:bg-[#10288b]"
          )}
        >
          {name}
        </button>
      ))}
      {/* changed your mind: fold the ways back and take the route off the map */}
      {fold && (
        <button
          type="button"
          onClick={() => {
            if (picked) askRoute({ ll: to, label, end: true })
            setPicked(null)
            setOpen(false)
          }}
          className="h-9 cursor-pointer px-2 text-[13px] font-semibold text-[#0b1d66] underline underline-offset-2"
        >
          Cancel
        </button>
      )}
    </div>
  )
}

/** "1.2 km from you" when the map knows where you are. */
const fromYou = (you: LatLng | null | undefined, to: LatLng) =>
  you ? ` · ${fmtKm(kmBetween(you, to))} from you` : ""

/** A card over the big map for whatever pin was tapped. */
function MapSheet({
  label,
  onClose,
  children,
}: {
  label: string
  onClose: () => void
  children: React.ReactNode
}) {
  return (
    <div
      className="absolute inset-x-2 bottom-2 z-[600] flex flex-col gap-2 rounded-[18px] bg-white p-3 shadow-[0_10px_30px_rgb(16_40_139/0.22)]"
      role="dialog"
      aria-label={label}
    >
      <button
        type="button"
        onClick={onClose}
        aria-label="Close"
        className="absolute top-2 right-3 cursor-pointer text-lg leading-none text-muted-foreground hover:text-navy"
      >
        ×
      </button>
      {children}
    </div>
  )
}

/** Where a found animal is now → whom an owner contacts (through buddy: no contacts are shown). */
const contactLabel = (now: string | null) =>
  /shelter/i.test(now ?? "")
    ? "Contact the shelter"
    : /vet/i.test(now ?? "")
      ? "Contact the vet clinic"
      : "Contact the finder"

function MapCard({
  c,
  km,
  ai,
  saved,
  base,
  you,
  onClose,
}: {
  c: NonNullable<ReturnType<typeof candidateFor>>
  km: number
  ai: boolean
  saved: boolean
  base: LatLng
  you?: LatLng | null
  onClose: () => void
}) {
  const dismiss = useDismiss()
  const title = cap(
    [
      c.size,
      (c.colourText || c.colour || "").toLowerCase(),
      c.breed || c.species || "animal",
    ]
      .filter(Boolean)
      .join(" ")
  )
  return (
    <div
      className="absolute inset-x-2 bottom-2 z-[600] flex flex-col gap-2 rounded-[18px] bg-white p-3 shadow-[0_10px_30px_rgb(16_40_139/0.22)]"
      role="dialog"
      aria-label={title}
    >
      <button
        type="button"
        onClick={onClose}
        aria-label="Close"
        className="absolute top-2 right-3 cursor-pointer text-lg leading-none text-muted-foreground hover:text-navy"
      >
        ×
      </button>
      <div className="flex gap-3 pr-5">
        {c.photo ? <PetPhoto src={c.photo} size={60} /> : <NoPhoto size={60} />}
        <div className="flex min-w-0 flex-col gap-0.5">
          <span className="flex flex-wrap gap-1">
            {/* in the pin's colour: found navy, spotted periwinkle */}
            <Badge
              variant={kindTag(c.kind)}
              className={cn(
                "text-[11px]",
                c.kind === "spotted" && "bg-periwinkle-2"
              )}
            >
              {kindLabel(c.kind)}
            </Badge>
            {ai && (
              <Badge variant="ai" className="text-[11px]">
                ✧ AI match
              </Badge>
            )}
            {saved && (
              <Badge variant="match" className="text-[11px]">
                ★ Saved
              </Badge>
            )}
          </span>
          <b className="text-[14.5px] leading-[18px]">{title}</b>
          <span className="text-xs leading-4 text-muted-foreground">
            {fmtWhen(c.at)} · {c.place} · {fmtKm(km)} from last seen
            {fromYou(you, c.ll!)}
          </span>
          {ai && (
            <span className="text-xs font-bold text-pink-ink">
              AI found a potential match
            </span>
          )}
          {/* found: who has the animal now, so the owner knows whom to contact; spotted: it's out there somewhere */}
          <span className="pt-0.5 text-[12.5px] leading-[17px] font-bold text-navy">
            {c.kind === "found"
              ? (c.now ?? "Someone has taken the animal in")
              : "Only seen here — nobody took the animal in. Go to the spot and look around, in widening circles."}
          </span>
        </div>
      </div>
      {c.kind === "spotted" && (
        <Route to={c.ll!} label={`where the ${title.toLowerCase()} was seen`} />
      )}
      <div className="flex flex-wrap gap-x-4 gap-y-1">
        {c.kind === "found" ? (
          <Link href={SEARCH.match(c.key)} className={textBtn}>
            {contactLabel(c.now)}
          </Link>
        ) : (
          <Link href={SEARCH.match(c.key)} className={textBtn}>
            View details
          </Link>
        )}
        {saved ? (
          <button
            type="button"
            className={textBtn}
            onClick={() => unsaveMatch(c.key)}
          >
            Unsave
          </button>
        ) : (
          <button
            type="button"
            className={textBtn}
            onClick={() => {
              saveMatch(c.key, base)
              toast("Saved for later")
            }}
          >
            Save for later
          </button>
        )}
        <button
          type="button"
          className={cn(textBtn, "text-muted-foreground")}
          onClick={() => {
            dismiss(c.key, base)
            onClose()
          }}
        >
          Not my pet
        </button>
      </div>
    </div>
  )
}

/* ---------- Nearby: one map — vets, shelters, pet shops, found / spotted animals of the same kind, AI matches.
   No "other lost pets" layer: this is the owner's map, and other people's lost pets would only confuse them — that layer is for finders. ---------- */

/** Filter colours = pin colours on the map (map-inner COLOURS). */
type Tone = HelpKind | "found" | "spotted" | "plain" | "ai"
const TONE: Record<Tone, { on: string; dot: string }> = {
  vet: { on: "bg-green text-white", dot: "bg-green" },
  shelter: { on: "bg-teal text-white", dot: "bg-teal" },
  // the Shop topic's violet (Home), apart from the periwinkle of spotted animals
  shop: { on: "bg-[#5241c0] text-white", dot: "bg-[#5241c0]" },
  found: { on: "bg-navy text-white", dot: "bg-navy" },
  spotted: { on: "bg-periwinkle-2 text-white", dot: "bg-periwinkle-2" },
  plain: { on: "bg-navy text-white", dot: "bg-periwinkle-2" },
  ai: { on: "bg-magenta text-white", dot: "bg-magenta" },
}

/** One of several, never several at once (the period, where to search from, the search area): navy words; the chosen
    one filled a soft blue (#3f6fb0, white words 5.1:1; the violet #765f9a also liked — navy and green were too loud, grey too dull) with white
    words. Inline: Safari can keep an old stylesheet. */
const DESK_CHOICE =
  "h-[34px] cursor-pointer rounded-full px-3 text-[14px] leading-5 font-semibold text-[#10288b] transition-colors outline-none hover:bg-[#f2edfa] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#765f9a]"
const deskChoiceStyle = (on: boolean) =>
  on ? { background: "#3f6fb0", color: "#fff" } : undefined
/** A computer's map filters: the site's glass in the pins' colour (chip-glass in globals.css) — white glass with the
    colour's rim and words; chosen, glass filled with the colour, a plain white ✓ for the ones you can tick several of. */
const DESK_TONE_HEX: Record<Tone, string> = {
  found: "#10288b",
  plain: "#10288b",
  spotted: "#5a6696",
  ai: "#b02fc0",
  // the DS contrast green (#178244), not the pins' bright #05a544: white words on it stay readable
  vet: "#178244",
  shelter: "#175a54",
  shop: "#5241c0",
}
/** the report types' chip: 34 high, as wide as its words, 14 px semibold */
const DESK_KIND_CHIP =
  // type scale: Small 14/20, SemiBold — firm enough to read at 14 px, lighter than a button's bold; 34 high
  "xl:h-[34px] xl:w-auto xl:gap-1.5 xl:rounded-[17px] xl:border xl:px-3 xl:py-0 xl:text-[14px] xl:leading-5 xl:font-semibold"
/** the other options' chip: the same, 34 high, 14 px semibold */
const DESK_OPTION_CHIP =
  "xl:h-[34px] xl:gap-1.5 xl:rounded-[17px] xl:border xl:px-3 xl:py-0 xl:text-[14px] xl:leading-5 xl:font-semibold"
/** the filter groups' headings and their lines */
// type scale: Section 20/28 Bold; navy as it can be pressed (it opens the group)
/** A computer: the photo's quiet text actions (Change / Remove): Label 16/24 SemiBold, underlined on hover. */
const PHOTO_ACTION =
  "cursor-pointer text-[16px] leading-6 font-semibold underline-offset-4 outline-none hover:underline focus-visible:underline disabled:cursor-wait disabled:opacity-60"
/** A computer: the glass plate (globals.css glass-card, as the matches card) in a light blue, without a hover of its
    own — only what's on it is pressed: the post or poster section and "Your next steps". */
const BLUE_GLASS = {
  "--glass": "#d8e2fb",
  "--glass-hover": "#d8e2fb",
} as React.CSSProperties
/** A computer: a section heading that folds its section ("Your next steps", the post or poster), a chevron beside
    the words in place of an "Expand section" link; underlined on hover as the filter groups' titles. */
const SECTION_HEAD_BTN =
  "group inline-flex cursor-pointer items-center gap-2 rounded-[8px] text-left outline-none hover:underline underline-offset-4 focus-visible:shadow-[0_0_0_3px_#765f9a]"
const SECTION_CHEVRON = "size-5 text-[#514b7a] group-hover:text-navy"
/** Unfold or fold a section and keep its heading where it was on screen: the browser otherwise held what is below
    still, so the section seemed to open upwards. */
function keepInPlace(el: HTMLElement, toggle: () => void) {
  const top = el.getBoundingClientRect().top
  toggle()
  requestAnimationFrame(() =>
    window.scrollBy(0, el.getBoundingClientRect().top - top)
  )
}
const DESK_GROUP_TITLE = "text-[20px] leading-[28px] font-bold text-navy"

/** "a", "a and b", "a, b and c" */
const listAnd = (xs: string[]) =>
  xs.length < 2
    ? (xs[0] ?? "")
    : `${xs.slice(0, -1).join(", ")} and ${xs[xs.length - 1]}`

/** The plain white ✓ of a chosen filter (no box round it). */
function DeskCheck({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 16 16"
      width={16}
      height={16}
      fill="none"
      aria-hidden
      className={cn("shrink-0", className)}
    >
      <path
        d="M2.8 8L6.2 11.4L13.2 4.4"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}

const TAB_NAME: Record<HelpKind, string> = {
  vet: "Vets",
  shelter: "Shelters",
  shop: "Shops",
}
const HELP_KINDS: [HelpKind, string][] = [
  ["vet", "Veterinary clinics"],
  ["shelter", "Shelters"],
  ["shop", "Pet shops"],
]

function Nearby({ d, s, base, onTool }: ToolProps) {
  const h = d.search?.help ?? { from: "last" as HelpFrom }
  const kinds = h.kinds ?? HELP_KINDS.map(([k]) => k)
  const set = mapSettings(d)
  const [note, setNote] = useState("")
  const [allPlaces, setAllPlaces] = useState(false)
  // a computer: "Places to ask" beside the map, one kind at a time, and the ways there under the one asked for
  const [tab, setTab] = useState<HelpKind>("vet")
  const [dir, setDir] = useState<string | null>(null)
  const [openKey, setOpenKey] = useState<string | null>(null)
  const [more, setMore] = useState(false)
  // the phone (Figma 2079:14826): the three report chips under the map; "Add filters" opens the rest
  const phone = usePhone()
  const [addOpen, setAddOpen] = useState(false)
  // "Places to ask" and "Search" start folded: their headings say what's chosen
  const [folds, setFolds] = useState({
    when: false,
    places: false,
    search: false,
  })
  // placing the search centre on the big map: the pet's home, or any point
  const [picking, setPicking] = useState<null | "home" | "other">(null)
  // where you are: shown on both maps once known (asked with the ⌖ button, or straight away if the browser already allows it);
  // the map follows it only after the button — the search itself stays where it is
  const [me, setMe] = useState<LatLng | null>(null)
  const [follow, setFollow] = useState(false)
  // a spot tapped on the map (or found by Clue): a pin with how to get there
  const [drop, setDrop] = useState<LatLng | null>(null)
  // the small map is a preview: a tap opens the map full screen, where pins can be tapped; ✕ or Esc closes it
  const [full, setFull] = useState(false)
  // a route from where you are, drawn on the map (components/buddy/route-trip); one at a time
  // (asked in Clue's chat: drawn without leaving the chat — Clue's answer links to the map)
  const quiet = useRef(false)
  const trips = useTrip({
    onStart: () => {
      setOpenKey(null)
      // asked from a card or the places list: bring the map into view
      if (!full && !quiet.current) scrollToMap()
      quiet.current = false
    },
    onLocated: setMe,
  })
  const { trip, go: goTrip, end: endTrip } = trips
  useEffect(() => {
    let off = false
    navigator.permissions
      ?.query({ name: "geolocation" })
      .then((st) => {
        if (st.state === "granted" && !off)
          navigator.geolocation.getCurrentPosition(
            (pos) => !off && setMe([pos.coords.latitude, pos.coords.longitude])
          )
      })
      .catch(() => {})
    return () => {
      off = true
    }
  }, [])
  // a route was asked for (a card, the places list, Clue): drawn on this map from where you are.
  // Re-attached every render, so it always uses the current state.
  useEffect(() => {
    const onRoute = (e: Event) => {
      const a = (e as CustomEvent<RouteAsk>).detail
      // only this place's route: another one on the map stays
      if (a.end) return void (trip?.label === a.label && endTrip())
      if (!a.mode) {
        endTrip()
        setDrop(a.ll)
        setOpenKey(DROP)
        return
      }
      quiet.current = !!a.quiet
      goTrip(a.ll, a.label, a.mode, !!a.pin)
    }
    // Clue: "show me the second one" — its card on the map
    const onShow = (e: Event) => {
      const a = (e as CustomEvent<ShowAsk>).detail
      endTrip()
      setOpenKey(a.key)
      if (!full && !a.quiet) scrollToMap()
    }
    window.addEventListener(ROUTE_EVENT, onRoute)
    window.addEventListener(SHOW_EVENT, onShow)
    return () => {
      window.removeEventListener(ROUTE_EVENT, onRoute)
      window.removeEventListener(SHOW_EVENT, onShow)
    }
  })
  // "seen today / this week" counts from when the page opened
  const [now] = useState(Date.now)
  const [dateOpen, setDateOpen] = useState(false)
  const closeFull = () => {
    setFull(false)
    setOpenKey(null)
    setPicking(null)
    setFollow(false)
  }
  useEffect(() => {
    if (!full) return
    const before = document.body.style.overflow
    document.body.style.overflow = "hidden"
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return
      setFull(false)
      setOpenKey(null)
      setPicking(null)
      setFollow(false)
    }
    window.addEventListener("keydown", onKey)
    return () => {
      document.body.style.overflow = before
      window.removeEventListener("keydown", onKey)
    }
  }, [full])
  const n = d.pet?.trim() || "your pet"
  const sp = speciesOf(d)
  const many = sp ? `${sp}s` : "animals"
  const setHelp = (patch: Partial<typeof h>) =>
    onSearch((x) => void (x.help = { ...h, ...patch }))
  const change = (patch: Partial<SearchMapSettings>) =>
    onSearch((x) => void (x.map = { ...set, ...patch }))
  const x = d.search
  // where to search: around where the pet went missing, its home (private), or a point the owner chose
  const homeLL = (x?.home?.ll as LatLng | undefined) ?? null
  const from = h.from === "me" ? "other" : h.from
  const origin: LatLng | null =
    from === "home" && homeLL
      ? homeLL
      : from === "other" && h.ll
        ? (h.ll as LatLng)
        : base
  const centre: "last" | "home" | "other" =
    origin === base ? "last" : (from as "home" | "other")
  const help = useNearbyHelp(origin)
  const dismissed = new Set(
    (x?.matches ?? []).filter((m) => m.status === "dismissed").map((m) => m.key)
  )
  const ai = new Set(
    activeMatches(x)
      .filter((m) => !m.fromMap)
      .map((m) => m.key)
  )
  const saved = new Set(
    (x?.matches ?? [])
      .filter((m) => m.status === "saved" || m.status === "contacted")
      .map((m) => m.key)
  )
  const aiOn = set.ai !== false
  // since the pet went missing unless another period is chosen: reports from before then don't help (an older
  // saved "any", from when Any time was offered, reads the same)
  const sinceKey = !set.since || set.since === "any" ? "lost" : set.since
  const sinceDays = {
    any: 0,
    lost: 0,
    date: 0,
    "1d": 1,
    "3d": 3,
    "7d": 7,
    "30d": 30,
  }[sinceKey]
  // the pet's species; more filters add other species and reports whose species isn't known
  const speciesOk = (species: string | null | undefined) =>
    !sp ||
    species === sp ||
    (species ? !!set.otherSpecies : !!set.unknownSpecies)
  // the search area: a circle of radiusKm around the spot, or none at all ("Search everywhere")
  const limitKm = set.everywhere ? Infinity : set.radiusKm
  const area = set.everywhere ? "anywhere" : `within ${fmtKm(set.radiusKm)}`

  // found and spotted animals on the map: by kind, species, date and the search area (AI matches always show)
  // since the pet went missing (midnight of that day), since a picked day, or the last so many days
  const after =
    sinceKey === "lost"
      ? lostOf(d).since
      : sinceKey === "date" && set.sinceDate
        ? new Date(set.sinceDate + "T00:00").getTime()
        : sinceDays
          ? now - sinceDays * 864e5
          : 0
  const listed = origin
    ? candidates(s)
        .filter((c) => !c.reunited && c.ll && !dismissed.has(c.key))
        .filter((c) => (c.kind === "found" ? set.found : set.spotted))
        .filter((c) => speciesOk(c.species) || ai.has(c.key))
        .filter((c) => !after || c.at >= after)
        .map((c) => ({ c, km: kmBetween(origin, c.ll!) }))
        .filter(({ km }) => km <= limitKm)
    : []
  // an animal Clue was asked about shows even when the filters hide it
  const asked =
    openKey && origin && !listed.some((v) => v.c.key === openKey)
      ? candidates(s).find((c) => c.key === openKey && c.ll && !c.reunited)
      : null
  const animals =
    asked && origin
      ? [...listed, { c: asked, km: kmBetween(origin, asked.ll!) }]
      : listed

  if (!origin)
    return (
      <section className="flex flex-col gap-2">
        <SectionHead id="ws-help" title="Nearby">
          Add where {n} went missing to your report to see what’s around.
        </SectionHead>
      </section>
    )

  const places =
    set.help === false ? [] : help.filter((p) => kinds.includes(p.kind))
  const pins: Pin[] = [
    // where the pet was last seen stands out: a big pin with its photo and a label that stays
    ...(base
      ? [
          {
            ll: base,
            kind: "mine" as const,
            id: LAST,
            label: `${d.pet?.trim() || "Your pet"} was last seen here`,
            permanent: true,
            photo: d.lostPhoto,
            emoji: speciesEmoji(sp),
            active: openKey === LAST,
          },
        ]
      : []),
    ...(centre !== "last"
      ? [
          {
            ll: origin,
            kind: "me" as const,
            label: centre === "home" ? "Home · private" : "Search centre",
          },
        ]
      : []),
    ...(me
      ? [
          {
            ll: me,
            kind: "you" as const,
            label: "You are here",
          },
        ]
      : []),
    ...(drop && openKey === DROP
      ? [{ ll: drop, kind: "drop" as const, id: DROP, active: true }]
      : []),
    ...(trip?.pin
      ? [{ ll: trip.to, kind: "drop" as const, active: true }]
      : []),
    ...places.map((p) => ({
      ll: p.ll,
      kind: p.kind,
      id: PLACE + p.id,
      label: p.name,
      active: openKey === PLACE + p.id,
    })),
    ...animals.map(({ c }) => ({
      ll: c.ll!,
      kind: c.kind === "found" ? ("found" as const) : ("spotted" as const),
      id: c.key,
      ai: aiOn && ai.has(c.key),
      saved: saved.has(c.key),
      active: openKey === c.key,
      label:
        aiOn && ai.has(c.key)
          ? "AI match"
          : c.kind === "found"
            ? "Found"
            : "Spotted",
    })),
  ]
  // the area fits the screen; with no area, everything shown on the map does
  const fit = set.everywhere
    ? [origin, ...animals.map(({ c }) => c.ll!)]
    : [0, 90, 180, 270].map((deg) => atBearing(origin, set.radiusKm, deg))
  const circles = [
    ...(set.everywhere
      ? []
      : [
          {
            center: origin,
            radius: set.radiusKm * 1000,
            style: "radius" as const,
          },
        ]),
    // a spotted animal was only seen there: somewhere about this spot, not at it
    ...animals
      .filter(({ c }) => c.kind === "spotted")
      .map(({ c }) => ({
        center: c.ll!,
        radius: 300,
        style: "around" as const,
      })),
  ]
  // what a tap on the big map opened: a found / spotted animal, a vet, shelter or shop, or the last-seen spot
  const openC = openKey ? animals.find((v) => v.c.key === openKey) : null
  const openPlace = openKey?.startsWith(PLACE)
    ? places.find((p) => PLACE + p.id === openKey)
    : null
  const openLast = openKey === LAST && !!base
  const openDrop = openKey === DROP ? drop : null
  const anyCard = !!(trip || openC || openPlace || openLast || openDrop)
  /** A tap on a pin opens its card (and ends a route that was shown). */
  const tapPin = (k: string) => {
    if (trip) endTrip()
    setOpenKey(k)
  }
  // a route fills the map: its ends and every 8th point (enough to frame it)
  const routeFit = trip?.route
    ? trip.route.parts
        .flatMap((p) => p.path)
        .filter((_, i, all) => i % 8 === 0 || i === all.length - 1)
    : null
  /** A tap on the map: closes the open card (or the route), or puts a pin there with how to get to it (as in map apps). */
  const tapMap = (ll: LatLng) => {
    if (trip) return endTrip()
    if (openKey) return setOpenKey(null)
    setDrop(ll)
    setOpenKey(DROP)
  }
  const chip = (on: boolean, desk = false) =>
    cn(
      "cursor-pointer rounded-full px-3 py-1.5 text-[12.5px] font-bold transition-colors xl:outline-none xl:focus-visible:outline-2 xl:focus-visible:outline-offset-2 xl:focus-visible:outline-[#765f9a]",
      on
        ? "bg-navy text-white"
        : "bg-white/85 text-navy shadow-soft hover:bg-white",
      desk && DESK_OPTION_CHIP,
      // a computer: one of several — navy words, the chosen one filled grey-violet with white words (as DESK_CHOICE)
      "xl:border-0 xl:bg-transparent xl:text-[#10288b] xl:shadow-none xl:hover:bg-[#f2edfa] xl:aria-checked:bg-[#3f6fb0] xl:aria-checked:text-white"
    )
  /** A filter in its pins' colour: filled when on; a dot of that colour when off, so the map reads at a glance. */
  const toggle = (
    on: boolean,
    label: string,
    flip: () => void,
    tone: Tone,
    desk = false
  ) => {
    const place = tone === "vet" || tone === "shelter" || tone === "shop"
    const ai = label.startsWith("✧ ")
    return (
      <button
        key={label}
        type="button"
        aria-pressed={on}
        className={cn(
          "flex cursor-pointer items-center gap-1.5 rounded-full px-3 py-1.5 text-[12.5px] font-bold transition-colors xl:outline-none xl:focus-visible:outline-2 xl:focus-visible:outline-offset-2 xl:focus-visible:outline-[#765f9a]",
          // the phone keeps its flat chips; on a computer (the panel under the title and the big map's bar) they're
          // the site's glass in the pins' colour (chip-glass in globals.css)
          on
            ? TONE[tone].on
            : "bg-white/85 text-navy shadow-soft hover:bg-white",
          desk && (place ? DESK_OPTION_CHIP : DESK_KIND_CHIP),
          "xl:border xl:chip-glass xl:shadow-none",
          // the phone: the computer's glass chips too, a little smaller
          "max-md:h-8 max-md:border max-md:chip-glass max-md:px-3 max-md:py-0 max-md:text-[13px] max-md:font-semibold max-md:shadow-none"
        )}
        style={{ "--tone": DESK_TONE_HEX[tone] } as React.CSSProperties}
        onClick={flip}
      >
        {on ? (
          <>
            <span aria-hidden className="max-md:hidden xl:hidden">
              ✓
            </span>
            <DeskCheck className="hidden max-md:block xl:block" />
          </>
        ) : (
          <i
            aria-hidden
            className={cn(
              "size-2.5 shrink-0 rounded-full",
              TONE[tone].dot,
              "max-md:hidden xl:hidden"
            )}
          />
        )}
        {ai ? (
          <span>
            <span className="max-md:hidden xl:hidden">✧ </span>
            {label.slice(2)}
          </span>
        ) : (
          label
        )}
      </button>
    )
  }
  const tripSheet = trip && (
    <TripSheet
      t={trips}
      start={base ? { ll: base, label: `where ${n} was last seen` } : undefined}
    />
  )
  // the card for the tapped pin — the same on the small map and the big one; a route replaces it
  const card = trip ? (
    tripSheet
  ) : (
    <>
      {openC && (
        <MapCard
          c={openC.c}
          km={kmBetween(base ?? origin, openC.c.ll!)}
          ai={aiOn && ai.has(openC.c.key)}
          saved={saved.has(openC.c.key)}
          base={base ?? origin}
          you={me}
          onClose={() => setOpenKey(null)}
        />
      )}
      {openPlace && (
        <MapSheet label={openPlace.name} onClose={() => setOpenKey(null)}>
          <div className="flex gap-3 pr-5">
            {/* the pin's colour, no picture (icons are drawn separately, in the site's style) */}
            <i
              aria-hidden
              className={cn(
                "mt-1 size-3.5 shrink-0 rounded-full",
                TONE[openPlace.kind].dot
              )}
            />
            <div className="flex min-w-0 flex-col gap-0.5">
              <b className="text-[14.5px] leading-[18px]">{openPlace.name}</b>
              <span className="text-xs leading-4 text-muted-foreground">
                {HELP_KINDS.find(([k]) => k === openPlace.kind)![1].replace(
                  /s$/,
                  ""
                )}{" "}
                · {fmtKm(openPlace.km)} away{fromYou(me, openPlace.ll)} ·{" "}
                {openPlace.hours}
              </span>
              <span className="pt-1 text-[13px] leading-[18px] text-navy">
                {PLACE_TIP[openPlace.kind](n)}
              </span>
            </div>
          </div>
          <Route to={openPlace.ll} label={openPlace.name} />
          <div className="flex flex-wrap gap-x-4 gap-y-1">
            {openPlace.kind !== "vet" && (
              <button
                type="button"
                className={textBtn}
                onClick={() => (closeFull(), onTool("poster"))}
              >
                Make a poster for {n}
              </button>
            )}
          </div>
        </MapSheet>
      )}
      {openLast && (
        <MapSheet
          label={`Where ${n} was last seen`}
          onClose={() => setOpenKey(null)}
        >
          <div className="flex gap-3 pr-5">
            <PetPhoto src={d.lostPhoto} emoji={speciesEmoji(sp)} size={60} />
            <div className="flex min-w-0 flex-col gap-0.5">
              <span className="flex flex-wrap gap-1">
                <PublishTag d={d} />
              </span>
              <b className="text-[14.5px] leading-[18px]">
                {d.pet?.trim() || `Your ${sp ?? "pet"}`}
              </b>
              <span className="text-xs leading-4 text-muted-foreground">
                {lastSeenText(d) || "Last seen here"}
                {base ? fromYou(me, base) : ""}
              </span>
              <span className="pt-0.5 text-xs leading-4 text-navy">
                {set.everywhere
                  ? "Showing reports everywhere."
                  : `The search area is ${fmtKm(set.radiusKm)} around this spot.`}
              </span>
            </div>
          </div>
          {base && <Route to={base} label={`where ${n} was last seen`} />}
          <div className="flex flex-wrap gap-x-4 gap-y-1">
            <button
              type="button"
              className={textBtn}
              onClick={() => (closeFull(), onTool("edit"))}
            >
              Change where or when
            </button>
            <button
              type="button"
              className={textBtn}
              onClick={() => (closeFull(), onTool("poster"))}
            >
              Make a poster
            </button>
          </div>
        </MapSheet>
      )}
      {openDrop && (
        <MapSheet label="A spot on the map" onClose={() => setOpenKey(null)}>
          <div className="flex gap-3 pr-5">
            <div className="flex min-w-0 flex-col gap-0.5">
              <b className="text-[14.5px] leading-[18px]">A spot on the map</b>
              <span className="text-xs leading-4 text-muted-foreground">
                {base
                  ? `${fmtKm(kmBetween(base, openDrop))} from where ${n} was last seen`
                  : "Tap anywhere on the map to put a pin there"}
                {fromYou(me, openDrop)}
              </span>
            </div>
          </div>
          <Route to={openDrop} label="this spot" pin />
          <div className="flex flex-wrap gap-x-4 gap-y-1">
            <button
              type="button"
              className={textBtn}
              onClick={() => {
                setHelp({
                  from: "other",
                  ll: openDrop,
                  name: "A point on the map",
                })
                setOpenKey(null)
              }}
            >
              Search around this spot
            </button>
          </div>
        </MapSheet>
      )}
    </>
  )
  /** Where to search from. Home is offered only when its place is known (never a trip to the map to set it);
      "A point on the map" opens the big map to place the point. */
  const centres = (
    [
      ["last", `Where ${n} went missing`],
      ["home", "Home"],
      ["other", "A point on the map"],
    ] as const
  ).filter(([k]) => k !== "home" || homeLL)
  const chooseCentre = (k: "last" | "home" | "other") => {
    setNote("")
    if (k === "last") return setHelp({ from: "last" })
    if (k === "home") return homeLL ? setHelp({ from: "home" }) : undefined
    setPicking(k)
    setOpenKey(null)
    setFull(true)
  }
  const placePicked = (ll: LatLng) => {
    if (picking === "home")
      onSearch(
        (y) =>
          void (
            (y.home = { ll, name: "Home" }),
            (y.help = { ...h, from: "home" })
          )
      )
    else setHelp({ from: "other", ll, name: "A point on the map" })
    setPicking(null)
  }
  const locateMe = () => {
    setNote("")
    if (!navigator.geolocation)
      return setNote("Location isn’t available in this browser.")
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setMe([pos.coords.latitude, pos.coords.longitude])
        setFollow(true)
      },
      () => setNote("Location access is off in this browser."),
      { timeout: 8000 }
    )
  }
  /** ⌖ under + / − on both maps: shows where you are and moves the map there; the search stays where it is. */
  const locate = (
    <button
      type="button"
      onClick={locateMe}
      aria-label="Show my location on the map"
      title="My location"
      className="absolute top-[86px] left-[10px] z-[650] grid size-[34px] cursor-pointer place-items-center rounded-[4px] border-2 border-black/20 bg-white bg-clip-padding text-navy hover:bg-tint"
    >
      <svg
        width="18"
        height="18"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinecap="round"
        aria-hidden
      >
        <circle cx="12" cy="12" r="4" />
        <path d="M12 2v3M12 19v3M2 12h3M19 12h3" />
      </svg>
    </button>
  )
  // the period: from the day the pet went missing, a few quick spans, or any day the owner picks
  const DATES = [
    ["lost", `Since ${nameOrKind(d)} went missing`],
    ["1d", "Today"],
    ["3d", "Last 3 days"],
    ["7d", "Last week"],
    ["30d", "Last month"],
    ["date", "From a date…"],
  ] as const
  const today = new Date().toISOString().slice(0, 10)
  const sinceLabel = () =>
    sinceKey === "date"
      ? set.sinceDate
        ? `From ${new Date(set.sinceDate + "T12:00").toLocaleDateString("en-GB", { day: "numeric", month: "long" })}`
        : "Any time"
      : (DATES.find(([k]) => k === sinceKey)?.[1] ?? "Any time")
  // "From a date…": the day field, beside the chips (the browser's own date picker); the latest day is today
  const dateField = (desk: boolean) =>
    sinceKey === "date" ? (
      <label
        className={cn(
          "flex items-center gap-2 text-[13px] text-navy",
          desk &&
            "xl:text-[16px] xl:leading-6 xl:font-semibold xl:text-[#0b1d66]"
        )}
      >
        From
        <input
          type="date"
          max={today}
          value={set.sinceDate ?? ""}
          onChange={(e) => change({ since: "date", sinceDate: e.target.value })}
          className="h-[38px] cursor-pointer rounded-[12px] border border-[#9482b0] bg-white px-3 text-[16px] font-normal text-[#0b1d66] outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#765f9a]"
        />
      </label>
    ) : null
  /** A filter group; a foldable one shows what's chosen next to its title while folded. */
  const group = (
    title: string,
    children: React.ReactNode,
    hint?: React.ReactNode,
    fold?: { key: keyof typeof folds; summary: string; desk?: string },
    /** a computer, under the section title (not over the big map): the shared heading, the "Collapse section" link
        on its right, and `always` (shown folded or not) */
    desk?: { always?: React.ReactNode }
  ) => {
    const open = !fold || folds[fold.key]
    const flip = () =>
      fold && setFolds((f) => ({ ...f, [fold.key]: !f[fold.key] }))
    return (
      <div
        className={cn(
          "flex flex-col gap-1.5",
          desk && "xl:gap-4",
          desk && fold && "xl:pt-2 xl:pb-4"
        )}
      >
        {desk && (
          <div className="hidden items-center justify-between gap-6 xl:flex">
            <h3 className={DESK_GROUP_TITLE}>{title}</h3>
            {fold && <SectionToggle open={open} onToggle={flip} />}
          </div>
        )}
        {desk && fold && !open && (
          <p className="hidden text-[16px] leading-[24px] text-[#514b7a] xl:block">
            {fold.desk ?? fold.summary}
          </p>
        )}
        {fold ? (
          <button
            type="button"
            aria-expanded={open}
            onClick={() =>
              setFolds((f) => ({ ...f, [fold.key]: !f[fold.key] }))
            }
            // computer hover (Figma Desktop / Nearby / Places to ask): a lilac highlight behind the words
            className={cn(
              "flex cursor-pointer items-baseline gap-2 self-start text-left text-navy xl:items-center xl:gap-3",
              desk && "xl:hidden"
            )}
          >
            {/* a computer (the big map's bar): Subsection 18/28 SemiBold, what's chosen in the hint grey, a chevron */}
            <b className="text-[13px] font-extrabold max-md:text-[14px] max-md:font-bold max-md:text-[#0b1d66] xl:text-[18px] xl:leading-[28px] xl:font-semibold xl:text-[#10288b]">
              {title}
            </b>
            {!open && (
              <span className="text-[12.5px] text-muted-foreground max-md:text-[#514b7a] xl:text-[16px] xl:leading-6 xl:text-[#514b7a]">
                {fold.summary}
              </span>
            )}
            <span aria-hidden className="text-[12px] xl:hidden">
              {open ? "▴" : "▾"}
            </span>
            <DisclosureChevron
              open={open}
              className="hidden text-[#514b7a] xl:block"
            />
          </button>
        ) : (
          <b
            className={cn(
              "text-[13px] font-extrabold text-navy xl:text-[18px] xl:leading-[28px] xl:font-semibold xl:text-[#0b1d66]",
              desk && "xl:hidden"
            )}
          >
            {title}
          </b>
        )}
        {open && children}
        {open && hint && (
          <p
            className={cn(
              "text-[12.5px] leading-[17px] text-muted-foreground max-md:text-[#514b7a] xl:text-[16px] xl:leading-[24px] xl:text-[#514b7a]"
            )}
          >
            {hint}
          </p>
        )}
        {desk?.always && <div className="hidden xl:block">{desk.always}</div>}
      </div>
    )
  }
  /** The map's filters in four groups — reports about animals, when they were found or seen, places to ask, and the search itself —
      under the section title, and the same (smaller) above the full-screen map. */
  const filters = (onMap: boolean, rest = false) => {
    const row = onMap
      ? // a computer: the page's chips (Label 16/24, 38 high) — the big map's bar looks as the page does
        "flex flex-wrap gap-1 *:px-2.5 *:py-1 *:text-[12px] xl:items-center xl:gap-2 xl:*:h-[34px] xl:*:px-3 xl:*:py-0 xl:*:text-[14px] xl:*:leading-5 xl:*:font-semibold"
      : "flex flex-wrap gap-1.5 xl:items-center xl:gap-3"
    // a computer, under the section title: Figma's map filter panel; over the big map they stay small
    const desk = !onMap
    const dg = desk ? {} : undefined
    return (
      <div
        className={cn("flex flex-col", onMap ? "gap-2.5" : "gap-4 xl:gap-6")}
      >
        {rest && (
          <div className={row}>
            {sp &&
              toggle(
                !!set.otherSpecies,
                "Other animals",
                () => change({ otherSpecies: !set.otherSpecies }),
                "plain",
                desk
              )}
            {toggle(
              !!set.unknownSpecies,
              "Animal not known",
              () => change({ unknownSpecies: !set.unknownSpecies }),
              "plain",
              desk
            )}
          </div>
        )}
        {!rest &&
          group(
            `Reports about ${many}`,
            <>
              <div className={row}>
                {toggle(
                  set.found,
                  `Found ${many} · taken in`,
                  () => change({ found: !set.found }),
                  "found",
                  desk
                )}
                {toggle(
                  set.spotted,
                  `Spotted ${many} · still out`,
                  () => change({ spotted: !set.spotted }),
                  "spotted",
                  desk
                )}
                {/* highlights only: AI matches stay among the found and spotted, marked ✧ */}
                {toggle(
                  aiOn,
                  "✧ Highlight AI matches",
                  () => change({ ai: !aiOn }),
                  "ai",
                  desk
                )}
                <button
                  type="button"
                  aria-expanded={more}
                  onClick={() => setMore(!more)}
                  className={cn(
                    textBtn,
                    "px-1 text-[12.5px]",
                    cn(DESK_LINK_XL, "xl:px-0")
                  )}
                >
                  <span className="xl:hidden">
                    {more ? "Fewer filters ▴" : "More filters ▾"}
                  </span>
                  <span className="hidden xl:inline">
                    {more ? "Fewer filters" : "More filters"}
                  </span>
                </button>
              </div>
              {more && (
                <>
                  <div className={row}>
                    {sp &&
                      toggle(
                        !!set.otherSpecies,
                        "Other animals",
                        () => change({ otherSpecies: !set.otherSpecies }),
                        "plain",
                        desk
                      )}
                    {toggle(
                      !!set.unknownSpecies,
                      "Animal not known",
                      () => change({ unknownSpecies: !set.unknownSpecies }),
                      "plain",
                      desk
                    )}
                  </div>
                </>
              )}
            </>,
            <>
              <b className="font-bold text-navy">Found</b> — someone has taken
              the animal in: contact them.{" "}
              <b className="font-bold text-navy">Spotted</b> — only seen there,
              nobody took it: go to the spot and look around.
            </>,
            undefined,
            dg
          )}
        {/* its own folded group: when the animal was found or seen — not mixed with which animals */}
        {group(
          `When they were found or seen`,
          <div
            role="radiogroup"
            aria-label="When they were found or seen"
            className={row}
          >
            {DATES.map(([k, label]) => (
              <button
                key={k}
                type="button"
                role="radio"
                aria-checked={sinceKey === k}
                className={chip(sinceKey === k, desk)}
                onClick={() =>
                  change(
                    k === "date"
                      ? { since: k, sinceDate: set.sinceDate ?? today }
                      : { since: k }
                  )
                }
              >
                {label}
              </button>
            ))}
            {dateField(desk)}
          </div>,
          undefined,
          {
            key: "when",
            summary: sinceLabel(),
          },
          dg
        )}
        {group(
          "Places to ask",
          <div className={row}>
            {HELP_KINDS.map(([k, label]) => {
              const on = set.help !== false && kinds.includes(k)
              return toggle(
                on,
                label,
                () => {
                  if (set.help === false) change({ help: true })
                  setHelp({
                    kinds: on
                      ? kinds.filter((y) => y !== k)
                      : [...new Set([...kinds, k])],
                  })
                },
                k,
                desk
              )
            })}
          </div>,
          onMap
            ? undefined
            : `Call or drop in: they may know about ${n}. Ask if you can leave a poster.`,
          {
            key: "places",
            summary:
              set.help === false || !kinds.length
                ? "none shown"
                : HELP_KINDS.filter(([k]) => kinds.includes(k))
                    .map(([, l]) => (l === "Veterinary clinics" ? "Vets" : l))
                    .join(", "),
            // a computer, folded: "Veterinary clinics, shelters and pet shops"
            desk:
              set.help === false || !kinds.length
                ? "None shown on the map"
                : listAnd(
                    HELP_KINDS.filter(([k]) => kinds.includes(k)).map(
                      ([, l], i) => (i ? l.toLowerCase() : l)
                    )
                  ),
          },
          dg
        )}
        {group(
          "Search",
          <>
            <div role="radiogroup" aria-label="Search around" className={row}>
              {centres.map(([k, label]) => (
                <button
                  key={k}
                  type="button"
                  role="radio"
                  aria-checked={centre === k}
                  className={chip(centre === k, desk)}
                  onClick={() => chooseCentre(k)}
                >
                  {label}
                </button>
              ))}
            </div>
            <div className="xl:hidden">{radius}</div>
            {/* a computer, over the big map: the same search-area switch as under the section title */}
            {!desk && <div className="hidden xl:block">{deskRadius}</div>}
          </>,
          centre === "home"
            ? "Home stays private: it’s never shown on your report."
            : undefined,
          {
            key: "search",
            summary: [
              centre === "last"
                ? `around where ${n} went missing`
                : centre === "home"
                  ? "around home"
                  : "around a point on the map",
              set.everywhere ? "everywhere" : fmtKm(set.radiusKm),
            ].join(" · "),
            desk: `Search from: ${
              centre === "last"
                ? `Where ${n} went missing`
                : centre === "home"
                  ? "Home"
                  : "A point on the map"
            }`,
          },
          // a computer: the search area and its action stay in view, folded or not, side by side
          desk ? { always: deskRadius } : undefined
        )}
        {note && (
          <span className="text-xs font-semibold text-magenta">{note}</span>
        )}
      </div>
    )
  }
  // the search area, and next to it the way out of it: search everywhere (and back)
  const radius = set.everywhere ? (
    <div className="flex items-center gap-3 text-[13px] font-bold">
      <span className="min-w-0 flex-1">Searching everywhere</span>
      <button
        type="button"
        onClick={() => change({ everywhere: false })}
        className="shrink-0 cursor-pointer rounded-full bg-white px-3 py-1.5 text-[12.5px] font-bold text-navy shadow-soft hover:bg-tint"
      >
        Set a search area
      </button>
    </div>
  ) : (
    <div className="flex items-center gap-3 text-[13px] font-bold">
      <label className="flex min-w-0 flex-1 items-center gap-3">
        <span className="shrink-0">Within {fmtKm(set.radiusKm)}</span>
        <input
          type="range"
          min={0.5}
          max={10}
          step={0.5}
          value={set.radiusKm}
          onChange={(e) => change({ radiusKm: +e.target.value })}
          className="min-w-0 flex-1 accent-navy"
          aria-label="How far around"
        />
      </label>
      <button
        type="button"
        onClick={() => change({ everywhere: true })}
        className="shrink-0 cursor-pointer rounded-full bg-white px-3 py-1.5 text-[12.5px] font-bold text-navy shadow-soft hover:bg-tint"
      >
        <span aria-hidden>× </span>Search everywhere
      </button>
    </div>
  )
  // a computer (Figma 1653:552): "Search area: Everywhere" with "Set search area" right beside it, never at the far edge
  // a computer: the search area is a switch — Everywhere or an area (the Choice control, as the period); with an
  // area, how far around it goes on the slider under it
  const deskRadius = (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-4">
        <span
          id="ws-area-label"
          className="text-[16px] leading-[24px] font-semibold text-[#0b1d66]"
        >
          Search area
        </span>
        <div
          role="radiogroup"
          aria-labelledby="ws-area-label"
          className="flex flex-wrap items-center gap-2"
        >
          {(
            [
              [true, "Everywhere"],
              [false, "Set search area"],
            ] as const
          ).map(([everywhere, label]) => (
            <button
              key={label}
              type="button"
              role="radio"
              aria-checked={!!set.everywhere === everywhere}
              className={DESK_CHOICE}
              style={deskChoiceStyle(!!set.everywhere === everywhere)}
              onClick={() => change({ everywhere })}
            >
              {label}
            </button>
          ))}
        </div>
      </div>
      {!set.everywhere && (
        <div className="flex items-center gap-4">
          <input
            type="range"
            min={0.5}
            max={10}
            step={0.5}
            value={set.radiusKm}
            onChange={(e) => change({ radiusKm: +e.target.value })}
            className="w-[240px] accent-navy"
            aria-label="How far around"
          />
          <span className="text-[16px] leading-[24px] text-[#0b1d66]">
            Within {fmtKm(set.radiusKm)}
          </span>
        </div>
      )}
    </div>
  )
  // a computer: the places beside the map, one kind at a time — only the kinds switched on in "Places to ask" above,
  // so the list and the map's pins always agree
  const shownKinds = HELP_KINDS.map(([k]) => k).filter(
    (k) => set.help !== false && kinds.includes(k)
  )
  const at = shownKinds.includes(tab) ? tab : shownKinds[0]
  const tabbed = at ? places.filter((p) => p.kind === at) : []
  const placesPanel = (
    <div className="flex flex-col gap-1">
      <h3 className="text-section lg:text-[22px] lg:leading-[26px]">
        Places to ask
      </h3>
      <div
        role="tablist"
        aria-label="Places to ask"
        className="mt-2 flex gap-7 border-b border-line"
      >
        {shownKinds.map((k) => (
          <button
            key={k}
            type="button"
            role="tab"
            aria-selected={at === k}
            onClick={() => {
              setTab(k)
              setAllPlaces(false)
              setDir(null)
            }}
            className={cn(
              "-mb-px cursor-pointer border-b-2 pb-2.5 text-[15px] font-bold transition-colors",
              at === k
                ? "border-navy text-navy"
                : "border-transparent text-muted-foreground hover:text-navy"
            )}
          >
            {TAB_NAME[k]}
          </button>
        ))}
      </div>
      {tabbed.length ? (
        <ul className="flex flex-col divide-y divide-line">
          {(allPlaces ? tabbed : tabbed.slice(0, 3)).map((p) => (
            <li key={p.id} className="flex flex-col gap-2 py-3.5">
              <div className="flex items-start gap-3">
                <i
                  aria-hidden
                  className={cn(
                    "mt-1.5 size-3 shrink-0 rounded-full",
                    TONE[p.kind].dot
                  )}
                />
                <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <b className="text-[15.5px] leading-[20px]">{p.name}</b>
                  <span className="text-[13.5px] leading-[18px] text-muted-foreground">
                    {fmtKm(p.km)}
                    {fromYou(me, p.ll)} · {p.hours}
                  </span>
                </span>
                <button
                  type="button"
                  aria-expanded={dir === p.id}
                  onClick={() => setDir(dir === p.id ? null : p.id)}
                  className={cn(
                    textBtn,
                    "flex shrink-0 items-center gap-1 pt-0.5 text-[13.5px] underline",
                    // computer hover (Figma Desktop / Nearby / Directions): a lilac highlight behind the link
                    "xl:-mx-1 xl:rounded-[4px] xl:px-1 xl:hover:bg-[#d6c4f2]"
                  )}
                >
                  Directions
                  {/* eslint-disable-next-line @next/next/no-img-element -- small static icon */}
                  <img
                    src="/assets/arrow-ne.svg"
                    alt=""
                    width={15}
                    height={15}
                  />
                </button>
              </div>
              {dir === p.id && (
                <Route to={p.ll} label={p.name} className="pl-6" />
              )}
            </li>
          ))}
        </ul>
      ) : (
        <p className="py-4 text-[14px] text-muted-foreground">
          {at
            ? `No ${TAB_NAME[at].toLowerCase()} found nearby.`
            : "Vets, shelters and pet shops are switched off in Places to ask."}
        </p>
      )}
      {tabbed.length > 3 && (
        <button
          type="button"
          aria-expanded={allPlaces}
          onClick={() => setAllPlaces(!allPlaces)}
          className={cn(textBtn, "self-start pt-1 text-[14px]")}
        >
          {allPlaces ? "Show fewer ▴" : `Show ${tabbed.length - 3} more ▾`}
        </button>
      )}
      <p className="pt-3 text-xs text-muted-foreground">
        Demo places: buddy doesn’t have a real directory of organisations, phone
        numbers or opening hours yet.
      </p>
    </div>
  )
  /* computer: Map filters · Complete interactive panel (Figma 1893:13053 · 1897:13762). The report types stay in
     view; More filters opens the full panel, where each group opens from its heading and chevron. Period and the
     search origin are single choices, places several. Folding a group or the panel keeps what's chosen, and the line under the filters always says what's chosen. */
  const allKinds = HELP_KINDS.map(([k]) => k)
  const placesOn = set.help !== false ? kinds : []
  const filterSummary = [
    sinceLabel(),
    !placesOn.length
      ? "No places"
      : placesOn.length === allKinds.length
        ? "All places"
        : HELP_KINDS.filter(([k]) => placesOn.includes(k))
            .map(([k]) => TAB_NAME[k])
            .join(", "),
    `From: ${centre === "last" ? "Last seen area" : centre === "home" ? "Home" : "A point on the map"}`,
    set.everywhere ? "Everywhere" : `Within ${fmtKm(set.radiusKm)}`,
  ].join(" · ")
  const deskGroup = (
    key: keyof typeof folds,
    title: string,
    summary: string,
    body: React.ReactNode
  ) => {
    const open = folds[key]
    return (
      // no lines between the groups (lines only between sections, never inside one): a little more air instead
      <div className="flex flex-col gap-3 pt-2 first:pt-0">
        <h3>
          <button
            type="button"
            aria-expanded={open}
            aria-controls={`ws-filter-${key}`}
            onClick={() => setFolds((f) => ({ ...f, [key]: !f[key] }))}
            className="group flex cursor-pointer items-center gap-2 rounded-[8px] text-left text-navy outline-none focus-visible:shadow-[0_0_0_3px_#765f9a]"
          >
            <span
              className={cn(
                DESK_GROUP_TITLE,
                "underline-offset-4 group-hover:underline"
              )}
            >
              {title}
            </span>
            <DisclosureChevron
              open={open}
              className="text-[#514b7a] group-hover:text-navy"
            />
          </button>
        </h3>
        {open ? (
          <div id={`ws-filter-${key}`} className="flex flex-col gap-4">
            {body}
          </div>
        ) : (
          <p className="text-[16px] leading-[24px] text-[#514b7a]">{summary}</p>
        )}
      </div>
    )
  }
  // (Figma 1897:13239 "Map filters · Complete interactive panel": chips 16 from the top, the filter buttons 20 under
  // them in a 100 px row, the current selection 20 under that, 16 at the bottom)
  const deskFilters = (
    <div className="hidden flex-col gap-5 pb-4 xl:flex">
      <div className="flex flex-wrap items-center gap-3">
        {toggle(
          set.found,
          `Found ${many} · taken in`,
          () => change({ found: !set.found }),
          "found",
          true
        )}
        {toggle(
          set.spotted,
          `Spotted ${many} · still out`,
          () => change({ spotted: !set.spotted }),
          "spotted",
          true
        )}
        {/* highlights only: AI matches stay among the found and spotted, marked ✧ */}
        {toggle(
          aiOn,
          "✧ Highlight AI matches",
          () => change({ ai: !aiOn }),
          "ai",
          true
        )}
        {/* Design system: Desktop / Map filters / Complete expanded panel (Figma 1651:552) — More filters is a link in
            the chips' own row, not a row of its own (no Reset filters: it was unclear what it did) */}
        <button
          type="button"
          aria-expanded={more}
          aria-controls="ws-filter-panel"
          onClick={() => setMore(!more)}
          className={cn(DESK_LINK, "ml-1")}
        >
          {more ? "Fewer filters" : "More filters"}
        </button>
      </div>
      {/* what the two kinds mean, under the chips (Figma 1651:552) */}
      {/* a hint: contrast/secondary, Body compact 16/24 */}
      <p className="-mt-3 text-[16px] leading-[24px] text-[#514b7a]">
        Found — someone has taken the animal in: contact them. Spotted — only
        seen there: go to the spot and look around.
      </p>
      {more && (
        <div id="ws-filter-panel" className="flex flex-col gap-5">
          <div className="flex flex-wrap items-center gap-3">
            {sp &&
              toggle(
                !!set.otherSpecies,
                "Other animals",
                () => change({ otherSpecies: !set.otherSpecies }),
                "plain",
                true
              )}
            {toggle(
              !!set.unknownSpecies,
              "Animal not known",
              () => change({ unknownSpecies: !set.unknownSpecies }),
              "plain",
              true
            )}
          </div>
          {deskGroup(
            "when",
            "When they were found or seen",
            sinceLabel(),
            // Design system: Desktop / Controls / Choice (Figma 1702:9597) — one period at a time, so not the filter
            // chips (those can be on together): navy words, the chosen one on a lilac pill. "From a date…" opens the
            // site's own calendar (Desktop / Forms / Date picker, 2003:13832).
            <div
              role="radiogroup"
              aria-label="When they were found or seen"
              className="flex flex-wrap items-center gap-2"
            >
              {DATES.map(([k, label]) => {
                const on = sinceKey === k
                const cls = DESK_CHOICE
                const style = deskChoiceStyle(on)
                return k === "date" ? (
                  <div key={k} className="relative">
                    <button
                      type="button"
                      role="radio"
                      id="ws-since-date"
                      aria-checked={on}
                      className={cls}
                      style={style}
                      onClick={() => setDateOpen(!dateOpen)}
                    >
                      {on && set.sinceDate ? sinceLabel() : label}
                    </button>
                    {dateOpen && (
                      <DatePicker
                        value={set.sinceDate ?? null}
                        max={today}
                        labelledBy="ws-since-date"
                        onPick={(day) => {
                          change({ since: "date", sinceDate: day })
                          setDateOpen(false)
                        }}
                        onClose={() => setDateOpen(false)}
                      />
                    )}
                  </div>
                ) : (
                  <button
                    key={k}
                    type="button"
                    role="radio"
                    aria-checked={on}
                    className={cls}
                    style={style}
                    onClick={() => change({ since: k })}
                  >
                    {label}
                  </button>
                )
              })}
            </div>
          )}
          {deskGroup(
            "places",
            "Places to ask",
            set.help === false || !kinds.length
              ? "None shown on the map"
              : listAnd(
                  HELP_KINDS.filter(([k]) => kinds.includes(k)).map(
                    ([, l], i) => (i ? l.toLowerCase() : l)
                  )
                ),
            <>
              <div className="flex flex-wrap items-center gap-3">
                {HELP_KINDS.map(([k, label]) => {
                  const on = set.help !== false && kinds.includes(k)
                  return toggle(
                    on,
                    label,
                    () => {
                      if (set.help === false) change({ help: true })
                      setHelp({
                        kinds: on
                          ? kinds.filter((y) => y !== k)
                          : [...new Set([...kinds, k])],
                      })
                    },
                    k,
                    true
                  )
                })}
              </div>
              <p className="text-[16px] leading-[24px] text-[#514b7a]">
                Call or drop in: they may know about {n}. Ask if you can leave a
                poster.
              </p>
            </>
          )}
          {deskGroup(
            "search",
            "Search",
            `Search from: ${centre === "last" ? `Where ${n} went missing` : centre === "home" ? "Home" : "A point on the map"}`,
            <>
              {/* one place to search from: the Choice control, as the period */}
              <div
                role="radiogroup"
                aria-label="Search around"
                className="flex flex-wrap items-center gap-2"
              >
                {centres.map(([k, label]) => (
                  <button
                    key={k}
                    type="button"
                    role="radio"
                    aria-checked={centre === k}
                    className={DESK_CHOICE}
                    style={deskChoiceStyle(centre === k)}
                    onClick={() => chooseCentre(k)}
                  >
                    {label}
                  </button>
                ))}
              </div>
              {centre === "home" && (
                <p className="text-[16px] leading-[24px] text-[#514b7a]">
                  Home stays private: it’s never shown on your report.
                </p>
              )}
              {deskRadius}
            </>
          )}
        </div>
      )}
      <div className="flex flex-wrap items-center gap-6">
        {/* plain text, not a control: navigation/label, Body compact 16/24 */}
        <p
          className="text-[16px] leading-[24px] text-[#0b1d66]"
          aria-live="polite"
        >
          {filterSummary}
        </p>
        {/* the open Search group has its own "Set search area" right there: not a second one */}
        {!(more && folds.search) && (
          <button
            type="button"
            onClick={() => {
              if (set.everywhere) change({ everywhere: false })
              setMore(true)
              setFolds((f) => ({ ...f, search: true }))
              setTimeout(
                () =>
                  document
                    .getElementById("ws-filter-search")
                    ?.scrollIntoView({ behavior: "smooth", block: "center" }),
                60
              )
            }}
            className={cn(deskBtn.secondary, "h-11 w-[180px] xl:h-11")}
          >
            Set search area
          </button>
        )}
      </div>
      {note && (
        <span className="text-[14px] font-semibold text-magenta">{note}</span>
      )}
    </div>
  )
  return (
    <section
      className={cn("flex flex-col gap-3 lg:gap-5 xl:gap-4", PHONE_CARD)}
    >
      <SectionHead
        id="ws-help"
        title={
          phone ? (
            `${d.pet?.trim() ? `${d.pet.trim()}’s` : `Your ${sp ?? "pet"}’s`} trail`
          ) : (
            <>
              <span className="max-md:hidden xl:hidden">Nearby</span>
              <span className="hidden max-md:inline xl:inline">
                Search nearby
              </span>
            </>
          )
        }
        titleClass="max-md:text-[18px] max-md:leading-7 max-md:font-semibold max-md:tracking-[-0.44px] max-md:text-[#050133] lg:text-[24px] lg:leading-[28px] xl:text-[24px] xl:leading-[32px] xl:font-bold xl:text-d-title"
        textClass="max-md:mt-3.5 max-md:text-[13.5px] max-md:leading-[19px] max-md:text-[#514b7a] lg:text-[15px] lg:leading-[21px] xl:hidden"
      >
        <span className="lg:hidden">
          Two things to do here: look through reports of found and spotted{" "}
          {many}, and ask at vets, shelters and pet shops nearby.
        </span>
        <span className="hidden lg:inline">
          Explore found and spotted {many}, and places that may be able to help.
        </span>
      </SectionHead>
      {/* (computer: out of the flow, so it adds no gap of its own) */}
      <span id="ws-map" className="scroll-mt-24 xl:absolute" />
      {!phone && <div className="xl:hidden">{filters(false)}</div>}
      {deskFilters}
      {/* a computer: the map on the left, the places to ask on the right (Figma: 700 and 500 wide, 40 apart) */}
      <div className="flex flex-col gap-3 lg:grid lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)] lg:items-start lg:gap-x-9 xl:grid-cols-[minmax(0,700fr)_minmax(0,500fr)] xl:gap-x-10">
        <div className="flex flex-col gap-3">
          {/* isolate: the map's own buttons stay under the tab bar and Clue when the page scrolls */}
          <div id="ws-map-box" className="relative isolate">
            <BuddyMap
              className="h-[300px] md:h-[400px] xl:h-[451px]"
              center={follow && me ? me : origin}
              zoom={follow && me ? 15 : 14}
              fit={routeFit ?? (follow && me ? undefined : fit)}
              pins={pins}
              circles={circles}
              route={trip?.route?.parts}
              fitBottom={trip ? 180 : undefined}
              onPinClick={tapPin}
              onPick={full ? undefined : tapMap}
              still
            />
            {/* the card covers most of the small map: ⌖ comes back when it's closed */}
            {!anyCard && (
              <div className="contents max-md:[&>button]:top-[124px]">
                {locate}
              </div>
            )}
            {!full && anyCard && card}
            <button
              type="button"
              onClick={() => setFull(true)}
              className={cn(
                "absolute top-2.5 right-2.5 z-[550] flex cursor-pointer items-center gap-1.5 rounded-full bg-navy px-3.5 py-2 text-[13px] font-bold text-white shadow-[var(--btn-shadow)] hover:bg-navy-dark",
                // computer: Secondary (Figma 1666:8404 — white, a navy label on hover too)
                deskBtn.secondary,
                "xl:h-10 xl:w-[158px] xl:px-3 xl:text-[14px]",
                // the phone (Figma 2079:14826): a square button under + / −, like the map's own
                "max-md:top-[86px] max-md:right-auto max-md:left-[10px] max-md:grid max-md:size-[34px] max-md:place-items-center max-md:rounded-[4px] max-md:border-2 max-md:border-black/20 max-md:bg-white max-md:bg-clip-padding max-md:p-0 max-md:text-[#0b1d66] max-md:shadow-none max-md:hover:bg-tint"
              )}
              aria-label="Open the map"
            >
              <span className="contents xl:hidden">
                <ExpandIcon />
              </span>
              <span className="max-md:sr-only">Open the map</span>
            </button>
          </div>
          {full && (
            <div
              role="dialog"
              aria-modal="true"
              aria-label="Search map"
              className="fixed inset-0 z-[900] flex flex-col bg-background"
            >
              {/* the same filters as on the page, in a bar above the map — not floating on it */}
              {/* a computer: the page's own look — a white surface, the content as wide as the page's */}
              <div className="relative z-10 flex max-h-[48svh] shrink-0 flex-col gap-2 overflow-y-auto bg-background px-3 pt-[max(12px,env(safe-area-inset-top))] pb-3 shadow-[0_6px_18px_rgb(16_40_139/0.12)] xl:max-h-[56svh] xl:bg-white xl:px-10 xl:pt-6 xl:pb-6 xl:shadow-[0_6px_18px_rgb(16_40_139/0.08)]">
                <div className="mx-auto flex w-full max-w-[720px] items-start gap-2 xl:max-w-[1240px] xl:gap-8">
                  <div className="flex min-w-0 flex-1 flex-col gap-1">
                    {filters(true)}
                  </div>
                  <button
                    type="button"
                    onClick={closeFull}
                    autoFocus
                    aria-label="Close the map"
                    className="grid size-10 shrink-0 cursor-pointer place-items-center rounded-full bg-navy text-white shadow-soft hover:bg-navy/90 xl:bg-transparent xl:text-[#10288b] xl:shadow-none xl:hover:bg-[#ece6f8]"
                  >
                    <svg
                      width="16"
                      height="16"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2.8"
                      strokeLinecap="round"
                      aria-hidden
                    >
                      <path d="M6 6l12 12M18 6L6 18" />
                    </svg>
                  </button>
                </div>
              </div>
              <div className="relative min-h-0 flex-1">
                <BuddyMap
                  className="size-full! rounded-none! shadow-none!"
                  center={follow && me ? me : origin}
                  zoom={follow && me ? 15 : 14}
                  fit={routeFit ?? (follow && me ? undefined : fit)}
                  pins={pins}
                  circles={circles}
                  route={trip?.route?.parts}
                  fitBottom={trip ? 230 : undefined}
                  onPinClick={picking ? undefined : tapPin}
                  onPick={picking ? placePicked : tapMap}
                  wheelZoom
                />
                {locate}
                {picking && (
                  <div className="absolute inset-x-3 top-3 z-[700] mx-auto flex max-w-[520px] items-center gap-3 rounded-[18px] bg-navy px-4 py-2.5 text-[13.5px] font-bold text-white shadow-soft">
                    <span className="min-w-0 flex-1">
                      {picking === "home"
                        ? `Tap the map where ${n}’s home is — it stays private.`
                        : "Tap the map where you want to search around."}
                    </span>
                    <button
                      type="button"
                      onClick={() => setPicking(null)}
                      className="shrink-0 cursor-pointer text-[13px] underline"
                    >
                      Cancel
                    </button>
                  </div>
                )}
                {anyCard && (
                  <div className="absolute inset-x-0 bottom-[max(12px,env(safe-area-inset-bottom))] z-[700] mx-auto max-w-[520px] px-1">
                    <div className="relative h-0">{card}</div>
                  </div>
                )}
              </div>
            </div>
          )}
          {phone && (
            <div className="flex flex-col gap-[7px] pt-1">
              <div className="flex items-center justify-between gap-3">
                <h3 className="text-[16px] leading-6 font-bold text-[#0b1d66]">
                  Filters
                </h3>
                <button
                  type="button"
                  aria-expanded={addOpen}
                  onClick={() => setAddOpen(!addOpen)}
                  className="cursor-pointer text-[14px] leading-5 font-semibold text-[#0b1d66] underline-offset-2 hover:underline"
                >
                  {addOpen ? "Fewer filters" : "+ Add filters"}
                </button>
              </div>
              <div className="flex gap-1.5">
                {(
                  [
                    [
                      set.found,
                      `Found ${many}`,
                      () => change({ found: !set.found }),
                      "#0b1d66",
                    ],
                    [
                      set.spotted,
                      `Spotted ${many}`,
                      () => change({ spotted: !set.spotted }),
                      "#8090cb",
                    ],
                    [
                      aiOn,
                      "✧ AI matches",
                      () => change({ ai: !aiOn }),
                      "#8120bd",
                    ],
                  ] as const
                ).map(([on, label, flip, hex]) => (
                  <button
                    key={label}
                    type="button"
                    aria-pressed={on}
                    onClick={flip}
                    className="h-[31px] min-w-0 flex-1 cursor-pointer truncate rounded-full border px-1 text-[12px] font-bold"
                    style={
                      on
                        ? { background: hex, borderColor: hex, color: "#fff" }
                        : {
                            background: "#fff",
                            borderColor: "#dfd9fc",
                            color: "#0b1d66",
                          }
                    }
                  >
                    {label}
                  </button>
                ))}
              </div>
              {addOpen && (
                <div className="flex flex-col gap-4 pt-2">
                  <p className="text-[12.5px] leading-[17px] text-[#514b7a]">
                    <b className="font-bold text-[#0b1d66]">Found</b> — someone
                    has taken the animal in: contact them.{" "}
                    <b className="font-bold text-[#0b1d66]">Spotted</b> — only
                    seen there: go to the spot and look around.
                  </p>
                  {filters(false, true)}
                </div>
              )}
            </div>
          )}
          <p className="text-[12.5px] leading-[17px] text-muted-foreground max-md:text-[#514b7a]">
            <span className="font-bold text-magenta max-md:text-[#8120bd]">
              ✧
            </span>{" "}
            = <span className="xl:hidden">AI</span>
            <span className="hidden xl:inline">AI-Clue</span> found a potential
            match · <span className="font-bold text-teal">★</span> = saved.{" "}
            <span className="xl:hidden">
              Tap a found or spotted animal to see it. Drag the map to move it —
              on a phone, hold a finger on it first.
            </span>
            <span className="hidden xl:inline">
              Select an animal to view its report. Drag the map to explore.
            </span>{" "}
            {animals.length
              ? `${plural(animals.length, `found or spotted ${sp ?? "animal"}`, `found or spotted ${many}`)} ${area}.`
              : `No found or spotted ${many} ${area} yet.`}
          </p>
        </div>
        <div className="hidden lg:block">{placesPanel}</div>
        <div className="flex flex-col gap-3 lg:hidden">
          {places.length > 0 && (
            <ul className="flex flex-col divide-y divide-line border-y border-line max-md:mt-3 max-md:gap-1 max-md:divide-y-0 max-md:border-y-0">
              {(allPlaces ? places : places.slice(0, 3)).map((p) => (
                <li
                  key={p.id}
                  className="flex items-start gap-3 py-3 max-md:py-3.5"
                >
                  <i
                    aria-hidden
                    className={cn(
                      "mt-1 size-3 shrink-0 rounded-full",
                      TONE[p.kind].dot
                    )}
                  />
                  <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                    <b className="text-sm leading-[18px] max-md:text-[#0b1d66]">
                      {p.name}
                    </b>
                    <span className="text-xs text-muted-foreground max-md:text-[#514b7a]">
                      {HELP_KINDS.find(([k]) => k === p.kind)![1].replace(
                        /s$/,
                        ""
                      )}{" "}
                      · {fmtKm(p.km)} away{fromYou(me, p.ll)} · {p.hours}
                    </span>
                    <Route to={p.ll} label={p.name} className="pt-1" fold />
                  </span>
                </li>
              ))}
            </ul>
          )}
          {/* the 3 nearest; the rest folded */}
          {places.length > 3 && (
            <button
              type="button"
              aria-expanded={allPlaces}
              onClick={() => setAllPlaces(!allPlaces)}
              className={cn(
                textBtn,
                "self-start text-[13px] max-md:text-[#0b1d66]"
              )}
            >
              {allPlaces ? "Show fewer ▴" : `Show ${places.length - 3} more ▾`}
            </button>
          )}
          <p className="text-xs text-muted-foreground max-md:text-[#514b7a]">
            Vets, shelters and shops are demo places: buddy doesn’t have a real
            directory of organisations, phone numbers or opening hours yet.
          </p>
        </div>
      </div>
    </section>
  )
}

/* ---------- Recommended next steps: adapts to the situation, ticks only what the app can know ---------- */

function NextSteps({
  d,
  groups,
  onTool,
  title = "Recommended next steps",
}: ToolProps & { title?: string }) {
  const steps = nextSteps(d, groups.fresh.length)
  const done = steps.filter((x) => x.done).length
  const first = steps.find((x) => !x.done)?.id
  // folded by default: only the next step shows; Clue's "what should I do first?" opens it
  const [open, setOpen] = useState(false)
  useEffect(() => {
    const show = () => setOpen(true)
    window.addEventListener("buddy:open-steps", show)
    return () => window.removeEventListener("buddy:open-steps", show)
  }, [])
  // a computer: "Publish report" opens right under its step, not on a page of its own
  const [publishing, setPublishing] = useState(false)
  useEffect(() => {
    const show = () => {
      setPublishing(true)
      setTimeout(
        () =>
          document
            .getElementById("ws-publish")
            ?.scrollIntoView({ behavior: "smooth", block: "center" }),
        60
      )
    }
    window.addEventListener(PUBLISH_EVENT, show)
    return () => window.removeEventListener(PUBLISH_EVENT, show)
  }, [])
  const shown = open ? steps : steps.filter((x) => x.id === first)
  const n = d.pet?.trim() || "your pet"
  // a line under the step, on a computer only (the phone keeps the short list)
  const why: Record<string, string> = {
    publish: `Make your report visible to more people so they can help look for ${n}.`,
    share:
      "A ready-made post from your report: copy the text or save the picture.",
    poster: "An A4 poster made from your report, to print and put up.",
    vets: `They may hear about a found ${speciesOf(d) ?? "animal"}, and vets can scan a microchip.`,
  }
  const act = (t: WorkspaceTool) =>
    t === "publish"
      ? "Publish report"
      : t === "share"
        ? "Prepare post"
        : t === "poster"
          ? "Create poster"
          : t === "matches"
            ? "Check them"
            : "Show"
  return (
    // computer: Desktop / Search workspace / Your next steps — a blue glass plate, as the matches card; the count and "All steps" on the right
    <section
      style={BLUE_GLASS}
      className={cn(
        "glass-card flex flex-col gap-3 max-md:gap-2 max-md:overflow-visible max-md:rounded-none max-md:border-0 max-md:bg-none max-md:p-0 max-md:shadow-none max-md:hover:border-0 max-md:hover:bg-none max-md:hover:shadow-none xl:gap-4 xl:rounded-[24px] xl:p-6",
        // on a tablet the plate is switched off again (as the matches card); the phone has it, as the computer
        "md:max-xl:overflow-visible md:max-xl:border-0 md:max-xl:bg-none md:max-xl:shadow-none md:max-xl:hover:border-0 md:max-xl:hover:bg-none md:max-xl:hover:shadow-none"
      )}
    >
      <div
        id="ws-steps"
        className="flex scroll-mt-24 items-end justify-between gap-3 max-md:items-center max-md:gap-2 xl:items-center xl:gap-0"
      >
        <div className="flex flex-col gap-0.5 max-md:contents xl:contents">
          <h2 className="text-section max-md:mr-auto max-md:text-[16px] max-md:leading-6 max-md:font-bold max-md:text-[#0b1d66] lg:text-[24px] lg:leading-[28px] xl:mr-auto xl:text-[20px] xl:leading-[28px] xl:font-bold xl:text-d-title">
            <span className="max-md:hidden lg:hidden">{title}</span>
            <span className="hidden lg:inline xl:hidden">Your next steps</span>
            {/* a computer: the heading itself folds the section, its chevron beside the words */}
            <button
              type="button"
              aria-expanded={open}
              onClick={(e) =>
                keepInPlace(e.currentTarget, () => setOpen(!open))
              }
              className={cn(
                SECTION_HEAD_BTN,
                "hidden max-md:inline-flex xl:inline-flex"
              )}
            >
              Your next steps
              <DisclosureChevron open={open} className={SECTION_CHEVRON} />
            </button>
          </h2>
          <p className="text-[13.5px] leading-[19px] text-muted-foreground max-md:text-[12.5px] max-md:leading-[17px] max-md:text-[#514b7a] lg:text-[15px] lg:leading-[21px] xl:text-[16px] xl:leading-6 xl:text-d-secondary">
            {done} of {steps.length} done
            <span className="max-md:hidden">
              {open
                ? " · tick what you’ve done — nothing here is required."
                : ""}
            </span>
          </p>
        </div>
        <button
          type="button"
          aria-expanded={open}
          onClick={() => setOpen(!open)}
          className={cn(
            textBtn,
            "shrink-0 text-[13px] max-md:hidden lg:text-[15px] xl:hidden"
          )}
        >
          {open ? "Hide ▴" : `All steps ▾`}
        </button>
      </div>
      <ul className="flex flex-col gap-1">
        {shown.map((st) => (
          <Fragment key={st.id}>
            <li className="flex items-start gap-3 py-1.5 max-md:flex-wrap max-md:gap-x-3 max-md:gap-y-2 max-md:py-2.5 lg:items-center lg:gap-5 lg:py-3">
              <input
                type="checkbox"
                checked={st.done}
                disabled={st.auto}
                onChange={(e) => tickStep(st.id, e.target.checked)}
                className="mt-0.5 size-[18px] shrink-0 cursor-pointer accent-teal disabled:cursor-default lg:mt-0 lg:size-5"
                aria-label={st.text}
              />
              <span className="flex min-w-0 flex-col gap-0.5 max-md:basis-[calc(100%-30px)] lg:flex-1">
                {st.id === first && (
                  <span className="text-[11px] font-extrabold tracking-wide text-teal uppercase max-md:hidden lg:text-[12px] xl:hidden">
                    Do this first
                  </span>
                )}
                <span
                  className={cn(
                    "text-[14px] leading-[19px] lg:text-[17px] lg:leading-[23px]",
                    st.done
                      ? "text-muted-foreground line-through decoration-1"
                      : "text-navy max-md:text-d-title xl:text-d-title",
                    "max-md:text-[14px] max-md:leading-5",
                    st.id === first &&
                      "font-bold max-md:text-[14px] max-md:leading-5 lg:font-extrabold xl:text-[19px] xl:leading-[26px] xl:font-bold"
                  )}
                >
                  {st.text}
                </span>
                {why[st.id] && !st.done && (
                  <span className="hidden text-[15px] leading-[21px] text-muted-foreground max-md:block max-md:text-[12.5px] max-md:leading-[17px] max-md:text-[#514b7a] lg:block xl:text-[#77738d]">
                    {why[st.id]}
                  </span>
                )}
                <span className="flex gap-3 text-xs max-md:hidden lg:hidden">
                  {st.auto && st.done && (
                    <span className="font-semibold text-teal">Done</span>
                  )}
                  {st.tool && !st.done && (
                    <button
                      type="button"
                      className={cn(textBtn, "text-xs")}
                      onClick={() => onTool(st.tool!)}
                    >
                      {st.tool === "publish" ? "Publish" : act(st.tool)}
                    </button>
                  )}
                </span>
              </span>
              {st.auto && st.done ? (
                <span className="hidden shrink-0 text-[14px] font-bold text-teal max-md:block lg:block">
                  Done
                </span>
              ) : (
                st.tool &&
                !st.done && (
                  <Button
                    variant={st.id === first ? "default" : "outline"}
                    size="sm"
                    // computer: the steps are further ways to help, so their actions are Secondary (Figma 1897:13762)
                    className={cn(
                      "hidden h-11 shrink-0 px-6 text-[15px] lg:inline-flex",
                      deskBtn.secondary,
                      "xl:w-[188px]",
                      // phone: under its step, the computer's white glass
                      cn(
                        "max-md:inline-flex max-md:h-9 max-md:gap-1.5 max-md:px-4 max-md:text-[13px] max-md:font-semibold",
                        PHONE_PILL,
                        st.id === first &&
                          "max-md:border-[#0b1d66] max-md:bg-[#0b1d66] max-md:text-white max-md:hover:bg-[#10288b]"
                      )
                    )}
                    aria-expanded={
                      st.tool === "publish" ? publishing : undefined
                    }
                    onClick={() =>
                      // the phone: publishing has its own page (onTool), as before
                      st.tool === "publish" &&
                      window.matchMedia("(min-width: 1024px)").matches
                        ? setPublishing(!publishing)
                        : onTool(st.tool!)
                    }
                  >
                    {act(st.tool)}
                  </Button>
                )
              )}
            </li>
            {st.id === "publish" && publishing && !d.submitted && (
              <li id="ws-publish" className="hidden scroll-mt-24 lg:block">
                <PublishHere d={d} onDone={() => setPublishing(false)} />
              </li>
            )}
          </Fragment>
        ))}
      </ul>
    </section>
  )
}

/** Steps → "Publish report" on a computer (detail: none): the form opens under its step. */
const PUBLISH_EVENT = "buddy:publish-here"

/** A computer: publishing in place — the email for match notifications and the consent, as on the Publish page. */
function PublishHere({ d, onDone }: { d: LostDraft; onDone: () => void }) {
  const s = useBuddy()
  const known = field(d, "email").v || s.profile?.email || ""
  const [email, setEmail] = useState(known)
  const [agree, setAgree] = useState(false)
  const [tried, setTried] = useState(false)
  const ok = EMAIL.test(email.trim())
  const n = d.pet?.trim() || "your pet"
  return (
    <form
      className="flex max-w-[600px] flex-col gap-4 pt-1 pb-4 pl-10"
      onSubmit={(e) => {
        e.preventDefault()
        setTried(true)
        if (!ok || !agree) return
        publishSearch(email.trim())
        toast("Your report is published")
        onDone()
      }}
    >
      <p className="text-[15px] leading-[21px] text-muted-foreground">
        Your report goes on the buddy search map, so people who find or see {n}{" "}
        can recognise it. No account needed.
      </p>
      <label className="flex flex-col gap-1 text-[13.5px] font-bold text-navy">
        Email for notifications about potential matches
        <input
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          autoComplete="email"
          placeholder="you@example.com"
          className={inputCls}
          aria-invalid={tried && !ok}
        />
        <span className="text-xs font-normal text-muted-foreground">
          Only for your search. It isn’t shown on the map or to finders.
        </span>
        {tried && !ok && (
          <span className="text-xs font-semibold text-magenta">
            Add a valid email address.
          </span>
        )}
      </label>
      <label className="flex cursor-pointer items-start gap-2.5 text-[14px] leading-[20px] text-navy">
        <input
          type="checkbox"
          checked={agree}
          onChange={(e) => setAgree(e.target.checked)}
          className="mt-0.5 size-[18px] shrink-0 accent-navy"
        />
        <span>
          I agree to publish this report on the buddy search map and to get
          emails about potential matches. My email and home stay private; people
          contact me through buddy.
        </span>
      </label>
      {tried && !agree && (
        <span className="-mt-2 text-xs font-semibold text-magenta">
          Tick the box to publish.
        </span>
      )}
      <div className="flex flex-wrap gap-2.5">
        <Button type="submit" className="h-11 px-6">
          Publish my report
        </Button>
        <Button type="button" variant="outline" onClick={onDone}>
          Not now
        </Button>
      </div>
    </form>
  )
}

/* ---------- Clue in the workspace: the same tools, opened when asked ---------- */

const CLUE_TOOLS: Partial<Record<WorkspaceTool, string>> = {
  matches: "Check potential matches",
  saved: "View saved matches",
  map: "Explore the search map",
  share: "Prepare a social media post",
  poster: "Create a missing pet poster",
  help: "Find nearby vets and shelters",
  steps: "Review recommended next steps",
  edit: "Edit my report",
  recheck: "Check for matches again",
  publish: "Publish my report",
}

function suggestions(d: LostDraft, g: Groups): WorkspaceTool[] {
  const out: WorkspaceTool[] = []
  if (searchOutdated(d)) out.push("recheck")
  if (g.fresh.length || g.unreviewed.length) out.push("matches")
  if (g.saved.length) out.push("saved")
  if (!d.submitted) out.push("publish")
  out.push("map", "share", "poster", "help")
  return out.slice(0, 5)
}

/** Tools that are sections of this page: Clue scrolls to them instead of opening a copy in the chat. */
const ON_PAGE = new Set<WorkspaceTool>(["map", "help", "steps"])

const MY_REPORT_RE =
  /\b(my|the|our) (own )?(lost[- ](pet|dog|cat) )?(report|listing|ad)\b|what('s| is) in (my|the) report/i

const STEPS_RE =
  /next step|what (should|can|do) i do|where (do|should) i (start|begin)|checklist|to-?do|my steps/i

const INTENTS: [WorkspaceTool, RegExp][] = [
  [
    "recheck",
    /\b(again|re-?check|updated?)\b.*\bmatch|\bmatch\w*\b.*\bagain\b|check again/i,
  ],
  ["saved", /\bsaved\b/i],
  ["poster", /poster|flyer|print/i],
  ["share", /\bpost\b|facebook|instagram|social|share/i],
  [
    "help",
    /\bvets?\b|veterinar|shelter|clinic|pet ?shops?|put up|associations?/i,
  ],
  ["map", /\bmap\b|sighting|nearby reports?|explore|around/i],
  ["steps", STEPS_RE],
  ["edit", /\bedit\b|change|update|correct|fix|description|add (a )?photo/i],
  ["publish", /\bpublish/i],
  ["matches", /\bmatch|potential|new reports?|check\b/i],
]

const REPLY: Record<WorkspaceTool, string> = {
  matches: "Here are your potential matches.",
  saved: "Here are the matches you saved.",
  map: "Everything found and spotted nearby is on the map, under Nearby — tap an animal there to see it.",
  share:
    "Here’s your missing pet post, made from your report — square, for feeds, stories and chats. Check the contact on it, then share it or save it.",
  poster:
    "Here’s your A4 poster, made from your report — ready to save and print. Check the contact on it first: people on the street will call it.",
  help: "Vets, shelters and pet shops near where your pet went missing are on the map, under Nearby — tap one for directions.",
  steps: "Here’s what to do next.",
  edit: "You can change anything in your report — it updates the same report, not a new one.",
  recheck:
    "Your report changed — I can check for matches using the updated information.",
  found: "",
  publish:
    "Publishing puts your report on the buddy search map and turns on emails about new potential matches.",
}

/** The local model (Ollama, on a computer that has one) reads the request; off for the rest of the visit once it
    answers that there is no model, as on Vercel — the rules in lib/workspace-ask answer instead. */
let modelOff = false
async function viaModel(
  text: string,
  pet: string,
  looks: Lookalike[],
  focus: number | null
): Promise<WsAsk | null> {
  if (modelOff) return null
  try {
    const r = await fetch("/api/clue/workspace", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        text,
        pet,
        animals: looks.map((a) => ({
          key: a.key,
          title: a.title,
          kind: a.kind,
          place: a.place,
          now: a.now,
          breed: a.breed,
          colour: a.colour,
        })),
        focus,
      }),
      signal: AbortSignal.timeout(30000),
    })
    if (r.status === 503 || r.status === 404) modelOff = true
    return r.ok ? ((await r.json()) as WsAsk) : null
  } catch {
    return null
  }
}

/** The model's reading, corrected by the rules where they caught something concrete the model missed
    (e.g. "show me animals like Max on the map" read as just "open the map"). */
function merge(m: WsAsk | null, r: WsAsk | null): WsAsk | null {
  if (!m || !r) return m ?? r
  if (m.action !== r.action && (m.action === "tool" || m.action === "answer"))
    return r
  return {
    ...m,
    animal: m.animal ?? r.animal,
    mode: m.mode ?? r.mode,
    place: m.place ?? r.place,
  }
}

const MODE_WORD: Record<TravelMode, string> = {
  walking: "walking",
  driving: "driving",
  transit: "public transport",
}

/** Where you are, if the browser may tell (for "the closest one"). */
const whereAmI = () =>
  new Promise<LatLng | null>((ok) => {
    if (!navigator.geolocation) return ok(null)
    navigator.geolocation.getCurrentPosition(
      (pos) => ok([pos.coords.latitude, pos.coords.longitude]),
      () => ok(null),
      { timeout: 8000, maximumAge: 60000 }
    )
  })

/** Animals Clue talked about, numbered as in its list: where they are, on the map, details, and whom to contact. */
function Lookalikes({
  keys,
  s,
  d,
  contact,
  after,
}: {
  keys: string[]
  s: BuddyState
  d: LostDraft
  contact?: boolean
  after: () => void
}) {
  const ms = d.search?.matches ?? []
  return (
    <ol className="flex flex-col gap-2.5 pl-1" aria-label="Animals">
      {keys.map((k, i) => {
        const m = ms.find((x) => x.key === k)
        const c = candidateFor(s, k)
        if (!m || !c?.ll || m.status === "dismissed") return null
        return (
          <li key={k} className="flex flex-col gap-0.5">
            <span className="flex flex-wrap items-center gap-1.5 text-[13.5px] leading-[18px]">
              {keys.length > 1 && <b>{i + 1}.</b>}
              <Badge
                variant={kindTag(c.kind)}
                className={cn(
                  "text-[11px]",
                  c.kind === "spotted" && "bg-periwinkle-2"
                )}
              >
                {kindLabel(c.kind)}
              </Badge>
              <b>{m.card.title}</b>
            </span>
            <span className="text-xs leading-4 text-muted-foreground">
              {c.place}
              {c.kind === "found" && c.now ? ` · ${c.now}` : ""}
            </span>
            <span className="flex flex-wrap gap-x-4 [&>*]:underline">
              <button
                type="button"
                className={textBtn}
                onClick={() => {
                  askShow(k)
                  after()
                }}
              >
                Show on map
              </button>
              <Link href={SEARCH.match(k)} className={textBtn}>
                Details
              </Link>
              {contact && (
                <Link href={`${SEARCH.match(k)}?contact=1`} className={textBtn}>
                  {c.kind === "found"
                    ? contactLabel(c.now)
                    : "Contact the person who saw it"}
                </Link>
              )}
            </span>
          </li>
        )
      })}
    </ol>
  )
}

/** Clue pinned at the bottom of the screen, above the tab bar: "How can I help?". Answers open in a small panel over the bar. */
function AskClue(p: ToolProps) {
  // computer (Figma S06): "Type or speak…" in the line, as in every chat with AI-Clue
  const xl = useXl()
  const { d, groups } = p
  const chat = d.search?.chat ?? []
  const { speaking, toggle } = useReadAloud()
  const [open, setOpen] = useState(false)
  const [v, setV] = useState("")
  const [thinking, setThinking] = useState(false)
  const [at, setAt] = useState<number>()
  // computer: the header's AI-Clue opens this assistant, right under him
  useEffect(() => {
    const openMe = (e: Event) => {
      e.preventDefault()
      setAt(clueX(e))
      // a second click on the header's AI-Clue closes it again
      setOpen((o) => !o)
    }
    window.addEventListener(OPEN_CLUE_EVENT, openMe)
    return () => window.removeEventListener(OPEN_CLUE_EVENT, openMe)
  }, [])
  const name = d.pet?.trim() || "your pet"
  // the animals that look like the pet, best first — numbered 1, 2, 3 … in Clue's list
  const looks = [...groups.fresh, ...groups.unreviewed, ...groups.saved]
    .sort((a, b) => b.rank - a.rank)
    .flatMap((m) => {
      const c = candidateFor(p.s, m.key)
      return c?.ll && !c.reunited
        ? [
            {
              key: m.key,
              title: m.card.title,
              kind: m.card.kind,
              place: c.place,
              now: c.now,
              breed: c.breed,
              colour: c.colourText || c.colour,
              ll: c.ll,
            },
          ]
        : []
    })
    .slice(0, 8)
  // "it", "that one": the animal Clue talked about last
  const lastOne = [...chat]
    .reverse()
    .find((m) => m.from === "clue" && m.animals?.length)?.animals
  const focusAt =
    lastOne?.length === 1 ? looks.findIndex((a) => a.key === lastOne[0]) : -1
  const focus = focusAt >= 0 ? focusAt : null
  const endRef = useRef<HTMLDivElement>(null)
  // the wheel over Clue's answers scrolls the answers, never the page behind them
  const panelRef = useRef<HTMLDivElement>(null)
  const scrollRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const panel = panelRef.current
    if (!open || !panel) return
    const onWheel = (e: WheelEvent) => {
      e.preventDefault()
      scrollRef.current?.scrollBy({ top: e.deltaY })
    }
    panel.addEventListener("wheel", onWheel, { passive: false })
    return () => panel.removeEventListener("wheel", onWheel)
  }, [open])
  useEffect(() => {
    if (!open) return
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false)
    window.addEventListener("keydown", esc)
    return () => window.removeEventListener("keydown", esc)
  }, [open])
  const lastTool = [...chat]
    .reverse()
    .find((m) => m.tool && !ON_PAGE.has(m.tool))?.id
  useEffect(() => {
    if (open) endRef.current?.scrollIntoView({ block: "end" })
  }, [open, chat.length])

  const push = (...msgs: Omit<WorkspaceMsg, "id" | "at">[]) =>
    onSearch((x) => {
      x.chat = [
        ...(x.chat ?? []),
        ...msgs.map((m, i) => ({
          ...m,
          id: `w${Date.now().toString(36)}${i}`,
          at: Date.now(),
        })),
      ].slice(-40)
    })
  const ask = (tool: WorkspaceTool, said?: string, typed = false) => {
    if (ON_PAGE.has(tool)) {
      // asked in words: Clue answers in the chat and the page stays where it is; a link in the answer goes there
      if (typed) {
        if (tool === "steps") return say(...stepsAnswer())
        return say(REPLY[tool].replace("your pet", name), {
          onMap: tool === "map" ? "the map" : "on the map",
        })
      }
      setOpen(false)
      if (tool === "steps") window.dispatchEvent(new Event("buddy:open-steps"))
      setTimeout(
        () =>
          document
            .getElementById(`ws-${tool}`)
            ?.scrollIntoView({ behavior: "smooth", block: "start" }),
        60
      )
      return
    }
    if (tool === "matches" || tool === "saved") {
      if (typed) push({ from: "clue", text: REPLY[tool] })
      return p.onTool(tool)
    }
    // the post and the poster are made right in the chat; editing and publishing have their own screens
    if (tool === "edit" || tool === "publish") {
      p.onTool(tool)
      // a tapped suggestion just opens it — no echo in the chat
      if (!typed) return
    }
    push(
      ...(typed
        ? []
        : [{ from: "me" as const, text: said ?? CLUE_TOOLS[tool] ?? tool }]),
      { from: "clue", text: REPLY[tool], tool }
    )
  }
  const say = (text: string, more: Partial<WorkspaceMsg> = {}) =>
    push({ from: "clue", text, ...more })
  /** "What should I do first?": the next step itself, the two after it, and its button when it has one. */
  const stepsAnswer = (): [string, Partial<WorkspaceMsg>] => {
    const left = nextSteps(d, groups.fresh.length).filter((x) => !x.done)
    if (!left.length)
      return [
        `You’ve done every step on your list. Keep an eye on new potential matches — I check for animals that look like ${name} and tell you when one comes up.`,
        {},
      ]
    const [first, ...rest] = left
    const then = rest
      .slice(0, 2)
      .map((x) => x.text.charAt(0).toLowerCase() + x.text.slice(1))
    const tool =
      first.tool === "share" ||
      first.tool === "poster" ||
      first.tool === "publish"
        ? first.tool
        : undefined
    return [
      `Start with this: ${first.text.charAt(0).toLowerCase() + first.text.slice(1)}.` +
        (then.length ? ` Then ${then.join(", and then ")}.` : "") +
        " You can tick what you’ve done under Your steps.",
      tool
        ? { tool }
        : first.tool === "help" || first.tool === "map"
          ? { onMap: "on the map" }
          : {},
    ]
  }
  /** "Build me a route to …": finds the place (or takes where the pet was last seen) and draws the route, or asks how
      you're going and puts the spot on the map. */
  const routeTo = async (
    q: string,
    lastSeen: boolean,
    mode: TravelMode | null
  ) => {
    const city = field(d, "city").v || "Lisbon"
    const toBase = lastSeen || !q
    const ll =
      toBase && p.base
        ? p.base
        : q
          ? ((await placeLL(`${q}, ${city}`)) ?? (await placeLL(q)))
          : null
    if (!ll)
      return say(
        q
          ? `I couldn’t find “${q}” on the map. Try a street, a park or a landmark — or tap the spot on the map and I’ll show you how to get there.`
          : "Where to? Tell me a street, a park or a landmark — or tap the spot on the map and I’ll show you how to get there."
      )
    const where = toBase && p.base ? `where ${name} was last seen` : q
    if (mode) {
      say(
        `Here’s the ${MODE_WORD[mode]} route from where you are to ${where} — I’ve drawn it on the map.`,
        { onMap: where }
      )
      return askRoute({ ll, label: where, mode, pin: true, quiet: true })
    }
    say(
      `I’ve put ${where} on the map. How are you going — walking, by car or by public transport? I’ll draw the route from where you are.`,
      { route: { ll, name: where }, onMap: where }
    )
    askRoute({ ll, label: where, pin: true, quiet: true })
  }
  /** The animal a request is about: the one named, the closest, the one just talked about, or the best match. */
  const target = async (a: WsAsk) => {
    if (a.animal != null && looks[a.animal]) return looks[a.animal]
    if (a.closest) {
      const from = (await whereAmI()) ?? p.base
      if (from)
        return [...looks].sort(
          (x, y) => kmBetween(from, x.ll) - kmBetween(from, y.ll)
        )[0]
    }
    return (focus != null ? looks[focus] : looks[0]) ?? null
  }
  const checked = !!d.search?.ranAt
  const noneYet = checked
    ? `No found or spotted animal looks like ${name} yet. I’ll keep checking — and the map below shows everything found and spotted nearby.`
    : `I haven’t checked for animals that look like ${name} yet. Let’s check now — it takes a few seconds.`
  const sayNone = (text = noneYet) =>
    say(text, checked ? {} : { tool: "recheck" })
  // asked about lookalikes before any check (or during one): answered once the check is done, with what it found
  const waiting = useRef<{ a: WsAsk; t: string } | null>(null)
  const [checkedAt, setCheckedAt] = useState(0)
  useEffect(() => {
    const w = waiting.current
    if (!w || !checkedAt) return
    waiting.current = null
    void act(w.a, w.t, true)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per finished check
  }, [checkedAt])
  /** Carries out what was asked: the list, one animal on the map, a route, a message to whoever has it, a tool. */
  const act = async (a: WsAsk, t: string, afterCheck = false) => {
    // "check my report": the report itself, in the answer — not a check for matches
    if (MY_REPORT_RE.test(t) && !/\bmatch/i.test(t)) {
      const words = d.pet?.trim() ? `your report for ${name}` : "your report"
      return say(
        `Here’s ${words} — open it to check what it says.` +
          (d.submitted
            ? " It’s published and on the search map."
            : " It isn’t published yet: publish it to put it on the search map."),
        {
          onReport: words,
          ...(d.submitted ? {} : { tool: "publish" as const }),
        }
      )
    }
    // "what should I do?": the steps themselves, in the answer — never "look at the top of the page"
    if (
      (a.action === "answer" || a.action === "tool") &&
      (a.tool === "steps" || STEPS_RE.test(t))
    )
      return say(...stepsAnswer())
    if (a.action === "tool" && a.tool) {
      const printed = /poster|print|\ba4\b|flyer|leaflet/i.test(t)
      const social =
        /social|instagram|facebook|whats ?app|feed|stor(y|ies)|\bpost\b/i.test(
          t
        )
      if (a.tool === "poster" && social && !printed)
        return ask("share", t, true)
      if (a.tool === "share" && printed && !social)
        return ask("poster", t, true)
      return ask(a.tool, t, true)
    }
    if (a.action === "answer")
      return say(
        a.reply ??
          `I can show you the animals that look like ${name}, draw a route to one of them, or put you in touch with whoever has one. What would you like?`
      )
    if (
      a.action === "route" &&
      a.animal == null &&
      !a.closest &&
      (a.place || a.lastSeen || !looks.length)
    )
      return routeTo(a.place ?? "", a.lastSeen, a.mode)
    if (!looks.length && p.check && !afterCheck && (!checked || p.checking)) {
      say(
        p.checking
          ? `I’m checking for animals that look like ${name} right now — one moment.`
          : `I haven’t checked for animals that look like ${name} yet — checking now, it takes a few seconds.`
      )
      waiting.current = { a, t }
      setThinking(true)
      await p.check()
      setThinking(false)
      return setCheckedAt(Date.now())
    }
    if (!looks.length && afterCheck && !checked)
      return say(
        `I couldn’t check for animals that look like ${name} just now. Try again in a moment.`,
        { tool: "recheck" }
      )
    if (!looks.length)
      return sayNone(
        a.action === "contact" && checked
          ? `There’s nobody to contact yet: no found or spotted animal looks like ${name} so far. I’ll tell you as soon as one does.`
          : noneYet
      )
    if (a.action === "show" && a.animal == null && !a.closest)
      return say(
        `Here ${looks.length === 1 ? "is the animal" : `are the ${looks.length} animals`} that look most like ${name}, best match first. Tap “Show on map” to see where — or ask me for a route, or to contact whoever has one.`,
        { animals: looks.map((x) => x.key) }
      )
    const x = await target(a)
    if (!x) return sayNone()
    const place = x.place.replace(/\s*\(.*?\)/g, "")
    const it = x.title.toLowerCase()
    const who =
      x.kind === "found"
        ? contactLabel(x.now).replace(/^Contact /, "")
        : "the person who saw it"
    const about =
      x.kind === "found"
        ? `The ${it} was found near ${place} and is ${(x.now ?? "with someone who took it in").toLowerCase()}.`
        : `The ${it} was only spotted near ${place} — nobody has taken it in.`
    if (a.action === "contact") {
      // the contact link is under the message: the person opens it — Clue doesn't leave the workspace by himself
      return say(
        `${about} You can write to ${who} with the link below — it goes through buddy.`,
        {
          animals: [x.key],
          contact: true,
        }
      )
    }
    if (a.action === "show") {
      say(`${about} I’ve marked it on the map.`, {
        animals: [x.key],
        onMap: place,
      })
      return askShow(x.key, true)
    }
    // a route to the animal
    const tip =
      x.kind === "found"
        ? ` It’s best to contact ${who} before you go.`
        : " Once there, look around in widening circles."
    if (a.mode) {
      say(
        `${about}${tip} Here’s the ${MODE_WORD[a.mode]} route from where you are — I’ve drawn it on the map.`,
        {
          animals: [x.key],
          contact: x.kind === "found",
          onMap: place,
        }
      )
      return askRoute({
        ll: x.ll,
        label: `the ${it}`,
        mode: a.mode,
        quiet: true,
      })
    }
    say(
      `${about}${tip} How are you going — walking, by car or by public transport? I’ll draw the route from where you are.`,
      {
        animals: [x.key],
        route: { ll: x.ll, name: `the ${it}` },
        onMap: place,
      }
    )
    askShow(x.key, true)
  }
  const send = async (text: string) => {
    const t = text.trim()
    if (!t || thinking) return
    setOpen(true)
    if (saysReunited(d, t)) {
      push(
        { from: "me", text: t },
        {
          from: "clue",
          text: `I’m so glad ${d.pet?.trim() || "your pet"} was found! I’ll ${p.s.profile ? "move your lost report to your archive" : "close your lost report"}${d.submitted ? " and take it off the search map" : ""}${p.s.profile ? "" : ". Then, if you like, you can create a free account"}.\n\nShall I complete your search?`,
          tool: "found",
        }
      )
      return
    }
    push({ from: "me", text: t })
    // the local model reads it when there is one; the rules correct it, or answer alone (Vercel)
    const rule = readAsk(t, looks, focus, name)
    setThinking(true)
    const said = await viaModel(t, name, looks, focus)
    setThinking(false)
    const a = merge(said, rule)
    if (a) return act(a, t)
    const hit = INTENTS.find(([, re]) => re.test(t))?.[0]
    if (!hit)
      return say(
        `I can show you the animals that look like ${name}, draw a route to one of them or to any place, put you in touch with whoever has one, explain any step, or prepare a post or a poster. What would you like?`
      )
    if (hit === "help" && /home/i.test(t))
      onSearch((x) => void (x.help = { ...x.help, from: "home" }))
    ask(hit, t, true)
  }
  // suggestions are tinted, not white: white is Clue's side of the conversation
  const chip = cn(
    "cursor-pointer rounded-full bg-periwinkle/25 px-3 py-1.5 text-[13px] font-bold text-navy hover:bg-periwinkle/40",
    deskChat.chip
  )

  // folded, Clue waits in the corner and says what to do with him; tapping him opens the line and his answers
  if (!open)
    return (
      <>
        {/* phone: the small Clue that can be dragged aside or hidden (the phone's own everywhere) */}
        <PhoneClueFloat data-clue-own="" ask onOpen={() => setOpen(true)} />
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-label="Ask Clue a question"
          // the page's own Clue (he knows the search): the phone's small Clue (PhoneClue) steps aside for him
          data-clue-own
          className={cn(
            "group fixed right-3 bottom-[calc(98px+env(safe-area-inset-bottom))] z-[800] flex cursor-pointer items-end max-md:hidden md:right-8 md:bottom-5 lg:right-[max(2rem,calc((100vw-1100px)/2+2rem))]",
            DESK_HELP_BUTTON
          )}
        >
          {/* always in the bottom right corner, small, over the page: a click opens the chat (on a computer too) */}
          <span className="speech-right mb-9 rounded-[18px] rounded-br-md bg-white px-3.5 py-2 text-[14px] leading-[18px] font-bold text-navy transition-colors group-hover:bg-tint max-md:bg-[#dfe8fd] md:mb-11 md:px-4 md:py-2.5 md:text-[15px] xl:hidden">
            {/* tap on a phone or tablet, click on a computer; a phone just "Tap me", in a pale blue cloud (as the
              phone's small Clue everywhere) */}
            <span className="md:hidden">Tap me</span>
            <span className="hidden md:inline lg:hidden">
              Questions? Tap me
            </span>
            <span className="hidden lg:inline">Questions? Click me</span>
          </span>
          <Clue
            state="hello"
            width={72}
            alt=""
            className="drop-shadow-[0_8px_14px_rgb(91_75_196/0.22)] transition-transform group-hover:-translate-y-0.5 md:hidden"
          />
          <Clue
            state="hello"
            width={92}
            alt=""
            className="hidden drop-shadow-[0_10px_16px_rgb(91_75_196/0.22)] transition-transform group-hover:-translate-y-0.5 md:block xl:hidden"
          />
        </button>
      </>
    )

  return (
    // open: Clue's answers above the line; on a computer on the right, level with the page's right edge
    // (computer: one card — Desktop / Chat / Floating Clue assistant, D · S06)
    <div
      data-clue-own
      className={cn(
        "fixed inset-x-3 bottom-[calc(98px+env(safe-area-inset-bottom))] z-[800] mx-auto flex max-w-[560px] flex-col gap-2 md:bottom-6 lg:right-[max(2rem,calc((100vw-1100px)/2+2rem))] lg:left-auto lg:mx-0 lg:w-[460px] xl:max-w-none",
        DESK_CLUE_DOCK_AT,
        deskChat.card
      )}
      style={
        at === undefined
          ? undefined
          : ({ "--clue-x": `${at}px` } as React.CSSProperties)
      }
    >
      {open && (
        <div
          ref={panelRef}
          className={cn(
            "relative flex max-h-[min(55svh,480px)] flex-col rounded-[24px] bg-[#f6f7fc] shadow-lift xl:gap-4",
            deskChat.panel
          )}
          role="dialog"
          aria-label="Clue"
        >
          <DeskChatHead />
          {/* the close cross stays in the top right corner while the answers scroll */}
          <button
            type="button"
            onClick={() => setOpen(false)}
            aria-label="Close"
            className={cn(
              "absolute top-2 right-2 z-10 grid size-9 cursor-pointer place-items-center rounded-full bg-[#f6f7fc] text-2xl leading-none text-navy hover:bg-tint",
              deskChat.close
            )}
          >
            ×
          </button>
          <div
            ref={scrollRef}
            className={cn(
              "flex min-h-0 flex-col gap-3 overflow-y-auto overscroll-contain p-4 pt-12",
              deskChat.list
            )}
          >
            {!chat.length && (
              <Bubble
                id="ask"
                text="Have a question, or not sure what to do? Ask me."
                speaking={speaking}
                onRead={toggle}
              />
            )}
            {chat.map((m) =>
              m.from === "me" ? (
                <p
                  key={m.id}
                  className={cn(
                    "speech-right max-w-[80%] self-end rounded-[20px] rounded-br-md bg-navy px-3.5 py-2.5 text-[14px] leading-[19px] text-white",
                    deskChat.mine
                  )}
                >
                  {m.text}
                </p>
              ) : (
                <div key={m.id} className="flex flex-col gap-3">
                  <Bubble
                    id={m.id}
                    text={m.text}
                    speaking={speaking}
                    onRead={toggle}
                    link={
                      m.onMap
                        ? {
                            words: m.onMap,
                            label: "Show on the map",
                            go: () => {
                              setOpen(false)
                              scrollToMap()
                            },
                          }
                        : m.onReport
                          ? {
                              words: m.onReport,
                              label: "Open my report",
                              go: () => {
                                setOpen(false)
                                window.dispatchEvent(new Event(OPEN_REPORT))
                              },
                            }
                          : undefined
                    }
                  />
                  {!!m.animals?.length && (
                    <Lookalikes
                      keys={m.animals}
                      s={p.s}
                      d={d}
                      contact={m.contact}
                      after={() => setOpen(false)}
                    />
                  )}
                  {m.route && (
                    <Route
                      to={m.route.ll}
                      label={m.route.name}
                      pin
                      className="pl-1"
                      after={() => setOpen(false)}
                    />
                  )}
                  {m.tool &&
                    (m.id === lastTool ||
                      m.tool === "share" ||
                      m.tool === "poster") && (
                      <ToolInChat tool={m.tool} {...p} />
                    )}
                </div>
              )
            )}
            {thinking && (
              <p
                role="status"
                className="pl-1 text-[13px] font-semibold text-muted-foreground"
              >
                Clue is thinking…
              </p>
            )}
            <div
              className={cn("flex flex-wrap gap-1.5", deskChat.chips)}
              aria-label="Suggestions"
            >
              <button
                type="button"
                onClick={() => send("What should I do first?")}
                className={chip}
              >
                What should I do first?
              </button>
              {looks.length > 0 && (
                <button
                  type="button"
                  onClick={() => send(`Show me animals that look like ${name}`)}
                  className={chip}
                >
                  Animals like {name}
                </button>
              )}
              {suggestions(d, groups)
                .filter((t) => !ON_PAGE.has(t))
                .map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => ask(t, CLUE_TOOLS[t])}
                    // Figma S06: the step that matters most now (publishing) is the navy one
                    className={cn(chip, t === "publish" && deskChat.chipMain)}
                  >
                    {CLUE_TOOLS[t]}
                  </button>
                ))}
            </div>
            <div ref={endRef} />
          </div>
        </div>
      )}
      <div className="relative flex items-center gap-2">
        <form
          className={cn(
            "flex min-w-0 flex-1 items-center gap-1.5 rounded-[26px] bg-white p-1.5 shadow-lift lg:rounded-[32px] lg:p-2 lg:pl-3",
            deskChat.line
          )}
          onSubmit={(e) => {
            e.preventDefault()
            // while Clue is still thinking, keep what was typed
            if (thinking) return
            send(v)
            setV("")
          }}
        >
          {/* the user's own line: no Clue here, and a placeholder in the user's words — tapping it opens the answers */}
          <input
            value={v}
            onChange={(e) => setV(e.target.value)}
            autoFocus
            placeholder={xl ? "Type or speak…" : "Ask Clue a question…"}
            aria-label="Ask Clue"
            className="h-10 min-w-0 flex-1 bg-transparent pl-3 text-[15px] outline-none placeholder:text-[#767fa3] lg:h-12 lg:text-[16px] xl:pl-0 xl:text-[17px] xl:placeholder:text-[#69649a]"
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
      </div>
      <p className={deskChat.foot}>
        Helping with {name === "your pet" ? "your pet’s" : `${name}’s`} search
      </p>
    </div>
  )
}

/** Clue's message, as in the report's dialog: the big Clue only next to the first one, a round speaker to read it aloud. */
function Bubble({
  id,
  text,
  hero,
  speaking,
  onRead,
  link,
}: {
  id: string
  text: string
  hero?: boolean
  speaking: string | null
  onRead: (id: string, text: string) => void
  /** Words of the answer shown as a link (the place → the map); added after the text if they aren't in it. */
  link?: { words: string; label: string; go: () => void }
}) {
  const at = link ? text.indexOf(link.words) : -1
  const a = link && (
    <button
      type="button"
      onClick={link.go}
      aria-label={`${link.words}: ${link.label}`}
      className="cursor-pointer font-bold underline decoration-2 underline-offset-[3px] hover:decoration-periwinkle-2"
    >
      {at >= 0 ? link.words : link.label}
    </button>
  )
  // Clue speaking: a bubble as wide as what he says — not a full-width white bar, which reads as a field to type
  // in; the read-aloud button sits in line with the words
  const bubble = (
    <div
      className={cn(
        "speech-left flex w-fit max-w-[min(100%,520px)] items-start gap-2 rounded-[20px] rounded-bl-md bg-white py-1.5 pr-1.5 pl-4 text-[15px] leading-[21px] text-navy shadow-soft",
        deskChat.msg
      )}
    >
      <p className="py-[7px] whitespace-pre-line">
        {!a ? (
          text
        ) : at >= 0 ? (
          <>
            {text.slice(0, at)}
            {a}
            {text.slice(at + link.words.length)}
          </>
        ) : (
          <>
            {text} {a}
          </>
        )}
      </p>
      <ReadButton
        speaking={speaking === id}
        onRead={() => onRead(id, text)}
        className="static shrink-0"
      />
    </div>
  )
  if (!hero) return bubble
  return (
    <div className="flex items-end gap-2">
      <Clue
        state="hello"
        width={140}
        alt="Clue"
        priority
        className="shrink-0"
      />
      <div className="mb-3 max-w-[min(100%,420px)]">{bubble}</div>
    </div>
  )
}

/** The tool Clue opened — the very component the manual page shows. */
function ToolInChat({ tool, ...p }: ToolProps & { tool: WorkspaceTool }) {
  const router = useRouter()
  const btn = (
    label: string,
    run: () => void,
    variant: "default" | "green" | "outline" = "default"
  ) => (
    <Button variant={variant} className="self-start" onClick={run}>
      {label}
    </Button>
  )
  if (tool === "share") return <PostInChat format="post" />
  if (tool === "poster") return <PostInChat format="poster" />
  if (tool === "edit")
    return btn(
      "Edit my report",
      () => openReportEditor() || router.push(REPORT_PATH),
      "outline"
    )
  if (tool === "publish")
    return p.d.submitted
      ? null
      : btn("Publish my report", () => router.push(SEARCH.publish))
  if (tool === "recheck")
    return btn(
      p.d.search?.ranAt ? "Check for matches again" : "Check for matches",
      recheckHere,
      "green"
    )
  if (tool === "found")
    return (
      <>
        <div className="flex flex-wrap gap-2">
          {/* Clue already asked ("Shall I complete your search?"): yes completes it, no second question */}
          {btn("Complete search", () => {
            markEnding()
            router.push(SEARCH.home)
            completeSearch()
          })}
          <Button
            variant="outline"
            onClick={() => toast("Okay — your search goes on.")}
          >
            Not yet
          </Button>
        </div>
      </>
    )
  return null
}

/* ---------- Post & poster: from the saved report ---------- */

function Sheet({
  open,
  onClose,
  title,
  children,
}: {
  open: boolean
  onClose: () => void
  title: string
  children: React.ReactNode
}) {
  if (!open) return null
  return (
    <div
      className="fixed inset-0 z-[900] grid place-items-center bg-navy/30 p-4 md:p-5"
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onClick={onClose}
    >
      <div
        className="flex max-h-[92svh] w-full max-w-[520px] flex-col gap-4 overflow-y-auto rounded-[24px] bg-white p-5 pb-6 shadow-[0_20px_50px_rgb(16_40_139/0.25)] *:shrink-0"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <h2 className="text-[18px] leading-7 font-semibold tracking-[-0.44px] text-[#050133]">
            {title}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="grid size-8 shrink-0 cursor-pointer place-items-center rounded-full bg-[#f8f7ff] text-[#0b1d66] hover:bg-[#e7dffa]"
          >
            <X className="size-4" strokeWidth={2.5} aria-hidden />
          </button>
        </div>
        {children}
      </div>
    </div>
  )
}

/** Post & poster: one sheet — one picture from the report, shared or printed. */
function PostAndPoster({
  open,
  onClose,
}: {
  open: boolean
  onClose: () => void
}) {
  return open ? <Announcement onClose={onClose} /> : null
}

/** Print one picture on its own page (a hidden frame, so no pop-up). */
function printImage(url: string) {
  const f = document.createElement("iframe")
  // a real page-sized frame (off screen): a 0×0 one makes some browsers print only a corner of the picture
  f.style.cssText =
    "position:fixed;left:-10000px;top:0;width:794px;height:1123px;border:0"
  document.body.appendChild(f)
  const doc = f.contentDocument!
  doc.open()
  doc.write(
    `<!doctype html><title>Missing pet poster</title><style>@page{size:A4;margin:0}html,body{margin:0}html,body{height:100%}img{display:block;width:100%;height:100%;object-fit:contain}</style><img src="${url}">`
  )
  doc.close()
  const img = doc.querySelector("img")!
  const go = () => {
    f.contentWindow?.focus()
    f.contentWindow?.print()
    setTimeout(() => f.remove(), 1000)
  }
  if (img.complete) go()
  else img.onload = go
}

const icon = {
  width: 18,
  height: 18,
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 2,
  strokeLinecap: "round",
  strokeLinejoin: "round",
  "aria-hidden": true,
} as const
const ShareIcon = () => (
  <svg {...icon}>
    <circle cx="18" cy="5" r="3" />
    <circle cx="6" cy="12" r="3" />
    <circle cx="18" cy="19" r="3" />
    <path d="m8.6 13.5 6.8 4M15.4 6.5l-6.8 4" />
  </svg>
)
const SaveIcon = () => (
  <svg {...icon}>
    <path d="M12 3v12M7 10l5 5 5-5" />
    <path d="M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2" />
  </svg>
)
const PrintIcon = () => (
  <svg {...icon}>
    <path d="M6 9V3h12v6" />
    <rect x="3" y="9" width="18" height="8" rx="2" />
    <path d="M6 14h12v7H6z" />
  </svg>
)

type Pic = { blob: Blob; url: string }

/** A computer (≥ 1280 px): the pictures take the computer's design (D · L13b / L13c). */
function useDesk() {
  const [desk, setDesk] = useState(false)
  useEffect(() => {
    const m = window.matchMedia("(min-width: 1280px)")
    const on = () => setDesk(m.matches)
    on()
    m.addEventListener("change", on)
    return () => m.removeEventListener("change", on)
  }, [])
  return desk
}

/** Both pictures, redrawn from the report and the contact whenever they change. */
function usePictures(card: string, only?: PostFormat) {
  const [pics, setPics] = useState<Partial<Record<PostFormat, Pic>>>({})
  const urls = useRef<string[]>([])
  useEffect(() => {
    let live = true
    const t = setTimeout(async () => {
      try {
        const formats: PostFormat[] = only ? [only] : ["post", "poster"]
        const blobs = await Promise.all(
          // the web version's post and poster (Figma D · L13b / L13c) on every screen
          formats.map((f) => drawMissingPost(JSON.parse(card), f, true))
        )
        if (!live) return
        urls.current.forEach((u) => URL.revokeObjectURL(u))
        const next: Partial<Record<PostFormat, Pic>> = {}
        formats.forEach((f, i) => {
          next[f] = { blob: blobs[i], url: URL.createObjectURL(blobs[i]) }
        })
        urls.current = Object.values(next).map((x) => x.url)
        setPics(next)
      } catch {}
    }, 200)
    return () => {
      live = false
      clearTimeout(t)
    }
  }, [card, only])
  return pics
}

/** The contact shown on the post and the poster, and what you can do with the pictures: share, save, print. */
function usePost(only?: PostFormat) {
  const s = useBuddy()
  const d = s.draft
  const x = d.search
  // what's already known fills the form: what was used last time, else the report (the Publish page's name, phone and
  // email), else the account
  const [name, setName] = useState(
    x?.contactName ||
      d.owner?.trim().split(" ")[0] ||
      s.profile?.name?.split(" ")[0] ||
      ""
  )
  const [phone, setPhone] = useState(
    field(d, "contact").v || s.profile?.phone || ""
  )
  const [email, setEmail] = useState(
    x?.postEmail || field(d, "email").v || s.profile?.email || ""
  )
  const [tried, setTried] = useState(false)
  const ph = phone.trim()
  const em = email.trim()
  const phoneOk = !ph || /^\+?[\d\s()-]{7,}$/.test(ph)
  const emailOk = !em || EMAIL.test(em)
  const valid = !!name.trim() && !!(ph || em) && phoneOk && emailOk
  const shown = {
    name: name.trim() || "[your name]",
    phone: phoneOk ? ph : "",
    email: emailOk ? em : "",
  }
  const caption = postText(d, {
    name: shown.name,
    value:
      [shown.phone, shown.email].filter(Boolean).join(" · ") ||
      "[your phone or email]",
  })
  const pics = usePictures(JSON.stringify(postCard(d, shown)), only)

  const keep = (printed: boolean) =>
    update((st) => {
      const sx = st.draft.search
      if (!sx) return
      sx.contactName = name.trim()
      sx.postEmail = em
      if (printed) sx.posterAt = Date.now()
      else sx.steps = { ...sx.steps, share: true }
      if (ph) Object.assign(field(st.draft, "contact"), { v: ph, s: "ok" })
    })
  const check = () => {
    setTried(true)
    return valid
  }
  const ok = (f: PostFormat) => {
    setTried(true)
    if (!valid) toast("Add your name and a phone number or an email")
    return valid && !!pics[f]
  }
  const pet = (d.pet?.trim() || "pet").toLowerCase().replace(/[^a-z0-9]+/g, "-")
  const fileName = (f: PostFormat) => `missing-${pet}-${f}.png`
  const download = (f: PostFormat) => {
    const a = document.createElement("a")
    a.href = pics[f]!.url
    a.download = fileName(f)
    a.click()
  }
  const share = async () => {
    if (!ok("post")) return
    keep(false)
    const file = new File([pics.post!.blob], fileName("post"), {
      type: "image/png",
    })
    if (navigator.canShare?.({ files: [file] })) {
      try {
        await navigator.share({ files: [file], text: caption })
      } catch {}
      return
    }
    // no share menu here (most computers): save the picture instead
    download("post")
    toast(
      "This browser can’t share pictures — the image is saved. Post it from your photos."
    )
  }
  const save = (f: PostFormat) => {
    if (!ok(f)) return
    keep(f === "poster")
    download(f)
    toast(
      f === "post" ? "Post saved to this device" : "Poster saved to this device"
    )
  }
  const print = () => {
    if (!ok("poster")) return
    keep(true)
    printImage(pics.poster!.url)
  }
  return {
    name,
    setName,
    phone,
    setPhone,
    email,
    setEmail,
    ph,
    em,
    tried,
    check,
    phoneOk,
    emailOk,
    valid,
    pics,
    share,
    save,
    print,
  }
}

/** In Clue's chat: just the one asked for — the square social media post (share, save) or the A4 poster (save,
    print) — with the contact on it, changed right there. */
function PostInChat({ format }: { format: PostFormat }) {
  const k = usePost(format)
  const [edit, setEdit] = useState(!k.valid)
  const isPost = format === "post"
  const pic = k.pics[format]
  const pill =
    "inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-full px-4 text-[13px] font-bold transition-colors disabled:opacity-50"
  const main = cn(pill, "bg-navy text-white hover:bg-navy/90")
  const second = cn(pill, "bg-white text-navy shadow-soft hover:bg-tint")
  const on = [k.name.trim(), k.ph, k.em].filter(Boolean).join(" · ")
  const small = cn(inputCls, "h-11 text-[14px]")
  return (
    <div className="flex flex-col gap-3 pl-1">
      {pic ? (
        // eslint-disable-next-line @next/next/no-img-element -- a picture drawn on this device (blob: URL)
        <img
          src={pic.url}
          alt={isPost ? "Social media post preview" : "A4 poster preview"}
          className={cn(
            "rounded-[14px] shadow-soft",
            isPost
              ? "aspect-square w-[min(100%,300px)]"
              : "aspect-[1240/1754] w-[min(100%,240px)]"
          )}
        />
      ) : (
        <div
          className={cn(
            "grid place-items-center rounded-[14px] bg-tint text-xs text-muted-foreground",
            isPost
              ? "aspect-square w-[min(100%,300px)]"
              : "aspect-[1240/1754] w-[min(100%,240px)]"
          )}
        >
          …
        </div>
      )}
      {edit ? (
        <div className="flex max-w-[320px] flex-col gap-2">
          <input
            value={k.name}
            onChange={(e) => k.setName(e.target.value)}
            placeholder="Your name — first name is enough"
            autoComplete="given-name"
            aria-label="Contact name"
            className={small}
            aria-invalid={k.tried && !k.name.trim()}
          />
          <input
            type="tel"
            value={k.phone}
            onChange={(e) => k.setPhone(e.target.value)}
            placeholder={isPost ? "Phone number (optional)" : "Phone number"}
            autoComplete="tel"
            aria-label="Phone number"
            className={small}
            aria-invalid={(k.tried && !k.ph && !k.em) || !k.phoneOk}
          />
          <input
            type="email"
            value={k.email}
            onChange={(e) => k.setEmail(e.target.value)}
            placeholder="Email (optional)"
            autoComplete="email"
            aria-label="Email"
            className={small}
            aria-invalid={(k.tried && !k.ph && !k.em) || !k.emailOk}
          />
          <span className="text-xs font-semibold text-magenta">
            Everyone who sees it will see this contact.
          </span>
        </div>
      ) : (
        <p className="text-[13px] text-muted-foreground">
          Contact on it: <b className="text-navy">{on}</b> ·{" "}
          <button
            type="button"
            onClick={() => setEdit(true)}
            className={cn(textBtn, "text-[13px]")}
          >
            Change
          </button>
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        {isPost ? (
          <>
            <button
              type="button"
              onClick={k.share}
              disabled={!pic}
              className={main}
            >
              <ShareIcon />
              Share
            </button>
            <button
              type="button"
              onClick={() => k.save("post")}
              disabled={!pic}
              className={second}
            >
              <SaveIcon />
              Save
            </button>
          </>
        ) : (
          <>
            <button
              type="button"
              onClick={() => k.save("poster")}
              disabled={!pic}
              className={main}
            >
              <SaveIcon />
              Save A4
            </button>
            <button
              type="button"
              onClick={k.print}
              disabled={!pic}
              className={second}
            >
              <PrintIcon />
              Print
            </button>
          </>
        )}
      </div>
    </div>
  )
}

/** The report as a square social media post and a printable A4 poster: one contact form, both pictures made from it. */
function Announcement({ onClose }: { onClose: () => void }) {
  const {
    name,
    setName,
    phone,
    setPhone,
    email,
    setEmail,
    ph,
    em,
    tried,
    phoneOk,
    emailOk,
    valid,
    pics,
    share,
    save,
    print,
  } = usePost()
  const [openFormat, setOpenFormat] = useState<PostFormat | null>(null)
  // the earlier pages' buttons: small navy for the main one, white with a lilac edge for the other
  const btn =
    "inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-[12px] px-4 text-[13px] font-semibold outline-none focus-visible:shadow-[0_0_0_3px_#765f9a] disabled:opacity-50"
  const main = cn(btn, "bg-[#0b1d66] text-white hover:bg-[#10288b]")
  const second = cn(
    btn,
    "border border-[#dfd9fc] bg-white text-[#0b1d66] hover:bg-[#f8f7ff]"
  )
  const ratio = (f: PostFormat) =>
    f === "post" ? "aspect-square" : "aspect-[1240/1754]"
  const preview = (f: PostFormat, alt: string, cls: string) =>
    pics[f] ? (
      // eslint-disable-next-line @next/next/no-img-element -- a picture drawn on this device (blob: URL)
      <img src={pics[f]!.url} alt={alt} className={cn(ratio(f), cls)} />
    ) : (
      <div
        className={cn(
          "grid place-items-center bg-[#f1ebfc] text-xs text-[#514b7a]",
          ratio(f),
          cls
        )}
      >
        …
      </div>
    )
  // one format open at a time, so the two pictures don't compete
  const formats = [
    {
      f: "post" as const,
      title: "Social media post",
      note: "Square — for feeds, stories and chats",
      empty: "Fill in your contact details to get your post.",
      actions: [
        { label: "Share", icon: <ShareIcon />, run: share },
        { label: "Save", icon: <SaveIcon />, run: () => save("post") },
      ],
    },
    {
      f: "poster" as const,
      title: "Printable poster",
      note: "A4, big text, light on ink",
      empty: "Fill in your contact details to get your poster.",
      actions: [
        { label: "Print", icon: <PrintIcon />, run: print },
        { label: "Save", icon: <SaveIcon />, run: () => save("poster") },
      ],
    },
  ]
  // as the Publish page: the label on the left, the field on the right
  const row = (
    id: string,
    label: React.ReactNode,
    input: React.ReactNode,
    error?: string
  ) => (
    <div className="grid grid-cols-[104px_minmax(0,1fr)] items-start gap-x-2.5">
      <label
        htmlFor={id}
        className="pt-[10px] text-[12.5px] leading-[18px] font-bold text-[#514b7a]"
      >
        {label}
      </label>
      <div className="flex flex-col gap-1">
        {input}
        {error && (
          <span className="text-[12px] font-semibold text-[#8120bd]">
            {error}
          </span>
        )}
      </div>
    </div>
  )
  const inp =
    "h-[38px] w-full rounded-[14px] border border-[#dfd9fc] bg-white px-3 text-[14.5px] font-semibold text-[#0b1d66] outline-none placeholder:text-[12px] placeholder:font-normal placeholder:text-[#6b637f] focus:border-[#0b1d66] aria-invalid:border-[#8120bd]"
  const opt = <span className="block font-normal">optional</span>
  return (
    <Sheet open onClose={onClose} title="Post & poster">
      <p className="-mt-2 text-[14px] leading-[20px] text-[#514b7a]">
        Both are made from your report. Check your contact first, then share or
        print — nothing is posted automatically.
      </p>

      <div className="flex flex-col gap-1">
        <h3 className="text-[16px] leading-6 font-bold text-[#0b1d66]">
          Contact on it
        </h3>
        <p className="text-[13px] leading-[18px] text-[#514b7a]">
          Your name, and a phone number, an email or both.
        </p>
      </div>
      <div className="flex flex-col gap-3">
        {row(
          "post-name",
          "Name",
          <input
            id="post-name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="First name is enough"
            autoComplete="given-name"
            className={inp}
            aria-invalid={tried && !name.trim()}
          />,
          tried && !name.trim() ? "Add your name." : ""
        )}
        {row(
          "post-phone",
          <>Phone{opt}</>,
          <input
            id="post-phone"
            type="tel"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="+351 900 000 000"
            autoComplete="tel"
            className={inp}
            aria-invalid={(tried && !ph && !em) || !phoneOk}
          />,
          !phoneOk ? "This doesn’t look like a phone number." : ""
        )}
        {row(
          "post-email",
          <>Email{opt}</>,
          <input
            id="post-email"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@example.com"
            autoComplete="email"
            className={inp}
            aria-invalid={(tried && !ph && !em) || !emailOk}
          />,
          !emailOk
            ? "This doesn’t look like an email."
            : tried && !ph && !em
              ? "Add a phone number or an email."
              : ""
        )}
      </div>
      <p className="text-[12.5px] leading-[17px] font-semibold text-[#8120bd]">
        Everyone who sees your post or poster will see this contact.
      </p>

      {/* the two formats: no lines, a little air between them */}
      <div className="mt-1 flex flex-col gap-3">
        {formats.map(({ f, title, note, empty, actions }) => {
          // no contact yet: a placeholder in its place; the picture comes once the contact is there
          const isOpen = valid && openFormat === f
          return (
            <div key={f} className="flex flex-col gap-3">
              <button
                type="button"
                aria-expanded={valid ? isOpen : undefined}
                disabled={!valid}
                onClick={() => setOpenFormat(isOpen ? null : f)}
                className="flex cursor-pointer items-center gap-3 rounded-[14px] text-left outline-none focus-visible:shadow-[0_0_0_3px_#765f9a] disabled:cursor-default"
              >
                <span className="grid w-14 shrink-0 place-items-center">
                  {!valid ? (
                    <span
                      aria-hidden
                      className={cn(
                        "grid place-items-center rounded-[6px] bg-[#f1ebfc]",
                        ratio(f),
                        f === "post" ? "w-14" : "w-10"
                      )}
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element -- small static picture */}
                      <img
                        src="/assets/desktop/empty-paw.svg"
                        alt=""
                        className="size-5"
                      />
                    </span>
                  ) : (
                    preview(
                      f,
                      "",
                      cn(
                        "rounded-[6px] shadow-[0_4px_10px_rgb(16_40_139/0.15)]",
                        f === "post" ? "w-14" : "w-10"
                      )
                    )
                  )}
                </span>
                <span className="flex min-w-0 flex-1 flex-col">
                  <b className="text-[15px] leading-5 font-bold text-[#0b1d66]">
                    {title}
                  </b>
                  <span className="text-[12.5px] leading-[17px] text-[#514b7a]">
                    {valid ? note : empty}
                  </span>
                </span>
                {valid && (
                  <DisclosureChevron
                    open={isOpen}
                    className="shrink-0 text-[#514b7a]"
                  />
                )}
              </button>
              {isOpen && (
                <div className="flex flex-col items-center gap-3 pb-2">
                  {preview(
                    f,
                    `${title} preview`,
                    cn(
                      "rounded-[14px] shadow-[0_10px_14px_rgb(16_40_139/0.1)]",
                      f === "post"
                        ? "w-[min(100%,320px)]"
                        : "w-[min(100%,260px)]"
                    )
                  )}
                  <div className="flex gap-2">
                    {actions.map((x, i) => (
                      <button
                        key={x.label}
                        type="button"
                        onClick={x.run}
                        disabled={!pics[f]}
                        className={i ? second : main}
                      >
                        {x.icon}
                        {x.label}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )
        })}
      </div>
    </Sheet>
  )
}

/* ---------- Delete report: stop searching without a confirmed reunion — the report, photos and matches are deleted ---------- */

export function CloseSearchDialog({
  open,
  onClose,
}: {
  open: boolean
  onClose: () => void
}) {
  const router = useRouter()
  const published = !!useBuddy().draft.submitted
  if (!open) return null
  return (
    <div
      className={cn(
        "fixed inset-0 z-[900] grid place-items-center bg-navy/30 p-5",
        deskDialog.overlay
      )}
      role="dialog"
      aria-modal="true"
      aria-labelledby="close-search-title"
    >
      <div
        className={cn(
          "flex w-full max-w-[380px] flex-col gap-3 rounded-[24px] bg-white p-5 shadow-[0_20px_50px_rgb(16_40_139/0.25)]",
          deskDialog.card
        )}
      >
        <div className={cn("flex items-center gap-3", deskDialog.head)}>
          <Clue state="no-results" width={56} alt="" className="xl:hidden" />
          <ClueGlass width={48} className="hidden xl:block" />
          <h2
            id="close-search-title"
            className={cn("text-[18px] font-extrabold", deskDialog.title)}
          >
            Delete this report?
          </h2>
        </div>
        <p className={cn("text-sm text-muted-foreground", deskDialog.text)}>
          {published
            ? "It will be removed from the search map and you’ll stop getting notifications about potential matches. Your report, photos and potential matches will be deleted. This can’t be undone."
            : "Your report, photos and potential matches will be deleted from this device. This can’t be undone."}
        </p>
        <div className={cn("flex flex-wrap justify-end gap-2", deskDialog.row)}>
          <Button
            variant="outline"
            className={cn(deskDialog.btn, deskDialog.white)}
            onClick={onClose}
          >
            Keep my report
          </Button>
          <Button
            className={cn(
              "bg-magenta hover:bg-magenta/90",
              deskDialog.btn,
              // computer: the alarm button of the design system, not the navy main one
              "xl:bg-transparent xl:hover:bg-transparent",
              deskBtn.destructive
            )}
            onClick={() => {
              markEnding()
              router.push("/")
              closeSearch()
              onClose()
              toast("Your report is deleted")
            }}
          >
            Delete report
          </Button>
        </div>
      </div>
    </div>
  )
}
