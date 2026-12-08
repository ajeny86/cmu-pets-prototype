"use client"

import Image from "next/image"
import { usePathname, useRouter } from "next/navigation"
import { useEffect, useRef, useState } from "react"

import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import { Clue } from "@/components/buddy/clue"
import { ClueCalm, DESK_INPUT_STATES, DeskChatHead, deskChat } from "@/components/buddy/desktop"
import { ArrowRightIcon } from "@/components/buddy/icons"
import { MicButton } from "@/components/buddy/kit"
import { goFound, openReport, planMessage, REPORT_PATH, saysNo, saysYes, startLostReport, type Plan } from "@/lib/guide"
import { openDraft } from "@/lib/drafts"
import { lostPathFor } from "@/lib/pet-status"
import { applyEdit, askNewName, askRename, fillEdit } from "@/lib/edit-intent"
import { getState } from "@/lib/store"
import { toast } from "@/lib/toast"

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
      <Clue state="hello" width={128} priority className="-ml-2 drop-shadow-[0_10px_12px_rgb(91_75_196/0.18)]" />
      <div className="relative flex-1 rounded-[22px_22px_22px_8px] bg-frost px-3.5 pt-3 pb-[13px] shadow-soft before:absolute before:top-[30px] before:-left-1.5 before:size-3.5 before:rotate-45 before:rounded-[3px] before:bg-frost">
        <h2 className="relative text-section">{title}</h2>
        <p className="relative mt-1 text-[13px] leading-[18px] text-muted-foreground">{children}</p>
      </div>
    </div>
  )
}

const TRY = ["I lost my pet", "I found an animal", "Find a vet", "I want to adopt"]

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
    const text = t.trim()
    if (!text) {
      toast("Tell Clue what happened — or what you’re looking for")
      return
    }
    setV("")
    if (onSend) return onSend(text)
    const a = answerAsk(ask, text)
    if (a) return setAsk(a.next)
    const p = planMessage(text)
    if (p.kind === "go") router.push(p.path)
    else setAsk(p)
  }
  return (
    <div className="flex flex-col gap-3">
      <form
        onSubmit={(e) => {
          e.preventDefault()
          send()
        }}
        className={cn(
          "flex min-h-14 cursor-text items-center gap-1 rounded-[28px] bg-white py-[7px] pr-[7px] pl-5 shadow-lift focus-within:shadow-[0_10px_28px_rgb(16_40_139/0.16),inset_0_0_0_1.5px_#c9d1ee]",
          // computer: the glass message box (Figma 1243:1141)
          "xl:min-h-[68px] xl:rounded-[20px] xl:border xl:border-white/85 xl:bg-white/65 xl:py-[12px] xl:pr-[8px] xl:pl-7 xl:shadow-[0_14px_30px_rgb(101_80_128/0.11)] xl:backdrop-blur-md xl:focus-within:shadow-[0_14px_30px_rgb(101_80_128/0.11)]",
          DESK_INPUT_STATES,
          className
        )}
      >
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
        <MicButton value={v} onText={setV} />
        <Button type="submit" size="icon-sm" aria-label="Send to Clue" className="size-[42px] xl:bg-d-send xl:hover:bg-[#203b9c] xl:hover:shadow-none">
          <ArrowRightIcon className="xl:size-4" />
        </Button>
      </form>
      {ask && <ClueAsks plan={ask} onDone={() => setAsk(null)} onAsk={setAsk} />}
      {!onSend && (
        // ≥ 1280 px: while Clue asks, his question takes the chips' place (as in the assistant window), so Home's
        // hero keeps its height and nothing runs onto the cards under it
        <div className={cn("flex flex-col gap-2 xl:gap-[11px]", ask && "xl:hidden")}>
          <span className="text-[13px] font-bold text-navy xl:text-[14px] xl:text-d-ink">Try asking me</span>
          <div className="flex flex-wrap gap-2">
            {TRY.map((t) => (
              <button
                key={t}
                type="button"
                // the words go into the box; the person sends them (and can add to them first)
                onClick={() => {
                  setV(t)
                  box.current?.focus()
                }}
                className="cursor-pointer rounded-full bg-white px-3.5 py-2 text-[13.5px] font-semibold text-navy shadow-[0_2px_8px_rgb(16_40_139/0.08)] hover:bg-tint xl:h-[42.5px] xl:rounded-[12px] xl:border xl:border-d-chip-line xl:bg-d-chip xl:px-[17px] xl:py-0 xl:text-[15px] xl:tracking-[-0.3px] xl:text-d-ink xl:shadow-none xl:hover:border-d-hover-line xl:hover:bg-d-hover xl:hover:shadow-[inset_0_0_0_0.5px_var(--d-hover-line),0_5px_8px_rgb(117_81_189/0.2)]"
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

/** Clue pinned at the bottom of a page (Design System v2: "Clue pinned above the tab bar… its answers open in a panel
    with × in the corner"). It never scrolls away. Folded, it is only Clue in the corner saying "Questions? Tap me" — no
    long empty box across the page. Tapping him unfolds the message box and his panel above it (his hello, what to try,
    his question when a message could mean two things); × or Esc folds it back. `className` places the unfolded box. */
export function ClueDock({
  placeholder = "Ask Clue a question…",
  className,
  inMenu = false,
}: {
  placeholder?: string
  className?: string
  /** Tablet and computer: Clue stands in the page's menu on the left, and his line and answers open right from him. */
  inMenu?: boolean
}) {
  const router = useRouter()
  const [v, setV] = useState("")
  const [open, setOpen] = useState(false)
  const [ask, setAsk] = useState<Exclude<Plan, { kind: "go" }> | null>(null)
  // on a pet's page, "his name is Bunny" is about that pet
  const petId = usePathname().match(/^\/pets\/([^/?#]+)/)?.[1]
  useEffect(() => {
    if (!open) return
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false)
    window.addEventListener("keydown", esc)
    return () => window.removeEventListener("keydown", esc)
  }, [open])
  const send = (t = v) => {
    const text = t.trim()
    if (!text) {
      setOpen(true)
      return
    }
    setV("")
    // an answer to Clue's own question ("yes", the new name, the new town) carries on that conversation
    const a = answerAsk(ask, text)
    if (a) {
      setAsk(a.next)
      if (!a.next) setOpen(false)
      return
    }
    const p = planMessage(text, petId)
    if (p.kind === "go") router.push(p.path)
    else {
      setAsk(p)
      setOpen(true)
    }
  }

  // his answers: the hello (beside a small Clue, unless the big one is right there), his question or what to try
  const panel = (
    // (computer: Desktop / Chat / Floating Clue assistant — the glass Clue on top, flat white messages, lilac chips)
    <div role="dialog" aria-label="Clue" className={cn("relative flex max-h-[min(55svh,480px)] flex-col rounded-[24px] bg-[#f6f7fc] shadow-lift xl:gap-4", deskChat.panel)}>
      <DeskChatHead link={{ href: "/chat", label: "Open full chat & history" }} />
      <button
        type="button"
        onClick={() => setOpen(false)}
        aria-label="Close"
        className={cn("absolute top-2 right-2 z-10 grid size-9 cursor-pointer place-items-center rounded-full text-2xl leading-none text-navy hover:bg-tint", deskChat.close)}
      >
        ×
      </button>
      <div className={cn("flex min-h-0 flex-col gap-3 overflow-y-auto overscroll-contain p-4 pt-5", deskChat.list)}>
        <div className="flex items-end gap-2 pr-8 xl:pr-0">
          {!inMenu && <Clue state="hello" width={52} alt="Clue" className="shrink-0" />}
          <p className={cn("rounded-[20px] bg-white px-3.5 py-2.5 text-[14.5px] leading-[20px] text-navy", !inMenu && "speech-left mb-1 rounded-bl-md", inMenu && "lg:text-[15.5px] lg:leading-[22px]", deskChat.msg, "xl:mb-0")}>
            How can I help? Ask me anything about your pets, a lost or found animal, or care nearby.
          </p>
        </div>
        {ask ? (
          <ClueAsks plan={ask} onDone={() => (setAsk(null), setOpen(false))} onAsk={setAsk} inChat />
        ) : (
          <div className="flex flex-col gap-2">
            <span className="text-[13px] font-bold text-navy xl:hidden">Try asking me</span>
            <div className={cn("flex flex-wrap gap-2", deskChat.chips)}>
              {TRY.map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => send(t)}
                  className={cn("cursor-pointer rounded-full bg-white px-3.5 py-2 text-[13.5px] font-semibold text-navy shadow-[0_2px_8px_rgb(16_40_139/0.08)] hover:bg-tint", deskChat.chip)}
                >
                  {t}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  )
  const line = (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        send()
      }}
      className={cn("flex min-h-14 items-center gap-1 rounded-[28px] bg-white py-[7px] pr-[7px] pl-5 shadow-lift focus-within:shadow-[0_10px_28px_rgb(16_40_139/0.16),inset_0_0_0_1.5px_#c9d1ee]", deskChat.line, "xl:focus-within:shadow-[0_8px_12px_rgb(117_97_206/0.12)]")}
    >
      <input
        value={v}
        aria-label="Ask Clue"
        onChange={(e) => setV(e.target.value)}
        autoFocus
        placeholder={placeholder}
        className="h-10 min-w-0 flex-1 bg-transparent text-base text-navy outline-none placeholder:text-[#767fa3] xl:text-[17px] xl:placeholder:text-[#69649a]"
      />
      <MicButton value={v} onText={setV} />
      <Button type="submit" size="icon-sm" aria-label="Send to Clue" className="size-[42px] xl:size-10 xl:rounded-[14px] xl:bg-[#0b1e70]">
        <ArrowRightIcon />
      </Button>
    </form>
  )

  // Tablet and computer, in the menu: Clue stays where he is. Folded, a bubble at his side (from his mouth down) says
  // "Questions? Click me"; tapping him swaps it for the line, right where the bubble was, with his answers above it.
  if (inMenu)
    return (
      <div className={cn("relative w-fit px-2 xl:-ml-12 xl:px-0", className)}>
        <button type="button" onClick={() => setOpen((o) => !o)} aria-label={open ? "Close Clue" : "Ask Clue a question"} aria-expanded={open} className="group block cursor-pointer text-left">
          <Clue state="hello" width={112} alt="" className="drop-shadow-[0_10px_16px_rgb(91_75_196/0.22)] transition-transform group-hover:-translate-y-0.5 lg:hidden" />
          <Clue state="hello" width={140} alt="" className="hidden drop-shadow-[0_12px_20px_rgb(91_75_196/0.24)] transition-transform group-hover:-translate-y-0.5 lg:block xl:hidden" />
          {/* computer: the calm glass Clue with the lavender "Questions? Click me" bubble at his side */}
          <ClueCalm width={120} className="hidden transition-transform group-hover:-translate-y-0.5 xl:block" />
          {!open && (
            <span className="absolute top-1/2 left-[calc(100%+6px)] hidden h-[88px] w-[180px] -translate-y-1/2 flex-col justify-center gap-1 bg-[url(/assets/desktop/ask-bubble-compact.svg)] bg-[length:100%_100%] pr-3 pl-[18px] xl:flex">
              <span className="text-[17px] leading-6 font-bold text-[#8052c1]">Questions?</span>
              <span className="text-[15px] leading-5 text-[#76519e] underline underline-offset-[3px] group-hover:text-[#8052c1]">Click me</span>
            </span>
          )}
          {!open && (
            <span className="speech-left speech-up xl:hidden absolute top-[50%] left-[calc(87%+8px)] flex flex-col rounded-[18px] rounded-tl-sm bg-white px-3.5 py-2 text-[15px] leading-[19px] font-bold whitespace-nowrap text-navy transition-colors group-hover:bg-tint lg:text-[16px] lg:leading-5">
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
          <div className={cn("absolute top-[40%] left-[calc(87%+8px)] z-[800] w-[min(600px,calc(100vw-330px))] xl:top-auto xl:-bottom-6 xl:left-[calc(100%+16px)] xl:flex xl:flex-col", deskChat.card)}>
            <div className="absolute inset-x-0 bottom-full mb-2 xl:static xl:mb-0">{panel}</div>
            {line}
          </div>
        )}
      </div>
    )

  if (!open)
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label="Ask Clue a question"
        className="group fixed right-3 bottom-[calc(92px+env(safe-area-inset-bottom))] z-[800] flex cursor-pointer items-end md:right-8 md:bottom-5 lg:right-[max(2rem,calc((100vw-1100px)/2))]"
      >
        <span className="speech-right mb-9 rounded-[18px] rounded-br-md bg-white px-3.5 py-2 text-[14px] leading-[18px] font-bold text-navy transition-colors group-hover:bg-tint md:mb-11 md:px-4 md:py-2.5 md:text-[15px]">
          {/* says what to do with him: tap on a phone or tablet, click on a computer */}
          <span className="lg:hidden">Questions? Tap me</span>
          <span className="hidden lg:inline">Questions? Click me</span>
        </span>
        <Clue state="hello" width={72} alt="" className="drop-shadow-[0_8px_14px_rgb(91_75_196/0.22)] transition-transform group-hover:-translate-y-0.5 md:hidden" />
        <Clue state="hello" width={92} alt="" className="hidden drop-shadow-[0_10px_16px_rgb(91_75_196/0.22)] transition-transform group-hover:-translate-y-0.5 md:block" />
      </button>
    )
  return (
    <div className={cn("fixed inset-x-3 bottom-[calc(98px+env(safe-area-inset-bottom))] z-[800] mx-auto flex max-w-[560px] flex-col gap-2 md:bottom-6", className)}>
      {panel}
      {line}
    </div>
  )
}

/** Clue asks before going anywhere when the message could mean two things, or matches a draft you have. */
type Ask = Exclude<Plan, { kind: "go" }>

/** A typed answer to Clue's question about a change: "yes" makes it, "no" leaves it, a name or a town fills it in
    (then he asks "yes?" once more). Null when the message isn't an answer — then it's read as a new message. */
function answerAsk(ask: Ask | null, text: string): { next: Ask | null } | null {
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

function ClueAsks({
  plan,
  onDone,
  onAsk,
  inChat,
}: {
  plan: Ask
  onDone: () => void
  onAsk: (next: Ask) => void
  /** in the assistant window: its header already says Clue, so no name over the message */
  inChat?: boolean
}) {
  const router = useRouter()
  const go = (path: string) => {
    onDone()
    router.push(path)
  }
  // a change to the owner's details: made only after "yes", then Clue says it's done
  const change = (op: Parameters<typeof applyEdit>[0]) => {
    toast(applyEdit(op))
    onDone()
  }
  const question =
    plan.kind === "offer"
      ? plan.say
      : plan.kind === "link"
      ? plan.path
        ? `Here’s ${plan.label}.`
        : `${plan.label === "That page" ? "That page" : `The ${plan.label} page`} is still in development — it’s coming soon. Meanwhile I can take you to Lost & Found, Adoption, Services & Care or the Shop.`
      : plan.kind === "edit" || plan.kind === "edit-open" || plan.kind === "edit-need"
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
    <div className="flex items-start gap-2" role="status">
      <Clue state="thinking" width={40} alt="Clue" className="xl:hidden" />
      <div className={cn("relative flex flex-col gap-2 rounded-[20px] rounded-tl-md bg-white px-3.5 py-3 text-[14px] leading-[19px] text-navy shadow-soft xl:w-full xl:gap-3 xl:rounded-[18px] xl:border xl:border-[#d8c8ee] xl:px-5 xl:py-4 xl:text-[17px] xl:leading-[26px] xl:text-[#69649a] xl:shadow-none", !inChat && "pr-11")}>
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
        {!inChat && <span className="hidden text-[15px] leading-[20px] font-bold tracking-[-0.35px] text-navy xl:block">Clue</span>}
        <p>{question}</p>
        <div className="flex flex-wrap gap-2">
          {plan.kind === "offer" ? (
            // the way there: the person taps it — Clue never opens a page by himself
            <Button size="sm" className="gap-1.5" onClick={() => go(plan.to())}>
              {plan.button}
              <ArrowRightIcon size={16} />
            </Button>
          ) : plan.kind === "link" ? (
            // the link itself: one tap, no searching the site. A page still in development: no link
            plan.path ? (
              <Button size="sm" className="gap-1.5" onClick={() => plan.path && go(plan.path)}>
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
            <Button size="sm" variant="outline" onClick={() => (go(plan.path), window.dispatchEvent(new CustomEvent("buddy:edit", { detail: plan.path })))}>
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
                  const next = plan.name ? askRename(p.id, plan.name) : askNewName(p)
                  if (next) onAsk(next)
                }}
              >
                {plan.name ? `${p.name} → ${plan.name}` : p.name}
              </Button>
            ))
          ) : plan.kind === "which-report" ? (
            plan.reports.map((r, i) => (
              <Button key={r.id} size="sm" variant={i ? "outline" : "default"} onClick={() => go(openReport(r.id, r.draft))}>
                {r.label}
              </Button>
            ))
          ) : plan.kind === "which-pet" ? (
            <>
              {plan.pets.map((p) => (
                <Button key={p.id} size="sm" onClick={() => {
                  const pet = getState().pets.find((x) => x.id === p.id)
                  if (pet) go(lostPathFor(pet, plan.text))
                }}>
                  {p.name}
                </Button>
              ))}
              <Button size="sm" variant="outline" onClick={() => (startLostReport(plan.text), go(REPORT_PATH))}>
                Another animal
              </Button>
            </>
          ) : plan.kind === "duplicate" ? (
            <>
              <Button size="sm" onClick={() => (openDraft(plan.draftId), go(REPORT_PATH))}>
                Continue existing report
              </Button>
              <Button size="sm" variant="outline" onClick={() => (startLostReport(plan.text), go(REPORT_PATH))}>
                Create a new report
              </Button>
            </>
          ) : (
            <>
              <Button size="sm" onClick={() => go(goFound(plan.text, false))}>
                I have it with me
              </Button>
              <Button size="sm" variant="outline" onClick={() => go(goFound(plan.text, true))}>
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
        fromAi && "shadow-[0_3px_10px_rgb(16_40_139/0.06),inset_0_0_0_1.5px_var(--pink)]",
        className
      )}
    >
      {icon && <span className="absolute top-[13px] left-[15px] [&_svg]:size-[18px]">{icon}</span>}
      <span>{children}</span>
      {fromAi && hint && (
        <i className="text-[11.5px] leading-[15px] font-semibold text-pink-hint not-italic">{hint}</i>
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
        <p className="flex-1 text-sm leading-[19px] font-semibold text-navy">{question}</p>
        {skippable && (
          <button type="button" className="shrink-0 cursor-pointer text-xs text-muted-foreground underline">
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
