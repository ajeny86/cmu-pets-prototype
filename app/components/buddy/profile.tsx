"use client"

/* Owner profile (/profile) and pet profile (/pets/[id]) — the structure of the animal-hub wireframes
   (09 User Profile, 10–12 Pet Profile default / expanded / lost), in buddy's style: content straight on the page,
   thin lines between rows, no boxes inside boxes. Desktop: account menu on the left. Phone: a row of pills on top.
   Only real data from this device is shown — no invented vaccines, visits or bookings. */

import Link from "next/link"
import { usePathname, useRouter } from "next/navigation"
import { useEffect, useState } from "react"

import { cn } from "@/lib/utils"
import { SERVICES } from "@/lib/demo-data"
import { SEARCH, openSearch } from "@/lib/lost-search"
import { lostPathFor, petStatus, type PetStatus } from "@/lib/pet-status"
import { getState, update, useBuddy, useHydrated, type BuddyState, type MyPet } from "@/lib/store"
import { toast } from "@/lib/toast"
import { Clue } from "@/components/buddy/clue"
import { ClueDock } from "@/components/buddy/ai"
import { ArrowRightIcon, PlusIcon, ProfileIcon, SettingsIcon } from "@/components/buddy/icons"
import { PetForm, ProfileForm } from "@/components/buddy/account"
import { PetPhoto, SectionTitle, speciesEmoji } from "@/components/buddy/kit"
import { careKind, careProducts, careServices, careTabs, chipMatters } from "@/lib/pet-care"
import { CountBadge, noteCount } from "@/components/buddy/app-header"
import { CompleteDialog, MatchList, navyBtn, textBtn, whiteBtn } from "@/components/buddy/lost-search"
import { BackLink, PageTitle } from "@/components/buddy/page-title"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"

const day = (t: number) => new Date(t).toLocaleDateString("en-GB", { day: "numeric", month: "short" })
const petLine = (p: MyPet) => [p.breed || p.species, p.colour].filter(Boolean).join(" · ")

/* ---------- account menu ---------- */

function AccountNav({ s }: { s: BuddyState }) {
  const path = usePathname()
  // a phone: a row of pills on top. Tablet and computer: a menu on the left — My profile, the pets with their photos,
  // Add pet, then Reports & requests and Settings under a line
  const item = (href: string, on: boolean) =>
    cn(
      "flex shrink-0 items-center gap-2.5 whitespace-nowrap rounded-full px-3.5 py-2 text-[14px] font-semibold text-navy transition-colors hover:bg-tint md:gap-3 md:px-4 md:py-2.5 md:text-[16px] md:font-bold",
      on && "bg-navy text-white hover:bg-navy"
    )
  return (
    <nav aria-label="Account" className="-mx-4 overflow-x-auto px-4 [scrollbar-width:none] md:sticky md:top-24 md:mx-0 md:self-start md:overflow-visible md:px-0">
      <ul className="flex w-max gap-1.5 *:shrink-0 md:w-auto md:flex-col md:gap-1">
        <li>
          <Link href="/profile" className={item("/profile", path === "/profile")} aria-current={path === "/profile" ? "page" : undefined}>
            <ProfileIcon size={22} className="hidden md:block" />
            <span className="md:flex-1">My profile</span>
            <CountBadge n={noteCount(s)} />
          </Link>
        </li>
        <li className="hidden px-4 pt-5 pb-1 text-[13px] font-bold tracking-wide text-sub uppercase md:block">My pets</li>
        {s.pets.map((p) => {
          const href = `/pets/${p.id}`
          const lost = petStatus(s, p).kind === "lost"
          return (
            <li key={p.id}>
              <Link href={href} className={item(href, path === href)} aria-current={path === href ? "page" : undefined}>
                <PetPhoto src={p.photo || null} emoji={speciesEmoji(p.species)} size={28} className="rounded-full md:hidden" />
                <PetPhoto src={p.photo || null} emoji={speciesEmoji(p.species)} size={44} className="hidden rounded-full md:grid" />
                <span className="flex flex-col leading-tight">
                  {p.name}
                  <span className={cn("hidden text-[13.5px] font-normal md:block", path === href ? "text-white/80" : "text-sub")}>{p.breed || p.species}</span>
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
          <Link href="/pets" className={cn(item("/pets", false), "md:mt-2 md:w-fit md:bg-white/85 md:px-5 md:shadow-[0_4px_12px_rgb(16_40_139/0.07)] md:hover:bg-white")}>
            <PlusIcon size={18} className="hidden md:block" />
            <span className="md:hidden">+ </span>Add pet
          </Link>
        </li>
        <li className="hidden md:mt-5 md:block md:border-t md:border-line md:pt-4">
          <Link href="/pets" className={item("/pets", path === "/pets")}>
            Reports & requests
          </Link>
        </li>
        <li className="hidden md:block">
          <Link href="/settings" className={item("/settings", false)}>
            <SettingsIcon size={22} />
            Settings
          </Link>
        </li>
      </ul>
    </nav>
  )
}

function AccountLayout({ s, children }: { s: BuddyState; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-5 pt-2 md:grid md:grid-cols-[220px_minmax(0,1fr)] md:gap-8 lg:grid-cols-[250px_minmax(0,1fr)] lg:gap-10">
      <AccountNav s={s} />
      <div className="flex min-w-0 flex-col gap-7">{children}</div>
    </div>
  )
}

/* ---------- rows: "what needs your attention", events ---------- */

type Row = { key: string; tone: "magenta" | "navy" | "teal"; title: string; text: string; action?: { label: string; href?: string; onClick?: () => void } }

const DOT = { magenta: "bg-magenta", navy: "bg-navy", teal: "bg-teal" }

function Rows({ rows, empty, show = 3 }: { rows: Row[]; empty: React.ReactNode; show?: number }) {
  const [all, setAll] = useState(false)
  if (!rows.length) return <p className="text-sm text-muted-foreground">{empty}</p>
  const list = all ? rows : rows.slice(0, show)
  return (
    <div className="flex flex-col">
      <ul className="flex flex-col">
        {list.map((r) => (
          <li key={r.key} className="flex flex-col gap-2 border-b border-line py-3.5 first:pt-1 last:border-0 sm:flex-row sm:items-center sm:gap-4">
            <span className={cn("mt-1.5 hidden size-2.5 shrink-0 self-start rounded-full sm:block", DOT[r.tone])} aria-hidden />
            <span className="flex min-w-0 flex-1 flex-col gap-0.5">
              <b className="flex items-center gap-2 text-[15px] leading-5 text-navy md:text-[18px] md:leading-6">
                <span className={cn("size-2 shrink-0 rounded-full sm:hidden", DOT[r.tone])} aria-hidden />
                {r.title}
              </b>
              <span className="text-[13px] leading-[18px] text-muted-foreground md:text-[15px] md:leading-[21px] md:text-sub">{r.text}</span>
            </span>
            {r.action &&
              (r.action.href ? (
                <Link href={r.action.href} onClick={r.action.onClick} className={cn(whiteBtn, "h-10 self-start px-4 text-[13.5px] sm:self-center md:h-11 md:px-6 md:text-[15px]")}>
                  {r.action.label}
                </Link>
              ) : (
                <Button variant="outline" size="sm" className="self-start sm:self-center" onClick={r.action.onClick}>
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
function attention(s: BuddyState, pets: MyPet[], router: ReturnType<typeof useRouter>): Row[] {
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
        action: { label: "Continue", onClick: () => router.push(lostPathFor(p)) },
      })
    if (!p.chip.trim() && chipMatters(p.species))
      rows.push({ key: `c-${p.id}`, tone: "navy", title: `Add ${p.name}’s microchip number`, text: "It helps vets and shelters find you if your pet gets lost.", action: { label: "Add", href: `/pets/${p.id}?edit=1` } })
    if (!p.photo)
      rows.push({ key: `p-${p.id}`, tone: "navy", title: `Add a photo of ${p.name}`, text: "A photo makes a lost report much easier to recognise.", action: { label: "Add", href: `/pets/${p.id}?edit=1` } })
  }
  return rows
}

/* ---------- owner profile ---------- */

/** The pets' plates take Home's topic tints in turn. */
const PLATE = ["bg-topic-navy", "bg-topic-pink", "bg-topic-green", "bg-topic-lilac"]

function Avatar({ name, photo }: { name: string; photo?: string }) {
  const initials = name.split(/\s+/).map((w) => w[0]).filter(Boolean).slice(0, 2).join("").toUpperCase()
  if (photo)
    // eslint-disable-next-line @next/next/no-img-element -- the owner's own picture, any size
    return <img src={photo} alt="" className="size-[72px] shrink-0 rounded-full object-cover shadow-[0_0_0_3px_#fff] md:size-28 md:shadow-[0_0_0_4px_#fff,0_10px_24px_rgb(16_40_139/0.14)] lg:size-[136px]" />
  return (
    <span className="grid size-[72px] shrink-0 place-items-center rounded-full bg-[#dfe5fa] text-2xl font-extrabold text-navy shadow-[0_0_0_3px_#fff] md:size-28 md:text-4xl lg:size-[136px]" aria-hidden>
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

export function OwnerProfile() {
  const s = useBuddy()
  const router = useRouter()
  const hydrated = useHydrated()
  // ?edit (Clue's "Edit my profile") opens the form straight away
  const [editing, setEditing] = useState(() => typeof window !== "undefined" && new URLSearchParams(window.location.search).has("edit"))
  useEditRequest("/profile?edit", () => setEditing(true))
  if (!hydrated) return null
  if (!s.profile)
    return (
      <div className="flex flex-col items-center gap-4 pt-6 text-center">
        <Clue state="empty" width={140} />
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
  return (
    <AccountLayout s={s}>
      {/* a phone: calm — the photo, the name, the details. Tablet and computer: on the soft lilac banner of Home */}
      <header className="flex flex-col gap-4 sm:flex-row sm:items-center md:rounded-[36px] md:bg-[#efedfc] md:bg-[url(/assets/home/hero-bg.webp)] md:bg-cover md:bg-center md:px-8 md:py-8 md:shadow-[0_12px_32px_rgb(16_40_139/0.06)] lg:px-10 lg:py-9">
        <div className="flex items-center gap-4 md:gap-7">
          <Avatar name={me.name} photo={me.photo} />
          <div className="flex min-w-0 flex-col gap-1 md:gap-1.5">
            <h1 className="text-h1 leading-tight md:text-[34px] md:leading-[38px] md:tracking-[-1px] lg:text-[46px] lg:leading-[50px] lg:tracking-[-1.4px]">{me.name}</h1>
            <span className="text-sm break-all text-navy md:text-[17px] md:font-bold">{me.email}</span>
            <span className="text-sm text-muted-foreground md:text-[16px] md:text-sub">{[me.phone, me.city].filter(Boolean).join(" · ") || "No phone or city yet"}</span>
          </div>
        </div>
        <Button variant="outline" size="sm" className="self-start sm:ml-auto sm:self-center md:h-12 md:gap-2 md:self-start md:bg-white md:px-6 md:text-[16px]" onClick={() => setEditing((v) => !v)} aria-expanded={editing}>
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

      <section className="flex flex-col gap-3 md:gap-5">
        <SectionTitle
          className="[&>h2]:md:text-[30px] [&>h2]:md:leading-[36px]"
          action={
            <Link href="/pets" className={cn(textBtn, "md:flex md:items-center md:gap-1.5 md:text-[16px]")}>
              <PlusIcon size={18} className="hidden md:block" />
              <span className="md:hidden">+ </span>Add pet
            </Link>
          }
        >
          My pets
        </SectionTitle>
        {!s.pets.length ? (
          <p className="text-sm text-muted-foreground">
            No pets yet. <Link href="/pets" className="font-bold text-navy underline">Add your pet</Link> — then one tap marks it as lost.
          </p>
        ) : (
          // one tinted plate per pet, in the topic colours of Home: small tiles on a phone (as on its Home), big ones from
          // a tablet up — the photo, the name, what it is and "View profile"
          <ul className="grid grid-cols-2 gap-2.5 md:gap-5">
            {s.pets.map((p, i) => {
              const st = petStatus(s, p)
              return (
                <li key={p.id}>
                  <Link
                    href={`/pets/${p.id}`}
                    className={cn(
                      "group flex h-full min-h-[70px] items-center gap-2.5 rounded-[20px] p-2.5 shadow-[0_6px_16px_rgb(16_40_139/0.07),inset_0_1px_0_rgb(255_255_255/0.65)] transition-[transform,box-shadow] duration-150 hover:-translate-y-px md:flex-col md:items-start md:gap-4 md:rounded-[28px] md:p-4 lg:flex-row lg:items-center lg:gap-5 lg:p-5",
                      PLATE[i % PLATE.length]
                    )}
                  >
                    <span className="relative shrink-0">
                      <PetPhoto src={p.photo || null} emoji={speciesEmoji(p.species)} size={48} className="rounded-[14px] md:hidden" />
                      <PetPhoto src={p.photo || null} emoji={speciesEmoji(p.species)} size={128} className="hidden rounded-[22px] md:grid lg:size-[140px]!" />
                      {st.kind === "lost" && (
                        <Badge variant="lost" className="absolute -bottom-1.5 left-1/2 -translate-x-1/2 text-[10px] md:text-[11px]">
                          Lost
                        </Badge>
                      )}
                    </span>
                    <span className="flex min-w-0 flex-col gap-0.5 md:gap-1.5">
                      <b className="truncate text-[14.5px] leading-[18px] font-extrabold tracking-[-0.3px] text-navy md:text-[26px] md:leading-[30px] md:tracking-[-0.6px]">{p.name}</b>
                      <span className="truncate text-[11.5px] leading-[15px] text-sub md:hidden">{p.breed || p.species}</span>
                      <span className="hidden text-[15px] leading-[21px] text-sub md:block">{petLine(p)}</span>
                      <span className="hidden items-center gap-1.5 pt-1 text-[16px] font-bold text-navy group-hover:underline md:flex">
                        View profile <ArrowRightIcon size={18} />
                      </span>
                    </span>
                  </Link>
                </li>
              )
            })}
          </ul>
        )}
      </section>

      <section className="flex flex-col gap-2 md:gap-3">
        <SectionTitle className="[&>h2]:md:text-[30px] [&>h2]:md:leading-[36px]">What needs your attention</SectionTitle>
        <Rows rows={attention(s, s.pets, router)} empty="All good — nothing needs your attention right now." />
      </section>

      <section className="flex flex-col gap-2 md:gap-3">
        <SectionTitle className="[&>h2]:md:text-[30px] [&>h2]:md:leading-[36px]">Upcoming</SectionTitle>
        <Rows
          rows={events}
          empty={
            <>
              No bookings yet. Visits and services you request in <Link href="/services" className="font-bold text-navy underline">Services & Care</Link> show up here.
            </>
          }
        />
      </section>

      <Button
        variant="outline"
        className="mb-24 self-start md:mb-28 md:h-12 md:px-6 md:text-[16px]"
        onClick={() => {
          update((st) => void (st.profile = null))
          toast("Signed out — your pets and reports stay on this device")
          router.push("/")
        }}
      >
        Sign out
      </Button>
      {/* Clue pinned at the bottom, over the content column — always in view; tap to open his answers */}
      <ClueDock className="md:right-auto md:left-[calc(50%+126px)] md:mx-0 md:max-w-none md:w-[min(560px,calc(100vw-380px))] md:-translate-x-1/2 lg:left-[calc(50%+145px)] lg:w-[min(680px,calc(100vw-420px))]" />
    </AccountLayout>
  )
}

/* ---------- pet profile ---------- */

type Tab = ReturnType<typeof careTabs>[number]

/** The alarm: a lost pet's state in the Lost tag's colour, so it can't be missed, with the one thing to do next. */
function StatusBand({ p, st }: { p: MyPet; st: PetStatus }) {
  const router = useRouter()
  const [closing, setClosing] = useState(false)
  if (st.kind === "home") return null
  if (st.kind === "draft")
    return (
      <section className="flex flex-col gap-3 rounded-[22px] bg-pink p-4 text-navy md:p-5" aria-live="polite">
        <b className="text-[19px] leading-6 font-extrabold">Continue and publish {p.name}’s report?</b>
        <p className="text-[14px] leading-5">
          Most of it is already filled in from {p.name}’s profile. Clue only asks what’s missing — where and when — then the report goes on the search map.
        </p>
        <Button
          className="self-start"
          onClick={() => {
            router.push(lostPathFor(p))
          }}
        >
          Continue the report
        </Button>
      </section>
    )
  return (
    <section className="flex flex-col gap-3 rounded-[22px] bg-pink p-4 text-navy md:p-5" aria-live="polite">
      <span className="self-start rounded-full bg-white px-2.5 py-0.5 text-[12px] font-bold text-pink-ink">On the search map since {day(st.since)}</span>
      <b className="text-[19px] leading-6 font-extrabold">
        {st.newMatches ? `${st.newMatches} new potential match${st.newMatches > 1 ? "es" : ""} for ${p.name}` : `We’re looking for ${p.name}`}
      </b>
      <p className="text-[14px] leading-5">
        {st.newMatches ? "Check them below or on the map." : "Every new found and spotted report is compared with yours."}
      </p>
      <div className="flex flex-col gap-2 sm:flex-row">
        <Link href={SEARCH.workspace} onClick={() => openSearch(st.id)} className={navyBtn}>
          Open the search & map
        </Link>
        <Button
          variant="green"
          onClick={() => {
            openSearch(st.id)
            setClosing(true)
          }}
        >
          {p.name} is back home
        </Button>
      </div>
      <CompleteDialog open={closing} onClose={() => setClosing(false)} />
    </section>
  )
}

/** The lost pet's potential matches, best first, right on its profile — the same rows as in the search. */
function PetMatches({ p, st }: { p: MyPet; st: Exclude<PetStatus, { kind: "home" }> }) {
  const s = useBuddy()
  // the match rows act on the open report: open this pet's one
  useEffect(() => {
    if (getState().draft.id !== st.id) openSearch(st.id)
  }, [st.id])
  const rep = s.draft.id === st.id ? s.draft : (s.drafts.find((x) => x.id === st.id) ?? s.reports.find((r) => r.id === st.id)?.draft)
  const all = (rep?.search?.matches ?? []).filter((m) => m.status !== "dismissed").sort((a, b) => a.rank - b.rank)
  const show = all.slice(0, 3)
  return (
    <section className="flex flex-col gap-2">
      <div className="flex items-baseline justify-between gap-3">
        <SectionTitle>Potential matches</SectionTitle>
        {all.length > 0 && (
          <Link href={SEARCH.workspace} onClick={() => openSearch(st.id)} className={textBtn}>
            {all.length > show.length ? `All ${all.length} on the map →` : "See on the map →"}
          </Link>
        )}
      </div>
      {show.length ? (
        <MatchList matches={show} />
      ) : (
        <p className="text-sm leading-5 text-muted-foreground">
          {st.kind === "draft"
            ? `Animals found or spotted that could be ${p.name} show up here once the report has where and when.`
            : `No potential matches yet. We’ll show them here as soon as someone reports an animal like ${p.name}.`}
        </p>
      )}
    </section>
  )
}

function TabBody({ tab, p }: { tab: Tab; p: MyPet }) {
  // nothing recorded yet: one bold line saying so, and the way to do something about it
  const empty = (title: string, href: string, link: string, note?: string) => (
    <div className="flex flex-col gap-1.5 md:gap-2">
      <b className="text-[16px] leading-[22px] text-navy md:text-[20px] md:leading-[26px]">{title}</b>
      {note && <span className="text-[13.5px] leading-[19px] text-sub md:text-[15.5px] md:leading-[22px]">{note}</span>}
      <Link href={href} className="flex w-fit items-center gap-1.5 text-[14.5px] font-bold text-navy hover:underline md:text-[17px]">
        {link}
        <ArrowRightIcon size={18} />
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
        <li key={x.id} className="border-b border-line last:border-0">
          <Link href={x.href} className="flex items-center gap-3 py-3 hover:opacity-80">
            <span className="grid size-10 shrink-0 place-items-center rounded-full bg-tint text-lg" aria-hidden>
              {x.icon}
            </span>
            <span className="flex min-w-0 flex-1 flex-col">
              <b className="text-[14.5px] text-navy md:text-[17px]">{x.title}</b>
              <span className="truncate text-[12.5px] text-muted-foreground md:text-[14.5px]">{x.meta}</span>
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

export function PetProfile({ id }: { id: string }) {
  const s = useBuddy()
  const router = useRouter()
  const hydrated = useHydrated()
  const [editing, setEditing] = useState(() => typeof window !== "undefined" && new URLSearchParams(window.location.search).has("edit"))
  useEditRequest(`/pets/${id}?edit`, () => setEditing(true))
  const [tab, setTab] = useState<Tab>("Vaccinations")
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
  // the four facts of the mockup
  const facts: [string, string][] = [
    ["Microchip", p.chip || (chipMatters(p.species) ? "Not recorded" : "")],
    ["Colour", p.colour],
    ["Home area", p.city],
    ["Features", p.traits],
  ]
  const shownFacts = facts.filter(([, v]) => v)
  const todo = attention(s, [p], router)
  const markLost = () => {
    router.push(lostPathFor(p))
  }
  const care = (
    <section className="flex flex-col gap-3">
      <div role="tablist" aria-label={`${p.name}’s care`} className="-mx-4 flex gap-1 overflow-x-auto px-4 [scrollbar-width:none] md:mx-0 md:px-0">
        {tabs.map((t) => (
          <button
            key={t}
            type="button"
            role="tab"
            aria-selected={shown === t}
            onClick={() => setTab(t)}
            className={cn(
              "h-9 shrink-0 cursor-pointer rounded-full px-4 text-[14px] font-semibold text-navy transition-colors hover:bg-tint md:h-11 md:px-5 md:text-[16px] md:font-bold",
              shown === t && "bg-navy text-white hover:bg-navy"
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
  return (
    <AccountLayout s={s}>
      <BackLink href="/profile">My profile</BackLink>
      {/* the photo, then (beside it from a tablet up) the status, the name and what to do. Lost: a smaller photo next to
          the name, so the alarm below is on the first screen of a phone */}
      <header className={cn("-mt-3 flex gap-5 lg:flex-row lg:items-center lg:gap-10", lost ? "flex-row items-center gap-4" : "flex-col")}>
        {lost ? (
          p.photo ? (
            // eslint-disable-next-line @next/next/no-img-element -- local photos, often data: URLs from the camera
            <img src={p.photo} alt="" className="h-auto w-[140px] shrink-0 self-start rounded-[20px] md:w-[240px] md:rounded-[24px]" />
          ) : (
            <PetPhoto emoji={speciesEmoji(p.species)} size={112} className="shrink-0 rounded-[20px]" />
          )
        ) : p.photo ? (
          // the whole photo in its own shape: a long gecko or dachshund isn't cut to a square
          // eslint-disable-next-line @next/next/no-img-element -- local photos, often data: URLs from the camera
          <img
            src={p.photo}
            alt=""
            className="h-auto max-h-[420px] w-full max-w-[480px] shrink-0 rounded-[24px] object-contain object-left shadow-[0_12px_28px_rgb(16_40_139/0.12)] md:rounded-[28px] lg:w-[360px]"
          />
        ) : (
          <PetPhoto emoji={speciesEmoji(p.species)} size={200} className="aspect-square h-auto! w-full! max-w-[320px] rounded-[24px] lg:w-[220px]!" />
        )}
        <div className="flex min-w-0 flex-1 flex-col gap-4 md:gap-5">
          <div className="flex flex-col items-start gap-1.5 md:gap-2">
            <Badge variant={lost ? "lost" : "other"} className="text-xs md:h-7 md:px-3 md:text-[14px]">
              {st.kind === "lost" ? "Lost" : st.kind === "draft" ? "Lost · not published" : "At home"}
            </Badge>
            <h1 className="text-h1 leading-tight md:text-[46px] md:leading-[50px] md:tracking-[-1.4px] lg:text-[56px] lg:leading-[60px] lg:tracking-[-1.8px]">{p.name}</h1>
            <span className="text-sm text-sub md:text-[18px] md:leading-6">{[p.breed || p.species, p.size].filter(Boolean).join(" · ")}</span>
          </div>
          <div className="flex flex-wrap gap-2.5 md:gap-3">
            {!lost && (
              <Button className="md:h-12 md:px-7 md:text-[16px]" onClick={markLost}>
                Mark as lost
              </Button>
            )}
            <Button variant="outline" className="gap-2 bg-white md:h-12 md:px-6 md:text-[16px]" onClick={() => setEditing((v) => !v)} aria-expanded={editing}>
              {/* eslint-disable-next-line @next/next/no-img-element -- small static icon */}
              <img src="/assets/edit.svg" alt="" width={18} height={18} />
              {editing ? "Close" : "Edit profile"}
            </Button>
          </div>
          {!lost && (
            <p className="max-w-[560px] text-[13px] leading-[18px] text-sub md:text-[15px] md:leading-[21px]">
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
          <StatusBand p={p} st={st} />
          <PetMatches p={p} st={st} />
        </>
      )}

      {/* the facts as one soft lilac plate (the banner colour of My profile) with a plain list in it: the name of each
          on the left, what we know on the right — no lines, nothing boxed inside */}
      {/* a thin line between sections, as on the other pages; never between items inside one */}
      {!editing && <hr className="border-0 border-t border-line" />}
      {!editing && (
        <section className="flex flex-col gap-2 rounded-[24px] bg-[#efedfc] px-5 py-4 shadow-[0_12px_32px_rgb(16_40_139/0.06)] md:gap-3 md:rounded-[28px] md:px-7 md:py-6">
          <SectionTitle className="[&>h2]:md:text-[30px] [&>h2]:md:leading-[36px]">About {p.name}</SectionTitle>
          <dl className="grid grid-cols-[104px_minmax(0,1fr)] gap-x-4 gap-y-2 text-[14.5px] leading-[20px] md:grid-cols-[150px_minmax(0,1fr)] md:gap-y-3 md:text-[17px] md:leading-[24px]">
            {shownFacts.map(([k, v]) => (
              <div key={k} className="contents">
                <dt className="font-bold text-navy">{k}</dt>
                <dd className={v === "Not recorded" ? "text-muted-foreground" : "text-sub"}>{v}</dd>
              </div>
            ))}
          </dl>
        </section>
      )}

      {lost ? (
        // health and care still there, but folded away: while the pet is lost, finding them is what matters
        <>
          <hr className="border-0 border-t border-line" />
        <details className="group flex flex-col gap-3">
          <summary className={cn(textBtn, "list-none")}>
            <span className="group-open:hidden">Show health & care ▾</span>
            <span className="hidden group-open:inline">Hide health & care ▴</span>
          </summary>
          <div className="pt-3">{care}</div>
        </details>
        </>
      ) : (
        <>
          {/* what needs doing, in the Lost tag's soft tint with its magenta heading; nothing to do → no band */}
          {todo.length > 0 && <hr className="border-0 border-t border-line" />}
          {todo.length > 0 && (
            <section className="flex flex-col gap-3 rounded-[24px] bg-lost-soft px-5 py-4 md:gap-4 md:rounded-[28px] md:px-7 md:py-5" aria-label="Needs your attention">
              <h2 className="text-[19px] leading-6 font-extrabold tracking-[-0.4px] text-magenta md:text-[24px] md:leading-[30px]">Needs your attention</h2>
              <ul className="flex flex-col gap-3 md:gap-4">
                {todo.map((r) => (
                  <li key={r.key} className="flex items-center gap-3 md:gap-5">
                    <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                      <b className="text-[15px] leading-5 text-navy md:text-[18px] md:leading-6">{r.title}</b>
                      <span className="text-[13px] leading-[18px] text-sub md:text-[15px] md:leading-[21px]">{r.text}</span>
                    </span>
                    {r.action &&
                      (r.action.href ? (
                        <Link href={r.action.href} onClick={r.action.onClick} className={cn(whiteBtn, "h-10 shrink-0 px-5 text-[14px] md:h-12 md:px-7 md:text-[16px]")}>
                          {r.action.label}
                        </Link>
                      ) : (
                        <Button variant="outline" className="shrink-0 bg-white md:h-12 md:px-7 md:text-[16px]" onClick={r.action.onClick}>
                          {r.action.label}
                        </Button>
                      ))}
                  </li>
                ))}
              </ul>
            </section>
          )}
          <hr className="border-0 border-t border-line" />
          {care}
        </>
      )}
      {/* room under the last section, so Clue in the corner never covers it */}
      <div className="h-20 md:h-24" aria-hidden />
      <ClueDock className="md:right-auto md:left-[calc(50%+126px)] md:mx-0 md:max-w-none md:w-[min(560px,calc(100vw-380px))] md:-translate-x-1/2 lg:left-[calc(50%+145px)] lg:w-[min(680px,calc(100vw-420px))]" />
    </AccountLayout>
  )
}
