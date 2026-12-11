import type { Metadata } from "next"

import { MemberChoice } from "@/components/buddy/lost-flow"
import { Screen } from "@/components/buddy/screen"

export const metadata: Metadata = { title: "I lost my pet" }

/* 10 · Already a member? (Figma 461:1443) */
export default function Page() {
  return (
    <Screen className="xl:max-w-[1240px]" deskHelp>
      <div className="flex flex-col gap-4 pt-2 xl:pt-0">
        <MemberChoice />
      </div>
    </Screen>
  )
}
