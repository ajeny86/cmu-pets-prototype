import type { Metadata } from "next"

import { PotentialMatches } from "@/components/buddy/lost-search"
import { Screen } from "@/components/buddy/screen"

export const metadata: Metadata = { title: "Potential matches" }

export default function Page() {
  return (
    <Screen width="wide">
      <div className="flex flex-col gap-4 pt-2">
        <PotentialMatches />
      </div>
    </Screen>
  )
}
