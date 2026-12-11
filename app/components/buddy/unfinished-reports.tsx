"use client"

/* Reports on Home that aren't published yet: lost-pet drafts and the found / spotted draft, shown in the one
   "Reports" list (components/buddy/recent-activity), and deleting them. */

import { field, reportProgress, type LostDraft } from "@/lib/ai/story"
import { deleteDraft, openDraft, unfinished } from "@/lib/drafts"
import { REPORT_PATH } from "@/lib/guide"
import { activeMatches, SEARCH } from "@/lib/lost-search"
import { foundHasContent, freshFound, update, type BuddyState } from "@/lib/store"
import { toast } from "@/lib/toast"
import { speciesEmoji } from "@/components/buddy/kit"
import { Button } from "@/components/ui/button"

/** "today", "yesterday" or "3 Dec" */
export const dayWord = (t?: number) => {
  if (!t) return ""
  const d = new Date(t)
  const today = new Date()
  const y = new Date()
  y.setDate(y.getDate() - 1)
  const same = (a: Date, b: Date) => a.toDateString() === b.toDateString()
  return same(d, today) ? "today" : same(d, y) ? "yesterday" : d.toLocaleDateString("en-GB", { day: "numeric", month: "short" })
}

/** Computer (Figma 01b, Desktop / Reports / Report row): the status tag, a line on how it stands, when, and the button. */
export type DeskReport = { status: "published" | "unpublished" | "draft"; tag: string; line: string; sub?: string; match?: boolean; meta: string; action: string }

/** "1 potential match" and under it "A similar dog has been found nearby" — or how the search stands without one */
export function matchLine(d: LostDraft) {
  const ms = activeMatches(d.search)
  const k = ms.length
  if (!d.search?.ranAt) return { line: "Not checked for matches yet", sub: undefined, match: false }
  if (!k) return { line: "No potential matches yet", sub: undefined, match: false }
  const kind = (field(d, "species").v || d.species || "pet").toLowerCase()
  const found = ms.some((m) => m.card.kind === "found")
  return { line: `${k} potential match${k > 1 ? "es" : ""}`, sub: `A similar ${kind} has been ${found ? "found" : "spotted"} nearby`, match: true }
}

const updated = (t?: number) => {
  if (!t) return "Draft"
  const d = new Date(t)
  const today = new Date()
  const y = new Date()
  y.setDate(y.getDate() - 1)
  const same = (a: Date, b: Date) => a.toDateString() === b.toDateString()
  return `Draft · Updated ${same(d, today) ? "today" : same(d, y) ? "yesterday" : d.toLocaleDateString("en-GB", { day: "numeric", month: "short" })}`
}

/** "Delete this draft?" (or search) for a report on Home that isn't published yet. */
export function DeleteDraftDialog({ ask, onClose }: { ask: LostDraft | "found" | null; onClose: () => void }) {
  if (!ask) return null
  const search = ask !== "found" && !!ask.search
  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-navy/30 p-5" role="dialog" aria-modal="true" aria-labelledby="delete-draft-title">
      <div className="flex w-full max-w-[360px] flex-col gap-3 rounded-[24px] bg-white p-5 shadow-[0_20px_50px_rgb(16_40_139/0.25)]">
        <h2 id="delete-draft-title" className="text-[18px] font-extrabold">
          {search ? "Delete this search?" : "Delete this draft?"}
        </h2>
        <p className="text-sm text-muted-foreground">
          {search ? "Your report, photos and potential matches will be permanently deleted." : "Your saved information and photos will be permanently deleted."}
        </p>
        <div className="flex justify-end gap-2">
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button
            className="bg-magenta hover:bg-magenta/90"
            onClick={() => {
              if (ask === "found") update((st) => void (st.found = freshFound()))
              else deleteDraft(ask.id!)
              onClose()
              toast(search ? "Search deleted" : "Draft deleted")
            }}
          >
            Delete
          </Button>
        </div>
      </div>
    </div>
  )
}

/** Reports on Home that aren't published yet, as rows of the one "Reports" list: lost-pet drafts (not a second copy of
    a pet that already has a report) and the found / spotted draft. */
export function draftRows(s: BuddyState, ask: (x: LostDraft | "found") => void) {
  const species = (d: LostDraft) => (field(d, "species").v || d.species || "").toLowerCase()
  // the same pet as a report already in the list: its id, the saved pet it came from, or its name and species
  const samePet = (d: LostDraft) =>
    s.reports.some(
      (r) =>
        r.id === d.id ||
        (!!d.fromPet && r.draft.fromPet === d.fromPet) ||
        (!!d.pet?.trim() && r.draft.pet?.trim().toLowerCase() === d.pet.trim().toLowerCase() && species(r.draft) === species(d))
    )
  const lost = unfinished(s.drafts)
    .filter((d) => !samePet(d))
    .map((d) => {
      const searched = !!d.search?.ranAt
      const k = activeMatches(d.search).length
      const p = reportProgress(d)
      return {
        id: d.id!,
        at: d.updatedAt ?? 0,
        href: searched ? SEARCH.workspace : REPORT_PATH,
        title: `Lost ${species(d) || "pet"}${d.pet ? ` · ${d.pet}` : ""}`,
        meta: searched ? `Not published · ${k ? `${k} potential match${k > 1 ? "es" : ""}` : "no potential matches yet"}` : `${updated(d.updatedAt)} · ${p.done} of ${p.total} required fields`,
        lost: true,
        photo: d.lostPhoto,
        emoji: speciesEmoji(d.species),
        pick: () => openDraft(d.id!),
        del: () => ask(d),
        desk: (searched
          ? {
              status: "unpublished",
              tag: "Unpublished",
              ...matchLine(d),
              meta: [k && activeMatches(d.search).some((m) => !m.viewed) && "New match", d.updatedAt && `Updated ${dayWord(d.updatedAt)}`].filter(Boolean).join(" · "),
              action: k ? (k > 1 ? "Check matches" : "Check match") : "Open search",
            }
          : { status: "draft", tag: "Draft", line: `${p.done} of ${p.total} required fields`, meta: d.updatedAt ? `Updated ${dayWord(d.updatedAt)}` : "", action: "Continue report" }) as DeskReport,
      }
    })
  const f = s.found
  if (!foundHasContent(f) || f.submitted) return lost
  const spotted = f.now === "seen" || f.route.length > 0
  const done = [f.photo, f.animal || f.reading?.kind, f.spot || f.spotLL, f.time].filter(Boolean).length
  return [
    ...lost,
    {
      id: f.id || "found-draft",
      at: f.updatedAt ?? 0,
      href: spotted ? "/lost-found/found/sighting" : f.photo ? "/lost-found/found/check" : "/lost-found/found",
      title: `${spotted ? "Spotted" : "Found"} animal${f.animal ? ` · ${f.animal}` : ""}`,
      meta: `${updated(f.updatedAt)} · ${done} of 4 required fields`,
      photo: f.photo,
      emoji: speciesEmoji(f.reading?.kind),
      pick: () => {},
      del: () => ask("found"),
      desk: { status: "draft", tag: "Draft", line: `${done} of 4 required fields`, meta: f.updatedAt ? `Updated ${dayWord(f.updatedAt)}` : "", action: "Continue report" } as DeskReport,
    },
  ]
}
