import type { MetadataRoute } from "next"

import { publicOrigin } from "@/lib/lost-pets/origin"
import { REPORTS } from "@/lib/lost-pets/db"
import { reportDate, reportPath } from "@/lib/lost-pets/query"

/* /sitemap.xml — the public pages, one link per published lost & found report, so search engines and AI assistants
   can find them. Built on each request: report dates are relative to today. */
export const dynamic = "force-dynamic"

export default function sitemap(): MetadataRoute.Sitemap {
  const o = publicOrigin()
  return [
    { url: `${o}/`, changeFrequency: "weekly", priority: 0.6 },
    { url: `${o}/lost-found`, changeFrequency: "weekly", priority: 0.7 },
    { url: `${o}/lost-found/reports`, changeFrequency: "hourly", priority: 1 },
    ...["found", "sighted"].map((s) => ({ url: `${o}/lost-found/reports?status=${s}`, changeFrequency: "hourly" as const, priority: 0.9 })),
    ...REPORTS.filter((r) => r.status !== "reunited").map((r) => ({
      url: o + reportPath(r),
      lastModified: reportDate(r),
      changeFrequency: "daily" as const,
      priority: 0.8,
      ...(r.photo ? { images: [o + r.photo] } : {}),
    })),
  ]
}
