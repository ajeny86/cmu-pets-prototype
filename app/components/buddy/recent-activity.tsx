"use client"

import Link from "next/link"
import { useState } from "react"

import { cn } from "@/lib/utils"
import { field } from "@/lib/ai/story"
import { SEARCH, activeMatches, candidateFor, dismissMatch, openSearch, searchStatus, unavailable, undoDismiss } from "@/lib/lost-search"
import { toast } from "@/lib/toast"
import { update, useBuddy } from "@/lib/store"
import { PetPhoto, SectionTitle, speciesEmoji } from "@/components/buddy/kit"
import { DeleteSearchDialog, kindLabel } from "@/components/buddy/lost-search"
import { DeleteDraftDialog, draftRows } from "@/components/buddy/unfinished-reports"
import type { LostDraft } from "@/lib/ai/story"

type Item = { id: string; at: number; href: string; title: string; meta: string; photo: string | null | undefined; emoji: string; pick: () => void; lost?: boolean; fresh?: boolean; notMine?: () => void; del?: () => void }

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
    <section className="mt-8 flex flex-col gap-4 xl:mt-12">
      <SectionTitle
        className="md:[&>h2]:text-[26px] md:[&>h2]:leading-[30px] xl:[&>h2]:text-[32px] xl:[&>h2]:leading-[36px]"
        action={<Link href="/pets" className="text-[13px] font-semibold text-muted-foreground hover:underline md:text-[16px]">See all →</Link>}
      >
        Reports
      </SectionTitle>
      {/* the newest lost report is always visible; any others fold under it */}
      {mine.length > 0 && (
        <div className="flex flex-col gap-2.5">
          <div className="grid grid-cols-1 gap-2.5 md:gap-3">
            {(more ? mine : mine.slice(0, 1)).map((i) => (
              <Row key={i.id} i={i} onDelete={i.del} />
            ))}
          </div>
          {mine.length > 1 && (
            <button type="button" aria-expanded={more} onClick={() => setMore(!more)} className="cursor-pointer self-start text-[13px] font-bold text-navy hover:underline">
              {more ? "Show less ▴" : `${mine.length - 1} more ▾`}
            </button>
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
          <b className="text-[15.5px] font-extrabold text-navy">{title}</b>
          <span className="text-[13px] font-semibold text-muted-foreground">{count}</span>
          {note && <span className="rounded-full bg-match-soft px-2 py-0.5 text-[11px] font-extrabold text-teal">{note}</span>}
        </span>
        <span className={cn("text-[13px] font-bold text-navy transition-transform", open && "rotate-180")} aria-hidden>
          ▾
        </span>
      </button>
      {open && <div className="grid grid-cols-1 gap-2.5 md:gap-3">{children}</div>}
    </div>
  )
}

function Row({ i, onDelete }: { i: Item; onDelete?: () => void }) {
  return (
    <article className="flex items-center gap-3 rounded-card bg-frost p-3 shadow-soft hover:shadow-lift md:gap-5 md:rounded-[26px] md:bg-white md:px-6 md:py-4">
      <Link href={i.href} onClick={i.pick} className="flex min-w-0 flex-1 items-center gap-3 md:gap-6">
        <PetPhoto src={i.photo} emoji={i.emoji} size={52} className="md:h-[72px]! md:w-[92px]! md:rounded-[18px] xl:h-[84px]! xl:w-[110px]!" />
        <span className="min-w-0">
          <b className="block truncate text-sm font-extrabold first-letter:uppercase md:text-[19px] md:leading-[24px] xl:text-[22px] xl:leading-[28px]">{i.title}</b>
          <span className="block truncate text-xs text-muted-foreground md:mt-0.5 md:text-[15px] xl:text-[17px]">{i.meta}</span>
        </span>
      </Link>
      {i.notMine && (
        <button type="button" className="shrink-0 cursor-pointer self-end text-[13px] font-bold text-muted-foreground underline-offset-2 hover:text-navy hover:underline md:self-center md:text-[15px]" onClick={i.notMine}>
          Not my pet
        </button>
      )}
      {onDelete && (
        <button type="button" className="shrink-0 cursor-pointer self-end text-[13px] font-bold text-magenta underline-offset-2 hover:underline md:self-center md:text-[16px]" onClick={onDelete}>
          Delete
        </button>
      )}
    </article>
  )
}
