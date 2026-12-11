"use client"

import Image from "next/image"
import Link from "next/link"
import { usePathname, useRouter } from "next/navigation"
import { Settings } from "lucide-react"
import { useEffect, useRef, useState } from "react"

import { cn } from "@/lib/utils"
import { field, petLabel, type LostDraft } from "@/lib/ai/story"
import { signOutDemo } from "@/lib/guide"
import { SEARCH, openSearch } from "@/lib/lost-search"
import { lostPathFor, petStatus, syncTestAccount } from "@/lib/pet-status"
import { toast } from "@/lib/toast"
import { setPhoneLook, usePhoneLook, type PhoneLook } from "@/lib/phone-mode"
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

/** Top bar on phones and tablets: the violet buddy wordmark (Figma 1984:34009), then Sign in and Create account for a
    guest, or the bell and the account avatar (profile, pets and settings live in its menu). */
export function AppHeader({ className, lead, ...props }: React.ComponentProps<"header"> & { lead?: React.ReactNode }) {
  return (
    <header
      className={cn("flex h-[62px] items-center justify-between px-[18px] pt-[18px] pb-1.5", className)}
      {...props}
    >
      {/* (phone, AI Mode: the round button that opens Clue's navigation, before the wordmark) */}
      {lead}
      <Link href="/" aria-label="buddy home" className={cn(lead && "mr-auto ml-3")}>
        <Image src="/assets/mobile/buddy-wordmark.svg" alt="buddy" width={101} height={32} priority className="look-fluffy" />
        {/* the glass look: the computer's glass wordmark */}
        <Image src="/assets/buddy-logo-glass.png" alt="buddy" width={92} height={30} unoptimized className="look-glass h-[30px] w-auto" />
      </Link>
      <div className="flex items-center gap-2">
        <SettingsMenu />
        <HeaderActions />
      </div>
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
        <Link href="/signin" className="flex h-[37px] items-center rounded-full px-2.5 text-[14px] font-bold tracking-[-0.46px] text-[#050133] hover:bg-tint xl:tracking-normal xl:text-navy xl:flex xl:h-[37px] xl:items-center xl:rounded-[12px] xl:px-[10px] xl:py-0 xl:hover:bg-d-glass">
          Sign in
        </Link>
      )}
      {path !== "/signup" && (
        <Link href="/signup" className="flex h-[37px] items-center rounded-[14px] bg-[#e7dffa] px-4 text-[14px] font-semibold tracking-[-0.55px] text-[#08082d] hover:bg-[#ddd0f8] xl:bg-white xl:font-bold xl:tracking-normal xl:text-navy xl:flex xl:h-[37px] xl:items-center xl:rounded-[12px] xl:px-[15px] xl:py-0 xl:shadow-none xl:hover:bg-[#ddd0f8]">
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

const LOOKS: { id: PhoneLook; name: string; note: string; src: string; w: number; h: number }[] = [
  { id: "fluffy", name: "Friendly", note: "Soft, with the furry Clue", src: "/assets/mobile/clue-hello.png", w: 44, h: 40 },
  { id: "glass", name: "Digital", note: "Glass, with the electronic Clue", src: "/assets/desktop/clue-welcome.png", w: 42, h: 42 },
]

/** Settings → Appearance: Friendly (the furry Clue) or Digital (the glass AI-Clue, the computer's style). Both work
    in AI Mode and Classic Mode; the look changes nothing about what the app does. */
export function AppearanceChoice() {
  const look = usePhoneLook()
  const ready = useHydrated()
  return (
    <div role="radiogroup" aria-label="Appearance" className="flex flex-col gap-2">
      <span className="text-[14px] leading-5 font-semibold text-[#514b7a]">Appearance</span>
      <div className="grid grid-cols-2 gap-2">
        {LOOKS.map((l) => (
          <button
            key={l.id}
            type="button"
            role="radio"
            aria-checked={ready && look === l.id}
            onClick={() => setPhoneLook(l.id)}
            className="flex cursor-pointer items-center gap-2.5 rounded-[14px] border border-[#ddcfef] bg-white p-2.5 text-left transition-colors outline-none hover:bg-[#f2edfa] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#765f9a] aria-checked:bg-[#e6daf8]"
          >
            <Image src={l.src} alt="" width={l.w} height={l.h} className="shrink-0" />
            <span className="flex min-w-0 flex-col">
              <b className="text-[14px] leading-5 text-d-title">{l.name}</b>
              <span className="text-[12px] leading-[16px] text-[#514b7a]">{l.note}</span>
            </span>
          </button>
        ))}
      </div>
    </div>
  )
}

/** Phone: Settings under the gear — Clue's look for the whole app (the furry Clue, or the glass AI-Clue with the
    computer's style). Two choices in the computer's style (lilac rim, the chosen one filled lilac). */
function SettingsMenu() {
  const { open, setOpen, ref } = useMenu()
  const look = usePhoneLook()
  const ready = useHydrated()
  // the page wears the chosen look (globals.css reads html[data-look])
  useEffect(() => {
    if (ready) document.documentElement.dataset.look = look
  }, [ready, look])
  return (
    <div ref={ref} className="relative md:hidden">
      <button
        type="button"
        aria-label="Settings"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
        className="grid size-10 cursor-pointer place-items-center rounded-full text-[#8176b8] transition-colors hover:bg-[#f2edfa] aria-expanded:bg-[#ece4fb]"
      >
        <Settings size={24} strokeWidth={1.6} aria-hidden />
      </button>
      {open && (
        <div role="dialog" aria-label="Settings" className={cn(panel, "gap-3 p-4")}>
          <b className="text-[16px] leading-6 text-[#050133]">Settings</b>
          <AppearanceChoice />
        </div>
      )}
    </div>
  )
}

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
        className="relative grid cursor-pointer place-items-center rounded-full transition-opacity hover:opacity-80 max-md:size-10"
      >
        {/* phone: the thin lilac bell of the Figma phone screens (1984:34017) */}
        <Image src="/assets/mobile/bell.svg" alt="" width={26} height={26} className="md:hidden" />
        <BellIcon className="max-md:hidden" />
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
