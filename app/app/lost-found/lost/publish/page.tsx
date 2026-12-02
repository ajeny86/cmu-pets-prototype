import type { Metadata } from "next"

import { PublishReport } from "@/components/buddy/lost-search"
import { Screen } from "@/components/buddy/screen"

export const metadata: Metadata = { title: "Publish your report" }

export default function Page() {
  return (
    <Screen>
      <div className="flex flex-col gap-4 pt-2">
        <PublishReport />
      </div>
    </Screen>
  )
}
