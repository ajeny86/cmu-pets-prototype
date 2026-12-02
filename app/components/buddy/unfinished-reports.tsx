"use client"

import { useRouter } from "next/navigation"
import { useState } from "react"

import { reportProgress, type LostDraft } from "@/lib/ai/story"
import { deleteDraft, openDraft, unfinished } from "@/lib/drafts"
import { REPORT_PATH } from "@/lib/guide"
import { activeMatches, SEARCH } from "@/lib/lost-search"
import { foundHasContent, freshFound, update, useBuddy, useHydrated } from "@/lib/store"
import { toast } from "@/lib/toast"
import { PetPhoto, SectionTitle, speciesEmoji } from "@/components/buddy/kit"
import { Button } from "@/components/ui/button"

const updated = (t?: number) => {
  if (!t) return "Draft"
  const d = new Date(t)
  const today = new Date()
  const y = new Date()
  y.setDate(y.getDate() - 1)
  const same = (a: Date, b: Date) => a.toDateString() === b.toDateString()
  return `Draft · Updated ${same(d, today) ? "today" : same(d, y) ? "yesterday" : d.toLocaleDateString("en-GB", { day: "numeric", month: "short" })}`
}

/** "Unfinished reports" on Home: each saved draft with Edit and Delete. Hidden when there are none. */
export function UnfinishedReports() {
  const s = useBuddy()
  const ready = useHydrated()
  const router = useRouter()
  const [ask, setAsk] = useState<LostDraft | "found" | null>(null)
  const list = ready ? unfinished(s.drafts) : []
  const f = s.found
  const found = ready && foundHasContent(f) && !f.submitted
  const spotted = f.now === "seen" || f.route.length > 0
  const foundDone = [f.photo, f.animal || f.reading?.kind, f.spot || f.spotLL, f.time].filter(Boolean).length
  if (!list.length && !found) return null
  return (
    <section className="mt-8">
      <SectionTitle>Unfinished reports</SectionTitle>
      <div className="mt-3 grid grid-cols-1 gap-2.5 md:grid-cols-3">
        {found && (
          <article className="flex items-center gap-3 rounded-card bg-white p-3 shadow-soft">
            <PetPhoto src={f.photo} emoji={speciesEmoji(f.reading?.kind)} size={56} />
            <div className="flex min-w-0 flex-1 flex-col gap-0.5">
              <b className="truncate text-[15px]">
                {spotted ? "Spotted" : "Found"} animal{f.animal ? ` · ${f.animal}` : ""}
              </b>
              <span className="text-xs text-muted-foreground">{updated(f.updatedAt)}</span>
              <span className="text-xs font-semibold">{foundDone} of 4 required fields completed</span>
              <span className="mt-1 flex gap-3 text-[13.5px] font-bold">
                <button
                  type="button"
                  className="cursor-pointer text-navy underline-offset-2 hover:underline"
                  onClick={() => router.push(spotted ? "/lost-found/found/sighting" : f.photo ? "/lost-found/found/check" : "/lost-found/found")}
                >
                  Edit
                </button>
                <button type="button" className="cursor-pointer text-magenta underline-offset-2 hover:underline" onClick={() => setAsk("found")}>
                  Delete
                </button>
              </span>
            </div>
          </article>
        )}
        {list.map((d) => {
          const p = reportProgress(d)
          const searched = !!d.search?.ranAt
          const k = activeMatches(d.search).length
          return (
            <article key={d.id} className="flex items-center gap-3 rounded-card bg-white p-3 shadow-soft">
              <PetPhoto src={d.lostPhoto} emoji={speciesEmoji(d.species)} size={56} />
              <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                <b className="truncate text-[15px]">Lost pet{d.pet ? ` · ${d.pet}` : d.species ? ` · ${d.species}` : ""}</b>
                <span className="text-xs text-muted-foreground">{searched ? updated(d.updatedAt).replace("Draft", "Search not published") : updated(d.updatedAt)}</span>
                <span className="text-xs font-semibold">
                  {searched ? (k ? `${k} potential match${k > 1 ? "es" : ""}` : "No potential matches yet") : `${p.done} of ${p.total} required fields completed`}
                </span>
                <span className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-[13.5px] font-bold">
                  <button
                    type="button"
                    className="cursor-pointer text-navy underline-offset-2 hover:underline"
                    onClick={() => {
                      openDraft(d.id!)
                      router.push(searched ? SEARCH.workspace : REPORT_PATH)
                    }}
                  >
                    {searched ? "Continue search" : "Continue"}
                  </button>
                  {searched && (
                    <button
                      type="button"
                      className="cursor-pointer text-navy underline-offset-2 hover:underline"
                      onClick={() => {
                        openDraft(d.id!)
                        router.push(REPORT_PATH)
                      }}
                    >
                      View & edit report
                    </button>
                  )}
                  <button type="button" className="cursor-pointer text-magenta underline-offset-2 hover:underline" onClick={() => setAsk(d)}>
                    Delete
                  </button>
                </span>
              </div>
            </article>
          )
        })}
      </div>
      {ask && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-navy/30 p-5" role="dialog" aria-modal="true" aria-labelledby="delete-draft-title">
          <div className="flex w-full max-w-[360px] flex-col gap-3 rounded-[24px] bg-white p-5 shadow-[0_20px_50px_rgb(16_40_139/0.25)]">
            <h2 id="delete-draft-title" className="text-[18px] font-extrabold">
              {ask !== "found" && ask.search ? "Delete this search?" : "Delete this draft?"}
            </h2>
            <p className="text-sm text-muted-foreground">
              {ask !== "found" && ask.search
                ? "Your report, photos and potential matches will be permanently deleted."
                : "Your saved information and photos will be permanently deleted."}
            </p>
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setAsk(null)}>
                Cancel
              </Button>
              <Button
                className="bg-magenta hover:bg-magenta/90"
                onClick={() => {
                  if (ask === "found") update((st) => void (st.found = freshFound()))
                  else deleteDraft(ask.id!)
                  setAsk(null)
                  toast(ask !== "found" && ask.search ? "Search deleted" : "Draft deleted")
                }}
              >
                Delete
              </Button>
            </div>
          </div>
        </div>
      )}
    </section>
  )
}
