"use client"

import Link from "next/link"
import { useState } from "react"

import { field } from "@/lib/ai/story"
import { SEARCH, openSearch, searchStatus } from "@/lib/lost-search"
import { update, useBuddy } from "@/lib/store"
import { PetPhoto, SectionTitle, speciesEmoji } from "@/components/buddy/kit"
import { DeleteSearchDialog } from "@/components/buddy/lost-search"

/** "Your reports" on Home: the lost and found reports saved on this device. */
export function RecentActivity() {
  const s = useBuddy()
  const [deleting, setDeleting] = useState<string | null>(null)
  const items = [
    ...s.reports.map((r) => ({
      id: r.id,
      at: r.createdAt,
      href: SEARCH.workspace,
      title: `Lost ${(field(r.draft, "species").v || r.draft.species || "pet").toLowerCase()}${r.draft.pet ? ` · ${r.draft.pet}` : ""}`,
      meta: [searchStatus(r.draft), field(r.draft, "city").v].filter(Boolean).join(" · "),
      lost: true,
      photo: r.draft.lostPhoto,
      emoji: speciesEmoji(r.draft.species),
      pick: () => openSearch(r.id),
    })),
    ...s.foundReports.map((r) => ({
      id: r.id,
      at: r.createdAt,
      href: "/lost-found/found/share",
      title: `Found · ${r.animal || "animal"}`,
      meta: [r.now === "seen" ? "Sighting" : "In someone’s care", r.spot].filter(Boolean).join(" · "),
      photo: r.photo,
      emoji: speciesEmoji(r.reading?.kind),
      pick: () =>
        update((st) => {
          st.currentFound = r.id
        }),
    })),
  ].sort((a, b) => b.at - a.at)
  if (!items.length) return null
  return (
    <section className="mt-8">
      <SectionTitle action={<Link href="/pets" className="text-[13px] font-semibold text-muted-foreground hover:underline">See all →</Link>}>
        Your reports
      </SectionTitle>
      <div className="mt-3 grid grid-cols-1 gap-2.5 md:grid-cols-3">
        {items.slice(0, 3).map((i) => (
          <article key={i.id} className="flex items-center gap-3 rounded-card bg-frost p-3 shadow-soft hover:shadow-lift md:bg-white">
            <Link href={i.href} onClick={i.pick} className="flex min-w-0 flex-1 items-center gap-3">
              <PetPhoto src={i.photo} emoji={i.emoji} size={52} />
              <span className="min-w-0">
                <b className="block truncate text-sm font-extrabold first-letter:uppercase">{i.title}</b>
                <span className="block truncate text-xs text-muted-foreground">{i.meta}</span>
              </span>
            </Link>
            {"lost" in i && (
              <button
                type="button"
                className="shrink-0 cursor-pointer self-end text-[13px] font-bold text-magenta underline-offset-2 hover:underline"
                onClick={() => setDeleting(i.id)}
              >
                Delete
              </button>
            )}
          </article>
        ))}
      </div>
      <DeleteSearchDialog id={deleting} onClose={() => setDeleting(null)} />
    </section>
  )
}
