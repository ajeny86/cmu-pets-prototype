/* A "when" answer is never filed as the place (`npm test`). */
import { test } from "node:test"
import assert from "node:assert/strict"
import { freshDraft } from "@/lib/ai/story"
import { understandMessage } from "@/lib/report/understand"

const get = (d: ReturnType<typeof freshDraft>, k: string) => d.fields.find((f) => f.k === k)!.v

test("answering 'when' leaves the place as it was", () => {
  let d = freshDraft()
  d = understandMessage(d, "Estrela, Lisbon", "lost").draft
  const place = get(d, "lost")
  for (const said of ["Yesterday", "yesterday evening", "Today", "This morning", "2 days ago", "Last night"]) {
    const r = understandMessage(d, said, "time")
    assert.equal(get(r.draft, "lost"), place, said)
    assert.notEqual(get(r.draft, "time"), "", said)
  }
})

test("'Yesterday' while Clue still asks about the spot: a time, not a place", () => {
  const d = understandMessage(freshDraft(), "Estrela, Lisbon", "lost").draft
  const r = understandMessage(d, "Yesterday", "lost")
  assert.equal(r.conflict, null)
  assert.equal(get(r.draft, "lost"), "Estrela")
  assert.equal(r.draft.saidPlace, d.saidPlace)
  assert.match(get(r.draft, "time"), /Dec|Yesterday|·/)
  // a place said with a time is still a place
  const s = understandMessage(freshDraft(), "Yesterday in Jamor park", "lost")
  assert.match(get(s.draft, "lost"), /Jamor/i)
})
