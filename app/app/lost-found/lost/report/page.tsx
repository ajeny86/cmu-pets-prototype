import type { Metadata } from "next"

import { ReportScreen } from "@/components/buddy/report-screen"
import { Screen } from "@/components/buddy/screen"

export const metadata: Metadata = { title: "Report a lost pet" }

/* Lost Pet Report — AI-assisted report creation (spec: one report, two interaction modes: Clue or the form). */
export default function ReportPage() {
  return (
    // phone: the tab bar stays under the form, so Home is always one tap away (the computer keeps its top navigation)
    <Screen className="lg:max-w-[960px] xl:max-w-[1240px]">
      <ReportScreen />
    </Screen>
  )
}
