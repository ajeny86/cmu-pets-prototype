"use client"

/* A saved pet and its lost report: "At home", "lost report not published yet" or "Lost" (on the search map).
   The report is the usual lost report (one per draft_id); `fromPet` ties it to the pet it was started from. */

import { applyProfile, draftHasContent, field, freshDraft, type ProfilePet } from "@/lib/ai/story"
import { markReportChosen } from "@/lib/drafts"
import { SEARCH, openSearch } from "@/lib/lost-search"
import { understandMessage } from "@/lib/report/understand"
import { getState, initialState, uid, update, type BuddyState, type MyPet, type Profile } from "@/lib/store"

export type PetStatus =
  | { kind: "home" }
  | { kind: "draft"; id: string }
  | { kind: "lost"; id: string; since: number; newMatches: number }

export function petStatus(s: BuddyState, p: MyPet): PetStatus {
  const r = s.reports.find((x) => x.draft.fromPet === p.id && x.draft.submitted)
  if (r) {
    const d = s.draft.id === r.id ? s.draft : r.draft
    return { kind: "lost", id: r.id, since: d.search?.publishedAt ?? r.createdAt, newMatches: (d.search?.matches ?? []).filter((m) => m.status === "new").length }
  }
  const d = [s.draft, ...s.drafts].find((x) => x.fromPet === p.id && !x.submitted && draftHasContent(x))
  return d?.id ? { kind: "draft", id: d.id } : { kind: "home" }
}

/** "Mark as lost": opens this pet's unfinished lost report, or starts one filled in from the pet's profile.
    What the owner already said ("I lost Max in Alfama yesterday") fills in too; the profile only fills the rest.
    It opens on the usual report screen (Clue or the form), already filled in; publishing puts it on the search map. */
export function startLost(p: MyPet, message = "") {
  markReportChosen()
  update((st) => {
    const open = [st.draft, ...st.drafts].find((x) => x.fromPet === p.id && !x.submitted && draftHasContent(x))
    if (open) {
      st.draft = structuredClone(open)
      return
    }
    st.currentReport = null
    const said = message.trim() ? understandMessage(freshDraft(), message, null).draft : freshDraft()
    if (message.trim()) said.transcript = message.trim()
    const draft = applyProfile(said, p, st.profile?.phone || st.profile?.email || "", st.profile?.email || "").draft
    draft.fromPet = p.id
    draft.memberAsked = true
    st.draft = draft
    st.pending = null
  })
}

/** Where "my pet is lost" takes a signed-in owner for this pet: the search already running, or the usual
    report screen, filled in from the pet’s profile. */
export function lostPathFor(p: MyPet, message = "") {
  const st = petStatus(getState(), p)
  if (st.kind === "lost") {
    openSearch(st.id)
    return SEARCH.workspace
  }
  startLost(p, message)
  return "/lost-found/lost/report"
}

/** Which of the owner's saved pets a "lost" message is about. One pet → that pet; a name or kind of animal
    in the message picks among several; a name or animal that isn't one of theirs → "other" (a new report). */
export function petForMessage(s: BuddyState, message: string): { kind: "pet"; pet: MyPet } | { kind: "ask"; pets: MyPet[] } | { kind: "other" } {
  if (!s.profile || !s.pets.length) return { kind: "other" }
  const said = understandMessage(freshDraft(), message, null).draft
  const name = field(said, "name").v.trim().toLowerCase()
  const species = (field(said, "species").v || said.species || "").trim().toLowerCase()
  const text = ` ${message.toLowerCase()} `
  const byName = s.pets.find((p) => p.name && new RegExp(`[^\\p{L}]${p.name.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}[^\\p{L}]`, "u").test(text))
  if (byName) return { kind: "pet", pet: byName }
  if (name) return { kind: "other" }
  const same = species ? s.pets.filter((p) => p.species.toLowerCase().startsWith(species.slice(0, 3))) : s.pets
  if (!same.length) return { kind: "other" }
  return same.length === 1 ? { kind: "pet", pet: same[0] } : { kind: "ask", pets: same }
}

/* ---------- the test account (sign in with 1@1.com · password 1) ---------- */

/** Test owner "Alex Demo" from the imported Lisbon test set (owner demo-owner-001), with his picture.
    Unknown details (phone, chips, birthdays) stay empty. The set's own email is a placeholder; the login is 1@1.com. */
export const TEST_OWNER: Profile = { name: "Alex Demo", email: "1@1.com", phone: "", city: "Lisbon", photo: "/assets/demo-lisbon/owner-alex.jpg" }

/** The test owner's dachshund Max (demo-pet-max-001) — photo D01 of the set. */
export const TEST_PET: ProfilePet = {
  species: "Dog",
  name: "Max",
  photo: "/assets/demo-lisbon/max.jpg",
  breed: "Dachshund",
  colour: "Reddish brown",
  size: "Small",
  traits: "Long floppy ears, long body, short legs · brown eyes · short coat",
  city: "Lisbon",
  chip: "",
  home: "Saved in your profile · private",
}

/** …and his leopard gecko Pip (demo-pet-pip-001): lives at home, no report of any kind. */
export const TEST_PET_PIP: ProfilePet = {
  species: "Lizard",
  name: "Pip",
  photo: "/assets/demo-lisbon/pip.jpg",
  breed: "Leopard gecko",
  colour: "Yellow-tan with dark spots",
  size: "Small",
  traits: "Small spotted lizard · lives in a terrarium at home",
  city: "Lisbon",
  chip: "",
  home: "Saved in your profile · private",
}

/** The test account's starting set. With no server, each browser keeps its own data; so the first time 1@1.com is
    used on a device (or a device already signed in to it has an older set) everything is reset to this one set:
    Alex Demo with his picture, Max and Pip at home, no reports or drafts. Bump it to give every device a fresh start. */
export const TEST_SET = "alex-v1"

/** A device already signed in to the test account but on an older set (or none): brought to the same set. */
export function syncTestAccount() {
  const s = getState()
  if (s.profile?.email === TEST_OWNER.email && s.seeded !== TEST_SET) signInTestAccount()
}

/** Signs in to the test account: Alex Demo has one dog and one lizard. Signing in again adds nothing twice, and a pet
    already on this device with the same name and animal (an earlier "Max") becomes the test pet — its reports move with it. */
export function signInTestAccount() {
  update((s) => {
    // the first time on a device (any browser, any address): exactly the same starting set as everywhere else
    if (s.seeded !== TEST_SET) Object.assign(s, initialState(), { seeded: TEST_SET })
    s.profile = { ...TEST_OWNER }
    for (const pet of [TEST_PET, TEST_PET_PIP]) {
      const same = s.pets.filter((p) => p.photo === pet.photo || (p.name.trim().toLowerCase() === pet.name.toLowerCase() && p.species.toLowerCase() === pet.species.toLowerCase()))
      if (!same.length) {
        s.pets.push({ ...pet, id: uid() })
        continue
      }
      const keep = same.find((p) => p.photo === pet.photo) ?? same[0]
      const i = s.pets.indexOf(keep)
      // the set's details for an earlier pet of the same name; the test pet itself only gets what it lacks
      s.pets[i] = keep.photo === pet.photo ? { ...keep, size: keep.size || pet.size } : { ...pet, id: keep.id, chip: keep.chip || pet.chip }
      const drop = new Set(same.filter((p) => p !== keep).map((p) => p.id))
      if (!drop.size) continue
      for (const d of [s.draft, ...s.drafts, ...s.reports.map((r) => r.draft)]) if (d.fromPet && drop.has(d.fromPet)) d.fromPet = keep.id
      s.pets = s.pets.filter((p) => !drop.has(p.id))
    }
  })
}
