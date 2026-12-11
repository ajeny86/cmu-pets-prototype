"use client"

import {
  asksAboutSharing,
  SHARE_OPEN_EVENT,
  shareAnswer,
  shareNeeds,
} from "@/lib/share-needs"
import Image from "next/image"
import Link from "next/link"
import { usePathname, useRouter } from "next/navigation"
import { useEffect, useEffectEvent, useMemo, useRef, useState } from "react"

import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import { Clue } from "@/components/buddy/clue"
import {
  ClueCalm,
  clueX,
  DESK_CLUE_DOCK_AT,
  DESK_HELP_BUTTON,
  DESK_INPUT_STATES,
  DESK_SEND,
  DeskChatHead,
  deskChat,
  DESK_CHAT_ACTION,
  OPEN_CLUE_EVENT,
  OPEN_CLUE_FALLBACK_EVENT,
  SendGlyph,
} from "@/components/buddy/desktop"
import { ArrowRightIcon } from "@/components/buddy/icons"
import { MicButton } from "@/components/buddy/kit"
import {
  goFound,
  openReport,
  planFollowUp,
  planMessage,
  REPORT_PATH,
  saysNo,
  saysYes,
  startLostReport,
  type Plan,
} from "@/lib/guide"
import { openDraft } from "@/lib/drafts"
import { lostPathFor } from "@/lib/pet-status"
import { applyEdit, askNewName, askRename, fillEdit } from "@/lib/edit-intent"
import { getState, type ChatMsg } from "@/lib/store"
import { activeMatches, SEARCH } from "@/lib/lost-search"
import { clueStatus, pickAction, streamClue } from "@/lib/ai/clue-chat"
import { pageActions, press } from "@/lib/page-actions"
import { reportChoiceOn, setNotMine, setSaved } from "@/lib/report-choices"
import { toast } from "@/lib/toast"
import { setPhoneMode } from "@/lib/phone-mode"
import { ENGLISH_ONLY, notEnglish, toEnglish } from "@/lib/english"
import {
  CONTACT_MESSAGE,
  contactForm,
  contactNeeds,
  detailsIn,
  toMessage,
  fillContact,
  formDetailsIn,
  needWords,
} from "@/lib/contact-fill"

/* AI components. Pink is reserved for Clue, the AI guide (Figma sheet: "a pink for AI"). */

/** Clue standing on the page with a speech bubble (Home). */
export function ClueGreeting({
  title = (
    <>
      Hi! I’m <em className="text-pink not-italic">Clue</em>.
    </>
  ),
  children = "Tell me what you need. I’ll help you find the right information and guide you step by step.",
  className,
}: {
  title?: React.ReactNode
  children?: React.ReactNode
  className?: string
}) {
  return (
    <div className={cn("flex items-center gap-1.5", className)}>
      <Clue
        state="hello"
        width={128}
        priority
        className="-ml-2 drop-shadow-[0_10px_12px_rgb(91_75_196/0.18)]"
      />
      <div className="relative flex-1 rounded-[22px_22px_22px_8px] bg-frost px-3.5 pt-3 pb-[13px] shadow-soft before:absolute before:top-[30px] before:-left-1.5 before:size-3.5 before:rotate-45 before:rounded-[3px] before:bg-frost">
        <h2 className="relative text-section">{title}</h2>
        <p className="relative mt-1 text-[13px] leading-[18px] text-muted-foreground">
          {children}
        </p>
      </div>
    </div>
  )
}

const TRY = [
  "I lost my pet",
  "I found an animal",
  "Find a vet",
  "I want to adopt",
]

/** The message box on Home: type or dictate (the words appear in the box as you speak), then send.
    Clue reads it (lib/guide.ts planMessage): goes to the right place with what you said, or asks first. */
export function AskPill({
  placeholder = "Tell me what you need…",
  className,
  onSend,
}: {
  placeholder?: string
  className?: string
  /** Instead of Clue's routing (other pages). */
  onSend?: (text: string) => void
}) {
  const router = useRouter()
  const [v, setV] = useState("")
  const [ask, setAsk] = useState<Exclude<Plan, { kind: "go" }> | null>(null)
  const box = useRef<HTMLTextAreaElement>(null)
  const send = (t = v) => {
    // Cyrillic (a voice note heard in Russian, a Russian keyboard) is read as the closest English
    const text = toEnglish(t.trim())
    if (!text) {
      toast("Tell Clue what happened — or what you’re looking for")
      return
    }
    setV("")
    if (notEnglish(text)) return setAsk({ kind: "did", say: ENGLISH_ONLY })
    if (onSend) return onSend(text)
    const a = answerAsk(ask, text)
    if (a) return setAsk(a.next)
    const p = planMessage(text)
    if (p.kind === "go") router.push(p.path)
    else setAsk(p)
  }
  return (
    <div className="flex flex-col gap-3 max-md:gap-[22px]">
      <form
        onSubmit={(e) => {
          e.preventDefault()
          send()
        }}
        className={cn(
          "flex min-h-14 cursor-text items-center gap-1 rounded-[28px] bg-white py-[7px] pr-[7px] pl-5 shadow-lift focus-within:shadow-[0_10px_28px_rgb(16_40_139/0.16),inset_0_0_0_1.5px_#c9d1ee]",
          // phone: Figma 1984:34021 — a soft navy shadow under the white pill
          "max-md:shadow-[0_10px_14px_rgb(16_40_139/0.1)]",
          // computer: the glass message box (Figma 1243:1141)
          "xl:min-h-[68px] xl:rounded-[20px] xl:border-[1.5px] xl:border-[#9482b0] xl:bg-white/65 xl:py-[12px] xl:pr-[8px] xl:pl-7 xl:shadow-[0_14px_30px_rgb(101_80_128/0.11)] xl:backdrop-blur-md xl:focus-within:shadow-[0_14px_30px_rgb(101_80_128/0.11)]",
          DESK_INPUT_STATES,
          className
        )}
      >
        {/* phone: a photo can go to Clue from here too — the camera on the left, as in Clue's own line on the
            computer; the photo opens the conversation (AI Mode) with his reply */}
        {!onSend && (
          <label
            title="Add a photo"
            className="-ml-3 grid size-10 shrink-0 cursor-pointer place-items-center rounded-full focus-within:outline-2 focus-within:outline-[#8052c1] hover:bg-[#f2edfa] md:hidden"
          >
            <Image
              src="/assets/desktop/camera.svg"
              alt=""
              width={22}
              height={22}
            />
            <input
              type="file"
              accept="image/*"
              aria-label="Add a photo"
              className="sr-only"
              onChange={(e) => {
                const f = e.target.files?.[0]
                e.target.value = ""
                if (f) photoToClue(URL.createObjectURL(f))
              }}
            />
          </label>
        )}
        <textarea
          ref={box}
          rows={1}
          value={v}
          aria-label="Tell Clue what you need"
          onChange={(e) => setV(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault()
              send()
            }
          }}
          placeholder={placeholder}
          className="field-sizing-content h-auto max-h-[88px] min-h-[22px] flex-1 resize-none bg-transparent p-0 text-base leading-[21px] text-navy outline-none placeholder:text-[#767fa3] xl:placeholder:text-d-secondary"
        />
        <MicButton
          value={v}
          onText={setV}
          phoneLine
          className="max-md:size-10"
        />
        <Button
          type="submit"
          size="icon-sm"
          aria-label="Send to Clue"
          // phone: the dark ink round button with a thin white arrow (Figma 1984:34029)
          className={cn(
            "size-[42px] max-md:bg-[#101036] max-md:shadow-[0_6px_7px_rgb(16_40_139/0.3)] max-md:hover:bg-[#23235a]",
            DESK_SEND
          )}
        >
          {/* phone: the thin white arrow pointing right (Figma M · 01, 1981:29513); computer: its arrow up */}
          <span className="contents xl:hidden">
            <ArrowRightIcon size={16} />
          </span>
          <Image
            src="/assets/desktop/send-up.svg"
            alt=""
            width={16}
            height={16}
            className="hidden xl:block"
          />
        </Button>
      </form>
      {ask && (
        <ClueAsks plan={ask} onDone={() => setAsk(null)} onAsk={setAsk} />
      )}
      {!onSend && (
        // ≥ 1280 px: while Clue asks, his question takes the chips' place (as in the assistant window), so Home's
        // hero keeps its height and nothing runs onto the cards under it
        <div
          className={cn(
            "flex flex-col gap-2 max-md:gap-2.5 xl:gap-[11px]",
            ask && "xl:hidden"
          )}
        >
          <span className="text-[13px] font-bold text-navy max-md:text-[16px] max-md:font-semibold max-md:tracking-[-0.44px] max-md:text-[#050133] xl:text-[14px] xl:text-d-ink">
            <span className="xl:hidden">Try asking me</span>
            {/* computer (Figma 1780:10463): the chips are topics to start from */}
            <span className="hidden xl:inline">Or choose a topic</span>
          </span>
          {/* phone: one row that runs off the right edge and scrolls (Figma 1984:34035) */}
          <div className="flex flex-wrap gap-2 max-md:-mr-5 max-md:[scrollbar-width:none] max-md:flex-nowrap max-md:gap-3 max-md:overflow-x-auto max-md:pr-5">
            {TRY.map((t) => (
              <button
                key={t}
                type="button"
                // the words go into the box; the person sends them (and can add to them first)
                onClick={() => {
                  setV(t)
                  box.current?.focus()
                }}
                className="cursor-pointer rounded-full bg-white px-3.5 py-2 text-[13.5px] font-semibold text-navy shadow-[0_2px_8px_rgb(16_40_139/0.08)] hover:bg-tint max-md:h-9 max-md:shrink-0 max-md:rounded-[12px] max-md:border max-md:border-[#dfd9fc] max-md:bg-[#f8f7ff] max-md:py-0 max-md:text-[14px] max-md:tracking-[-0.29px] max-md:whitespace-nowrap max-md:text-[#08082d] max-md:shadow-none max-md:hover:bg-[#efebff] xl:h-[42.5px] xl:rounded-[12px] xl:border xl:border-d-chip-line xl:bg-d-chip xl:px-[17px] xl:py-0 xl:text-[15px] xl:tracking-[-0.3px] xl:text-navy xl:shadow-none xl:hover:border-d-hover-line xl:hover:bg-d-hover xl:hover:shadow-[inset_0_0_0_0.5px_var(--d-hover-line),0_5px_8px_rgb(117_81_189/0.2)]"
              >
                {t}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}

const PHOTO_EVENT = "buddy:clue-photo"
let pendingPhoto: string | null = null
/** Phone: a photo from Home's line goes to Clue's conversation in AI Mode (as the camera in his own line does). */
export function photoToClue(url: string) {
  pendingPhoto = url
  setPhoneMode("ai")
  window.dispatchEvent(new Event(PHOTO_EVENT))
}

/** Clue pinned at the bottom of a page (Design System v2: "Clue pinned above the tab bar… its answers open in a panel
    with × in the corner"). It never scrolls away. Folded, it is only Clue in the corner saying "Questions? Tap me" — no
    long empty box across the page. Tapping him unfolds the message box and his panel above it (his hello, what to try,
    his question when a message could mean two things); × or Esc folds it back. `className` places the unfolded box. */
export function ClueDock({
  placeholder = "Ask Clue a question…",
  className,
  inMenu = false,
  general = false,
  docked = false,
  context,
  say,
  onDiscuss,
  phone = false,
  chat = false,
  intro,
}: {
  placeholder?: string
  className?: string
  /** Tablet and computer: Clue stands in the page's menu on the left, and his line and answers open right from him. */
  inMenu?: boolean
  /** The header's own assistant: opens only when the page has no assistant of its own. */
  general?: boolean
  /** Computer, split workspace: always open as the Clue panel beside the page (ClueWorkspace places and hides it). */
  docked?: boolean
  /** Docked: what Clue is working on, shown under his name ("Home", "Max · report draft"). */
  context?: string
  /** Docked: a message to send now, from the expanded conversation's side panel ("Ask Clue about · Shop") */
  say?: { text: string; n: number }
  /** Docked: the page Clue's answer is about (ClueWorkspace opens it when he is folded away) */
  onDiscuss?: (path: string | null) => void
  /** Phone, AI Mode: the conversation is the whole screen (as in the ChatGPT or Claude apps) — no window around it;
      it takes a photo added on Home's line */
  phone?: boolean
  /** Phone, AI Mode (not Classic Mode's sheet): drawn as Figma "M · 07 · Chat with Clue" — the conversation in a white
      card, two lilac suggestions, the line with the microphone and the navy send */
  chat?: boolean
  /** Phone, AI Mode: what opens the conversation (the greeting) — it scrolls away with the messages */
  intro?: React.ReactNode
}) {
  const router = useRouter()
  const [v, setV] = useState("")
  const [open, setOpen] = useState(false)
  const [at, setAt] = useState<number>()
  const [ask, setAsk] = useState<Exclude<Plan, { kind: "go" }> | null>(null)
  // the conversation so far: the person's messages and photos, and Clue's earlier answers (the latest is `ask`)
  // — photos only on this device: there is no server to send them to yet
  const [log, setLog] = useState<Said[]>([])
  // computer, Clue's column: his words come from the local model (Ollama on this computer) when it is there; the
  // rules still decide what he does (the button, the highlight, the report). Without the model: the rules' words
  const [reply, setReply] = useState<{
    plan: Ask
    text: string
    pending: boolean
  } | null>(null)
  // his finished words for this answer (cut off half-way, the rules' words stay instead)
  const words = (p: Ask | null) =>
    p && reply?.plan === p && !reply.pending
      ? reply.text || undefined
      : undefined
  // a photo in the conversation, and Clue's reply to it (from the camera in the line, or from Home's line on a phone)
  const addPhoto = (url: string) => {
    setLog((l) => [
      ...l,
      ...(ask ? [{ k: "clue" as const, plan: ask, words: words(ask) }] : []),
      { k: "photo", url },
      { k: "photo-reply" },
    ])
    setAsk(null)
    setOpen(true)
  }
  // phone: a photo added on Home's line — the docked conversation (AI Mode) takes it when it opens
  const takePhoto = useEffectEvent((url: string) => addPhoto(url))
  useEffect(() => {
    if (!phone) return
    const take = () => {
      const url = pendingPhoto
      pendingPhoto = null
      if (url) takePhoto(url)
    }
    take()
    window.addEventListener(PHOTO_EVENT, take)
    return () => window.removeEventListener(PHOTO_EVENT, take)
  }, [phone])
  const model = useRef<boolean>(false)
  const stream = useRef<AbortController | null>(null)
  useEffect(() => {
    if (!docked) return
    let on = true
    clueStatus().then((st) => on && (model.current = !!st?.ok))
    return () => {
      on = false
      stream.current?.abort()
    }
  }, [docked])
  const talk = (p: Ask, history: ChatMsg[]) => {
    stream.current?.abort()
    if (
      !docked ||
      !model.current ||
      (p.kind !== "offer" && p.kind !== "link") ||
      (p.kind === "offer" && p.exact) ||
      // a part of the site (a section, a pet's profile, My pets): the button opens it, or it's lit up on the page —
      // the rules' words, never a model's guess about the page ("tap it in the menu", "scroll down")
      (p.kind === "link" && !!p.path) ||
      // …and an offer whose button does it (report a lost or found pet): his words stand — the model would only
      // retell them, and slip in its own instructions ("the app shows a button…")
      (p.kind === "offer" && !p.unclear && !p.more)
    )
      return
    const ctl = new AbortController()
    stream.current = ctl
    const mine = (r: typeof reply) => r?.plan === p
    setReply({ plan: p, text: "", pending: true })
    streamClue(
      history,
      (chunk) =>
        setReply((r) => (r && mine(r) ? { ...r, text: r.text + chunk } : r)),
      ctl.signal,
      { page: context, note: noteFor(p) }
    )
      .then((all) =>
        setReply((r) =>
          r && mine(r)
            ? {
                ...r,
                pending: false,
                // the model may not claim it changed something: only the app does, and says so itself
                text: CLAIMS.test(all)
                  ? "I can’t change that myself. Tell me your name, email, phone or town and I’ll write it into the form on this page — or type it there yourself."
                  : r.text,
              }
            : r
        )
      )
      .catch(() => {
        if (ctl.signal.aborted) return
        // the model stopped answering: the rules' words, and no model for the rest of the visit
        model.current = false
        setReply((r) => (mine(r) ? null : r))
      })
  }
  const end = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!log.length || !end.current) return
    // his own list scrolls to the latest answer — never the page beside it, which he may just have moved to a section
    const box = end.current.closest<HTMLElement>(".clue-scroll")
    if (box && /auto|scroll/.test(getComputedStyle(box).overflowY)) {
      // (short enough to show whole: nothing to scroll)
      if (box.scrollHeight > box.clientHeight)
        box.scrollTo({ top: box.scrollHeight, behavior: "smooth" })
    } else end.current.scrollIntoView({ behavior: "smooth", block: "end" })
  }, [log, ask])
  // what Clue last wrote into a page's form, so "that's not right" can put it back
  const filled = useRef<{
    at: string
    fields: { input: HTMLInputElement; before: string }[]
  } | null>(null)
  // on a pet's page, "his name is Bunny" is about that pet
  const pathNow = usePathname()
  const petId = pathNow.match(/^\/pets\/([^/?#]+)/)?.[1]
  // computer: the header's AI-Clue opens this assistant
  useEffect(() => {
    if (inMenu || docked) return
    const openMe = (e: Event) => {
      e.preventDefault()
      setAt(clueX(e))
      // a second click on the header's AI-Clue closes it again
      setOpen((o) => !o)
    }
    const event = general ? OPEN_CLUE_FALLBACK_EVENT : OPEN_CLUE_EVENT
    window.addEventListener(event, openMe)
    return () => window.removeEventListener(event, openMe)
  }, [inMenu, general, docked])
  useEffect(() => {
    if (!open) return
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false)
    window.addEventListener("keydown", esc)
    return () => window.removeEventListener("keydown", esc)
  }, [open])
  const send = (t = v) => {
    // Cyrillic (a voice note heard in Russian, a Russian keyboard) is read as the closest English
    const text = toEnglish(t.trim())
    if (!text) {
      setOpen(true)
      return
    }
    setV("")
    // the person's message goes into the conversation, after Clue's answer it replies to
    const now: Said[] = [
      ...log,
      ...(ask ? [{ k: "clue" as const, plan: ask, words: words(ask) }] : []),
      { k: "me", text },
    ]
    setLog(now)
    // English only (a course project): another language isn't read as a command or a question
    if (notEnglish(text)) {
      turn.current++
      stream.current?.abort()
      setAsk({ kind: "did", say: ENGLISH_ONLY })
      setOpen(true)
      return
    }
    // "Contact the finder" on a match page or a found report's page: the message form right there (never another
    // page), and the details it still needs — Clue asks for the name and email (both required), writes in what the
    // person tells him, and a message if the field is empty
    const onMatch =
      docked &&
      (pathNow.startsWith("/lost-found/lost/matches/") ||
        (pathNow.startsWith("/lost-found/reports/") &&
          !!document.querySelector(
            'main [data-clue-action="contact-form"], main #contact'
          )))
    // what he waits for counts only on the page where he asked it: after moving to another page, a name or an email
    // is about that page (its own form), not the old question
    const waiting =
      ask?.kind === "did" && ask.need?.length && ask.at === pathNow
        ? ask.need
        : null
    // while he waits for a name or email, a request about the report ("not my pet", "save it") is still that request,
    // never a name
    // on a finder's page a name or an email told outright counts too ("my name is Marina, my email is …")
    const toldDetails = onMatch && /\b(name|e-?mail|mail|call me)\b|@|\bi[’']?m [A-Z]/i.test(text)
    const got =
      (waiting || toldDetails) && !(docked && reportChoiceOn(pathNow, text))
        ? detailsIn(text)
        : {}
    // he waited for the email, or was told about it, but no address could be read from it
    const unread = !!(waiting || toldDetails) && /\be-?mail|\bmail\b|@/i.test(text) && !got.email
    // the contact form open here and another email or name wanted: only in this message, or in the profile too?
    // ("only here" / "everywhere" answers his question; a new request asks it)
    const form0 = onMatch ? contactForm() : null
    const chosen =
      ask?.kind === "where-change" && ask.at === pathNow
        ? /\b(everywhere|both|profile|account|all|always|too)\b/i.test(text)
          ? "profile"
          : /\b(here|this (message|form|one)|only|just)\b/i.test(text)
            ? "here"
            : null
        : null
    const swap =
      chosen && ask?.kind === "where-change"
        ? chooseWhere(ask, chosen)
        : form0 && !waiting
          ? whereChange(text, pathNow, form0)
          : null
    if (swap) {
      turn.current++
      stream.current?.abort()
      setAsk(swap)
      setOpen(true)
      return
    }
    // "also ask how my dog is" with the form open: the question goes into the message
    const added = form0 && !waiting ? toMessage(text) : null
    if (form0 && added) {
      turn.current++
      stream.current?.abort()
      fillContact({ message: `${form0.message.trim()} ${added}`.trim() })
      document.getElementById("contact")?.scrollIntoView({ behavior: "smooth", block: "start" })
      setAsk({
        kind: "did",
        say: `I’ve added to the message: “${added}” Check it and press “Send message”.`,
      })
      setOpen(true)
      return
    }
    if (onMatch && (got.name || got.email || unread || CONTACT.test(text))) {
      const mine3 = ++turn.current
      stream.current?.abort()
      const button = pageAction("contact-form", CONTACT, "contact")
      button?.click()
      fillContact(got)
      setOpen(true)
      // the form opens (and takes what was written in) on the next render
      setTimeout(() => {
        if (mine3 !== turn.current) return
        const form = contactForm()
        if (!form) {
          setAsk({
            kind: "did",
            say: "You’ve already written to them — I’ll let you know when they reply.",
          })
          return
        }
        // the form may have just opened: what was written in before it was there goes in now
        if (got.name || got.email) fillContact(got)
        // show it: on a phone his sheet sits over the page's foot, so the form comes up to the top
        document.getElementById("contact")?.scrollIntoView({ behavior: "smooth", block: "start" })
        if (!form.message) fillContact({ message: CONTACT_MESSAGE })
        const need = contactNeeds({
          name: got.name || form.name,
          email: got.email || form.email,
        })
        const thanks =
          got.name || got.email
            ? `Thanks — I’ve put ${[got.name, got.email].filter(Boolean).join(" and ")} in the form. `
            : ""
        setAsk(
          unread
            ? {
                kind: "did",
                at: pathNow,
                need: need.includes("email") ? need : ["email", ...need],
                say: `${thanks}I couldn’t make out your email address — could you write it like name@example.com, or fill it in the form?${
                  need.some((n) => n !== "email")
                    ? ` I also need ${needWords(need.filter((n) => n !== "email"))}.`
                    : ""
                }`,
              }
            : need.length
              ? {
                  kind: "did",
                  at: pathNow,
                  need,
                  say: `${thanks}To write to the finder I need ${needWords(need)} — tell me here, or fill ${need.length > 1 ? "them" : "it"} in the form.`,
                }
              : {
                  kind: "did",
                  say: `${thanks}The message to the finder is ready — check it and press “Send message”.`,
                }
        )
      }, 80)
      return
    }
    // "I want to make a poster" / "show me the poster" on the search page (before the form below, which would
    // otherwise take the words for a name): the post and poster section is right here — he opens it, brings
    // it into view, lights it up and says what it needs (never a guess by the model at which button that is)
    const poster = pathNow === "/lost-found/lost/workspace" ? posterHere(text) : null
    if (poster) {
      turn.current++
      stream.current?.abort()
      setAsk({ kind: "did", ...poster })
      setOpen(true)
      return
    }
    // any other page with a form (Sign in, Create account, a profile): a name or an email told to Clue goes into that
    // form's own fields, and he asks for what it still needs — never a password, which the person types themselves
    const form = docked ? pageForm() : null
    // "that's not right" just after he wrote into this page's form: what was there before goes back
    const last = filled.current
    if (form && last?.at === pathNow && UNDO.test(text)) {
      turn.current++
      stream.current?.abort()
      fillOneByOne(last.fields.map((f) => [f.input, f.before]))
      filled.current = null
      const one = last.fields.length === 1 ? last.fields[0] : null
      const back = one
        ? one.before
          ? `put “${one.before}” back in “${form.label(one.input)}”`
          : `emptied “${form.label(one.input)}” again`
        : "undone that — the form is back as it was"
      setAsk({
        kind: "did",
        at: pathNow,
        say: `Sorry — I’ve ${back}. Tell me what to write, or type it in the form yourself.`,
      })
      setOpen(true)
      return
    }
    if (form) {
      const said = formDetailsIn(text)
      // a name counts when the message says it is one, when he asked for it, or just after he wrote into this form
      // ("show me the poster" is a request, never a name)
      const request = /\b(show|make|open|create|print|poster|post|see|give|want|need|how|what|why|where|can|could|please|help)\b/i.test(text)
      const nameTalk =
        /\bname\b/i.test(text) ||
        (!request && !!waiting?.includes("name")) ||
        (!request && ask?.kind === "did" && ask.at === pathNow) ||
        // "Alex Demo, 1@1.com, 912…": said together with the other details
        !!(said.email || said.phone || said.city)
      const fill = {
        ...(said.email && form.email ? { email: said.email } : {}),
        ...(said.name && form.name && nameTalk ? { name: said.name } : {}),
        ...(said.phone && form.phone ? { phone: said.phone } : {}),
        ...(said.city && form.city ? { city: said.city } : {}),
      }
      const aboutMail = /\be-?mail|\bmail\b|@/i.test(text)
      if (
        Object.keys(fill).length ||
        (aboutMail && form.email) ||
        FORM_TALK.test(text)
      ) {
        turn.current++
        stream.current?.abort()
        const changes = (
          [
            [form.name, fill.name],
            [form.email, fill.email],
            [form.phone, fill.phone],
            [form.city, fill.city],
          ] as const
        )
          .filter(([input, v]) => input && v && input.value.trim() !== v)
          .map(([input, v]) => ({
            input: input!,
            before: input!.value.trim(),
            after: v!,
          }))
        fillOneByOne(changes.map((c) => [c.input, c.after]))
        filled.current = changes.length
          ? {
              at: pathNow,
              fields: changes.map(({ input, before }) => ({ input, before })),
            }
          : null
        // (an email he couldn't make out is asked for again on its own, not as "still needed" too)
        const unheard = aboutMail && !fill.email
        const need = (["name", "email"] as const).filter(
          (k) =>
            form[k] &&
            !form[k]!.value.trim() &&
            !changes.some((c) => c.input === form[k]) &&
            !(k === "email" && unheard)
        )
        const put = changes.map((c) =>
          c.before
            ? `changed “${form.label(c.input)}” from ${c.before} to ${c.after}`
            : `put ${c.after} in “${form.label(c.input)}”`
        )
        const say = [
          put.length
            ? `I’ve ${put.length > 1 ? `${put.slice(0, -1).join(", ")} and ${put.at(-1)}` : put[0]}.`
            : "",
          !put.length && Object.keys(fill).length
            ? "That’s already in the form."
            : "",
          unheard
            ? put.length
              ? "But I couldn’t make out your email address — could you say it again, or write it like name@example.com?"
              : "I couldn’t make out your email address — could you say it again, or write it like name@example.com?"
            : "",
          need.length
            ? `I still need ${needWords([...need])} — tell me here, or type ${need.length > 1 ? "them" : "it"} in the form.`
            : "",
          form.password
            ? "Your password you type in the form yourself — I never ask for it."
            : "",
          !need.length && !unheard
            ? form.submit
              ? `Check it and press “${form.submit}”.`
              : "Check it there."
            : "",
        ]
          .filter(Boolean)
          .join(" ")
        setAsk({
          kind: "did",
          at: pathNow,
          need: [...need],
          mark: form.password ? ["password"] : [],
          say,
        })
        setOpen(true)
        return
      }
    }
    // an answer to Clue's own question ("yes", the new name, the new town) carries on that conversation
    const a = answerAsk(ask, text)
    if (a) {
      setAsk(a.next)
      if (!a.next) setOpen(false)
      return
    }
    // "why can't I post for social media?": answered from what the sharing form on the page still needs (never the
    // model's guess), and the form opens there
    if (docked && asksAboutSharing(text)) {
      const now = shareNeeds()
      const { say, mark } = shareAnswer(now)
      if (now?.length) window.dispatchEvent(new Event(SHARE_OPEN_EVENT))
      setAsk({ kind: "did", say, mark })
      setOpen(true)
      return
    }
    // "she's not my cat" on a report's page: about that report — out of the search, or saved if they aren't sure
    // ("save this report" / "remove it from my search": done at once, and he says so)
    const mine = docked ? reportChoiceOn(pathNow, text) : null
    // more about what Clue just offered ("his name is Harry" after "I lost my pet"): the same report, not a new topic
    const p: Plan = mine
      ? mine.choice === "not-mine"
        ? { kind: "not-mine", id: mine.id, animal: mine.animal }
        : notMine(
            { kind: "not-mine", id: mine.id, animal: mine.animal },
            mine.choice === "save"
              ? "saved"
              : mine.choice === "unsave"
                ? "unsaved"
                : "removed"
          )
      : (matchesAsk(text) ?? planFollowUp(ask, text) ?? planMessage(text, petId))
    const mine2 = ++turn.current
    // the rules couldn't tell what to do with it: the local model looks at what the page lets him press (any button or
    // link on it) and presses the one asked for — or, if none, the rules' answer stands
    const acts =
      docked && model.current && p.kind === "offer" && (p.unclear || p.more)
        ? pageActions()
        : []
    if (p.kind !== "go" && acts.length) {
      setAsk({ kind: "did", say: "Thinking…" })
      setOpen(true)
      stream.current?.abort()
      pickAction(
        text,
        context ?? "this",
        toChat(now),
        acts.map(({ n, label, kind, href }) => ({ n, label, kind, href }))
      ).then((r) => {
        if (mine2 !== turn.current) return
        const act = r?.action ? acts.find((a) => a.n === r.action) : null
        if (act) {
          press(act)
          setAsk({
            kind: "did",
            say: r?.reply || `Done — I’ve pressed “${act.label}” for you.`,
          })
        } else {
          setAsk(p)
          talk(p, toChat(now))
        }
      })
      return
    }
    if (p.kind === "go") router.push(p.path)
    else {
      setAsk(p)
      setOpen(true)
      talk(p, toChat(now))
    }
  }
  // each message's own turn: an answer that comes back after a newer message is dropped
  const turn = useRef(0)

  // the side panel's topics: each click sends its message once
  const said = useRef(0)
  useEffect(() => {
    if (!say || say.n === said.current) return
    said.current = say.n
    send(say.text)
  })

  // his answers: the hello (beside a small Clue, unless the big one is right there), his question or what to try
  const panel = (
    // (computer: Desktop / Chat / Floating Clue assistant — the glass Clue on top, flat white messages, lilac chips)
    <div
      role="dialog"
      aria-label="Clue"
      className={cn(
        "relative flex flex-col rounded-[24px] bg-[#f6f7fc] shadow-lift xl:gap-4",
        docked
          ? "min-h-0 flex-1 xl:rounded-none xl:bg-transparent xl:shadow-none"
          : cn("max-h-[min(55svh,480px)]", deskChat.panel),
        // phone: no box — except AI Mode (Figma M · 07 · Chat with Clue, 1980:8222): the conversation in one white
        // card with a soft navy shadow, 20 px from the screen's edges
        phone && "rounded-none bg-transparent shadow-none",
        phone &&
          chat &&
          "mx-5 rounded-[18px] bg-white shadow-[0_10px_14px_rgb(16_40_139/0.1)]"
      )}
    >
      <DeskChatHead />
      {docked && context && (
        // what he is working on: the page's context travels with the conversation
        <p className="-mt-1 hidden text-[13px] leading-[18px] font-semibold text-d-secondary xl:block">
          Working on · <b className="font-bold text-[#6b3fb0]">{context}</b>
        </p>
      )}
      {!docked && (
        <button
          type="button"
          onClick={() => setOpen(false)}
          aria-label="Close"
          className={cn(
            "absolute top-2 right-2 z-10 grid size-9 cursor-pointer place-items-center rounded-full text-2xl leading-none text-navy hover:bg-tint",
            deskChat.close
          )}
        >
          ×
        </button>
      )}
      <div
        className={cn(
          "flex min-h-0 flex-col gap-3 overflow-y-auto overscroll-contain p-4 pt-5",
          deskChat.list,
          "clue-scroll",
          docked && "flex-1",
          phone && "gap-4 px-5 pt-3 pb-4",
          phone && chat && "gap-2 p-3"
        )}
      >
        {intro}
        {/* Clue's messages keep a gap on the right (90 % wide), the person's on the left: whose is whose at a glance */}
        <div
          className={cn(
            "flex items-end gap-2 pr-8 xl:pr-[10%]",
            phone && chat && "pr-[47px]"
          )}
        >
          {!inMenu && !(phone && chat) && (
            // (phone: no Clue in the conversation — he is in the sheet's head, once is enough)
            <Clue
              state="hello"
              width={52}
              alt="Clue"
              className="shrink-0 max-md:hidden xl:hidden"
            />
          )}
          <p
            className={cn(
              "rounded-[20px] bg-white px-3.5 py-2.5 text-[14.5px] leading-[20px] text-navy",
              // (phone: no Clue beside it, so no tail pointing at him)
              !inMenu &&
                !(phone && chat) &&
                "speech-left mb-1 rounded-bl-md max-md:mb-0 max-md:rounded-bl-[20px] max-md:after:hidden",
              inMenu && "lg:text-[15.5px] lg:leading-[22px]",
              phone &&
                chat &&
                "rounded-bl-[12.8px] px-3.5 py-2.5 text-[14px] leading-[19px] text-[#0b1d66]",
              deskChat.msg,
              "xl:mb-0"
            )}
          >
            {phone && chat
              ? "Hi! I can help with lost & found pets, adoption, care and the shop. What do you need?"
              : "How can I help? Ask me anything about your pets, a lost or found animal, or care nearby."}
          </p>
        </div>
        {log.map((m, n) =>
          m.k === "me" ? (
            // the person's own message, on the right
            <p
              key={n}
              className="max-w-[90%] self-end rounded-[20px] rounded-br-md bg-navy px-3.5 py-2.5 text-[14.5px] leading-[20px] whitespace-pre-line text-white xl:rounded-[18px] xl:rounded-br-md xl:px-4 xl:text-[16px] xl:leading-[24px]"
            >
              {m.text}
            </p>
          ) : m.k === "photo" ? (
            <Image
              key={n}
              src={m.url}
              alt="Your photo"
              width={180}
              height={180}
              unoptimized
              className="size-[180px] self-end rounded-[20px] rounded-br-md object-cover"
            />
          ) : m.k === "photo-reply" ? (
            // Clue asks what the photo is and offers the way on
            <div key={n} className="flex flex-col gap-3 xl:pr-[10%]">
              <p
                className={cn(
                  "rounded-[20px] bg-white px-3.5 py-2.5 text-[14.5px] leading-[20px] text-navy",
                  deskChat.msg
                )}
              >
                {PHOTO_REPLY}
              </p>
              <div className="flex flex-wrap gap-2">
                <Link
                  href="/lost-found/lost"
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-full bg-white px-3.5 py-2 text-[13.5px] font-bold text-navy",
                    DESK_CHAT_ACTION
                  )}
                >
                  Report a lost pet
                  <ArrowRightIcon size={16} className="hidden xl:block" />
                </Link>
                <Link
                  href="/lost-found/found"
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-full bg-white px-3.5 py-2 text-[13.5px] font-bold text-navy",
                    DESK_CHAT_ACTION
                  )}
                >
                  Report a found animal
                  <ArrowRightIcon size={16} className="hidden xl:block" />
                </Link>
              </div>
            </div>
          ) : (
            <ClueAsks
              key={n}
              plan={m.plan}
              words={m.words}
              onDone={() => {}}
              onAsk={() => {}}
              inChat
              past
              flat={phone && chat}
            />
          )
        )}
        {ask ? (
          <ClueAsks
            plan={ask}
            words={reply?.plan === ask ? reply.text || "Thinking…" : undefined}
            onDone={() => (setAsk(null), setOpen(false))}
            onAsk={setAsk}
            inChat
            flat={phone && chat}
            stay={docked}
            onDiscuss={onDiscuss}
          />
        ) : log.length ? null : (
          <div className="flex flex-col gap-2">
            {!(phone && chat) && (
              <span className="text-[13px] font-bold text-navy xl:hidden">
                Try asking me
              </span>
            )}
            <div
              className={cn(
                "flex flex-wrap gap-2",
                phone && chat && "gap-3",
                deskChat.chips
              )}
            >
              {(phone && chat ? TRY.slice(0, 2) : TRY).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => send(t)}
                  className={cn(
                    "cursor-pointer rounded-full bg-white px-3.5 py-2 text-[13.5px] font-semibold text-navy shadow-[0_2px_8px_rgb(16_40_139/0.08)] hover:bg-tint",
                    phone &&
                      chat &&
                      "h-9 rounded-[12px] border border-[#dfd9fc] bg-[#f8f7ff] py-0 text-[14px] tracking-[-0.29px] text-[#08082d] shadow-none hover:bg-[#efebff]",
                    deskChat.chip
                  )}
                >
                  {t}
                </button>
              ))}
            </div>
          </div>
        )}
        <div ref={end} />
      </div>
    </div>
  )
  const line = (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        send()
      }}
      className={cn(
        "flex min-h-14 items-center gap-1 rounded-[28px] bg-white py-[7px] pr-[7px] pl-5 shadow-lift focus-within:shadow-[0_10px_28px_rgb(16_40_139/0.16),inset_0_0_0_1.5px_#c9d1ee]",
        deskChat.line,
        "xl:focus-within:shadow-[0_8px_12px_rgb(117_97_206/0.12)]",
        // phone: at the bottom of the screen, as in a chat app; AI Mode as drawn (Figma 1980:8232)
        phone && "mx-4 mb-3",
        phone &&
          chat &&
          "mx-5 mb-[18px] min-h-[52px] gap-1.5 rounded-[18px] py-1.5 pr-1.5 pl-4 shadow-[0_10px_14px_rgb(16_40_139/0.1)] focus-within:shadow-[0_10px_14px_rgb(16_40_139/0.1),inset_0_0_0_1.5px_#c9d1ee]"
      )}
      data-phone-chat={phone && chat ? "" : undefined}
    >
      {/* a photo can always go into the conversation: the camera on the left, apart from the microphone and send
          (as in other chats); on hover it fills in, like the microphone */}
      <label
        title="Add a photo"
        className={cn(
          "group/cam -ml-3 grid size-10 shrink-0 cursor-pointer place-items-center rounded-full focus-within:outline-2 focus-within:outline-[#8052c1] hover:bg-mint xl:hover:bg-[rgb(239_235_255/0.35)]",
          // (the phone's chat line, as drawn: the words, the microphone and send)
          phone && chat && "hidden"
        )}
      >
        <Image
          src="/assets/desktop/camera.svg"
          alt=""
          width={22}
          height={22}
          className="group-hover/cam:hidden"
        />
        <Image
          src="/assets/desktop/camera-filled.svg"
          alt=""
          width={22}
          height={22}
          className="hidden group-hover/cam:block"
        />
        <input
          type="file"
          accept="image/*"
          aria-label="Add a photo"
          className="sr-only"
          onChange={(e) => {
            const f = e.target.files?.[0]
            e.target.value = ""
            if (!f) return
            addPhoto(URL.createObjectURL(f))
          }}
        />
      </label>
      <input
        value={v}
        aria-label="Ask Clue"
        onChange={(e) => setV(e.target.value)}
        // the docked panel is there from the start: it doesn't take the keyboard from the page
        autoFocus={!docked}
        placeholder={placeholder}
        className={cn(
          "h-10 min-w-0 flex-1 bg-transparent text-base text-navy outline-none placeholder:text-[#767fa3] xl:text-[17px] xl:placeholder:text-[#69649a]",
          phone && chat && "placeholder:text-[#6b637f]"
        )}
      />
      <MicButton
        value={v}
        onText={setV}
        phoneLine={phone && chat}
        className={cn(phone && chat && "size-10 rounded-full")}
      />
      <Button
        type="submit"
        size="icon-sm"
        aria-label="Send to Clue"
        className={cn(
          "size-[42px]",
          DESK_SEND,
          phone && chat && "size-10 rounded-full"
        )}
      >
        {phone && chat ? (
          <ArrowRightIcon size={16} />
        ) : (
          <SendGlyph phone={<ArrowRightIcon />} />
        )}
      </Button>
    </form>
  )

  // computer, split workspace: the panel and the line fill Clue's column beside the page
  if (docked)
    return (
      <div
        className={cn(
          "flex min-h-0 flex-col gap-4",
          phone && "gap-2",
          phone && chat && "gap-5",
          className
        )}
      >
        {panel}
        {line}
      </div>
    )

  // Tablet and computer, in the menu: Clue stays where he is. Folded, a bubble at his side (from his mouth down) says
  // "Questions? Click me"; tapping him swaps it for the line, right where the bubble was, with his answers above it.
  if (inMenu)
    return (
      <div className={cn("relative w-fit px-2 xl:-ml-12 xl:px-0", className)}>
        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          aria-label={open ? "Close Clue" : "Ask Clue a question"}
          aria-expanded={open}
          className="group block cursor-pointer text-left"
        >
          <Clue
            state="hello"
            width={112}
            alt=""
            className="drop-shadow-[0_10px_16px_rgb(91_75_196/0.22)] transition-transform group-hover:-translate-y-0.5 lg:hidden"
          />
          <Clue
            state="hello"
            width={140}
            alt=""
            className="hidden drop-shadow-[0_12px_20px_rgb(91_75_196/0.24)] transition-transform group-hover:-translate-y-0.5 lg:block xl:hidden"
          />
          {/* computer: the calm glass Clue with the lavender "Questions? Click me" bubble at his side */}
          <ClueCalm
            width={120}
            className="hidden transition-transform group-hover:-translate-y-0.5 xl:block"
          />
          {!open && (
            <span className="absolute top-1/2 left-[calc(100%+6px)] hidden h-[88px] w-[180px] -translate-y-1/2 flex-col justify-center gap-1 bg-[url(/assets/desktop/ask-bubble-compact.svg)] bg-[length:100%_100%] pr-3 pl-[18px] xl:flex">
              <span className="text-[17px] leading-6 font-bold text-[#8052c1]">
                Questions?
              </span>
              <span className="text-[15px] leading-5 text-[#76519e] underline underline-offset-[3px] group-hover:text-[#8052c1]">
                Click me
              </span>
            </span>
          )}
          {!open && (
            <span className="speech-left speech-up absolute top-[50%] left-[calc(87%+8px)] flex flex-col rounded-[18px] rounded-tl-sm bg-white px-3.5 py-2 text-[15px] leading-[19px] font-bold whitespace-nowrap text-navy transition-colors group-hover:bg-tint lg:text-[16px] lg:leading-5 xl:hidden">
              Questions?
              <span className="underline decoration-2 underline-offset-[3px] group-hover:text-pink-ink">
                <span className="lg:hidden">Tap me</span>
                <span className="hidden lg:inline">Click me</span>
              </span>
            </span>
          )}
        </button>
        {open && (
          // (computer: one card beside Clue, its bottom level with his feet)
          <div
            className={cn(
              "absolute top-[40%] left-[calc(87%+8px)] z-[800] w-[min(600px,calc(100vw-330px))] xl:top-auto xl:-bottom-6 xl:left-[calc(100%+16px)] xl:flex xl:flex-col",
              deskChat.card
            )}
          >
            <div className="absolute inset-x-0 bottom-full mb-2 xl:static xl:mb-0">
              {panel}
            </div>
            {line}
          </div>
        )}
      </div>
    )

  if (!open)
    return (
      <button
        type="button"
        data-clue-float
        onClick={() => setOpen(true)}
        aria-label="Ask Clue a question"
        className={cn(
          "group fixed right-3 bottom-[calc(92px+env(safe-area-inset-bottom))] z-[800] flex cursor-pointer items-end md:right-8 md:bottom-5 lg:right-[max(2rem,calc((100vw-1100px)/2))]",
          DESK_HELP_BUTTON
        )}
      >
        <span className="speech-right mb-9 rounded-[18px] rounded-br-md bg-white px-3.5 py-2 text-[14px] leading-[18px] font-bold text-navy transition-colors group-hover:bg-tint max-md:bg-[#dfe8fd] md:mb-11 md:px-4 md:py-2.5 md:text-[15px] xl:hidden">
          {/* says what to do with him: tap on a phone or tablet, click on a computer; a phone just "Tap me", in a pale
              blue cloud */}
          <span className="md:hidden">Tap me</span>
          <span className="hidden md:inline lg:hidden">Questions? Tap me</span>
          <span className="hidden lg:inline">Questions? Click me</span>
        </span>
        <Clue
          state="hello"
          width={72}
          alt=""
          className="drop-shadow-[0_8px_14px_rgb(91_75_196/0.22)] transition-transform group-hover:-translate-y-0.5 md:hidden"
        />
        <Clue
          state="hello"
          width={92}
          alt=""
          className="hidden drop-shadow-[0_10px_16px_rgb(91_75_196/0.22)] transition-transform group-hover:-translate-y-0.5 md:block xl:hidden"
        />
      </button>
    )
  return (
    // computer: the floating assistant opens right under the header's AI-Clue
    <div
      style={
        at === undefined
          ? undefined
          : ({ "--clue-x": `${at}px` } as React.CSSProperties)
      }
      className={cn(
        "fixed inset-x-3 bottom-[calc(98px+env(safe-area-inset-bottom))] z-[800] mx-auto flex max-w-[560px] flex-col gap-2 md:bottom-6 xl:inset-x-auto xl:mx-0 xl:max-w-none",
        DESK_CLUE_DOCK_AT,
        deskChat.card,
        className
      )}
    >
      {panel}
      {line}
    </div>
  )
}

/** Computer only (≥ 1280 px): AI-Clue · Fixed help on a page without a large in-page AI-Clue dialogue (Figma 1848:11980).
    AI-Clue stands in the header's menu while scrolling; a click opens the floating assistant with this page's
    context, and its link opens the full chat. Phones and tablets keep their own Clue placement. */
export function DeskClueHelp(props: { general?: boolean }) {
  // 2026-12-10: the small floating window is gone on the computer. There, AI-Clue is his column beside the page
  // (ClueWorkspace, open from page to page), expanded to the whole width, or hidden — nothing in between.
  void props
  return null
}

/** Clue asks before going anywhere when the message could mean two things, or matches a draft you have. */
type Ask = Exclude<Plan, { kind: "go" }>

/** One step of the conversation in Clue's window (before his latest answer) */
type Said =
  | { k: "me"; text: string }
  | { k: "photo"; url: string }
  | { k: "photo-reply" }
  | { k: "clue"; plan: Ask; words?: string }

const PHOTO_REPLY =
  "Thanks for the photo. Is this your pet who’s missing, or an animal you’ve found?"

/** The conversation as the local model reads it: the person's words and Clue's (his own, or the rules') */
function toChat(log: Said[]): ChatMsg[] {
  return log
    .map((m): ChatMsg | null =>
      m.k === "me"
        ? { from: "me", text: m.text }
        : m.k === "photo"
          ? { from: "me", text: "(I sent a photo of an animal.)" }
          : m.k === "photo-reply"
            ? { from: "ai", text: PHOTO_REPLY }
            : m.words || m.plan.kind === "offer" || m.plan.kind === "did"
              ? { from: "ai", text: m.words ?? (m.plan as { say: string }).say }
              : null
    )
    .filter((m): m is ChatMsg => !!m)
}

/** What the app does with Clue's answer, told to the model so his words match it: the button under his reply, the
    part of the page it lit up, what the rules know about this step */
function noteFor(p: Ask): string {
  if (p.kind !== "offer" && p.kind !== "link") return ""
  const spot = p.path ? onPage(p.path) : null
  const label = p.label ?? "that section"
  // what this reply is about, so a small model doesn't carry an earlier subject over
  const about =
    p.kind === "offer" && p.about === "lost"
      ? "their lost pet report"
      : p.kind === "offer" && p.about === "found"
        ? "the report about the animal they found"
        : p.kind === "offer" && p.unclear
          ? null
          : label
  const lines = [
    about
      ? `This reply is about ${about} — nothing else from earlier in the conversation.`
      : "",
    spot && p.kind === "link" && p.apply
      ? `${p.doneSay ? `The app has just done what the user asked: "${p.doneSay}"` : `The app has just switched the list on the page to show ${label}, as the user asked.`} Say it's done in one short sentence; don't mention buttons or links, and don't ask or offer anything else.`
      : spot
        ? `${label.replace(/^the /, "The ")} is right on the page the user is looking at, and the app has just highlighted it for them. Don't mention buttons or links.`
        : p.kind === "offer"
          ? `Under your reply the app shows a button: "${p.button}". It opens the right page; don't invent other links.`
          : p.path
            ? `Under your reply the app shows a button: "Open ${label}".`
            : `The ${label} page is still in development. Say so kindly and offer Lost & Found, Adoption, Services & Care or the Shop.`,
  ]
  if (p.kind === "offer") {
    lines.push(
      `The app's own note for this step — keep its facts, say it in your own words: "${p.say}"`
    )
    if (p.about === "lost")
      lines.push(
        "Whatever the user tells you about their missing pet here goes into their lost pet report, which the button opens already filled in. Confirm briefly what you noted."
      )
    if (p.unclear)
      lines.push(
        "You don't know yet what the user needs: ask one short question about it. The button shows them everything the app can help with."
      )
  }
  return lines.filter(Boolean).join("\n")
}

const SWAP_WORDS =
  /\b(change|changed|new|different|another|other|update|use|instead|wrong|replace|correct|fix)\b/i

/** "I want to change my email — it's to@van.com" with the contact form open: Clue asks where (this message only, or
    the profile too). Null when the message isn't about another email or name. */
function whereChange(
  text: string,
  at: string,
  form: { name: string; email: string }
): Ask | null {
  const said = detailsIn(text)
  const aboutMail = /\be-?mail|\bmail\b|@/i.test(text)
  // only a value that replaces one already in the form is asked about; an empty field is simply filled (below)
  const changed = (["name", "email"] as const).filter(
    (k) => !!said[k] && !!form[k].trim() && said[k]!.toLowerCase() !== form[k].trim().toLowerCase()
  )
  if (!changed.length) {
    // "change my email" with no new one yet: asks where it should change
    if (!SWAP_WORDS.test(text)) return null
    if (aboutMail && !said.email) return { kind: "where-change", field: "email", at }
    if (!aboutMail && /\b(name|i[’']?m|i am|call me)\b/i.test(text) && !said.name)
      return { kind: "where-change", field: "name", at }
    return null
  }
  const [field, other] = changed
  return {
    kind: "where-change",
    field,
    value: said[field],
    at,
    ...(other ? { also: { field: other, value: said[other]! } } : {}),
    ...(aboutMail && !said.email ? { unheard: true as const } : {}),
  }
}

/** His question answered: the new value goes into this message, and "profile too" also opens the profile's form
    (the sign-in email and the name change there, by the person) */
function chooseWhere(
  p: Extract<Ask, { kind: "where-change" }>,
  where: "here" | "profile"
): Ask {
  const word = p.also ? "name and email address" : p.field === "email" ? "email address" : "name"
  if (p.value) fillContact({ [p.field]: p.value, ...(p.also ? { [p.also.field]: p.also.value } : {}) })
  const values = [p.value, p.also?.value].filter(Boolean).join(" and ")
  // the email he couldn't make out: asked for again now
  const again = p.unheard
    ? " But I couldn’t make out your email address — could you say it again, or write it like name@example.com?"
    : ""
  if (where === "profile")
    return {
      kind: "edit-open",
      question: p.value
        ? `I’ve put ${values} in this message. Your profile’s ${word} changes in your profile — tap below and edit it there.${again}`
        : `Your ${word} changes in your profile — tap below and edit it there. Then tell me the new one and I’ll put it in this message too.`,
      path: "/profile?edit",
      label: "Edit my profile",
    }
  return p.value
    ? {
        kind: "did",
        ...(p.unheard ? { at: p.at, need: ["email" as const] } : {}),
        say: `Done — ${values} ${p.also ? "are" : "is"} in this message only. Your profile stays as it was.${again}`,
      }
    : {
        kind: "did",
        at: p.at,
        need: [p.field],
        say: `Which ${word} should go in this message? Tell me here, or type it in the form. Your profile stays as it was.`,
      }
}

const POSTER_TALK =
  /\b(posters?|flyers?|leaflets?|print(able|ed)?|posts?|social media|share (it|my report|the report)|announcement)\b/i

/** "Show me potential matches", "similar dogs": the matches page, with a button — never a filter on the map, which the
    local model would otherwise pick ("Highlight AI matches"). Only while there's a search to have matches. */
function matchesAsk(text: string): Plan | null {
  const t = text.toLowerCase()
  if (!/\bmatch(es)?\b|\bsimilar (dogs?|cats?|animals?|pets?)\b|\b(dogs?|cats?|animals?|pets?) (that )?looks? like\b/.test(t)) return null
  if (/\b(highlight|on the map|filter|email|notif)/.test(t)) return null
  const d = getState().draft
  if (!d.search) return null
  const n = activeMatches(d.search).length
  const pet = d.pet?.trim() || "your pet"
  return {
    kind: "offer",
    exact: true,
    say: n
      ? `You have ${n} potential match${n > 1 ? "es" : ""} for ${pet}. Open them to compare the photos and details.`
      : `There are no potential matches for ${pet} yet. The page shows when it last checked, and you can check again there.`,
    button: n ? "Open potential matches" : "Open matches",
    to: () => SEARCH.matches,
  }
}

/** On the search page: "make a poster" / "a post for social media" opens the section that makes them (a computer: the
    "Create a post or printable poster" section; a phone: "Make a post or poster"), shows it, and his words say where
    it is and what it needs. Null when the message isn't about a post or poster, or the page has no such section. */
function posterHere(text: string): { say: string; mark?: string[] } | null {
  if (!POSTER_TALK.test(text) || /\b(publish|matches?|found|seen|spotted)\b/i.test(text)) return null
  const shown = (el: Element | null): el is HTMLElement => !!el && el.getClientRects().length > 0
  const head = document.querySelector("#ws-share button[aria-expanded]")
  const what = /\b(posters?|flyers?|leaflets?|print)/i.test(text) ? "poster" : /\bposts?\b|social/i.test(text) ? "post" : "both"
  // what the form still needs (the search page tells; null when it isn't on the page)
  const missing = shareNeeds() ?? []
  const NEED: Record<string, string> = { name: "your name", contact: "a phone number or an email", photo: "a photo of your pet" }
  const words = missing.map((n) => NEED[n])
  const list = words.length < 2 ? words.join("") : `${words.slice(0, -1).join(", ")} and ${words.at(-1)}`
  /** Something's empty: he says what, lights up the first empty field and offers to fill it in from what they tell him. */
  const askFor = (where: string) => {
    const first = missing[0]
    const field = document.querySelector<HTMLInputElement>(
      first === "name"
        ? '#ws-share ~ * input[autocomplete="given-name"], main input[autocomplete="given-name"]'
        : first === "contact"
          ? 'main input[type="tel"], main input[type="email"]'
          : ""
    )
    if (shown(field)) {
      field.setAttribute("data-clue-spot", "")
      setTimeout(() => field.removeAttribute("data-clue-spot"), 4000)
    }
    const offer =
      first === "name"
        ? "Tell me your first name — for example “My name is Anna” — and I’ll put it in."
        : first === "contact"
          ? "Tell me a phone number or an email and I’ll put it in."
          : "Press “Add a photo” under “Photo · required” and choose a clear photo of your pet."
    return { say: `${where} Before I can make the ${what === "poster" ? "poster" : what === "post" ? "post" : "post or poster"}, it still needs ${list}. ${offer}`, mark: words }
  }
  if (shown(head)) {
    if (head.getAttribute("aria-expanded") === "false") head.click()
    // after the next frames: opening it keeps the heading where it was, in a frame of its own, which would stop a
    // scroll started before it. Its heading: it keeps clear of the bar along the top
    const go = () => (document.getElementById("ws-share") ?? head).scrollIntoView({ behavior: "smooth", block: "start" })
    requestAnimationFrame(() => requestAnimationFrame(go))
    head.setAttribute("data-clue-spot", "")
    setTimeout(() => head.removeAttribute("data-clue-spot"), 4000)
    if (missing.length) return askFor("I’ve opened “Create a post or printable poster” on this page.")
    // everything's there: "show me the post" makes it at once
    if (what !== "both") {
      const label = what === "post" ? "Post for social media" : "Poster for printing"
      setTimeout(() => {
        const b = [...document.querySelectorAll<HTMLElement>("main button")].find((x) => shown(x) && x.textContent?.trim() === label)
        b?.click()
      }, 400)
      return { say: `Everything it needs is filled in, so I’ve made your ${what === "post" ? "social media post" : "printable poster"}. Check the name, contact and photo on it before you share it.` }
    }
    return { say: "Everything it needs is filled in. Press “Post for social media” or “Poster for printing” — whichever you need." }
  }
  const button = [...document.querySelectorAll<HTMLElement>("main button")].find(
    (b) => shown(b) && /^make a post or poster$/i.test(b.textContent?.trim() ?? "")
  )
  if (!button) return null
  button.scrollIntoView({ behavior: "smooth", block: "center" })
  button.click()
  if (missing.length) return askFor("I’ve opened “Post & poster” on this page.")
  return {
    say: `I’ve opened “Post & poster” on this page. Everything it needs is filled in — choose ${
      what === "post" ? "“Social media post”" : what === "poster" ? "“Printable poster”" : "the post or the poster"
    }.`,
  }
}

/** A typed answer to Clue's question about a change: "yes" makes it, "no" leaves it, a name or a town fills it in
    (then he asks "yes?" once more). Null when the message isn't an answer — then it's read as a new message. */
function answerAsk(ask: Ask | null, text: string): { next: Ask | null } | null {
  // "remove it" / "save it" after "this cat isn't yours — remove it from your search?"
  if (ask?.kind === "not-mine" && !ask.done) {
    if (
      /\b(remove|delete|archive|hide|yes|yeah|yep|sure|do it)\b|да\b|удали|убери|архив/i.test(
        text
      )
    )
      return { next: notMine(ask, "removed") }
    if (
      /\b(save|keep|not sure|unsure|maybe)\b|сохран|не уверен|оставь/i.test(
        text
      )
    )
      return { next: notMine(ask, "saved") }
  }
  if (ask?.kind === "edit") {
    if (saysYes(text)) {
      toast(applyEdit(ask.op))
      return { next: null }
    }
    if (saysNo(text)) {
      toast("OK — I’ve left it as it was.")
      return { next: null }
    }
  }
  if (ask?.kind === "edit-need") {
    if (saysNo(text)) return { next: null }
    const next = fillEdit(ask, text)
    if (next) return { next }
  }
  return null
}

const CONTACT =
  /\b(contact|message|write( to)?|get in touch|reach|talk to|call)\b/i

/** A thing the page lets Clue do (`data-clue-action`, such as the report's Contact button), if the message asks for
    it and the page has it */
function pageAction(name: string, asks: RegExp, text: string) {
  if (!asks.test(text)) return null
  return (
    [
      ...document.querySelectorAll<HTMLElement>(
        `main [data-clue-action="${name}"]`
      ),
    ].find((e) => e.getClientRects().length > 0) ?? null
  )
}

/** "that's not right", "undo", "change it back": about what Clue just wrote into the form */
const UNDO =
  /\b(not (correct|right)|that'?s wrong|wrong|undo|change it back|put it back|revert|i don[’']?t want|i won[’']?t|i didn[’']?t (say|ask|want))\b/i

/** A model reply that says it did something on the page — only the app does that, and tells him when it has */
const CLAIMS =
  /\bI(?:[’']ve| have)? (?:just |now )?(?:added|updated|changed|filled|put|sent|saved|removed|deleted|submitted|created|entered|set|replaced|corrected)\b/i

/** "fill in the form", "sign me in", "create my account": about the form on this page */
const FORM_TALK =
  /\b(fill (it |this |the form )?in|fill (out|in) the form|(sign|log) ?(me )?in|sign (me )?up|create (an |my )?account|register)\b/i

/** The page's own form Clue can write into (not his column, not the contact form, which has its own way): its name
    and email fields, whether it has a password, and its button */
function pageForm() {
  const forms: HTMLElement[] = [
    ...document.querySelectorAll<HTMLFormElement>("main form"),
  ].filter((f) => f.id !== "contact" && f.getClientRects().length > 0)
  // fields with no form round them (the post or poster's "Contact name", phone and email): their section is the form
  const loose = [
    ...document.querySelectorAll<HTMLInputElement>(
      'main input[type="email"], main input[autocomplete="given-name"], main input[autocomplete="name"]'
    ),
  ].filter(
    (i) =>
      !i.form &&
      i.getClientRects().length > 0 &&
      !i.closest("aside, [role=dialog][aria-label=Clue]")
  )
  for (const i of loose) {
    const box =
      i.closest<HTMLElement>("section, dialog, [role=dialog], [role=region]") ??
      i.closest<HTMLElement>("main")
    if (box && !forms.includes(box)) forms.push(box)
  }
  for (const f of forms) {
    const inputs = [...f.querySelectorAll<HTMLInputElement>("input")].filter(
      (i) => i.getClientRects().length > 0 && !i.disabled && !i.readOnly
    )
    const label = (i: HTMLInputElement) =>
      (
        (i.id &&
          f.querySelector(`label[for="${CSS.escape(i.id)}"]`)?.textContent) ||
        // a label around the field ("Your email" over it)
        i.closest("label")?.firstChild?.textContent ||
        i.getAttribute("aria-label") ||
        i.placeholder ||
        ""
      )
        // "Phone (optional · only shown to finders)" → "Phone"
        .replace(/\s*\(.*\)\s*$/, "")
        .trim()
    const email = inputs.find(
      (i) => i.type === "email" || i.autocomplete === "email"
    )
    const name = inputs.find(
      (i) =>
        i.type === "text" &&
        (i.autocomplete === "name" ||
          i.autocomplete === "given-name" ||
          /^(your |full |contact )?name\b/i.test(label(i)))
    )
    const phone = inputs.find(
      (i) =>
        i.type === "tel" ||
        i.autocomplete === "tel" ||
        /^phone\b/i.test(label(i))
    )
    const city = inputs.find(
      (i) =>
        i.type === "text" &&
        (i.autocomplete === "address-level2" ||
          /^(city|town)\b/i.test(label(i)))
    )
    if (!email && !name && !phone && !city) continue
    const button =
      f instanceof HTMLFormElement
        ? f.querySelector<HTMLButtonElement>(
            'button[type="submit"], button:not([type])'
          )
        : null
    return {
      email,
      name,
      phone,
      city,
      password: inputs.some(
        (i) => i.type === "password" || i.autocomplete.includes("password")
      ),
      // (fields with no form: nothing to press — what they hold is used as it is)
      submit: f instanceof HTMLFormElement ? button?.textContent?.trim() || "the button" : "",
      label,
    }
  }
  return null
}

/** Writes several fields one after another (a moment apart), as typing would, so a form that keeps each field
    from its last render still gets them all */
function fillOneByOne(fields: [HTMLInputElement, string][]) {
  fields.forEach(([input, value], i) =>
    window.setTimeout(() => setField(input, value), i * 40)
  )
}

/** Writes into a page's input as if typed, so the page's own form (React) takes it */
function setField(input: HTMLInputElement, value: string) {
  Object.getOwnPropertyDescriptor(
    HTMLInputElement.prototype,
    "value"
  )?.set?.call(input, value)
  input.dispatchEvent(new Event("input", { bubbles: true }))
}

/** What Clue asks the person to tell him, as his words say it: "your email address", "your new phone number" */
const ASKED: Record<string, RegExp> = {
  name: /\byour (full )?name\b/i,
  email: /\byour e-?mail( address)?\b/i,
  "pet-name": /\bnew name\b/i,
  phone: /\b(your )?(new )?phone number\b/i,
  home: /\b(the )?town or area\b/i,
  password: /\byour password\b/i,
}

/** Clue's words with what he asks for picked out in the colour of the form's required marks (#a32cf0, the same as
    their asterisks), so the person sees at once what to give him. `need`: a key of ASKED ("name", "email"…) or the
    words themselves ("a photo of your pet") */
function asked(text: string, need: readonly string[]): React.ReactNode {
  const res = need
    .map(
      (n) =>
        ASKED[n] ??
        (n.includes(" ")
          ? new RegExp(n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i")
          : undefined)
    )
    .filter((r): r is RegExp => !!r)
  if (!res.length) return text
  const all = new RegExp(res.map((r) => r.source).join("|"), "gi")
  const out: React.ReactNode[] = []
  let at = 0
  for (const m of text.matchAll(all)) {
    out.push(text.slice(at, m.index))
    out.push(
      <b key={m.index} className="font-bold text-[#a32cf0]">
        {m[0]}
      </b>
    )
    at = m.index + m[0].length
  }
  out.push(text.slice(at))
  return out
}

/** Carries out the owner's choice about a report that isn't their pet, and returns Clue's answer saying it's done */
function notMine(
  plan: Extract<Ask, { kind: "not-mine" }>,
  what: "removed" | "saved" | "unsaved"
): Ask {
  if (what === "unsaved") {
    setSaved(plan.id, false)
    toast("Removed from saved", {
      label: "Undo",
      run: () => setSaved(plan.id, true),
    })
  } else if (what === "removed") {
    setNotMine(plan.id, true)
    toast("Removed from your search", {
      label: "Undo",
      run: () => setNotMine(plan.id, false),
    })
  } else {
    setSaved(plan.id, true)
    toast("Saved — it stays in your search")
  }
  return { ...plan, done: what }
}

/** A link to `path` that the person can see on this page, outside Clue's own messages (Home's topic cards). Not on
    the full chat: there everything on the page is the conversation. */
function onPage(path: string): HTMLElement | null {
  if (location.pathname.startsWith("/chat")) return null
  // a pet's profile asked for ("my dog's profile"): the button opens it, even when the pet's card is on this page
  // (and My pets: "show me my pets" opens the section)
  if (/^\/pets(\/[^/]+)?$/.test(path)) return null
  // phone, AI Mode: the page is out of sight under the conversation — Clue gives the link and the person decides
  if (document.documentElement.dataset.phoneMode === "ai") return null
  const link = [
    ...document.querySelectorAll<HTMLElement>(`main a[href="${path}"]`),
  ].find(
    (a) =>
      a.getClientRects().length > 0 &&
      !a.closest("[role=dialog], [role=status], aside")
  )
  if (link) return link
  // the reports list with several filters on (?status=found,sighted): no single link goes there — the filters do
  if (
    path.startsWith("/lost-found/reports?status=") &&
    location.pathname === "/lost-found/reports"
  )
    return document.querySelector<HTMLElement>(
      'main nav[aria-label^="Filter reports"]'
    )
  return null
}

function ClueAsks({
  plan,
  onDone,
  onAsk,
  inChat,
  stay,
  onDiscuss,
  past = false,
  flat = false,
  words,
}: {
  plan: Ask
  /** Clue's own words for this answer (the local model), in place of the rules' */
  words?: string
  onDone: () => void
  onAsk: (next: Ask) => void
  /** in the assistant window: its header already says Clue, so no name over the message */
  inChat?: boolean
  /** Clue's column (split workspace): his answer stays after the page on the left changes */
  stay?: boolean
  /** Clue's column: the page this answer is about (null: none, or it is right here), shown when he is folded away */
  onDiscuss?: (path: string | null) => void
  /** an earlier answer in the conversation: its words and its way on stay; nothing lights up, no questions left open */
  past?: boolean
  /** phone, AI Mode: inside the conversation's white card — no shadow of its own (never a box in a box) */
  flat?: boolean
}) {
  const router = useRouter()
  const go = (path: string) => {
    // computer, Clue's column: it stays open beside the new page, his answer with it — the conversation goes on
    if (!stay) onDone()
    router.push(path)
  }
  // a change to the owner's details: made only after "yes", then Clue says it's done
  const change = (op: Parameters<typeof applyEdit>[0]) => {
    toast(applyEdit(op))
    onDone()
  }
  // the part of the site he means is right here on the page (Home's topic cards): he scrolls to it and lights it
  // up instead of giving a link to it
  // (worked out again for every new answer: the same ClueAsks shows the next one too)
  const target = useMemo(
    () =>
      !past && (plan.kind === "link" || plan.kind === "offer") && plan.path
        ? { path: plan.path, label: plan.label ?? plan.path }
        : null,
    [plan, past]
  )
  const spot = useMemo(() => (target ? onPage(target.path) : null), [target])
  // a view of this very page (the reports' Sighted filter): he switches it himself, the column stays
  const applied = !!spot && plan.kind === "link" && !!plan.apply
  useEffect(() => {
    if (applied && target) router.push(target.path, { scroll: false })
  }, [applied, target, router])
  useEffect(() => {
    if (!spot) return
    spot.scrollIntoView({ behavior: "smooth", block: "center" })
    spot.setAttribute("data-clue-spot", "")
    const off = () => spot.removeAttribute("data-clue-spot")
    const t = setTimeout(off, 6000)
    return () => (clearTimeout(t), off())
  }, [spot, target])
  // the page being talked about: when Clue is folded away (collapsed or closed), that's the page that shows
  useEffect(() => {
    if (past) return
    onDiscuss?.(spot || !target ? null : target.path)
    return () => onDiscuss?.(null)
  }, [spot, target, onDiscuss, past])
  const question =
    plan.kind === "did"
      ? plan.say
      : plan.kind === "where-change"
        ? `${plan.value ? `Put ${[plan.value, plan.also?.value].filter(Boolean).join(" and ")} in` : `Change your ${plan.field === "email" ? "email address" : "name"} in`} this message only, or in your profile too?`
        : plan.kind === "not-mine"
        ? plan.done === "removed"
          ? "Done — I’ve removed it from your search and put the report in your archive."
          : plan.done === "saved"
            ? "Saved — the report is in your saved reports and stays in your search."
            : plan.done === "unsaved"
              ? "Done — I’ve taken the report out of your saved reports."
              : `Got it — this ${plan.animal} isn’t yours. Shall I remove the report from your search? If you’re not sure, save it to check again later.`
        : applied && target
          ? plan.kind === "link" && plan.doneSay
            ? plan.doneSay
            : `Done — the list now shows ${target.label}.`
          : spot && target
            ? plan.kind === "offer" && plan.more
              ? `${plan.say} It’s right here on this page — I’ve highlighted it.`
              : `${target.label.replace(/^the /, "The ")} is right here on this page — I’ve highlighted it for you.`
            : plan.kind === "offer"
              ? plan.say
              : plan.kind === "link"
                ? plan.path === "/pets"
                  ? "Here are all your pets and their profiles."
                  : plan.path
                  ? /\breports$/.test(plan.label)
                    ? `Here are the ${plan.label.replace(/^the /, "")}.`
                    : `Here’s ${plan.label}.`
                  : `${plan.label === "That page" ? "That page" : `The ${plan.label} page`} is still in development — it’s coming soon. Meanwhile I can take you to Lost & Found, Adoption, Services & Care or the Shop.`
                : plan.kind === "edit" ||
                    plan.kind === "edit-open" ||
                    plan.kind === "edit-need"
                  ? plan.question
                  : plan.kind === "rename-which"
                    ? plan.name
                      ? `Which pet’s name should I change to ${plan.name}?`
                      : "Which pet’s name would you like to change?"
                    : plan.kind === "which-report"
                      ? `You have ${plan.reports.length} reports. Which one would you like to see?`
                      : plan.kind === "duplicate"
                        ? `You already have an unfinished report for ${plan.pet}. Would you like to continue it or create a new report?`
                        : plan.kind === "which-pet"
                          ? "I’m sorry. Which of your pets is missing? I’ll fill in the report from their profile."
                          : "Did you take the animal with you, or did you only see it?"
  return (
    // ≥ 1280 px: one more of Clue's messages — no second, small Clue: the big one (Home) or the chat's own (the
    // assistant window) is already there
    <div
      // phone: an answer is narrower than the screen (a gap on the right, as in other chats) — whose is whose at a glance
      className={cn(
        "flex items-start gap-2 max-md:pr-[15%]",
        inChat && "xl:pr-[10%]"
      )}
      role={past ? undefined : "status"}
    >
      {/* (phone: the same — Clue is shown once, by his first message or on Home's plate, not by every question) */}
      <Clue
        state="thinking"
        width={40}
        alt="Clue"
        className="max-md:hidden xl:hidden"
      />
      <div
        className={cn(
          "relative flex flex-col gap-2 rounded-[20px] rounded-tl-md bg-white px-3.5 py-3 text-[14px] leading-[19px] text-navy xl:w-full xl:gap-3 xl:rounded-[18px] xl:border xl:border-[#d8c8ee] xl:px-5 xl:py-4 xl:text-[17px] xl:leading-[26px] xl:text-[#69649a] xl:shadow-none",
          !inChat && "pr-11",
          !flat && "shadow-soft"
        )}
      >
        {/* on Home: × closes the question and brings back where it started (the chips); the assistant window has
            its own × */}
        {!inChat && (
          <button
            type="button"
            onClick={onDone}
            aria-label="Close Clue’s question"
            className="absolute top-2 right-2 grid size-8 cursor-pointer place-items-center rounded-full text-[24px] leading-none text-navy hover:bg-tint xl:top-3 xl:right-3 xl:rounded-[10px] xl:text-[26px] xl:text-[#69649a] xl:hover:bg-[#f1ebfb] xl:hover:text-navy"
          >
            ×
          </button>
        )}
        {!inChat && (
          <span className="hidden text-[15px] leading-[20px] font-bold tracking-[-0.35px] text-navy xl:block">
            AI-Clue
          </span>
        )}
        <p className="whitespace-pre-line">
          {asked(
            words?.trim() || question,
            past
              ? []
              : plan.kind === "did"
                ? [...(plan.need ?? []), ...(plan.mark ?? [])]
                : plan.kind === "edit-need"
                  ? [plan.need]
                  : []
          )}
        </p>
        <div className="flex flex-wrap gap-2 empty:hidden">
          {plan.kind === "did" ? null : plan.kind === "where-change" ? (
            past ? null : (
              <>
                <Button size="sm" className={cn("gap-1.5", DESK_CHAT_ACTION)} onClick={() => onAsk(chooseWhere(plan, "here"))}>
                  Only in this message
                </Button>
                <Button size="sm" variant="outline" onClick={() => onAsk(chooseWhere(plan, "profile"))}>
                  In my profile too
                </Button>
              </>
            )
          ) : plan.kind === "not-mine" ? (
            past || plan.done ? null : (
              <>
                <Button
                  size="sm"
                  className={cn("gap-1.5", DESK_CHAT_ACTION)}
                  onClick={() => onAsk(notMine(plan, "removed"))}
                >
                  Remove from my search
                </Button>
                <Button
                  size="sm"
                  className={cn("gap-1.5", DESK_CHAT_ACTION)}
                  onClick={() => onAsk(notMine(plan, "saved"))}
                >
                  Save it
                </Button>
              </>
            )
          ) : spot ||
            (past && plan.kind !== "offer" && plan.kind !== "link") ||
            // done right here once (Clue asked first): nothing left to tap
            (past && plan.kind === "offer" && plan.done) ||
            // a filter he switched himself: nothing left to tap, then or later
            (plan.kind === "link" &&
              plan.apply &&
              (past || applied)) ? null : plan.kind === "offer" ? (
            // the way there: the person taps it — Clue never opens a page by himself
            plan.done ? (
              // Clue asked first ("Shall I do it?"): yes does it here and he says so; no leaves it as it is
              <>
                <Button
                  size="sm"
                  className={cn("gap-1.5", DESK_CHAT_ACTION)}
                  onClick={() => {
                    const done = plan.done ?? ""
                    const then = plan.then
                    go(plan.to())
                    onAsk(
                      then && then.kind !== "go"
                        ? then
                        : { kind: "did", say: done }
                    )
                  }}
                >
                  {plan.button}
                </Button>
                {plan.no && (
                  <Button size="sm" variant="outline" onClick={onDone}>
                    {plan.no}
                  </Button>
                )}
              </>
            ) : (
              <Button
                size="sm"
                className={cn("gap-1.5", DESK_CHAT_ACTION)}
                onClick={() => go(plan.to())}
              >
                {plan.button}
                <ArrowRightIcon size={16} />
              </Button>
            )
          ) : plan.kind === "link" ? (
            // the link itself: one tap, no searching the site. A page still in development: no link
            plan.path ? (
              <Button
                size="sm"
                className={cn("gap-1.5", DESK_CHAT_ACTION)}
                onClick={() => plan.path && go(plan.path)}
              >
                Open {plan.label}
                <ArrowRightIcon size={16} />
              </Button>
            ) : null
          ) : plan.kind === "edit" ? (
            <>
              <Button size="sm" onClick={() => change(plan.op)}>
                {plan.yes}
              </Button>
              <Button size="sm" variant="outline" onClick={onDone}>
                No, keep it
              </Button>
            </>
          ) : plan.kind === "edit-need" ? (
            // the answer is typed in the line below
            <Button size="sm" variant="outline" onClick={onDone}>
              Not now
            </Button>
          ) : plan.kind === "edit-open" ? (
            // the page may already be open: it hears "buddy:edit" and opens its form
            <Button
              size="sm"
              variant="outline"
              onClick={() => (
                go(plan.path),
                window.dispatchEvent(
                  new CustomEvent("buddy:edit", { detail: plan.path })
                )
              )}
            >
              {plan.label}
            </Button>
          ) : plan.kind === "rename-which" ? (
            plan.pets.map((p) => (
              <Button
                key={p.id}
                size="sm"
                variant="outline"
                onClick={() => {
                  // which pet: then Clue asks "yes?" (or the new name) — he never changes it on a tap alone
                  const next = plan.name
                    ? askRename(p.id, plan.name)
                    : askNewName(p)
                  if (next) onAsk(next)
                }}
              >
                {plan.name ? `${p.name} → ${plan.name}` : p.name}
              </Button>
            ))
          ) : plan.kind === "which-report" ? (
            plan.reports.map((r, i) => (
              <Button
                key={r.id}
                size="sm"
                variant={i ? "outline" : "default"}
                onClick={() => go(openReport(r.id, r.draft))}
              >
                {r.label}
              </Button>
            ))
          ) : plan.kind === "which-pet" ? (
            <>
              {plan.pets.map((p) => (
                <Button
                  key={p.id}
                  size="sm"
                  onClick={() => {
                    const pet = getState().pets.find((x) => x.id === p.id)
                    if (pet) go(lostPathFor(pet, plan.text))
                  }}
                >
                  {p.name}
                </Button>
              ))}
              <Button
                size="sm"
                variant="outline"
                onClick={() => (startLostReport(plan.text), go(REPORT_PATH))}
              >
                Another animal
              </Button>
            </>
          ) : plan.kind === "duplicate" ? (
            <>
              <Button
                size="sm"
                onClick={() => (openDraft(plan.draftId), go(REPORT_PATH))}
              >
                Continue existing report
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={() => (startLostReport(plan.text), go(REPORT_PATH))}
              >
                Create a new report
              </Button>
            </>
          ) : (
            <>
              <Button size="sm" onClick={() => go(goFound(plan.text, false))}>
                I have it with me
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={() => go(goFound(plan.text, true))}
              >
                I only saw it
              </Button>
            </>
          )}
        </div>
      </div>
    </div>
  )
}

/**
 * AI field (Figma: "✧ + pink outline"): a value Clue filled in from what the user said.
 * Without `fromAi` it renders as a plain white field.
 */
export function AiField({
  icon,
  children,
  hint = "✧ from what you said",
  fromAi = true,
  className,
}: {
  icon?: React.ReactNode
  children: React.ReactNode
  hint?: React.ReactNode
  fromAi?: boolean
  className?: string
}) {
  return (
    <div
      className={cn(
        "relative flex min-h-[46px] flex-col gap-0.5 rounded-[23px] bg-white py-[11px] pr-4 text-[15px] leading-5 font-bold text-navy shadow-[0_3px_10px_rgb(16_40_139/0.06)]",
        icon ? "pl-[42px]" : "pl-4",
        fromAi &&
          "shadow-[0_3px_10px_rgb(16_40_139/0.06),inset_0_0_0_1.5px_var(--pink)]",
        className
      )}
    >
      {icon && (
        <span className="absolute top-[13px] left-[15px] [&_svg]:size-[18px]">
          {icon}
        </span>
      )}
      <span>{children}</span>
      {fromAi && hint && (
        <i className="text-[11.5px] leading-[15px] font-semibold text-pink-hint not-italic">
          {hint}
        </i>
      )}
    </div>
  )
}

/** AI dock (Figma: "Mic, text, send"): Clue's question panel pinned above the tab bar on the report. */
export function AiDock({
  question,
  placeholder = "Type or say it…",
  sendLabel = "Send",
  skippable,
  className,
}: {
  question: React.ReactNode
  placeholder?: string
  sendLabel?: string
  skippable?: boolean
  className?: string
}) {
  return (
    <div
      className={cn(
        "flex flex-col gap-2 rounded-[24px] bg-white/94 px-3.5 pt-2.5 pb-3 shadow-[0_10px_30px_rgb(16_40_139/0.14)] backdrop-blur-sm",
        className
      )}
    >
      <div className="flex items-center gap-2">
        <Clue state="thinking" width={34} alt="" />
        <p className="flex-1 text-sm leading-[19px] font-semibold text-navy">
          {question}
        </p>
        {skippable && (
          <button
            type="button"
            className="shrink-0 cursor-pointer text-xs text-muted-foreground underline"
          >
            Skip
          </button>
        )}
      </div>
      <div className="flex items-center gap-2">
        <Button
          type="button"
          variant="outline"
          size="icon"
          aria-label="Speak"
          className="shrink-0 bg-white shadow-[0_4px_12px_rgb(16_40_139/0.1)]"
        >
          <Image src="/assets/mic.svg" alt="" width={22} height={22} />
        </Button>
        <input
          placeholder={placeholder}
          className="h-11 min-w-0 flex-1 rounded-[22px] bg-[#f1f4fb] px-3.5 text-[15px] text-navy outline-none placeholder:text-periwinkle-2 focus:bg-white focus:shadow-[inset_0_0_0_1.5px_var(--navy)]"
        />
        <Button type="button" className="h-11 shrink-0 px-4">
          {sendLabel}
        </Button>
      </div>
    </div>
  )
}
