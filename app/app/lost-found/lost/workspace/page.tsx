import type { Metadata } from "next"

import { SearchWorkspace } from "@/components/buddy/search-workspace"
import { Screen } from "@/components/buddy/screen"

export const metadata: Metadata = { title: "Search workspace" }

export default function Page() {
  return (
    // computer (Figma 1692:4226): the back link starts right under the header
    <Screen width="wide" className="xl:-mt-10">
      <div className="flex flex-col gap-4 pt-2 xl:pt-0">
        <SearchWorkspace />
      </div>
    </Screen>
  )
}
