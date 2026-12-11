"use client"

import Link from "next/link"
import { useRouter } from "next/navigation"
import { useEffect, useState } from "react"

import { cap, field, petLabel } from "@/lib/ai/story"
import { readPhoto, shrinkPhoto } from "@/lib/ai/photo"
import { ADOPTION } from "@/lib/demo-data"
import { markReportChosen } from "@/lib/drafts"
import { backPath, REPORT_PATH } from "@/lib/guide"
import { SEARCH, openSearch, searchStatus } from "@/lib/lost-search"
import { lostPathFor } from "@/lib/pet-status"
import { resetAll, signUp, uid, update, useBuddy, useHydrated, type MyPet, type Profile } from "@/lib/store"
import { toast } from "@/lib/toast"
import { Clue } from "@/components/buddy/clue"
import { AiNote, PetPhoto, PhotoLoading, PhotoPicker, SectionTitle, speciesEmoji } from "@/components/buddy/kit"
import { usePhotoBusy } from "@/lib/photo-busy"
import { PageTitle } from "@/components/buddy/page-title"
import { ClueWelcome, glassForm } from "@/components/buddy/desktop"
import { ClosedSearches } from "@/components/buddy/closed-searches"
import { cn } from "@/lib/utils"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"

function TextInput({ id, label, value, onChange, type = "text", placeholder }: { id: string; label: string; value: string; onChange: (v: string) => void; type?: string; placeholder?: string }) {
  return (
    <div className="flex flex-col gap-1.5 xl:gap-3">
      {/* phone and tablet (Figma M · 06): 14 px semibold navy labels; 44 px fields with 14 px corners and a lilac rim */}
      <Label htmlFor={id} className="text-[14px] font-semibold text-[#0b1d66]">
        {label}
      </Label>
      <Input
        id={id}
        type={type}
        value={value}
        placeholder={placeholder}
        className="rounded-[14px] border-[#dfd9fc] placeholder:text-[#6b637f]"
        onChange={(e) => onChange(e.target.value)}
      />
    </div>
  )
}

export function ProfileForm({ initial, submit, cta, className }: { initial: Profile; submit: (p: Profile) => void; cta: string; className?: string }) {
  const [p, setP] = useState(initial)
  // from the latest form, so several fields written in at once (by Clue) all stay
  const set = (k: keyof Profile) => (v: string) => setP((x) => ({ ...x, [k]: v }))
  const valid = p.name.trim() && /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(p.email)
  return (
    <form
      className={cn("flex flex-col gap-3 rounded-[18px] bg-white p-4 shadow-[0_10px_14px_rgb(16_40_139/0.1)] md:p-6", className)}
      onSubmit={(e) => {
        e.preventDefault()
        if (valid) submit(p)
        else toast("Add your name and a valid email")
      }}
    >
      <TextInput id="name" label="Your name" value={p.name} onChange={set("name")} placeholder="First name" />
      <TextInput id="email" label="Email" type="email" value={p.email} onChange={set("email")} placeholder="name@example.com" />
      <TextInput id="phone" label="Phone (optional · only shown to finders)" type="tel" value={p.phone} onChange={set("phone")} placeholder="+351 900 000 000" />
      <TextInput id="city" label="City" value={p.city} onChange={set("city")} placeholder="Lisbon" />
      <Button
        type="submit"
        className="mt-1 max-xl:rounded-[14px] max-xl:bg-[#0b1d66] max-xl:text-[15px] max-xl:font-semibold max-xl:shadow-[0_6px_7px_rgb(16_40_139/0.3)] xl:mt-4 xl:h-[52px] xl:text-[16px]"
      >
        {cta}
      </Button>
    </form>
  )
}

const WELCOME = "Save your pets and get alerts when someone finds them."
const DESK_PERKS = ["Your pets, together in one place", "Support for every stage of their life", "A community to help you along the way"]
const PERKS = [
  "Report a lost pet in seconds with the Lost button",
  "Instant alerts when a found pet nearby looks like yours",
  "Private chat with finders — no phone number shared",
]

export function SignUp() {
  const s = useBuddy()
  const router = useRouter()
  const [demoPet, setDemoPet] = useState(true)
  const hydrated = useHydrated()
  if (hydrated && s.profile)
    return (
      <AiNote title="✓  You’re signed in">
        Signed in as {s.profile.name}. <Link href="/profile" className="underline">Open your profile</Link>
      </AiNote>
    )
  // computer (≥ 1280 px): Desktop · redis D · 06 (Figma 1243:1876) — the title and Clue welcoming you on the left,
  // the glass registration form on the right, as on Sign in
  return (
    <div className="flex flex-col gap-4 md:grid md:grid-cols-2 md:gap-8 xl:mt-16 xl:grid-cols-[560px_580px] xl:justify-between xl:gap-0 xl:[body:has([data-clue-column=split])_&]:grid-cols-[minmax(0,580px)] xl:[body:has([data-clue-column=split])_&]:justify-center xl:[body:has([data-clue-column=split])_&]:gap-8">
      <div className="flex flex-col gap-3 xl:gap-0">
        {/* phone: Figma M · 06 · Create account (1981:29874) — a small title, no Clue */}
        <div className="flex flex-col gap-1 md:hidden">
          <h1 className="text-[18px] leading-[35px] font-semibold text-[#050133]">Create account</h1>
          <p className="text-[14px] leading-[19px] text-[#514b7a]">{WELCOME}</p>
        </div>
        <div className="hidden flex-col gap-3 md:flex xl:hidden">
          <Clue state="hello" width={120} />
          <PageTitle title="Create account">{WELCOME}</PageTitle>
        </div>
        <h1 className="hidden text-[48px] leading-[62px] font-bold tracking-[-1px] text-navy xl:block">Create account</h1>
        {/* computer: the words of Figma D · 06 */}
        <ClueWelcome sparkles className="mt-[23px] hidden h-[341px] xl:block" bubbleClassName="top-[165px]">
          Welcome to Buddy.
          <br />
          Let’s get started.
        </ClueWelcome>
        {/* with Clue's column open (no mascot): one paragraph under the title, the three points joined with "·" */}
        <ul className="hidden flex-col gap-1.5 xl:flex xl:text-[15px] xl:leading-[26px] xl:text-d-secondary xl:[body:has([data-clue-column=split])_&]:mt-2 xl:[body:has([data-clue-column=split])_&]:block">
          {DESK_PERKS.map((perk, i) => (
            <li key={perk} className="xl:[body:has([data-clue-column=split])_&]:inline">
              {i > 0 && <span className="hidden xl:[body:has([data-clue-column=split])_&]:inline"> · </span>}
              {perk}
            </li>
          ))}
        </ul>
        <ul className="flex flex-col gap-1.5 text-[13.5px] leading-[20px] text-[#0b1d66] xl:hidden">
          {PERKS.map((perk) => (
            <li key={perk}>
              <span className="xl:hidden">✓ </span>
              {perk}
            </li>
          ))}
        </ul>
        <p className="hidden text-xs text-[#514b7a] md:block xl:hidden">Demo: the account is kept on this device only, no password and nothing is sent anywhere.</p>
      </div>
      <div className="flex flex-col gap-3 xl:gap-0">
        <ProfileForm
          className={cn("xl:gap-[22px]", glassForm)}
          initial={{ name: "", email: "", phone: "", city: "Lisbon" }}
          cta="Create account"
          submit={(p) => {
            signUp(p, demoPet)
            toast(`Welcome, ${p.name}!`)
            const next = backPath("/pets")
            if (next.startsWith(REPORT_PATH)) markReportChosen()
            router.push(next)
          }}
        />
        <label className="mt-5 flex items-start gap-2.5 text-[14px] leading-[20px] text-[#0b1d66] md:mt-0 md:items-center md:gap-2 md:text-sm xl:mt-6 xl:gap-3 xl:text-[15px] xl:text-d-title">
          <input type="checkbox" checked={demoPet} onChange={(e) => setDemoPet(e.target.checked)} className="mt-0.5 size-4 shrink-0 accent-[#0b1d66] md:mt-0" />
          Add the demo pet (Max, a dachshund) to try the Lost button
        </label>
        {/* phone: the demo note last, under the checkbox */}
        <p className="text-xs text-[#514b7a] md:hidden">Demo: the account is kept on this device only, no password and nothing is sent anywhere.</p>
        {/* computer only: the way back to Sign in (Sign in / Existing account) */}
        <p className="hidden text-[15px] text-d-secondary xl:mt-6 xl:block">
          Already have an account?{" "}
          <Link
            href="/signin"
            className="ml-[38px] inline-flex h-[37px] items-center rounded-[18.5px] px-2.5 text-[14px] font-bold text-[#8b2de0] underline hover:bg-d-glass"
            // keep "?next=…", so signing in also comes back to the page that sent them
            onClick={(e) => {
              e.preventDefault()
              router.push(`/signin${window.location.search}`)
            }}
          >
            Sign in
          </Link>
        </p>
      </div>
    </div>
  )
}

export function PetForm({ initial, onSave, onCancel }: { initial?: MyPet; onSave: (p: MyPet) => void; onCancel: () => void }) {
  const [p, setP] = useState<MyPet>(initial ?? { id: uid(), name: "", species: "", breed: "", colour: "", traits: "", chip: "", city: "", home: "Saved in your profile · private", photo: "" })
  const [note, setNote] = useState<string | null>(null)
  const busy = usePhotoBusy()
  const set = (k: keyof MyPet) => (v: string) => setP((x) => ({ ...x, [k]: v }))
  return (
    <div className="flex flex-col gap-3 rounded-card bg-white p-4 shadow-soft md:p-6">
      <div className="flex items-center gap-3">
        <PetPhoto src={p.photo || null} emoji={speciesEmoji(p.species)} size={72} />
        <div className="flex flex-col gap-1.5">
          <PhotoPicker
            variant="outline"
            label="Add photo"
            className="h-9 px-3.5 text-[13px]"
            onFile={async (f) => {
              const url = await shrinkPhoto(f)
              setP((x) => ({ ...x, photo: url }))
              setNote("AI is looking at the photo…")
              const r = await readPhoto(url)
              setP((x) => ({ ...x, species: x.species || r.kind || "", breed: x.breed || r.breed || "", colour: x.colour || cap(r.colour || "") }))
              setNote(r.kind ? `✧ Looks like a ${r.kind.toLowerCase()}${r.breed ? ` (${r.breed})` : ""} — check the details` : "✧ Couldn’t read the photo — add the details yourself")
            }}
          />
          {busy ? <PhotoLoading /> : note && <span className="text-xs font-semibold text-pink-ink">{note}</span>}
        </div>
      </div>
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        <TextInput id="pn" label="Name" value={p.name} onChange={set("name")} />
        <TextInput id="ps" label="Animal" value={p.species} onChange={set("species")} placeholder="Dog, cat…" />
        <TextInput id="pb" label="Breed" value={p.breed} onChange={set("breed")} />
        <TextInput id="pc" label="Colour" value={p.colour} onChange={set("colour")} />
        <TextInput id="pt" label="Special features" value={p.traits} onChange={set("traits")} />
        <TextInput id="pm" label="Microchip / collar" value={p.chip} onChange={set("chip")} />
      </div>
      <div className="flex gap-2">
        <Button disabled={!p.name.trim() || !p.species.trim()} onClick={() => onSave(p)}>
          Save pet
        </Button>
        <Button variant="outline" onClick={onCancel}>
          Cancel
        </Button>
      </div>
    </div>
  )
}

/** My pets is for an account: a guest who opens it (an old link, AI-Clue) is sent to create one, and comes back here. */
export function GuestToSignUp() {
  const s = useBuddy()
  const hydrated = useHydrated()
  const router = useRouter()
  useEffect(() => {
    if (hydrated && !s.profile) router.replace("/signup?next=/pets")
  }, [hydrated, s.profile, router])
  return null
}

export function MyPets() {
  const s = useBuddy()
  const hydrated = useHydrated()
  const router = useRouter()
  const [adding, setAdding] = useState(false)
  const lostButton = (p: MyPet) => {
    // the pet's lost report, filled in from its profile: only when and where are asked
    router.push(lostPathFor(p))
  }
  const favs = ADOPTION.filter((a) => s.favourites.includes(a.id))
  if (!hydrated || !s.profile) return null
  return (
    <div className="flex flex-col gap-6">
      {/* computer: DeskMyPets (Figma D · 19) shows the title, pets and reports instead */}
      <PageTitle title="My pets" className="max-md:hidden xl:hidden">Your pets’ profiles, reports and reminders — saved on this device.</PageTitle>

      <section className="flex flex-col gap-3 max-md:hidden xl:hidden">
        <SectionTitle action={!adding && <Button size="sm" variant="outline" onClick={() => setAdding(true)}>+ Add pet</Button>}>Pets</SectionTitle>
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
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {s.pets.map((p) => (
            <div key={p.id} className="flex items-center gap-3 rounded-card bg-frost p-3 shadow-soft md:bg-white">
              <PetPhoto src={p.photo || null} emoji={speciesEmoji(p.species)} size={64} />
              <Link href={`/pets/${p.id}`} className="min-w-0 flex-1">
                <b className="block text-base font-extrabold">{p.name}</b>
                <span className="block truncate text-xs text-muted-foreground">{[p.species, p.breed, p.colour].filter(Boolean).join(" · ")}</span>
                <span className="text-xs font-semibold text-navy underline">View profile</span>
              </Link>
              <div className="flex flex-col gap-1.5">
                <Button size="sm" className="bg-pink text-white shadow-none hover:bg-pink hover:brightness-105" onClick={() => lostButton(p)}>
                  Lost
                </Button>
                <button type="button" className="cursor-pointer text-[11px] text-muted-foreground underline" onClick={() => confirm(`Remove ${p.name}?`) && update((st) => void (st.pets = st.pets.filter((x) => x.id !== p.id)))}>
                  Remove
                </button>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* a phone: a lost pet's report is on its plate above; the section stays only for found or spotted reports */}
      <section className={cn("flex flex-col gap-3 xl:hidden", !s.foundReports.length && "max-md:hidden")}>
        <SectionTitle>Reports</SectionTitle>
        {!s.reports.length && !s.foundReports.length && <p className="text-sm text-muted-foreground">No reports yet. Lost or found reports you make show up here.</p>}
        <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2">
          {s.reports.map((r) => (
            <Link
              key={r.id}
              href={SEARCH.workspace}
              onClick={() => openSearch(r.id)}
              className="flex items-center gap-3 rounded-card bg-frost p-3 shadow-soft md:bg-white"
            >
              <PetPhoto src={r.draft.lostPhoto} emoji={speciesEmoji(r.draft.species)} size={52} />
              <span className="min-w-0">
                <Badge variant="lost" className="text-[11px]">lost</Badge>
                <b className="block text-sm">{cap(petLabel(r.draft))}</b>
                <span className="block truncate text-xs text-muted-foreground">{[searchStatus(r.draft), field(r.draft, "city").v, new Date(r.createdAt).toLocaleDateString("en-GB")].filter(Boolean).join(" · ")}</span>
              </span>
            </Link>
          ))}
          {s.foundReports.map((r) => (
            <Link key={r.id} href={r.now === "seen" ? "/lost-found/found/sighting-map" : "/lost-found/found/share"} onClick={() => update((st) => void (st.currentFound = r.id))} className="flex items-center gap-3 rounded-card bg-frost p-3 shadow-soft md:bg-white">
              <PetPhoto src={r.photo} emoji={speciesEmoji(r.reading?.kind)} size={52} />
              <span className="min-w-0">
                <Badge variant="found" className="text-[11px]">{r.now === "seen" ? "sighting" : "found"}</Badge>
                <b className="block truncate text-sm">{r.animal || "Animal"}</b>
                <span className="block truncate text-xs text-muted-foreground">{[r.spot, new Date(r.createdAt).toLocaleDateString("en-GB")].filter(Boolean).join(" · ")}</span>
              </span>
            </Link>
          ))}
        </div>
      </section>

      {/* lost reports closed when the pet came home */}
      <ClosedSearches className="xl:hidden" />

      {(s.requests.length > 0 || favs.length > 0) && (
        <section className="flex flex-col gap-3">
          <SectionTitle>Requests & saved</SectionTitle>
          <ul className="flex flex-col gap-2">
            {s.requests.map((r) => (
              <li key={r.id} className="flex justify-between gap-2 rounded-[16px] bg-white/85 p-3 text-sm shadow-soft">
                <span>{r.kind === "visit" ? `Visit request · ${r.title}` : `Booking · ${r.title}`}</span>
                <span className="text-xs text-muted-foreground">Pending</span>
              </li>
            ))}
            {favs.map((a) => (
              <li key={a.id}>
                <Link href={`/adoption/${a.id}`} className="flex justify-between gap-2 rounded-[16px] bg-white/85 p-3 text-sm shadow-soft">
                  <span>♥ {a.name} · {a.title}</span>
                  <span className="text-xs text-muted-foreground">Adoption</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  )
}

function Toggle({ label, hint, checked, onChange }: { label: string; hint?: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="flex cursor-pointer items-center justify-between gap-3 border-b border-line/70 py-3 last:border-0">
      <span>
        <b className="block text-sm">{label}</b>
        {hint && <span className="text-xs text-muted-foreground">{hint}</span>}
      </span>
      <input type="checkbox" role="switch" checked={checked} onChange={(e) => onChange(e.target.checked)} className="size-5 accent-navy" />
    </label>
  )
}

export function SettingsPage() {
  const s = useBuddy()
  const set = (k: keyof typeof s.settings) => (v: boolean) => update((st) => void (st.settings[k] = v))
  return (
    <div className="flex flex-col gap-4">
      <PageTitle title="Settings">Notifications, privacy and the on-device AI.</PageTitle>
      <section className="rounded-card bg-frost px-4 py-1 shadow-soft md:bg-white md:px-6">
        <Toggle label="Match alerts" hint="When a found pet looks like yours" checked={s.settings.matchAlerts} onChange={set("matchAlerts")} />
        <Toggle label="Sighting alerts" hint="New sightings near your lost report" checked={s.settings.sightingAlerts} onChange={set("sightingAlerts")} />
        <Toggle label="Tips & news" checked={s.settings.newsletter} onChange={set("newsletter")} />
      </section>
      <Link href="/ai-lab" className="flex items-center justify-between rounded-card bg-topic-pink p-4 shadow-soft">
        <span>
          <b className="block text-sm text-pink-ink">✧ AI lab</b>
          <span className="text-xs text-navy">Test the photo, text and matching AI on this device</span>
        </span>
        →
      </Link>
      <section className="flex flex-col gap-2 rounded-card bg-white/70 p-4 shadow-soft">
        <b className="text-sm">Privacy</b>
        <p className="text-xs text-muted-foreground">
          Everything — reports, photos, pets and chat — is saved in this browser only. Photos are analysed on this device. Maps load tiles and place names from OpenStreetMap.
        </p>
        <Button
          variant="destructive"
          className="self-start"
          onClick={() => {
            if (confirm("Delete all buddy data saved in this browser? This can’t be undone.")) {
              resetAll()
              toast("All data on this device was deleted")
            }
          }}
        >
          Reset demo data
        </Button>
      </section>
    </div>
  )
}
