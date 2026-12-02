"use client"

import Link from "next/link"
import { useRouter } from "next/navigation"
import { useEffect, useMemo, useState } from "react"

import { CITY_LL, type LatLng } from "@/lib/ai/engine"
import { cap, counts, field, petLabel, setField, type LostDraft } from "@/lib/ai/story"
import { DEFAULT_CENTER, fmtKm, kmBetween, nearestPlaces } from "@/lib/demo-data"
import { sightings } from "@/lib/match"
import { SEARCH } from "@/lib/lost-search"
import { signInDemo } from "@/lib/guide"
import { currentReport, useBuddy } from "@/lib/store"
import { toast } from "@/lib/toast"
import { AiNote, LinkCard, PetPhoto, SectionTitle, speciesEmoji } from "@/components/buddy/kit"
import { BuddyMap, MapKey, placeLL, placeName, type Pin } from "@/components/buddy/map"
import { centerFor, Pill, Progress, ReportFields, setDraft, useCurrentLocation } from "@/components/buddy/lost-report"
import { BackLink, PageTitle } from "@/components/buddy/page-title"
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

/* ---------- 10 · Already a member? ---------- */
export function MemberChoice() {
  const s = useBuddy()
  const router = useRouter()
  const signIn = () => {
    signInDemo()
    toast("Signed in · your pet’s details are added from your profile")
    router.push("/lost-found/lost/quick")
  }
  return (
    <div className="flex flex-col gap-4 pt-2">
      <BackLink href="/lost-found">Lost & Found</BackLink>
      <PageTitle title="Are you already a member?">Members report in seconds — your pet’s profile is already saved.</PageTitle>
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        <LinkCard
          dark
          onClick={signIn}
          tag={<Badge variant="lost" className="text-xs">Yes</Badge>}
          title={s.profile ? `Continue as ${s.profile.name}` : "Sign in · Lost button"}
          description="Your pet’s name, photo, chip and home area fill in automatically. Just add when and where."
        />
        <LinkCard
          href="/lost-found/lost/report"
          tag={<Badge variant="found" className="text-xs">No</Badge>}
          title="Continue as guest"
          description="No account needed. Tell the AI Guide what happened — by voice or text."
        />
      </div>
      <p className="text-xs text-muted-foreground">Demo: sign-in is simulated on this device, no password is asked.</p>
    </div>
  )
}

/* ---------- 13 · Member · Lost button (when + where only) ---------- */
export function QuickReport() {
  const s = useBuddy()
  const router = useRouter()
  const d = s.draft
  const pet = s.pets[0]
  const timeSet = !!field(d, "time").v
  return (
    <div className="flex flex-col gap-4">
      <PageTitle title="Report your pet as lost">Your profile details are already in the report.</PageTitle>
      <Progress d={d} />
      <AiNote>
        I’ve added {pet ? `${pet.name}’s` : "your pet’s"} photo, chip and home area from your profile. I only need two things: when and where.
      </AiNote>
      <div className="flex items-center gap-3 rounded-card bg-frost p-3 shadow-soft md:bg-white">
        <PetPhoto src={d.lostPhoto} emoji={speciesEmoji(d.species)} size={64} />
        <div className="min-w-0">
          <b className="block text-base font-extrabold">{petLabel(d)}</b>
          <span className="block text-xs text-muted-foreground">{[field(d, "species").v, d.photoBreed, field(d, "chip").v].filter(Boolean).join(" · ")}</span>
        </div>
        <Link href="/lost-found/lost/report" className="ml-auto shrink-0 text-xs font-semibold underline">
          Edit all
        </Link>
      </div>
      <SectionTitle>When did you last see {petLabel(d)}?</SectionTitle>
      <ReportFields d={d} keys={["time"]} />
      <Button disabled={!timeSet} onClick={() => router.push("/lost-found/lost/location")}>
        Next: where ↓
      </Button>
      {!pet && <p className="text-xs text-muted-foreground">No pet saved in your profile yet — add one in My pets.</p>}
    </div>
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
  // "Search for my pet": the report stays a saved draft — nothing is published
  const submit = () => router.push(SEARCH.searching)
  const okToSubmit = !!(chosen || d.lostPin || city) && missing === 0
  return (
    <div className="flex flex-col gap-4">
      <PageTitle title="Let’s find the right place">One step at a time. An approximate area is okay.</PageTitle>
      <Progress d={d} />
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
                const name = await placeName(ll)
                setDraft((x) => {
                  const n = setField(x, "lost", name || `Pin ${ll[0].toFixed(4)}, ${ll[1].toFixed(4)}`, "ok")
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
      <div className="flex flex-wrap gap-2">
        <Button variant="green" disabled={!okToSubmit} onClick={submit}>
          Search for my pet
        </Button>
        <Button variant="outline" onClick={() => router.push(s.profile ? "/lost-found/lost/quick" : "/lost-found/lost/report")}>
          Back to the report
        </Button>
      </div>
      <p className="text-xs text-muted-foreground">Your home area stays private. Only the lost location is shown publicly.</p>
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
  const vets = nearestPlaces(last, 3)
  const pins: Pin[] = [
    { ll: data.base, kind: "lost", label: "Lost" },
    { ll: data.pts[0], kind: "seen", label: `Seen ${hhmm(data.times[0])}` },
    { ll: data.pts[1], kind: "seen", label: `Seen ${hhmm(data.times[1])}` },
    { ll: last, kind: "last", label: "Last seen", permanent: true },
    ...vets.map((v) => ({ ll: v.ll, kind: v.kind, label: v.name }) as Pin),
  ]
  return (
    <div className="flex flex-col gap-4 md:grid md:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] md:gap-8">
      <div className="flex flex-col gap-3 md:sticky md:top-24">
        <BackLink href="/lost-found/lost/seen">Sighting</BackLink>
        <PageTitle title={`${cap(name)} was last seen here`}>
          {data.mins} min ago · {names[2] ? `near ${names[2]}` : "near the last sighting"}. Nobody took {name} in, so they’re most likely still close by.
        </PageTitle>
        <BuddyMap className="h-[300px] md:h-[440px]" center={last} zoom={15} pins={pins} circle={{ center: last, radius: data.radius }} path={[data.base, ...data.pts]} fit={[data.base, ...data.pts]} />
        <MapKey items={[["lost", "Lost"], ["seen", "Seen"], ["last", "Last seen"], ["vet", "Vets & shelters"]]} />
        <p className="text-[13px] leading-[18px]">
          <b>Search within ~{data.radius} m</b> of the last sighting. The circle grows the longer it’s been — scared pets usually stay within about 1 km and hide during the day.
        </p>
        <div className="flex gap-2">
          <a
            href={`https://www.openstreetmap.org/directions?to=${last[0].toFixed(5)},${last[1].toFixed(5)}`}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex h-12 flex-1 items-center justify-center rounded-full bg-navy px-4 text-[15px] font-semibold text-white shadow-btn"
          >
            Directions
          </a>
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
