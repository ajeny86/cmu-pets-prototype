"use client"

import Image from "next/image"
import Link from "next/link"
import { usePathname } from "next/navigation"

import { cn } from "@/lib/utils"
import { useBuddy } from "@/lib/store"
import { HeaderActions } from "@/components/buddy/app-header"
import { NavBagIcon, NavCareIcon, NavHeartIcon, NavHomeIcon, NavPawIcon } from "@/components/buddy/desktop"
import { BagTopicIcon, CareTopicIcon, HeartTopicIcon, HomeIcon, PawIcon } from "@/components/buddy/icons"

// My pets is in the account menu (under the avatar); Clue is on every page, so there's no "Ask Clue" button here
// DeskIcon: the computer's own header icons (Desktop / Navigation / *), outline → filled on hover and on its page
const links = [
  { href: "/", label: "Home", Icon: HomeIcon, DeskIcon: NavHomeIcon },
  { href: "/lost-found", label: "Lost & Found", Icon: PawIcon, DeskIcon: NavPawIcon },
  { href: "/adoption", label: "Adoption", Icon: HeartTopicIcon, DeskIcon: NavHeartIcon },
  { href: "/services", label: "Services & Care", Icon: CareTopicIcon, DeskIcon: NavCareIcon },
  { href: "/shop", label: "Shop", Icon: BagTopicIcon, DeskIcon: NavBagIcon },
]

const active = (path: string, href: string) => (href === "/" ? path === "/" : path === href || path.startsWith(href + "/"))

/** Tablet and desktop navigation (md and up). Replaces the bottom tab bar on wide screens; the icons show from lg,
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
      <div className="mx-auto flex h-16 max-w-[1160px] items-center gap-6 px-8 xl:h-[72px] xl:max-w-[1440px] xl:px-[100px]">
        <Link href="/" aria-label="buddy home" className="shrink-0">
          <Image src="/assets/buddy-wordmark-green.svg" alt="buddy" width={101} height={32} priority />
        </Link>
        <nav aria-label="Main" className="flex min-w-0 flex-1 items-center gap-1 overflow-x-auto xl:ml-0">
          {links.map((l) => (
            <Link
              key={l.href}
              href={l.href}
              aria-current={active(path, l.href) ? "page" : undefined}
              className="flex items-center gap-2 rounded-full px-3 py-2 text-sm font-semibold whitespace-nowrap text-tab-ink transition-colors hover:bg-tint hover:text-navy aria-[current=page]:bg-tab-active aria-[current=page]:text-navy xl:h-[41.4px] xl:rounded-[14px] xl:px-4 xl:py-0 xl:text-[15px] xl:tracking-[-0.3px] xl:font-semibold xl:text-[#08082d] xl:hover:bg-[rgb(239_235_255/0.35)] xl:hover:text-[#08082d] xl:aria-[current=page]:bg-[#e7dffa] xl:aria-[current=page]:text-[#08082d] xl:aria-[current=page]:hover:bg-[#d6c4f2]"
            >
              <l.Icon size={20} stroke="currentColor" className="hidden shrink-0 lg:block xl:hidden" />
              <l.DeskIcon className="hidden shrink-0 xl:block" />
              {l.label}
              {l.href === "/shop" && cartCount > 0 && (
                <span className="ml-1.5 rounded-full bg-navy px-1.5 py-px text-[11px] text-white">{cartCount}</span>
              )}
            </Link>
          ))}
        </nav>
        <div className="flex shrink-0 items-center gap-3">
          <HeaderActions />
        </div>
      </div>
    </header>
  )
}

export function NavLink({ href, className, children }: { href: string; className?: string; children: React.ReactNode }) {
  return (
    <Link href={href} className={cn("font-semibold text-navy underline-offset-2 hover:underline", className)}>
      {children}
    </Link>
  )
}
