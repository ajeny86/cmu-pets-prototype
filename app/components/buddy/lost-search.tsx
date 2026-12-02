"use client"

/* The owner's search after the report (spec "Lost Pet Report, Initial AI Matching & Successful Search Flow"):
   searching → potential matches → details → contact the finder → publish → Search Workspace → "My pet is found".
   Clue and the form share this one report and its matches. Nothing is published, sent or deleted without the owner.
   Buttons follow the design system (Figma "buddy · Design System" → Pill button): green for search,
   navy for the main action (publish, send, complete), white for the rest; pink only for Clue. */

import Link from "next/link"
import { useRouter } from "next/navigation"
import { useEffect, useRef, useState } from "react"

import { cn } from "@/lib/utils"
import { atBearing, TIPS, type LatLng } from "@/lib/ai/engine"
import { cap, field, petLabel, reportProgress, searchOutdated, type SearchMatch } from "@/lib/ai/story"
import { fmtKm, nearestPlaces } from "@/lib/demo-data"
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
  publishSearch,
  removeSaved,
  saveMatch,
  saveSearchResult,
  savedMatches,
  SEARCH,
  setOutcome,
  undoDismiss,
  unavailable,
  unsaveMatch,
  viewMatch,
  welcomeInfo,
} from "@/lib/lost-search"
import { searchRadiusFor } from "@/lib/search-radius"
import { getState, update, useBuddy, useHydrated } from "@/lib/store"
import { toast } from "@/lib/toast"
import { Clue, type ClueState } from "@/components/buddy/clue"
import { PetPhoto, speciesEmoji } from "@/components/buddy/kit"
import { centerFor } from "@/components/buddy/lost-report"
import { BuddyMap, MapKey, type Pin } from "@/components/buddy/map"
import { BackLink, PageTitle } from "@/components/buddy/page-title"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"

/* ---------- shared bits ---------- */

const linkBtn =
  "inline-flex h-12 items-center justify-center rounded-full px-[22px] text-[15px] font-semibold transition-all"
const navyBtn = cn(linkBtn, "bg-navy text-white shadow-btn hover:bg-primary-hover")
const whiteBtn = cn(linkBtn, "bg-white/85 text-navy shadow-[0_4px_12px_rgb(16_40_139/0.07)] hover:bg-white")
const textBtn = "cursor-pointer text-[13.5px] font-bold text-navy underline-offset-2 hover:underline"
const inputCls =
  "w-full rounded-[14px] bg-white px-3 py-2.5 text-[14.5px] text-navy shadow-[0_2px_8px_rgb(16_40_139/0.05)] outline-none placeholder:text-periwinkle-2 focus:shadow-[inset_0_0_0_1.5px_var(--navy)]"
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/

/** Clue says something: the small Clue and a speech bubble (the same look as on the report screen). */
export function ClueSays({ children, state = "hello", className }: { children: React.ReactNode; state?: ClueState; className?: string }) {
  return (
    <div className={cn("flex items-end gap-2", className)}>
      <Clue state={state} width={64} alt="Clue" className="shrink-0" />
      <div className="max-w-[min(100%,560px)] rounded-[22px] rounded-bl-md bg-white px-4 py-3 text-[15px] leading-[21px] whitespace-pre-line text-navy shadow-soft">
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

const kindLabel = (k: "found" | "spotted") => (k === "found" ? "Found" : "Spotted")
/** Design system tags: Lost pink · Found navy · Other green (a sighting) · Match teal (the match's state). */
const kindTag = (k: "found" | "spotted") => (k === "found" ? "found" : "other") as "found" | "other"
const finderWord = (k: "found" | "spotted") => (k === "found" ? "finder" : "reporter")

/** Set while "My pet is found" ends the search, so the page it was on doesn't send the owner back to an empty report. */
let ending = false

/** The open report, once the saved state is read. Pages after the report send people back to it when there's none. */
function useOpenSearch(needSearch = true) {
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

function NoPhoto({ size = 96, className }: { size?: number; className?: string }) {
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
  const published = !!useBuddy().draft.submitted
  if (!open) return null
  return (
    <div className="fixed inset-0 z-[900] grid place-items-center bg-navy/30 p-5" role="dialog" aria-modal="true" aria-labelledby="complete-title">
      <div className="flex w-full max-w-[380px] flex-col gap-3 rounded-[24px] bg-white p-5 shadow-[0_20px_50px_rgb(16_40_139/0.25)]">
        <h2 id="complete-title" className="text-[18px] font-extrabold">
          {published ? "Close your lost pet report?" : "Complete your search?"}
        </h2>
        <p className="text-sm text-muted-foreground">
          {published
            ? "Your report will be removed from the search map, your saved report data will be deleted, and you will stop receiving notifications about potential matches."
            : "Your pet is back home. We’ll delete your saved search report and end the search."}
        </p>
        <div className="flex flex-wrap justify-end gap-2">
          <Button variant="outline" onClick={onClose}>
            {published ? "Keep searching" : "Cancel"}
          </Button>
          <Button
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

function PetIsFoundButton({ viaMatch, className, children = "My pet is found" }: { viaMatch?: string; className?: string; children?: React.ReactNode }) {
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
        router.replace(getState().draft.submitted ? SEARCH.workspace : SEARCH.matches)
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
        <Clue state="no-results" width={130} alt="Clue" />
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
    <div className="flex flex-col items-center gap-4 pt-6 text-center" role="status">
      <Clue state="loading" width={140} alt="Clue is searching" />
      <PageTitle title="Searching for potential matches...">
        I’m checking the found and spotted animals reported so far against {petLabel(d)}: how they look first, then where and when they were seen.
      </PageTitle>
      <p className="text-xs text-muted-foreground">
        {d.lostPhoto ? "Comparing photos runs on this device — the first time it can take a few seconds. " : ""}
        {d.submitted ? "" : "Your report isn’t published."}
      </p>
    </div>
  )
}

/* ---------- the list ---------- */

function useDismiss() {
  return (key: string) => {
    dismissMatch(key)
    toast("Match dismissed.", { label: "Undo", run: () => undoDismiss(key) })
  }
}

/** The matches straight on the page, a thin line between them — no cards or frames around them. */
function MatchList({ matches }: { matches: SearchMatch[] }) {
  return (
    <div className="flex flex-col divide-y divide-line border-y border-line">
      {matches.map((m) => (
        <MatchRow key={m.key} m={m} />
      ))}
    </div>
  )
}

function MatchRow({ m }: { m: SearchMatch }) {
  const s = useBuddy()
  const dismiss = useDismiss()
  const c = candidateFor(s, m.key)
  const gone = unavailable(s, m.key)
  const size = 72
  return (
    <article className="flex flex-col gap-2 py-4">
      <div className="flex gap-3">
        {c?.photo ? <PetPhoto src={c.photo} size={size} /> : <NoPhoto size={size} />}
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <span className="flex flex-wrap items-center gap-1.5">
            <Badge variant={kindTag(m.card.kind)} className="text-[11px]">
              {kindLabel(m.card.kind)}
            </Badge>
            {m.status === "saved" && <Badge variant="match" className="text-[11px]">★ Saved</Badge>}
            {m.status === "contacted" && (
              <Badge variant="match" className="text-[11px]">
                ✉ Contacted{m.contact?.outcome === "unsure" ? " · unsure" : " · waiting for a reply"}
              </Badge>
            )}
            {m.status === "new" && !m.viewed && <Badge variant="match" className="text-[11px]">New</Badge>}
          </span>
          <b className="text-[15px] leading-[19px] font-extrabold">{m.card.title}</b>
          <span className="text-xs leading-4 text-muted-foreground">
            {fmtWhen(m.card.at)} · {m.card.place}
            {m.km != null ? ` · ${fmtKm(m.km)} away` : ""}
          </span>
          {!gone && <span className="text-[12.5px] leading-[17px] text-navy">✧ {m.relevance}</span>}
        </div>
      </div>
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
        <div className="flex flex-wrap gap-x-4 gap-y-1.5">
          <Link href={SEARCH.match(m.key)} className={textBtn}>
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

function PublishPrompt({ title = "Still haven’t found your pet?" }: { title?: string }) {
  return (
    <section className="flex flex-col gap-2 pt-2">
      <b className="text-[17px] font-extrabold">{title}</b>
      <p className="text-[13.5px] leading-[19px] text-muted-foreground">Publish your report so more people can help you find your pet.</p>
      <Link href={SEARCH.publish} className={cn(navyBtn, "mt-1")}>
        Publish my report
      </Link>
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
  const said =
    x.error && !x.ranAt
      ? "I couldn’t check for matches because of a technical problem — it doesn’t mean there are none. Please try again."
      : n
        ? `I’ve found ${n} animal${n > 1 ? "s" : ""} that could be your pet. Take a look at the result${n > 1 ? "s" : ""}.`
        : dismissed
          ? "None of the current matches appear to be your pet.\n\nYour report is ready to publish. Publishing it will help more people identify your pet and allow us to notify you about new potential matches."
          : "I haven’t found any potential matches yet.\n\nYour report is ready to publish so more people can help. I’ll also keep checking new reports for potential matches once your report is published."
  return (
    <div className="flex flex-col gap-4">
      <BackLink href={published ? SEARCH.workspace : REPORT_PATH}>{published ? "Search workspace" : "My report"}</BackLink>
      <PageTitle title="Potential matches" />
      <ClueSays state={n ? "search" : "no-results"}>{said}</ClueSays>
      {x.error && !x.ranAt && (
        <Button variant="green" onClick={() => router.push(SEARCH.searching)}>
          Try again
        </Button>
      )}
      {searchOutdated(d) && <Outdated />}
      {list.length > 0 && (
        <MatchList matches={list} />
      )}
      {published ? (
        <Link href={SEARCH.workspace} className={navyBtn}>
          Back to search workspace
        </Link>
      ) : (
        <PublishPrompt title={n ? "Still haven’t found your pet?" : "Publish your report"} />
      )}
      <div className="flex flex-wrap items-center justify-center gap-x-5 gap-y-2 pt-1">
        <Link href={REPORT_PATH} className={textBtn}>
          View & edit report
        </Link>
        <PetIsFoundButton className="h-10" />
      </div>
      <p className="text-center text-xs text-muted-foreground">Clue only suggests animals that could be your pet — you decide whether it’s yours.</p>
    </div>
  )
}

/** The report changed after the last search: offer to check again (it never re-runs by itself). */
function Outdated() {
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

function ContactForm({ m, onSent }: { m: SearchMatch; onSent: () => void }) {
  const s = useBuddy()
  const d = s.draft
  const [name, setName] = useState(d.search?.contactName || s.profile?.name || "")
  const [email, setEmail] = useState(field(d, "email").v || s.profile?.email || "")
  const [message, setMessage] = useState("Hi! I think this could be my missing pet. Could you please tell me more about the animal?")
  const [tried, setTried] = useState(false)
  const ok = name.trim() && EMAIL.test(email.trim()) && message.trim()
  const who = finderWord(m.card.kind)
  return (
    <form
      className="flex flex-col gap-3 border-t border-line pt-5"
      onSubmit={(e) => {
        e.preventDefault()
        setTried(true)
        if (!ok) return
        contactFinder(m.key, { name: name.trim(), email: email.trim(), message: message.trim() })
        toast(`Message sent to the ${who}`)
        onSent()
      }}
    >
      <div>
        <h2 className="text-section">Contact {who}</h2>
        <p className="mt-1 text-[13.5px] leading-[19px] text-muted-foreground">
          Send a message to the person who {m.card.kind === "found" ? "found" : "saw"} this animal. You don’t need an account.
        </p>
      </div>
      <label className="flex flex-col gap-1 text-[13px] font-bold">
        Name
        <input value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" className={inputCls} aria-invalid={tried && !name.trim()} />
      </label>
      <label className="flex flex-col gap-1 text-[13px] font-bold">
        Email
        <input
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          autoComplete="email"
          className={inputCls}
          aria-invalid={tried && !EMAIL.test(email.trim())}
        />
        {tried && !EMAIL.test(email.trim()) && <span className="text-xs font-semibold text-magenta">Add an email address so we can tell you when they reply.</span>}
      </label>
      <label className="flex flex-col gap-1 text-[13px] font-bold">
        Message
        <textarea value={message} onChange={(e) => setMessage(e.target.value)} rows={4} className={cn(inputCls, "resize-y")} aria-invalid={tried && !message.trim()} />
      </label>
      <p className="text-xs text-muted-foreground">Your email address won’t be shared with the {who}. We’ll notify you when you receive a reply.</p>
      <Button type="submit">Send message</Button>
    </form>
  )
}

/** One line in "Why…" / "Differences…": a small coloured mark, then the text.
    Teal ✓ = matches (the design system's Match colour) · magenta ≠ = differs · periwinkle ? = not known. */
function Point({ kind, children }: { kind: "yes" | "no" | "unknown"; children: React.ReactNode }) {
  const mark = {
    yes: ["✓", "bg-match-soft text-teal"],
    no: ["≠", "bg-topic-pink text-magenta"],
    unknown: ["?", "bg-tint text-periwinkle-2"],
  }[kind]
  return (
    <li className={cn("flex items-start gap-2.5", kind === "unknown" ? "text-muted-foreground" : "text-navy")}>
      <span className={cn("mt-px grid size-[18px] shrink-0 place-items-center rounded-full text-[11px] leading-none font-extrabold", mark[1])} aria-hidden>
        {mark[0]}
      </span>
      <span>{children}</span>
    </li>
  )
}

export function MatchDetails({ matchKey }: { matchKey: string }) {
  const { s, d, ready, router } = useOpenSearch()
  const dismiss = useDismiss()
  const [contact, setContact] = useState(false)
  const m = d.search?.matches.find((x) => x.key === matchKey)
  const seen = !!m?.viewed
  useEffect(() => {
    if (ready && m && !seen) viewMatch(matchKey)
  }, [ready, m, seen, matchKey])
  if (!ready) return null
  const back = d.submitted ? SEARCH.workspace : SEARCH.matches
  if (!m || m.status === "dismissed")
    return (
      <div className="flex flex-col gap-4">
        <BackLink href={back}>Back</BackLink>
        <ClueSays state="no-results">This match isn’t in your list any more.</ClueSays>
        <Link href={SEARCH.matches} className={navyBtn}>
          Potential matches
        </Link>
      </div>
    )
  const c = candidateFor(s, m.key)
  const gone = unavailable(s, m.key)
  const who = finderWord(m.card.kind)
  const n = petLabel(d)
  const facts: [string, string][] = [
    ["When", fmtWhen(m.card.at)],
    ["Where", `${m.card.place}${m.km != null ? ` · ${fmtKm(m.km)} from where ${n} went missing` : ""}`],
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
    <div className="flex flex-col gap-4 md:grid md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] md:items-start md:gap-8">
      <div className="flex flex-col gap-4">
        <BackLink href={back}>{d.submitted ? "Search workspace" : "Potential matches"}</BackLink>
        <div className="flex flex-wrap items-center gap-1.5">
          <Badge variant={kindTag(m.card.kind)}>{kindLabel(m.card.kind)}</Badge>
          {m.status === "saved" && <Badge variant="match">★ Saved</Badge>}
          {m.status === "contacted" && <Badge variant="match">✉ Contacted</Badge>}
        </div>
        <PageTitle title={m.card.title} />
        <div className="grid grid-cols-2 gap-3">
          <figure className="flex flex-col gap-1">
            {c?.photo ? <PetPhoto src={c.photo} size={160} className="aspect-square h-auto! w-full!" /> : <NoPhoto size={160} className="aspect-square h-auto! w-full!" />}
            <figcaption className="text-xs font-semibold text-muted-foreground">This animal</figcaption>
          </figure>
          <figure className="flex flex-col gap-1">
            <PetPhoto src={d.lostPhoto} emoji={speciesEmoji(d.species)} size={160} className="aspect-square h-auto! w-full!" />
            <figcaption className="text-xs font-semibold text-muted-foreground">{d.pet ? d.pet : "Your pet"}</figcaption>
          </figure>
        </div>
        <dl className="grid grid-cols-[104px_minmax(0,1fr)] gap-x-3 gap-y-2.5 text-[14px] leading-[19px]">
          {facts.map(([k, v]) => (
            <div key={k} className="contents">
              <dt className="pt-px text-xs font-semibold text-muted-foreground">{k}</dt>
              <dd className="text-navy">{v}</dd>
            </div>
          ))}
        </dl>
      </div>

      <div className="flex flex-col gap-4">
        {gone && (
          <div className="flex flex-col gap-1">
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
        <section className="flex flex-col gap-2.5">
          <h2 className="text-section">Why this could be your pet</h2>
          <ul className="flex flex-col gap-2 text-[14px] leading-[19px]">
            {(m.reasons.length ? m.reasons : ["Same kind of animal, reported around the right place and time"]).map((r) => (
              <Point key={r} kind="yes">
                {r}
              </Point>
            ))}
          </ul>
        </section>
        {(m.differences.length > 0 || m.unknown.length > 0) && (
          <section className="flex flex-col gap-2.5">
            <h2 className="text-section">Differences and unknown information</h2>
            <ul className="flex flex-col gap-2 text-[14px] leading-[19px]">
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

        {!gone && m.status !== "contacted" && !contact && (
          <div className="flex flex-col gap-2">
            <Button onClick={() => setContact(true)}>Looks like my pet — contact {who}</Button>
            {m.status === "saved" ? (
              <Button variant="outline" onClick={() => unsaveMatch(m.key)}>
                Saved for later ✓ · Unsave
              </Button>
            ) : (
              <Button
                variant="outline"
                onClick={() => {
                  saveMatch(m.key)
                  toast("Saved for later")
                }}
              >
                I’m not sure — save for later
              </Button>
            )}
            <button
              type="button"
              className={cn(textBtn, "self-center py-2 text-muted-foreground")}
              onClick={() => {
                dismiss(m.key)
                router.push(back)
              }}
            >
              Not my pet
            </button>
          </div>
        )}
        {contact && m.status !== "contacted" && <ContactForm m={m} onSent={() => setContact(false)} />}
        {m.status === "contacted" && m.contact && <Contacted m={m} published={!!d.submitted} />}
        <p className="text-xs text-muted-foreground">Clue can only suggest a match. Only you can tell whether it’s your pet — a vet can confirm it by scanning the microchip.</p>
      </div>
    </div>
  )
}

/** After the message: the search goes on until the owner says how it went. */
function Contacted({ m, published }: { m: SearchMatch; published: boolean }) {
  const router = useRouter()
  const dismiss = useDismiss()
  const [found, setFound] = useState(false)
  const o = m.contact!.outcome
  const opt = (on: boolean) => cn("h-11", on && "bg-tint ring-2 ring-navy/20")
  return (
    <section className="flex flex-col gap-3 border-t border-line pt-5">
      <div>
        <b className="text-sm text-teal">✉ Message sent · {fmtWhen(m.contact!.at)}</b>
        <p className="mt-2 border-l-[3px] border-teal/40 pl-3 text-[14px] leading-[19px] text-navy italic">“{m.contact!.message}”</p>
        <p className="mt-1 text-xs text-muted-foreground">We’ll notify you at {m.contact!.email} when you receive a reply. Your search continues meanwhile.</p>
      </div>
      <h2 className="text-section">How did it go?</h2>
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        <Button className="h-11" onClick={() => setFound(true)}>
          Pet reunited
        </Button>
        <Button
          variant="outline"
          className="h-11"
          onClick={() => {
            dismiss(m.key)
            router.push(published ? SEARCH.workspace : SEARCH.matches)
          }}
        >
          Not my pet
        </Button>
        <Button variant="outline" className={opt(o === "waiting")} onClick={() => setOutcome(m.key, "waiting")}>
          Waiting for a reply
        </Button>
        <Button variant="outline" className={opt(o === "unsure")} onClick={() => setOutcome(m.key, "unsure")}>
          Still unsure
        </Button>
      </div>
      {!published && o === "waiting" && (
        <p className="text-xs text-muted-foreground">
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
  const { s, d, ready, router } = useOpenSearch(false)
  const known = field(d, "email").v || s.profile?.email || ""
  const [email, setEmail] = useState("")
  const [agree, setAgree] = useState(false)
  const [tried, setTried] = useState(false)
  useEffect(() => {
    if (ready && d.submitted) router.replace(SEARCH.workspace)
  }, [ready, d.submitted, router])
  if (!ready || d.submitted) return null
  const value = email || known
  const emailOk = EMAIL.test(value.trim())
  const n = petLabel(d)
  const sp = (field(d, "species").v || d.species || "pet").toLowerCase()
  return (
    <div className="flex flex-col gap-4">
      <BackLink href={d.search ? SEARCH.matches : REPORT_PATH}>{d.search ? "Potential matches" : "My report"}</BackLink>
      <PageTitle title="Publish your report">Your report goes on the buddy search map, so people who find or see {n} can recognise it.</PageTitle>
      <article className="flex items-center gap-3 rounded-card bg-white p-3 shadow-soft">
        <PetPhoto src={d.lostPhoto} emoji={speciesEmoji(sp)} size={72} />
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
        className="flex flex-col gap-3"
        onSubmit={(e) => {
          e.preventDefault()
          setTried(true)
          if (!emailOk || !agree) return
          publishSearch(value.trim())
          toast("Your report is published")
          router.replace(SEARCH.workspace)
        }}
      >
        {!known && (
          <ClueSays>To publish your report and receive notifications about potential matches, please add your email address. No account needed.</ClueSays>
        )}
        <label className="flex flex-col gap-1 text-[13px] font-bold">
          Email
          <input type="email" value={value} onChange={(e) => setEmail(e.target.value)} autoComplete="email" placeholder="you@example.com" className={inputCls} aria-invalid={tried && !emailOk} />
          <span className="text-xs font-normal text-muted-foreground">Only for notifications about your search. It isn’t shown on the map or to finders.</span>
          {tried && !emailOk && <span className="text-xs font-semibold text-magenta">Add a valid email address.</span>}
        </label>
        <label className="flex cursor-pointer items-start gap-2.5 rounded-[16px] bg-white/80 p-3 text-[13.5px] leading-[19px] shadow-soft">
          <input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} className="mt-0.5 size-4 shrink-0 accent-navy" />
          <span>
            I agree to publish this report on the buddy search map and to get emails about potential matches. My email and home stay private; people contact me through buddy.
          </span>
        </label>
        {tried && !agree && <span className="-mt-1 text-xs font-semibold text-magenta">Tick the box to publish.</span>}
        <Button type="submit">Publish my report</Button>
        <Link href={d.search ? SEARCH.matches : REPORT_PATH} className={whiteBtn}>
          Continue without publishing
        </Link>
      </form>
    </div>
  )
}

/* ---------- Search Workspace ---------- */

const LAYERS = ["My report", "Vets & shelters"] as const

export function SearchWorkspace() {
  const { s, d, ready, router } = useOpenSearch(false)
  const [deleting, setDeleting] = useState<string | null>(null)
  const [center, setCenter] = useState<LatLng | null>(null)
  const place = `${d.lostPin}|${field(d, "lost").v}|${field(d, "city").v}`
  useEffect(() => {
    if (!ready) return
    let live = true
    centerFor(getState().draft).then((ll) => live && setCenter(ll))
    return () => {
      live = false
    }
  }, [ready, place])
  const [phone, setPhone] = useState("")
  if (!ready) return null
  const x = d.search
  const n = petLabel(d)
  const sp = (field(d, "species").v || d.species || "pet").toLowerCase()
  const saved = savedMatches(x)
  const fresh = activeMatches(x).filter((m) => m.status === "new" && !unavailable(s, m.key))
  const unseen = fresh.filter((m) => !m.viewed).length
  const email = field(d, "email").v
  const contactPhone = field(d, "contact").v
  const base = d.lostPin ?? center
  const radius = searchRadiusFor(d)
  const vets = base ? nearestPlaces(base, 3) : []
  const pins: Pin[] = base ? [{ ll: base, kind: "lost", label: `${cap(n)} · last seen`, permanent: true }, ...vets.map((v) => ({ ll: v.ll, kind: v.kind, label: v.name }) as Pin)] : []
  const tips = [...(typeof TIPS[sp] === "string" ? [TIPS[sp] as string] : []), ...TIPS.common].map((t) => t.replace("{n}’s name", d.pet ? `${d.pet}’s name` : "its name").replace("{n}", n))
  const share = async () => {
    const text = `LOST ${sp.toUpperCase()}: ${cap(n)}. ${field(d, "traits").v} Last seen ${[field(d, "lost").v, field(d, "city").v].filter(Boolean).join(", ")} · ${field(d, "time").v}.${contactPhone ? ` Call ${contactPhone}.` : ""}`
    try {
      if (navigator.share) await navigator.share({ title: `Lost ${sp}: ${n}`, text })
      else {
        await navigator.clipboard.writeText(text)
        toast("Post text copied — paste it in your local groups")
      }
    } catch {}
  }
  return (
    <div className="flex flex-col gap-5 md:grid md:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] md:items-start md:gap-8">
      <div className="flex flex-col gap-5">
        <PageTitle title={`Searching for ${n}`}>
          {d.submitted
            ? `Your report is published on the search map${email ? `. We’ll notify you at ${email} about new potential matches` : ""}.`
            : "Your report isn’t published yet — only you can see it."}
        </PageTitle>

        {searchOutdated(d) && <Outdated />}
        {x?.error && <ClueSays state="no-results">The last check for matches failed because of a technical problem — it doesn’t mean there are none.</ClueSays>}

        <section className="flex flex-col gap-3">
          <h2 className="text-base font-extrabold">Your lost pet report</h2>
          <div className="flex items-center gap-3 rounded-card bg-white p-3 shadow-soft">
            <PetPhoto src={d.lostPhoto} emoji={speciesEmoji(sp)} size={72} />
            <span className="flex min-w-0 flex-col gap-0.5 text-xs text-muted-foreground">
              <Badge variant="lost" className="text-[11px]">{d.submitted ? `Lost ${sp} · published` : `Lost ${sp} · not published`}</Badge>
              <b className="text-base font-extrabold text-navy">{cap(n)}</b>
              {field(d, "time").v && <span>📅 {field(d, "time").v}</span>}
              <span>📍 {[field(d, "lost").v, field(d, "city").v].filter(Boolean).join(", ") || "Place not set"}</span>
            </span>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link href={REPORT_PATH} className={cn(whiteBtn, "h-11 flex-1 px-4 whitespace-nowrap")}>
              View & edit report
            </Link>
            <PetIsFoundButton className="h-11 flex-1 px-4" />
          </div>
          {!d.submitted && <PublishPrompt title="Publish your report" />}
        </section>

        <section className="flex flex-col gap-2">
          <h2 className="text-base font-extrabold">Potential matches</h2>
          <Link href={SEARCH.matches} className="flex items-center gap-3 rounded-card bg-white p-3.5 shadow-soft hover:shadow-lift">
            <span className="grid size-10 shrink-0 place-items-center rounded-full bg-tint text-lg">✧</span>
            <span className="min-w-0">
              <b className="block text-sm font-extrabold">
                {fresh.length ? `${fresh.length} potential match${fresh.length > 1 ? "es" : ""} to check` : "No new potential matches"}
                {unseen ? ` · ${unseen} new` : ""}
              </b>
              <span className="block text-xs text-muted-foreground">
                {x?.ranAt ? `Last checked ${fmtWhen(x.ranAt).toLowerCase()}` : "Not checked yet"}
              </span>
            </span>
            <span className="ml-auto">→</span>
          </Link>
          {!searchOutdated(d) && (
            <Button variant="green" className="self-start" onClick={() => router.push(SEARCH.searching)}>
              {x?.ranAt ? "Check for matches again" : "Check for matches"}
            </Button>
          )}
        </section>

        {saved.length > 0 && (
          <section className="flex flex-col gap-2">
            <div>
              <h2 className="text-base font-extrabold">
                Saved matches <span className="text-muted-foreground">· {saved.length}</span>
              </h2>
              <p className="text-xs text-muted-foreground">Animals you’ve saved to check later.</p>
            </div>
            <MatchList matches={saved} />
          </section>
        )}

        <div className="flex flex-col gap-2">
          <div className="flex gap-2">
            <Button variant="outline" className="flex-1" onClick={share}>
              Share post
            </Button>
            <Link href="/flyer?type=lost" className={cn(navyBtn, "flex-1 px-4")}>
              Print poster
            </Link>
          </div>
          {!contactPhone && (
            <form
              className="flex flex-col gap-2 rounded-[18px] bg-white/80 p-3.5 shadow-soft"
              onSubmit={(e) => {
                e.preventDefault()
                if (!/^\+?[\d\s()-]{7,}$/.test(phone)) return toast("Add a phone number, e.g. +351 900 000 000")
                update((st) => {
                  const f = field(st.draft, "contact")
                  Object.assign(f, { v: phone, s: "ok" })
                })
                toast("Added to your poster")
              }}
            >
              <b className="text-sm">A phone number for the poster?</b>
              <p className="text-xs text-muted-foreground">People on the street can only call. It’s only printed on your poster.</p>
              <div className="flex gap-2">
                <input type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+351 900 000 000" className="h-10 min-w-0 flex-1 rounded-full bg-white px-3.5 text-sm shadow-soft outline-none" />
                <Button type="submit" className="h-10">
                  Add
                </Button>
              </div>
            </form>
          )}
        </div>

        <Link href={REPORT_PATH} className="flex items-center gap-2 self-start text-[13.5px] font-bold text-pink-ink underline">
          ✧ Ask Clue about your search
        </Link>

        <details className="rounded-card bg-white/70 p-4 shadow-soft">
          <summary className="cursor-pointer font-extrabold">What to do in the next 24 hours</summary>
          <ul className="mt-2 flex list-disc flex-col gap-1.5 pl-5 text-[13.5px] leading-[19px]">
            {tips.map((t) => (
              <li key={t}>{t}</li>
            ))}
          </ul>
        </details>
        <button type="button" className={cn(textBtn, "self-start text-magenta")} onClick={() => setDeleting(d.id ?? null)}>
          Delete this report
        </button>
        <DeleteSearchDialog
          id={deleting}
          onClose={() => setDeleting(null)}
          onDeleted={() => {
            ending = true
            router.push("/")
          }}
        />
      </div>

      <section className="flex flex-col gap-3 md:sticky md:top-24">
        {base && (
          <>
            <BuddyMap
              className="h-[260px] md:h-[400px]"
              center={base}
              zoom={14}
              pins={pins}
              circle={{ center: base, radius: radius.km * 1000 }}
              fit={[0, 90, 180, 270].map((deg) => atBearing(base, radius.km, deg))}
            />
            <MapKey items={[["lost", LAYERS[0]], ["vet", LAYERS[1]]]} />
            <p className="text-[13px] leading-[18px] text-muted-foreground">
              <b className="text-navy">Searching within ~{fmtKm(radius.km)}</b> — {radius.why}.
            </p>
          </>
        )}
        {vets.length > 0 && (
          <>
            <h2 className="text-base font-extrabold">Vets & shelters nearby</h2>
            <p className="-mt-2 text-xs text-muted-foreground">Someone may bring {n} in. Ask them to scan for a microchip.</p>
            <ul className="flex flex-col gap-2">
              {vets.map((v) => (
                <li key={v.id} className="flex items-center gap-3 rounded-[16px] bg-white/85 p-3 shadow-soft">
                  <span className={cn("grid size-9 place-items-center rounded-full text-base", v.kind === "vet" ? "bg-topic-green" : "bg-teal-soft")}>{v.kind === "vet" ? "🩺" : "🏠"}</span>
                  <span className="min-w-0 flex-1">
                    <b className="block truncate text-sm">{v.name}</b>
                    <span className="block text-xs text-muted-foreground">
                      {fmtKm(v.km)} · {v.hours}
                    </span>
                  </span>
                </li>
              ))}
            </ul>
          </>
        )}
      </section>
    </div>
  )
}

/* ---------- success ---------- */

export function WelcomeHome() {
  const ready = useHydrated()
  const router = useRouter()
  useEffect(() => void (ending = false), [])
  if (!ready) return null
  const info = welcomeInfo()
  const name = info?.name?.trim()
  const text = info?.published
    ? "Your search is complete. Your lost pet report has been removed from the map, and match notifications have been stopped."
    : name
      ? "We’re so glad your pet is back home. Your search is complete."
      : "Your search is complete."
  return (
    <div className="flex flex-col items-center gap-4 pt-6 text-center">
      <Clue state="success" width={160} alt="Clue is happy" />
      <PageTitle title={name ? `Welcome home, ${name}!` : "We’re so glad your pet is back home!"}>{text}</PageTitle>
      <Button
        className="w-full md:w-auto"
        onClick={() => {
          clearWelcome()
          router.push("/")
        }}
      >
        Back to home
      </Button>
    </div>
  )
}
