import type { Metadata } from "next"
import Link from "next/link"
import { notFound } from "next/navigation"
import { connection } from "next/server"

import { AREAS, whereText } from "@/lib/lost-pets/db"
import {
  STATUS_LABEL,
  getReport,
  reportDate,
  reportPath,
  reportTitle,
  whenText,
} from "@/lib/lost-pets/query"
import { BackLink } from "@/components/buddy/page-title"
import {
  PhotoStatus,
  StatusBadge,
  withoutDemoNote,
} from "@/components/buddy/pet-reports"
import { ReportActions, ReportSave } from "@/components/buddy/report-actions"
import { Screen } from "@/components/buddy/screen"
import { buttonVariants } from "@/components/ui/button"
import { cn } from "@/lib/utils"

export async function generateMetadata({
  params,
}: PageProps<"/lost-found/reports/[id]">): Promise<Metadata> {
  const { id } = await params
  const r = getReport(id)
  if (!r) return { title: "Report" }
  // what a link preview and an AI assistant read first: the animal, where and when, and the photo
  const description = `${STATUS_LABEL[r.status]} ${whenText(r)} in ${whereText(r)}, ${AREAS[r.area].city}. ${r.description}`
  return {
    title: reportTitle(r),
    description,
    alternates: { canonical: reportPath(r) },
    openGraph: {
      title: reportTitle(r),
      description,
      type: "article",
      ...(r.photo ? { images: [{ url: r.photo, alt: reportTitle(r) }] } : {}),
    },
  }
}

/* One lost & found report — where AI answers link to. */
export default async function ReportPage({
  params,
}: PageProps<"/lost-found/reports/[id]">) {
  await connection() // dates are relative to today
  const { id } = await params
  const r = getReport(id)
  if (!r) notFound()
  const rows: [string, string | null][] = [
    ["Animal", [r.species, r.breed].filter(Boolean).join(" · ")],
    ["Name", r.name],
    ["Colour", r.coat],
    ["Size", r.size],
    ["Sex / age", [r.sex, r.age].filter(Boolean).join(" · ") || null],
    ["Marks", r.marks],
    ["Collar", r.collar],
    ["Microchip", r.chip],
    ["Where", `${whereText(r)}, ${AREAS[r.area].city}`],
    [
      "When",
      `${whenText(r)} · ${reportDate(r).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" })}`,
    ],
    ["Now", r.now],
  ]
  const title = reportTitle(r).replace(/^\w+: /, "")
  // computer (Figma D · 04): the title is what the animal looks like ("White long-haired cat"), the rest of the
  // description below it; the facts are named for what happened ("Found near", "Found on")
  const text = withoutDemoNote(r.description)
  const split = text.match(/^(.+?) with (.+?)\.(?:\s+(.*))?$/)
  const deskTitle = split ? split[1] : title
  const lede = split
    ? [cap(split[2]) + ".", split[3]].filter(Boolean).join("\n")
    : text
  const verb =
    r.status === "sighted" ? "Seen" : r.status === "lost" ? "Lost" : "Found"
  const DESK_LABEL: Record<string, string> = {
    Where: `${verb} near`,
    When: `${verb} on`,
    Now: "Current situation",
  }
  // computer (≥ 1280 px): Desktop · redis D · 04 (Figma 1243:1693) — the photo on the left, the facts on the right
  return (
    <Screen className="xl:max-w-[1240px]" deskHelp>
      {/* phone and tablet: Figma M · 04 · One report (1980:8617) */}
      <div className="flex flex-col gap-2 pt-2 xl:gap-4 xl:pt-0">
        <BackLink href="/lost-found/reports" className="text-[#a5a1be] xl:text-[#514b7a]">
          All reports
        </BackLink>
        <div className="flex flex-col gap-4 xl:mt-4 xl:grid xl:grid-cols-[580px_minmax(0,600px)] xl:items-start xl:gap-x-[60px] xl:[body:has([data-clue-column=split])_&]:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] xl:[body:has([data-clue-column=split])_&]:gap-x-8">
          <div className="flex flex-col gap-4">
            {/* computer: the status tag on the photo's top left corner */}
            <div className="relative">
              {r.photo ? (
                // eslint-disable-next-line @next/next/no-img-element -- static photo from public/
                <img
                  src={r.photo}
                  alt={`Photo from the ${r.status} report: ${title}`}
                  className="aspect-[335/239] w-full rounded-[12px] object-cover md:aspect-auto md:max-h-[360px] md:w-auto md:self-start md:rounded-card md:object-contain xl:h-[500px] xl:max-h-none xl:w-[580px] xl:rounded-[24px] xl:object-cover"
                />
              ) : (
                <div className="hidden h-[500px] place-items-center rounded-[24px] bg-[#e8e1f7] text-[17px] text-d-secondary xl:grid">
                  No photo
                </div>
              )}
              <PhotoStatus status={r.status} />
            </div>
            {/* computer (Figma D · 04): the demo note under the photo; who to contact is on the right, with the buttons */}
            <p className="hidden text-[13px] leading-5 text-d-secondary xl:block">
              Demo report · Synthetic data, no real animal incident or contact.
            </p>
          </div>
          <div className="flex flex-col gap-4 xl:gap-0">
            <div className="flex flex-col gap-2 xl:gap-0">
              <span className="flex items-center gap-2 xl:gap-3">
                <span className="xl:hidden">
                  <StatusBadge status={r.status} />
                </span>
                {/* (phone: the tag alone, as drawn) */}
                <span className="hidden text-xs text-muted-foreground md:inline xl:text-[13px] xl:text-d-secondary">
                  {r.id}
                </span>
              </span>
              {/* computer: the title with its bookmark beside it (found and spotted reports) */}
              <div className="flex items-center gap-2 xl:mt-3">
                <h1 className="text-[24px] leading-[35px] font-bold tracking-normal text-[#0b1d66] md:text-h1 xl:text-[28px] xl:leading-[36px] xl:font-bold xl:tracking-[-0.5px]">
                  <span className="xl:hidden">{title}</span>
                  <span className="hidden xl:inline">{deskTitle}</span>
                </h1>
                {(r.status === "found" || r.status === "sighted") && (
                  <ReportSave id={r.id} />
                )}
              </div>
              <p className="text-[14px] leading-[19px] text-[#514b7a] xl:hidden">
                {r.description}
              </p>
              <p className="hidden whitespace-pre-line xl:mt-5 xl:block xl:text-[17px] xl:leading-[26px] xl:text-d-secondary">
                {lede}
              </p>
            </div>
            <dl className="grid grid-cols-[110px_1fr] gap-x-3 gap-y-2 rounded-[18px] bg-white p-4 text-[14px] text-[#0b1d66] shadow-[0_10px_14px_rgb(16_40_139/0.1)] xl:mt-7 xl:grid-cols-3 xl:gap-x-5 xl:gap-y-5 xl:rounded-none xl:bg-transparent xl:p-0 xl:shadow-none">
              {rows
                .filter(([, v]) => v)
                .map(([k, v]) => (
                  // short facts sit three in a row on the computer; places, times and descriptions take the whole row
                  <div
                    key={k}
                    className={cn(
                      "contents xl:flex xl:flex-col",
                      !SHORT.has(k) && "xl:col-span-3"
                    )}
                  >
                    {/* the label in contrast/metadata grey (#686179), apart from the navy value */}
                    <dt className="font-bold xl:text-[14px] xl:leading-[20px] xl:font-semibold xl:text-[#686179]">
                      {DESK_LABEL[k] ? (
                        <>
                          <span className="xl:hidden">{k}</span>
                          <span className="hidden xl:inline">
                            {DESK_LABEL[k]}
                          </span>
                        </>
                      ) : (
                        k
                      )}
                    </dt>
                    <dd className="text-navy xl:mt-0.5 xl:text-[18px] xl:leading-[28px] xl:font-medium xl:text-d-title">
                      {v}
                    </dd>
                  </div>
                ))}
            </dl>
            <p className="text-xs text-[#514b7a] xl:hidden">
              {STATUS_LABEL[r.status]} report · demo data. Contact goes through
              buddy; no personal details are published.
            </p>
            {r.status === "found" || r.status === "sighted" ? (
              <>
                {/* "Is this your pet?" with Contact the finder and Not my pet (the phone and tablet too, smaller) */}
                <ReportActions
                  id={r.id}
                  status={r.status}
                  species={r.species}
                />
              </>
            ) : r.status === "lost" ? (
              <>
                <div className="hidden flex-col xl:mt-14 xl:flex">
                  <h2 className="text-[20px] leading-[28px] font-bold text-d-title">
                    Have you seen this pet?
                  </h2>
                  <p className="mt-3 text-[17px] leading-[26px] text-d-secondary">
                    Let the owner know where you saw this {r.species}.
                  </p>
                  <p className="mt-2 text-[13px] leading-5 text-d-secondary">
                    Message securely through Buddy. Your personal details stay
                    private.
                  </p>
                </div>
                <Link
                  href="/lost-found/found"
                  className={cn(
                    buttonVariants(),
                    "xl:mt-8 xl:h-[52px] xl:self-start xl:px-8 xl:text-[16px]"
                  )}
                >
                  I’ve seen this pet
                </Link>
              </>
            ) : null}
          </div>
        </div>
      </div>
    </Screen>
  )
}

const cap = (t: string) => t.charAt(0).toUpperCase() + t.slice(1)

/** Facts short enough to sit three in a row on the computer. */
const SHORT = new Set([
  "Animal",
  "Name",
  "Colour",
  "Size",
  "Sex / age",
  "Collar",
  "Microchip",
])
