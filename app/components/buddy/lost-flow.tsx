"use client"

import Link from "next/link"
import { useRouter } from "next/navigation"
import { useEffect, useMemo, useState } from "react"

import { cn } from "@/lib/utils"
import { CITY_LL, type LatLng } from "@/lib/ai/engine"
import { cap, counts, field, petLabel, reportProgress, setField, type FieldKey, type LostDraft } from "@/lib/ai/story"
import { DEFAULT_CENTER, fmtKm, kmBetween } from "@/lib/demo-data"
import { useNearbyHelp } from "@/lib/use-nearby-help"
import { sightings } from "@/lib/match"
import { SEARCH, publishSearch } from "@/lib/lost-search"
import { signInPath } from "@/lib/guide"
import { lostPathFor, petStatus } from "@/lib/pet-status"
import { currentReport, useBuddy, useHydrated } from "@/lib/store"
import { toast } from "@/lib/toast"
import { AiNote, LinkCard, PetPhoto, SectionTitle, speciesEmoji } from "@/components/buddy/kit"
import { BuddyMap, MapKey, placeLL, placeName, spotLabel, type Pin } from "@/components/buddy/map"
import { TripSheet, useTrip } from "@/components/buddy/route-trip"
import { centerFor, Pill, ReportFields, setDraft, useCurrentLocation } from "@/components/buddy/lost-report"
import { BackLink, PageTitle } from "@/components/buddy/page-title"
import { ClueCalm, DesktopActionCard } from "@/components/buddy/desktop"
import { ArrowRightIcon } from "@/components/buddy/icons"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"

/** Where the report is centred: the pin, else the city, else the demo city. */
function useCenter(d: LostDraft) {
  const [c, setC] = useState<LatLng>(d.lostPin ?? CITY_LL[field(d, "city").v.toLowerCase()] ?? DEFAULT_CENTER)
  const key = `${d.lostPin}|${field(d, "city").v}|${field(d, "lost").v}`
  useEffect(() => {
    let live = true
    centerFor(d).then((ll) => live && setC(ll))
    return () => {
      live = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- recompute only when the place changes
  }, [key])
  return c
}

const PICK_PET = "I’m sorry. Pick your pet — I’ll fill in the report from their profile, so you only add when and where."

/** One choice on "Which pet is missing?" on a computer (Desktop / Lost flow / Choose pet): a 192 px glass plate in
    the pet's tint — the photo, the name, what it is and an underlined "Choose pet". */
function PetChoice({ tint, media, title, text, action, href, onClick }: { tint: string; media: React.ReactNode; title: string; text: string; action: string; href?: string; onClick?: () => void }) {
  const cls = cn(
    "group flex h-[192px] cursor-pointer items-center gap-5 rounded-[24px] border border-white/70 bg-[linear-gradient(144deg,rgb(255_255_255/0.85)_13%,rgb(255_255_255/0.35)_51%,rgb(255_255_255/0.2)_87%)] p-6 text-left shadow-[0_12px_16px_rgb(117_97_206/0.12),inset_0_1px_5px_rgb(255_255_255/0.55)] transition-transform hover:-translate-y-0.5",
    tint
  )
  const body = (
    <>
      {media}
      <span className="flex min-w-0 flex-1 flex-col items-start gap-2">
        <b className="text-[24px] leading-[34px] font-bold text-d-title">{title}</b>
        <span className="text-[16px] leading-6 text-[#69649a]">{text}</span>
        <span className="text-[17px] leading-[26px] font-bold text-navy underline underline-offset-[3px] group-hover:text-[#8052c1]">{action}</span>
      </span>
    </>
  )
  return href ? (
    <Link href={href} className={cls}>
      {body}
    </Link>
  ) : (
    <button type="button" onClick={onClick} className={cls}>
      {body}
    </button>
  )
}

/** Phone (Figma M · 02): a choice as a long white plate with the soft navy shadow; a thin navy edge on hover / focus */
const PHONE_CHOICE =
  "flex w-full min-h-[106px] cursor-pointer items-center gap-4 rounded-[18px] border border-transparent bg-white px-5 py-[15px] text-left shadow-[0_10px_14px_rgb(16_40_139/0.1)] outline-none transition-colors hover:border-[#050133] focus-visible:border-[#050133]"

/** the round navy arrow on the right of a phone plate */
function PhoneArrow() {
  return (
    <span className="ml-auto grid size-10 shrink-0 place-items-center rounded-full bg-[#101036] text-white shadow-[0_6px_7px_rgb(16_40_139/0.3)]" aria-hidden>
      <ArrowRightIcon size={16} />
    </span>
  )
}

/* ---------- 10 · Already a member? ---------- */
export function MemberChoice() {
  const s = useBuddy()
  const router = useRouter()
  const hydrated = useHydrated()
  // signed in with saved pets: no member question — pick the pet, its profile fills the report
  if (hydrated && s.profile && s.pets.length)
    return (
      <div className="flex flex-col gap-4 pt-2 max-md:font-(family-name:--font-manrope) xl:mx-auto xl:w-full xl:max-w-[936px] xl:gap-7 xl:pt-0">
        <BackLink href="/lost-found" className="max-md:-mb-1 max-md:text-[#514b7a] xl:text-[17px] xl:leading-[26px] xl:text-navy xl:underline xl:underline-offset-[3px] xl:hover:text-[#8052c1]">
          Lost & Found
        </BackLink>
        <PageTitle
          title="Which pet is missing?"
          className="max-md:[&_h1]:text-[18px] max-md:[&_h1]:leading-7 max-md:[&_h1]:font-semibold max-md:[&_h1]:tracking-[-0.44px] max-md:[&_h1]:text-[#050133] max-md:[&>p]:text-[14px] max-md:[&>p]:leading-5 max-md:[&>p]:text-[#514b7a] xl:[&_h1]:text-[40px] xl:[&_h1]:leading-[52px] xl:[&_h1]:tracking-normal xl:[&_h1]:text-d-title xl:[&>p]:hidden">
          {PICK_PET}
        </PageTitle>
        {/* computer (Figma D · M01): Clue, calm, says it in his bubble */}
        <div className="hidden items-center gap-6 xl:flex">
          <ClueCalm width={100} />
          <p className="relative w-[366px] bg-[url(/assets/desktop/choose-pet-speech.svg)] bg-[length:100%_100%] py-5 pr-7 pl-9 text-[17px] leading-[26px] text-[#69649a]">{PICK_PET}</p>
        </div>
        {/* phone (Figma M · 02): long white plates — the photo, the name and breed, a navy round arrow on the right */}
        <ul className="flex flex-col gap-6 pt-1 md:hidden">
          {s.pets.map((p) => {
            const lost = petStatus(s, p).kind === "lost"
            return (
              <li key={p.id}>
                <button type="button" onClick={() => router.push(lostPathFor(p))} className={PHONE_CHOICE}>
                  <PetPhoto src={p.photo || null} emoji={speciesEmoji(p.species)} size={76} className="shrink-0 rounded-[14px]" />
                  <span className="flex min-w-0 flex-1 flex-col gap-2">
                    <b className="truncate text-[16px] leading-5 font-bold tracking-[-0.48px] text-[#101036]">{p.name}</b>
                    <span className="truncate text-[14px] leading-5 tracking-[-0.47px] text-[#514b7a]">
                      {lost ? "Already on the search map" : p.breed || p.species}
                    </span>
                  </span>
                  <PhoneArrow />
                </button>
              </li>
            )
          })}
          <li>
            <Link href="/lost-found/lost/report" className={cn(PHONE_CHOICE, "min-h-[100px]")}>
              <span className="flex min-w-0 flex-1 flex-col gap-2">
                <b className="text-[16px] leading-5 font-bold tracking-[-0.48px] text-[#101036]">Another pet</b>
                <span className="text-[14px] leading-5 tracking-[-0.47px] text-[#514b7a]">Not in your profile.</span>
              </span>
              <PhoneArrow />
            </Link>
          </li>
        </ul>
        <div className="hidden grid-cols-1 gap-3 md:grid md:grid-cols-2 xl:hidden">
          {s.pets.map((p) => {
            const lost = petStatus(s, p).kind === "lost"
            return (
              <LinkCard
                key={p.id}
                dark
                onClick={() => router.push(lostPathFor(p))}
                tag={<PetPhoto src={p.photo || null} emoji={speciesEmoji(p.species)} size={44} className="rounded-full" />}
                title={p.name}
                description={lost ? "Already on the search map — open the search" : [p.species, p.breed, p.colour].filter(Boolean).join(" · ")}
              />
            )
          })}
          <LinkCard
            href="/lost-found/lost/report"
            tag={<Badge variant="other" className="text-xs">other</Badge>}
            title="Another animal"
            description="Not in your profile. Tell Clue what happened — by voice or text."
          />
        </div>
        {/* computer: a glass plate per pet in its tint, then "Another animal" in the Lost & Found blue */}
        <div className="hidden grid-cols-2 gap-6 xl:grid">
          {s.pets.map((p, i) => {
            const lost = petStatus(s, p).kind === "lost"
            return (
              <PetChoice
                key={p.id}
                tint={i % 2 ? "bg-[#dfd9fc]" : "bg-[#cdeadb]"}
                onClick={() => router.push(lostPathFor(p))}
                media={<PetPhoto src={p.photo || null} emoji={speciesEmoji(p.species)} size={112} className="rounded-[18px]" />}
                title={p.name}
                text={lost ? "Already on the search map — open the search" : [p.species, p.breed, p.colour].filter(Boolean).join(" · ")}
                action={lost ? "Open the search" : "Choose pet"}
              />
            )
          })}
          <PetChoice
            tint="bg-[#d6def8]"
            href="/lost-found/lost/report"
            media={
              <span className="flex size-28 shrink-0 flex-col items-center justify-center gap-1.5 rounded-[18px] border border-navy text-[9px] text-[#8a76b3]">
                {/* eslint-disable-next-line @next/next/no-img-element -- small static icon */}
                <img src="/assets/desktop/empty-pet.svg" alt="" width={42} height={42} />
                No photo
              </span>
            }
            title="Another animal"
            text="Not in your profile. Tell Clue what happened — by voice or text."
            action="Tell Clue"
          />
        </div>
      </div>
    )
  // to the sign-in page; back here afterwards, where the member picks the pet that is missing
  const signIn = () => router.push(signInPath("/lost-found/lost"))
  // computer (≥ 1280 px): Desktop · redis D · L01 (Figma 1243:1961) — the two big glass choices
  return (
    <div className="flex flex-col gap-4 pt-2 xl:gap-0 xl:pt-0">
      {/* phone and tablet: as the reports pages (Figma M · 03, M · 04) — a quiet back link, a 24 px title, cards with
          18 px corners and the soft navy shadow, the small semantic tags */}
      <BackLink href="/lost-found" className="-mb-2 text-[#a5a1be] xl:mb-0 xl:text-[#514b7a]">
        Lost & Found
      </BackLink>
      <PageTitle
        title="Are you already a member?"
        className="[&_h1]:text-[18px] [&_h1]:leading-[35px] [&_h1]:font-semibold [&_h1]:tracking-normal [&_h1]:text-[#050133] [&_p]:text-[14px] [&_p]:text-[#514b7a] xl:mt-[30px] xl:[&_h1]:text-[46px] xl:[&_h1]:leading-[60px]"
      >
        <span className="xl:hidden">Members report in seconds — your pet’s profile is already saved.</span>
        {/* computer: the words of Figma D · L01 */}
        <span className="hidden xl:inline">Sign in to use your pet’s saved details, or start a report as a guest.</span>
      </PageTitle>
      <div className="hidden grid-cols-2 gap-10 xl:mt-[60px] xl:grid">
        <DesktopActionCard
          wide
          action="signin"
          onClick={signIn}
          title={s.profile ? `Continue as ${s.profile.name}` : "Sign in to your account"}
          description="Use your pet’s saved name, photo and details. Just add where and when they went missing."
        />
        <DesktopActionCard
          wide
          action="guest"
          href="/lost-found/lost/report"
          title="Continue as guest"
          description="No account needed. AI-Clue will help you create a report, step by step."
        />
      </div>
      {/* phone and tablet: Figma M · L01 (1983:30571) — two white cards alike, the dark round arrow on the right */}
      <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2 xl:hidden">
        <ChoiceCard
          onClick={signIn}
          title={s.profile ? `Continue as ${s.profile.name}` : "Sign in"}
          text="Your pet’s name, photo and the details in its profile fill in automatically. Just add when and where."
        />
        <ChoiceCard
          href="/lost-found/lost/report"
          title="Continue as guest"
          text="No account needed. Tell the AI Guide what happened — by voice or text."
        />
      </div>
      <p className="hidden text-xs text-[#514b7a] md:block xl:mt-10 xl:text-[14px] xl:text-d-secondary">
        <span className="xl:hidden">Signing in opens the sign-in page; you come back here to pick your pet.</span>
        <span className="hidden xl:inline">After signing in, choose your pet to continue the report.</span>
      </p>
    </div>
  )
}

/** Phone and tablet, one of the two choices (Figma M · L01): a white card — 18 px corners, the soft navy shadow — with
    the 16 px bold title and 14 px words, and the dark round arrow on the right; a thin dark rim on hover or focus */
function ChoiceCard({ href, onClick, title, text }: { href?: string; onClick?: () => void; title: string; text: string }) {
  const cls =
    "flex min-h-28 w-full cursor-pointer items-center gap-4 rounded-[18px] border border-transparent bg-white py-4 pr-4 pl-[18px] text-left shadow-[0_10px_14px_rgb(16_40_139/0.1)] transition-colors outline-none hover:border-[#101036] focus-visible:border-[#101036] active:border-[#101036]"
  const body = (
    <>
      <span className="flex min-w-0 flex-1 flex-col gap-2">
        <b className="text-[16px] leading-[22px] font-bold tracking-[-0.48px] text-[#101036]">{title}</b>
        <span className="text-[14px] leading-[19px] tracking-[-0.47px] text-[#514b7a]">{text}</span>
      </span>
      <span aria-hidden className="grid size-[42px] shrink-0 place-items-center rounded-full bg-[#101036] text-white shadow-[0_6px_7px_rgb(16_40_139/0.3)]">
        <ArrowRightIcon size={16} />
      </span>
    </>
  )
  return href ? (
    <Link href={href} onClick={onClick} className={cls}>
      {body}
    </Link>
  ) : (
    <button type="button" onClick={onClick} className={cls}>
      {body}
    </button>
  )
}

/* ---------- 14 · Location clarification ---------- */
export function LocationStep() {
  const s = useBuddy()
  const router = useRouter()
  const d = s.draft
  const center = useCenter(d)
  const [mode, setMode] = useState<"point" | null>(d.lostPin ? "point" : null)
  const [query, setQuery] = useState("")
  const said = d.saidPlace || field(d, "lost").v
  const city = field(d, "city").v
  const candidates = useMemo(() => [said, said && city ? `${said}, ${city}` : null, city ? `${city} · city centre` : null].filter((x): x is string => !!x).filter((x, i, a) => a.indexOf(x) === i), [said, city])
  const chosen = field(d, "lost").v
  const choose = async (name: string) => {
    const ll = await placeLL(name.replace(" · city centre", ""), CITY_LL)
    setDraft((x) => {
      const n = setField(x, "lost", name, "ok")
      if (ll) n.lostPin = ll
      return n
    })
  }
  const here = useCurrentLocation((ll, name) =>
    setDraft((x) => {
      const n = setField(x, "lost", name || "My current location", "ok")
      n.lostPin = ll
      return n
    })
  )
  const missing = counts(d).missing
  // Started from a pet's profile ("Mark as lost") by a member: publish on the search map, then search.
  // Otherwise "Search for my pet": the report stays a saved draft — nothing is published.
  const publishNow = !!(d.fromPet && s.profile?.email)
  const submit = () => {
    if (publishNow && s.profile) {
      publishSearch(s.profile.email)
      toast(`${petLabel(d)} is marked as lost — the report is on the map`)
    }
    router.push(SEARCH.searching)
  }
  // anything else matching needs that is still empty (e.g. a dog's size) is asked right here, not after a bounce
  const still = reportProgress(d).missing.filter((k) => k !== "location" && k !== "photo") as FieldKey[]
  const okToSubmit = !!(chosen || d.lostPin || city) && missing === 0 && reportProgress(d).ready
  return (
    <div className="flex flex-col gap-4">
      <PageTitle title="Let’s find the right place">One step at a time. An approximate area is okay.</PageTitle>
      <AiNote>
        {said
          ? `You said “${said}”. Pick the right place, or mark the exact spot where you last saw ${petLabel(d)}.`
          : `Where was ${petLabel(d)} last seen? Search for a place, use your location, or mark it on the map.`}
      </AiNote>
      <SectionTitle>Where was {petLabel(d)} last seen?</SectionTitle>
      {candidates.length > 0 && (
        <div className="flex flex-col gap-2">
          {candidates.map((c) => (
            <button
              key={c}
              type="button"
              aria-pressed={chosen === c}
              onClick={() => choose(c)}
              className="flex cursor-pointer items-center gap-2 rounded-[16px] bg-white px-3.5 py-3 text-left text-sm font-semibold text-navy shadow-soft aria-pressed:shadow-[inset_0_0_0_2px_var(--navy)]"
            >
              📍 {c}
              {chosen === c && <span className="ml-auto text-green">✓</span>}
            </button>
          ))}
        </div>
      )}
      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault()
          if (query.trim()) choose(query.trim())
        }}
      >
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          list="loc-places"
          placeholder="⌕ Search another place or address"
          className="h-11 min-w-0 flex-1 rounded-full bg-white px-4 text-[15px] text-navy shadow-soft outline-none focus:shadow-[inset_0_0_0_1.5px_var(--navy)]"
        />
        <Button type="submit" variant="outline" className="h-11">
          Find
        </Button>
      </form>
      <div className="flex flex-wrap gap-2">
        <Pill onClick={here}>📍 Use my current location</Pill>
        <Pill on={mode === "point"} onClick={() => setMode(mode ? null : "point")}>
          ⌖ Mark a point
        </Pill>
      </div>
      <BuddyMap
        className="h-[260px] md:h-[340px]"
        center={d.lostPin ?? center}
        zoom={15}
        hint={mode === "point" ? "Tap the map to mark the spot" : undefined}
        pins={d.lostPin ? [{ ll: d.lostPin, kind: "lost", label: chosen || "Last seen" }] : []}
        onPick={
          mode === "point"
            ? async (ll) => {
                const name = await spotLabel(ll, field(d, "lost").v)
                setDraft((x) => {
                  const n = setField(x, "lost", name, "ok")
                  n.lostPin = ll
                  return n
                })
              }
            : undefined
        }
      />
      <p className="text-xs text-muted-foreground">
        {chosen ? `Selected: ${chosen}` : "Possible places · none selected"} {missing ? `· ${missing} required detail${missing > 1 ? "s" : ""} still missing in the report` : ""}
      </p>
      {still.length > 0 && (
        <>
          <SectionTitle>One more thing before the search</SectionTitle>
          <ReportFields d={d} keys={still} />
        </>
      )}
      <div className="flex flex-wrap gap-2">
        <Button variant="green" disabled={!okToSubmit} onClick={submit}>
          {publishNow ? "Publish on the map & search" : "Search for my pet"}
        </Button>
        <Button variant="outline" onClick={() => router.push("/lost-found/lost/report")}>
          Back to the report
        </Button>
      </div>
      <p className="text-xs text-muted-foreground">
        {publishNow ? `Publishing puts ${petLabel(d)}’s report on the buddy search map, so people who find or see ${petLabel(d)} can recognise it. ` : ""}
        Your home area and email stay private. Only the lost location is shown publicly.
      </p>
    </div>
  )
}

/* ---------- 18a · Seen, not caught · Is this Max? ---------- */
const hhmm = (d: Date) => d.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })

function useSeen() {
  const s = useBuddy()
  const r = currentReport(s)
  const d = r?.draft ?? s.draft
  const center = useCenter(d)
  const base = d.lostPin ?? center
  const data = sightings(base)
  const name = petLabel(d) // the user’s own pet — never a made-up name; mid-sentence: "Max" or "your dog"
  return { r, d, data, name, sp: (d.species || "dog").toLowerCase() }
}

export function SeenMatch() {
  const { d, data, name, sp } = useSeen()
  const km = kmBetween(data.base, data.pts[2])
  const own = !!d.lostPhoto
  return (
    <div className="flex flex-col gap-4">
      <BackLink href="/lost-found/lost/workspace">My report</BackLink>
      <Link href="/lost-found/lost/seen-map" className="flex items-center gap-3 rounded-card bg-navy p-3 text-white shadow-lift">
        <span className="grid size-9 place-items-center rounded-full bg-pink">👀</span>
        <span>
          <b className="block text-sm">New sighting · {data.mins} min ago</b>
          <span className="text-xs text-[#c3cbea]">Someone saw a {sp} like {name} near the last sighting</span>
        </span>
      </Link>
      <PageTitle title={`Is this ${name}?`}>
        {data.pts.length} people saw a {sp} like {name} today. Nobody could take it in — it ran off when they came closer.
      </PageTitle>
      <section className="flex flex-col gap-3 rounded-card bg-cream p-3.5 shadow-soft ring-1 ring-card-line/60 md:p-5">
        <div className="flex gap-3">
          <PetPhoto src={own ? d.lostPhoto : null} emoji={speciesEmoji(sp)} size={84} />
          <div className="flex flex-col gap-1">
            <Badge variant="match">Seen · not caught</Badge>
            <b className="text-sm font-extrabold">{cap([d.photoColour, sp].filter(Boolean).join(" "))}</b>
            <span className="text-xs text-muted-foreground">{data.mins} min ago · near the last sighting</span>
          </div>
        </div>
        <div className="flex gap-2">
          {data.times.map((t, i) => (
            <span key={i} className="flex flex-col items-center gap-1">
              <span className="grid size-14 place-items-center rounded-[12px] bg-sage text-2xl">{speciesEmoji(sp)}</span>
              <small className="text-[10.5px] text-muted-foreground">
                {hhmm(t)}
                {i === 2 ? " · latest" : ""}
              </small>
            </span>
          ))}
        </div>
        <ul className="flex flex-col gap-1 text-[12px] text-muted-foreground">
          <li>
            <b className="text-navy">Why we think it’s {name}</b>
          </li>
          <li>✓ Same colour and size as in your photo</li>
          <li>
            ✓ Seen {fmtKm(km)} from where {name} went missing
          </li>
          <li>✓ All sightings are after {name} went missing</li>
          <li>? Collar seen, tag not readable from a distance</li>
        </ul>
      </section>
      <div className="flex flex-col gap-2 md:flex-row">
        <Link href="/lost-found/lost/seen-map" className="inline-flex h-12 items-center justify-center rounded-full bg-navy px-5 text-[15px] font-semibold text-white shadow-btn md:flex-1">
          Yes, it’s {name} — show where
        </Link>
        <Link href="/lost-found/lost/workspace" className="inline-flex h-12 items-center justify-center rounded-full bg-white/85 px-5 text-[15px] font-semibold text-navy shadow-soft md:flex-1">
          No, not my {sp}
        </Link>
      </div>
      <p className="text-xs text-muted-foreground">People who saw {name} can’t see your phone number. You can message them from the next screen.</p>
    </div>
  )
}

/* ---------- 18b · Last seen here · search area + vets ---------- */
export function SeenMap() {
  const { data, name } = useSeen()
  const [names, setNames] = useState<(string | null)[]>([])
  const key = data.pts.map((p) => p.join(",")).join("|")
  useEffect(() => {
    let live = true
    Promise.all(key.split("|").map((p) => placeName(p.split(",").map(Number) as LatLng))).then((n) => live && setNames(n))
    return () => {
      live = false
    }
  }, [key])
  const last = data.pts[2]
  const vets = useNearbyHelp(last)
    .filter((p) => p.kind !== "shop")
    .slice(0, 3)
  // a route from where you are to the last sighting, drawn on this map (not in another app)
  const [you, setYou] = useState<LatLng | null>(null)
  const trips = useTrip({ onLocated: setYou })
  const route = trips.trip?.route?.parts
  const pins: Pin[] = [
    { ll: data.base, kind: "lost", label: "Lost" },
    { ll: data.pts[0], kind: "seen", label: `Seen ${hhmm(data.times[0])}` },
    { ll: data.pts[1], kind: "seen", label: `Seen ${hhmm(data.times[1])}` },
    { ll: last, kind: "last", label: "Last seen", permanent: true },
    ...vets.map((v) => ({ ll: v.ll, kind: v.kind, label: v.name }) as Pin),
    ...(you ? [{ ll: you, kind: "you", label: "You are here" } as Pin] : []),
  ]
  return (
    <div className="flex flex-col gap-4 md:grid md:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] md:gap-8">
      <div className="flex flex-col gap-3 md:sticky md:top-24">
        <BackLink href="/lost-found/lost/seen">Sighting</BackLink>
        <PageTitle title={`${cap(name)} was last seen here`}>
          {data.mins} min ago · {names[2] ? `near ${names[2]}` : "near the last sighting"}. Nobody took {name} in, so they’re most likely still close by.
        </PageTitle>
        <div className="relative">
          <BuddyMap
            className="h-[300px] md:h-[440px]"
            center={last}
            zoom={15}
            pins={pins}
            circle={{ center: last, radius: data.radius }}
            path={[data.base, ...data.pts]}
            fit={route ? route.flatMap((r) => r.path).filter((_, i, all) => i % 8 === 0 || i === all.length - 1) : [data.base, ...data.pts]}
            route={route}
            fitBottom={trips.trip ? 180 : undefined}
          />
          <TripSheet t={trips} />
        </div>
        <MapKey items={[["lost", "Lost"], ["seen", "Seen"], ["last", "Last seen"], ["vet", "Vets & shelters"]]} />
        <p className="text-[13px] leading-[18px]">
          <b>Search within ~{data.radius} m</b> of the last sighting. The circle grows the longer it’s been — scared pets usually stay within about 1 km and hide during the day.
        </p>
        <div className="flex gap-2">
          <Button className="flex-1" onClick={() => trips.go(last, `where ${name} was last seen`, "walking")}>
            Route there
          </Button>
          <Button variant="outline" className="flex-1" onClick={() => toast(`Chat opened with the ${data.pts.length} people who saw ${name} (demo)`)}>
            Message them
          </Button>
        </div>
      </div>
      <div className="flex flex-col gap-4">
        <section>
          <h3 className="text-base font-extrabold">Where {name} was seen</h3>
          <ul className="mt-2 flex flex-col gap-2">
            {data.pts.map((p, i) => (
              <li key={i} className="flex items-center gap-3 rounded-[16px] bg-white/85 p-3 text-sm shadow-soft">
                <b className="w-12 shrink-0">{hhmm(data.times[i])}</b>
                <span className="min-w-0 flex-1 truncate">{names[i] || `${p[0].toFixed(4)}, ${p[1].toFixed(4)}`}</span>
                {i === 2 && <Badge variant="lost">latest</Badge>}
              </li>
            ))}
          </ul>
        </section>
        <section>
          <h3 className="text-base font-extrabold">Vets & shelters nearby</h3>
          <p className="text-xs text-muted-foreground">Someone may have brought {name} in, or will. Nearest to where they were last seen:</p>
          <ul className="mt-2 flex flex-col gap-2">
            {vets.map((v) => (
              <li key={v.id} className="flex items-center justify-between gap-2 rounded-[16px] bg-white/85 p-3 text-sm shadow-soft">
                <span className="min-w-0">
                  <b className="block truncate">{v.name}</b>
                  <span className="text-xs text-muted-foreground">
                    {fmtKm(v.km)} · {v.hours}
                  </span>
                </span>
                <Button size="sm" variant="outline" onClick={() => toast(`Calling ${v.name} (demo)`)}>
                  Call
                </Button>
              </li>
            ))}
          </ul>
        </section>
        <details open className="rounded-card bg-white/70 p-4 shadow-soft">
          <summary className="cursor-pointer font-extrabold">How to get a scared pet back</summary>
          <ul className="mt-2 flex list-disc flex-col gap-1.5 pl-5 text-[13.5px] leading-[19px]">
            <li><b>Don’t chase or call loudly.</b> A frightened pet runs even from its owner.</li>
            <li><b>Go to the last spot and sit down sideways.</b> Talk softly, don’t look straight at them.</li>
            <li><b>Bring something that smells of home</b> — a blanket, your T-shirt, favourite treats.</li>
            <li><b>Leave water and food there</b> if they don’t come. Pets often return to the same place at dawn and dusk.</li>
            <li><b>Ask people who see them to keep their distance</b> and send a new sighting instead.</li>
          </ul>
        </details>
        <Button onClick={() => toast("We’ll notify you about every new sighting")}>I’m going there</Button>
      </div>
    </div>
  )
}
