"use client"

import Link from "next/link"
import { useRouter } from "next/navigation"
import { useState } from "react"
import { ChevronDown } from "lucide-react"

import { cn } from "@/lib/utils"
import { field } from "@/lib/ai/story"
import { SEARCH, activeMatches, candidateFor, dismissMatch, openSearch, searchStatus, unavailable, undoDismiss } from "@/lib/lost-search"
import { toast } from "@/lib/toast"
import { update, useBuddy } from "@/lib/store"
import { PetPhoto, SectionTitle, speciesEmoji } from "@/components/buddy/kit"
import { DeleteSearchDialog, kindLabel } from "@/components/buddy/lost-search"
import { openReportEditor } from "@/components/buddy/report-editor"
import { REPORT_PATH } from "@/lib/guide"
import { DeleteDraftDialog, dayWord, draftRows, matchLine, type DeskReport } from "@/components/buddy/unfinished-reports"
import { DeskNoPhoto, DeskPencil, StatusTag } from "@/components/buddy/desktop"
import type { LostDraft } from "@/lib/ai/story"

type Item = { id: string; at: number; href: string; title: string; meta: string; photo: string | null | undefined; emoji: string; pick: () => void; lost?: boolean; fresh?: boolean; notMine?: () => void; del?: () => void; desk?: DeskReport }

/** Home: the owner's reports, published or not, in one list; below them the found / spotted animals that could be their
    pet, and the animals they took in (both folded). */
export function RecentActivity() {
  const s = useBuddy()
  const [deleting, setDeleting] = useState<string | null>(null)
  const [deletingDraft, setDeletingDraft] = useState<LostDraft | "found" | null>(null)
  // every report of the owner's, published or not, newest first: one list, one row per pet
  const mine: Item[] = [
    ...s.reports
      .map((r) => ({
        id: r.id,
        at: r.createdAt,
        href: SEARCH.workspace,
        title: `Lost ${(field(r.draft, "species").v || r.draft.species || "pet").toLowerCase()}${r.draft.pet ? ` · ${r.draft.pet}` : ""}`,
        meta: [searchStatus(r.draft), field(r.draft, "city").v].filter(Boolean).join(" · "),
        lost: true,
        photo: r.draft.lostPhoto,
        emoji: speciesEmoji(r.draft.species),
        pick: () => openSearch(r.id),
        del: () => setDeleting(r.id),
        desk: ((k) => ({
          status: r.draft.submitted ? "published" : "unpublished",
          tag: r.draft.submitted ? "Published" : "Unpublished",
          ...matchLine(r.draft),
          meta: [activeMatches(r.draft.search).some((m) => !m.viewed) && "New match", `Updated ${dayWord(r.draft.updatedAt ?? r.createdAt)}`].filter(Boolean).join(" · "),
          action: k ? (k > 1 ? "Check matches" : "Check match") : "Open search",
        }))(activeMatches(r.draft.search).length) as DeskReport,
      })),
    ...draftRows(s, setDeletingDraft),
  ].sort((a, b) => b.at - a.at)
  // animals the person found and has with them; a sighting ("I only saw it") isn't theirs to keep track of
  const found: Item[] = s.foundReports
    .filter((r) => r.now === "with" || r.now === "home")
    .map((r) => ({
      id: r.id,
      at: r.createdAt,
      href: "/lost-found/found/share",
      title: `Found · ${r.animal || "animal"}`,
      meta: [r.now === "home" ? "At your home" : "With you", r.spot].filter(Boolean).join(" · "),
      photo: r.photo,
      emoji: speciesEmoji(r.reading?.kind),
      pick: () =>
        update((st) => {
          st.currentFound = r.id
        }),
    }))
    .sort((a, b) => b.at - a.at)
  const [more, setMore] = useState(false)

  // potential matches of every lost report: one row per animal, newest first
  const seen = new Set<string>()
  const matches: Item[] = s.reports
    .flatMap((r) =>
      activeMatches(r.draft.search)
        .filter((m) => !unavailable(s, m.key))
        .map((m) => ({ r, m }))
    )
    .sort((a, b) => b.m.addedAt - a.m.addedAt)
    .filter(({ m }) => !seen.has(m.key) && !!seen.add(m.key))
    .map(({ r, m }) => ({
      id: `${r.id}:${m.key}`,
      at: m.addedAt,
      // opened from Home: "Not my pet" and Back come back here
      href: `${SEARCH.match(m.key)}?from=home`,
      title: m.card.title,
      meta: [kindLabel(m.card.kind), m.card.place, `for your ${r.draft.pet?.trim() || (field(r.draft, "species").v || "pet").toLowerCase()}`].filter(Boolean).join(" · "),
      photo: candidateFor(s, m.key)?.photo,
      emoji: speciesEmoji(m.card.species),
      pick: () => openSearch(r.id),
      fresh: !m.viewed,
      notMine: () => {
        openSearch(r.id)
        dismissMatch(m.key)
        toast("Match dismissed.", { label: "Undo", run: () => undoDismiss(m.key) })
      },
    }))

  if (!mine.length && !matches.length && !found.length) return null
  return (
    // phone: as the rest of Home (Figma M · 01) — the heading as "Or explore by topic", white rows with navy words
    <section className="mt-6 flex flex-col gap-3.5 md:mt-8 md:gap-4 xl:mt-10">
      {/* computer: Desktop / Type / Heading 3 (24/32), as "Explore on your own" above it; the chevron beside it unfolds
          the other reports (no "Expand section" link under the rows) */}
      <SectionTitle className="justify-start max-md:[&>h2]:text-[18px] max-md:[&>h2]:leading-7 max-md:[&>h2]:font-semibold max-md:[&>h2]:tracking-[-0.44px] max-md:[&>h2]:text-[#050133] md:[&>h2]:text-[26px] md:[&>h2]:leading-[30px] xl:[&>h2]:text-[24px] xl:[&>h2]:leading-[32px] xl:[&>h2]:font-bold xl:[&>h2]:tracking-normal xl:[&>h2]:text-d-ink">
        {/* no "See all": every report is already here, unfolded with "N more" (phone, tablet) or the chevron */}
        {mine.length > 1 ? (
          <>
            <span className="xl:hidden">Reports</span>
            <button
              type="button"
              aria-expanded={more}
              onClick={() => setMore(!more)}
              className="hidden cursor-pointer items-center gap-2 rounded-md outline-none focus-visible:ring-2 focus-visible:ring-[#7046dc] xl:inline-flex"
            >
              Reports
              <ChevronDown size={24} strokeWidth={2.25} aria-hidden className={cn("transition-transform duration-200", more && "rotate-180")} />
              <span className="sr-only">{more ? "Show only the newest" : `Show all ${mine.length}`}</span>
            </button>
          </>
        ) : (
          "Reports"
        )}
      </SectionTitle>
      {/* the newest lost report is always visible; any others fold under it */}
      {mine.length > 0 && (
        <div className="flex flex-col gap-2.5 xl:gap-4">
          <div className="grid grid-cols-1 gap-2.5 md:gap-3 xl:gap-4">
            {(more ? mine : mine.slice(0, 1)).map((i) => (
              <Row key={i.id} i={i} onDelete={i.del} />
            ))}
          </div>
          {mine.length > 1 && (
            <>
              <button type="button" aria-expanded={more} onClick={() => setMore(!more)} className="cursor-pointer self-start text-[14px] font-semibold text-[#0b1d66] hover:underline xl:hidden">
                {more ? "Show less ▴" : `${mine.length - 1} more ▾`}
              </button>
            </>
          )}
        </div>
      )}
      {matches.length > 0 && (
        <Fold title="Found · potential matches" count={matches.length} note={matches.some((m) => m.fresh) ? `${matches.filter((m) => m.fresh).length} new` : undefined}>
          {matches.map((i) => (
            <Row key={i.id} i={i} />
          ))}
        </Fold>
      )}
      {found.length > 0 && (
        <Fold title="Animals you found and took in" count={found.length}>
          {found.map((i) => (
            <Row key={i.id} i={i} />
          ))}
        </Fold>
      )}
      <DeleteSearchDialog id={deleting} onClose={() => setDeleting(null)} />
      <DeleteDraftDialog ask={deletingDraft} onClose={() => setDeletingDraft(null)} />
    </section>
  )
}

/** A group that starts folded: its name and how many; tap to open. */
function Fold({ title, count, note, children }: { title: string; count: number; note?: string; children: React.ReactNode }) {
  const [open, setOpen] = useState(false)
  return (
    <div className="flex flex-col gap-2.5">
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="flex cursor-pointer items-center justify-between gap-3 text-left">
        <span className="flex items-center gap-2">
          <b className="text-[16px] font-semibold tracking-[-0.3px] text-[#050133]">{title}</b>
          <span className="text-[13px] font-semibold text-[#514b7a]">{count}</span>
          {note && <span className="rounded-full bg-match-soft px-2 py-0.5 text-[11px] font-extrabold text-teal">{note}</span>}
        </span>
        <span className={cn("text-[13px] font-bold text-[#0b1d66] transition-transform", open && "rotate-180")} aria-hidden>
          ▾
        </span>
      </button>
      {open && <div className="grid grid-cols-1 gap-2.5 md:gap-3">{children}</div>}
    </div>
  )
}

/** Computer (Figma 01b, Desktop / Reports / Report row): a glass plate — mint for a lost report, lilac for a draft — the
    photo, what it is and how it stands, and on the right the next step with Delete under it. */
function DeskRow({ i, onDelete }: { i: Item; onDelete?: () => void }) {
  const d = i.desk!
  const router = useRouter()
  // Edit: a lost pet's report opens in the Edit report window; a found animal's draft goes back to its own form
  const onEdit = () => {
    i.pick()
    if (!i.lost) router.push(i.href)
    else if (!openReportEditor()) router.push(REPORT_PATH)
  }
  if (d.status !== "draft") return <DeskLostRow i={i} d={d} onDelete={onDelete} onEdit={onEdit} />
  return (
    <article
      className={cn(
        "relative hidden h-36 items-center gap-6 rounded-[24px] border border-white/70 p-6 shadow-[0_12px_16px_rgb(117_97_206/0.12),inset_0_1px_5px_rgb(255_255_255/0.55)] backdrop-blur-[11px] xl:flex",
        d.status === "draft"
          ? "bg-[linear-gradient(168.6deg,rgb(255_255_255/0.85)_13%,rgb(255_255_255/0.35)_51%,rgb(255_255_255/0.2)_87%),linear-gradient(#dfd9fc,#dfd9fc)]"
          : "bg-[linear-gradient(168.6deg,rgb(255_255_255/0.85)_13%,rgb(255_255_255/0.35)_51%,rgb(255_255_255/0.2)_87%),linear-gradient(#cdeadb,#cdeadb)]"
      )}
    >
      <Link href={i.href} onClick={i.pick} className="flex min-w-0 flex-1 items-center gap-6">
        {i.photo ? (
          <PetPhoto src={i.photo} emoji={i.emoji} size={96} className="size-24! rounded-[18px]" />
        ) : (
          <DeskNoPhoto size={96} className="gap-1 rounded-[18px] border border-[#10288b] bg-transparent text-[9px] text-[#6b637f]" />
        )}
        <span className="flex min-w-0 flex-col gap-2">
          <b className="truncate text-[22px] leading-[30px] font-bold text-[#10288b] first-letter:uppercase">{i.title}</b>
          <span className="flex min-w-0 items-center gap-3">
            <StatusTag status={d.status}>{d.tag}</StatusTag>
            <span className={cn("truncate text-[16px] leading-[22px]", d.match ? "text-[#145c46]" : "text-d-secondary")}>{d.line}</span>
          </span>
          {d.meta && <span className="truncate text-[14px] leading-5 text-d-secondary">{d.meta}</span>}
        </span>
      </Link>
      {/* every report row alike: Edit and Delete up in the top right corner, the next step down in the bottom right */}
      <div className="-my-2 flex shrink-0 flex-col items-end justify-between self-stretch">
        <RowActions onEdit={onEdit} onDelete={onDelete} />
        <Link href={i.href} onClick={i.pick} className={GLASS_BTN}>
          {d.action}
        </Link>
      </div>
    </article>
  )
}

/** The row's next step ("Continue report") as matte silver glass, quiet like the rest of the site: frosted see-through
    white with a faint cool silver towards the bottom, a thin soft rim and a light shadow, navy words. On hover a matte
    lilac glass with white words, so it stands out from the plate; a shade deeper when pressed. */
const GLASS_BTN =
  "inline-flex h-11 w-[200px] shrink-0 cursor-pointer items-center justify-center rounded-[14px] border border-[rgb(148_140_170/0.35)] bg-[linear-gradient(180deg,rgb(255_255_255/0.78),rgb(234_232_241/0.7))] text-[16px] leading-6 font-bold text-[#10288b] shadow-[0_2px_8px_rgb(81_75_122/0.1),inset_0_1px_0_rgb(255_255_255/0.7)] backdrop-blur-[12px] transition-[color,box-shadow,border-color] outline-none hover:border-[rgb(96_66_184/0.45)] hover:bg-[linear-gradient(180deg,rgb(140_110_216/0.9),rgb(117_86_200/0.94))] hover:text-white hover:shadow-[0_3px_10px_rgb(96_66_184/0.2),inset_0_1px_0_rgb(255_255_255/0.22)] active:bg-[linear-gradient(180deg,rgb(122_92_204/0.94),rgb(102_72_186/0.96))] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#765f9a]"

/** Edit and Delete in the row's top right corner: a quiet grey word with a thin grey underline, so it reads as something to
    click without competing with the main step; on hover only its colour changes, to the button's lilac */
const QUIET_DELETE =
  "cursor-pointer text-[16px] leading-6 font-semibold text-[#6b637f] underline decoration-[rgb(107_99_127/0.55)] decoration-1 underline-offset-4 transition-colors hover:text-[#7556c8] hover:decoration-[#7556c8] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#765f9a]"

/** Figma 01b (1694:8567): a lost pet's report on soft pink glass — the photo, "Lost dog · Max", the status tag with the
    number of potential matches, what was found, Edit · Delete small in the top right and the next step as the silver button below them. */
function DeskLostRow({ i, d, onDelete, onEdit }: { i: Item; d: DeskReport; onDelete?: () => void; onEdit: () => void }) {
  const sub = d.sub ?? d.meta
  return (
    <article className="relative hidden h-36 items-center gap-6 rounded-[24px] border border-white/70 bg-[linear-gradient(168.6deg,rgb(255_255_255/0.85)_13%,rgb(255_255_255/0.35)_51%,rgb(255_255_255/0.2)_87%),linear-gradient(#fbeafd,#fbeafd)] p-6 shadow-[0_12px_16px_rgb(117_97_206/0.12),inset_0_1px_5px_rgb(255_255_255/0.55)] backdrop-blur-[11px] xl:flex">
      <Link href={i.href} onClick={i.pick} className="flex min-w-0 flex-1 items-center gap-6">
        {i.photo ? (
          <PetPhoto src={i.photo} emoji={i.emoji} size={96} className="size-24! rounded-[18px]" />
        ) : (
          <DeskNoPhoto size={96} className="gap-1 rounded-[18px] border border-[#10288b] bg-transparent text-[9px] text-[#6b637f]" />
        )}
        <span className="flex min-w-0 flex-col gap-2">
          <b className="truncate text-[22px] leading-[30px] font-bold text-[#10288b] first-letter:uppercase">{i.title}</b>
          <span className="flex min-w-0 items-center gap-3">
            <StatusTag status={d.status}>{d.tag}</StatusTag>
            <span className={cn("truncate text-[16px] leading-[22px]", d.match ? "text-[#145c46]" : "text-d-secondary")}>{d.line}</span>
          </span>
          {sub && <span className={cn("truncate text-[16px] leading-[22px]", d.sub && d.match ? "text-[#145c46]" : "text-d-secondary")}>{sub}</span>}
        </span>
      </Link>
      {/* as on a draft: the small actions (Edit, Delete) up in the top right corner, the next step in the bottom right —
          "Check matches" when there are some, otherwise "Open search" */}
      <div className="-my-2 flex shrink-0 flex-col items-end justify-between self-stretch">
        <RowActions onEdit={onEdit} onDelete={onDelete} />
        <Link href={i.href} onClick={i.pick} className={GLASS_BTN}>
          {d.action}
        </Link>
      </div>
    </article>
  )
}

/** The small actions of a report row, top right: Edit (with its pencil) and Delete, quiet grey words */
function RowActions({ onEdit, onDelete }: { onEdit: () => void; onDelete?: () => void }) {
  return (
    <span className="flex items-center gap-5">
      <button type="button" onClick={onEdit} className={cn(QUIET_DELETE, "inline-flex items-center gap-1.5")}>
        <DeskPencil className="size-4" />
        Edit
      </button>
      {onDelete && (
        <button type="button" onClick={onDelete} className={QUIET_DELETE}>
          Delete
        </button>
      )}
    </span>
  )
}

function Row({ i, onDelete }: { i: Item; onDelete?: () => void }) {
  return (
    <>
    {i.desk && <DeskRow i={i} onDelete={onDelete} />}
    <article className={cn("flex items-center gap-3 rounded-[18px] bg-white p-3 shadow-[0_10px_14px_rgb(16_40_139/0.1)] hover:shadow-[0_10px_20px_rgb(16_40_139/0.14)] md:gap-5 md:shadow-soft md:hover:shadow-lift md:rounded-[26px] md:bg-white md:px-6 md:py-4", i.desk && "xl:hidden")}>
      <Link href={i.href} onClick={i.pick} className="flex min-w-0 flex-1 items-center gap-3 md:gap-6">
        <PetPhoto src={i.photo} emoji={i.emoji} size={52} className="md:h-[72px]! md:w-[92px]! md:rounded-[18px] xl:h-[84px]! xl:w-[110px]!" />
        <span className="min-w-0">
          <b className="block truncate text-[16px] font-bold tracking-[-0.3px] text-[#101036] first-letter:uppercase md:text-[19px] md:tracking-normal md:leading-[24px] xl:text-[22px] xl:leading-[28px]">{i.title}</b>
          <span className="block truncate text-[13px] text-[#514b7a] md:mt-0.5 md:text-[15px] xl:text-[17px]">{i.meta}</span>
        </span>
      </Link>
      {i.notMine && (
        <button type="button" className="shrink-0 cursor-pointer self-end text-[13px] font-semibold text-[#514b7a] underline-offset-2 hover:text-navy hover:underline md:self-center md:text-[15px]" onClick={i.notMine}>
          Not my pet
        </button>
      )}
      {onDelete && (
        <button type="button" className="shrink-0 cursor-pointer self-end text-[13px] font-bold text-magenta underline-offset-2 hover:underline md:self-center md:text-[16px]" onClick={onDelete}>
          Delete
        </button>
      )}
    </article>
    </>
  )
}
