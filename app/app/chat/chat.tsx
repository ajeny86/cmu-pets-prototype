"use client"

import Link from "next/link"
import { useEffect, useRef, useState } from "react"

import { chatReply, isQuestion, REPORT_PATH, startLostReport } from "@/lib/guide"
import { clueStatus, streamClue, type ClueStatus } from "@/lib/ai/clue-chat"
import { CHAT_HELLO, getState, update, useBuddy } from "@/lib/store"
import { Clue } from "@/components/buddy/clue"
import { ClueGlass } from "@/components/buddy/desktop"
import { AskBar } from "@/components/buddy/kit"
import { BackLink } from "@/components/buddy/page-title"
import { ReadAloud } from "@/components/buddy/read-aloud"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"

export function Chat() {
  const s = useBuddy()
  const [typing, setTyping] = useState(false)
  const [status, setStatus] = useState<ClueStatus | null | undefined>(undefined)
  const end = useRef<HTMLDivElement>(null)
  const live = useRef<AbortController | null>(null)

  useEffect(() => {
    end.current?.scrollIntoView({ behavior: "smooth", block: "end" })
  }, [s.chat, typing])

  useEffect(() => {
    let on = true
    clueStatus().then((st) => on && setStatus(st))
    return () => {
      on = false
      live.current?.abort()
    }
  }, [])

  const send = async (text: string) => {
    live.current?.abort() // a new message stops the reply still being written
    const ctl = new AbortController()
    live.current = ctl

    // links and intent stay rule-based, so the buttons always go to the right screen
    const r = chatReply(text)
    update((st) => {
      st.chat.push({ from: "me", text })
    })

    // "I lost my dog Rex yesterday": the report fills in from the message, and Clue offers it — the person opens it
    // with the button; Clue never takes them away by himself
    if (r.intent === "lost" && !isQuestion(text)) {
      setTyping(false)
      startLostReport(text)
      update((st) => {
        st.chat.push({ from: "ai", text: "I’m so sorry your pet is missing. Let’s fill in a lost pet report together — I’ve noted what you told me, and I’ll guide you through the rest step by step.", links: [{ href: REPORT_PATH, label: "Report a lost pet" }] })
      })
      return
    }
    // buttons only when the message is clearly about one part of the app; the AI's answer stands on its own otherwise
    const links = r.intent === "lost" ? [{ href: REPORT_PATH, label: "Report a lost pet" }] : r.intent ? r.links : undefined
    const history = getState().chat
    setTyping(true)

    // the reply streams in; the store is written in small batches, not on every token
    let at = -1
    let pending = ""
    let timer: ReturnType<typeof setTimeout> | undefined
    const flush = () => {
      timer = undefined
      if (!pending || ctl.signal.aborted) return
      const t = pending
      pending = ""
      update((st) => {
        if (at < 0 || !st.chat[at]) {
          st.chat.push({ from: "ai", text: "", links })
          at = st.chat.length - 1
        }
        st.chat[at].text += t
      })
      setTyping(false)
    }

    try {
      await streamClue(
        history,
        (t) => {
          pending += t
          timer ??= setTimeout(flush, 60)
        },
        ctl.signal
      )
      clearTimeout(timer)
      flush()
    } catch {
      clearTimeout(timer)
      if (ctl.signal.aborted) return
      flush()
      // local model off or failed: today's rule-based reply
      const fallback = r.intent === "lost" ? { text: "Search the area where you last saw your pet, ask neighbours and call nearby vets and shelters. A lost report lets me search nearby for you.", links } : { text: r.text, links: r.links }
      if (at < 0) update((st) => void st.chat.push({ from: "ai", ...fallback }))
      setStatus((st) => (st ? { ...st, ok: false } : st))
    } finally {
      if (live.current === ctl) {
        live.current = null
        setTyping(false)
      }
    }
  }

  const clear = () => {
    live.current?.abort()
    setTyping(false)
    update((st) => void (st.chat = [CHAT_HELLO]))
  }

  // computer (≥ 1280 px): Desktop · redis D · 07 — the conversations on the left (New conversation starts over, as
  // "Clear chat" does on the phone), Clue and the chat on the right
  return (
    <div className="flex flex-1 flex-col gap-3 pt-2 pb-4 xl:grid xl:grid-cols-[260px_minmax(0,1fr)] xl:grid-rows-[auto_auto_1fr_auto] xl:gap-x-8 xl:gap-y-0 xl:pt-0 xl:pb-10">
      <div className="flex items-center justify-between xl:col-start-1 xl:row-start-1">
        <BackLink href="/">Home</BackLink>
        {s.chat.length > 1 && (
          <button type="button" className="cursor-pointer text-xs font-semibold text-muted-foreground hover:underline xl:hidden" onClick={clear}>
            Clear chat
          </button>
        )}
      </div>
      <aside className="hidden flex-col items-start gap-6 rounded-[24px] border border-[#ece5f8] bg-[#f8f6fd] px-5 py-6 xl:col-start-1 xl:row-span-3 xl:row-start-2 xl:mt-[26px] xl:flex xl:min-h-[674px]">
        <h2 className="text-[20px] font-bold text-d-title">Conversations</h2>
        <Button type="button" onClick={clear} className="h-11 w-full rounded-[12px] text-[14px]">
          New conversation
        </Button>
        <b className="text-[14px] text-d-secondary">History</b>
        <p className="text-[14px] leading-[22px] text-d-secondary">Your conversations will appear here.</p>
      </aside>
      <div className="flex items-center gap-2.5 xl:col-start-2 xl:row-span-2 xl:row-start-1 xl:-mt-2 xl:mb-8 xl:gap-[18px]">
        <Clue state="thinking" width={56} className="xl:hidden" />
        <ClueGlass width={80} className="hidden -scale-x-100 xl:block" />
        <div>
          <h1 className="text-section xl:text-[32px] xl:leading-[42px] xl:font-bold xl:tracking-[-0.55px] xl:text-navy">Clue · Chat</h1>
          <p className="text-xs text-muted-foreground xl:mt-1 xl:text-[16px] xl:leading-[24px] xl:text-d-secondary">
            {status === undefined
              ? "Your AI guide · runs on this device"
              : status?.ok
                ? `Your AI guide · ${status.model} on this device`
                : "Your AI guide · local AI off, simple replies"}
          </p>
        </div>
      </div>

      <div
        className="flex flex-1 flex-col gap-2.5 rounded-card bg-white/60 p-3 md:min-h-[420px] md:p-5 xl:col-start-2 xl:row-start-3 xl:min-h-[530px] xl:gap-5 xl:rounded-[28px] xl:border xl:border-[#e5dcf7] xl:bg-[linear-gradient(135.9deg,rgb(255_255_255/0.8)_13.4%,rgb(255_255_255/0.25)_86.6%),linear-gradient(#f1ecff,#f1ecff)] xl:p-[27px] xl:shadow-[0_12px_24px_rgb(117_97_206/0.08)]"
        aria-live="polite"
      >
        {s.chat.map((m, i) => (
          <div key={i} className={cn("flex max-w-[85%] flex-col gap-2 xl:max-w-none xl:gap-4", m.from === "me" ? "self-end items-end xl:max-w-[60%]" : "self-start xl:self-stretch")}>
            <div className="flex items-start gap-8">
              <p
                className={cn(
                  "rounded-[20px] px-3.5 py-2.5 text-[14px] leading-[19px] whitespace-pre-line xl:text-[18px] xl:leading-[27px] xl:after:hidden",
                  m.from === "me"
                    ? "speech-right rounded-br-md bg-navy text-white xl:rounded-[20px] xl:px-[22px] xl:py-[18px] xl:shadow-[0_5px_14px_rgb(16_40_139/0.1)]"
                    : "speech-left rounded-bl-md bg-white text-navy shadow-soft xl:w-[790px] xl:max-w-full xl:rounded-[18px] xl:bg-white/80 xl:px-5 xl:py-[17px] xl:tracking-[-0.36px] xl:text-d-secondary xl:shadow-none xl:filter-none"
                )}
              >
                {m.text}
              </p>
              {m.from !== "me" && m.text && <ReadAloud text={m.text} className="hidden xl:grid" />}
            </div>
            {m.links && (
              <div className="flex flex-wrap gap-1.5 xl:gap-3">
                {m.links.map((l, k) => (
                  <Link
                    key={l.href}
                    href={l.href}
                    className={cn(
                      "rounded-full bg-topic-pink px-3 py-1.5 text-xs font-bold text-pink-ink hover:brightness-95",
                      // computer: the first is the main button (Upload photo), the rest are lilac (Answer questions)
                      "xl:flex xl:h-12 xl:min-w-[190px] xl:items-center xl:justify-center xl:rounded-[14px] xl:px-6 xl:text-[16px] xl:hover:brightness-100",
                      k === 0
                        ? "xl:bg-navy xl:text-white xl:hover:bg-[#254bc2] xl:hover:shadow-[inset_0_0_0_1.5px_#5278ed,0_5px_8px_rgb(117_81_189/0.2)]"
                        : "xl:bg-[#e7deff] xl:text-navy xl:hover:bg-d-hover xl:hover:shadow-[inset_0_0_0_1.5px_var(--d-hover-line),0_5px_8px_rgb(117_81_189/0.2)]"
                    )}
                  >
                    {l.label}
                  </Link>
                ))}
              </div>
            )}
          </div>
        ))}
        {typing && <p className="self-start rounded-[20px] bg-white px-3.5 py-2.5 text-navy shadow-soft xl:rounded-[18px] xl:bg-white/80 xl:px-5 xl:py-[17px] xl:text-d-secondary xl:shadow-none">…</p>}
        <div ref={end} />
      </div>
      <AskBar placeholder="Type a message…" onSend={send} className="sticky bottom-4 xl:col-start-2 xl:row-start-4 xl:mt-6" />
    </div>
  )
}
