/* What the owner decides about one lost & found report, from the report's page or from Clue: keep it ("Save") or put
   it away ("Not my pet"). Both also reach the owner's open search, where the same report is a match (key "db:<id>"):
   not their pet leaves the search for good, a saved one stays in it. Kept on this device only (no server). */

import { update } from "@/lib/store"
import {
  contactFinder,
  dismissMatch,
  saveMatch,
  undoDismiss,
  unsaveMatch,
} from "@/lib/lost-search"

const toggle = (list: string[], id: string, on: boolean) =>
  on ? [...list.filter((x) => x !== id), id] : list.filter((x) => x !== id)
const matchKey = (id: string) => `db:${id}`

/** "Not my pet": the report goes to the owner's archive and out of their search (undo brings both back). */
export function setNotMine(id: string, on: boolean) {
  update((s) => {
    s.archivedReports = toggle(s.archivedReports, id, on)
    if (on) s.savedReports = toggle(s.savedReports, id, false)
  })
  if (on) dismissMatch(matchKey(id))
  else undoDismiss(matchKey(id))
}

/** "Contact the finder" from the report's page: the message is kept (no server yet — on this device), and when the
    owner has a search open, the same report among its matches is marked as contacted too. */
export function messageFinder(
  id: string,
  msg: { name: string; email: string; message: string }
) {
  update((s) => {
    s.reportMessages = [
      ...(s.reportMessages ?? []).filter((x) => x.id !== id),
      { id, ...msg, at: Date.now() },
    ]
  })
  contactFinder(matchKey(id), msg)
}

/** "Save": kept to look at again, and kept in the owner's search. */
export function setSaved(id: string, on: boolean) {
  update((s) => {
    s.savedReports = toggle(s.savedReports, id, on)
  })
  if (on) saveMatch(matchKey(id))
  else unsaveMatch(matchKey(id))
}

const NOT_MINE =
  /\b(not|isn[’']?t|is not|ain[’']?t|isnt)\s+(my|mine|ours|our)\b|\bnot (him|her|them|it)\b|\bwrong (cat|dog|pet|one|animal)\b/i
const ANIMAL =
  /\b(cat|kitten|dog|puppy|parrot|bird|rabbit|bunny|hamster|ferret|turtle|pet)\b/i

const SAVE_IT = /\b(save|bookmark|keep)\b/i
/** "unsave the report" — and "unsafe", the way autocorrect or a voice note often writes it */
const UNSAVE_IT =
  /\b(un-?sav(e|ed|ing)|un-?safe|un-?bookmark|un-?keep)\b|\b(remove|take|delete)\b.*\bfrom (my |the )?(saved|bookmarks)\b|\b(don[’']?t|do not|no longer) (save|keep)\b/i
const REMOVE_IT =
  /\b(remove|delete|archive|hide)\b.*\b(it|this|that|report|her|him|search)\b/i

/** On a found or spotted report's page (or the same report among the search's matches): what the person wants done
    with it — "she's not my cat" (Clue asks: remove or save?), "save this report", "remove it from my search" — which
    report, and the animal as they called it. */
export function reportChoiceOn(
  path: string,
  text: string
): {
  id: string
  animal: string
  choice: "not-mine" | "save" | "unsave" | "remove"
} | null {
  const choice = NOT_MINE.test(text)
    ? "not-mine"
    : UNSAVE_IT.test(text)
      ? "unsave"
      : REMOVE_IT.test(text)
        ? "remove"
        : SAVE_IT.test(text)
          ? "save"
          : null
  if (!choice) return null
  const raw =
    path.match(/^\/lost-found\/reports\/([^/?#]+)/)?.[1] ??
    decodeURIComponent(
      path.match(/^\/lost-found\/lost\/matches\/([^/?#]+)/)?.[1] ?? ""
    ).match(/^db:(.+)$/)?.[1]
  if (!raw) return null
  const animal = text.match(ANIMAL)?.[1]?.toLowerCase() ?? "animal"
  return {
    id: decodeURIComponent(raw),
    animal: animal === "pet" ? "animal" : animal,
    choice,
  }
}
