import type { Metadata } from "next"

import { MatchDetails } from "@/components/buddy/lost-search"
import { Screen } from "@/components/buddy/screen"

export const metadata: Metadata = { title: "Potential match" }

export default async function Page({ params, searchParams }: PageProps<"/lost-found/lost/matches/[key]">) {
  const { key } = await params
  // "?contact=1": Clue sent the owner here to get in touch, so the message form is already open
  const { contact } = await searchParams
  return (
    <Screen width="wide" deskHelp>
      <div className="flex flex-col gap-4 pt-2">
        <MatchDetails matchKey={decodeURIComponent(key)} contact={contact === "1"} />
      </div>
    </Screen>
  )
}
