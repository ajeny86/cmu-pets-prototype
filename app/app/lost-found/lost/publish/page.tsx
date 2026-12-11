import type { Metadata } from "next"

import { PublishReport } from "@/components/buddy/lost-search"
import { Screen } from "@/components/buddy/screen"

export const metadata: Metadata = { title: "Publish your report" }

export default function Page() {
  return (
    <Screen className="xl:max-w-[1240px]" deskHelp>
      <div className="flex flex-col gap-4 pt-2 xl:pt-0">
        <PublishReport />
      </div>
    </Screen>
  )
}
