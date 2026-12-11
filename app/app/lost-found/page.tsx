import type { Metadata } from "next"
import Link from "next/link"

import { AskClueActionCard, AskClueChoiceCard, AskClueMobileCard } from "@/components/buddy/ask-clue-card"
import { ChoiceCard } from "@/components/buddy/cards"
import { DesktopActionCard } from "@/components/buddy/desktop"
import { MActionCard } from "@/components/buddy/mobile"
import { BackLink, PageTitle } from "@/components/buddy/page-title"
import { Screen } from "@/components/buddy/screen"
import { Badge } from "@/components/ui/badge"

export const metadata: Metadata = { title: "Lost & Found · buddy" }

/* 03 · Lost & Found · choose (Figma 461:740). Computer (≥ 1280 px): Desktop · redis D · 02 (Figma 1243:1212) —
   three glass action cards in a row. */
export default function LostFoundPage() {
  return (
    <Screen className="xl:max-w-[1240px]" deskHelp>
      {/* phone: Base Screen 2 (Figma 1981:28700) — a small title, white cards with a round arrow, Clue's glass card */}
      <div className="flex flex-col pt-6 md:hidden">
        <h1 className="text-[18px] leading-[25px] font-semibold tracking-[-0.44px] text-[#050133]">Lost & Found</h1>
        <p className="mt-2 text-[14px] leading-6 text-[#514b7a]">Tell us what happened. We’ll guide you step by step.</p>
        <div className="mt-5 flex flex-col gap-5">
          <MActionCard href="/lost-found/lost" title="I lost my pet" description="Create a lost report and let AI look for matches." />
          <MActionCard href="/lost-found/found" title="I found a pet" description="Snap a photo — AI fills in the report for you." />
          <AskClueMobileCard />
        </div>
        <Link href="/lost-found/reports" className="mt-7 self-start text-[14px] font-semibold tracking-[-0.34px] text-[#050133] underline-offset-4 hover:underline">
          See all lost & found reports ›
        </Link>
      </div>
      <div className="flex flex-col gap-4 pt-2 max-md:hidden xl:gap-0 xl:pt-0">
        <BackLink href="/">Home</BackLink>
        <div className="xl:mt-[27px]">
          <PageTitle title="Lost & Found">Tell us what happened. We’ll guide you step by step.</PageTitle>
        </div>
        <div className="flex flex-col gap-3 xl:hidden">
          <ChoiceCard
            dark
            href="/lost-found/lost"
            tag={<Badge variant="lost" className="text-xs">lost pet</Badge>}
            title="I lost my pet"
            description="Create a lost report and let AI look for matches."
          />
          <ChoiceCard
            href="/lost-found/found"
            tag={<Badge variant="found" className="text-xs">found pet</Badge>}
            title="I found a pet"
            description="Snap a photo — AI fills in the report for you."
          />
          <AskClueChoiceCard />
        </div>
        <div className="mt-[62px] hidden grid-cols-3 gap-[23px] xl:grid">
          <DesktopActionCard href="/lost-found/lost" action="lost" title="I lost my pet" description="Create a lost report and let AI-Clue look for matches." />
          <DesktopActionCard href="/lost-found/found" action="found" title="I found a pet" description="Snap a photo — AI-Clue fills in the report for you." />
          <AskClueActionCard />
        </div>
        <Link href="/lost-found/reports" className="self-start text-sm font-semibold text-navy underline-offset-4 hover:underline xl:mt-10 xl:text-[17px] xl:leading-[26px] xl:font-bold xl:underline xl:decoration-from-font">
          See all lost & found reports ›
        </Link>
      </div>
    </Screen>
  )
}
