import Link from "next/link"

import { cn } from "@/lib/utils"
import { whereText, type PetReport, type Status } from "@/lib/lost-pets/db"
import { STATUS_LABEL, reportPath, whenText } from "@/lib/lost-pets/query"
import { Badge } from "@/components/ui/badge"

/* The lost & found reports database on the site (the same data the AI connector reads). */

const EMOJI: Record<PetReport["species"], string> = { dog: "🐕", cat: "🐈", bird: "🦜", rabbit: "🐇", other: "🐾" }
const BADGE: Record<Status, "lost" | "found" | "other" | "outline"> = { lost: "lost", found: "found", sighted: "outline", reunited: "other" }

// computer: Desktop / Reports / Found badge — a soft tint with the status in its colour, 10 px corners
const BADGE_DESK: Record<Status, string> = {
  found: "xl:bg-[#d8f0e7] xl:text-[#217360]",
  sighted: "xl:bg-[#f1e4fb] xl:text-[#9b3fd6]",
  lost: "xl:bg-[#fbe4f7] xl:text-magenta",
  reunited: "xl:bg-[#ecf7ef] xl:text-[#246746]",
}

export function StatusBadge({ status }: { status: Status }) {
  return (
    <Badge variant={BADGE[status]} className={cn("text-xs xl:h-[30px] xl:rounded-[10px] xl:border-0 xl:px-[15px] xl:text-[14px] xl:font-bold", BADGE_DESK[status])}>
      {STATUS_LABEL[status]}
    </Badge>
  )
}

/** The status as coloured text on the computer's report card (Desktop / Interactive / Report card). */
const STATUS_INK: Record<Status, string> = { found: "text-[#217360]", sighted: "text-[#9b3fd6]", lost: "text-magenta", reunited: "text-[#246746]" }

export function ReportCard({ r }: { r: PetReport }) {
  const title = [r.size, r.coat, r.breed ?? r.species].join(" · ") + (r.name ? ` · “${r.name}”` : "")
  return (
    <Link
      href={reportPath(r)}
      className="group flex items-start gap-3 rounded-card bg-frost p-3.5 shadow-soft transition-shadow hover:shadow-[0_10px_26px_rgb(16_40_139/0.12)] xl:grid xl:min-h-[244px] xl:grid-cols-[112px_minmax(0,1fr)] xl:grid-rows-[auto_1fr_auto] xl:gap-x-5 xl:gap-y-4 xl:rounded-[24px] xl:border xl:border-[#e5dcf7] xl:bg-[linear-gradient(145.2deg,rgb(255_255_255/0.8)_13.4%,rgb(255_255_255/0.25)_86.6%),linear-gradient(var(--d-glass),var(--d-glass))] xl:p-[19px] xl:shadow-[0_8px_24px_rgb(117_97_206/0.08)] xl:hover:shadow-[0_8px_24px_rgb(117_97_206/0.08)]"
    >
      {/* phone and tablet */}
      {r.photo ? (
        // eslint-disable-next-line @next/next/no-img-element -- small static photo from public/
        <img src={r.photo} alt="" loading="lazy" className="size-12 shrink-0 rounded-full object-cover xl:hidden" />
      ) : (
        <span className="grid size-12 shrink-0 place-items-center rounded-full bg-tint text-2xl xl:hidden" aria-hidden>
          {EMOJI[r.species]}
        </span>
      )}
      {/* computer: a 112 px photo (or "No photo") that lifts on hover, status in its colour, the title, the place;
          the description and the report's number and time across the card below */}
      <span className="hidden size-[112px] place-items-center overflow-hidden rounded-[18px] bg-[#e8e1f7] text-[14px] text-d-secondary transition-shadow group-hover:bg-[#ddd0f8] group-hover:shadow-[inset_0_0_0_1.5px_var(--d-hover-line),0_5px_16px_rgb(117_81_189/0.2)] xl:grid">
        {r.photo ? (
          // eslint-disable-next-line @next/next/no-img-element -- small static photo from public/
          <img src={r.photo} alt="" loading="lazy" className="size-full object-cover" />
        ) : (
          "No photo"
        )}
      </span>
      <span className="hidden min-w-0 flex-col xl:flex">
        <b className={cn("text-[13px]", STATUS_INK[r.status])}>{STATUS_LABEL[r.status]}</b>
        <b className="mt-2.5 text-[20px] leading-[27px] text-d-title">{title}</b>
        <span className="mt-3 text-[14px] text-d-secondary">{whereText(r)}</span>
      </span>
      <span className="hidden text-[14px] leading-[21px] text-d-secondary xl:col-span-2 xl:block">{r.description}</span>
      <span className="hidden text-[12px] text-d-secondary xl:col-span-2 xl:block">
        {r.id} · {whenText(r)}
      </span>
      <span className="flex min-w-0 flex-col gap-1 xl:hidden">
        <span className="flex flex-wrap items-center gap-1.5">
          <StatusBadge status={r.status} />
          <span className="text-xs text-muted-foreground">
            {r.id} · {whenText(r)}
          </span>
        </span>
        <b className="text-[15px] leading-5">{title}</b>
        <span className="text-[13px] leading-[18px] text-muted-foreground">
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

export function ReportFilters({ active }: { active: Status | null }) {
  return (
    <nav className="flex flex-wrap gap-1.5 xl:gap-3" aria-label="Filter reports">
      {FILTERS.map((f) => (
        <Link
          key={f.label}
          href={f.key ? `/lost-found/reports?status=${f.key}` : "/lost-found/reports"}
          aria-current={active === f.key ? "page" : undefined}
          className={cn(
            "rounded-full px-3.5 py-1.5 text-[13px] font-semibold",
            // computer: Desktop / Reports / Status filters — 100 × 42 plates
            "xl:flex xl:h-[42px] xl:min-w-[100px] xl:items-center xl:rounded-[13px] xl:px-3.5 xl:py-0 xl:text-[14px] xl:font-normal",
            active === f.key
              ? "bg-navy text-white"
              : "bg-tint text-navy hover:brightness-95 xl:bg-[#f2edfc] xl:text-d-secondary xl:hover:bg-d-hover xl:hover:brightness-100"
          )}
        >
          {f.label}
        </Link>
      ))}
    </nav>
  )
}
