"use client"

import Link from "next/link"
import { ChevronDown, ChevronUp, Menu, X } from "lucide-react"
import { usePathname, useRouter } from "next/navigation"
import { useCallback, useEffect, useRef, useState } from "react"
import { createPortal } from "react-dom"

import {
  readPhoneMode,
  setPhoneLook,
  FLOAT_EVENT,
  OPEN_CLUE_EVENT,
  hidePhoneClue,
  readFloat,
  setPhoneMode,
  type FloatState,
  writeFloat,
  usePhoneLook,
  usePhoneMode,
} from "@/lib/phone-mode"
import { useBuddy, useHydrated } from "@/lib/store"
import { cn } from "@/lib/utils"
import { ClueDock } from "@/components/buddy/ai"
import { Clue } from "@/components/buddy/clue"
import { TAB_CLUE_SLOT } from "@/components/buddy/tab-bar"
import { ClueCloseDot } from "@/components/buddy/clue-close-dot"
import { AppHeader } from "@/components/buddy/app-header"
import { attention } from "@/components/buddy/profile"
import { ReportCluePanel } from "@/components/buddy/report-screen"
import { contextOf } from "@/components/buddy/clue-workspace"
import { REPORT_PATH } from "@/lib/guide"
import { clueStatus, type ClueStatus } from "@/lib/ai/clue-chat"

/** Phone: the persistent mode switch under the header, on every page — "AI Mode" and a switch that slides on (Clue's
    violet: the conversation with Clue across the screen) or off (Classic Mode: the page, with a small Clue who
    guides you through it). No box around it: a plain row. */
export function ModeToggle({ className }: { className?: string }) {
  const mode = usePhoneMode()
  const ready = useHydrated()
  const on = ready && mode === "ai"
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      onClick={() => setPhoneMode(on ? "classic" : "ai")}
      className={cn(
        "group flex h-11 cursor-pointer items-center gap-2.5 rounded-full text-left outline-none focus-visible:shadow-[0_0_0_3px_#765f9a]",
        className
      )}
    >
      {/* eslint-disable-next-line @next/next/no-img-element -- small static icon */}
      <img
        src="/assets/mobile/sparkles-small.svg"
        alt=""
        width={20}
        height={20}
        className="shrink-0"
      />
      <span className="min-w-0 flex-1 text-[16px] leading-6 font-semibold text-[#050133]">
        AI Mode
      </span>
      <span className="text-[14px] leading-5 text-[#514b7a]">
        {on ? "On" : "Off"}
      </span>
      {/* the switch: a 51×31 track, the knob slides right when on */}
      <span
        aria-hidden
        className={cn(
          "relative h-[31px] w-[51px] shrink-0 rounded-full transition-colors duration-200",
          on ? "bg-[#a133e5]" : "bg-[#dcd8ec]"
        )}
      >
        <span
          className={cn(
            "absolute top-[2px] left-[2px] size-[27px] rounded-full bg-white shadow-[0_2px_6px_rgb(16_40_139/0.25)] transition-transform duration-200 ease-out",
            on && "translate-x-5"
          )}
        />
      </span>
    </button>
  )
}

/** Clue's workspaces in the navigation: one Clue everywhere — what changes is what he specialises in and what he
    knows, not who he is. Each opens the conversation in that context and asks him about it. */
const WORKSPACES = [
  { label: "Shopping", say: "shop", tone: "shop" },
  { label: "Services", say: "services", tone: "services" },
  { label: "Health & Care", say: "find a vet", tone: "lost" },
  { label: "Adoption & Adaptation", say: "adoption", tone: "adoption" },
  { label: "Lost & Found", say: "lost and found", tone: null },
  { label: "Community", say: "community", tone: null },
] as const

/** Digital look: four workspaces in the computer's topic colours (Home's glass topic cards: surface, and a stronger
    hover) — the others, and the Friendly look, stay plain */
const TONE = {
  lost: { "--glass": "#d6def8", "--glass-hover": "#879eff" },
  adoption: { "--glass": "#f5d8fa", "--glass-hover": "#eaa5ef" },
  services: { "--glass": "#cdeadb", "--glass-hover": "#90d5b4" },
  shop: { "--glass": "#dfd9fc", "--glass-hover": "#b8a0f3" },
} as Record<string, React.CSSProperties>

type Topic = { label: string; say: string; n: number }

/** The navigation's foot: the two looks, as their Clues */
const LOOK_AVATARS = [
  {
    id: "fluffy",
    label: "Friendly look",
    src: "/assets/mobile/clue-hello.png",
    w: 46,
    h: 42,
  },
  {
    id: "glass",
    label: "Digital look",
    src: "/assets/desktop/clue-chat-avatar.png",
    w: 48,
    h: 48,
  },
] as const

/** Phone, AI Mode: the conversation with Clue is the whole screen, as in the ChatGPT or Claude apps — no window
    inside it. It lives in the root layout (as the computer's Clue column), so it is one conversation from page to
    page; there is no room on a phone for the page and Clue side by side, so the switch goes from one to the other, and
    Clue keeps the context of what you are doing ("Working on · Adoption"). As on the computer:
    - he never opens a page by himself: he gives the link, and a tap on it opens that page (Classic Mode);
    - going back to Classic Mode shows the page his last answer was about.
    The round button on the left opens his navigation: you, your pets and his workspaces — each a conversation in its
    context. The greeting opens the conversation and scrolls away with it; the tab bar stays under it. */
export function PhoneClue() {
  const mode = usePhoneMode()
  const s = useBuddy()
  const ready = useHydrated()
  const router = useRouter()
  const path = usePathname()
  const off = path.startsWith("/chat")
  const on = ready && mode === "ai" && !off
  // Classic Mode: the same conversation, with a small Clue who guides you through the page
  const mini = ready && mode === "classic" && !off
  // not over Home (Clue's own line is the page there): he waits in the tab bar instead — on a phone he is always on
  // the page or in the tab bar
  const floats = path !== "/"
  // opened once, the conversation is kept (hidden in Classic Mode), as the computer's hidden column keeps it
  const [used, setUsed] = useState(false)
  if ((on || mini) && !used) setUsed(true)
  const screen = useRef<HTMLDivElement>(null)
  const [menu, setMenu] = useState(false)
  // the line under "Clue · Chat": whether his words come from the local model on this device
  const [status, setStatus] = useState<ClueStatus | null | undefined>()
  useEffect(() => {
    if (!on || status !== undefined) return
    let live = true
    clueStatus().then((st) => live && setStatus(st))
    return () => {
      live = false
    }
  }, [on, status])
  // New conversation starts Clue over; a workspace (or a pet) says what he is working on and asks him about it
  const [conv, setConv] = useState(0)
  const [topic, setTopic] = useState<Topic | null>(null)
  // Classic: his sheet shows his latest words; opened, more of the conversation
  const [big, setBig] = useState(false)
  // Classic: Clue waits small in the corner ("Tap me"); a tap opens his sheet over the page's foot
  const [open, setOpen] = useState(false)
  // the page's own "Ask Clue" (the lost report's form) opens the sheet too
  useEffect(() => {
    const show = () => setOpen(true)
    window.addEventListener(OPEN_CLUE_EVENT, show)
    return () => window.removeEventListener(OPEN_CLUE_EVENT, show)
  }, [])
  // in AI Mode he is the screen; back in Classic he waits small again
  if (!mini && open) setOpen(false)
  const sheet = mini && open
  // another page: Clue works on that page now (as on the computer, where the side panel's topic gives way to it)
  const [seen, setSeen] = useState(path)
  if (seen !== path) {
    setSeen(path)
    setTopic(null)
    // a new page opens with Clue small again
    setBig(false)
    setOpen(false)
  }
  // the page Clue's last answer is about
  const discussed = useRef<string | null>(null)
  const onDiscuss = useCallback((p: string | null) => {
    discussed.current = p
  }, [])
  // another page (his link, or the tab bar): you see it, in Classic Mode — he goes along, small, and the conversation stays
  const wasPath = useRef(path)
  const moved = useRef(false)
  useEffect(() => {
    if (wasPath.current === path) return
    wasPath.current = path
    if (readPhoneMode() === "ai") {
      moved.current = true
      setPhoneMode("classic")
    }
  }, [path])
  // back to Classic Mode with the switch: the page his last answer was about opens (if it isn't this one)
  const wasOn = useRef(on)
  useEffect(() => {
    if (wasOn.current && !on && ready) {
      const d = discussed.current
      if (!moved.current && d && d !== path) router.push(d)
      moved.current = false
    }
    wasOn.current = on
  }, [on, ready, path, router])
  // the page under it doesn't scroll, and the small floating Clue steps aside (he is the whole screen now)
  useEffect(() => {
    const html = document.documentElement
    if (on) html.dataset.phoneMode = "ai"
    else if (mini) html.dataset.phoneMode = "classic"
    else delete html.dataset.phoneMode
  }, [on, mini])
  // Classic, his sheet open: the page keeps room under its end for the small Clue (globals.css: --phone-guide-h), and his latest
  // words are in sight (the conversation scrolled to its end)
  useEffect(() => {
    const el = screen.current
    if (!sheet || !el) return
    const html = document.documentElement
    const fit = () =>
      html.style.setProperty("--phone-guide-h", `${el.offsetHeight}px`)
    fit()
    const ro = new ResizeObserver(fit)
    ro.observe(el)
    requestAnimationFrame(() =>
      el.querySelectorAll<HTMLElement>("*").forEach((x) => {
        if (
          x.scrollHeight > x.clientHeight + 4 &&
          getComputedStyle(x).overflowY !== "visible"
        )
          x.scrollTop = x.scrollHeight
      })
    )
    return () => {
      ro.disconnect()
      html.style.removeProperty("--phone-guide-h")
    }
  }, [sheet, big, path])
  if (!used || off) return null
  const context = topic?.label ?? contextOf(path)
  const ask = (t: { label: string; say: string }) => {
    setTopic((o) => ({ ...t, n: (o?.n ?? 0) + 1 }))
    setMenu(false)
  }
  const need = s.profile ? attention(s, s.pets, router)[0] : undefined
  // the screen's head (Figma M · 07 · Chat with Clue, 1980:8197): back to the page in Classic Mode, then Clue
  // with his laptop, "Clue · Chat" and whether the local AI is on
  const head = (
    <div className="flex shrink-0 flex-col gap-1.5 px-5 pb-3.5">
      <button
        type="button"
        onClick={() => setPhoneMode("classic")}
        className="flex w-fit cursor-pointer items-center gap-1 text-[13px] leading-[18px] font-semibold text-[#a5a1be] outline-none hover:text-[#8176b8] focus-visible:shadow-[0_0_0_3px_#765f9a]"
      >
        <span aria-hidden className="text-[10px]">
          ‹
        </span>
        {contextOf(path)}
      </button>
      <div className="flex items-center gap-2.5">
        <Clue state="thinking" width={56} alt="" className="shrink-0" />
        <div className="min-w-0">
          <h1 className="text-[18px] leading-6 font-semibold text-[#050133]">
            Clue · Chat
          </h1>
          <p className="text-[14px] leading-4 text-[#514b7a]">
            {status === undefined
              ? "Your AI guide · runs on this device"
              : status?.ok
                ? `Your AI guide · ${status.model} on this device`
                : "Your AI guide · local AI off, simple replies"}
          </p>
        </div>
      </div>
    </div>
  )
  // something real to keep in mind (the profile's "What needs your attention"): Clue mentions the first one, at the
  // top of the conversation; with nothing, his hello and what to try are enough
  const greeting =
    need && !topic ? (
      <div className="flex flex-col gap-1.5 px-3.5 pt-1 pb-2">
        <span className="text-[13px] leading-[18px] font-semibold text-[#514b7a]">
          Something to keep in mind
        </span>
        <b className="text-[16px] leading-6 text-[#050133]">{need.title}</b>
        <p className="text-[14px] leading-5 text-[#514b7a]">{need.text}</p>
        {need.action &&
          (need.action.href ? (
            <Link
              href={need.action.href}
              onClick={need.action.onClick}
              className={NEED_BTN}
            >
              {need.action.label}
            </Link>
          ) : (
            <button
              type="button"
              onClick={need.action.onClick}
              className={NEED_BTN}
            >
              {need.action.label}
            </button>
          ))}
      </div>
    ) : undefined
  return (
    <>
      <div
        ref={screen}
        data-ai-screen
        data-mini={mini ? "" : undefined}
        className={cn(
          // the tab bar's height stays free under it (globals.css: html[data-tab-bar])
          "fixed inset-x-0 bottom-[var(--phone-tab-h,0px)] z-[15] flex flex-col bg-white md:hidden",
          on && "top-0",
          // Classic: a sheet over the page's foot — his latest words and the line; opened, more of the conversation
          sheet &&
            cn(
              "rounded-t-[24px] shadow-[0_-8px_24px_rgb(16_40_139/0.12)]",
              big ? "h-[62svh]" : "h-[300px]"
            ),
          !on && !sheet && "hidden"
        )}
      >
        {sheet && (
          <div className="mx-auto flex w-full max-w-[393px] shrink-0 items-center gap-1 px-3 pt-3 pb-1">
            <button
              type="button"
              aria-expanded={big}
              onClick={() => setBig(!big)}
              className="flex min-w-0 flex-1 cursor-pointer items-center gap-2.5 rounded-[14px] px-2 py-0.5 text-left outline-none focus-visible:shadow-[inset_0_0_0_3px_#765f9a]"
            >
              {/* the only Clue in the sheet (none in the conversation), facing the other way */}
              <span className="flex shrink-0">
                <Clue state="hello" width={34} alt="" />
              </span>
              <span className="min-w-0 flex-1 truncate text-[13px] leading-[18px] font-semibold text-[#514b7a]">
                <span className="look-fluffy">Clue</span>
                <span className="look-glass">AI-Clue</span> · Working on{" "}
                <b className="font-bold text-[#6b3fb0]">{context}</b>
              </span>
              <span className="sr-only">
                {big ? "Show less" : "Show more of the conversation"}
              </span>
              {big ? (
                <ChevronDown
                  size={22}
                  aria-hidden
                  className="shrink-0 text-[#8176b8]"
                />
              ) : (
                <ChevronUp
                  size={22}
                  aria-hidden
                  className="shrink-0 text-[#8176b8]"
                />
              )}
            </button>
            <button
              type="button"
              aria-label="Hide Clue"
              onClick={() => setOpen(false)}
              className="grid size-10 shrink-0 cursor-pointer place-items-center rounded-full text-[#8176b8] outline-none hover:bg-[#f2edfa] focus-visible:shadow-[0_0_0_3px_#765f9a]"
            >
              <X size={20} aria-hidden />
            </button>
          </div>
        )}
        <div className={cn("contents", mini && "hidden")}>
          <AppHeader
            lead={
              <button
                type="button"
                aria-label="Open Clue’s navigation"
                aria-expanded={menu}
                onClick={() => setMenu(true)}
                className="grid size-10 shrink-0 cursor-pointer place-items-center rounded-full bg-[#f2edfa] text-[#10288b] transition-colors hover:bg-[#e6daf8]"
              >
                <Menu size={22} strokeWidth={1.8} aria-hidden />
              </button>
            }
          />
          {/* AI Mode spans the phone's whole width, 20 px from its edges (Figma M · 07 · Chat with Clue) */}
          <div className="w-full px-5 pt-2">
            <ModeToggle className="w-full" />
          </div>
        </div>
        <div
          className={cn(
            "flex min-h-0 w-full flex-1 flex-col",
            mini && "mx-auto max-w-[393px]"
          )}
        >
          {path === REPORT_PATH && !topic ? (
            // the lost report: the report's own conversation — every answer goes into the form (Classic Mode), as in
            // the computer's Clue column beside it
            <ReportCluePanel
              compact={mini}
              card={!mini}
              className={cn("min-h-0 flex-1 px-5 pb-3", !mini && "mt-2")}
            />
          ) : (
            <>
              {!mini && head}
              <ClueDock
                key={conv}
                docked
                general
                phone
                chat={!mini}
                placeholder="Type a message…"
                context={context}
                say={topic ? { text: topic.say, n: topic.n } : undefined}
                onDiscuss={onDiscuss}
                intro={mini ? undefined : greeting}
                className="min-h-0 flex-1"
              />
            </>
          )}
        </div>
      </div>
      {/* Classic, folded: a small Clue over the page ("Tap me") — he can be dragged aside, or hidden */}
      {mini && !open && !floats && (
        <TabClue data-phone-clue="" onClick={() => setOpen(true)} />
      )}
      {mini && !open && floats && (
        <PhoneClueFloat
          data-phone-clue=""
          // the report and its Publish screen: the small Clue over "Ask Clue" (Figma M · L04, 1984:33258)
          ask={
            path === REPORT_PATH ||
            path === "/lost-found/lost/publish" ||
            path === "/lost-found/lost/searching"
          }
          onOpen={() => setOpen(true)}
        />
      )}
      {/* over everything, the tab bar too */}
      {menu && (
        <ClueNavigation
          guest={!s.profile}
          pets={s.pets}
          onClose={() => setMenu(false)}
          onNew={() => {
            setConv((c) => c + 1)
            setTopic(null)
            setMenu(false)
          }}
          onAsk={ask}
        />
      )}
    </>
  )
}

const NEED_BTN =
  "mt-1 inline-flex h-9 w-fit cursor-pointer items-center rounded-[12px] border border-[#ddcfef] bg-[#f2edfa] px-4 text-[13px] font-bold text-d-title transition-colors hover:bg-[#e9e0f8]"

/** AI Mode's navigation (the round button on the left): not a list of pages but Clue's contexts — you, each of your
    pets, his workspaces — each opens a conversation that already knows it. Then pinned conversations and history
    (none kept yet: no server), New conversation and Settings → Appearance. */
function ClueNavigation({
  guest,
  pets,
  onClose,
  onNew,
  onAsk,
}: {
  guest: boolean
  pets: { id: string; name: string; species?: string; breed?: string }[]
  onClose: () => void
  onNew: () => void
  onAsk: (t: { label: string; say: string }) => void
}) {
  const look = usePhoneLook()
  useEffect(() => {
    const esc = (e: KeyboardEvent) => e.key === "Escape" && onClose()
    document.addEventListener("keydown", esc)
    return () => document.removeEventListener("keydown", esc)
  }, [onClose])
  const head =
    "px-3 pb-1 text-[12px] leading-4 font-bold tracking-[0.6px] text-[#8e89ae] uppercase"
  const item =
    "flex min-h-10 w-full cursor-pointer items-center rounded-[12px] px-3 py-2 text-left text-[15px] font-semibold text-d-ink transition-colors hover:bg-[#f2edfa]"
  const note = "px-3 text-[14px] leading-[21px] text-d-secondary"
  const section = "flex flex-col gap-0.5 border-t border-line pt-4"
  return (
    <div className="fixed inset-0 z-[70] md:hidden">
      <button
        type="button"
        aria-label="Close the navigation"
        onClick={onClose}
        className="absolute inset-0 cursor-default bg-[#0b1d66]/25"
      />
      <nav
        aria-label="Clue’s navigation"
        className="absolute inset-y-0 left-0 flex w-[min(320px,86vw)] flex-col gap-4 overflow-y-auto [scrollbar-width:none] bg-white [&::-webkit-scrollbar]:hidden px-4 pt-5 pb-6 shadow-[8px_0_30px_rgb(16_40_139/0.18)]"
      >
        <div className="flex items-center justify-between px-1">
          {/* eslint-disable-next-line @next/next/no-img-element -- the wordmark */}
          <img
            src="/assets/mobile/buddy-wordmark.svg"
            alt="buddy"
            width={88}
            height={28}
            className="look-fluffy"
          />
          {/* eslint-disable-next-line @next/next/no-img-element -- the wordmark */}
          <img
            src="/assets/buddy-logo-glass.png"
            alt="buddy"
            width={80}
            height={26}
            className="look-glass h-[26px] w-auto"
          />
          <button
            type="button"
            aria-label="Close"
            onClick={onClose}
            className="grid size-10 cursor-pointer place-items-center rounded-full text-d-secondary hover:bg-[#f2edfa]"
          >
            <X size={22} strokeWidth={1.8} aria-hidden />
          </button>
        </div>
        <button
          type="button"
          onClick={onNew}
          className="flex h-11 w-full shrink-0 cursor-pointer items-center justify-center rounded-[14px] border-[1.5px] border-[#b08be4] bg-white px-4 text-[15px] font-bold text-[#6b3fb0] hover:border-[#8052c1] hover:bg-[#f2edfa]"
        >
          New conversation
        </button>
        {!guest && (
          <div className={section}>
            <b className={head}>You and your pets</b>
            <button
              type="button"
              className={item}
              onClick={() =>
                onAsk({ label: "Your profile", say: "my profile" })
              }
            >
              My profile
            </button>
            {pets.map((p) => (
              <button
                key={p.id}
                type="button"
                className={item}
                onClick={() =>
                  onAsk({ label: p.name, say: `tell me about ${p.name}` })
                }
              >
                {p.name}
              </button>
            ))}
            <Link
              href="/pets"
              onClick={onClose}
              className={cn(item, "text-[#6b3fb0]")}
            >
              Add a pet
            </Link>
          </div>
        )}
        <div className={section}>
          <b className={head}>AI workspaces</b>
          <button type="button" className={item} onClick={onNew}>
            General Assistant
          </button>
          {WORKSPACES.map((w) => (
            <button
              key={w.label}
              type="button"
              data-tone={w.tone ? "" : undefined}
              style={w.tone ? TONE[w.tone] : undefined}
              className={item}
              onClick={() => onAsk(w)}
            >
              {w.label}
            </button>
          ))}
        </div>
        {guest ? (
          <div className={section}>
            <b className={head}>History</b>
            <p className={note}>
              This conversation stays on this device. Sign in to keep your
              conversations.
            </p>
            <Link
              href="/signin"
              onClick={onClose}
              className={cn(item, "text-[#6b3fb0]")}
            >
              Sign in
            </Link>
          </div>
        ) : (
          <>
            <div className={section}>
              <b className={head}>Pinned conversations</b>
              <p className={note}>Pin a conversation to keep it here.</p>
            </div>
            <div className={section}>
              <b className={head}>Conversation history</b>
              <p className={note}>Your conversations will appear here.</p>
            </div>
          </>
        )}
        {/* the look: just the two Clues — a tap on one dresses the app in it (Friendly: the furry Clue; Digital: the
            glass AI-Clue) */}
        <div
          role="radiogroup"
          aria-label="Appearance"
          className="mt-auto flex items-center gap-3 border-t border-line px-1 pt-4"
        >
          {LOOK_AVATARS.map((l) => (
            <button
              key={l.id}
              type="button"
              role="radio"
              aria-checked={look === l.id}
              aria-label={l.label}
              title={l.label}
              onClick={() => setPhoneLook(l.id)}
              className="grid size-14 cursor-pointer place-items-center rounded-full transition-shadow outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#765f9a] aria-checked:bg-[#f2edfa] aria-checked:shadow-[0_0_0_2px_#b08be4]"
            >
              {/* eslint-disable-next-line @next/next/no-img-element -- small static picture */}
              <img src={l.src} alt="" width={l.w} height={l.h} />
            </button>
          ))}
        </div>
      </nav>
    </div>
  )
}

/* ---------- the small Clue over a page (phone) ---------- */

/** The tab bar's place for Clue, looked up once it's on the page (the tab bar may come after him) and again when the
    page changes under him. */
function useTabSlot() {
  const [slot, setSlot] = useState<HTMLElement | null>(null)
  useEffect(() => {
    const find = () => setSlot(document.getElementById(TAB_CLUE_SLOT))
    find()
    const watch = new MutationObserver(find)
    watch.observe(document.body, { childList: true, subtree: true })
    return () => watch.disconnect()
  }, [])
  return slot
}

/** Clue as an icon in the tab bar, between Adoption and Services, named as the tabs are: when he isn't over the page
    (hidden with his ×, or on Home) he's here, so he's always within reach. */
function TabClue({
  onClick,
  ...rest
}: {
  onClick: () => void
  "data-phone-clue"?: string
  "data-clue-own"?: string
}) {
  const slot = useTabSlot()
  return slot
    ? createPortal(
        <button
          type="button"
          {...rest}
          aria-label="Show Clue"
          onClick={onClick}
          className="group flex cursor-pointer flex-col items-center text-[12px] font-semibold tracking-[-0.55px] text-[#8e89ae] outline-none focus-visible:rounded-[12px] focus-visible:shadow-[0_0_0_3px_#765f9a] md:hidden"
        >
          {/* mirrored, as the small Clue over the page */}
          {/* (the Digital look's glass Clue already faces left: turned back) */}
          <span className="grid h-[34px] w-[52px] -scale-x-100 place-items-center [&_.clue-glass]:[transform:scaleX(-1)]">
            <Clue
              state="hello"
              width={34}
              alt=""
              className="transition-transform group-active:scale-90"
            />
          </span>
          Clue
        </button>,
        slot
      )
    : null
}

/** Phone: Clue waiting small over the page — "Tap me" in a white speech bubble, Clue turned towards it. A tap opens
    him; a drag moves him out of the way (he stays there, on every page); the plain × on his other side (away from
    the bubble, never over him) hides him, and then he's an icon in the tab bar, between Adoption and Services: a tap
    brings him back — he's on the page or in the tab bar, never both. On the lost report he sits on a lilac
    "Ask Clue" with a small round × on its corner (Figma M · L04). Where he is and whether he's hidden stay on this
    device. */
export function PhoneClueFloat({
  onOpen,
  ask = false,
  ...rest
}: {
  onOpen: () => void
  /** the lost report (Figma M · L04): Clue sits on an "Ask Clue" button, above the form's Continue */
  ask?: boolean
  "data-phone-clue"?: string
  "data-clue-own"?: string
}) {
  const [st, setSt] = useState<FloatState>({})
  useEffect(() => {
    const sync = () => setSt(readFloat())
    sync()
    window.addEventListener(FLOAT_EVENT, sync)
    return () => window.removeEventListener(FLOAT_EVENT, sync)
  }, [])
  const box = useRef<HTMLDivElement>(null)
  const drag = useRef<{
    dx: number
    dy: number
    sx: number
    sy: number
    moved: boolean
  } | null>(null)
  const [live, setLive] = useState<{ x: number; y: number } | null>(null)
  // kept on screen (his size about 200 × 110: the bubble, Clue and the ×)
  const clamp = (x: number, y: number, w = 200, h = 110) => ({
    x: Math.min(Math.max(4, x), window.innerWidth - w - 4),
    y: Math.min(Math.max(60, y), window.innerHeight - h - 8),
  })
  const at =
    live ??
    (st.x !== undefined && st.y !== undefined ? clamp(st.x, st.y) : null)
  // hidden with his ×: he's an icon in the tab bar instead, between Adoption and Services, named as the tabs are;
  // a tap brings him back over the page. Never both: on the page or in the tab bar.
  if (st.hidden)
    return (
      <TabClue
        {...rest}
        onClick={() => writeFloat({ ...readFloat(), hidden: false })}
      />
    )
  // the cloud goes to the side with room
  const left = at ? at.x < window.innerWidth / 2 - 40 : false
  return (
    <div
      ref={box}
      {...rest}
      data-ask-float={ask || undefined}
      style={
        at
          ? { left: at.x, top: at.y, right: "auto", bottom: "auto" }
          : undefined
      }
      className={cn(
        "fixed right-2 bottom-[calc(var(--phone-tab-h,0px)+12px)] z-[16] flex items-end md:hidden",
        left && "flex-row-reverse"
      )}
    >
      <div
        role="button"
        tabIndex={0}
        aria-label="Talk to Clue — drag to move him"
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault()
            onOpen()
          }
        }}
        onPointerDown={(e) => {
          const r = box.current!.getBoundingClientRect()
          drag.current = {
            dx: e.clientX - r.left,
            dy: e.clientY - r.top,
            sx: e.clientX,
            sy: e.clientY,
            moved: false,
          }
          e.currentTarget.setPointerCapture(e.pointerId)
        }}
        onPointerMove={(e) => {
          const g = drag.current
          if (!g) return
          if (
            !g.moved &&
            Math.abs(e.clientX - g.sx) + Math.abs(e.clientY - g.sy) < 8
          )
            return
          g.moved = true
          const r = box.current?.getBoundingClientRect()
          setLive(
            clamp(e.clientX - g.dx, e.clientY - g.dy, r?.width, r?.height)
          )
        }}
        onPointerUp={() => {
          const g = drag.current
          drag.current = null
          if (!g) return
          if (!g.moved) return onOpen()
          if (live) writeFloat({ ...readFloat(), x: live.x, y: live.y })
          setLive(null)
        }}
        onPointerCancel={() => {
          drag.current = null
          setLive(null)
        }}
        className={cn(
          "group flex cursor-grab touch-none items-end outline-none select-none focus-visible:rounded-[18px] focus-visible:shadow-[0_0_0_3px_#765f9a] active:cursor-grabbing",
          left && "flex-row-reverse"
        )}
      >
        {ask && (
          // Figma M · L04: small Clue on top of a lilac "✧ Ask Clue" button
          <span className="flex flex-col items-end">
            <span
              className={cn(
                "pointer-events-none mr-2.5 -mb-1 flex",
                !left && "-scale-x-100",
                "[&_.clue-glass]:[transform:scaleX(-1)] [&_.clue-glass]:[filter:none]"
              )}
            >
              <Clue
                state="hello"
                width={46}
                alt=""
                className="transition-transform group-active:scale-95"
              />
            </span>
            <span className="flex h-[37px] items-center gap-2 rounded-[14px] bg-[#e7dffa] px-4 text-[14px] font-bold text-[#050133] shadow-[0_6px_12px_rgb(16_40_139/0.1)] group-hover:bg-[#ddd0f8]">
              {/* eslint-disable-next-line @next/next/no-img-element -- small static icon */}
              <img
                src="/assets/mobile/sparkles-small.svg"
                alt=""
                width={15}
                height={15}
              />
              Ask Clue
            </span>
          </span>
        )}
        {/* his words: a white speech bubble with a soft navy shadow (as Clue's chat), its tail towards him */}
        <span
          className={cn(
            ask && "hidden",
            "mb-9 rounded-[18px] bg-white px-3.5 py-2 text-[14px] leading-[18px] font-semibold text-[#6b3fb0] drop-shadow-[0_6px_12px_rgb(16_40_139/0.14)]",
            left ? "speech-left rounded-bl-md" : "speech-right rounded-br-md"
          )}
        >
          Tap me
        </span>
        {/* he looks at his bubble: mirrored when it is on his left */}
        <span
          className={cn(
            "pointer-events-none flex",
            !left && "-scale-x-100",
            // the Digital look's glass Clue already faces left (turned back), and has no shadow: the faint haze
            // round his picture would show as a square
            "[&_.clue-glass]:[transform:scaleX(-1)] [&_.clue-glass]:[filter:none]",
            ask && "hidden"
          )}
        >
          <Clue
            state="hello"
            width={72}
            alt=""
            className="drop-shadow-[0_8px_14px_rgb(91_75_196/0.22)] transition-transform group-active:scale-95"
          />
        </span>
      </div>
      {ask && <ClueCloseDot className="absolute right-[-6px] bottom-[27px]" />}
      {/* hide him: a plain × on his other side, away from the bubble */}
      <button
        type="button"
        aria-label="Hide Clue"
        hidden={ask}
        onClick={hidePhoneClue}
        className="-mx-1 grid size-8 shrink-0 cursor-pointer place-items-center self-start rounded-full text-[#a5a1be] outline-none hover:text-[#6b3fb0] focus-visible:shadow-[0_0_0_3px_#765f9a]"
      >
        <X size={18} strokeWidth={2} aria-hidden />
      </button>
    </div>
  )
}
