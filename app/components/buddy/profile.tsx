"use client"

/* Owner profile (/profile) and pet profile (/pets/[id]) — the structure of the animal-hub wireframes
   (09 User Profile, 10–12 Pet Profile default / expanded / lost), in buddy's style: content straight on the page,
   thin lines between rows, no boxes inside boxes. Desktop: account menu on the left. Phone: a row of pills on top.
   Only real data from this device is shown — no invented vaccines, visits or bookings. */

import Link from "next/link"
import { usePathname, useRouter } from "next/navigation"
import { useEffect, useState } from "react"

import { ClosedSearches } from "@/components/buddy/closed-searches"
import { cn } from "@/lib/utils"
import { SERVICES } from "@/lib/demo-data"
import { SEARCH, clean, missingDate, openSearch, searchStatus } from "@/lib/lost-search"
import { cap, field, petLabel } from "@/lib/ai/story"
import { lostPathFor, petStatus, type PetStatus } from "@/lib/pet-status"
import { getState, update, useBuddy, useHydrated, type BuddyState, type MyPet } from "@/lib/store"
import { toast } from "@/lib/toast"
import { Clue } from "@/components/buddy/clue"
import { ClueDock } from "@/components/buddy/ai"
import { ClueCalm, DESK_GLASS_SECONDARY, DESK_LINK_XL, DeskPencil, deskBtn, SectionStatus, StatusTag } from "@/components/buddy/desktop"
import { ArrowRightIcon, PlusIcon, ProfileIcon, SettingsIcon } from "@/components/buddy/icons"
import { PetForm, ProfileForm } from "@/components/buddy/account"
import { PetPhoto, SectionTitle, speciesEmoji } from "@/components/buddy/kit"
import { careKind, careProducts, careServices, careTabs, chipMatters } from "@/lib/pet-care"
import { CountBadge, noteCount } from "@/components/buddy/app-header"
import { CompleteDialog, MarkLostDialog, MatchList, navyBtn, textBtn, whiteBtn } from "@/components/buddy/lost-search"
import { CloseSearchDialog } from "@/components/buddy/search-workspace"
import { BackLink, PageTitle } from "@/components/buddy/page-title"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"

const day = (t: number) => new Date(t).toLocaleDateString("en-GB", { day: "numeric", month: "short" })
const petLine = (p: MyPet) => [p.breed || p.species, p.colour].filter(Boolean).join(" · ")

/** computer: the small white status action beside a pet's tag (Figma 15 · My profile, 16 · Pet profile). */
const DESK_PILL = cn(
  "inline-flex h-7 shrink-0 cursor-pointer items-center rounded-full px-3 text-[12px] leading-[18px] font-bold",
  DESK_GLASS_SECONDARY
)

/** computer: "Needs your attention" — a navy heading, then each thing to do on its own peach plate (Figma 15, 16, S08). */
function DeskAttention({ rows }: { rows: Row[] }) {
  if (!rows.length) return null
  return (
    <section className="hidden flex-col gap-4 xl:flex" aria-label="Needs your attention">
      <h2 className="text-[24px] leading-[32px] font-bold text-d-title">Needs your attention</h2>
      <Rows peach rows={rows} show={rows.length} empty="" />
    </section>
  )
}

/** A pet's status as the shared semantic tag, and the one small action for it. */
function DeskPetStatus({ p, st, onFound }: { p: MyPet; st: PetStatus; onFound: () => void }) {
  const router = useRouter()
  return (
    <span className="flex flex-wrap items-center gap-2">
      {st.kind === "home" ? (
        <StatusTag status="home" compact>At home</StatusTag>
      ) : st.kind === "lost" ? (
        <StatusTag status="lost" compact>Lost</StatusTag>
      ) : (
        <StatusTag status="unpublished" compact>Lost · not published</StatusTag>
      )}
      {st.kind === "home" && (
        <button type="button" className={DESK_PILL} onClick={() => router.push(lostPathFor(p))}>
          Mark as lost
        </button>
      )}
      {st.kind === "lost" && (
        <button type="button" className={DESK_PILL} onClick={onFound}>
          Mark as found
        </button>
      )}
    </span>
  )
}

/* ---------- account menu ---------- */

function AccountNav({ s }: { s: BuddyState }) {
  const path = usePathname()
  // a phone: a row of pills on top. Tablet and computer: a menu on the left — My profile, the pets with their photos,
  // Add pet, then Reports & requests and Settings under a line
  const item = (href: string, on: boolean) =>
    cn(
      "flex shrink-0 items-center gap-2.5 whitespace-nowrap rounded-full px-3.5 py-2 text-[14px] font-semibold text-navy transition-colors hover:bg-tint md:gap-3 md:px-4 md:py-2.5 md:text-[16px] md:font-bold",
      // computer: text items line up at 52 px, the page you're on is a lilac pill
      "xl:h-12 xl:rounded-[24px] xl:pl-[52px] xl:hover:bg-[#f1ebfb]",
      on && "bg-navy text-white hover:bg-navy xl:bg-[#e5daf8] xl:text-navy xl:hover:bg-[#e5daf8]"
    )
  return (
    // a phone: no pills — My profile lists the pets and Add pet itself, and a pet's page has "‹ My profile" (not twice)
    <nav aria-label="Account" className={cn("max-md:hidden", "-mx-4 overflow-x-auto px-4 [scrollbar-width:none] md:sticky md:top-24 md:z-20 md:mx-0 md:self-start md:overflow-visible md:px-0")}>
      <ul className="flex w-max gap-1.5 *:shrink-0 md:w-auto md:flex-col md:gap-1">
        <li>
          <Link href="/profile" className={item("/profile", path === "/profile")} aria-current={path === "/profile" ? "page" : undefined}>
            <ProfileIcon size={22} className="hidden md:block xl:hidden" />
            <span className="md:flex-1">My profile</span>
            <CountBadge n={noteCount(s)} />
          </Link>
        </li>
        <li className="hidden px-4 pt-5 pb-1 text-[13px] font-bold tracking-wide text-sub uppercase md:block xl:px-0 xl:pt-3 xl:pb-2 xl:text-[12px] xl:leading-[18px] xl:font-normal xl:tracking-normal xl:text-[#686179]">My pets</li>
        {s.pets.map((p) => {
          const href = `/pets/${p.id}`
          const lost = petStatus(s, p).kind === "lost"
          return (
            <li key={p.id}>
              <Link href={href} className={cn(item(href, path === href), "xl:h-14 xl:rounded-[28px] xl:py-0 xl:pr-4 xl:pl-0")} aria-current={path === href ? "page" : undefined}>
                {/* phone: the pet's name only — its photo is already on the page under it (one photo, not two) */}
                <PetPhoto src={p.photo || null} emoji={speciesEmoji(p.species)} size={44} className="hidden rounded-full md:grid xl:hidden" />
                <PetPhoto src={p.photo || null} emoji={speciesEmoji(p.species)} size={40} className="hidden rounded-full xl:grid" />
                <span className="flex flex-col leading-tight xl:gap-0.5 xl:leading-6">
                  {p.name}
                  <span className={cn("hidden text-[13.5px] font-normal md:block xl:text-[14px] xl:leading-5 xl:text-[#686179]", path === href ? "text-white/80" : "text-sub")}>{p.breed || p.species}</span>
                </span>
                {lost && (
                  <Badge variant="lost" className="text-[10px]">
                    Lost
                  </Badge>
                )}
                <CountBadge n={noteCount(s, p.id)} className="md:ml-auto" />
              </Link>
            </li>
          )
        })}
        <li>
          <Link href="/pets" className={cn(item("/pets", false), "md:mt-2 md:w-fit md:bg-white/85 md:px-5 md:shadow-[0_4px_12px_rgb(16_40_139/0.07)] md:hover:bg-white xl:mt-1 xl:h-auto xl:bg-transparent xl:py-0 xl:pl-0 xl:shadow-none xl:hover:bg-transparent")}>
            <PlusIcon size={18} className="hidden md:block xl:hidden" />
            <span className="hidden size-10 place-items-center rounded-full bg-[#e5daf8] xl:grid" aria-hidden>
              <PlusIcon size={18} />
            </span>
            <span className="md:hidden">+ </span>Add pet
          </Link>
        </li>
        <li className="hidden md:mt-5 md:block md:border-t md:border-line md:pt-4 xl:mt-8 xl:border-t-0 xl:pt-0">
          <Link href="/pets" className={item("/pets", path === "/pets")}>
            Reports & requests
          </Link>
        </li>
        <li className="hidden md:block">
          <Link href="/settings" className={item("/settings", false)}>
            <SettingsIcon size={22} className="xl:hidden" />
            Settings
          </Link>
        </li>
        {/* tablet: Clue lives here, under the menu, in the free space on the left (computer: the fixed help launcher
            in the bottom right corner, Figma 1913:13201) */}
        <li className="hidden md:mt-8 md:block xl:hidden">
          <ClueDock inMenu />
        </li>
      </ul>
    </nav>
  )
}

function AccountLayout({ s, children, className }: { s: BuddyState; children: React.ReactNode; className?: string }) {
  return (
    <div className={cn("flex flex-col gap-5 pt-2 max-md:font-(family-name:--font-manrope)", className, " md:grid md:grid-cols-[220px_minmax(0,1fr)] md:gap-8 lg:grid-cols-[250px_minmax(0,1fr)] lg:gap-10 xl:grid-cols-[248px_minmax(0,1fr)] xl:gap-8")}>
      <AccountNav s={s} />
      <div className="flex min-w-0 flex-col gap-7 xl:gap-8">{children}</div>
    </div>
  )
}

/* ---------- rows: "what needs your attention", events ---------- */

type Row = {
  key: string
  tone: "magenta" | "navy" | "teal"
  title: string
  text: string
  action?: { label: string; href?: string; onClick?: () => void; edit?: boolean }
  /** a computer's own wording: the title, and the underlined link beside it ("Max’s microchip number · Add microchip") */
  desk?: { title: string; label: string; text?: string }
}

const DOT = { magenta: "bg-magenta", navy: "bg-navy", teal: "bg-teal" }

/** One row's action as a computer shows it inside the title: an underlined link, with the pencil when it edits. */
function InlineAction({ a, label = a.label }: { a: NonNullable<Row["action"]>; label?: string }) {
  const cls = cn("hidden", DESK_LINK_XL)
  const body = (
    <>
      {a.edit && <DeskPencil />}
      {label}
    </>
  )
  return a.href ? (
    <Link href={a.href} onClick={a.onClick} className={cls}>
      {body}
    </Link>
  ) : (
    <button type="button" onClick={a.onClick} className={cn(cls, "cursor-pointer")}>
      {body}
    </button>
  )
}

function Rows({ rows, empty, show = 3, peach }: { rows: Row[]; empty: React.ReactNode; show?: number; peach?: boolean }) {
  const [all, setAll] = useState(false)
  if (!rows.length) return <p className="text-sm text-muted-foreground max-md:text-[14px] max-md:leading-5 max-md:text-[#514b7a] xl:text-[17px] xl:leading-[26px] xl:text-d-secondary">{empty}</p>
  const list = all ? rows : rows.slice(0, show)
  return (
    <div className="flex flex-col">
      <ul className={cn("flex flex-col max-md:gap-5", peach && "xl:gap-4")}>
        {list.map((r) => (
          <li
            key={r.key}
            className={cn(
              "flex flex-col gap-2 border-b border-line py-3.5 first:pt-1 last:border-0 sm:flex-row sm:items-center sm:gap-4",
              // a phone (Figma M · 01): a plain list, no plates and no lines — the dot, the title and the line under it,
              // a small lilac pill on the right
              "max-md:flex-row max-md:items-center max-md:gap-4 max-md:border-0 max-md:p-0 max-md:first:pt-0",
              // computer: each thing to do on its own peach glass plate, with the document mark
              peach &&
                // (Figma Desktop / Profile / Microchip reminder: soft peach glass, dark text, an underlined link)
                "xl:gap-5 xl:rounded-[16px] xl:border xl:border-[rgb(230_184_143/0.48)] xl:bg-[rgb(255_230_209/0.64)] xl:bg-[linear-gradient(rgb(255_255_255/0.32),rgb(255_255_255/0.32))] xl:px-4 xl:py-3 xl:shadow-none xl:backdrop-blur-[11px] xl:first:pt-3 xl:last:border"
            )}
          >
            <span className={cn("mt-1.5 hidden size-2.5 shrink-0 self-start rounded-full sm:block", peach && "xl:hidden", DOT[r.tone])} aria-hidden />
            <span className="flex min-w-0 flex-1 flex-col gap-0.5 max-md:gap-1 xl:gap-1">
              <b className={cn("flex items-center gap-2 text-[15px] leading-5 text-navy max-md:font-bold max-md:text-[#0b1d66] md:text-[18px] md:leading-6", peach && "xl:flex-wrap xl:gap-x-4 xl:text-[20px] xl:leading-7")}>
                <span className={cn("size-2 shrink-0 rounded-full sm:hidden", DOT[r.tone])} aria-hidden />
                <span className={cn(peach && r.desk && "xl:hidden")}>{r.title}</span>
                {peach && r.desk && <span className="hidden xl:inline">{r.desk.title}</span>}
                {peach && r.action && <InlineAction a={r.action} label={r.desk?.label} />}
              </b>
              <span className={cn("text-[13px] leading-[18px] text-muted-foreground max-md:text-[12px] max-md:leading-4 max-md:text-[#514b7a] md:text-[15px] md:leading-[21px] md:text-sub", peach && "xl:text-[16px] xl:leading-6 xl:text-d-secondary")}>
                <span className={cn(peach && r.desk?.text && "xl:hidden")}>{r.text}</span>
                {peach && r.desk?.text && <span className="hidden xl:inline">{r.desk.text}</span>}
              </span>
            </span>
            {r.action &&
              (r.action.href ? (
                <Link href={r.action.href} onClick={r.action.onClick} className={cn(whiteBtn, "h-10 self-start px-4 text-[13.5px] sm:self-center md:h-11 md:px-6 md:text-[15px]", PHONE_LILAC, peach && "xl:hidden")}>
                  {r.action.label}
                </Link>
              ) : (
                <Button variant="outline" size="sm" className={cn("self-start sm:self-center", PHONE_LILAC, peach && "xl:hidden")} onClick={r.action.onClick}>
                  {r.action.label}
                </Button>
              ))}
          </li>
        ))}
      </ul>
      {rows.length > show && (
        <button type="button" className={cn(textBtn, "self-start pt-1")} onClick={() => setAll((v) => !v)} aria-expanded={all}>
          {all ? "Show less" : `+ ${rows.length - show} more`}
        </button>
      )}
    </div>
  )
}

/** What needs the owner's attention, from what is really on this device. */
export function attention(s: BuddyState, pets: MyPet[], router: ReturnType<typeof useRouter>): Row[] {
  const rows: Row[] = []
  for (const p of pets) {
    const st = petStatus(s, p)
    if (st.kind === "lost" && st.newMatches > 0)
      rows.push({
        key: `m-${p.id}`,
        tone: "magenta",
        title: `${st.newMatches} potential match${st.newMatches > 1 ? "es" : ""} for ${p.name}`,
        text: "Found or spotted animals that look like your pet — check them in the search workspace.",
        action: { label: "Review", href: SEARCH.workspace, onClick: () => openSearch(st.id) },
      })
    if (st.kind === "draft")
      rows.push({
        key: `d-${p.id}`,
        tone: "magenta",
        title: `${p.name}’s lost report isn’t published`,
        text: "Add when and where, and it goes on the search map.",
        action: { label: "Continue", onClick: () => router.push(lostPathFor(p)), edit: true },
      })
    if (!p.chip.trim() && chipMatters(p.species))
      rows.push({ key: `c-${p.id}`, tone: "navy", title: `Add ${p.name}’s microchip number`, text: "It helps vets and shelters find you if your pet gets lost.", action: { label: "Add chip", href: `/pets/${p.id}?edit=1`, edit: true }, desk: { title: `${p.name}’s microchip number`, label: "Add microchip", text: `Helps vets and shelters contact you if ${p.name} gets lost.` } })
    if (!p.photo)
      rows.push({ key: `p-${p.id}`, tone: "navy", title: `Add a photo of ${p.name}`, text: "A photo makes a lost report much easier to recognise.", action: { label: "Add photo", href: `/pets/${p.id}?edit=1`, edit: true } })
  }
  return rows
}

/* ---------- owner profile ---------- */

/** Section titles on a computer: 26/36 bold, near-black (15 My profile). */
/** Phone: the secondary button (Figma 2079:22656) — a white pill with a soft shadow, no border, 15/600 navy */
const PHONE_SECONDARY = "max-md:h-12 max-md:rounded-[24px] max-md:border-0 max-md:bg-white max-md:px-6 max-md:text-[15px] max-md:font-semibold max-md:text-[#0b1d66] max-md:shadow-[0_4px_6px_rgb(16_40_139/0.07)] max-md:hover:bg-[#f8f7ff]"
/** Phone: the lost pet's band as the search page's lilac plate (no pink block), its title and small buttons */
const PHONE_BAND = "max-md:rounded-[18px] max-md:bg-[#e5daf8] max-md:shadow-[0_10px_14px_rgb(16_40_139/0.1)]"
const PHONE_BAND_TITLE = "max-md:text-[18px] max-md:font-semibold max-md:tracking-[-0.44px] max-md:text-[#050133]"
const PHONE_NAVY = "max-md:inline-flex max-md:h-9 max-md:self-start max-md:rounded-[12px] max-md:bg-[#0b1d66] max-md:px-4 max-md:text-[13px] max-md:font-semibold max-md:text-white max-md:shadow-none max-md:hover:bg-[#10288b]"
/** Phone (Figma M · 01–02): white plates, Manrope type, navy and grey-violet text. */
const PHONE_H2 = "[&>h2]:max-md:text-[18px] [&>h2]:max-md:leading-6 [&>h2]:max-md:font-semibold [&>h2]:max-md:tracking-[-0.44px] [&>h2]:max-md:text-[#050133]"
const PHONE_PLATE = "max-md:rounded-[18px] max-md:bg-white max-md:shadow-[0_10px_14px_rgb(16_40_139/0.1)]"
/** Phone (Figma M · 16): the small action on the lilac glass — a white pill, 14 bold near-black */
const PHONE_WHITE_SMALL = "max-md:h-[37px] max-md:rounded-[14px] max-md:border-0 max-md:bg-white max-md:px-4 max-md:text-[14px] max-md:font-bold max-md:text-[#050133] max-md:shadow-none max-md:hover:bg-[#f8f7ff]"
/** Phone (Figma M · 01): the small action beside a thing to do — a lilac pill, 14 bold near-black */
const PHONE_LILAC = "max-md:h-[37px] max-md:shrink-0 max-md:self-center max-md:rounded-[14px] max-md:border-0 max-md:bg-[#e7dffa] max-md:px-4 max-md:text-[14px] max-md:font-bold max-md:text-[#050133] max-md:shadow-none max-md:hover:bg-[#ddd2f7]"
const DESK_H2 = "[&>h2]:md:text-[30px] [&>h2]:md:leading-[36px] [&>h2]:xl:text-[24px] [&>h2]:xl:leading-[32px] [&>h2]:xl:font-bold [&>h2]:xl:tracking-normal [&>h2]:xl:text-d-title"

/** The pets' plates take Home's topic tints in turn. */
const PLATE = ["bg-topic-navy", "bg-topic-pink", "bg-topic-green", "bg-topic-lilac"]
/** On a computer they're glass plates, mint and lilac in turn (Desktop · redis, 15 My profile). */
const PLATE_DESK = ["xl:bg-[#dcf0e5]", "xl:bg-[#e9e5fd]"]

function Avatar({ name, photo }: { name: string; photo?: string }) {
  const initials = name.split(/\s+/).map((w) => w[0]).filter(Boolean).slice(0, 2).join("").toUpperCase()
  if (photo)
    // eslint-disable-next-line @next/next/no-img-element -- the owner's own picture, any size
    return <img src={photo} alt="" className="size-[72px] shrink-0 rounded-full object-cover shadow-[0_0_0_3px_#fff] md:size-28 md:shadow-[0_0_0_4px_#fff,0_10px_24px_rgb(16_40_139/0.14)] lg:size-[136px] xl:size-28" />
  return (
    <span className="grid size-[72px] shrink-0 place-items-center rounded-full bg-[#dfe5fa] text-2xl font-extrabold text-navy shadow-[0_0_0_3px_#fff] md:size-28 md:text-4xl lg:size-[136px] xl:size-28" aria-hidden>
      {initials || "?"}
    </span>
  )
}

/** Clue's "Edit my profile" while this page is already open: the page opens its form. */
function useEditRequest(path: string, open: () => void) {
  useEffect(() => {
    const on = (e: Event) => {
      if ((e as CustomEvent<string>).detail === path) open()
    }
    window.addEventListener("buddy:edit", on)
    return () => window.removeEventListener("buddy:edit", on)
  })
}

/** /profile. With petsOnly — the My pets tab on a phone (Figma M · 01, 2079:947 calm / 2079:14686 a pet lost) — the
    same plates and lists without the person on top, Sign out or the docked Clue; "+ Add pet" opens the form here. */
export function OwnerProfile({ petsOnly = false }: { petsOnly?: boolean }) {
  const s = useBuddy()
  const router = useRouter()
  const todoAll = attention(s, s.pets, router)
  const hydrated = useHydrated()
  // ?edit (Clue's "Edit my profile") opens the form straight away
  const [editing, setEditing] = useState(() => typeof window !== "undefined" && new URLSearchParams(window.location.search).has("edit"))
  useEditRequest("/profile?edit", () => setEditing(true))
  const [found, setFound] = useState(false)
  const [adding, setAdding] = useState(false)
  if (!hydrated) return null
  if (!s.profile && petsOnly) return null
  if (!s.profile)
    return (
      <div className="flex flex-col items-center gap-4 pt-6 text-center">
        <Clue state="empty" width={140} className="xl:hidden" />
        <ClueCalm width={180} className="hidden xl:block" />
        <PageTitle title="Profile">You’re browsing as a guest.</PageTitle>
        <div className="flex flex-wrap justify-center gap-2">
          <Link href="/signin" className={whiteBtn}>
            Sign in
          </Link>
          <Link href="/signup" className={navyBtn}>
            Create account
          </Link>
        </div>
      </div>
    )
  const me = s.profile
  const events: Row[] = s.requests.map((r) => ({
    key: r.id,
    tone: "teal",
    title: r.title,
    text: `${r.kind === "visit" ? "Visit request" : "Booking request"} · sent ${day(r.at)} · waiting for an answer`,
  }))
  const body = (
    <>
      {!petsOnly && (
        <>
      {/* a phone: calm — the photo, the name, the details. Tablet and computer: on the soft lilac banner of Home */}
      <header className="flex flex-col gap-4 sm:flex-row sm:items-center md:rounded-[36px] md:bg-[#efedfc] md:bg-[url(/assets/home/hero-bg.webp)] md:bg-cover md:bg-center md:px-8 md:py-8 md:shadow-[0_12px_32px_rgb(16_40_139/0.06)] lg:px-10 lg:py-9 xl:rounded-[24px] xl:border xl:border-white/70 xl:bg-[#e3e8f9] xl:bg-[linear-gradient(110deg,rgb(255_255_255/0.7),rgb(255_255_255/0.15))] xl:p-8 xl:shadow-[0_16px_40px_rgb(16_40_139/0.06)]">
        <div className="flex items-center gap-4 md:gap-7">
          <Avatar name={me.name} photo={me.photo} />
          <div className="flex min-w-0 flex-col gap-1 md:gap-1.5">
            <div className="flex flex-wrap items-center gap-x-5 gap-y-1">
              <h1 className="text-h1 leading-tight max-md:text-[20px] max-md:leading-7 max-md:font-bold max-md:tracking-[-0.44px] max-md:text-[#050133] md:text-[34px] md:leading-[38px] md:tracking-[-1px] lg:text-[46px] lg:leading-[50px] lg:tracking-[-1.4px] xl:text-[36px] xl:leading-[44px] xl:font-bold xl:tracking-normal xl:text-[#10288b]">{me.name}</h1>
              {/* computer: "Edit profile" sits right after the name, an underlined link with the pencil */}
              <button
                type="button"
                onClick={() => setEditing((v) => !v)}
                aria-expanded={editing}
                className={cn("hidden", DESK_LINK_XL)}
              >
                <DeskPencil />
                {editing ? "Close" : "Edit profile"}
              </button>
            </div>
            <span className="text-sm break-all text-navy max-md:text-[14px] max-md:text-[#0b1d66] md:text-[17px] md:font-bold xl:leading-[26px] xl:font-normal xl:text-d-secondary">{me.email}</span>
            <span className="text-sm text-muted-foreground max-md:text-[14px] max-md:text-[#514b7a] md:text-[16px] md:text-sub xl:text-[17px] xl:leading-[26px] xl:text-d-secondary">{[me.phone, me.city].filter(Boolean).join(" · ") || "No phone or city yet"}</span>
          </div>
        </div>
        <Button variant="outline" size="sm" className={cn("self-start sm:ml-auto sm:self-center", PHONE_SECONDARY, "md:h-12 md:gap-2 md:self-start md:bg-white md:px-6 md:text-[16px] xl:hidden")} onClick={() => setEditing((v) => !v)} aria-expanded={editing}>
          {/* eslint-disable-next-line @next/next/no-img-element -- small static icon */}
          <img src="/assets/edit.svg" alt="" width={18} height={18} className="hidden md:block" />
          {editing ? "Close" : "Edit profile"}
        </Button>
      </header>
      {editing && (
        <ProfileForm
          key={me.email}
          initial={me}
          cta="Save changes"
          submit={(p) => {
            update((st) => void (st.profile = p))
            setEditing(false)
            toast("Profile saved")
          }}
        />
      )}

      {/* computer: what needs doing comes first, above the pets (Figma 15 · My profile) */}
      <DeskAttention rows={todoAll} />
        </>
      )}

      <section className="flex flex-col gap-3 md:gap-5 xl:gap-6">
        <SectionTitle
          className={cn(DESK_H2, PHONE_H2)}
          action={
            petsOnly ? (
              !adding && (
                <button type="button" onClick={() => setAdding(true)} className={cn(textBtn, "text-[14px] font-bold text-[#0b1d66]")}>
                  + Add pet
                </button>
              )
            ) : (
              <Link href="/pets" className={cn(textBtn, "max-md:text-[14px] max-md:font-bold max-md:text-[#0b1d66] md:flex md:items-center md:gap-1.5 md:text-[16px] xl:hidden")}>
                <PlusIcon size={18} className="hidden md:block" />
                <span className="md:hidden">+ </span>Add pet
              </Link>
            )
          }
        >
          My pets
        </SectionTitle>
        {adding && (
          <PetForm
            onCancel={() => setAdding(false)}
            onSave={(p) => {
              update((st) => void st.pets.push({ ...p, city: p.city || st.profile?.city || "" }))
              setAdding(false)
              toast(`${p.name} saved`)
            }}
          />
        )}
        {!s.pets.length ? (
          <p className="text-sm text-muted-foreground">
            No pets yet. <Link href="/pets" className="font-bold text-navy underline">Add your pet</Link> — then one tap marks it as lost.
          </p>
        ) : (
          // one tinted plate per pet, in the topic colours of Home: small tiles on a phone (as on its Home), big ones from
          // a tablet up — the photo, the name, what it is and "View profile"
          <ul className="grid grid-cols-2 gap-2.5 max-md:grid-cols-1 max-md:gap-4 md:gap-5 xl:gap-6">
            {s.pets.map((p, i) => {
              const st = petStatus(s, p)
              const alerts = attention(s, [p], router).length
              return (
                <li key={p.id} className="relative">
                  {/* the whole plate opens the profile (the name's link is stretched over it); the status and its small
                      action sit above the name in the plate's own flow, on top of that link — never over the name */}
                  <div
                    className={cn(
                      "group relative flex h-full min-h-[70px] items-center gap-2.5 rounded-[20px] p-2.5 shadow-[0_6px_16px_rgb(16_40_139/0.07),inset_0_1px_0_rgb(255_255_255/0.65)] transition-[transform,box-shadow] duration-150 hover:-translate-y-px md:flex-col md:items-start md:gap-4 md:rounded-[28px] md:p-4 lg:flex-row lg:items-center lg:gap-5 lg:p-5 xl:min-h-[192px] xl:items-start xl:gap-4 xl:rounded-[24px] xl:border xl:border-white/70 xl:bg-[linear-gradient(120deg,rgb(255_255_255/0.6),rgb(255_255_255/0.1))] xl:p-6 xl:shadow-[0_12px_32px_rgb(16_40_139/0.06)]",
                      PLATE[i % PLATE.length],
                      PLATE_DESK[i % PLATE_DESK.length],
                      // a phone (Figma M · 02 · "Which pet is missing?"): a long white plate — the photo, the name and
                      // breed, a navy round arrow on the right
                      "max-md:min-h-[112px] max-md:gap-4 max-md:px-5 max-md:py-[18px] max-md:hover:translate-y-0",
                      PHONE_PLATE,
                      // a lost pet (Figma M · 01): a dark outline, and its search lines under the photo
                      st.kind !== "home" && "max-md:flex-wrap max-md:gap-y-3.5 max-md:border max-md:border-[#300121]"
                    )}
                  >
                    <span className="relative shrink-0">
                      <PetPhoto src={p.photo || null} emoji={speciesEmoji(p.species)} size={76} className="rounded-[14px] md:hidden" />
                      <PetPhoto src={p.photo || null} emoji={speciesEmoji(p.species)} size={128} className="hidden rounded-[22px] md:grid lg:size-[140px]! xl:hidden" />
                      <PetPhoto src={p.photo || null} emoji={speciesEmoji(p.species)} size={80} className="hidden rounded-[16px] xl:grid" />
                      {st.kind === "lost" && (
                        <Badge variant="lost" className="absolute -bottom-1.5 left-1/2 -translate-x-1/2 text-[10px] max-md:hidden md:text-[11px] xl:hidden">
                          Lost
                        </Badge>
                      )}
                    </span>
                    <span className="flex min-w-0 flex-col gap-0.5 max-md:flex-1 max-md:gap-2 md:gap-1.5">
                      <span className="relative z-10 hidden pb-1 xl:block">
                        <DeskPetStatus p={p} st={st} onFound={() => {
                          if (st.kind !== "home") openSearch(st.id)
                          setFound(true)
                        }} />
                      </span>
                      <b className="truncate text-[14.5px] leading-[18px] font-extrabold tracking-[-0.3px] text-navy max-md:flex max-md:items-center max-md:gap-2 max-md:text-[16px] max-md:leading-5 max-md:font-bold max-md:tracking-[-0.48px] max-md:text-[#101036] md:text-[26px] md:leading-[30px] md:tracking-[-0.6px] xl:flex xl:items-center xl:gap-3 xl:text-[24px] xl:leading-[32px] xl:font-bold xl:tracking-normal xl:text-d-title">
                        <Link href={`/pets/${p.id}`} className="truncate outline-none after:absolute after:inset-0 after:rounded-[inherit] focus-visible:after:shadow-[0_0_0_3px_#765f9a]">
                          {p.name}
                        </Link>
                        {/* a phone: the pink Lost tag beside the name (Figma M · 01) */}
                        {st.kind !== "home" && (
                          <span className="flex h-6 shrink-0 items-center rounded-[8px] border border-[#300121] bg-[#d741a6] px-[9px] text-[12px] leading-[18px] font-semibold tracking-normal text-white md:hidden">
                            Lost
                          </span>
                        )}
                        {/* computer: this pet has something in "Needs your attention" — the design system's shared
                            exclamation indicator (Section completion's "!") on a soft lilac round */}
                        {alerts > 0 && (
                          <span className="hidden size-7 place-items-center rounded-full bg-[#f2e3fd] xl:grid" title={`${alerts} thing${alerts > 1 ? "s" : ""} need${alerts > 1 ? "" : "s"} your attention`}>
                            <SectionStatus done={false} size={20} />
                          </span>
                        )}
                      </b>
                      <span className="truncate text-[11.5px] leading-[15px] text-sub max-md:text-[14px] max-md:leading-5 max-md:tracking-[-0.47px] max-md:text-[#514b7a] md:hidden">{p.breed || p.species}</span>
                      <span className="hidden text-[15px] leading-[21px] text-sub md:block xl:text-[16px] xl:leading-6 xl:text-d-secondary">{petLine(p)}</span>
                      {/* computer: a quiet grey link, Label 16/24 SemiBold (the plate itself is the way in) */}
                      <span className="hidden items-center gap-1.5 pt-1 text-[16px] font-bold text-navy group-hover:underline md:flex xl:pt-2 xl:text-[16px] xl:leading-6 xl:font-semibold xl:text-d-secondary xl:underline xl:underline-offset-[3px] xl:group-hover:text-navy">
                        View profile <ArrowRightIcon size={18} className="xl:hidden" />
                      </span>
                    </span>
                    <span className="ml-auto grid size-[42px] shrink-0 place-items-center rounded-full bg-[#101036] text-white shadow-[0_6px_7px_rgb(16_40_139/0.3)] md:hidden" aria-hidden>
                      <ArrowRightIcon size={18} />
                    </span>
                    {st.kind !== "home" && <PhoneLostLines s={s} st={st} />}
                  </div>
                </li>
              )
            })}
          </ul>
        )}
        {/* computer: "Add pet" under the plates — a lilac round "+" and the words */}
        <Link href="/pets" className="hidden w-fit items-center gap-3 text-[16px] font-bold text-navy hover:text-[#8052c1] xl:flex">
          <span className="grid size-10 place-items-center rounded-full bg-[#e5daf8]" aria-hidden>
            <PlusIcon size={18} />
          </span>
          Add pet
        </Link>
      </section>

      <CompleteDialog open={found} onClose={() => setFound(false)} />

      <section className="flex flex-col gap-2 max-md:gap-6 md:gap-3 xl:hidden">
        {/* computer: the section status before the heading — lilac ! and a lilac heading while something needs doing,
            a green check when it's all done (Figma 1588:6275) */}
        <SectionTitle className={cn(DESK_H2, PHONE_H2, "[&>h2]:xl:flex [&>h2]:xl:items-center [&>h2]:xl:gap-2.5", todoAll.length > 0 && "[&>h2]:xl:text-[#a133e5]")}>
          <SectionStatus done={!todoAll.length} className="hidden xl:block" />
          What needs your attention
        </SectionTitle>
        <Rows peach rows={todoAll} empty="All good — nothing needs your attention right now." />
      </section>

      {/* computer: Upcoming as a plain section like the others above (no white frame), with the way to Services & Care */}
      <section className="flex flex-col gap-2 max-md:gap-6 md:gap-3 xl:gap-4">
        <SectionTitle className={cn(DESK_H2, PHONE_H2)}>Upcoming</SectionTitle>
        <Rows
          rows={events}
          empty={
            <>
              No bookings yet. Visits and services you request in{" "}
              <Link href="/services" className="font-bold text-navy underline max-md:font-semibold max-md:text-[#0b1d66] xl:font-normal xl:text-inherit xl:no-underline">
                Services & Care
              </Link>{" "}
              show up here.
            </>
          }
        />
        <Link href="/services" className={cn(whiteBtn, "hidden h-12 w-[180px] rounded-[12px] text-[16px] font-bold xl:flex")}>
          Services & Care
        </Link>
      </section>

      {!petsOnly && (
        <>
      <Button
        variant="outline"
        className={cn("mb-24 self-start", PHONE_SECONDARY, "md:mb-28 md:h-12 md:px-6 md:text-[16px]")}
        onClick={() => {
          update((st) => void (st.profile = null))
          toast("Signed out — your pets and reports stay on this device")
          router.push("/")
        }}
      >
        Sign out
      </Button>
      {/* a phone: Clue pinned in the corner, always in view (tablet and computer: under the menu on the left) */}
      <div className="md:hidden xl:block">
        <ClueDock />
      </div>
        </>
      )}
    </>
  )
  return petsOnly ? <div className="flex flex-col gap-10 md:hidden">{body}</div> : <AccountLayout s={s}>{body}</AccountLayout>
}

/* ---------- pet profile ---------- */

type Tab = ReturnType<typeof careTabs>[number]

/** A lost pet's report: the open one, a saved draft or a published report. */
function reportOf(s: BuddyState, id: string) {
  return s.draft.id === id ? s.draft : (s.drafts.find((x) => x.id === id) ?? s.reports.find((r) => r.id === id)?.draft)
}

/** Phone, My pets (Figma M · 01, 2079:14686): under a lost pet's photo — where and when it was last seen, then
    "Ongoing search" with the new sightings as a blue tag (or that the report isn't published yet). */
function PhoneLostLines({ s, st }: { s: BuddyState; st: Exclude<PetStatus, { kind: "home" }> }) {
  const d = reportOf(s, st.id)
  if (!d) return null
  const where = [clean(field(d, "city").v), clean(field(d, "lost").v)].filter(Boolean).join(" · ")
  const when = missingDate(d)
  const fresh = (d.search?.matches ?? []).filter((m) => m.status === "new").length
  return (
    <span className="flex w-full flex-col gap-2.5 text-[12.2px] leading-[normal] text-[#514b7a] md:hidden">
      {(where || when) && (
        <span className="flex flex-col">
          {where && <span>Last seen {where}</span>}
          {when && <span>Missing since {when}</span>}
        </span>
      )}
      <span className="flex flex-wrap items-center gap-2">
        {st.kind === "lost" ? "Ongoing search" : "Report not published yet"}
        {st.kind === "lost" && fresh > 0 && (
          <span className="flex h-6 items-center rounded-[8px] border border-[#10288b] bg-[#a4b6ff] px-[9px] text-[12px] leading-[18px] font-semibold whitespace-nowrap text-[#101036]">
            {fresh} new sighting{fresh > 1 ? "s" : ""}
          </span>
        )}
      </span>
    </span>
  )
}

/** The alarm: a lost pet's state in the Lost tag's colour, so it can't be missed, with the one thing to do next. */
function StatusBand({ p, st, children }: { p: MyPet; st: PetStatus; children?: React.ReactNode }) {
  const router = useRouter()
  const [closing, setClosing] = useState(false)
  const [cancel, setCancel] = useState(false)
  if (st.kind === "home") return null
  if (st.kind === "draft")
    return (
      <section
        className={cn("flex flex-col gap-3 rounded-[22px] bg-pink p-4 text-navy", PHONE_BAND, "md:p-5 xl:gap-4 xl:rounded-[24px] xl:border xl:border-white/70 xl:bg-[#d6def8] xl:bg-[linear-gradient(144deg,rgb(255_255_255/0.85)_13%,rgb(255_255_255/0.35)_51%,rgb(255_255_255/0.2)_87%)] xl:p-6 xl:shadow-[0_12px_16px_rgb(117_97_206/0.12)]")}
        aria-live="polite"
      >
        {/* a phone: the words on the left, the black round arrow on the right (as the search plate below) */}
        <div className="flex flex-col gap-3 max-md:flex-row max-md:items-center max-md:gap-4 xl:gap-4">
          <span className="flex min-w-0 flex-1 flex-col gap-3 max-md:gap-1.5 xl:gap-4">
            <b className={cn("text-[19px] leading-6 font-extrabold", PHONE_BAND_TITLE, "xl:text-[24px] xl:leading-[32px] xl:font-bold")}>Continue and publish {p.name}’s report?</b>
            <p className="text-[14px] leading-5 max-md:text-[13.5px] max-md:text-[#514b7a]">
              Most of it is already filled in from {p.name}’s profile. Clue only asks what’s missing — where and when — then the report goes on the search map.
            </p>
          </span>
          <button
            type="button"
            aria-label="Continue the report"
            onClick={() => router.push(lostPathFor(p))}
            className="grid size-10 shrink-0 cursor-pointer place-items-center rounded-full bg-[#101036] text-white shadow-[0_6px_7px_rgb(16_40_139/0.3)] outline-none hover:bg-[#1c1c55] focus-visible:shadow-[0_0_0_3px_#765f9a] md:hidden"
          >
            <ArrowRightIcon size={16} />
          </button>
        </div>
        <Button
          className={cn("self-start", PHONE_NAVY, "max-md:hidden")}
          onClick={() => {
            router.push(lostPathFor(p))
          }}
        >
          Continue the report
        </Button>
      </section>
    )
  return (
    // computer (D · S08): a lilac-blue glass panel instead of the pink band; the date goes into the line under the title
    <section
      className={cn("flex flex-col gap-3 rounded-[22px] bg-pink p-4 text-navy", PHONE_BAND, "md:p-5 xl:gap-4 xl:rounded-[24px] xl:border xl:border-white/70 xl:bg-[#d6def8] xl:bg-[linear-gradient(144deg,rgb(255_255_255/0.85)_13%,rgb(255_255_255/0.35)_51%,rgb(255_255_255/0.2)_87%)] xl:p-6 xl:shadow-[0_12px_16px_rgb(117_97_206/0.12)]")}
      aria-live="polite"
    >
      <span className="self-start rounded-full bg-white px-2.5 py-0.5 text-[12px] font-bold text-pink-ink max-md:px-0 max-md:py-0 max-md:font-semibold max-md:text-[#8120bd] xl:hidden">On the search map since {day(st.since)}</span>
      <b className={cn("text-[19px] leading-6 font-extrabold", PHONE_BAND_TITLE, "xl:text-[24px] xl:leading-[32px] xl:font-bold")}>
        {st.newMatches ? `${st.newMatches} new potential match${st.newMatches > 1 ? "es" : ""} for ${p.name}` : `We’re looking for ${p.name}`}
      </b>
      <p className="text-[14px] leading-5 max-md:text-[13.5px] max-md:text-[#514b7a] xl:text-[17px] xl:leading-[26px] xl:text-d-secondary">
        <span className="hidden xl:inline">On the search map since {day(st.since)}. </span>
        {st.newMatches ? "Check them below or on the map." : "Every new found and spotted report is compared with yours."}
      </p>
      <div className="flex flex-col gap-2 max-md:flex-row max-md:flex-wrap sm:flex-row xl:gap-4">
        <Link href={SEARCH.workspace} onClick={() => openSearch(st.id)} className={cn(navyBtn, deskBtn.primary, PHONE_NAVY, "xl:min-w-[200px] xl:px-6")}>
          Open the search & map
        </Link>
        <Button
          variant="green"
          // a phone: the bright lilac of "My pet is found" on the search page
          className="max-md:h-9 max-md:rounded-[12px] max-md:bg-[#b08be4] max-md:px-4 max-md:text-[13px] max-md:font-semibold max-md:text-[#0b1d66] max-md:shadow-[0_4px_8px_rgb(129_32_189/0.25)] max-md:hover:bg-[#a37ad9] xl:h-12 xl:min-w-[178px] xl:rounded-[14px] xl:bg-[#178244] xl:px-6 xl:text-[16px] xl:font-bold xl:hover:bg-[#126b37] xl:focus-visible:shadow-[inset_0_0_0_3px_#765f9a]"
          onClick={() => {
            openSearch(st.id)
            setClosing(true)
          }}
        >
          {p.name} is back home
        </Button>
        {/* computer (S08): stop the search without a reunion — the same "Delete this report?" check as the workspace */}
        <button
          type="button"
          className={cn("hidden", deskBtn.secondary, "xl:inline-flex xl:min-w-[166px] xl:px-5")}
          onClick={() => {
            openSearch(st.id)
            setCancel(true)
          }}
        >
          Cancel lost status
        </button>
      </div>
      {children}
      <CompleteDialog open={closing} onClose={() => setClosing(false)} />
      <CloseSearchDialog open={cancel} onClose={() => setCancel(false)} />
    </section>
  )
}

/** The lost pet's potential matches, best first, right on its profile — the same rows as in the search. */
function PetMatches({ p, st, inBand }: { p: MyPet; st: Exclude<PetStatus, { kind: "home" }>; inBand?: boolean }) {
  const s = useBuddy()
  // the match rows act on the open report: open this pet's one
  useEffect(() => {
    if (getState().draft.id !== st.id) openSearch(st.id)
  }, [st.id])
  const rep = s.draft.id === st.id ? s.draft : (s.drafts.find((x) => x.id === st.id) ?? s.reports.find((r) => r.id === st.id)?.draft)
  const all = (rep?.search?.matches ?? []).filter((m) => m.status !== "dismissed").sort((a, b) => a.rank - b.rank)
  const show = all.slice(0, 3)
  return (
    <section className={cn("flex flex-col gap-2", inBand && "mt-2 gap-3")}>
      <div className="flex items-baseline justify-between gap-3">
        <SectionTitle className={inBand ? "[&>h2]:text-[18px] [&>h2]:leading-[26px] [&>h2]:font-bold [&>h2]:tracking-normal [&>h2]:text-[#10288b]" : cn(DESK_H2, PHONE_H2)}>Potential matches</SectionTitle>
        {all.length > 0 && (
          <Link href={SEARCH.workspace} onClick={() => openSearch(st.id)} className={cn(textBtn, "max-md:text-[13px] max-md:font-semibold max-md:text-[#0b1d66]")}>
            {all.length > show.length ? `All ${all.length} on the map →` : "See on the map →"}
          </Link>
        )}
      </div>
      {show.length ? (
        <MatchList matches={show} />
      ) : (
        <p className={cn("text-sm leading-5 text-muted-foreground max-md:text-[14px] max-md:text-[#101036]", inBand && "text-[16px] leading-[26px] text-[#514b7a]")}>
          {st.kind === "draft"
            ? `Animals found or spotted that could be ${p.name} show up here once the report has where and when.`
            : `No potential matches yet. We’ll show them here as soon as someone reports an animal like ${p.name}.`}
        </p>
      )}
    </section>
  )
}

/** Phone, a lost pet: one plate to the search page — how many potential matches there are, or that there are none yet
    and the search page has the steps to take. The whole plate is the way there (a navy round arrow on the right). */
function PhoneSearchPlate({ p, st }: { p: MyPet; st: Exclude<PetStatus, { kind: "home" }> }) {
  const s = useBuddy()
  const rep = s.draft.id === st.id ? s.draft : (s.drafts.find((x) => x.id === st.id) ?? s.reports.find((r) => r.id === st.id)?.draft)
  const n = (rep?.search?.matches ?? []).filter((m) => m.status !== "dismissed").length
  return (
    <Link
      href={SEARCH.workspace}
      onClick={() => openSearch(st.id)}
      // bright, so it can't be missed: the AI matches violet (as its filter chip), white words, a white round button with a navy arrow
      className="flex min-h-[106px] items-center gap-4 rounded-[18px] bg-[linear-gradient(135deg,#a133e5,#8120bd)] px-5 py-4 shadow-[0_10px_18px_rgb(129_32_189/0.35)] outline-none transition-[filter] hover:brightness-110 focus-visible:shadow-[0_0_0_3px_#765f9a] md:hidden"
    >
      <span className="flex min-w-0 flex-1 flex-col gap-1.5">
        <b className="text-[16px] leading-5 font-bold tracking-[-0.48px] text-white">
          {n ? `${n} potential match${n > 1 ? "es" : ""} for ${p.name}` : `No matches for ${p.name} yet`}
        </b>
        <span className="text-[14px] leading-5 tracking-[-0.3px] text-white/90">
          {n
            ? `Found or spotted animals that look like ${p.name}. Compare them on your search page.`
            : `Your search page has a list of things to do that help ${p.name} get home.`}
        </span>
        <span className="text-[13px] font-semibold text-white underline underline-offset-2">Open your search</span>
      </span>
      <span className="grid size-10 shrink-0 place-items-center rounded-full bg-white text-[#0b1d66] shadow-[0_6px_7px_rgb(16_40_139/0.2)]" aria-hidden>
        <ArrowRightIcon size={16} />
      </span>
    </Link>
  )
}

function TabBody({ tab, p }: { tab: Tab; p: MyPet }) {
  // nothing recorded yet: one bold line saying so, and the way to do something about it
  // (computer: a plain grey line, then the way as an underlined link)
  const empty = (title: string, href: string, link: string, note?: string) => (
    <div className="flex flex-col gap-1.5 max-md:gap-2.5 md:gap-2 xl:gap-5">
      <b className="text-[16px] leading-[22px] text-navy max-md:text-[12px] max-md:leading-4 max-md:font-normal max-md:text-[#514b7a] md:text-[20px] md:leading-[26px] xl:text-[17px] xl:font-normal xl:text-d-secondary">{title}</b>
      {note && <span className="text-[13.5px] leading-[19px] text-sub max-md:text-[14px] max-md:text-[#514b7a] md:text-[15.5px] md:leading-[22px] xl:-mt-3 xl:text-[16px] xl:leading-6 xl:text-d-secondary">{note}</span>}
      <Link href={href} className="flex w-fit items-center gap-1.5 text-[14.5px] font-bold text-navy hover:underline max-md:text-[14.5px] max-md:text-[#0b1d66] md:text-[17px] xl:leading-[26px] xl:underline xl:underline-offset-[3px] xl:hover:text-[#8052c1]">
        {link}
        <ArrowRightIcon size={18} className="xl:hidden" />
      </Link>
    </div>
  )
  if (tab === "Vaccinations")
    return empty(`No vaccinations recorded for ${p.name} yet.`, `/services/${SERVICES.find((x) => x.topic === "Vaccinations")?.id ?? ""}`, "Find a vet for vaccinations")
  if (tab === "Health")
    return empty(
      `No health records for ${p.name} yet.`,
      `/services/${SERVICES.find((x) => x.topic === "Vet visit")?.id ?? ""}`,
      careKind(p.species) === "other" ? "Book a vet for exotic pets" : "Book a vet visit",
      p.traits ? `What we know: ${p.traits}` : undefined
    )
  const items =
    tab === "Products"
      ? careProducts(p.species).map((x) => ({ id: x.id, href: `/shop/${x.id}`, icon: x.emoji, title: x.title, meta: `${x.cat} · ${x.size} · ${x.price}` }))
      : careServices(p.species).map((x) => ({ id: x.id, href: `/services/${x.id}`, icon: "✚", title: x.title, meta: `${x.topic} · ${x.meta}` }))
  return (
    <ul className="flex flex-col">
      {items.map((x) => (
        <li key={x.id} className="border-b border-line last:border-0 max-md:border-0">
          <Link href={x.href} className="flex items-center gap-3 py-3 hover:opacity-80">
            <span className="grid size-10 shrink-0 place-items-center rounded-full bg-tint text-lg" aria-hidden>
              {x.icon}
            </span>
            <span className="flex min-w-0 flex-1 flex-col">
              <b className="text-[14.5px] text-navy max-md:text-[15px] max-md:font-semibold max-md:text-[#101036] md:text-[17px] xl:text-[16px] xl:leading-6 xl:font-semibold xl:text-d-title">{x.title}</b>
              <span className="truncate text-[12.5px] text-muted-foreground max-md:text-[13px] max-md:text-[#514b7a] md:text-[14.5px] xl:text-[14px] xl:leading-5 xl:text-[#686179]">{x.meta}</span>
            </span>
            <span className="text-navy" aria-hidden>
              →
            </span>
          </Link>
        </li>
      ))}
    </ul>
  )
}

/* ---------- My pets on a computer (Figma D · 19 · My pets · Guest · Saved on this device, 1694:8611) ---------- */

/** Computer only, for an account (a guest is sent to create one): the page title, the pets as mint and lilac glass
    plates with their status tag and its small action, and the reports. Phones and tablets keep MyPets. */
export function DeskMyPets() {
  const s = useBuddy()
  const hydrated = useHydrated()
  const [adding, setAdding] = useState(false)
  const [found, setFound] = useState(false)
  const reports = s.reports.length + s.foundReports.length
  // for an account only: a guest is sent to create one (GuestToSignUp)
  if (!hydrated || !s.profile) return null
  return (
    <div className="hidden flex-col gap-10 xl:flex">
      <PageTitle title="My pets">Your pets, reports and reminders — saved on this device.</PageTitle>

      <section className="flex flex-col gap-5">
        <div className="flex items-center justify-between">
          <h2 className="text-[26px] leading-[36px] font-bold text-[#10288b]">Pets</h2>
          {!adding && (
            <button type="button" onClick={() => setAdding(true)} className="flex cursor-pointer items-center gap-3 text-[16px] font-bold text-[#10288b] hover:text-[#8052c1]">
              <span className="grid size-10 place-items-center rounded-full bg-[#e5daf8]" aria-hidden>
                <PlusIcon size={18} />
              </span>
              Add pet
            </button>
          )}
        </div>
        {adding && (
          <PetForm
            onCancel={() => setAdding(false)}
            onSave={(p) => {
              update((st) => void st.pets.push({ ...p, city: p.city || st.profile?.city || "" }))
              setAdding(false)
              toast(`${p.name} saved`)
            }}
          />
        )}
        {!s.pets.length ? (
          <p className="rounded-[20px] bg-[#f8f5fe] px-6 py-5 text-[16px] leading-6 text-[#514b7a]">No pets yet. Add your pet — then one tap marks it as lost.</p>
        ) : (
          <ul className="grid grid-cols-2 gap-6">
            {s.pets.map((p, i) => {
              const st = petStatus(s, p)
              return (
                <li key={p.id} className="relative">
                  <Link
                    href={`/pets/${p.id}`}
                    className={cn(
                      "group flex h-full min-h-[192px] flex-col gap-5 rounded-[24px] border border-white/70 bg-[linear-gradient(120deg,rgb(255_255_255/0.6),rgb(255_255_255/0.1))] p-6 shadow-[0_12px_32px_rgb(16_40_139/0.06)] transition-[transform,box-shadow] duration-150 hover:-translate-y-px",
                      i % 2 ? "bg-[#e9e5fd]" : "bg-[#dcf0e5]"
                    )}
                  >
                    <span className="flex items-start gap-5">
                      <PetPhoto src={p.photo || null} emoji={speciesEmoji(p.species)} size={112} className="shrink-0 rounded-[18px]" />
                      <span className="flex min-w-0 flex-col gap-1 pt-9">
                        <b className="truncate text-[24px] leading-[32px] font-bold text-d-title">{p.name}</b>
                        <span className="text-[16px] leading-[24px] text-[#514b7a]">{[p.species, p.breed].filter(Boolean).join(" · ")}</span>
                        {p.colour && <span className="text-[16px] leading-[24px] text-[#514b7a]">{p.colour}</span>}
                      </span>
                    </span>
                    {/* "View profile" under the photo, as in Figma */}
                    <span className="text-[17px] font-bold text-[#10288b] underline decoration-1 underline-offset-4 group-hover:text-[#8052c1]">View profile</span>
                  </Link>
                  {/* the status tag and its small action above the name, outside the card's link */}
                  <span className="absolute top-6 left-[160px]">
                    <DeskPetStatus p={p} st={st} onFound={() => {
                      if (st.kind !== "home") openSearch(st.id)
                      setFound(true)
                    }} />
                  </span>
                  {/* taking a pet off this device: quiet, in the plate's bottom right corner */}
                  <button
                    type="button"
                    className="absolute right-6 bottom-6 cursor-pointer text-[15px] leading-6 font-semibold text-[#6b637f] underline decoration-[rgb(107_99_127/0.55)] decoration-1 underline-offset-4 hover:text-[#7556c8] hover:decoration-[#7556c8]"
                    onClick={() => confirm(`Remove ${p.name}?`) && update((st) => void (st.pets = st.pets.filter((x) => x.id !== p.id)))}
                  >
                    Remove
                  </button>
                </li>
              )
            })}
          </ul>
        )}
      </section>
      <CompleteDialog open={found} onClose={() => setFound(false)} />

      <section className="flex flex-col gap-5">
        <h2 className="text-[26px] leading-[36px] font-bold text-[#10288b]">Reports</h2>
        {!reports ? (
          <div className="flex flex-col gap-1 rounded-[20px] bg-[#f8f5fe] px-6 py-5">
            <b className="text-[19px] leading-[28px] font-bold text-[#10288b]">No reports yet</b>
            <span className="text-[16px] leading-6 text-[#514b7a]">Lost or found reports you create will appear here.</span>
          </div>
        ) : (
          <ul className="grid grid-cols-2 gap-4">
            {s.reports.map((r) => (
              <li key={r.id}>
                <Link
                  href={SEARCH.workspace}
                  onClick={() => openSearch(r.id)}
                  className="flex items-center gap-4 rounded-[20px] bg-[#f8f5fe] p-4 transition-colors hover:bg-[#f1edfc]"
                >
                  <PetPhoto src={r.draft.lostPhoto} emoji={speciesEmoji(r.draft.species)} size={64} className="shrink-0 rounded-[14px]" />
                  <span className="flex min-w-0 flex-col gap-1">
                    <StatusTag status="lost" compact>Lost</StatusTag>
                    <b className="truncate text-[18px] leading-[26px] font-bold text-[#10288b]">{cap(petLabel(r.draft))}</b>
                    <span className="truncate text-[14px] leading-5 text-[#514b7a]">{[searchStatus(r.draft), field(r.draft, "city").v, new Date(r.createdAt).toLocaleDateString("en-GB")].filter(Boolean).join(" · ")}</span>
                  </span>
                </Link>
              </li>
            ))}
            {s.foundReports.map((r) => (
              <li key={r.id}>
                <Link
                  href={r.now === "seen" ? "/lost-found/found/sighting-map" : "/lost-found/found/share"}
                  onClick={() => update((st) => void (st.currentFound = r.id))}
                  className="flex items-center gap-4 rounded-[20px] bg-[#f8f5fe] p-4 transition-colors hover:bg-[#f1edfc]"
                >
                  <PetPhoto src={r.photo} emoji={speciesEmoji(r.reading?.kind)} size={64} className="shrink-0 rounded-[14px]" />
                  <span className="flex min-w-0 flex-col gap-1">
                    {r.now === "seen" ? <StatusTag status="spotted" compact>Spotted</StatusTag> : <StatusTag status="found" compact>Found</StatusTag>}
                    <b className="truncate text-[18px] leading-[26px] font-bold text-[#10288b]">{r.animal || "Animal"}</b>
                    <span className="truncate text-[14px] leading-5 text-[#514b7a]">{[r.spot, new Date(r.createdAt).toLocaleDateString("en-GB")].filter(Boolean).join(" · ")}</span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
      <ClosedSearches />
    </div>
  )
}

export function PetProfile({ id }: { id: string }) {
  const s = useBuddy()
  const router = useRouter()
  const hydrated = useHydrated()
  const [editing, setEditing] = useState(() => typeof window !== "undefined" && new URLSearchParams(window.location.search).has("edit"))
  useEditRequest(`/pets/${id}?edit`, () => setEditing(true))
  const [tab, setTab] = useState<Tab>("Vaccinations")
  const [found, setFound] = useState(false)
  const [asking, setAsking] = useState(false)
  // computer (Figma 16): the facts open from "View full details" in the overview
  const [details, setDetails] = useState(false)
  if (!hydrated) return null
  const p = s.pets.find((x) => x.id === id)
  if (!p)
    return (
      <div className="flex flex-col gap-4 pt-2">
        <BackLink href="/profile">My profile</BackLink>
        <PageTitle title="Pet not found">This pet isn’t saved on this device.</PageTitle>
        <Link href="/pets" className={cn(navyBtn, "self-start")}>
          My pets
        </Link>
      </div>
    )
  const st = petStatus(s, p)
  const lost = st.kind !== "home"
  const tabs: readonly Tab[] = careTabs(p.species)
  const shown = tabs.includes(tab) ? tab : tabs[0]
  // the facts of the mockup (Figma M · 16: Animal, Colour, Size, Microchip, Home area, Features)
  const facts: [string, string][] = [
    ["Animal", p.species],
    ["Colour", p.colour],
    ["Size", p.size ?? ""],
    ["Microchip", p.chip || (chipMatters(p.species) ? "Not recorded" : "")],
    ["Home area", p.city],
    ["Features", p.traits],
  ]
  const shownFacts = facts.filter(([, v]) => v)
  const todo = attention(s, [p], router)
  // Mark as lost asks first ("Is Max lost?"), then opens the report filled in from the profile
  const markLost = () => setAsking(true)
  const chip = p.chip.trim() || (chipMatters(p.species) ? "Not added" : "")
  // computer: one white plate — the tabs as pills, the lilac one is open
  const care = (
    <section className="flex flex-col gap-3 max-md:gap-7 xl:gap-4">
      <div role="tablist" aria-label={`${p.name}’s care`} className="-mx-4 flex gap-1 overflow-x-auto px-4 [scrollbar-width:none] max-md:gap-3 md:mx-0 md:px-0 xl:gap-3">
        {tabs.map((t) => (
          <button
            key={t}
            type="button"
            role="tab"
            aria-selected={shown === t}
            onClick={() => setTab(t)}
            className={cn(
              "h-9 shrink-0 cursor-pointer rounded-full px-4 text-[14px] font-semibold text-navy transition-colors hover:bg-tint max-md:h-8 max-md:bg-[#f7f4fc] max-md:px-5 max-md:text-[12px] max-md:text-[#0b1d66] max-md:hover:bg-[#efe9fa] md:h-11 md:px-5 md:text-[16px] md:font-bold xl:min-w-[120px] xl:px-7 xl:hover:bg-[#f1ebfb]",
              shown === t && "bg-navy text-white hover:bg-navy max-md:bg-[#0b1d66] max-md:text-[14px] max-md:text-white max-md:hover:bg-[#0b1d66] xl:bg-[#e5daf8] xl:text-navy xl:hover:bg-[#e5daf8]"
            )}
          >
            {t}
          </button>
        ))}
      </div>
      <div role="tabpanel" aria-label={shown}>
        <TabBody tab={shown} p={p} />
      </div>
    </section>
  )
  const about = !editing && (
        // (computer: a plain section, no white frame: grey labels beside the facts)
        <section className={cn("relative flex flex-col gap-2 rounded-[24px] bg-[#efedfc] px-5 py-4 shadow-[0_12px_32px_rgb(16_40_139/0.06)] max-md:gap-3 max-md:py-[17px] max-md:pr-12 max-md:pl-4", PHONE_PLATE, "md:gap-3 md:rounded-[28px] md:px-7 md:py-6 xl:gap-4 xl:rounded-none xl:bg-transparent xl:p-0 xl:shadow-none")}>
          <SectionTitle className={cn(DESK_H2, PHONE_H2, "max-md:sr-only")}>About {p.name}</SectionTitle>
          {/* a phone (Figma M · 16): the pencil in the corner edits the profile */}
          <button
            type="button"
            onClick={() => setEditing(true)}
            aria-label={`Edit ${p.name}’s profile`}
            className="absolute top-3.5 right-3.5 grid size-8 cursor-pointer place-items-center rounded-full outline-none hover:bg-[#f2edfa] focus-visible:shadow-[0_0_0_3px_#765f9a] md:hidden"
          >
            {/* eslint-disable-next-line @next/next/no-img-element -- small static icon */}
            <img src="/assets/edit.svg" alt="" width={20} height={20} />
          </button>
          <dl className="grid grid-cols-[104px_minmax(0,1fr)] gap-x-4 gap-y-2 text-[14.5px] leading-[20px] max-md:grid-cols-[109px_minmax(0,1fr)] max-md:gap-y-2 max-md:text-[14px] max-md:leading-5 md:grid-cols-[150px_minmax(0,1fr)] md:gap-y-3 md:text-[17px] md:leading-[24px] xl:grid-cols-[144px_minmax(0,1fr)] xl:gap-x-6 xl:gap-y-4 xl:text-[16px] xl:leading-6">
            {shownFacts.map(([k, v]) => (
              <div key={k} className="contents">
                <dt className="font-bold text-navy max-md:text-[14px] max-md:text-[#0b1d66] xl:text-[16px] xl:font-normal xl:text-[#686179]">{k}</dt>
                <dd className={cn(v === "Not recorded" ? "text-muted-foreground" : "text-sub", "max-md:text-[14px] max-md:text-[#0b1d66] xl:text-d-title")}>{v}</dd>
              </div>
            ))}
          </dl>
        </section>
      )
  return (
    <AccountLayout s={s}>
      <BackLink href="/profile" className="max-md:text-[#514b7a] xl:text-[17px] xl:leading-[26px] xl:text-navy xl:underline xl:underline-offset-[3px] xl:hover:text-[#8052c1]">
        My profile
      </BackLink>
      {/* the photo, then (beside it from a tablet up) the status, the name and what to do. Lost: a smaller photo next to
          the name, so the alarm below is on the first screen of a phone */}
      {/* a phone (Figma M · 16): the name and breed in one line with Mark as lost on the right — Mark as found while the
          pet is lost (it asks first) — then the whole photo; editing is the pencil on the facts below */}
      <div className="-mt-1 flex flex-col gap-[13px] md:hidden">
        <div className="flex items-center gap-3">
          <h1 className="shrink-0 text-[18px] leading-6 font-semibold tracking-[-0.44px] text-[#050133]">{p.name}</h1>
          <span className="min-w-0 flex-1 truncate text-[13.8px] text-[#514b7a]">{[p.breed || p.species, p.size].filter(Boolean).join(" · ")}</span>
          <button
            type="button"
            onClick={() => {
              if (st.kind === "home") return markLost()
              openSearch(st.id)
              setFound(true)
            }}
            className="h-[37px] shrink-0 cursor-pointer rounded-[14px] bg-[#101036] px-[18px] text-[15px] font-semibold text-white shadow-[0_6px_7px_rgb(16_40_139/0.3)] outline-none hover:bg-[#1c1c55] focus-visible:shadow-[0_0_0_3px_#765f9a]"
          >
            {lost ? "Mark as found" : "Mark as lost"}
          </button>
        </div>
        {p.photo ? (
          // the whole photo in its own shape, never cropped (a long dachshund or gecko stays whole)
          // eslint-disable-next-line @next/next/no-img-element -- local photos, often data: URLs from the camera
          <img src={p.photo} alt="" className="h-auto max-h-[420px] w-auto max-w-full self-start rounded-[24px]" />
        ) : (
          <PetPhoto emoji={speciesEmoji(p.species)} size={223} className="w-full! rounded-[24px]" />
        )}
      </div>
      <header
        className={cn(
          "-mt-3 flex gap-5 lg:flex-row lg:items-center lg:gap-10",
          lost ? "flex-row items-center gap-4" : "flex-col",
          // a phone shows its own top above (Figma M · 16), lost or not
          "max-md:hidden",
          // computer: a mint glass plate (Desktop / Pet profile / Overview glass), lost or not (D · 16, S08)
          "xl:mt-0 xl:gap-7 xl:rounded-[24px] xl:border xl:border-white/70 xl:bg-[linear-gradient(150deg,rgb(255_255_255/0.85)_13%,rgb(255_255_255/0.35)_51%,rgb(255_255_255/0.2)_87%)] xl:p-7 xl:shadow-[0_12px_16px_rgb(117_97_206/0.12)]",
          "xl:bg-[#cdeadb]"
        )}
      >
        {lost ? (
          // a phone: Edit profile sits under the photo, the name and status beside it
          <div className="flex shrink-0 flex-col gap-3 self-start xl:self-center">
            {p.photo ? (
              // eslint-disable-next-line @next/next/no-img-element -- local photos, often data: URLs from the camera
              <img src={p.photo} alt="" className="h-auto w-[140px] shrink-0 rounded-[20px] md:w-[240px] md:rounded-[24px] xl:h-[212px] xl:w-[300px] xl:rounded-[20px] xl:object-cover" />
            ) : (
              <PetPhoto emoji={speciesEmoji(p.species)} size={112} className="shrink-0 rounded-[20px] xl:h-[212px]! xl:w-[300px]!" />
            )}
            <Button variant="outline" className={cn(PHONE_SECONDARY, "max-md:w-full max-md:px-3 md:hidden")} onClick={() => setEditing((v) => !v)} aria-expanded={editing}>
              {editing ? "Close" : "Edit profile"}
            </Button>
          </div>
        ) : p.photo ? (
          // the whole photo in its own shape: a long gecko or dachshund isn't cut to a square
          // eslint-disable-next-line @next/next/no-img-element -- local photos, often data: URLs from the camera
          <img
            src={p.photo}
            alt=""
            className="h-auto max-h-[420px] w-full max-w-[480px] shrink-0 rounded-[24px] object-contain max-md:rounded-[18px] max-md:shadow-[0_10px_14px_rgb(16_40_139/0.1)] object-left shadow-[0_12px_28px_rgb(16_40_139/0.12)] md:rounded-[28px] lg:w-[360px] xl:h-[212px] xl:max-h-none xl:w-[300px] xl:rounded-[20px] xl:object-cover xl:object-center xl:shadow-none"
          />
        ) : (
          <PetPhoto emoji={speciesEmoji(p.species)} size={200} className="aspect-square h-auto! w-full! max-w-[320px] rounded-[24px] lg:w-[220px]! xl:aspect-[300/212] xl:w-[300px]! xl:rounded-[20px]" />
        )}
        <div className="flex min-w-0 flex-1 flex-col gap-4 md:gap-5 xl:gap-3">
          <div className="flex flex-col items-start gap-1.5 md:gap-2 xl:gap-3">
            {/* a phone: no main button on the page — "Mark as lost" is a small white pill beside the status */}
            <span className="flex flex-wrap items-center gap-x-2 gap-y-1.5 xl:hidden">
              <Badge variant={lost ? "lost" : "other"} className="text-xs md:h-7 md:px-3 md:text-[14px]">
                {st.kind === "lost" ? "Lost" : st.kind === "draft" ? "Lost · not published" : "At home"}
              </Badge>
              {/* lost (published or not): the way back to "At home" right beside the tag — it asks first */}
              <button
                type="button"
                onClick={() => {
                  if (st.kind === "home") return markLost()
                  openSearch(st.id)
                  setFound(true)
                }}
                className="inline-flex h-8 cursor-pointer items-center rounded-[12px] border border-[#dfd9fc] bg-white px-3.5 text-[13px] font-semibold whitespace-nowrap text-[#0b1d66] outline-none hover:bg-[#f8f7ff] focus-visible:shadow-[0_0_0_3px_#765f9a] md:hidden"
              >
                {lost ? "Mark as found" : "Mark as lost"}
              </button>
            </span>
            {/* computer: the semantic tag and its small action (Mark as lost / Mark as found) */}
            <span className="hidden xl:block">
              <DeskPetStatus p={p} st={st} onFound={() => {
                if (st.kind !== "home") openSearch(st.id)
                setFound(true)
              }} />
            </span>
            <div className="flex flex-wrap items-center gap-x-4">
              <h1 className="text-h1 leading-tight max-md:text-[20px] max-md:leading-7 max-md:font-bold max-md:tracking-[-0.44px] max-md:text-[#050133] md:text-[46px] md:leading-[50px] md:tracking-[-1.4px] lg:text-[56px] lg:leading-[60px] lg:tracking-[-1.8px] xl:text-[36px] xl:leading-[44px] xl:font-bold xl:tracking-normal xl:text-[#10288b]">{p.name}</h1>
              {/* computer: "Edit profile" right after the name */}
              <button
                type="button"
                onClick={() => setEditing((v) => !v)}
                aria-expanded={editing}
                className={cn("hidden", DESK_LINK_XL)}
              >
                <DeskPencil />
                {editing ? "Close" : "Edit profile"}
              </button>
            </div>
            <span className="text-sm text-sub max-md:text-[14px] max-md:text-[#514b7a] md:text-[18px] md:leading-6 xl:text-[17px] xl:leading-[26px] xl:text-d-secondary">{[p.breed || p.species, p.size].filter(Boolean).join(" · ")}</span>
            {/* computer: the microchip right in the overview — the number once it's saved (the reminder then goes away) */}
            {chip && (
              <span className="hidden gap-3 text-[16px] leading-[26px] xl:flex">
                <b className="font-bold text-[#10288b]">Microchip</b>
                <span className={p.chip.trim() ? "text-d-title" : "text-d-secondary"}>{chip}</span>
              </span>
            )}
            {!editing && (
              <button
                type="button"
                aria-expanded={details}
                onClick={() => {
                  setDetails(!details)
                  if (!details) requestAnimationFrame(() => document.getElementById("pet-details")?.scrollIntoView({ behavior: "smooth", block: "start" }))
                }}
                className="hidden cursor-pointer self-start text-[16px] leading-[26px] font-bold text-[#10288b] underline underline-offset-4 hover:text-[#8052c1] xl:block"
              >
                {details ? "Hide full details" : "View full details"}
              </button>
            )}
          </div>
          <div className={cn("flex flex-wrap gap-2.5 max-md:gap-2 md:gap-3 xl:hidden", lost && "max-md:hidden")}>
            {!lost && (
              <Button className="max-md:hidden md:h-12 md:px-7 md:text-[16px] xl:w-[176px] xl:rounded-[12px] xl:font-bold" onClick={markLost}>
                Mark as lost
              </Button>
            )}
            <Button variant="outline" className={cn("gap-2 bg-white", PHONE_SECONDARY, lost && "max-md:hidden", "md:h-12 md:px-6 md:text-[16px] xl:hidden")} onClick={() => setEditing((v) => !v)} aria-expanded={editing}>
              {/* eslint-disable-next-line @next/next/no-img-element -- small static icon */}
              <img src="/assets/edit.svg" alt="" width={18} height={18} className="max-md:hidden" />
              {editing ? "Close" : "Edit profile"}
            </Button>
          </div>
          {!lost && (
            <p className="max-w-[560px] text-[13px] leading-[18px] text-sub max-md:text-[13.5px] max-md:leading-5 max-md:text-[#514b7a] md:text-[15px] md:leading-[21px] xl:hidden">
              Mark as lost fills in a report from this profile. Clue only asks where and when — then it goes on the search map.
            </p>
          )}
        </div>
      </header>

      {editing && (
        <PetForm
          initial={p}
          onCancel={() => setEditing(false)}
          onSave={(next) => {
            update((x) => void (x.pets = x.pets.map((y) => (y.id === p.id ? { ...next, id: p.id } : y))))
            setEditing(false)
            toast(`${next.name} saved`)
          }}
        />
      )}

      {/* a lost pet: finding them comes first — the alarm, then the matches */}
      {st.kind !== "home" && (
        <>
          {/* computer (S08): the matches inside the search panel */}
          <StatusBand p={p} st={st}>
            {st.kind === "lost" && (
              <div className="hidden xl:block">
                <PetMatches p={p} st={st} inBand />
              </div>
            )}
          </StatusBand>
          {/* a phone: one plate to the search page instead of the match list */}
          <PhoneSearchPlate p={p} st={st} />
          <div className={cn("contents max-md:hidden", st.kind === "lost" && "xl:hidden")}>
            <PetMatches p={p} st={st} />
          </div>
        </>
      )}
      <MarkLostDialog
        name={p.name}
        open={asking}
        onClose={() => setAsking(false)}
        onGo={() => {
          setAsking(false)
          router.push(lostPathFor(p))
        }}
      />
      <CompleteDialog open={found} onClose={() => setFound(false)} />

      {/* the facts as one soft lilac plate (the banner colour of My profile) with a plain list in it: the name of each
          on the left, what we know on the right — no lines, nothing boxed inside. Computer: after the reminders and care
          (Figma 16 / S08: they open from "View full details" in the overview) */}
      <div className="contents xl:hidden">{about}</div>

      {lost ? (
        <>
        {/* computer (S08): a lost pet keeps its reminders and care tabs, after the search */}
        <DeskAttention rows={todo} />
        <div className="hidden xl:contents">{care}</div>
        {/* phone and tablet: health and care still there, but folded away: while the pet is lost, finding them is what matters */}
        <details className="group flex flex-col gap-3 xl:hidden">
          <summary className={cn(textBtn, "list-none max-md:inline-flex max-md:h-9 max-md:w-fit max-md:cursor-pointer max-md:items-center max-md:rounded-[12px] max-md:border max-md:border-[#dfd9fc] max-md:bg-white max-md:px-4 max-md:text-[13px] max-md:font-semibold max-md:text-[#0b1d66] max-md:no-underline")}>
            <span className="group-open:hidden">Show health & care ▾</span>
            <span className="hidden group-open:inline">Hide health & care ▴</span>
          </summary>
          <div className="pt-3">{care}</div>
        </details>
        </>
      ) : (
        <>
          {/* what needs doing, in the Lost tag's soft tint with its magenta heading; nothing to do → no band */}
          <DeskAttention rows={todo} />
          {todo.length > 0 && (
            // (computer: no band — the heading, then each thing on its peach glass plate, as on My profile)
            // a phone (Figma M · 16): a lilac glass plate, the sparkles before the heading, the things to do plainly in it
            <section className="flex flex-col gap-3 rounded-[24px] bg-lost-soft px-5 py-4 max-md:gap-4 max-md:rounded-[18px] max-md:border-[1.5px] max-md:border-white/80 max-md:bg-[linear-gradient(139deg,rgb(255_255_255/0.8)_13%,rgb(255_255_255/0.4)_87%),linear-gradient(#e9e1fc,#e9e1fc)] max-md:px-[18px] max-md:py-5 max-md:shadow-[0_12px_16px_rgb(117_97_206/0.12),inset_0_1px_5px_rgb(255_255_255/0.55)] md:gap-4 md:rounded-[28px] md:px-7 md:py-5 xl:hidden" aria-label="Needs your attention">
              <h2 className="text-[19px] leading-6 font-extrabold tracking-[-0.4px] text-magenta max-md:flex max-md:items-center max-md:gap-1 max-md:text-[16px] max-md:font-bold max-md:tracking-[-0.48px] max-md:text-[#101036] md:text-[24px] md:leading-[30px] xl:flex xl:items-center xl:gap-2.5 xl:text-[24px] xl:leading-[32px] xl:font-bold xl:tracking-normal xl:text-d-title">
                <SectionStatus done={false} className="hidden xl:block" />
                {/* eslint-disable-next-line @next/next/no-img-element -- the design system's AI Sparkles icon */}
                <img src="/assets/desktop/action-sparkles.svg" alt="" width={24} height={24} className="size-6 md:hidden" />
                Needs your attention
              </h2>
              <div className="hidden xl:block">
                <Rows peach rows={todo} show={todo.length} empty="" />
              </div>
              <ul className="flex flex-col gap-3 max-md:gap-5 md:gap-4 xl:hidden">
                {todo.map((r) => (
                  <li key={r.key} className="flex items-center gap-3 max-md:flex-col max-md:items-start md:gap-5">
                    <span className="flex min-w-0 flex-1 flex-col gap-0.5 max-md:gap-1">
                      <b className="text-[15px] leading-5 text-navy max-md:font-bold max-md:text-[#0b1d66] md:text-[18px] md:leading-6">{r.title}</b>
                      <span className="text-[13px] leading-[18px] text-sub max-md:text-[12px] max-md:leading-4 max-md:text-[#514b7a] md:text-[15px] md:leading-[21px]">{r.text}</span>
                    </span>
                    {r.action &&
                      (r.action.href ? (
                        <Link href={r.action.href} onClick={r.action.onClick} className={cn(whiteBtn, "h-10 shrink-0 px-5 text-[14px]", PHONE_WHITE_SMALL, "md:h-12 md:px-7 md:text-[16px]")}>
                          {r.action.label}
                        </Link>
                      ) : (
                        <Button variant="outline" className={cn("shrink-0 bg-white", PHONE_WHITE_SMALL, "md:h-12 md:px-7 md:text-[16px]")} onClick={r.action.onClick}>
                          {r.action.label}
                        </Button>
                      ))}
                  </li>
                ))}
              </ul>
            </section>
          )}
          {care}
        </>
      )}
      {/* this pet's lost reports, closed when it came home */}
      <ClosedSearches petId={p.id} />
      {details && (
        <div id="pet-details" className="hidden scroll-mt-24 xl:block">
          {about}
        </div>
      )}
      {/* room under the last section, so Clue in the corner never covers it */}
      <div className="h-20 md:h-24" aria-hidden />
      <div className="md:hidden xl:block">
        <ClueDock />
      </div>
    </AccountLayout>
  )
}
