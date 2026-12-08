import type { Metadata } from "next"

import { WelcomeHome } from "@/components/buddy/lost-search"
import { Screen } from "@/components/buddy/screen"

export const metadata: Metadata = { title: "Welcome home" }

export default function Page() {
  return (
    <Screen className="xl:max-w-[1240px]">
      <div className="flex flex-col gap-4 pt-2 xl:pt-0">
        <WelcomeHome />
      </div>
    </Screen>
  )
}
