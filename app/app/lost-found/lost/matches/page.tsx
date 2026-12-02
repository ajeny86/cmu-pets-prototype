import type { Metadata } from "next"

import { MatchesScreen } from "@/components/buddy/matches-screen"
import { Screen } from "@/components/buddy/screen"

export const metadata: Metadata = { title: "Potential matches" }

export default function Page() {
  return (
    <Screen>
      <div className="flex flex-col gap-4 pt-2">
        <MatchesScreen />
      </div>
    </Screen>
  )
}
