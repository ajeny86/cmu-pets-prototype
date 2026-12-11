"use client"

import { useEffect, useRef, useState } from "react"
import { Check, ChevronDown } from "lucide-react"
import { cn } from "@/lib/utils"

/* Computer: the site's own calendar for "Missing since" (the browser's date picker looked and behaved differently in
   every browser). One white surface under the field: the month and the year, each picked from its own list (no
   arrows to page through), the days, today ringed, the chosen day
   navy, days still to come greyed out. Arrow keys move the day, Enter picks it, Escape or a click outside closes. */

const WEEK = ["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"]
const MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
]
const pad = (n: number) => String(n).padStart(2, "0")
const iso = (y: number, m: number, d: number) => `${y}-${pad(m + 1)}-${pad(d)}`
const parse = (s: string) => {
  const [y, m, d] = s.split("-").map(Number)
  return new Date(y, m - 1, d)
}
const isoOf = (t: Date) => iso(t.getFullYear(), t.getMonth(), t.getDate())

export function DatePicker({
  value,
  max,
  onPick,
  onClose,
  labelledBy,
}: {
  /** the chosen day, YYYY-MM-DD */
  value: string | null
  /** the last day that can be picked, YYYY-MM-DD (today: a pet can't go missing tomorrow) */
  max: string
  onPick: (day: string) => void
  onClose: () => void
  labelledBy?: string
}) {
  const start = parse(value ?? max)
  const [month, setMonth] = useState({
    y: start.getFullYear(),
    m: start.getMonth(),
  })
  const [focus, setFocus] = useState(value ?? max)
  const [list, setList] = useState<"month" | "year" | null>(null)
  const box = useRef<HTMLDivElement>(null)
  const grid = useRef<HTMLDivElement>(null)

  // a click outside or Escape closes it
  useEffect(() => {
    const down = (e: PointerEvent) => {
      if (box.current && !box.current.contains(e.target as Node)) onClose()
    }
    document.addEventListener("pointerdown", down)
    return () => document.removeEventListener("pointerdown", down)
  }, [onClose])
  // the focused day takes the keyboard focus (not while a month or year list is open)
  useEffect(() => {
    if (list) return
    grid.current
      ?.querySelector<HTMLButtonElement>(`[data-day="${focus}"]`)
      ?.focus()
  }, [focus, month, list])

  const first = new Date(month.y, month.m, 1)
  const lead = (first.getDay() + 6) % 7 // Monday first
  const days = new Date(month.y, month.m + 1, 0).getDate()
  const maxD = parse(max)
  const move = (by: number) => {
    const t = parse(focus)
    t.setDate(t.getDate() + by)
    if (t > maxD) return
    setFocus(isoOf(t))
    setMonth({ y: t.getFullYear(), m: t.getMonth() })
  }

  return (
    <div
      ref={box}
      role="dialog"
      aria-modal="false"
      aria-labelledby={labelledBy}
      onKeyDown={(e) => {
        if (e.key === "Escape") {
          e.stopPropagation()
          // an open month or year list closes first
          if (list) setList(null)
          else onClose()
        }
      }}
      className="absolute top-[calc(100%+8px)] right-0 z-30 w-[312px] rounded-[16px] border border-[#ddcfef] bg-white p-4 shadow-[0_12px_32px_rgb(16_40_139/0.14)]"
    >
      <div className="flex items-center">
        {/* the month and the year each open their own list, so a day long ago is two clicks away, not many
            pages of arrows */}
        <div className="relative -ml-2 flex gap-1" aria-live="polite">
          <HeadPick
            label="Month"
            open={list === "month"}
            onToggle={() => setList(list === "month" ? null : "month")}
          >
            {MONTHS[month.m]}
          </HeadPick>
          <HeadPick
            label="Year"
            open={list === "year"}
            onToggle={() => setList(list === "year" ? null : "year")}
          >
            {month.y}
          </HeadPick>
          {list === "month" && (
            <PickList
              label="Month"
              options={MONTHS.map((name, m) => ({
                key: m,
                name,
                off: new Date(month.y, m, 1) > maxD,
              }))}
              on={month.m}
              onPick={(m) => {
                setMonth({ y: month.y, m })
                setList(null)
              }}
            />
          )}
          {list === "year" && (
            <PickList
              label="Year"
              options={Array.from(
                { length: 31 },
                (_, i) => maxD.getFullYear() - i
              ).map((y) => ({ key: y, name: String(y), off: false }))}
              on={month.y}
              onPick={(y) => {
                // a later month than the last allowed one moves back to it
                const m =
                  y === maxD.getFullYear()
                    ? Math.min(month.m, maxD.getMonth())
                    : month.m
                setMonth({ y, m })
                setList(null)
              }}
            />
          )}
        </div>
      </div>
      <div
        className="mt-2 grid grid-cols-7 text-center text-[12px] leading-[18px] font-semibold text-[#81799b]"
        aria-hidden
      >
        {WEEK.map((w) => (
          <span key={w} className="py-1">
            {w}
          </span>
        ))}
      </div>
      <div
        ref={grid}
        role="grid"
        className="grid grid-cols-7 gap-y-1"
        onKeyDown={(e) => {
          const step = {
            ArrowLeft: -1,
            ArrowRight: 1,
            ArrowUp: -7,
            ArrowDown: 7,
          }[e.key]
          if (step) {
            e.preventDefault()
            move(step)
          }
        }}
      >
        {Array.from({ length: lead }, (_, i) => (
          <span key={`e${i}`} />
        ))}
        {Array.from({ length: days }, (_, i) => {
          const day = iso(month.y, month.m, i + 1)
          const on = day === value
          const today = day === max
          const later = day > max
          return (
            <button
              key={day}
              type="button"
              data-day={day}
              disabled={later}
              tabIndex={day === focus ? 0 : -1}
              aria-pressed={on}
              aria-label={parse(day).toLocaleDateString("en-GB", {
                weekday: "long",
                day: "numeric",
                month: "long",
                year: "numeric",
              })}
              onClick={() => {
                onPick(day)
                onClose()
              }}
              className={cn(
                "mx-auto grid size-9 cursor-pointer place-items-center rounded-full text-[14px] leading-5 font-semibold text-navy hover:bg-[#f2edfa] focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#765f9a]",
                today && !on && "shadow-[inset_0_0_0_1.5px_#b08be4]",
                on && "bg-[#10288b] text-white hover:bg-[#203b9c]",
                later && "cursor-default text-[#c9c3d8] hover:bg-transparent"
              )}
            >
              {i + 1}
            </button>
          )
        })}
      </div>
    </div>
  )
}

/** The month or the year in the calendar's header: a button that opens its list. */
function HeadPick({
  label,
  open,
  onToggle,
  children,
}: {
  label: string
  open: boolean
  onToggle: () => void
  children: React.ReactNode
}) {
  return (
    <button
      type="button"
      aria-haspopup="listbox"
      aria-expanded={open}
      aria-label={`${label}: ${children}`}
      onClick={onToggle}
      className={cn(
        "flex h-9 cursor-pointer items-center gap-1 rounded-[10px] pr-2 pl-3 text-[16px] leading-6 font-bold text-navy hover:bg-[#f2edfa] focus-visible:outline-2 focus-visible:outline-[#765f9a]",
        open && "bg-[#f2edfa]"
      )}
    >
      {children}
      <ChevronDown
        size={16}
        className={cn("transition-transform", open && "rotate-180")}
        aria-hidden
      />
    </button>
  )
}

/** The list a month or year button opens: the chosen one ticked and brought into view; months still to come greyed. */
function PickList({
  label,
  options,
  on,
  onPick,
}: {
  label: string
  options: { key: number; name: string; off: boolean }[]
  on: number
  onPick: (key: number) => void
}) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const el = ref.current?.querySelector<HTMLButtonElement>(
      "[aria-selected=true]"
    )
    el?.scrollIntoView({ block: "center" })
    el?.focus()
  }, [])
  return (
    <div
      ref={ref}
      role="listbox"
      aria-label={label}
      onKeyDown={(e) => {
        const step = { ArrowDown: 1, ArrowUp: -1 }[e.key]
        if (!step) return
        e.preventDefault()
        const all = [
          ...(ref.current?.querySelectorAll<HTMLButtonElement>(
            "button:not(:disabled)"
          ) ?? []),
        ]
        const i = all.indexOf(document.activeElement as HTMLButtonElement)
        all[Math.min(all.length - 1, Math.max(0, i + step))]?.focus()
      }}
      className="clue-scroll absolute top-[calc(100%+6px)] left-1/2 z-10 flex max-h-[264px] w-[200px] -translate-x-1/2 flex-col overflow-y-auto rounded-[14px] border border-[#ddcfef] bg-white p-1.5 shadow-[0_12px_32px_rgb(16_40_139/0.14)]"
    >
      {options.map((o) => (
        <button
          key={o.key}
          type="button"
          role="option"
          aria-selected={o.key === on}
          disabled={o.off}
          onClick={() => onPick(o.key)}
          className={cn(
            "flex h-9 shrink-0 cursor-pointer items-center justify-between rounded-[10px] px-3 text-left text-[15px] leading-5 font-semibold text-navy hover:bg-[#f2edfa] focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[#765f9a]",
            o.key === on && "bg-[#e6daf8]",
            o.off && "cursor-default text-[#c9c3d8] hover:bg-transparent"
          )}
        >
          {o.name}
          {o.key === on && <Check size={16} aria-hidden />}
        </button>
      ))}
    </div>
  )
}
