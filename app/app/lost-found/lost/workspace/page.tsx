import type { Metadata } from "next"

import { SearchWorkspace } from "@/components/buddy/search-workspace"
import { Screen } from "@/components/buddy/screen"

export const metadata: Metadata = { title: "Search workspace" }

export default function Page() {
  return (
    <Screen width="wide">
      <div className="flex flex-col gap-4 pt-2">
        <SearchWorkspace />
      </div>
    </Screen>
  )
}
