import type { Metadata } from "next"

import { WelcomeHome } from "@/components/buddy/lost-search"
import { Screen } from "@/components/buddy/screen"

export const metadata: Metadata = { title: "Welcome home" }

export default function Page() {
  return (
    <Screen>
      <div className="flex flex-col gap-4 pt-2">
        <WelcomeHome />
      </div>
    </Screen>
  )
}
