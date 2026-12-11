"use client"

import dynamic from "next/dynamic"
import Link from "next/link"
import { usePathname, useRouter } from "next/navigation"
import { useCallback, useEffect, useRef, useState } from "react"
import { ChevronsLeftRight, Maximize2, Minimize2, X } from "lucide-react"

import { cn } from "@/lib/utils"
import { useBuddy } from "@/lib/store"
import { ClueDock } from "@/components/buddy/ai"
import { REPORT_PATH } from "@/lib/guide"
import {
  CLUE_GRIP,
  CLUE_MIN,
  clueCol as col,
  saveClueView,
  type ClueMode,
  type ClueView,
} from "@/lib/clue-view"

// only the lost report page needs it: loaded there
const ReportCluePanel = dynamic(
  () =>
    import("@/components/buddy/report-screen").then((m) => m.ReportCluePanel),
  { ssr: false }
)
import { PlusIcon } from "@/components/buddy/icons"
import {
  CLUE_PANEL_EVENT,
  TOGGLE_CLUE_PANEL_EVENT,
  EXPAND_CLUE_EVENT,
} from "@/components/buddy/desktop"

/* Computer (≥ 1280 px): Buddy as one hybrid workspace (Figma 1968:13970, D01 "Split Workspace — Default").
   The page's visual workspace and Clue's workspace sit side by side under the shared header — not a site with a chat
   window stuck on top of it. Clue's column lives in the root layout, so it stays open from page to page: his links
   and buttons change only the page on the left, and the conversation goes on. Between them a divider that can be
   dragged (or moved with the arrow keys). Three states:
   - split (default): the page on the left, Clue on the right — the assistant beside the work, never covering it
     (the page makes room: globals.css, html[data-clue-panel]);
   - hidden: × gives the page the whole width; the header's AI-Clue brings Clue back;
   - expanded: Clue takes the whole width for a longer conversation; "collapse" puts him back.
   Not on the full chat (it is the conversation itself). Phones and tablets don't get this: they keep their own layout. */

const MIN = CLUE_MIN
const GRIP = CLUE_GRIP
type Mode = ClueMode

/** What Clue is working on, from the page on the left (phone: the page under AI Mode) */
export function contextOf(path: string) {
  if (path === "/") return "Home"
  if (path.startsWith("/lost-found/reports")) return "Lost & found reports"
  if (path.startsWith("/lost-found/lost")) return "Lost pet report"
  if (path.startsWith("/lost-found/found")) return "Found animal report"
  if (path.startsWith("/lost-found")) return "Lost & Found"
  if (path.startsWith("/adoption")) return "Adoption"
  if (path.startsWith("/services")) return "Services & Care"
  if (path.startsWith("/shop")) return "Shop"
  if (path.startsWith("/pets")) return "My pets"
  if (path.startsWith("/profile") || path.startsWith("/account"))
    return "Your profile"
  if (path.startsWith("/where-to")) return "Where to?"
  if (path.startsWith("/signin")) return "Sign in"
  if (path.startsWith("/signup")) return "Create account"
  return "This page"
}

/** The expanded conversation's side panel: what Clue can help with, and the message each one sends */
const TOPICS = [
  { label: "Lost & Found", say: "lost and found" },
  { label: "Adoption", say: "adoption" },
  { label: "Services & Care", say: "services" },
  { label: "Shop", say: "shop" },
] as const

/** `initial`: how the column was left (the cookie, read by the server) — a reload keeps it: hidden, split or expanded */
export function ClueWorkspace({ initial }: { initial: ClueView }) {
  const path = usePathname()
  const off = path.startsWith("/chat")
  const s = useBuddy()
  const [mode, setMode] = useState<Mode>(initial.mode)
  const [w, setW] = useState(initial.w)
  useEffect(() => saveClueView({ mode, w }), [mode, w])
  const drag = useRef(false)
  const router = useRouter()
  // the page Clue's last answer is about: when he is folded away (collapsed to the side, or closed), it opens on the
  // left — so the person sees what they were just talking about
  const discussed = useRef<string | null>(null)
  const here = useRef(path)
  useEffect(() => {
    here.current = path
  }, [path])
  const modeNow = useRef(mode)
  useEffect(() => {
    modeNow.current = mode
  }, [mode])
  const onDiscuss = useCallback((p: string | null) => {
    discussed.current = p
  }, [])
  const showDiscussed = useCallback(() => {
    const d = discussed.current
    if (d && d !== here.current) router.push(d)
  }, [router])
  // New conversation starts Clue over; a topic in the side panel says what he is working on and asks him about it
  const [conv, setConv] = useState(0)
  const [topic, setTopic] = useState<{
    label: string
    say: string
    n: number
  } | null>(null)
  // another page: the expanded conversation goes back to the side, so the page that was asked for is seen
  const [seen, setSeen] = useState(path)
  if (seen !== path) {
    setSeen(path)
    setTopic(null)
    if (mode === "expanded") setMode("split")
  }

  // "Ask Clue anything" (Lost & Found's Something else): the column opens expanded
  useEffect(() => {
    const expand = () => setMode("expanded")
    window.addEventListener(EXPAND_CLUE_EVENT, expand)
    return () => window.removeEventListener(EXPAND_CLUE_EVENT, expand)
  }, [])

  // the header's AI-Clue: hides Clue's column, or brings it back
  useEffect(() => {
    const toggle = () => {
      if (modeNow.current === "hidden") return setMode("split")
      showDiscussed()
      setMode("hidden")
    }
    window.addEventListener(TOGGLE_CLUE_PANEL_EVENT, toggle)
    return () => window.removeEventListener(TOGGLE_CLUE_PANEL_EVENT, toggle)
  }, [showDiscussed])

  // the page makes room for the column (globals.css), and the header's AI-Clue steps back while it is open
  useEffect(() => {
    const html = document.documentElement
    if (off) delete html.dataset.cluePanel
    else html.dataset.cluePanel = mode
    html.style.setProperty("--clue-w", `calc(${col(w)} + ${GRIP}px)`)
    window.dispatchEvent(new Event(CLUE_PANEL_EVENT))
  }, [mode, w, off])
  useEffect(
    () => () => {
      delete document.documentElement.dataset.cluePanel
      window.dispatchEvent(new Event(CLUE_PANEL_EVENT))
    },
    []
  )

  if (off) return null
  // hidden: out of sight, but kept, so the conversation is still there when he comes back
  const gone = mode === "hidden"

  // Clue's column: at least 320 px, at most half the window
  const fit = (x: number) =>
    Math.round(
      Math.min(Math.max(x, MIN), Math.max(MIN, window.innerWidth * 0.5))
    )

  // the usual window buttons: expand / collapse (two arrows) and × to hide
  const btn =
    "grid size-9 cursor-pointer place-items-center rounded-full text-d-secondary transition-colors hover:bg-white/80 hover:text-d-ink focus-visible:outline-2 focus-visible:outline-[#8052c1]"
  const big = mode === "expanded"

  return (
    <>
      {!big && !gone && (
        // the divider: drag it to give the page or Clue more room
        <div
          role="separator"
          aria-orientation="vertical"
          aria-label="Resize Clue’s workspace"
          aria-valuenow={w}
          aria-valuemin={MIN}
          tabIndex={0}
          style={{ right: col(w), width: GRIP }}
          onPointerDown={(e) => {
            drag.current = true
            e.currentTarget.setPointerCapture(e.pointerId)
          }}
          onPointerMove={(e) =>
            drag.current && setW(fit(window.innerWidth - e.clientX - GRIP / 2))
          }
          onPointerUp={() => (drag.current = false)}
          onKeyDown={(e) => {
            if (e.key === "ArrowLeft") setW((v) => fit(v + 24))
            if (e.key === "ArrowRight") setW((v) => fit(v - 24))
          }}
          className="group fixed top-[72px] bottom-0 z-20 hidden cursor-col-resize touch-none items-center justify-center outline-none xl:flex"
        >
          {/* not a bar (it looked like the page's scrollbar beside it): a small round glass handle with ⟷ arrows */}
          <span className="grid size-7 place-items-center rounded-full border border-[rgb(148_140_170/0.35)] bg-[linear-gradient(180deg,rgb(255_255_255/0.9),rgb(234_232_241/0.85))] text-[#8a82a6] shadow-[0_2px_6px_rgb(81_75_122/0.12),inset_0_1px_0_rgb(255_255_255/0.7)] backdrop-blur-[12px] transition-colors group-hover:border-[#b08be4] group-hover:text-[#8052c1] group-focus-visible:border-[#8052c1] group-focus-visible:text-[#8052c1] group-active:text-[#8052c1]">
            <ChevronsLeftRight className="size-4" strokeWidth={2} aria-hidden />
          </span>
        </div>
      )}
      <aside
        aria-label="Clue’s workspace"
        // the page makes room for it from this (globals.css) — already in the server's HTML, so from the first paint
        data-clue-column={big ? "expanded" : gone ? "hidden" : "split"}
        style={big ? undefined : { width: col(w) }}
        className={cn(
          "fixed top-[72px] right-0 bottom-0 z-20 hidden py-6 pr-6",
          !gone && "xl:flex",
          big && "left-0 bg-white pl-6"
        )}
      >
        {/* the rounded glass plate, like the topic cards on the page (lilac glass) */}
        <div
          style={{
            backgroundImage:
              "linear-gradient(125.8deg, rgb(255 255 255 / 0.85) 13.4%, rgb(255 255 255 / 0.35) 51.5%, rgb(255 255 255 / 0.2) 86.6%), linear-gradient(#e6e0fc, #e6e0fc)",
          }}
          className="relative flex min-h-0 flex-1 flex-col rounded-[40px] border-[1.5px] border-white/70 px-6 pt-6 pb-5 shadow-[var(--d-shadow),inset_0_1px_5px_rgb(255_255_255/0.55)]"
        >
          <div className="absolute top-5 right-5 z-10 flex items-center gap-1">
            <button
              type="button"
              aria-label={
                big ? "Collapse Clue to the side panel" : "Expand Clue"
              }
              title={big ? "Collapse to the side panel" : "Expand"}
              className={btn}
              onClick={() => {
                // collapsing: the page you were talking about opens beside him
                if (big) showDiscussed()
                setMode(big ? "split" : "expanded")
              }}
            >
              {big ? (
                <Minimize2 size={18} strokeWidth={2} />
              ) : (
                <Maximize2 size={18} strokeWidth={2} />
              )}
            </button>
            <button
              type="button"
              aria-label="Hide Clue"
              title="Hide Clue · the page takes the whole width"
              className={btn}
              onClick={() => {
                // closing: the page you were talking about is the one you see
                showDiscussed()
                setMode("hidden")
              }}
            >
              <X size={20} strokeWidth={2} />
            </button>
          </div>
          <div className="flex min-h-0 flex-1">
            {big && (
              <SidePanel
                guest={!s.profile}
                pets={s.pets}
                onNew={() => (setConv((c) => c + 1), setTopic(null))}
                onTopic={(t) => setTopic((o) => ({ ...t, n: (o?.n ?? 0) + 1 }))}
              />
            )}
            {/* the lost report: Clue's column is the report's conversation, and the form on the page fills in. Expanded,
                it is the same conversation — the report's — on the whole width, not a new empty chat */}
            {path === REPORT_PATH ? (
              <ReportCluePanel wide={big} className="w-full flex-1" />
            ) : (
              <ClueDock
                key={conv}
                onDiscuss={onDiscuss}
                docked
                context={topic?.label ?? contextOf(path)}
                say={topic ? { text: topic.say, n: topic.n } : undefined}
                className={cn(
                  "w-full flex-1",
                  big && "mx-auto max-w-[860px] pl-10"
                )}
              />
            )}
          </div>
        </div>
      </aside>
    </>
  )
}

/** Expanded conversation (Clue on the whole width): the side panel on the left, as in other AI chats.
    - Everyone: New conversation, and "Ask Clue about" — Lost & Found, Adoption, Services & Care, Shop.
    - Signed in: your profile and each of your pets; pinned conversations and history (none saved yet: no server).
    - Guest: no history — the conversation stays on this device; at the bottom, sign in or create an account to keep
      conversations and let Clue know your pets. */
function SidePanel({
  guest,
  pets,
  onNew,
  onTopic,
}: {
  guest: boolean
  pets: { id: string; name: string }[]
  onNew: () => void
  onTopic: (t: { label: string; say: string }) => void
}) {
  const head =
    "text-[12px] leading-4 font-bold tracking-[0.6px] text-[#8e89ae] uppercase"
  const item =
    "flex h-10 w-full cursor-pointer items-center rounded-[12px] px-3 text-left text-[15px] font-semibold text-d-ink transition-colors hover:bg-white/80"
  const note = "px-3 text-[14px] leading-[21px] text-d-secondary"
  return (
    <nav
      aria-label="Clue’s conversations"
      className="flex w-[260px] shrink-0 flex-col gap-7 overflow-y-auto border-r border-[#ddd3f3] pr-6"
    >
      <button
        type="button"
        onClick={onNew}
        className="flex h-11 w-full cursor-pointer items-center gap-2 rounded-[14px] border-[1.5px] border-[#b08be4] bg-white px-4 text-[15px] font-bold text-[#6b3fb0] hover:border-[#8052c1] hover:bg-d-hover hover:text-d-ink"
      >
        <PlusIcon size={18} />
        New conversation
      </button>
      {!guest && (
        <div className="flex flex-col gap-1">
          <b className={cn(head, "px-3 pb-1")}>You and your pets</b>
          <Link href="/profile" className={item}>
            Your profile
          </Link>
          {pets.map((p) => (
            <Link key={p.id} href={`/pets/${p.id}`} className={item}>
              {p.name}
            </Link>
          ))}
        </div>
      )}
      <div className="flex flex-col gap-1">
        <b className={cn(head, "px-3 pb-1")}>Ask Clue about</b>
        {TOPICS.map((t) => (
          <button
            key={t.label}
            type="button"
            className={item}
            onClick={() => onTopic(t)}
          >
            {t.label}
          </button>
        ))}
      </div>
      {guest ? (
        <div className="flex flex-col gap-1">
          <b className={cn(head, "px-3 pb-1")}>History</b>
          <p className={note}>
            This conversation stays on this device. Sign in to keep your
            conversations.
          </p>
        </div>
      ) : (
        <>
          <div className="flex flex-col gap-1">
            <b className={cn(head, "px-3 pb-1")}>Pinned</b>
            <p className={note}>Pin a conversation to keep it here.</p>
          </div>
          <div className="flex flex-col gap-1">
            <b className={cn(head, "px-3 pb-1")}>History</b>
            <p className={note}>Your conversations will appear here.</p>
          </div>
        </>
      )}
      {guest && (
        // as in other AI chats when you're not signed in: what an account adds, and the way in
        <div className="mt-auto flex flex-col gap-3 px-3 pb-1">
          <b className="text-[17px] leading-6 font-bold text-d-ink">
            Save your conversations
          </b>
          <p className="text-[14px] leading-[21px] text-d-secondary">
            Sign in so Clue remembers your chats and knows your pets.
          </p>
          <div className="flex items-center gap-4">
            <Link
              href="/signin"
              className="inline-flex h-10 shrink-0 items-center rounded-[12px] bg-navy px-5 text-[15px] font-bold whitespace-nowrap text-white hover:bg-[#0c1f6e]"
            >
              Sign in
            </Link>
            <Link
              href="/signup"
              className="text-[15px] font-bold whitespace-nowrap text-navy underline underline-offset-4"
            >
              Create account
            </Link>
          </div>
        </div>
      )}
    </nav>
  )
}
