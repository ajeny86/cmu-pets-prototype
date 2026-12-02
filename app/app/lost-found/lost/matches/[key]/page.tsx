import type { Metadata } from "next"

import { MatchDetails } from "@/components/buddy/lost-search"
import { Screen } from "@/components/buddy/screen"

export const metadata: Metadata = { title: "Potential match" }

export default async function Page({ params }: PageProps<"/lost-found/lost/matches/[key]">) {
  const { key } = await params
  return (
    <Screen width="wide">
      <div className="flex flex-col gap-4 pt-2">
        <MatchDetails matchKey={decodeURIComponent(key)} />
      </div>
    </Screen>
  )
}
