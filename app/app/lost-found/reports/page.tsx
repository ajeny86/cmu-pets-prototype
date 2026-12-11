import type { Metadata } from "next"
import { connection } from "next/server"

import { filterReports, listReports } from "@/lib/lost-pets/query"
import type { Status } from "@/lib/lost-pets/db"
import { BackLink, PageTitle } from "@/components/buddy/page-title"
import { ReportCard, ReportFilters } from "@/components/buddy/pet-reports"
import { ArchivedAware, ReportsCount } from "@/components/buddy/report-actions"
import { Screen } from "@/components/buddy/screen"

export const metadata: Metadata = {
  title: "Lost & found reports",
  description: "Published lost & found pet reports in Lisbon: found, sighted (spotted), lost and reunited animals, each with a page and a photo.",
  alternates: { canonical: "/lost-found/reports" },
}

/* The lost & found reports database. The same data the AI connector (/api/mcp) searches. */
export default async function ReportsPage({ searchParams }: PageProps<"/lost-found/reports">) {
  await connection() // dates are relative to today
  const sp = await searchParams
  // one or more categories (?status=found,sighted), as the public API takes them; none or all four = All
  const picked = String(sp.status ?? "").split(",")
  const statuses = (["found", "sighted", "lost", "reunited"] as const).filter((s) => picked.includes(s))
  const active: Status[] = statuses.length === 4 ? [] : statuses
  // the same fields as the public API (?species=cat&colour=white&area=Arroios&since=7d) narrow the list for links from
  // AI assistants; the page's own filters stay as they are
  const one = (k: string) => (typeof sp[k] === "string" ? (sp[k] as string) : null)
  const fields = ["species", "breed", "colour", "size", "area", "city", "since", "until", "q"] as const
  const narrowed = fields.some((k) => one(k))
  const reports = narrowed
    ? filterReports({ status: one("status"), ...Object.fromEntries(fields.map((k) => [k, one(k)])) }).results
    : listReports().filter((r) => !active.length || active.includes(r.status))
  return (
    <Screen width="wide" deskHelp>
      <div className="flex flex-col gap-4 pt-2 xl:gap-6 xl:pt-0">
        {/* phone and tablet: Figma M · 03 · All reports (1980:8244) — a quiet back link, a small title and the lede */}
        <div className="flex flex-col gap-1.5 xl:hidden">
          <BackLink href="/lost-found" className="text-[#a5a1be]">
            Lost & Found
          </BackLink>
          <h1 className="text-[18px] leading-6 font-semibold tracking-[-0.44px] text-[#050133]">Lost & Found Reports</h1>
          <p className="mt-0.5 text-[14px] leading-[19px] text-[#514b7a]">
            Animals people found, saw or lost, newest first. Contact goes through buddy. AI assistants can search these too.
          </p>
        </div>
        <BackLink href="/lost-found" className="hidden xl:block">
          Lost & Found
        </BackLink>
        {/* computer: the words of Figma D · 03 */}
        <PageTitle title="Lost & found reports" className="hidden xl:block">
          Browse animals found, sighted or missing nearby. Connect safely through Buddy.
        </PageTitle>
        <ReportFilters active={active} />
        {reports.length ? (
          <>
            <p className="text-xs text-[#514b7a] xl:text-[14px] xl:text-d-secondary">
              <ReportsCount ids={reports.map((r) => r.id)} />
              <span className="hidden xl:inline"> · Demo dataset — synthetic reports, no real incidents or contacts</span>
            </p>
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:gap-6">
              {reports.map((r) => (
                // "Not my pet" put it in the person's archive: out of the list
                <ArchivedAware key={r.id} id={r.id}>
                  <ReportCard r={r} />
                </ArchivedAware>
              ))}
            </div>
          </>
        ) : (
          <p className="rounded-card bg-white p-5 text-[15px] text-muted-foreground shadow-soft">
            No reports yet. When someone reports a found, spotted or lost animal, it will appear here.
          </p>
        )}
      </div>
    </Screen>
  )
}
