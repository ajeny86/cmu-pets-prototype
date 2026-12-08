"use client"

import Image from "next/image"
import Link from "next/link"
import { usePathname, useRouter } from "next/navigation"
import { useEffect, useRef, useState } from "react"

import { cn } from "@/lib/utils"
import { field, petLabel, type LostDraft } from "@/lib/ai/story"
import { signOutDemo } from "@/lib/guide"
import { SEARCH, openSearch } from "@/lib/lost-search"
import { lostPathFor, petStatus, syncTestAccount } from "@/lib/pet-status"
import { toast } from "@/lib/toast"
import { BellIcon } from "@/components/buddy/icons"
import { PetPhoto, speciesEmoji } from "@/components/buddy/kit"
import { useBuddy, useHydrated, type BuddyState } from "@/lib/store"

/** Round avatar button: periwinkle disc with the person glyph, white ring (prototype `.avatar`). */
export function AccountButton({ className, href = "/profile", ...props }: React.ComponentProps<"a"> & { href?: string }) {
  return (
    <Link
      href={href}
      aria-label="Profile"
      className={cn(
        "grid size-[38px] cursor-pointer place-items-center rounded-full bg-[#dfe5fa] shadow-[0_0_0_2px_#fff,0_4px_10px_rgb(16_40_139/0.15)] transition-opacity hover:opacity-80",
        className
      )}
      {...props}
    >
      <svg viewBox="0 0 24 24" width="26" height="26" aria-hidden="true">
        <circle cx="12" cy="9" r="3.6" fill="#f3f5ff" stroke="#10288b" strokeWidth="1.8" />
        <path d="M5.5 19.5c.8-3.2 3.4-5.2 6.5-5.2s5.7 2 6.5 5.2" fill="#f3f5ff" stroke="#10288b" strokeWidth="1.8" strokeLinecap="round" />
      </svg>
    </Link>
  )
}

/** Top bar on every screen: green buddy wordmark, notifications bell, account avatar. */
export function AppHeader({ className, ...props }: React.ComponentProps<"header">) {
  return (
    <header
      className={cn("flex h-[62px] items-center justify-between px-[18px] pt-[18px] pb-1.5", className)}
      {...props}
    >
      <Link href="/" aria-label="buddy home">
        <Image src="/assets/buddy-wordmark-green.svg" alt="buddy" width={101} height={32} priority />
      </Link>
      <HeaderActions />
    </header>
  )
}

/**
 * Guests: Sign in + Create account. Signed in: notifications + profile (spec: Header — registration).
 * The page you're on drops its own link: Sign in shows only Create account, Create account shows only Sign in.
 */
export function HeaderActions({ className }: { className?: string }) {
  const s = useBuddy()
  const ready = useHydrated()
  const path = usePathname()
  // signed in to the test account here before: the same starting set as on every other device
  useEffect(() => {
    if (ready) syncTestAccount()
  }, [ready])
  if (ready && s.profile)
    return (
      <div className={cn("flex items-center gap-3", className)}>
        <NotificationsMenu />
        <AccountMenu />
      </div>
    )
  return (
    <div className={cn("flex items-center gap-2", className)}>
      {path !== "/signin" && (
        <Link href="/signin" className="rounded-full px-2.5 py-2 text-[14px] font-bold text-navy hover:bg-tint xl:flex xl:h-[37px] xl:items-center xl:rounded-[12px] xl:px-[10px] xl:py-0 xl:hover:bg-d-glass">
          Sign in
        </Link>
      )}
      {path !== "/signup" && (
        <Link href="/signup" className="rounded-full bg-white px-3.5 py-2 text-[14px] font-bold text-navy shadow-[0_4px_12px_rgb(16_40_139/0.12)] hover:bg-tint xl:flex xl:h-[37px] xl:items-center xl:rounded-[12px] xl:px-[15px] xl:py-0 xl:shadow-[inset_0_0_0_1px_var(--d-line)] xl:hover:bg-[#ddd0f8] xl:hover:shadow-[inset_0_0_0_1.5px_#9162ce,0_3px_5px_rgb(117_81_189/0.15)]">
          Create account
        </Link>
      )}
    </div>
  )
}

/* ---------- menus in the header ---------- */

/** A small menu under a header button; closes on a click outside, Escape or choosing an item. */
function useMenu() {
  // open on the page it was opened on: going to another page closes it
  const path = usePathname()
  const [openOn, setOpenOn] = useState<string | null>(null)
  const open = openOn === path
  const setOpen = (v: boolean) => setOpenOn(v ? path : null)
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const away = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && setOpenOn(null)
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setOpenOn(null)
    document.addEventListener("mousedown", away)
    document.addEventListener("keydown", esc)
    return () => {
      document.removeEventListener("mousedown", away)
      document.removeEventListener("keydown", esc)
    }
  }, [open])
  return { open, setOpen, ref }
}

// phone: across the screen under the header; wider screens: under its button
const panel =
  "fixed top-[68px] right-3 left-3 z-50 flex flex-col rounded-[20px] bg-white p-2 shadow-[0_14px_36px_rgb(16_40_139/0.18)] sm:absolute sm:top-[calc(100%+10px)] sm:right-0 sm:left-auto sm:w-[320px]"
const item = "flex w-full cursor-pointer items-start gap-3 rounded-[14px] px-3 py-2.5 text-left text-[14px] text-navy hover:bg-tint"

/** Account: who is signed in, the profile, and Sign out. */
function AccountMenu() {
  const s = useBuddy()
  const router = useRouter()
  const { open, setOpen, ref } = useMenu()
  if (!s.profile) return null
  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        aria-label="Account menu"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
        className="grid size-[38px] cursor-pointer place-items-center overflow-hidden rounded-full bg-[#dfe5fa] shadow-[0_0_0_2px_#fff,0_4px_10px_rgb(16_40_139/0.15)] transition-opacity hover:opacity-80"
      >
        {s.profile.photo ? (
          // eslint-disable-next-line @next/next/no-img-element -- the owner's own picture
          <img src={s.profile.photo} alt="" className="size-full object-cover" />
        ) : (
          <svg viewBox="0 0 24 24" width="26" height="26" aria-hidden="true">
            <circle cx="12" cy="9" r="3.6" fill="#f3f5ff" stroke="#10288b" strokeWidth="1.8" />
            <path d="M5.5 19.5c.8-3.2 3.4-5.2 6.5-5.2s5.7 2 6.5 5.2" fill="#f3f5ff" stroke="#10288b" strokeWidth="1.8" strokeLinecap="round" />
          </svg>
        )}
      </button>
      {open && (
        <div role="menu" className={panel}>
          <div className="flex flex-col px-3 pt-1.5 pb-2">
            <b className="text-[15px] text-navy">{s.profile.name}</b>
            <span className="truncate text-[12.5px] text-muted-foreground">{s.profile.email}</span>
          </div>
          <Link role="menuitem" href="/profile" className={cn(item, "items-center")}>
            <span className="flex-1">My profile</span>
            <CountBadge n={noteCount(s)} />
          </Link>
          {/* each pet's own profile, under the owner's, with what's new for that pet */}
          {s.pets.map((p) => (
            <Link key={p.id} role="menuitem" href={`/pets/${p.id}`} className={cn(item, "items-center py-2 pl-6")}>
              <PetPhoto src={p.photo || null} emoji={speciesEmoji(p.species)} size={28} className="rounded-full" />
              <span className="flex min-w-0 flex-1 flex-col leading-tight">
                <span className="truncate font-semibold">{p.name}</span>
                <span className="truncate text-[11.5px] text-muted-foreground">{petStatus(s, p).kind === "home" ? p.breed || p.species : petStatus(s, p).kind === "lost" ? "Lost · on the map" : "Lost · not published"}</span>
              </span>
              <CountBadge n={noteCount(s, p.id)} />
            </Link>
          ))}
          <Link role="menuitem" href="/pets" className={item}>
            My pets
          </Link>
          <Link role="menuitem" href="/settings" className={item}>
            Settings
          </Link>
          <button
            role="menuitem"
            type="button"
            className={cn(item, "font-bold")}
            onClick={() => {
              setOpen(false)
              signOutDemo()
              toast("Signed out — your pets and reports stay on this device")
              router.push("/")
            }}
          >
            Sign out
          </button>
        </div>
      )}
    </div>
  )
}

/** `count`: how many things it stands for (6 new matches → 6); `pet`: the saved pet it's about, if any. */
type Note = { key: string; title: string; text: string; tone: "match" | "lost"; count: number; pet?: string; go: () => string }

/** What the bell shows: new potential matches in the owner's searches, and lost reports not published yet. */
export function notifications(s: BuddyState): Note[] {
  const notes: Note[] = []
  // each search once: the open copy is the freshest
  const searches = new Map<string, LostDraft>()
  for (const r of s.reports) if (r.draft.search) searches.set(r.id, r.draft)
  for (const d of s.drafts) if (d.id && d.search && !searches.has(d.id)) searches.set(d.id, d)
  if (s.draft.id && s.draft.search) searches.set(s.draft.id, s.draft)
  // one pet, one note: copies of the same pet's report count once — the published one, else the open one, else
  // the newest (two dogs found means 2, however many copies were started)
  const pets = new Map<string, [string, LostDraft]>()
  const rank = (id: string, d: LostDraft) => (d.submitted ? 3e13 : 0) + (id === s.draft.id ? 2e13 : 0) + (d.updatedAt ?? 0)
  for (const [id, d] of searches) {
    const name = (d.pet || field(d, "name").v).trim().toLowerCase()
    const sp = (field(d, "species").v || d.species || "").trim().toLowerCase()
    const who = d.fromPet || (name && sp ? `${name}|${sp}` : id)
    const had = pets.get(who)
    if (!had || rank(id, d) > rank(...had)) pets.set(who, [id, d])
  }
  const told = new Set<string>()
  for (const [who, [id, d]] of pets) {
    const fresh = (d.search?.matches ?? []).filter((m) => m.status === "new" && !m.viewed)
    if (!fresh.length) continue
    const n = petLabel(d)
    notes.push({
      key: `m-${id}`,
      tone: "match",
      count: fresh.length,
      pet: d.fromPet && s.pets.some((p) => p.id === d.fromPet) ? d.fromPet : undefined,
      title: `${fresh.length} new potential match${fresh.length > 1 ? "es" : ""} for ${n}`,
      text: fresh[0].card.title + (fresh[0].card.place ? ` · ${fresh[0].card.place}` : ""),
      go: () => (openSearch(id), SEARCH.workspace),
    })
    told.add(who)
  }
  for (const p of s.pets) {
    // a pet with new matches already has its note (its search says the report isn't published)
    if (petStatus(s, p).kind !== "draft" || told.has(p.id)) continue
    notes.push({
      key: `d-${p.id}`,
      tone: "lost",
      count: 1,
      pet: p.id,
      title: `${p.name}’s lost report isn’t published`,
      text: "Add where and when — then it goes on the search map.",
      go: () => lostPathFor(p),
    })
  }
  return notes
}

/** The number on the bell and next to "My profile" (everything), or next to one pet (its own). */
export const noteCount = (s: BuddyState, pet?: string) => notifications(s).reduce((n, x) => n + (pet === undefined || x.pet === pet ? x.count : 0), 0)

/** The small pink number used on the bell and in the menus. */
export function CountBadge({ n, className }: { n: number; className?: string }) {
  if (!n) return null
  return (
    <span className={cn("grid h-[18px] min-w-[18px] shrink-0 place-items-center rounded-full bg-pink px-1 text-[11px] leading-none font-extrabold text-white", className)}>
      {n > 99 ? "99+" : n}
    </span>
  )
}

/** The bell: a count of what needs the owner, and the list. */
function NotificationsMenu() {
  const s = useBuddy()
  const router = useRouter()
  const { open, setOpen, ref } = useMenu()
  const notes = notifications(s)
  const count = notes.reduce((n, x) => n + x.count, 0)
  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        aria-label={count ? `Notifications, ${count} new` : "Notifications"}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
        className="relative grid cursor-pointer place-items-center rounded-full transition-opacity hover:opacity-80"
      >
        <BellIcon />
        <CountBadge n={count} className="absolute -top-1.5 -right-2 shadow-[0_0_0_2px_#fff]" />
      </button>
      {open && (
        <div role="menu" className={panel}>
          <b className="px-3 pt-1.5 pb-1 text-[15px] text-navy">Notifications</b>
          {notes.length ? (
            notes.map((n) => (
              <button
                key={n.key}
                role="menuitem"
                type="button"
                className={item}
                onClick={() => {
                  setOpen(false)
                  router.push(n.go())
                }}
              >
                <span className={cn("mt-1.5 size-2.5 shrink-0 rounded-full", n.tone === "match" ? "bg-teal" : "bg-pink")} aria-hidden />
                <span className="flex min-w-0 flex-col gap-0.5">
                  <b className="text-[14px] leading-[18px]">{n.title}</b>
                  <span className="text-[12.5px] leading-4 text-muted-foreground">{n.text}</span>
                </span>
              </button>
            ))
          ) : (
            <p className="px-3 pb-2 text-[13px] text-muted-foreground">Nothing new. New potential matches for your lost pets show up here.</p>
          )}
        </div>
      )}
    </div>
  )
}
