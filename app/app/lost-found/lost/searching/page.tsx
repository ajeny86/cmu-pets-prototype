import type { Metadata } from "next"

import { SearchingMatches } from "@/components/buddy/lost-search"
import { Screen } from "@/components/buddy/screen"

export const metadata: Metadata = { title: "Searching for potential matches" }

/* "Search for my pet": AI Matching runs over the found and spotted reports there are now. Nothing is published. */
export default function Page() {
  return (
    <Screen>
      <div className="flex flex-col gap-4 pt-2">
        <SearchingMatches />
      </div>
    </Screen>
  )
}
