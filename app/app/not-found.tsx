import Link from "next/link"

import { ComingSoon } from "@/components/buddy/coming-soon"
import { ClueCalm } from "@/components/buddy/desktop"

/* Any address that doesn't exist: buddy-styled 404 instead of the default white page.
   Computer (Figma D · 18 Page not found): the title in the middle, Clue with his bubble, one button home. */
export default function NotFound() {
  return (
    <ComingSoon
      title="Page not found"
      heading="Nothing here"
      clue="not-found"
      lede="We couldn’t find this page — it may have moved."
      note="Error 404. Head back home and try again from there."
      desktop={
        // Figma D · 18 (Desktop / Error / 404 hero): Clue, calm, beside his speech; one navy button home
        <div className="hidden flex-col items-center gap-8 pt-16 pb-16 xl:flex">
          <h1 className="text-[36px] leading-[48px] font-bold text-navy">Page not found</h1>
          <div className="flex w-[960px] items-center justify-center gap-6">
            <ClueCalm width={265} />
            <div className="relative flex min-h-[182px] w-[560px] flex-col justify-center gap-2 py-6 pr-8 pl-12">
              {/* eslint-disable-next-line @next/next/no-img-element -- the speech shape */}
              <img src="/assets/desktop/welcome-speech.svg" alt="" aria-hidden className="absolute inset-0 size-full" />
              <p className="relative text-[21px] leading-[30px] font-bold text-navy">Nothing here — yet</p>
              <p className="relative text-[17px] leading-[26px] text-[#69649a]">Error 404. We couldn’t find this page — it may have moved. Head back home and try again from there.</p>
            </div>
          </div>
          <Link
            href="/"
            className="flex h-12 w-[200px] items-center justify-center rounded-[14px] text-[16px] font-bold text-[#10288b] underline decoration-1 underline-offset-4 transition-colors hover:bg-[#f2edfa] hover:text-[#a133e5]"
          >
            Back to home
          </Link>
        </div>
      }
    />
  )
}
