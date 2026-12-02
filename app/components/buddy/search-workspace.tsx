"use client"

/* Search Workspace (spec "Buddy — Search Workspace"): where the owner keeps searching for days or weeks.
   One search record (the report's draft_id) shared by Clue and the form: matches, saved / dismissed ones, map
   settings, checklist and Clue's conversation all live on `draft.search`, so switching modes loses nothing.
   Clue opens the same components the form shows — there is no second version of any tool.
   Nothing is published, posted, sent or deleted without the owner. */

import Link from "next/link"
import { useRouter } from "next/navigation"
import { useEffect, useMemo, useRef, useState } from "react"

import { cn } from "@/lib/utils"
import { atBearing, type LatLng } from "@/lib/ai/engine"
import { cap, field, searchOutdated, type HelpFrom, type HelpKind, type LostDraft, type SearchMapSettings, type WorkspaceMsg, type WorkspaceTool } from "@/lib/ai/story"
import { fmtKm, kmBetween, nearbyHelp } from "@/lib/demo-data"
import { REPORT_PATH } from "@/lib/guide"
import { toSpecies } from "@/lib/lost-pets/query"
import {
  activeMatches,
  candidateFor,
  candidates,
  clean,
  closeSearch,
  findPotentialMatches,
  mapSettings,
  markVisit,
  matchGroups,
  missingDate,
  needsAutoCheck,
  nextSteps,
  onSearch,
  otherLost,
  postText,
  saveMatch,
  saveSearchResult,
  SEARCH,
  tickStep,
  unavailable,
  unsaveMatch,
} from "@/lib/lost-search"
import { saysReunited } from "@/lib/report/clue"
import { getState, update, useBuddy, type BuddyState } from "@/lib/store"
import { toast } from "@/lib/toast"
import { Clue } from "@/components/buddy/clue"
import { MicButton, PetPhoto, speciesEmoji } from "@/components/buddy/kit"
import { ArrowRightIcon } from "@/components/buddy/icons"
import { drawMissingPost, POST_SIZE, postCard, type PostFormat } from "@/lib/social-image"
import { centerFor, ReportFields } from "@/components/buddy/lost-report"
import {
  CompleteDialog,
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
import { BuddyMap, type Pin } from "@/components/buddy/map"
import { BackLink } from "@/components/buddy/page-title"
import { InputBar, PhotoRow, ReadButton, useReadAloud } from "@/components/buddy/report-screen"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"

type Groups = ReturnType<typeof matchGroups>
const plural = (n: number, one: string, many = `${one}es`) => `${n} ${n === 1 ? one : many}`
const speciesOf = (d: LostDraft) => toSpecies(field(d, "species").v || d.species)
/** "Max", or "your dog". */
const nameOrKind = (d: LostDraft) => d.pet?.trim() || `your ${speciesOf(d) ?? "pet"}`

/* ---------- the page ---------- */

export function SearchWorkspace() {
  const { s, d, ready, router } = useOpenSearch(false)
  const [center, setCenter] = useState<LatLng | null>(null)
  const [checking, setChecking] = useState(false)
  const [dialog, setDialog] = useState<null | "share" | "poster" | "close" | "found">(null)
  const place = `${d.lostPin}|${field(d, "lost").v}|${field(d, "city").v}`

  useEffect(() => {
    if (ready) markVisit()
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
  useEffect(() => {
    if (!ready || !center || auto.current || !needsAutoCheck(getState().draft)) return
    auto.current = true
    setChecking(true)
    findPotentialMatches(getState().draft, getState().draft.lostPin ?? center)
      .then((found) => saveSearchResult(found))
      .catch(() => saveSearchResult(null, "Matching failed"))
      .finally(() => setChecking(false))
  }, [ready, center])

  if (!ready) return null
  const base = d.lostPin ?? center
  const groups = matchGroups(d.search, (k) => !!unavailable(s, k))
  const open = (t: WorkspaceTool) => {
    if (t === "matches" || t === "saved") {
      // one match: straight to its card; several: the Potential matches screen
      const all = t === "saved" ? groups.saved : [...groups.fresh, ...groups.unreviewed, ...groups.saved]
      router.push(all.length === 1 ? SEARCH.match(all[0].key) : SEARCH.matches)
    } else if (t === "share" || t === "poster") setDialog(t)
    else if (t === "found") setDialog("found")
    else if (t === "edit") router.push(REPORT_PATH)
    else if (t === "publish") router.push(SEARCH.publish)
    else if (t === "recheck") router.push(SEARCH.searching)
    else document.getElementById(`ws-${t}`)?.scrollIntoView({ behavior: "smooth", block: "start" })
  }
  const tools = { d, s, base, groups, onTool: open }

  return (
    <div className="flex flex-col gap-5 pb-20 md:pb-24">
      {/* "My pet is found" stays at the top, always in reach — small, so it doesn't push the search down */}
      <div className="flex items-center justify-between gap-3">
        <BackLink href="/">Home</BackLink>
        <Button variant="outline" size="sm" className="h-9 px-4" onClick={() => setDialog("found")}>
          My pet is found
        </Button>
      </div>
      <header className="flex min-w-0 flex-col gap-2">
        <h1 className="text-h1">Search for {nameOrKind(d)}</h1>
        <Publication d={d} />
        <SearchStatus d={d} groups={groups} checking={checking} onOpen={() => open(groups.fresh.length || groups.unreviewed.length ? "matches" : "saved")} />
      </header>

      <ReportSummary d={d} onShare={() => setDialog("share")} onPoster={() => setDialog("poster")} onClose={() => setDialog("close")} />
      {searchOutdated(d) && <Outdated />}

      {/* one page, in the order to work through it; Clue at the bottom for questions */}
      <div className="flex flex-col gap-10">
        <NextSteps {...tools} title="Your steps" />
        <SharingSection onTool={open} />
        <Nearby {...tools} />
        <AskClue {...tools} />
      </div>

      <SharePost open={dialog === "share"} onClose={() => setDialog(null)} />
      <PosterDialog open={dialog === "poster"} onClose={() => setDialog(null)} />
      <CloseSearchDialog open={dialog === "close"} onClose={() => setDialog(null)} />
      <CompleteDialog open={dialog === "found"} onClose={() => setDialog(null)} />
    </div>
  )
}

type ToolProps = { d: LostDraft; s: BuddyState; base: LatLng | null; groups: Groups; onTool: (t: WorkspaceTool) => void }

/* ---------- title area: publication and search status are separate facts ---------- */

function Publication({ d }: { d: LostDraft }) {
  const email = field(d, "email").v
  const alerts = d.search?.alerts !== false
  if (!d.submitted)
    return (
      <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[13.5px]">
        <span className="rounded-full bg-tint px-2.5 py-0.5 text-[12px] font-bold text-navy">Report not published</span>
        <Link href={SEARCH.publish} className={textBtn}>
          Publish my report
        </Link>
      </p>
    )
  return (
    <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px] text-muted-foreground">
      <span className="rounded-full bg-match-soft px-2.5 py-0.5 text-[12px] font-bold text-teal">✓ Report published</span>
      <span>
        {alerts ? `Match emails${email ? ` to ${email}` : ""}` : "Match emails are off"} ·{" "}
        <button
          type="button"
          className={cn(textBtn, "text-[13px]")}
          onClick={() => {
            onSearch((x) => void (x.alerts = !alerts))
            toast(alerts ? "You won’t get match emails. Your report stays on the map and the search goes on." : "Match emails are on again")
          }}
        >
          {alerts ? "Unsubscribe" : "Turn on"}
        </button>
      </span>
    </p>
  )
}

function SearchStatus({ d, groups, checking, onOpen }: { d: LostDraft; groups: Groups; checking: boolean; onOpen: () => void }) {
  const x = d.search
  const n = nameOrKind(d)
  const { fresh, unreviewed, saved } = groups
  let title: string
  let sub = ""
  if (checking) title = "Checking for potential matches..."
  else if (x?.error) {
    title = "Search unavailable"
    sub = "We couldn’t check for matches because of a technical problem. It doesn’t mean there are none."
  } else if (!x?.ranAt) title = "Not checked for matches yet"
  else if (fresh.length) {
    title = `${plural(fresh.length, "new potential match")}.`
    sub = `We’ve found animals that could be ${n}.`
  } else if (saved.length) title = `${plural(saved.length, "saved match")} to check.`
  else if (unreviewed.length) title = `${plural(unreviewed.length, "potential match")} to check.`
  else {
    title = "No potential matches yet."
    sub = d.submitted ? "We’ll keep checking new reports and notify you when we find a potential match." : ""
  }
  return (
    <div className="flex flex-col gap-0.5" role="status">
      {!checking && (fresh.length || saved.length || unreviewed.length) ? (
        <button type="button" onClick={onOpen} className="cursor-pointer self-start text-left text-[17px] leading-[22px] font-extrabold text-navy underline decoration-navy/30 underline-offset-4 hover:decoration-navy">
          {title.replace(/\.$/, "")} →
        </button>
      ) : (
        <b className={cn("text-[17px] leading-[22px] font-extrabold", x?.error && !checking && "text-magenta")}>{title}</b>
      )}
      {sub && <span className="text-[13.5px] leading-[19px] text-muted-foreground">{sub}</span>}
      {x?.ranAt && !x.error && !checking && !searchOutdated(d) && (
        <span className="text-xs text-muted-foreground">
          Last checked {fmtWhen(x.ranAt).toLowerCase()} ·{" "}
          <Link href={SEARCH.searching} className="font-bold text-green underline underline-offset-2">
            Check again
          </Link>
        </span>
      )}
      {(x?.error || !x?.ranAt) && !checking && (
        <Link href={SEARCH.searching} className={cn(textBtn, "mt-1 self-start text-green")}>
          {x?.error ? "Try again" : "Check for matches"}
        </Link>
      )}
    </div>
  )
}

/* ---------- the owner's own report: collapsed by default ---------- */

function ReportSummary({ d, onShare, onPoster, onClose }: { d: LostDraft; onShare: () => void; onPoster: () => void; onClose: () => void }) {
  const [view, setView] = useState<null | "full" | "edit">(null)
  const open = view === "full"
  const editing = view === "edit"
  const v = (k: Parameters<typeof field>[1]) => clean(field(d, k).v)
  const sp = speciesOf(d) ?? "pet"
  const looks = [v("breed") || clean(d.photoBreed), v("size"), v("colour")].filter(Boolean)
  const where = [/^pin\s+-?\d/i.test(field(d, "lost").v) ? "at the spot marked on the map" : v("lost"), v("city")].filter(Boolean).join(", ")
  const when = missingDate(d) || v("time")
  const rows = d.fields.filter((f) => f.k !== "home" && clean(f.v))
  return (
    <section className="flex flex-col gap-3 rounded-[22px] bg-lost-soft p-3.5" aria-label="Your lost pet report">
      <div className="flex items-start gap-3">
        <PetPhoto src={d.lostPhoto} emoji={speciesEmoji(sp)} size={64} className={d.lostPhoto ? undefined : "bg-transparent"} />
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="flex flex-wrap items-center gap-1.5">
            <Badge variant="lost" className="text-[11px]">
              Lost {sp}
            </Badge>
            <b className="text-[16px] font-extrabold">{d.pet?.trim() || `Your ${sp}`}</b>
          </span>
          {looks.length > 0 && <span className="text-[13.5px] leading-[18px] text-navy">{looks.join(" · ")}</span>}
          <span className="text-[12.5px] leading-[17px] text-muted-foreground">
            {[where && `Last seen ${where}`, when && `missing since ${when}`].filter(Boolean).join(" · ")}
          </span>
          {!editing && (
            <button type="button" aria-expanded={open} onClick={() => setView(open ? null : "full")} className={cn(textBtn, "self-start pt-1 text-[13px]")}>
              {open ? "Hide full report ▴" : "Full report ▾"}
            </button>
          )}
        </div>
        {/* always visible: the report can be corrected here, then folded back with Done */}
        <button type="button" aria-expanded={editing} onClick={() => setView(editing ? null : "edit")} className="flex shrink-0 cursor-pointer items-center gap-1 text-[13.5px] font-bold text-navy hover:underline">
          {/* eslint-disable-next-line @next/next/no-img-element -- small static icon */}
          <img src="/assets/edit.svg" alt="" width={16} height={16} />
          {editing ? "Done" : "Edit"}
        </button>
      </div>
      {editing && (
        <div className="flex flex-col gap-3">
          <PhotoRow d={d} />
          <ReportFields d={d} />
          <p className="text-xs text-muted-foreground">Changes are saved as you type{d.submitted ? " and update your published report" : ""}.</p>
          <Button variant="outline" size="sm" className="self-end" onClick={() => setView(null)}>
            Done
          </Button>
        </div>
      )}
      {open && (
        <div className="flex flex-col gap-4 pl-0 md:pl-[76px]">
          <dl className="grid grid-cols-[112px_minmax(0,1fr)] gap-x-3 gap-y-2 text-[14px] leading-[19px]">
            {rows.map((f) => (
              <div key={f.k} className="contents">
                <dt className="pt-px text-xs font-semibold text-muted-foreground">{f.label}</dt>
                <dd className="text-navy">{f.k === "time" ? when || clean(f.v) : clean(f.v)}</dd>
              </div>
            ))}
            {d.search?.home && (
              <div className="contents">
                <dt className="pt-px text-xs font-semibold text-muted-foreground">Home area</dt>
                <dd className="text-muted-foreground">Saved privately — never shown on your report</dd>
              </div>
            )}
          </dl>
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" className="h-11" onClick={onShare}>
              Share post
            </Button>
            <Button variant="outline" className="h-11" onClick={onPoster}>
              Print poster
            </Button>
          </div>
          <button type="button" className={cn(textBtn, "self-start text-magenta")} onClick={onClose}>
            Close report
          </button>
        </div>
      )}
    </section>
  )
}

function SectionHead({ title, children, id }: { title: string; children?: React.ReactNode; id?: string }) {
  return (
    <div id={id} className="flex scroll-mt-24 flex-col gap-0.5">
      <h2 className="text-section">{title}</h2>
      {children && <p className="text-[13.5px] leading-[19px] text-muted-foreground">{children}</p>}
    </div>
  )
}

function MatchesSection({ d, groups }: ToolProps) {
  const router = useRouter()
  const { fresh, unreviewed } = groups
  const outdated = searchOutdated(d)
  return (
    <section className="flex flex-col gap-3">
      <div className="flex flex-col gap-1">
        <h1 className="text-h1">Potential matches</h1>
        <p className="text-[13.5px] leading-[19px] text-muted-foreground">{fresh.length || unreviewed.length ? "Found and spotted animals that could be your pet. You don’t have to check them all." : d.search?.ranAt ? "No potential matches yet." : "Not checked yet."}</p>
      </div>
      {outdated && <Outdated />}
      {fresh.length > 0 && (
        <div className="flex flex-col gap-1">
          <h3 className="text-[13px] font-extrabold tracking-wide text-teal uppercase">New · {fresh.length}</h3>
          <MatchList matches={fresh} fresh />
        </div>
      )}
      {unreviewed.length > 0 && (
        <div className="flex flex-col gap-1">
          <h3 className="text-[13px] font-extrabold tracking-wide text-muted-foreground uppercase">Not reviewed yet · {unreviewed.length}</h3>
          <MatchList matches={unreviewed} fresh={false} />
        </div>
      )}
      {!outdated && (
        <Button variant="green" className="self-start" onClick={() => router.push(SEARCH.searching)}>
          {d.search?.ranAt ? "Check for matches again" : "Check for matches"}
        </Button>
      )}
      {d.search?.ranAt ? <span className="text-xs text-muted-foreground">Last checked {fmtWhen(d.search.ranAt).toLowerCase()}</span> : null}
    </section>
  )
}

/** Potential matches once the owner has the workspace: New · Not reviewed yet · Saved. */
export function WorkspaceMatches() {
  const { s, d, ready } = useOpenSearch()
  if (!ready) return null
  const groups = matchGroups(d.search, (k) => !!unavailable(s, k))
  const p: ToolProps = { d, s, base: null, groups, onTool: () => {} }
  return (
    <div className="flex flex-col gap-6">
      <BackLink href={SEARCH.workspace}>Search workspace</BackLink>
      <MatchesSection {...p} />
      <SavedSection {...p} />
    </div>
  )
}

function SavedSection({ groups }: ToolProps) {
  if (!groups.saved.length) return null
  return (
    <section className="flex flex-col gap-2">
      <SectionHead id="ws-saved" title={`Saved matches · ${groups.saved.length}`}>
        Animals you saved to check, and the ones you contacted.
      </SectionHead>
      <MatchList matches={groups.saved} fresh={false} />
    </section>
  )
}

function SharingSection({ onTool }: { onTool: (t: WorkspaceTool) => void }) {
  return (
    <section className="flex flex-col gap-3">
      <SectionHead id="ws-share" title="Help more people find your pet">
        Spread the word about your missing pet.
      </SectionHead>
      <div className="flex flex-wrap gap-2">
        <Button onClick={() => onTool("share")}>Share post</Button>
        <Button variant="outline" onClick={() => onTool("poster")}>
          Print poster
        </Button>
      </div>
    </section>
  )
}

/** The compact card over the map when a marker is tapped. */
function MapCard({ c, km, ai, saved, base, onClose }: { c: NonNullable<ReturnType<typeof candidateFor>>; km: number; ai: boolean; saved: boolean; base: LatLng; onClose: () => void }) {
  const dismiss = useDismiss()
  const title = cap([c.size, (c.colourText || c.colour || "").toLowerCase(), c.breed || c.species || "animal"].filter(Boolean).join(" "))
  return (
    <div className="absolute inset-x-2 bottom-2 z-[600] flex flex-col gap-2 rounded-[18px] bg-white p-3 shadow-[0_10px_30px_rgb(16_40_139/0.22)]" role="dialog" aria-label={title}>
      <button type="button" onClick={onClose} aria-label="Close" className="absolute top-2 right-3 cursor-pointer text-lg leading-none text-muted-foreground hover:text-navy">
        ×
      </button>
      <div className="flex gap-3 pr-5">
        {c.photo ? <PetPhoto src={c.photo} size={60} /> : <NoPhoto size={60} />}
        <div className="flex min-w-0 flex-col gap-0.5">
          <span className="flex flex-wrap gap-1">
            <Badge variant={kindTag(c.kind)} className="text-[11px]">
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
          </span>
          {ai && <span className="text-xs font-bold text-pink-ink">AI found a potential match</span>}
        </div>
      </div>
      <div className="flex flex-wrap gap-x-4 gap-y-1">
        <Link href={SEARCH.match(c.key)} className={textBtn}>
          View details
        </Link>
        {saved ? (
          <button type="button" className={textBtn} onClick={() => unsaveMatch(c.key)}>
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

/* ---------- Nearby: one map — vets, shelters, pet shops, other lost pets, found / spotted animals of the same kind, AI matches ---------- */

const HELP_KINDS: [HelpKind, string][] = [
  ["vet", "Veterinary clinics"],
  ["shelter", "Shelters"],
  ["shop", "Pet shops"],
]
const HELP_ICON: Record<HelpKind, [string, string]> = { vet: ["🩺", "bg-topic-green"], shelter: ["🏠", "bg-teal-soft"], shop: ["🛍️", "bg-tint"] }

function Nearby({ d, s, base }: ToolProps) {
  const h = d.search?.help ?? { from: "last" as HelpFrom }
  const fromMe = h.from === "me" && !!h.ll
  const kinds = h.kinds ?? HELP_KINDS.map(([k]) => k)
  const set = mapSettings(d)
  const [note, setNote] = useState("")
  const [allPlaces, setAllPlaces] = useState(false)
  const [openKey, setOpenKey] = useState<string | null>(null)
  const n = d.pet?.trim() || "your pet"
  const sp = speciesOf(d)
  const many = sp ? `${sp}s` : "animals"
  const setHelp = (patch: Partial<typeof h>) => onSearch((x) => void (x.help = { ...h, ...patch }))
  const change = (patch: Partial<SearchMapSettings>) => onSearch((x) => void (x.map = { ...set, ...patch }))
  const origin: LatLng | null = fromMe ? (h.ll as LatLng) : base
  const x = d.search
  const dismissed = new Set((x?.matches ?? []).filter((m) => m.status === "dismissed").map((m) => m.key))
  const ai = new Set(activeMatches(x).filter((m) => !m.fromMap).map((m) => m.key))
  const saved = new Set((x?.matches ?? []).filter((m) => m.status === "saved" || m.status === "contacted").map((m) => m.key))
  const showFound = set.found || set.spotted

  const animals = useMemo(() => {
    if (!origin) return []
    return candidates(s)
      .filter((c) => !c.reunited && c.ll && !dismissed.has(c.key))
      .filter((c) => !sp || c.species === sp || ai.has(c.key))
      .filter((c) => (ai.has(c.key) && set.ai !== false) || showFound)
      .map((c) => ({ c, km: kmBetween(origin, c.ll!) }))
      .filter(({ km }) => km <= set.radiusKm)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- recomputed from the saved state on every change
  }, [s, origin?.[0], origin?.[1], showFound, set.ai, set.radiusKm, sp, x?.matches])

  if (!origin)
    return (
      <section className="flex flex-col gap-2">
        <SectionHead id="ws-help" title="Nearby">
          Add where {n} went missing to your report to see what’s around.
        </SectionHead>
      </section>
    )

  const places = set.help === false ? [] : nearbyHelp(origin).filter((p) => kinds.includes(p.kind))
  const lost = set.lost ? otherLost(s, d.id).filter((l) => (!sp || !l.species || l.species === sp) && kmBetween(origin, l.ll) <= set.radiusKm) : []
  const pins: Pin[] = [
    { ll: origin, kind: "mine", label: fromMe ? "My location" : "Last seen" },
    ...places.map((p) => ({ ll: p.ll, kind: p.kind, label: p.name })),
    ...lost.map((l) => ({ ll: l.ll, kind: "lost" as const, label: `Lost: ${l.title}` })),
    ...animals.map(({ c }) => ({ ll: c.ll!, kind: c.kind === "found" ? ("found" as const) : ("seen" as const), id: c.key, ai: ai.has(c.key), saved: saved.has(c.key), active: openKey === c.key, label: ai.has(c.key) ? "AI match" : c.kind === "found" ? "Found" : "Spotted" })),
  ]
  const fit = [0, 90, 180, 270].map((deg) => atBearing(origin, set.radiusKm, deg))
  const openC = openKey ? animals.find((v) => v.c.key === openKey) : null
  const chip = (on: boolean) =>
    cn("cursor-pointer rounded-full px-3 py-1.5 text-[12.5px] font-bold transition-colors", on ? "bg-navy text-white" : "bg-white/85 text-navy shadow-soft hover:bg-white")
  const toggle = (on: boolean, label: string, flip: () => void) => (
    <button key={label} type="button" aria-pressed={on} className={chip(on)} onClick={flip}>
      {on ? "✓ " : ""}
      {label}
    </button>
  )
  const aiOn = set.ai !== false
  return (
    <section className="flex flex-col gap-3">
      <SectionHead id="ws-help" title="Nearby">
        Vets and shelters can scan for a microchip if someone brings {n} in; pet shops are good places to ask about a poster. On the map you also see lost and found {many} around.
      </SectionHead>
      <span id="ws-map" className="scroll-mt-24" />
      <div role="radiogroup" aria-label="Around" className="flex flex-wrap gap-1.5">
        {(
          [
            ["last", `Where ${n} went missing`],
            ["me", "My current location"],
          ] as const
        ).map(([k, label]) => (
          <button
            key={k}
            type="button"
            role="radio"
            aria-checked={k === "me" ? fromMe : !fromMe}
            className={chip(k === "me" ? fromMe : !fromMe)}
            onClick={() => {
              setNote("")
              if (k === "last") return setHelp({ from: "last" })
              if (!navigator.geolocation) return setNote("Location isn’t available in this browser.")
              navigator.geolocation.getCurrentPosition(
                (pos) => setHelp({ from: "me", ll: [pos.coords.latitude, pos.coords.longitude], name: "My location" }),
                () => setNote("Location access is off — showing where your pet went missing."),
                { timeout: 8000 }
              )
            }}
          >
            {label}
          </button>
        ))}
      </div>
      {note && <span className="text-xs font-semibold text-magenta">{note}</span>}
      <div className="flex flex-wrap gap-1.5">
        {HELP_KINDS.map(([k, label]) => {
          const on = set.help !== false && kinds.includes(k)
          return toggle(on, label, () => {
            if (set.help === false) change({ help: true })
            setHelp({ kinds: on ? kinds.filter((y) => y !== k) : [...new Set([...kinds, k])] })
          })
        })}
        {toggle(set.lost, `Lost ${many}`, () => change({ lost: !set.lost }))}
        {toggle(showFound, `Found & spotted ${many}`, () => change({ found: !showFound, spotted: !showFound }))}
        {toggle(aiOn, "✧ AI matches", () => change({ ai: !aiOn }))}
      </div>
      <div className="relative">
        <BuddyMap className="h-[300px] md:h-[400px]" center={origin} zoom={14} fit={fit} pins={pins} circles={[{ center: origin, radius: set.radiusKm * 1000, style: "radius" }]} onPinClick={setOpenKey} />
        {openC && <MapCard c={openC.c} km={kmBetween(base ?? origin, openC.c.ll!)} ai={ai.has(openC.c.key)} saved={saved.has(openC.c.key)} base={base ?? origin} onClose={() => setOpenKey(null)} />}
      </div>
      <label className="flex items-center gap-3 text-[13px] font-bold">
        <span className="shrink-0">Within {fmtKm(set.radiusKm)}</span>
        <input type="range" min={0.5} max={10} step={0.5} value={set.radiusKm} onChange={(e) => change({ radiusKm: +e.target.value })} className="min-w-0 flex-1 accent-navy" aria-label="How far around" />
      </label>
      <p className="text-[12.5px] leading-[17px] text-muted-foreground">
        <span className="font-bold text-pink-ink">✧</span> = AI found a potential match · <span className="font-bold text-teal">★</span> = saved. Tap a found or spotted animal to see it.{" "}
        {animals.length || lost.length
          ? [animals.length && plural(animals.length, `found or spotted ${sp ?? "animal"}`, `found or spotted ${many}`), lost.length && `${lost.length} lost`].filter(Boolean).join(" and ") + ` within ${fmtKm(set.radiusKm)}.`
          : `No lost, found or spotted ${many} within ${fmtKm(set.radiusKm)} yet.`}
      </p>
      {places.length > 0 && (
        <ul className="flex flex-col divide-y divide-line border-y border-line">
          {(allPlaces ? places : places.slice(0, 3)).map((p) => (
            <li key={p.id} className="flex items-start gap-3 py-3">
              <span className={cn("grid size-9 shrink-0 place-items-center rounded-full text-base", HELP_ICON[p.kind][1])} aria-hidden>
                {HELP_ICON[p.kind][0]}
              </span>
              <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                <b className="text-sm leading-[18px]">{p.name}</b>
                <span className="text-xs text-muted-foreground">
                  {HELP_KINDS.find(([k]) => k === p.kind)![1].replace(/s$/, "")} · {fmtKm(p.km)} away · {p.hours}
                </span>
                <a className={cn(textBtn, "self-start pt-0.5 text-[12.5px]")} href={`https://www.openstreetmap.org/directions?route=${origin[0]}%2C${origin[1]}%3B${p.ll[0]}%2C${p.ll[1]}`} target="_blank" rel="noreferrer">
                  Get directions
                </a>
              </span>
            </li>
          ))}
        </ul>
      )}
      {/* the 3 nearest; the rest folded */}
      {places.length > 3 && (
        <button type="button" aria-expanded={allPlaces} onClick={() => setAllPlaces(!allPlaces)} className={cn(textBtn, "self-start text-[13px]")}>
          {allPlaces ? "Show fewer ▴" : `Show ${places.length - 3} more ▾`}
        </button>
      )}
      <p className="text-xs text-muted-foreground">Vets, shelters and shops are demo places: buddy doesn’t have a real directory of organisations, phone numbers or opening hours yet.</p>
    </section>
  )
}

/* ---------- Recommended next steps: adapts to the situation, ticks only what the app can know ---------- */

function NextSteps({ d, groups, onTool, title = "Recommended next steps" }: ToolProps & { title?: string }) {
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
  const shown = open ? steps : steps.filter((x) => x.id === first)
  return (
    <section className="flex flex-col gap-3">
      <div id="ws-steps" className="flex scroll-mt-24 items-end justify-between gap-3">
        <div className="flex flex-col gap-0.5">
          <h2 className="text-section">{title}</h2>
          <p className="text-[13.5px] leading-[19px] text-muted-foreground">
            {done} of {steps.length} done{open ? " · tick what you’ve done — nothing here is required." : ""}
          </p>
        </div>
        <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className={cn(textBtn, "shrink-0 text-[13px]")}>
          {open ? "Hide ▴" : `All steps ▾`}
        </button>
      </div>
      <ul className="flex flex-col gap-1">
        {shown.map((st) => (
          <li key={st.id} className="flex items-start gap-3 py-1.5">
            <input
              type="checkbox"
              checked={st.done}
              disabled={st.auto}
              onChange={(e) => tickStep(st.id, e.target.checked)}
              className="mt-0.5 size-[18px] shrink-0 cursor-pointer accent-teal disabled:cursor-default"
              aria-label={st.text}
            />
            <span className="flex min-w-0 flex-col gap-0.5">
              {st.id === first && <span className="text-[11px] font-extrabold tracking-wide text-teal uppercase">Do this first</span>}
              <span className={cn("text-[14px] leading-[19px]", st.done ? "text-muted-foreground line-through decoration-1" : "text-navy", st.id === first && "font-bold")}>{st.text}</span>
              <span className="flex gap-3 text-xs">
                {st.auto && st.done && <span className="font-semibold text-teal">Done</span>}
                {st.tool && !st.done && (
                  <button type="button" className={cn(textBtn, "text-xs")} onClick={() => onTool(st.tool!)}>
                    {st.tool === "publish" ? "Publish" : st.tool === "share" ? "Prepare post" : st.tool === "poster" ? "Create poster" : st.tool === "matches" ? "Check them" : "Show"}
                  </button>
                )}
              </span>
            </span>
          </li>
        ))}
      </ul>
    </section>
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

const INTENTS: [WorkspaceTool, RegExp][] = [
  ["recheck", /\b(again|re-?check|updated?)\b.*\bmatch|\bmatch\w*\b.*\bagain\b|check again/i],
  ["saved", /\bsaved\b/i],
  ["poster", /poster|flyer|print/i],
  ["share", /\bpost\b|facebook|instagram|social|share/i],
  ["help", /\bvets?\b|veterinar|shelter|clinic|pet ?shops?|put up|associations?/i],
  ["map", /\bmap\b|sighting|nearby reports?|explore|around/i],
  ["steps", /next step|what (should|can|do) i do|checklist|to-?do|advice|tips?/i],
  ["edit", /\bedit\b|change|update|correct|fix|description|add (a )?photo/i],
  ["publish", /\bpublish/i],
  ["matches", /\bmatch|potential|new reports?|check\b/i],
]

const REPLY: Record<WorkspaceTool, string> = {
  matches: "Here are your potential matches.",
  saved: "Here are the matches you saved.",
  map: "The map is on this page, under Nearby — I’ve scrolled to it. Tap a found or spotted animal to see it.",
  share: "I’ll prepare a post from your report — you check it and choose what contact to show.",
  poster: "I’ll make a poster from your report. A phone number is needed so people on the street can call.",
  help: "Vets, shelters and pet shops are on this page, under Nearby — I’ve scrolled to them.",
  steps: "Your steps are at the top of this page — start with the one marked “Do this first” and tick what you’ve done.",
  edit: "You can change anything in your report — it updates the same report, not a new one.",
  recheck: "Your report changed — I can check for matches using the updated information.",
  found: "",
  publish: "Publishing puts your report on the buddy search map and turns on emails about new potential matches.",
}

const SHOWN = 4

/** Clue at the bottom of the page: for questions, or when it's not clear what to do. */
function AskClue(p: ToolProps) {
  const { d, groups } = p
  const chat = d.search?.chat ?? []
  const { speaking, toggle } = useReadAloud()
  const endRef = useRef<HTMLDivElement>(null)
  const scrolled = useRef(false)
  const [all, setAll] = useState(false)
  const seen = useRef(chat.length)
  const lastTool = [...chat].reverse().find((m) => m.tool && !ON_PAGE.has(m.tool))?.id
  // the pinned "How can I help?" bar shows until the chat itself is on screen
  const sectionRef = useRef<HTMLElement>(null)
  const [chatInView, setChatInView] = useState(false)
  useEffect(() => {
    const el = sectionRef.current
    if (!el) return
    const io = new IntersectionObserver(([e]) => setChatInView(e.isIntersecting), { rootMargin: "0px 0px -120px 0px" })
    io.observe(el)
    return () => io.disconnect()
  }, [])
  // only a new message scrolls down — opening the page starts at the top
  useEffect(() => {
    if (chat.length <= seen.current) return void (seen.current = chat.length)
    seen.current = chat.length
    if (scrolled.current) scrolled.current = false
    else endRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" })
  }, [chat.length])

  const push = (...msgs: Omit<WorkspaceMsg, "id" | "at">[]) =>
    onSearch((x) => {
      x.chat = [...(x.chat ?? []), ...msgs.map((m, i) => ({ ...m, id: `w${Date.now().toString(36)}${i}`, at: Date.now() }))].slice(-40)
    })
  const ask = (tool: WorkspaceTool, said?: string, typed = false) => {
    if (ON_PAGE.has(tool)) {
      // it's already on the page: go there; Clue only answers when asked in words
      if (typed) {
        scrolled.current = true
        push({ from: "me", text: said ?? "" }, { from: "clue", text: REPLY[tool] })
      }
      if (tool === "steps") window.dispatchEvent(new Event("buddy:open-steps"))
      setTimeout(() => document.getElementById(`ws-${tool}`)?.scrollIntoView({ behavior: "smooth", block: "start" }), 60)
      return
    }
    if (tool === "matches" || tool === "saved") {
      if (typed) push({ from: "me", text: said ?? "" }, { from: "clue", text: REPLY[tool] })
      return p.onTool(tool)
    }
    if (tool === "share" || tool === "poster" || tool === "edit" || tool === "publish") {
      p.onTool(tool)
      // a tapped suggestion just opens it — no echo in the chat
      if (!typed) return
    }
    push({ from: "me", text: said ?? CLUE_TOOLS[tool] ?? tool }, { from: "clue", text: REPLY[tool], tool })
  }
  const send = (text: string) => {
    const t = text.trim()
    if (!t) return
    if (saysReunited(d, t)) {
      push({ from: "me", text: t }, { from: "clue", text: `That’s wonderful news! I’m so glad ${d.pet?.trim() || "your pet"} is back home.\n\nWould you like to complete your search?`, tool: "found" })
      return
    }
    const hit = INTENTS.find(([, re]) => re.test(t))?.[0]
    if (!hit) {
      push({ from: "me", text: t }, { from: "clue", text: "I can explain any step, take you to your matches, the map or nearby help, prepare a post or a poster, or help you update your report. What would you like?" })
      return
    }
    if (hit === "help" && /home/i.test(t)) onSearch((x) => void (x.help = { ...x.help, from: "home" }))
    ask(hit, t, true)
  }

  return (
    <>
    <section ref={sectionRef} className="flex flex-col gap-4" aria-label="Ask Clue">
      <Bubble
        id="ask"
        hero
        text="Have a question, or not sure what to do? Ask me."
        speaking={speaking}
        onRead={toggle}
      />
      {chat.length > SHOWN && !all && (
        <button type="button" onClick={() => setAll(true)} className={cn(textBtn, "self-center text-[13px]")}>
          Show earlier messages ({chat.length - SHOWN})
        </button>
      )}
      {(all ? chat : chat.slice(-SHOWN)).map((m) =>
        m.from === "me" ? (
          <p key={m.id} className="max-w-[80%] self-end rounded-[20px] rounded-br-md bg-navy px-3.5 py-2.5 text-[14px] leading-[19px] text-white">
            {m.text}
          </p>
        ) : (
          <div key={m.id} className="flex flex-col gap-3">
            <Bubble id={m.id} text={m.text} speaking={speaking} onRead={toggle} />
            {m.tool && m.id === lastTool && <ToolInChat tool={m.tool} {...p} />}
          </div>
        )
      )}
      <div className="flex flex-wrap gap-1.5" aria-label="Suggestions">
        <button type="button" onClick={() => send("What should I do first?")} className="cursor-pointer rounded-full bg-white/85 px-3 py-1.5 text-[13px] font-bold text-navy shadow-soft hover:bg-white">
          What should I do first?
        </button>
        {suggestions(d, groups)
          .filter((t) => !ON_PAGE.has(t))
          .map((t) => (
            <button key={t} type="button" onClick={() => ask(t, CLUE_TOOLS[t])} className="cursor-pointer rounded-full bg-white/85 px-3 py-1.5 text-[13px] font-bold text-navy shadow-soft hover:bg-white">
              {CLUE_TOOLS[t]}
            </button>
          ))}
      </div>
      <div ref={endRef} />
      <InputBar onSend={send} photos={false} placeholder="Ask Clue — type or speak…" />
    </section>
    {!chatInView && <PinnedClue onSend={(t) => (send(t), setTimeout(() => endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" }), 80))} />}
    </>
  )
}

/** Clue pinned at the bottom of the screen, above the tab bar: always in reach. */
function PinnedClue({ onSend }: { onSend: (text: string) => void }) {
  const [v, setV] = useState("")
  return (
    <form
      className="fixed inset-x-3 bottom-[calc(98px+env(safe-area-inset-bottom))] z-30 mx-auto flex max-w-[560px] items-center gap-1.5 rounded-[26px] bg-white p-1.5 pl-1.5 shadow-lift md:bottom-6"
      onSubmit={(e) => {
        e.preventDefault()
        if (v.trim()) onSend(v.trim())
        setV("")
      }}
    >
      <Clue state="hello" width={40} alt="" className="shrink-0" />
      <input value={v} onChange={(e) => setV(e.target.value)} placeholder="How can I help?" aria-label="Ask Clue" className="h-10 min-w-0 flex-1 bg-transparent text-[15px] outline-none placeholder:text-[#767fa3]" />
      <MicButton value={v} onText={setV} />
      <Button type="submit" size="icon-sm" aria-label="Send" className="size-10">
        <ArrowRightIcon />
      </Button>
    </form>
  )
}

/** Clue's message, as in the report's dialog: the big Clue only next to the first one, a round speaker to read it aloud. */
function Bubble({ id, text, hero, speaking, onRead }: { id: string; text: string; hero?: boolean; speaking: string | null; onRead: (id: string, text: string) => void }) {
  const bubble = (
    <div className="relative max-w-[min(100%,520px)] rounded-[22px] rounded-bl-md bg-white py-3 pr-14 pl-4 text-[15px] leading-[21px] text-navy shadow-soft">
      <p className="whitespace-pre-line">{text}</p>
      <ReadButton speaking={speaking === id} onRead={() => onRead(id, text)} />
    </div>
  )
  if (!hero) return bubble
  return (
    <div className="flex items-end gap-2">
      <Clue state="hello" width={140} alt="Clue" priority className="shrink-0" />
      <div className="mb-3 max-w-[min(100%,420px)]">{bubble}</div>
    </div>
  )
}

/** The tool Clue opened — the very component the manual page shows. */
function ToolInChat({ tool, ...p }: ToolProps & { tool: WorkspaceTool }) {
  const [found, setFound] = useState(false)
  const router = useRouter()
  const btn = (label: string, run: () => void, variant: "default" | "green" | "outline" = "default") => (
    <Button variant={variant} className="self-start" onClick={run}>
      {label}
    </Button>
  )
  if (tool === "share") return btn("Prepare my post", () => p.onTool("share"))
  if (tool === "poster") return btn("Create poster", () => p.onTool("poster"))
  if (tool === "edit") return btn("Edit my report", () => router.push(REPORT_PATH), "outline")
  if (tool === "publish") return p.d.submitted ? null : btn("Publish my report", () => router.push(SEARCH.publish))
  if (tool === "recheck") return btn("Check for matches again", () => router.push(SEARCH.searching), "green")
  if (tool === "found")
    return (
      <>
        <div className="flex flex-wrap gap-2">
          {btn("Complete search", () => setFound(true))}
          <Button variant="outline" onClick={() => toast("Okay — your search goes on.")}>
            Not yet
          </Button>
        </div>
        <CompleteDialog open={found} onClose={() => setFound(false)} />
      </>
    )
  return null
}

/* ---------- Share post: from the saved report; only the contact is asked, only if missing ---------- */

function Sheet({ open, onClose, title, children }: { open: boolean; onClose: () => void; title: string; children: React.ReactNode }) {
  if (!open) return null
  return (
    <div className="fixed inset-0 z-[900] grid place-items-end bg-navy/30 md:place-items-center md:p-5" role="dialog" aria-modal="true" aria-label={title} onClick={onClose}>
      <div className="flex max-h-[92svh] w-full max-w-[520px] flex-col gap-3 overflow-y-auto *:shrink-0 rounded-t-[24px] bg-[#f6f7fc] p-5 shadow-[0_20px_50px_rgb(16_40_139/0.25)] md:rounded-[24px]" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-start justify-between gap-3">
          <h2 className="text-[19px] font-extrabold">{title}</h2>
          <button type="button" onClick={onClose} aria-label="Close" className="cursor-pointer text-xl leading-none text-muted-foreground hover:text-navy">
            ×
          </button>
        </div>
        {children}
      </div>
    </div>
  )
}

function SharePost({ open, onClose }: { open: boolean; onClose: () => void }) {
  return open ? <Announcement kind="share" onClose={onClose} /> : null
}

/* ---------- Print poster: the same sheet, an A4 picture to print; a phone number is needed ---------- */

function PosterDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  return open ? <Announcement kind="poster" onClose={onClose} /> : null
}

/** Print one picture on its own page (a hidden frame, so no pop-up). */
function printImage(url: string) {
  const f = document.createElement("iframe")
  f.style.cssText = "position:fixed;right:0;bottom:0;width:0;height:0;border:0"
  document.body.appendChild(f)
  const doc = f.contentDocument!
  doc.open()
  doc.write(`<!doctype html><title>Missing pet poster</title><style>@page{size:A4;margin:0}html,body{margin:0}img{display:block;width:100%;height:auto}</style><img src="${url}">`)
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

/** Share post and Print poster: one sheet, the same layout — preview, contact, the two buttons. */
function Announcement({ kind, onClose }: { kind: "share" | "poster"; onClose: () => void }) {
  const s = useBuddy()
  const d = s.draft
  const x = d.search
  const poster = kind === "poster"
  const [name, setName] = useState(x?.contactName || s.profile?.name?.split(" ")[0] || "")
  const [method, setMethod] = useState<"phone" | "email">(poster ? "phone" : (x?.postContact ?? (field(d, "contact").v ? "phone" : "email")))
  const [phone, setPhone] = useState(field(d, "contact").v || s.profile?.phone || "")
  const [email, setEmail] = useState(field(d, "email").v || s.profile?.email || "")
  const [format, setFormat] = useState<PostFormat>(poster ? "poster" : "story")
  const [image, setImage] = useState<{ blob: Blob; url: string } | null>(null)
  const [edited, setEdited] = useState<string | null>(null)
  const [tried, setTried] = useState(false)
  const value = method === "phone" ? phone.trim() : email.trim()
  const valueOk = method === "phone" ? /^\+?[\d\s()-]{7,}$/.test(value) : EMAIL.test(value)
  const valid = !!name.trim() && valueOk
  const contact = { name: name.trim() || "[your name]", value: value || `[your ${method}]` }
  const caption = edited ?? postText(d, contact)
  const card = JSON.stringify(postCard(d, { ...contact, method }))
  const thing = poster ? "poster" : "post"

  // redraw the picture when the report, the contact or the format changes
  const lastUrl = useRef<string | null>(null)
  useEffect(() => {
    let live = true
    const t = setTimeout(async () => {
      try {
        const blob = await drawMissingPost(JSON.parse(card), format)
        if (!live) return
        const url = URL.createObjectURL(blob)
        if (lastUrl.current) URL.revokeObjectURL(lastUrl.current)
        lastUrl.current = url
        setImage({ blob, url })
      } catch {}
    }, 200)
    return () => {
      live = false
      clearTimeout(t)
    }
  }, [card, format])

  const keep = () =>
    update((st) => {
      const sx = st.draft.search
      if (!sx) return
      sx.contactName = name.trim()
      if (poster) sx.posterAt = Date.now()
      else {
        sx.postContact = method
        sx.steps = { ...sx.steps, share: true }
      }
      if (method === "phone" && phone.trim()) Object.assign(field(st.draft, "contact"), { v: phone.trim(), s: "ok" })
    })
  const ok = () => {
    setTried(true)
    if (!valid) toast(poster ? "Add your name and a phone number people can call" : "Add your name and a way to contact you first")
    return valid && !!image
  }
  const fileName = `missing-${(d.pet?.trim() || "pet").toLowerCase().replace(/[^a-z0-9]+/g, "-")}-${format}.png`
  const save = () => {
    const a = document.createElement("a")
    a.href = image!.url
    a.download = fileName
    a.click()
  }
  const primary = async () => {
    if (!ok()) return
    keep()
    if (poster) return printImage(image!.url)
    const file = new File([image!.blob], fileName, { type: "image/png" })
    if (navigator.canShare?.({ files: [file] })) {
      try {
        await navigator.share({ files: [file], text: caption })
      } catch {}
      return
    }
    save()
    toast("This browser can’t share pictures — the image is saved. Post it from your photos.")
  }
  const secondary = () => {
    if (!ok()) return
    keep()
    save()
    toast(poster ? "Poster saved — print it or send it to a print shop" : "Image saved — add it to your story or feed from your photos")
  }
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(caption)
      toast("Caption copied")
    } catch {
      toast("Couldn’t copy — select the text and copy it")
    }
  }
  const pill = (on: boolean) => cn("cursor-pointer rounded-full px-3 py-1.5 text-[12.5px] font-bold", on ? "bg-navy text-white" : "text-navy hover:bg-white/60")
  return (
    <Sheet open onClose={onClose} title={poster ? "Print a missing pet poster" : "Share a missing pet post"}>
      <p className="text-[13.5px] leading-[19px] text-muted-foreground">
        {poster
          ? `A poster made from your report — print it or save it, then put it up near where ${d.pet?.trim() || "your pet"} went missing.`
          : "A picture made from your report, ready for a story or a feed post. Nothing is posted automatically."}
      </p>
      {!poster && (
        <div role="radiogroup" aria-label="Picture size" className="flex gap-1">
          {(["story", "post"] as const).map((k) => (
            <button key={k} type="button" role="radio" aria-checked={format === k} onClick={() => setFormat(k)} className={pill(format === k)}>
              {POST_SIZE[k].label}
            </button>
          ))}
        </div>
      )}
      <div className="grid min-h-[200px] place-items-center">
        {image ? (
          // eslint-disable-next-line @next/next/no-img-element -- a picture drawn on this device (blob: URL)
          <img src={image.url} alt={`Missing pet ${thing} preview`} className={cn("rounded-[18px] shadow-soft", format === "post" ? "w-[280px]" : "h-[400px] w-auto")} />
        ) : (
          <p className="text-sm text-muted-foreground">Drawing your {thing}…</p>
        )}
      </div>
      <b className="text-[14px]">Who should people contact?</b>
      <label className="flex flex-col gap-1 text-[13px] font-bold">
        Contact name
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder="First name is enough" autoComplete="given-name" className={inputCls} aria-invalid={tried && !name.trim()} />
      </label>
      {!poster && (
        <div role="radiogroup" aria-label="Contact shown in the post" className="flex gap-1">
          {(["phone", "email"] as const).map((k) => (
            <button key={k} type="button" role="radio" aria-checked={method === k} onClick={() => (setMethod(k), setEdited(null))} className={pill(method === k)}>
              {k === "phone" ? "Phone number" : "Email"}
            </button>
          ))}
        </div>
      )}
      <label className="flex flex-col gap-1 text-[13px] font-bold">
        {poster ? "Phone number" : <span className="sr-only">{method === "phone" ? "Phone number" : "Email"}</span>}
        {method === "phone" ? (
          <input type="tel" value={phone} onChange={(e) => (setPhone(e.target.value), setEdited(null))} placeholder="+351 900 000 000" autoComplete="tel" className={inputCls} aria-invalid={tried && !valueOk} />
        ) : (
          <input type="email" value={email} onChange={(e) => (setEmail(e.target.value), setEdited(null))} placeholder="you@example.com" autoComplete="email" className={inputCls} aria-invalid={tried && !valueOk} />
        )}
      </label>
      <p className="text-xs font-semibold text-magenta">
        This {method === "phone" ? "phone number" : "email"} will be visible to everyone who sees your {thing}.
      </p>
      <div className="flex flex-wrap gap-2">
        <Button onClick={primary} disabled={!image}>
          {poster ? "Print poster" : "Share picture"}
        </Button>
        <Button variant="outline" onClick={secondary} disabled={!image}>
          Save picture
        </Button>
      </div>
      {!poster && (
        <details className="text-[13px]">
          <summary className="cursor-pointer font-bold text-navy">Caption for a feed post (optional)</summary>
          <textarea value={caption} onChange={(e) => setEdited(e.target.value)} rows={8} aria-label="Caption" className={cn(inputCls, "mt-2 w-full resize-y text-[14px] leading-[20px] font-normal")} />
          <button type="button" onClick={copy} className={cn(textBtn, "mt-1")}>
            Copy caption
          </button>
        </details>
      )}
    </Sheet>
  )
}

/* ---------- Close report: stop searching without a confirmed reunion ---------- */

function CloseSearchDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const router = useRouter()
  const published = !!useBuddy().draft.submitted
  if (!open) return null
  return (
    <div className="fixed inset-0 z-[900] grid place-items-center bg-navy/30 p-5" role="dialog" aria-modal="true" aria-labelledby="close-search-title">
      <div className="flex w-full max-w-[380px] flex-col gap-3 rounded-[24px] bg-white p-5 shadow-[0_20px_50px_rgb(16_40_139/0.25)]">
        <div className="flex items-center gap-3">
          <Clue state="no-results" width={56} alt="" />
          <h2 id="close-search-title" className="text-[18px] font-extrabold">
            Close your search?
          </h2>
        </div>
        <p className="text-sm text-muted-foreground">
          {published
            ? "Your report will be removed from the map, and you will stop receiving notifications about potential matches."
            : "Your saved report and its potential matches will be deleted from this device."}
        </p>
        <div className="flex flex-wrap justify-end gap-2">
          <Button variant="outline" onClick={onClose}>
            Keep searching
          </Button>
          <Button
            className="bg-magenta hover:bg-magenta/90"
            onClick={() => {
              markEnding()
              router.push("/")
              closeSearch()
              onClose()
              toast("Your search is closed")
            }}
          >
            Close report
          </Button>
        </div>
      </div>
    </div>
  )
}
