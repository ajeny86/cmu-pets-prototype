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
import { cap, field, searchOutdated, type HelpFrom, type HelpKind, type LostDraft, type PanelTool, type SearchMapSettings, type WorkspaceMsg, type WorkspaceTool } from "@/lib/ai/story"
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
import { formSnapshot, saysReunited } from "@/lib/report/clue"
import { searchRadiusFor } from "@/lib/search-radius"
import { getState, update, useBuddy, type BuddyState } from "@/lib/store"
import { toast } from "@/lib/toast"
import { Clue } from "@/components/buddy/clue"
import { PetPhoto, speciesEmoji } from "@/components/buddy/kit"
import { drawMissingPost, POST_SIZE, postCard, type PostFormat } from "@/lib/social-image"
import { centerFor } from "@/components/buddy/lost-report"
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
  whiteBtn,
} from "@/components/buddy/lost-search"
import { BuddyMap, MapKey, placeLL, type Pin } from "@/components/buddy/map"
import { BackLink } from "@/components/buddy/page-title"
import { InputBar, ModeSwitch, ReadButton, useReadAloud } from "@/components/buddy/report-screen"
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
  const mode = d.mode ?? "clue"
  const open = (t: WorkspaceTool) => {
    if (t === "share" || t === "poster") setDialog(t)
    else if (t === "found") setDialog("found")
    else if (t === "edit") router.push(REPORT_PATH)
    else if (t === "publish") router.push(SEARCH.publish)
    else if (t === "recheck") router.push(SEARCH.searching)
    else if (mode === "clue" && isPanel(t)) {
      // in Clue the step's tool gets pinned and opened, like asking Clue for it
      onSearch((x) => {
        if (!(x.pinned ?? []).includes(t)) x.pinned = [...(x.pinned ?? []), t]
        x.panel = t
      })
      setTimeout(() => document.getElementById("ws-pinned")?.scrollIntoView({ behavior: "smooth", block: "start" }), 60)
    } else document.getElementById(`ws-${t}`)?.scrollIntoView({ behavior: "smooth", block: "start" })
  }
  const tools = { d, s, base, groups, onTool: open }

  return (
    <div className="flex flex-col gap-5">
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
        <SearchStatus d={d} groups={groups} checking={checking} />
      </header>

      <ReportSummary d={d} onShare={() => setDialog("share")} onPoster={() => setDialog("poster")} onClose={() => setDialog("close")} />

      <ModeSwitch
        mode={mode}
        label="How to search"
        manualLabel="Manual search"
        onClue={() => update((st) => void (st.draft.mode = "clue"))}
        onManual={() =>
          update((st) => {
            if (st.draft.mode !== "manual") st.draft.formSnap = formSnapshot(st.draft)
            st.draft.mode = "manual"
          })
        }
      />

      {mode === "clue" ? <WorkspaceClue {...tools} /> : <ManualSearch {...tools} />}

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

function SearchStatus({ d, groups, checking }: { d: LostDraft; groups: Groups; checking: boolean }) {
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
      <b className={cn("text-[17px] leading-[22px] font-extrabold", x?.error && !checking && "text-magenta")}>{title}</b>
      {sub && <span className="text-[13.5px] leading-[19px] text-muted-foreground">{sub}</span>}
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
  const [open, setOpen] = useState(false)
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
        </div>
        <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className={cn(textBtn, "shrink-0 pt-0.5")}>
          {open ? "Hide ▴" : "Full report ▾"}
        </button>
      </div>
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
            <Link href={REPORT_PATH} className={cn(whiteBtn, "h-11 px-4")}>
              Edit report
            </Link>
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

/* ---------- manual search: everything on one page ---------- */

function ManualSearch(p: ToolProps) {
  return (
    <div className="flex flex-col gap-8 md:grid md:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)] md:items-start md:gap-10">
      <div className="flex flex-col gap-8">
        <MatchesSection {...p} />
        <SavedSection {...p} />
        <SharingSection onTool={p.onTool} />
        <NextSteps {...p} />
      </div>
      <div className="flex flex-col gap-8">
        <SearchMap {...p} />
        <NearbyHelp {...p} />
      </div>
    </div>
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
      <SectionHead id="ws-matches" title="Potential matches">
        {fresh.length || unreviewed.length ? "Found and spotted animals that could be your pet. You don’t have to check them all." : d.search?.ranAt ? "No potential matches yet." : "Not checked yet."}
      </SectionHead>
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

/* ---------- the map: a search tool of its own, not only the AI's results ---------- */

/** Where the map was left (kept while moving between pages, e.g. to a report's details and back). */
let mapView: { center: LatLng; zoom: number } | null = null

function SearchMap({ d, s, base }: ToolProps) {
  const [openKey, setOpenKey] = useState<string | null>(null)
  const [recenter, setRecenter] = useState(0)
  const set = mapSettings(d)
  const change = (patch: Partial<SearchMapSettings>) => onSearch((x) => void (x.map = { ...set, ...patch }))
  const sp = speciesOf(d)
  const many = sp ? `${sp}s` : "animals"
  const predicted = searchRadiusFor(d)
  const x = d.search
  const dismissed = new Set((x?.matches ?? []).filter((m) => m.status === "dismissed").map((m) => m.key))
  const ai = new Set(activeMatches(x).filter((m) => !m.fromMap).map((m) => m.key))
  const saved = new Set((x?.matches ?? []).filter((m) => m.status === "saved" || m.status === "contacted").map((m) => m.key))

  const shown = useMemo(() => {
    if (!base) return []
    return candidates(s)
      .filter((c) => !c.reunited && c.ll && !dismissed.has(c.key))
      .filter((c) => (c.kind === "found" ? set.found : set.spotted))
      .filter((c) => !sp || set.animals === "all" || c.species === sp || (set.animals === "same+unknown" && !c.species))
      .map((c) => ({ c, km: kmBetween(base, c.ll!) }))
      .filter(({ km }) => km <= set.radiusKm)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- recomputed from the saved state on every change
  }, [s, base, set.found, set.spotted, set.animals, set.radiusKm, sp, x?.matches])

  if (!base)
    return (
      <section className="flex flex-col gap-2">
        <SectionHead id="ws-map" title="Search map">
          Add where your pet went missing to your report to see reports nearby.
        </SectionHead>
      </section>
    )

  const pins: Pin[] = [
    { ll: base, kind: "mine", label: "Last seen" },
    ...shown.map(({ c }) => ({ ll: c.ll!, kind: c.kind === "found" ? ("found" as const) : ("seen" as const), id: c.key, ai: ai.has(c.key), saved: saved.has(c.key), active: openKey === c.key, label: c.kind === "found" ? "Found" : "Spotted" })),
    ...(set.lost ? otherLost(s, d.id).filter((l) => kmBetween(base, l.ll) <= set.radiusKm).map((l) => ({ ll: l.ll, kind: "lost" as const, label: `Lost: ${l.title}` })) : []),
    ...(set.help ? nearbyHelp(base).map((h) => ({ ll: h.ll, kind: h.kind, label: h.name })) : []),
  ]
  const fit = [0, 90, 180, 270].map((deg) => atBearing(base, set.radiusKm, deg))
  const chip = (on: boolean) =>
    cn("cursor-pointer rounded-full px-3 py-1.5 text-[12.5px] font-bold transition-colors", on ? "bg-navy text-white" : "bg-white/85 text-navy shadow-soft hover:bg-white")
  const toggle = (k: "found" | "spotted" | "lost" | "help" | "predicted", label: string) => (
    <button type="button" aria-pressed={set[k]} className={chip(set[k])} onClick={() => change({ [k]: !set[k] })}>
      {set[k] ? "✓ " : ""}
      {label}
    </button>
  )
  const openC = openKey ? shown.find((v) => v.c.key === openKey) : null

  return (
    <section className="flex flex-col gap-3">
      <SectionHead id="ws-map" title="Search map">
        Explore found and spotted reports yourself — AI may not have suggested every animal worth a look.
      </SectionHead>
      {sp && (
        <div role="radiogroup" aria-label="Animals on the map" className="flex flex-wrap gap-1.5">
          {(
            [
              ["same", cap(many)],
              ["same+unknown", `${cap(many)} + unidentified`],
              ["all", "All animals"],
            ] as const
          ).map(([k, label]) => (
            <button key={k} type="button" role="radio" aria-checked={set.animals === k} className={chip(set.animals === k)} onClick={() => change({ animals: k })}>
              {label}
            </button>
          ))}
        </div>
      )}
      <div className="flex flex-wrap gap-1.5">
        {toggle("found", "Found")}
        {toggle("spotted", "Spotted")}
        {toggle("lost", "Other lost pets")}
        {toggle("help", "Nearby help")}
        {toggle("predicted", "Likely area")}
      </div>
      <div className="relative">
        <BuddyMap
          className="h-[300px] md:h-[420px]"
          center={mapView?.center ?? base}
          zoom={mapView?.zoom ?? 14}
          fit={mapView ? undefined : fit}
          recenter={recenter}
          pins={pins}
          circles={[
            { center: base, radius: set.radiusKm * 1000, style: "radius" },
            ...(set.predicted ? [{ center: base, radius: predicted.km * 1000, style: "predicted" as const }] : []),
          ]}
          onPinClick={setOpenKey}
          onMoveEnd={(c, z) => (mapView = { center: c, zoom: z ?? mapView?.zoom ?? 14 })}
        />
        {openC && <MapCard c={openC.c} km={openC.km} ai={ai.has(openC.c.key)} saved={saved.has(openC.c.key)} base={base} onClose={() => setOpenKey(null)} />}
      </div>
      <label className="flex items-center gap-3 text-[13px] font-bold">
        <span className="shrink-0">Radius {fmtKm(set.radiusKm)}</span>
        <input
          type="range"
          min={0.5}
          max={10}
          step={0.5}
          value={set.radiusKm}
          onChange={(e) => {
            mapView = null
            change({ radiusKm: +e.target.value })
          }}
          className="min-w-0 flex-1 accent-navy"
          aria-label="Search radius on the map"
        />
        <button
          type="button"
          className={cn(textBtn, "shrink-0 text-[12.5px]")}
          onClick={() => {
            mapView = null
            setRecenter(recenter + 1)
          }}
        >
          Back to last seen
        </button>
      </label>
      <MapKey
        items={[
          ["mine", `${cap(nameOrKind(d))} · last seen`],
          ["found", "Found"],
          ["seen", "Spotted"],
          ...(set.lost ? ([["lost", "Other lost pets"]] as const) : []),
          ...(set.help ? ([["vet", "Vets"], ["shelter", "Shelters"], ["shop", "Pet shops"]] as const) : []),
        ]}
      />
      <p className="text-[12.5px] leading-[17px] text-muted-foreground">
        <span className="font-bold text-pink-ink">✧</span> = AI found a potential match · <span className="font-bold text-teal">★</span> = saved.{" "}
        {shown.length ? `${plural(shown.length, "report", "reports")} within ${fmtKm(set.radiusKm)}.` : `No found or spotted reports within ${fmtKm(set.radiusKm)} yet — try a wider radius or more animals.`}{" "}
        The radius is only for exploring the map — potential matches further away stay in your list.
        {set.predicted && ` Likely area (~${fmtKm(predicted.km)}): ${predicted.why}. It’s an estimate, not a boundary.`}
      </p>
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

/* ---------- Nearby help: vets, shelters, pet shops — near the last spot, home, me, or another place ---------- */

const HELP_KINDS: [HelpKind, string][] = [
  ["vet", "Veterinary clinics"],
  ["shelter", "Shelters & associations"],
  ["shop", "Pet shops"],
]
const HELP_ICON: Record<HelpKind, [string, string]> = { vet: ["🩺", "bg-topic-green"], shelter: ["🏠", "bg-teal-soft"], shop: ["🛍️", "bg-tint"] }

function NearbyHelp({ d, base }: ToolProps) {
  const h = d.search?.help ?? { from: "last" as HelpFrom }
  const home = d.search?.home ?? null
  const kinds = h.kinds ?? HELP_KINDS.map(([k]) => k)
  const [q, setQ] = useState("")
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState("")
  const n = d.pet?.trim() || "your pet"
  const setHelp = (patch: Partial<typeof h>) => onSearch((x) => void (x.help = { ...h, ...patch }))
  const origin: LatLng | null = h.from === "last" ? base : h.from === "home" ? (home?.ll ?? null) : (h.ll ?? null)
  const places = origin ? nearbyHelp(origin).filter((p) => kinds.includes(p.kind)) : []
  const find = async (asHome: boolean) => {
    if (!q.trim()) return
    setBusy(true)
    const ll = await placeLL(q)
    setBusy(false)
    if (!ll) return setNote("We couldn’t find that place. Try a street or neighbourhood name.")
    setNote("")
    if (asHome) onSearch((x) => void (x.home = { ll, name: q.trim() }))
    else setHelp({ ll, name: q.trim() })
    setQ("")
  }
  const from: [HelpFrom, string][] = [
    ["last", `Where ${n} went missing`],
    ["home", `${cap(n)}’s home`],
    ["me", "My current location"],
    ["other", "Another place"],
  ]
  const chip = (on: boolean) =>
    cn("cursor-pointer rounded-full px-3 py-1.5 text-[12.5px] font-bold transition-colors", on ? "bg-navy text-white" : "bg-white/85 text-navy shadow-soft hover:bg-white")
  return (
    <section className="flex flex-col gap-3">
      <SectionHead id="ws-help" title="Nearby help">
        Vets and shelters can scan for a microchip if someone brings {n} in; pet shops are good places to ask about putting up a poster.
      </SectionHead>
      <div role="radiogroup" aria-label="Search near" className="flex flex-wrap gap-1.5">
        {from.map(([k, label]) => (
          <button
            key={k}
            type="button"
            role="radio"
            aria-checked={h.from === k}
            className={chip(h.from === k)}
            onClick={() => {
              setNote("")
              if (k !== "me") return setHelp({ from: k, ...(k === "other" ? { ll: null, name: "" } : {}) })
              if (!navigator.geolocation) return setNote("Location isn’t available in this browser — choose a place instead.")
              navigator.geolocation.getCurrentPosition(
                (pos) => setHelp({ from: "me", ll: [pos.coords.latitude, pos.coords.longitude], name: "My location" }),
                () => setNote("Location access is off — choose a place instead."),
                { timeout: 8000 }
              )
            }}
          >
            {label}
          </button>
        ))}
      </div>
      {((h.from === "home" && !home) || (h.from === "other" && !h.ll)) && (
        <form
          className="flex flex-col gap-1.5"
          onSubmit={(e) => {
            e.preventDefault()
            find(h.from === "home")
          }}
        >
          <span className="text-[13px] font-bold">{h.from === "home" ? `A street or area near ${n}’s home` : "A street, area or landmark"}</span>
          <div className="flex gap-2">
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={h.from === "home" ? "e.g. Campo de Ourique" : "e.g. Jamor Park"} className={cn(inputCls, "h-10 py-0")} />
            <Button type="submit" className="h-10" disabled={busy}>
              {busy ? "…" : "Find"}
            </Button>
          </div>
          {h.from === "home" && <span className="text-xs text-muted-foreground">No exact address needed. It stays on this device and is never added to your public report.</span>}
        </form>
      )}
      {h.from === "home" && home && (
        <span className="text-xs text-muted-foreground">
          Near home: {home.name} (private) ·{" "}
          <button type="button" className={cn(textBtn, "text-xs")} onClick={() => onSearch((x) => void (x.home = null))}>
            Change
          </button>
        </span>
      )}
      {h.from === "other" && h.ll && (
        <span className="text-xs text-muted-foreground">
          Near {h.name} ·{" "}
          <button type="button" className={cn(textBtn, "text-xs")} onClick={() => setHelp({ ll: null, name: "" })}>
            Change
          </button>
        </span>
      )}
      {note && <span className="text-xs font-semibold text-magenta">{note}</span>}
      <div className="flex flex-wrap gap-1.5">
        {HELP_KINDS.map(([k, label]) => {
          const on = kinds.includes(k)
          return (
            <button key={k} type="button" aria-pressed={on} className={chip(on)} onClick={() => setHelp({ kinds: on ? kinds.filter((y) => y !== k) : [...kinds, k] })}>
              {on ? "✓ " : ""}
              {label}
            </button>
          )
        })}
      </div>
      {origin && places.length > 0 && (
        <ul className="flex flex-col divide-y divide-line border-y border-line">
          {places.map((p) => (
            <li key={p.id} className="flex items-start gap-3 py-3">
              <span className={cn("grid size-9 shrink-0 place-items-center rounded-full text-base", HELP_ICON[p.kind][1])} aria-hidden>
                {HELP_ICON[p.kind][0]}
              </span>
              <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                <b className="text-sm leading-[18px]">{p.name}</b>
                <span className="text-xs text-muted-foreground">
                  {HELP_KINDS.find(([k]) => k === p.kind)![1].replace(/s( &|$)/, "$1")} · {fmtKm(p.km)} away · {p.hours}
                </span>
                <span className="flex flex-wrap gap-x-4 gap-y-1 pt-0.5">
                  <button
                    type="button"
                    className={cn(textBtn, "text-[12.5px]")}
                    onClick={() => {
                      onSearch((x) => void (x.map = { ...mapSettings(getState().draft), help: true }))
                      document.getElementById("ws-map")?.scrollIntoView({ behavior: "smooth", block: "start" })
                    }}
                  >
                    View on map
                  </button>
                  <a className={cn(textBtn, "text-[12.5px]")} href={`https://www.openstreetmap.org/directions?route=${origin[0]}%2C${origin[1]}%3B${p.ll[0]}%2C${p.ll[1]}`} target="_blank" rel="noreferrer">
                    Get directions
                  </a>
                </span>
              </span>
            </li>
          ))}
        </ul>
      )}
      <p className="text-xs text-muted-foreground">These are demo places: buddy doesn’t have a real directory of organisations, phone numbers or opening hours yet.</p>
    </section>
  )
}

/* ---------- Recommended next steps: adapts to the situation, ticks only what the app can know ---------- */

function NextSteps({ d, groups, onTool, title = "Recommended next steps" }: ToolProps & { title?: string }) {
  const steps = nextSteps(d, groups.fresh.length)
  const done = steps.filter((x) => x.done).length
  const first = steps.find((x) => !x.done)?.id
  return (
    <section className="flex flex-col gap-3">
      <SectionHead id="ws-steps" title={title}>
        {done} of {steps.length} done · tick what you’ve done — nothing here is required.
      </SectionHead>
      <ul className="flex flex-col gap-1">
        {steps.map((st) => (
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

function opening(d: LostDraft, g: Groups) {
  const n = nameOrKind(d)
  const saved = g.saved.length ? `You have ${plural(g.saved.length, "saved match")} to check` : ""
  if (d.search?.error) return "I couldn’t check for matches last time because of a technical problem — it doesn’t mean there are none. Want me to try again?"
  if (!d.submitted)
    return `Your report hasn’t been published yet. You can continue exploring existing reports or publish your report so more people can help.${g.fresh.length ? `\n\nI’ve found ${plural(g.fresh.length, "new potential match")} that could be ${n}.` : ""}`
  if (g.fresh.length) return `Your report is published. I’ve found ${plural(g.fresh.length, "new potential match")} that could be ${n}.${saved ? ` ${saved}, too.` : ""}`
  if (saved) return `Your report is published. ${saved}, and I’ll keep looking for new potential matches.`
  if (g.unreviewed.length) return `Your report is published. There ${g.unreviewed.length === 1 ? "is 1 potential match" : `are ${g.unreviewed.length} potential matches`} you haven’t looked at yet, and I’ll keep looking for new ones.`
  return "Your report is published. There are no potential matches yet, but we can keep looking together."
}

function suggestions(d: LostDraft, g: Groups): WorkspaceTool[] {
  const out: WorkspaceTool[] = []
  if (searchOutdated(d)) out.push("recheck")
  if (g.fresh.length || g.unreviewed.length) out.push("matches")
  if (g.saved.length) out.push("saved")
  if (!d.submitted) out.push("publish")
  out.push("map", "share", "poster", "help")
  const pinned = d.search?.pinned ?? []
  return out.filter((t) => !pinned.includes(t as PanelTool)).slice(0, 5)
}

const PANELS: Record<PanelTool, string> = { matches: "Matches", saved: "Saved", map: "Map", help: "Nearby help" }
const isPanel = (t: WorkspaceTool): t is PanelTool => t in PANELS

/** What the owner opened once stays here: one tap away, no asking Clue again. */
function Pinned(p: ToolProps) {
  const x = p.d.search
  const pinned = x?.pinned ?? []
  if (!pinned.length) return null
  const open = x?.panel ?? null
  const pick = (t: PanelTool) => onSearch((s) => void (s.panel = s.panel === t ? null : t))
  const unpin = (t: PanelTool) =>
    onSearch((s) => {
      s.pinned = (s.pinned ?? []).filter((k) => k !== t)
      if (s.panel === t) s.panel = s.pinned[0] ?? null
    })
  return (
    <section id="ws-pinned" className="flex scroll-mt-24 flex-col gap-3">
      <div className="flex flex-wrap items-center gap-1" aria-label="Pinned">
        <span className="mr-1 text-[11px] font-extrabold tracking-wide text-muted-foreground uppercase">Pinned</span>
        {pinned.map((t) => (
          <button key={t} type="button" aria-pressed={open === t} onClick={() => pick(t)} className={cn("cursor-pointer rounded-full px-3 py-1.5 text-[13px] font-bold", open === t ? "bg-navy text-white" : "text-navy hover:bg-white/60")}>
            {PANELS[t]}
            {t === "matches" && p.groups.fresh.length ? ` · ${p.groups.fresh.length} new` : ""}
          </button>
        ))}
      </div>
      {open && (
        <div className="flex flex-col gap-2">
          <ToolInChat tool={open} {...p} />
          <button type="button" onClick={() => unpin(open)} className={cn(textBtn, "self-start text-xs text-muted-foreground")}>
            Unpin {PANELS[open].toLowerCase()}
          </button>
        </div>
      )}
    </section>
  )
}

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
  matches: "Here are the potential matches, newest first.",
  saved: "Here are the matches you saved.",
  map: "Here’s the search map, centred on where your pet was last seen. Tap a marker to see the report.",
  share: "I’ll prepare a post from your report — you check it and choose what contact to show.",
  poster: "I’ll make a poster from your report. A phone number is needed so people on the street can call.",
  help: "Here are vets, shelters and pet shops nearby.",
  steps: "Your steps are at the top — start with the one marked “Do this first” and tick what you’ve done.",
  edit: "You can change anything in your report — it updates the same report, not a new one.",
  recheck: "Your report changed — I can check for matches using the updated information.",
  found: "",
  publish: "Publishing puts your report on the buddy search map and turns on emails about new potential matches.",
}

function WorkspaceClue(p: ToolProps) {
  const { d, groups } = p
  const chat = d.search?.chat ?? []
  const { speaking, toggle } = useReadAloud()
  const endRef = useRef<HTMLDivElement>(null)
  const toPanel = useRef(false)
  const seen = useRef(chat.length)
  const lastTool = [...chat].reverse().find((m) => m.tool && !isPanel(m.tool))?.id
  // only a new message scrolls down — opening the page starts at the top, at the steps
  useEffect(() => {
    if (chat.length <= seen.current) return void (seen.current = chat.length)
    seen.current = chat.length
    if (toPanel.current) toPanel.current = false
    else endRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" })
  }, [chat.length])

  const push = (...msgs: Omit<WorkspaceMsg, "id" | "at">[]) =>
    onSearch((x) => {
      x.chat = [...(x.chat ?? []), ...msgs.map((m, i) => ({ ...m, id: `w${Date.now().toString(36)}${i}`, at: Date.now() }))].slice(-40)
    })
  const scrollTo = (id: string) => setTimeout(() => document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" }), 60)
  const ask = (tool: WorkspaceTool, said?: string, typed = false) => {
    if (tool === "steps") {
      if (typed) push({ from: "me", text: said ?? "" }, { from: "clue", text: REPLY.steps })
      toPanel.current = typed
      return scrollTo("ws-steps")
    }
    if (isPanel(tool)) {
      const was = (d.search?.pinned ?? []).includes(tool)
      onSearch((x) => {
        if (!(x.pinned ?? []).includes(tool)) x.pinned = [...(x.pinned ?? []), tool]
        x.panel = tool
      })
      // the first time Clue says where it is; after that it just opens — no repeat in the chat
      if (!was || typed) {
        toPanel.current = true
        push({ from: "me", text: said ?? CLUE_TOOLS[tool] ?? tool }, { from: "clue", text: was ? `${PANELS[tool]} is pinned above — I’ve opened it.` : `${REPLY[tool]}\n\nI’ve pinned it above, so it’s one tap away next time.`, tool })
      }
      return scrollTo("ws-pinned")
    }
    if (tool === "share" || tool === "poster" || tool === "edit" || tool === "publish") p.onTool(tool)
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
      push({ from: "me", text: t }, { from: "clue", text: "I can check your matches, show the search map, prepare a post or a poster, find vets and shelters nearby, or help you update your report. What would you like?" })
      return
    }
    if (hit === "help" && /home/i.test(t)) onSearch((x) => void (x.help = { ...x.help, from: "home" }))
    ask(hit, t, true)
  }

  return (
    <div className="mx-auto flex w-full max-w-[760px] flex-col gap-6">
      <Bubble id="opening" hero text={opening(d, groups)} speaking={speaking} onRead={toggle} />
      {/* clear steps that stay on screen: what to do first, what's done */}
      <NextSteps {...p} title="Your steps" />
      <Pinned {...p} />
      <section className="flex flex-col gap-4" aria-label="Ask Clue">
        <h2 className="text-section">Ask Clue</h2>
        {chat.map((m) =>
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
          {suggestions(d, groups).map((t) => {
            const label = t === "matches" && groups.fresh.length ? "Check new potential matches" : CLUE_TOOLS[t]
            return (
              <button key={t} type="button" onClick={() => ask(t, label)} className="cursor-pointer rounded-full bg-white/85 px-3 py-1.5 text-[13px] font-bold text-navy shadow-soft hover:bg-white">
                {label}
              </button>
            )
          })}
        </div>
        <div ref={endRef} />
        <InputBar onSend={send} photos={false} placeholder="Any other question — type or speak…" />
      </section>
    </div>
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
  if (tool === "matches") return <MatchesSection {...p} />
  if (tool === "saved")
    return p.groups.saved.length ? <SavedSection {...p} /> : <p className="text-sm text-muted-foreground">You haven’t saved any matches yet.</p>
  if (tool === "map") return <SearchMap {...p} />
  if (tool === "help") return <NearbyHelp {...p} />
  if (tool === "steps") return <NextSteps {...p} />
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
  return open ? <SharePostBody onClose={onClose} /> : null
}

function SharePostBody({ onClose }: { onClose: () => void }) {
  const s = useBuddy()
  const d = s.draft
  const x = d.search
  const [name, setName] = useState(x?.contactName || s.profile?.name?.split(" ")[0] || "")
  const [method, setMethod] = useState<"phone" | "email">(x?.postContact ?? (field(d, "contact").v ? "phone" : "email"))
  const [phone, setPhone] = useState(field(d, "contact").v)
  const [email, setEmail] = useState(field(d, "email").v || s.profile?.email || "")
  const [format, setFormat] = useState<PostFormat>("story")
  const [image, setImage] = useState<{ blob: Blob; url: string } | null>(null)
  const [edited, setEdited] = useState<string | null>(null)
  const value = method === "phone" ? phone.trim() : email.trim()
  const valid = !!name.trim() && (method === "phone" ? /^\+?[\d\s()-]{7,}$/.test(value) : EMAIL.test(value))
  const contact = { name: name.trim() || "[your name]", value: value || `[your ${method}]` }
  const caption = edited ?? postText(d, contact)
  const card = JSON.stringify(postCard(d, { ...contact, method }))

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
      if (!st.draft.search) return
      st.draft.search.contactName = name.trim()
      st.draft.search.postContact = method
      st.draft.search.steps = { ...st.draft.search.steps, share: true }
      if (method === "phone" && phone.trim()) Object.assign(field(st.draft, "contact"), { v: phone.trim(), s: "ok" })
    })
  const fileName = `missing-${(d.pet?.trim() || "pet").toLowerCase().replace(/[^a-z0-9]+/g, "-")}-${format}.png`
  const save = () => {
    if (!image) return
    const a = document.createElement("a")
    a.href = image.url
    a.download = fileName
    a.click()
  }
  const share = async () => {
    if (!valid) return toast("Add your name and a way to contact you first")
    if (!image) return
    keep()
    const file = new File([image.blob], fileName, { type: "image/png" })
    if (navigator.canShare?.({ files: [file] })) {
      try {
        await navigator.share({ files: [file], text: caption })
      } catch {}
      return
    }
    save()
    toast("This browser can’t share pictures — the image is saved. Post it from your photos.")
  }
  const download = () => {
    if (!valid) return toast("Add your name and a way to contact you first")
    keep()
    save()
    toast("Image saved — add it to your story or feed from your photos")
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
  const ask = !x?.contactName || (method === "phone" ? !field(d, "contact").v : !field(d, "email").v)
  return (
    <Sheet open onClose={onClose} title="Share a missing pet post">
      <p className="text-[13.5px] leading-[19px] text-muted-foreground">A picture made from your report, ready for a story or a feed post. Nothing is posted automatically.</p>
      <div role="radiogroup" aria-label="Picture size" className="flex gap-1">
        {(Object.keys(POST_SIZE) as PostFormat[]).map((k) => (
          <button key={k} type="button" role="radio" aria-checked={format === k} onClick={() => setFormat(k)} className={pill(format === k)}>
            {POST_SIZE[k].label}
          </button>
        ))}
      </div>
      <div className="grid min-h-[200px] shrink-0 place-items-center">
        {image ? (
          // eslint-disable-next-line @next/next/no-img-element -- a picture drawn on this device (blob: URL)
          <img
            src={image.url}
            alt={`Missing pet picture for a ${POST_SIZE[format].label.toLowerCase()}`}
            className={cn("rounded-[18px] shadow-soft", format === "story" ? "h-[400px] w-auto" : "w-[280px]")}
          />
        ) : (
          <p className="text-sm text-muted-foreground">Drawing your picture…</p>
        )}
      </div>
      {ask && <b className="text-[14px]">Who should people contact?</b>}
      <label className="flex flex-col gap-1 text-[13px] font-bold">
        Contact name
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder="First name is enough" autoComplete="given-name" className={inputCls} />
      </label>
      <div role="radiogroup" aria-label="Contact shown in the post" className="flex gap-1">
        {(["phone", "email"] as const).map((k) => (
          <button key={k} type="button" role="radio" aria-checked={method === k} onClick={() => (setMethod(k), setEdited(null))} className={pill(method === k)}>
            {k === "phone" ? "Phone number" : "Email"}
          </button>
        ))}
      </div>
      {method === "phone" ? (
        <input type="tel" value={phone} onChange={(e) => (setPhone(e.target.value), setEdited(null))} placeholder="+351 900 000 000" aria-label="Phone number" className={inputCls} />
      ) : (
        <input type="email" value={email} onChange={(e) => (setEmail(e.target.value), setEdited(null))} placeholder="you@example.com" aria-label="Email" className={inputCls} />
      )}
      <p className="text-xs font-semibold text-magenta">This {method === "phone" ? "phone number" : "email"} will be visible to everyone who sees your post.</p>
      <div className="flex flex-wrap gap-2">
        <Button onClick={share} disabled={!image}>
          Share picture
        </Button>
        <Button variant="outline" onClick={download} disabled={!image}>
          Save picture
        </Button>
      </div>
      <details className="text-[13px]">
        <summary className="cursor-pointer font-bold text-navy">Caption for a feed post (optional)</summary>
        <textarea value={caption} onChange={(e) => setEdited(e.target.value)} rows={8} aria-label="Caption" className={cn(inputCls, "mt-2 w-full resize-y text-[14px] leading-[20px] font-normal")} />
        <button type="button" onClick={copy} className={cn(textBtn, "mt-1")}>
          Copy caption
        </button>
      </details>
    </Sheet>
  )
}

/* ---------- Print poster: needs a contact name and a phone — asked only here, only if missing ---------- */

function PosterDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  return open ? <PosterBody onClose={onClose} /> : null
}

function PosterBody({ onClose }: { onClose: () => void }) {
  const s = useBuddy()
  const router = useRouter()
  const d = s.draft
  const [name, setName] = useState(d.search?.contactName || s.profile?.name?.split(" ")[0] || "")
  const [phone, setPhone] = useState(field(d, "contact").v || s.profile?.phone || "")
  const [tried, setTried] = useState(false)
  const has = !!(d.search?.contactName && field(d, "contact").v)
  const go = () => {
    update((st) => {
      if (!st.draft.search) return
      st.draft.search.contactName = name.trim()
      st.draft.search.posterAt = Date.now()
      Object.assign(field(st.draft, "contact"), { v: phone.trim(), s: "ok" })
    })
    onClose()
    router.push("/flyer?type=lost")
  }
  const once = useRef(false)
  useEffect(() => {
    if (has && !once.current) {
      once.current = true
      go()
    }
  })
  if (has) return null
  const phoneOk = /^\+?[\d\s()-]{7,}$/.test(phone.trim())
  return (
    <Sheet open onClose={onClose} title="Add contact details">
      <p className="text-[13.5px] leading-[19px] text-muted-foreground">Add your contact details so people can reach you if they find your pet.</p>
      <form
        className="flex flex-col gap-3"
        onSubmit={(e) => {
          e.preventDefault()
          setTried(true)
          if (name.trim() && phoneOk) go()
        }}
      >
        <label className="flex flex-col gap-1 text-[13px] font-bold">
          Contact name *
          <input value={name} onChange={(e) => setName(e.target.value)} autoComplete="given-name" className={inputCls} aria-invalid={tried && !name.trim()} />
        </label>
        <label className="flex flex-col gap-1 text-[13px] font-bold">
          Phone number *
          <input type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} autoComplete="tel" placeholder="+351 900 000 000" className={inputCls} aria-invalid={tried && !phoneOk} />
          {tried && !phoneOk && <span className="text-xs font-semibold text-magenta">Add a phone number people can call.</span>}
        </label>
        <p className="text-xs text-muted-foreground">These contact details will be visible on your printed poster.</p>
        <Button type="submit">Create poster</Button>
      </form>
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
