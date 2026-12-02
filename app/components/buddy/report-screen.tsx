"use client"

/* Report a lost pet — one report, two ways to fill it: talk to Clue, or fill in the form yourself.
   Both read and write the same draft, so switching keeps everything. Clue's side runs on the app's own rules
   (lib/report/clue.ts) — no AI service needed, and the form always works without it. */

import { useRouter } from "next/navigation"
import { useEffect, useRef, useState } from "react"

import { cn } from "@/lib/utils"
import { DAY_PARTS, TIME_CHIPS, isoDay, type LatLng } from "@/lib/ai/engine"
import {
  cap,
  field,
  freshDraft,
  petLabel,
  reportProgress,
  REQ_LABEL,
  type ConvoMsg,
  type FieldKey,
  type LostDraft,
} from "@/lib/ai/story"
import { useDictation } from "@/lib/ai/speech"
import {
  answer,
  askMore,
  BENEFITS,
  CONVO_V,
  OPTIONS,
  petName,
  resume,
  startConversation,
  userSays,
  welcomeBack,
  whenShort,
  type Action,
  type Ctx,
} from "@/lib/report/clue"
import { signInDemo } from "@/lib/guide"
import { getState, uid, update, useBuddy, useHydrated } from "@/lib/store"
import { toast } from "@/lib/toast"
import { Clue } from "@/components/buddy/clue"
import { ArrowRightIcon } from "@/components/buddy/icons"
import { PetPhoto, speciesEmoji } from "@/components/buddy/kit"
import {
  addLostPhoto,
  centerFor,
  Pill,
  ReportFields,
  setDraft,
  useCurrentLocation,
} from "@/components/buddy/lost-report"
import { BuddyMap, placeName } from "@/components/buddy/map"
import { BackLink } from "@/components/buddy/page-title"
import { Button } from "@/components/ui/button"

/* ---------- running Clue: a failure never blocks the report — the form still works ---------- */

let onClueDown: (() => void) | null = null
function act(fn: (d: LostDraft) => LostDraft) {
  try {
    const next = fn(getState().draft)
    update((st) => void (st.draft = next))
  } catch (e) {
    console.error("Clue failed", e)
    onClueDown?.()
  }
}
const ctxNow = (): Ctx => {
  const s = getState()
  return { signedIn: !!s.profile, profilePet: s.pets[0]?.name ?? null }
}
const say = (a: Action, text: string) =>
  act((x) => answer(x, ctxNow(), a, text))

function startSearch(router: ReturnType<typeof useRouter>) {
  const id = uid()
  update((st) => {
    st.draft.updatedAt = Date.now()
    st.reports.unshift({
      id,
      createdAt: Date.now(),
      draft: structuredClone(st.draft),
      status: "searching",
      match: null,
    })
    st.currentReport = id
  })
  router.push("/lost-found/lost/searching")
}

function useReadAloud() {
  const [speaking, setSpeaking] = useState<string | null>(null)
  useEffect(() => () => window.speechSynthesis?.cancel(), [])
  const toggle = (id: string, text: string) => {
    const synth = window.speechSynthesis
    if (!synth) return toast("Reading aloud isn’t supported in this browser")
    synth.cancel()
    if (speaking === id) return setSpeaking(null)
    const u = new SpeechSynthesisUtterance(text.replace(/[↑✧]/g, ""))
    u.lang = /[а-яё]/i.test(text) ? "ru-RU" : "en-GB"
    u.onend = u.onerror = () => setSpeaking((cur) => (cur === id ? null : cur))
    setSpeaking(id)
    synth.speak(u)
  }
  return { speaking, toggle }
}

/* ---------- the screen ---------- */

export function ReportScreen() {
  const s = useBuddy()
  const ready = useHydrated()
  const d = s.draft
  const mode = d.mode ?? "clue"
  const [cardOpen, setCardOpen] = useState(false)
  const [spot, setSpot] = useState(false)
  const [down, setDown] = useState(false)
  const started = useRef(false)

  useEffect(() => {
    onClueDown = () => setDown(true)
    return () => void (onClueDown = null)
  }, [])

  // first messages, or "welcome back" to a report left unfinished
  useEffect(() => {
    if (!ready || started.current) return
    started.current = true
    const cur = getState().draft
    const KEY = "buddy:report-visit"
    if (!cur.convo?.length || cur.convoV !== CONVO_V)
      act((x) => startConversation(x, ctxNow()))
    // "welcome back" only after a real break, once — not on every visit or reload
    else if (
      sessionStorage.getItem(KEY) !== cur.convo[0].id &&
      Date.now() - (cur.updatedAt ?? 0) > 30 * 60e3
    )
      act(welcomeBack)
    sessionStorage.setItem(KEY, getState().draft.convo?.[0]?.id ?? "")
  }, [ready])

  const toManual = () => act((x) => ({ ...x, mode: "manual" }))
  const toClue = () => {
    setDown(false)
    if (mode !== "clue") act((x) => resume(x, ctxNow()))
  }

  if (!ready)
    return (
      <p className="py-10 text-center text-sm text-muted-foreground">
        Loading your report…
      </p>
    )

  return (
    <div className="flex w-full flex-col gap-3 pt-2 pb-4">
      <BackLink href="/lost-found">Lost & Found</BackLink>
      <div>
        <h1 className="text-h1">Report a lost pet</h1>
        <p className="mt-1 text-[14.5px] leading-[20px] text-muted-foreground">
          Create a report and get help to find your pet faster.
        </p>
      </div>
      {/* phone: report card on top, then the conversation · computer: conversation left, report card right */}
      <div className="flex flex-col gap-3 md:grid md:grid-cols-[minmax(0,1fr)_360px] md:items-start md:gap-8">
        <aside className="sticky top-2 z-30 md:top-24 md:order-2">
          <ReportCard d={d} open={cardOpen} setOpen={setCardOpen} />
        </aside>
        <div className="flex min-w-0 flex-col gap-3 md:order-1">
          <ModeSwitch
            mode={down ? "manual" : mode}
            onClue={toClue}
            onManual={toManual}
          />
          {down && (
            <div className="flex items-center gap-3 rounded-card bg-white p-4 shadow-soft">
              <Clue state="no-results" width={56} alt="" />
              <div className="flex flex-col gap-2 text-[13px]">
                <b className="text-[15px]">Clue is temporarily unavailable</b>
                Your report is saved — carry on in the form, or try again.
                <div className="flex gap-2">
                  <Button
                    size="sm"
                    onClick={() => (setDown(false), toManual())}
                  >
                    Continue manually
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => setDown(false)}
                  >
                    Try again
                  </Button>
                </div>
              </div>
            </div>
          )}
          {mode === "clue" && !down ? (
            <>
              <Conversation
                d={d}
                onEdit={() => setCardOpen(true)}
                onSpot={() => setSpot(true)}
              />
              <InputBar
                onSend={(text, voice) =>
                  act((x) => userSays(x, ctxNow(), text, voice))
                }
              />
            </>
          ) : (
            <ManualForm d={d} onClue={toClue} />
          )}
        </div>
      </div>
      {spot && <SpotPicker d={d} onClose={() => setSpot(false)} />}
    </div>
  )
}

/* ---------- report card: what's known; tap to review & edit ---------- */

function facts(d: LostDraft) {
  return [
    field(d, "species").v,
    cap(whenShort(d)),
    field(d, "lost").v || field(d, "city").v,
    field(d, "size").v,
    field(d, "colour").v,
  ].filter((v) => v && v !== "Not sure")
}

function ReportCard({
  d,
  open,
  setOpen,
}: {
  d: LostDraft
  open: boolean
  setOpen: (v: boolean) => void
}) {
  const f = facts(d)
  return (
    <section className="rounded-card bg-white/95 shadow-[0_8px_24px_rgb(16_40_139/0.12)] backdrop-blur-sm">
      <div className="flex items-center gap-3 p-3 md:px-4">
        <PetPhoto src={d.lostPhoto} emoji={speciesEmoji(d.species)} size={60} />
        <span className="flex min-w-0 flex-1 flex-col">
          <b className="truncate text-[16px]">
            Your report{d.pet ? `: ${d.pet}` : ""}
          </b>
          {f.length > 0 && (
            <span className="text-[13px] leading-[17px] font-bold">
              {f.join(" · ")}
            </span>
          )}
          <span className="text-[11.5px] text-muted-foreground">
            {f.length || d.lostPhoto
              ? "Saved automatically"
              : "Nothing added yet"}
          </span>
        </span>
        <button
          type="button"
          aria-expanded={open}
          onClick={() => setOpen(!open)}
          className="flex cursor-pointer items-center gap-1 self-start text-[13.5px] font-bold"
        >
          {/* eslint-disable-next-line @next/next/no-img-element -- small static icon */}
          <img src="/assets/edit.svg" alt="" width={16} height={16} />
          {open ? "Done" : "Edit"}
        </button>
      </div>
      {open && (
        <div className="flex max-h-[62svh] flex-col gap-3 overflow-y-auto border-t border-line/70 p-3 md:max-h-[calc(100svh-180px)] md:px-4">
          <PhotoRow d={d} />
          <ReportFields d={d} />
          <div className="flex items-center justify-between">
            <button
              type="button"
              className="cursor-pointer text-[13px] font-semibold text-magenta underline"
              onClick={() => {
                if (
                  !confirm(
                    "Clear the whole report? Everything you added will be deleted."
                  )
                )
                  return
                update((st) => void (st.draft = freshDraft()))
                act((x) => startConversation(x, ctxNow()))
                sessionStorage.setItem(
                  "buddy:report-visit",
                  getState().draft.convo?.[0]?.id ?? ""
                )
                setOpen(false)
              }}
            >
              Clear all
            </button>
            <Button variant="outline" size="sm" onClick={() => setOpen(false)}>
              Done
            </Button>
          </div>
        </div>
      )}
    </section>
  )
}

function PhotoRow({ d }: { d: LostDraft }) {
  return (
    <div className="flex items-center gap-3">
      <PetPhoto src={d.lostPhoto} emoji={speciesEmoji(d.species)} size={56} />
      <div className="flex flex-col gap-1">
        <span className="text-[12.5px] text-muted-foreground">
          {d.photoNote ??
            "A photo helps people recognise your pet. It stays private until you publish."}
        </span>
        <PhotoButton
          label={d.lostPhoto ? "Change photo" : "Add photo"}
          onDone={() => setDraft((x) => ({ ...x, photoChoice: "photo" }))}
        />
      </div>
    </div>
  )
}

function PhotoButton({
  label,
  onDone,
  primary,
}: {
  label: string
  onDone: () => void
  primary?: boolean
}) {
  const ref = useRef<HTMLInputElement>(null)
  return (
    <>
      <Button
        size={primary ? "default" : "sm"}
        variant={primary ? "default" : "outline"}
        className={primary ? "w-full" : "w-fit"}
        onClick={() => ref.current?.click()}
      >
        {/* eslint-disable-next-line @next/next/no-img-element -- small static icon */}
        <img
          src="/assets/icons/camera.svg"
          alt=""
          width={20}
          height={20}
          className={primary ? "brightness-0 invert" : ""}
        />
        {label}
      </Button>
      <input
        ref={ref}
        type="file"
        accept="image/*"
        hidden
        onChange={async (e) => {
          const f = e.target.files?.[0]
          e.target.value = ""
          if (!f) return
          await addLostPhoto(f)
          onDone()
        }}
      />
    </>
  )
}

function ModeSwitch({
  mode,
  onClue,
  onManual,
}: {
  mode: "clue" | "manual"
  onClue: () => void
  onManual: () => void
}) {
  const tab =
    "flex-1 cursor-pointer rounded-full px-3 py-2 text-[13.5px] font-bold"
  return (
    <div
      role="tablist"
      aria-label="How to fill in the report"
      className="flex gap-1 rounded-full bg-white p-1 shadow-soft"
    >
      <button
        role="tab"
        type="button"
        aria-selected={mode === "clue"}
        onClick={onClue}
        className={cn(
          tab,
          mode === "clue" ? "bg-pink text-white" : "text-navy hover:bg-tint"
        )}
      >
        ✧ Clue
      </button>
      <button
        role="tab"
        type="button"
        aria-selected={mode === "manual"}
        onClick={onManual}
        className={cn(
          tab,
          mode === "manual" ? "bg-navy text-white" : "text-navy hover:bg-tint"
        )}
      >
        Fill in the form myself
      </button>
    </div>
  )
}

/* ---------- the form ---------- */

const NEEDED: FieldKey[] = ["species", "city", "lost", "time", "size", "colour"]

function ManualForm({ d, onClue }: { d: LostDraft; onClue: () => void }) {
  const router = useRouter()
  const p = reportProgress(d)
  return (
    <div className="flex flex-col gap-3">
      <h2 className="text-section">Needed to start the search</h2>
      <ReportFields d={d} keys={NEEDED} />
      <h2 className="mt-1 text-section">Photo and more details</h2>
      <PhotoRow d={d} />
      <ReportFields
        d={d}
        keys={d.fields.map((f) => f.k).filter((k) => !NEEDED.includes(k))}
      />
      {p.ready ? (
        <Button onClick={() => startSearch(router)}>Start searching</Button>
      ) : (
        <p className="text-[13px] text-muted-foreground">
          Still needed:{" "}
          {p.missing.map((k) => REQ_LABEL[k].toLowerCase()).join(", ")}
        </p>
      )}
      <Button variant="outline" className="self-center" onClick={onClue}>
        ✧ Continue with Clue
      </Button>
    </div>
  )
}

/* ---------- the conversation ---------- */

function Conversation({
  d,
  onEdit,
  onSpot,
}: {
  d: LostDraft
  onEdit: () => void
  onSpot: () => void
}) {
  const end = useRef<HTMLDivElement>(null)
  const { speaking, toggle } = useReadAloud()
  const msgs = d.convo ?? []
  useEffect(() => {
    end.current?.scrollIntoView({ behavior: "smooth", block: "end" })
  }, [msgs.length])
  return (
    <div className="flex flex-col gap-2 py-1" aria-live="polite">
      {msgs.map((m, i) =>
        m.from === "me" ? (
          <MyMessage key={m.id} m={m} />
        ) : (
          <ClueMessage
            key={m.id}
            m={m}
            d={d}
            first={msgs[i - 1]?.from !== "clue"}
            speaking={speaking === m.id}
            onRead={() => toggle(m.id, m.text)}
            onEdit={onEdit}
            onSpot={onSpot}
          />
        )
      )}
      <div ref={end} />
    </div>
  )
}

function ClueMessage({
  m,
  d,
  first,
  speaking,
  onRead,
  onEdit,
  onSpot,
}: {
  m: ConvoMsg
  d: LostDraft
  first: boolean
  speaking: boolean
  onRead: () => void
  onEdit: () => void
  onSpot: () => void
}) {
  // big enough to see and tap: this is for people who don't see well (spec §13)
  const read = m.text && (
    <button
      type="button"
      onClick={onRead}
      aria-pressed={speaking}
      aria-label={
        speaking ? "Stop reading this message" : "Read this message aloud"
      }
      className="mt-1 inline-flex min-h-10 cursor-pointer items-center gap-2 self-start rounded-full bg-tint px-3.5 text-[14px] font-bold text-navy hover:bg-tint-2 aria-pressed:bg-navy aria-pressed:text-white"
    >
      <svg
        width="20"
        height="20"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden
      >
        <path d="M11 5 6 9H3v6h3l5 4V5Z" />
        {speaking ? (
          <path d="M16 9v6M20 9v6" />
        ) : (
          <path d="M15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13" />
        )}
      </svg>
      {speaking ? "Stop reading" : "Read aloud"}
    </button>
  )
  const bubble = (
    <div className="flex flex-col gap-1.5 rounded-[22px] rounded-bl-md bg-white px-4 py-3 text-[15px] leading-[21px] text-navy shadow-soft">
      <p>
        {m.data?.signIn && !getState().profile ? (
          <SignInLink text={m.text} />
        ) : (
          m.text
        )}
      </p>
      {m.kind === "complete" && (
        <p>
          For a better search, you can also add:
          <br />· special marks (spots, scars)
          <br />· collar or microchip
          <br />· name, age, sex
        </p>
      )}
      {m.kind === "understood" && (
        <button
          type="button"
          onClick={onEdit}
          className="cursor-pointer self-start text-[12.5px] font-bold text-pink-ink underline"
        >
          Review & edit
        </button>
      )}
      {m.kind === "saved" && (
        <span className="text-[11.5px] font-bold text-green">
          ✓ Saved to your report
        </span>
      )}
      {read}
    </div>
  )
  // the first message: a big Clue next to it
  if (m.data?.hero)
    return (
      <div className="flex items-end gap-2">
        <Clue
          state="hello"
          width={140}
          alt="Clue"
          priority
          className="shrink-0"
        />
        <div className="mb-3 max-w-[min(100%,420px)]">{bubble}</div>
      </div>
    )
  // what Clue can do, then the photo question — one panel
  if (m.data?.benefits)
    return (
      <div className="flex flex-col gap-3">
        <section className="flex flex-col gap-3.5 rounded-[24px] bg-white p-4 shadow-soft md:p-5">
          <h2 className="text-[18px] leading-[23px] font-extrabold">
            Here’s what we can do together:
          </h2>
          <ul className="flex flex-col gap-3">
            {BENEFITS(d.pet || "your pet").map((b) => (
              <li key={b.icon} className="flex items-center gap-3.5">
                {/* eslint-disable-next-line @next/next/no-img-element -- decorative static illustration */}
                <img
                  src={`/assets/icons/${b.icon}.svg`}
                  alt=""
                  width={48}
                  height={48}
                  className="shrink-0"
                />
                <span>
                  <b className="block text-[15.5px]">{b.title}</b>
                  <span className="text-[13.5px] text-muted-foreground">
                    {b.sub}
                  </span>
                </span>
              </li>
            ))}
          </ul>
          {m.text && (
            <p className="text-[15px] leading-[21px] font-bold">{m.text}</p>
          )}
          {!m.done && m.kind === "photo" && <PhotoChoice m={m} d={d} />}
        </section>
        <p className="flex items-start justify-center gap-2 text-center text-[13px] text-muted-foreground">
          {/* eslint-disable-next-line @next/next/no-img-element -- small static icon */}
          <img
            src="/assets/icons/lock.svg"
            alt=""
            width={18}
            height={18}
            className="shrink-0"
          />
          Your information and photos stay private and are only used for the
          search.
        </p>
      </div>
    )
  return (
    <div className="flex flex-col gap-2">
      {first && (
        <span className="flex items-center gap-1.5 text-[12px] font-bold text-pink-ink">
          <Clue
            state={m.kind === "complete" ? "success" : "hello"}
            width={40}
            alt=""
          />
          Clue
        </span>
      )}
      <div className="max-w-[min(90%,520px)]">{bubble}</div>
      {!m.done && <Replies m={m} d={d} onSpot={onSpot} />}
    </div>
  )
}

/** "…sign in…" in Clue's first message is a link: signing in fills the report from the pet's profile. */
function SignInLink({ text }: { text: string }) {
  const i = text.indexOf("sign in")
  if (i < 0) return <>{text}</>
  return (
    <>
      {text.slice(0, i)}
      <button
        type="button"
        className="cursor-pointer font-bold text-pink-ink underline underline-offset-2"
        onClick={() => {
          signInDemo()
          toast("Signed in — the report is filled in from your profile")
          say({ type: "profile", to: "used" }, "Signed in")
        }}
      >
        sign in
      </button>
      {text.slice(i + 7)}
    </>
  )
}

/** Upload a photo or describe the pet — two buttons side by side (Figma: Button / navy + white). */
function PhotoChoice({ m, d }: { m: ConvoMsg; d: LostDraft }) {
  const n = petName(d)
  const describe = m.data?.fresh
    ? "Answer questions"
    : `Describe ${d.pet || "my pet"}`
  return (
    <div className="grid grid-cols-2 gap-2.5">
      <PhotoButton
        primary
        label="Upload photo"
        onDone={() => say({ type: "photo", to: "added" }, "Photo added")}
      />
      <Button
        variant="outline"
        className="w-full"
        onClick={() =>
          say(
            { type: "photo", to: "describe" },
            m.data?.fresh
              ? "No photo — answer a few questions"
              : `No photo — I’ll describe ${n}`
          )
        }
      >
        {describe}
      </Button>
    </div>
  )
}

function MyMessage({ m }: { m: ConvoMsg }) {
  const [open, setOpen] = useState(false)
  if (!m.voice)
    return (
      <p className="max-w-[80%] self-end rounded-[20px] rounded-br-md bg-navy px-3.5 py-2.5 text-[14px] leading-[19px] text-white">
        {m.text}
      </p>
    )
  return (
    <div className="flex max-w-[80%] flex-col items-end gap-1 self-end">
      <span className="rounded-[20px] rounded-br-md bg-navy px-3.5 py-2.5 text-[14px] text-white">
        Voice message · {fmtSec(m.voice)}
      </span>
      <button
        type="button"
        onClick={() => setOpen(!open)}
        className="cursor-pointer text-[11.5px] font-semibold text-muted-foreground"
      >
        {open ? "Hide transcript" : "View transcript"}
      </button>
      {open && <p className="text-[13px] text-navy italic">“{m.text}”</p>}
    </div>
  )
}

const fmtSec = (s: number) =>
  `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, "0")}`

/** Quick answers under Clue's latest message — the user can always type or speak instead. */
function Replies({
  m,
  d,
  onSpot,
}: {
  m: ConvoMsg
  d: LostDraft
  onSpot: () => void
}) {
  const router = useRouter()
  const wrap = "flex flex-wrap gap-1.5 pl-1"
  const chip = "px-3.5 py-2 text-[13px]"
  switch (m.kind) {
    case "photo":
      return (
        <div className="max-w-[min(90%,520px)]">
          <PhotoChoice m={m} d={d} />
        </div>
      )
    case "profile":
      return (
        <div className={wrap}>
          <Button
            size="sm"
            onClick={() =>
              say(
                { type: "profile", to: "used" },
                `Use ${ctxNow().profilePet}’s profile`
              )
            }
          >
            Use {ctxNow().profilePet}’s profile
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={() =>
              say({ type: "profile", to: "other" }, "It’s another pet")
            }
          >
            It’s another pet
          </Button>
        </div>
      )
    case "chips": {
      const k = m.data?.k as FieldKey
      return (
        <div className="flex flex-col gap-1.5">
          <div className={wrap}>
            {OPTIONS[k]?.map((o) => (
              <Pill
                key={o}
                className={chip}
                onClick={() => say({ type: "chip", k, value: o }, o)}
              >
                {o}
              </Pill>
            ))}
          </div>
          {typeof m.data?.hint === "string" && (
            <span className="pl-1 text-[11.5px] text-muted-foreground">
              {m.data.hint}
            </span>
          )}
        </div>
      )
    }
    case "date":
      return <DatePick />
    case "location":
      return (
        <LocationReplies
          precision={m.data?.mode === "precision"}
          onSpot={onSpot}
          onHere={(ll, name) => {
            setDraft((x) => ({
              ...x,
              lostPin: ll,
              fields: x.fields.map((f) =>
                f.k === "lost"
                  ? { ...f, v: name ?? "My current location", s: "ok" as const }
                  : f
              ),
            }))
            say(
              { type: "location", to: "pinned" },
              `📍 ${name ?? "My current location"}`
            )
          }}
        />
      )
    case "confirm":
      return (
        <div className={wrap}>
          <Button
            size="sm"
            onClick={() => say({ type: "confirm", accept: true }, "Update")}
          >
            Update
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={() => say({ type: "confirm", accept: false }, "Keep")}
          >
            Keep
          </Button>
        </div>
      )
    case "complete":
      return (
        <div className="flex max-w-[min(90%,520px)] flex-col gap-1.5">
          <Button className="w-full" onClick={() => startSearch(router)}>
            Start searching
          </Button>
          <Button
            variant="outline"
            size="sm"
            className="w-full"
            onClick={() => act((x) => askMore(x, "Add more details"))}
          >
            Add more details
          </Button>
        </div>
      )
    case "welcome":
      return (
        <div className={wrap}>
          <Button
            size="sm"
            onClick={() => say({ type: "welcome", to: "continue" }, "Continue")}
          >
            Continue
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={() => {
              if (
                !confirm("Start over? The unfinished report will be cleared.")
              )
                return
              act(() => startConversation(freshDraft(), ctxNow()))
              sessionStorage.setItem(
                "buddy:report-visit",
                getState().draft.convo?.[0]?.id ?? ""
              )
            }}
          >
            Start over
          </Button>
        </div>
      )
    default:
      return null
  }
}

function LocationReplies({
  precision,
  onSpot,
  onHere,
}: {
  precision: boolean
  onSpot: () => void
  onHere: (ll: LatLng, name: string | null) => void
}) {
  const here = useCurrentLocation(onHere)
  const chip = "px-3.5 py-2 text-[13px]"
  return (
    <div className="flex flex-wrap gap-1.5 pl-1">
      {precision ? (
        <>
          <Pill className={chip} onClick={onSpot}>
            📍 Mark the exact spot
          </Pill>
          <Pill
            className={chip}
            onClick={() =>
              say({ type: "location", to: "approx" }, "Approximate is fine")
            }
          >
            Approximate is fine
          </Pill>
        </>
      ) : (
        <>
          <Pill className={chip} onClick={here}>
            📍 Use my current location
          </Pill>
          <Pill className={chip} onClick={onSpot}>
            🗺 Mark on the map
          </Pill>
        </>
      )}
    </div>
  )
}

function DatePick() {
  const [date, setDate] = useState<string | null>(null)
  const today = isoDay(new Date())
  const hour = new Date().getHours()
  const chip = "px-3.5 py-2 text-[13px]"
  const day = (iso: string) =>
    new Date(iso).toLocaleDateString("en-GB", {
      weekday: "short",
      day: "numeric",
      month: "short",
    })
  return (
    <div className="flex flex-col gap-1.5 pl-1">
      <div className="flex flex-wrap gap-1.5">
        {TIME_CHIPS.map((t) => (
          <Pill
            key={t}
            className={chip}
            onClick={() => say({ type: "date", chip: t }, t)}
          >
            {t}
          </Pill>
        ))}
        <label className="flex cursor-pointer items-center gap-1 rounded-full bg-white px-3.5 py-2 text-[13px] font-semibold shadow-[0_2px_6px_rgb(16_40_139/0.07)]">
          📅
          <input
            type="date"
            max={today}
            value={date ?? ""}
            onChange={(e) => setDate(e.target.value || null)}
            aria-label="Pick a date"
            className="w-[120px] bg-transparent text-[12.5px]"
          />
        </label>
      </div>
      {date && (
        <div className="flex flex-wrap gap-1.5">
          {DAY_PARTS.filter((p) => date !== today || p[2] <= hour).map((p) => (
            <Pill
              key={p[0]}
              className={chip}
              onClick={() =>
                say(
                  { type: "date", date, part: p[0] },
                  `${day(date)} · ${p[0].toLowerCase()}`
                )
              }
            >
              {p[0]}
            </Pill>
          ))}
          <Pill
            className={chip}
            onClick={() => say({ type: "date", date, part: null }, day(date))}
          >
            Not sure of the time
          </Pill>
        </div>
      )}
    </div>
  )
}

/* ---------- exact spot, like a taxi app: move the map under a fixed pin ---------- */

function SpotPicker({ d, onClose }: { d: LostDraft; onClose: () => void }) {
  const [center, setCenter] = useState<LatLng | null>(null)
  const [at, setAt] = useState<LatLng | null>(null)
  const [name, setName] = useState<string | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  useEffect(() => {
    void centerFor(getState().draft).then((c) => {
      setCenter(c)
      setAt(c)
    })
  }, [])
  const moved = (c: LatLng) => {
    setAt(c)
    clearTimeout(timer.current)
    timer.current = setTimeout(async () => setName(await placeName(c)), 500)
  }
  const confirmSpot = () => {
    if (!at) return
    const place =
      name ??
      (field(d, "lost").v || `Pin ${at[0].toFixed(4)}, ${at[1].toFixed(4)}`)
    setDraft((x) => ({
      ...x,
      lostPin: at,
      approxLocation: false,
      fields: x.fields.map((f) =>
        f.k === "lost" && !f.v ? { ...f, v: place, s: "ok" as const } : f
      ),
    }))
    say({ type: "location", to: "pinned" }, `📍 ${place}`)
    onClose()
  }
  return (
    <div
      className="fixed inset-0 z-50 bg-[#e9ecf5]"
      role="dialog"
      aria-label="Mark the exact spot"
    >
      {center && (
        <BuddyMap
          className="h-full rounded-none shadow-none"
          center={center}
          zoom={16}
          onMoveEnd={moved}
        />
      )}
      <span
        className="pointer-events-none absolute top-1/2 left-1/2 z-[600] -translate-x-1/2 -translate-y-full text-[40px] leading-none"
        aria-hidden
      >
        📍
      </span>
      <div className="absolute inset-x-3 top-3 z-[600] flex justify-between">
        <Button variant="outline" size="sm" onClick={onClose}>
          ‹ Back
        </Button>
        <Button
          variant="outline"
          size="sm"
          onClick={() => {
            say({ type: "location", to: "approx" }, "Approximate is fine")
            onClose()
          }}
        >
          Approximate is fine
        </Button>
      </div>
      <div className="absolute inset-x-0 bottom-0 z-[600] flex flex-col gap-2 rounded-t-[24px] bg-white p-4 pb-[calc(16px+env(safe-area-inset-bottom))] shadow-[0_-8px_24px_rgb(16_40_139/0.12)] md:mx-auto md:max-w-[520px]">
        <b className="text-[16px]">
          Where exactly did you last see{" "}
          {petLabel(d).replace(/^your /, "your ")}?
        </b>
        <span className="text-[13px] text-muted-foreground">
          Move the map so the pin is on the spot.
        </span>
        <span className="text-[14px] font-bold">
          📍 {name ?? "Finding the address…"}
        </span>
        <Button onClick={confirmSpot}>Confirm this spot</Button>
      </div>
    </div>
  )
}

/* ---------- input: text, voice, photo ---------- */

function InputBar({
  onSend,
}: {
  onSend: (text: string, voice?: number) => void
}) {
  const [v, setV] = useState("")
  const [voice, setVoice] = useState<{ text: string; sec: number } | null>(null)
  const [showText, setShowText] = useState(false)
  const [sec, setSec] = useState(0)
  const startedAt = useRef(0)
  const lastSec = useRef(0)
  const photo = useRef<HTMLInputElement>(null)
  const { listening, busy, toggle } = useDictation({
    onDone: (text) => (
      setVoice({ text, sec: Math.max(1, lastSec.current) }),
      setShowText(false)
    ),
  })
  useEffect(() => {
    if (!listening) return
    startedAt.current = Date.now()
    const t = setInterval(() => {
      lastSec.current = Math.round((Date.now() - startedAt.current) / 1000)
      setSec(lastSec.current)
    }, 250)
    return () => clearInterval(t)
  }, [listening])
  const shell =
    "sticky bottom-3 z-20 flex flex-col gap-2 rounded-[26px] bg-white p-2 shadow-lift"

  if (voice)
    return (
      <div className={shell}>
        <div className="flex items-center gap-2 pl-2">
          <span className="flex-1 text-[14px] font-semibold">
            Voice message · {fmtSec(voice.sec)}
          </span>
          <button
            type="button"
            onClick={() => setShowText(!showText)}
            className="cursor-pointer text-[12.5px] font-semibold text-pink-ink underline"
          >
            {showText ? "Hide transcript" : "View transcript"}
          </button>
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label="Delete voice message"
            onClick={() => setVoice(null)}
          >
            ✕
          </Button>
          <Button
            size="sm"
            className="h-10"
            onClick={() => (onSend(voice.text, voice.sec), setVoice(null))}
          >
            Send
          </Button>
        </div>
        {showText && (
          <p className="px-2 pb-1 text-[13px] italic">“{voice.text}”</p>
        )}
      </div>
    )
  if (listening || busy)
    return (
      <div className={cn(shell, "flex-row items-center gap-3 pl-4")}>
        <span
          className={cn(
            "size-2.5 rounded-full",
            busy ? "bg-periwinkle-2" : "animate-pulse bg-magenta"
          )}
          aria-hidden
        />
        <span className="flex-1 text-[14px] font-semibold">
          {busy
            ? "Turning your voice into text…"
            : `● ${fmtSec(sec)} — take your time`}
        </span>
        {listening && (
          <Button size="sm" className="h-10" onClick={toggle}>
            ■ Stop
          </Button>
        )}
      </div>
    )
  return (
    <form
      className={cn(shell, "flex-row items-center gap-1.5 pl-2")}
      onSubmit={(e) => {
        e.preventDefault()
        if (v.trim()) onSend(v.trim())
        setV("")
      }}
    >
      <Button
        type="button"
        variant="ghost"
        size="icon-sm"
        aria-label="Add a photo"
        onClick={() => photo.current?.click()}
      >
        {/* eslint-disable-next-line @next/next/no-img-element -- small static icon */}
        <img src="/assets/icons/camera.svg" alt="" width={22} height={22} />
      </Button>
      <input
        ref={photo}
        type="file"
        accept="image/*"
        hidden
        onChange={async (e) => {
          const f = e.target.files?.[0]
          e.target.value = ""
          if (!f) return
          await addLostPhoto(f)
          say({ type: "photo", to: "added" }, "Photo added")
        }}
      />
      <input
        value={v}
        onChange={(e) => setV(e.target.value)}
        placeholder="Type or speak…"
        aria-label="Message to Clue"
        className="h-10 min-w-0 flex-1 bg-transparent text-[15px] outline-none placeholder:text-[#767fa3]"
      />
      <Button
        type="button"
        variant="ghost"
        size="icon-sm"
        aria-label="Record a voice message"
        onClick={toggle}
      >
        {/* eslint-disable-next-line @next/next/no-img-element -- small static icon */}
        <img src="/assets/mic.svg" alt="" width={22} height={22} />
      </Button>
      <Button
        type="submit"
        size="icon-sm"
        aria-label="Send"
        className="size-10"
      >
        <ArrowRightIcon />
      </Button>
    </form>
  )
}
