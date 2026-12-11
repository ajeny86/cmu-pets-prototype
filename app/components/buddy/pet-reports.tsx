import Link from "next/link"
import { Check } from "lucide-react"

import { cn } from "@/lib/utils"
import { whereText, type PetReport, type Status } from "@/lib/lost-pets/db"
import { STATUS_LABEL, reportPath, whenText } from "@/lib/lost-pets/query"
import { Badge } from "@/components/ui/badge"
import { StatusTag, type SemanticStatus } from "@/components/buddy/desktop"

/* The lost & found reports database on the site (the same data the AI connector reads). */

const EMOJI: Record<PetReport["species"], string> = {
  dog: "🐕",
  cat: "🐈",
  bird: "🦜",
  rabbit: "🐇",
  other: "🐾",
}
const BADGE: Record<Status, "lost" | "found" | "other" | "outline"> = {
  lost: "lost",
  found: "found",
  sighted: "outline",
  reunited: "other",
}

// computer: Desktop / Reports / Found badge — a soft tint with the status in its colour, 10 px corners
const BADGE_DESK: Record<Status, string> = {
  found: "xl:bg-[#d8f0e7] xl:text-[#217360]",
  sighted: "xl:bg-[#f1e4fb] xl:text-[#9b3fd6]",
  lost: "xl:bg-[#fbe4f7] xl:text-magenta",
  reunited: "xl:bg-[#ecf7ef] xl:text-[#246746]",
}

// phone and tablet: Figma M · 03 · All reports (1980:8244) — the semantic tag, 24 high, 8 px corners, a thin rim
const BADGE_PHONE: Record<Status, string> = {
  found: "border-[#20865a] bg-[#9bd9bc] text-[#05643b]",
  lost: "border-[#300121] bg-[#d741a6] text-white",
  sighted: "border-[#dfd9fc] bg-[#f8f7ff] text-[#101036]",
  reunited: "border-[#dfd9fc] bg-[#f8f7ff] text-[#101036]",
}

export function StatusBadge({ status }: { status: Status }) {
  return (
    <Badge
      variant={BADGE[status]}
      className={cn(
        "h-6 rounded-[8px] border px-[9px] py-0 text-[12px] leading-[18px] font-semibold",
        BADGE_PHONE[status],
        "xl:h-[30px] xl:rounded-[10px] xl:border-0 xl:px-[15px] xl:text-[14px] xl:font-bold",
        BADGE_DESK[status]
      )}
    >
      {STATUS_LABEL[status]}
    </Badge>
  )
}

/** The computer's report card (Figma D · 03): the status as the shared semantic tag. */
const STATUS_TAG: Record<Status, SemanticStatus> = {
  found: "found",
  sighted: "spotted",
  lost: "lost",
  reunited: "reunited",
}
/** Computer, a report's page: its status as the same tag as on the list's cards, laid on the photo's top left corner */
export function PhotoStatus({ status }: { status: Status }) {
  return (
    <span className="absolute top-4 left-4 hidden xl:block">
      <StatusTag compact status={STATUS_TAG[status]}>
        {STATUS_LABEL[status]}
      </StatusTag>
    </span>
  )
}

/** The page says once, above the list, that these are demo reports — the cards don't repeat it on a computer. */
export const withoutDemoNote = (text: string) =>
  text.replace(
    /^DEMO — Synthetic test report\. No real animal incident or contact\.\s*/,
    ""
  )

export function ReportCard({ r }: { r: PetReport }) {
  const title =
    [r.size, r.coat, r.breed ?? r.species].join(" · ") +
    (r.name ? ` · “${r.name}”` : "")
  return (
    <Link
      href={reportPath(r)}
      // phone and tablet (Figma 1980:8285): white, 18 px corners, the soft navy shadow
      className="group flex items-start gap-3 rounded-[18px] bg-white p-3.5 shadow-[0_10px_14px_rgb(16_40_139/0.1)] transition-shadow hover:shadow-[0_10px_26px_rgb(16_40_139/0.14)] xl:grid xl:min-h-[244px] xl:grid-cols-[112px_minmax(0,1fr)] xl:grid-rows-[auto_1fr_auto] xl:gap-x-5 xl:gap-y-4 xl:rounded-[24px] xl:border xl:border-[#e5dcf7] xl:bg-[linear-gradient(145.2deg,rgb(255_255_255/0.8)_13.4%,rgb(255_255_255/0.25)_86.6%),linear-gradient(var(--d-glass),var(--d-glass))] xl:p-[19px] xl:shadow-[0_8px_24px_rgb(117_97_206/0.08)] xl:hover:shadow-[0_8px_24px_rgb(117_97_206/0.08)]"
    >
      {/* phone and tablet */}
      {r.photo ? (
        // eslint-disable-next-line @next/next/no-img-element -- small static photo from public/
        <img
          src={r.photo}
          alt=""
          loading="lazy"
          className="size-12 shrink-0 rounded-full object-cover xl:hidden"
        />
      ) : (
        <span
          className="grid size-12 shrink-0 place-items-center rounded-full bg-[#e7dffa] text-2xl xl:hidden"
          aria-hidden
        >
          {EMOJI[r.species]}
        </span>
      )}
      {/* computer: a 112 px photo (or "No photo") that lifts on hover, status in its colour, the title, the place;
          the description and the report's number and time across the card below */}
      <span className="hidden size-[112px] place-items-center overflow-hidden rounded-[18px] bg-[#e8e1f7] text-[14px] text-d-secondary transition-shadow group-hover:bg-[#ddd0f8] group-hover:shadow-[inset_0_0_0_1.5px_var(--d-hover-line),0_5px_16px_rgb(117_81_189/0.2)] xl:grid">
        {r.photo ? (
          // eslint-disable-next-line @next/next/no-img-element -- small static photo from public/
          <img
            src={r.photo}
            alt=""
            loading="lazy"
            className="size-full object-cover"
          />
        ) : (
          "No photo"
        )}
      </span>
      <span className="hidden min-w-0 flex-col xl:flex">
        <StatusTag compact status={STATUS_TAG[r.status]}>
          {STATUS_LABEL[r.status]}
        </StatusTag>
        <b className="mt-2.5 text-[20px] leading-[27px] text-d-title">
          {title}
        </b>
        <span className="mt-3 text-[14px] text-d-secondary">
          {whereText(r)}
        </span>
      </span>
      <span className="hidden text-[14px] leading-[21px] text-d-secondary xl:col-span-2 xl:block">
        {withoutDemoNote(r.description)}
      </span>
      <span className="hidden text-[12px] text-d-secondary xl:col-span-2 xl:block">
        {r.id} · {whenText(r)}
      </span>
      <span className="flex min-w-0 flex-col gap-1 xl:hidden">
        <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <StatusBadge status={r.status} />
          <span className="text-[12px] text-[#514b7a]">
            {r.id} · {whenText(r)}
          </span>
        </span>
        <b className="text-[15px] leading-5 text-[#0b1d66]">{title}</b>
        <span className="text-[12.7px] leading-[18px] text-[#514b7a]">
          {whereText(r)} · {r.description}
        </span>
      </span>
    </Link>
  )
}

export const FILTERS: { key: Status | null; label: string }[] = [
  { key: null, label: "All" },
  { key: "found", label: "Found" },
  { key: "sighted", label: "Sighted" },
  { key: "lost", label: "Lost" },
  { key: "reunited", label: "Reunited" },
]

/** Several categories at once: each one turns on or off (?status=found,sighted); All clears them. None picked, or
    all four, is All. */
export function ReportFilters({ active }: { active: Status[] }) {
  const hrefFor = (key: Status | null) => {
    if (!key) return "/lost-found/reports"
    const next = active.includes(key)
      ? active.filter((k) => k !== key)
      : [...active, key]
    const keys = FILTERS.flatMap((f) =>
      f.key && next.includes(f.key) ? [f.key] : []
    )
    return keys.length && keys.length < 4
      ? `/lost-found/reports?status=${keys.join(",")}`
      : "/lost-found/reports"
  }
  return (
    <nav
      // phone and tablet (Figma 1980:8271): one row of small pills
      className="-mx-5 flex gap-1.5 overflow-x-auto px-5 [scrollbar-width:none] xl:mx-0 xl:flex-wrap xl:gap-3 xl:overflow-visible xl:px-0"
      aria-label="Filter reports · pick one or more"
    >
      {FILTERS.map((f) => {
        const on = f.key ? active.includes(f.key) : !active.length
        return (
          <Link
            key={f.label}
            href={hrefFor(f.key)}
            scroll={false}
            aria-current={on ? "true" : undefined}
            className={cn(
              "inline-flex h-[31px] shrink-0 items-center rounded-full px-3 text-[12px] font-semibold whitespace-nowrap",
              // computer: Desktop / Reports / Status filters — 42 high, as wide as the label (20 px each side, at least 72), radius 12; the label as the topic pills on Home
              // (SemiBold 15): a thin 14 px was hard to read
              "xl:flex xl:h-[42px] xl:min-w-[72px] xl:items-center xl:justify-center xl:rounded-[12px] xl:px-5 xl:py-0 xl:text-[15px] xl:font-semibold xl:tracking-[-0.33px]",
              on
                ? "bg-[#0b1d66] text-[13px] text-white xl:border xl:border-navy"
                : // computer: a 1 px #9482b0 outline (3.45:1 to white, WCAG 1.4.11) so an inactive filter doesn't look switched off
                  "bg-[#f7f4fc] text-[#0b1d66] hover:brightness-95 xl:border xl:border-[#9482b0] xl:bg-[#e6daf8] xl:text-navy xl:hover:border-[#8052c1] xl:hover:bg-[#dccbf9] xl:hover:brightness-100"
            )}
          >
            {/* several can be on: a tick says which (All needs none) */}
            {on && f.key && (
              <Check
                className="mr-1 -ml-1 size-4 shrink-0"
                strokeWidth={2.5}
                aria-hidden
              />
            )}
            {f.label}
          </Link>
        )
      })}
    </nav>
  )
}
