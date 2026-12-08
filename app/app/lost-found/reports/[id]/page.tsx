import type { Metadata } from "next"
import Link from "next/link"
import { notFound } from "next/navigation"
import { connection } from "next/server"

import { AREAS, whereText } from "@/lib/lost-pets/db"
import { STATUS_LABEL, getReport, reportDate, reportPath, reportTitle, whenText } from "@/lib/lost-pets/query"
import { BackLink } from "@/components/buddy/page-title"
import { StatusBadge } from "@/components/buddy/pet-reports"
import { Screen } from "@/components/buddy/screen"
import { buttonVariants } from "@/components/ui/button"
import { cn } from "@/lib/utils"

export async function generateMetadata({ params }: PageProps<"/lost-found/reports/[id]">): Promise<Metadata> {
  const { id } = await params
  const r = getReport(id)
  if (!r) return { title: "Report" }
  // what a link preview and an AI assistant read first: the animal, where and when, and the photo
  const description = `${STATUS_LABEL[r.status]} ${whenText(r)} in ${whereText(r)}, ${AREAS[r.area].city}. ${r.description}`
  return {
    title: reportTitle(r),
    description,
    alternates: { canonical: reportPath(r) },
    openGraph: { title: reportTitle(r), description, type: "article", ...(r.photo ? { images: [{ url: r.photo, alt: reportTitle(r) }] } : {}) },
  }
}

/* One lost & found report — where AI answers link to. */
export default async function ReportPage({ params }: PageProps<"/lost-found/reports/[id]">) {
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
    ["When", `${whenText(r)} · ${reportDate(r).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" })}`],
    ["Now", r.now],
  ]
  const title = reportTitle(r).replace(/^\w+: /, "")
  // computer (≥ 1280 px): Desktop · redis D · 04 (Figma 1243:1693) — the photo on the left, the facts on the right
  return (
    <Screen className="xl:max-w-[1240px]">
      <div className="flex flex-col gap-4 pt-2 xl:pt-0">
        <BackLink href="/lost-found/reports">All reports</BackLink>
        <div className="flex flex-col gap-4 xl:mt-4 xl:grid xl:grid-cols-[580px_minmax(0,600px)] xl:items-start xl:gap-x-[60px]">
          <div className="flex flex-col gap-4">
            {r.photo ? (
              // eslint-disable-next-line @next/next/no-img-element -- static photo from public/
              <img src={r.photo} alt={`Photo from the ${r.status} report: ${title}`} className="max-h-[360px] w-full rounded-card object-contain md:w-auto md:self-start xl:h-[500px] xl:max-h-none xl:w-[580px] xl:rounded-[24px] xl:object-cover" />
            ) : (
              <div className="hidden h-[500px] place-items-center rounded-[24px] bg-[#e8e1f7] text-[17px] text-d-secondary xl:grid">No photo</div>
            )}
          </div>
          <div className="flex flex-col gap-4 xl:gap-0">
            <div className="flex flex-col gap-2 xl:gap-0">
              <span className="flex items-center gap-2 xl:gap-3">
                <StatusBadge status={r.status} />
                <span className="text-xs text-muted-foreground xl:text-[13px] xl:text-d-secondary">{r.id}</span>
              </span>
              <h1 className="text-h1 xl:mt-5 xl:text-[36px] xl:leading-[46px] xl:font-bold xl:tracking-[-0.95px]">{title}</h1>
              <p className="text-sm leading-[19px] text-muted-foreground xl:mt-3 xl:text-[17px] xl:leading-[27px] xl:tracking-[-0.37px] xl:text-d-secondary">{r.description}</p>
            </div>
            <dl className="grid grid-cols-[110px_1fr] gap-x-3 gap-y-2 rounded-card bg-frost p-4 text-sm shadow-soft xl:mt-7 xl:grid-cols-3 xl:gap-x-5 xl:gap-y-5 xl:rounded-none xl:bg-transparent xl:p-0 xl:shadow-none">
              {rows
                .filter(([, v]) => v)
                .map(([k, v]) => (
                  // short facts sit three in a row on the computer; places, times and descriptions take the whole row
                  <div key={k} className={cn("contents xl:flex xl:flex-col", !SHORT.has(k) && "xl:col-span-3")}>
                    <dt className="font-bold xl:text-[13px] xl:leading-[22px] xl:font-normal xl:text-d-secondary">{k}</dt>
                    <dd className="text-navy xl:text-[17px] xl:leading-[26px] xl:text-d-title">{v}</dd>
                  </div>
                ))}
            </dl>
            <p className="text-xs text-muted-foreground xl:mt-8 xl:text-[13px] xl:leading-5 xl:text-d-secondary">
              {STATUS_LABEL[r.status]} report · demo data. Contact goes through buddy; no personal details are published.
            </p>
            {r.status === "found" || r.status === "sighted" ? (
              <Link href="/lost-found/lost/report" className={cn(buttonVariants(), "xl:mt-5 xl:h-[52px] xl:self-start xl:px-8 xl:text-[16px]")}>
                Is this your pet? Report it as lost
              </Link>
            ) : r.status === "lost" ? (
              <Link href="/lost-found/found" className={cn(buttonVariants(), "xl:mt-5 xl:h-[52px] xl:self-start xl:px-8 xl:text-[16px]")}>
                I’ve seen this pet
              </Link>
            ) : null}
          </div>
        </div>
      </div>
    </Screen>
  )
}

/** Facts short enough to sit three in a row on the computer. */
const SHORT = new Set(["Animal", "Name", "Colour", "Size", "Sex / age", "Collar", "Microchip"])
