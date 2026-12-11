"use client"

import { Fragment } from "react"
import Image from "next/image"
import Link from "next/link"
import { usePathname } from "next/navigation"

import { cn } from "@/lib/utils"
import { useBuddy } from "@/lib/store"
import { DeskClueHelp } from "@/components/buddy/ai"
import { useCluePanelOpen } from "@/lib/use-clue-panel"
import { HeaderActions } from "@/components/buddy/app-header"
import {
  NavBagIcon,
  NavCareIcon,
  NavHeartIcon,
  NavHomeIcon,
  NavPawIcon,
  openClueDock,
} from "@/components/buddy/desktop"
import {
  BagTopicIcon,
  CareTopicIcon,
  HeartTopicIcon,
  HomeIcon,
  PawIcon,
} from "@/components/buddy/icons"

// My pets is in the account menu (under the avatar); on a computer AI-Clue himself stands in the header (HeaderClue)
// DeskIcon: the computer's own header icons (Desktop / Navigation / *), outline → filled on hover and on its page
const links = [
  // order by how often people need them; on a computer AI-Clue stands in the top right corner
  { href: "/", label: "Home", Icon: HomeIcon, DeskIcon: NavHomeIcon },
  { href: "/shop", label: "Shop", Icon: BagTopicIcon, DeskIcon: NavBagIcon },
  {
    href: "/services",
    label: "Services & Care",
    Icon: CareTopicIcon,
    DeskIcon: NavCareIcon,
  },
  {
    href: "/adoption",
    label: "Adoption",
    Icon: HeartTopicIcon,
    DeskIcon: NavHeartIcon,
  },
  {
    href: "/lost-found",
    label: "Lost & Found",
    Icon: PawIcon,
    DeskIcon: NavPawIcon,
  },
]

const active = (path: string, href: string) =>
  href === "/" ? path === "/" : path === href || path.startsWith(href + "/")

/** Tablet and desktop navigation (md and up). On a computer AI-Clue stands in the top right corner, after the account
    links; the menu never scrolls there: from 1280 to 1439 px the links and AI-Clue sit a little
    closer, so everything fits next to Sign in + Create account too. Tablet and small
    laptop: no icons below 1200 px and never a scrollbar (the menu still scrolls sideways by touch if it must). Replaces the bottom tab bar on wide screens; the icons show from lg,
    where there's room for them. From 1280 px it is the computer's header (Figma Desktop / Navigation / Header):
    white, 73 px, the buddy wordmark at the 100 px margin. Each link (Figma 1588:6080): idle — grey outline icon;
    hover — a faint lilac surface and the filled icon at 60%; its page — a lilac pill and the filled icon, a
    deeper lilac on hover. */
export function TopNav() {
  const path = usePathname()
  const s = useBuddy()
  const cartCount = Object.values(s.cart).reduce((a, b) => a + b, 0)
  return (
    <header className="sticky top-0 z-30 hidden border-b border-white/60 bg-white/80 backdrop-blur-md md:block xl:border-white xl:bg-white">
      {/* data-header-row: with Clue's column open the row lines up with the page (globals.css) */}
      <div data-header-row className="mx-auto flex h-16 max-w-[1160px] items-center gap-6 px-8 min-[1440px]:gap-6 xl:h-[72px] xl:max-w-[1440px] xl:gap-4 xl:px-[100px]">
        <Link href="/" aria-label="buddy home" className="shrink-0">
          {/* tablet: the green wordmark; computer: the glass buddy wordmark (lilac → mint) */}
          <Image
            src="/assets/buddy-wordmark-green.svg"
            alt="buddy"
            width={101}
            height={32}
            priority
            className="xl:hidden"
          />
          <Image
            src="/assets/buddy-logo-glass.png"
            alt="buddy"
            width={92}
            height={30}
            priority
            unoptimized
            className="hidden h-[30px] w-auto xl:block"
          />
        </Link>
        <nav
          aria-label="Main"
          className="flex min-w-0 flex-1 [scrollbar-width:none] items-center gap-1 overflow-x-auto xl:ml-0 xl:overflow-visible [&::-webkit-scrollbar]:hidden"
        >
          {links.map((l) => (
            <Fragment key={l.href}>
              <Link
                href={l.href}
                aria-current={active(path, l.href) ? "page" : undefined}
                className="flex items-center gap-2 rounded-full px-3 py-2 text-sm font-semibold whitespace-nowrap text-tab-ink transition-colors hover:bg-tint hover:text-navy aria-[current=page]:bg-tab-active aria-[current=page]:text-navy min-[1440px]:gap-2 min-[1440px]:px-4 xl:h-[41.4px] xl:gap-2 xl:rounded-[14px] xl:pr-[18px] xl:pl-4 xl:py-0 xl:text-[15px] xl:font-semibold xl:tracking-[-0.3px] xl:text-[#0b1d66] xl:hover:bg-[rgb(239_235_255/0.35)] xl:hover:text-[#0b1d66] xl:aria-[current=page]:bg-[#e7dffa] xl:aria-[current=page]:text-[#0b1d66] xl:aria-[current=page]:hover:bg-[#d6c4f2]"
              >
                <l.Icon
                  size={20}
                  stroke="currentColor"
                  className="hidden shrink-0 min-[1200px]:block xl:hidden"
                />
                <l.DeskIcon className="hidden shrink-0 xl:block" />
                {l.label}
                {l.href === "/shop" && cartCount > 0 && (
                  <span className="ml-1.5 rounded-full bg-navy px-1.5 py-px text-[11px] text-white">
                    {cartCount}
                  </span>
                )}
              </Link>
            </Fragment>
          ))}
        </nav>
        <div className="flex shrink-0 items-center gap-3">
          <HeaderActions />
          {/* computer: AI-Clue in the top right corner, after Sign in / Create account or the account */}
          <HeaderClue />
        </div>
      </div>
    </header>
  )
}

/** Computer only: AI-Clue in the header, always in sight — his face, looking straight at you, in his own soft glow with "Ask AI-Clue" on a
    small chip under him, in the top right corner. A click opens the page's assistant under him (or the full chat where the page has
    none); on hover he lifts a little and the pill turns lilac. Not on the chat itself. */
function HeaderClue() {
  const path = usePathname()
  // the split workspace's Clue column is open: he steps back (grey, smaller, "Hide AI-Clue") so he doesn't compete
  // with the AI-Clue in the column; he stays, since a click on him hides the column
  const panel = useCluePanelOpen()
  if (path.startsWith("/chat")) return null
  return (
    <>
      <button
        type="button"
        aria-label={panel ? "Hide AI-Clue" : "Ask AI-Clue"}
        title={panel ? "Hide AI-Clue" : "Ask AI-Clue"}
        onClick={(e) => {
          const r = e.currentTarget.getBoundingClientRect()
          // always the small assistant under him, never a jump to the full chat (its link leads there)
          openClueDock(r.left + r.width / 2)
        }}
        className="group hidden shrink-0 cursor-pointer flex-col items-center rounded-[16px] outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#8052c1] xl:flex"
      >
        {/* AI-Clue facing us: matte and quiet at rest (so he doesn't compete with a big AI-Clue on the page), in full colour on hover like the menu's icons */}
        <Image
          src="/assets/desktop/clue-front.png"
          alt=""
          width={42}
          height={42}
          className={cn(
            "pointer-events-none relative -mb-1.5 size-[42px] transition-[filter,opacity,transform,scale] duration-200 select-none group-hover:-translate-y-0.5 group-hover:opacity-100 group-hover:saturate-100 group-focus-visible:opacity-100 group-focus-visible:saturate-100",
            panel
              ? "scale-[0.86] opacity-45 grayscale group-hover:scale-100 group-hover:grayscale-0"
              : "opacity-80 saturate-[0.4]"
          )}
        />
        {/* a small topic chip, like "I lost my pet": pale and grey at rest, lilac on hover together with AI-Clue */}
        <span className="relative rounded-[9px] border border-d-chip-line bg-d-chip px-2 py-px text-[12px] leading-4 font-semibold tracking-[-0.2px] whitespace-nowrap text-d-secondary transition-[color,background-color,border-color,box-shadow] duration-200 group-hover:border-d-hover-line group-hover:bg-d-hover group-hover:text-d-ink group-hover:shadow-[0_3px_6px_rgb(117_81_189/0.2)] group-focus-visible:border-d-hover-line group-focus-visible:bg-d-hover group-focus-visible:text-d-ink">
          {panel ? "Hide AI-Clue" : "Ask AI-Clue"}
        </span>
      </button>
      {/* the general small assistant, for a page without one of its own */}
      <DeskClueHelp general />
    </>
  )
}

export function NavLink({
  href,
  className,
  children,
}: {
  href: string
  className?: string
  children: React.ReactNode
}) {
  return (
    <Link
      href={href}
      className={cn(
        "font-semibold text-navy underline-offset-2 hover:underline",
        className
      )}
    >
      {children}
    </Link>
  )
}
