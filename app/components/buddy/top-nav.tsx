"use client"

import Image from "next/image"
import Link from "next/link"
import { usePathname } from "next/navigation"

import { cn } from "@/lib/utils"
import { useBuddy } from "@/lib/store"
import { HeaderActions } from "@/components/buddy/app-header"
import { BagTopicIcon, CareTopicIcon, HeartTopicIcon, HomeIcon, PawIcon } from "@/components/buddy/icons"

// My pets is in the account menu (under the avatar); Clue is on every page, so there's no "Ask Clue" button here
const links = [
  { href: "/", label: "Home", Icon: HomeIcon },
  { href: "/lost-found", label: "Lost & Found", Icon: PawIcon },
  { href: "/adoption", label: "Adoption", Icon: HeartTopicIcon },
  { href: "/services", label: "Services & Care", Icon: CareTopicIcon },
  { href: "/shop", label: "Shop", Icon: BagTopicIcon },
]

const active = (path: string, href: string) => (href === "/" ? path === "/" : path === href || path.startsWith(href + "/"))

/** Tablet and desktop navigation (md and up). Replaces the bottom tab bar on wide screens; the icons show from lg,
    where there's room for them. */
export function TopNav() {
  const path = usePathname()
  const s = useBuddy()
  const cartCount = Object.values(s.cart).reduce((a, b) => a + b, 0)
  return (
    <header className="sticky top-0 z-30 hidden border-b border-white/60 bg-white/80 backdrop-blur-md md:block">
      <div className="mx-auto flex h-16 max-w-[1160px] items-center gap-6 px-8 xl:h-[72px] xl:max-w-[1304px]">
        <Link href="/" aria-label="buddy home" className="shrink-0">
          <Image src="/assets/buddy-wordmark-green.svg" alt="buddy" width={101} height={32} priority />
        </Link>
        <nav aria-label="Main" className="flex min-w-0 flex-1 items-center gap-1 overflow-x-auto">
          {links.map((l) => (
            <Link
              key={l.href}
              href={l.href}
              aria-current={active(path, l.href) ? "page" : undefined}
              className="flex items-center gap-2 rounded-full px-3 py-2 text-sm font-semibold whitespace-nowrap text-tab-ink transition-colors hover:bg-tint hover:text-navy aria-[current=page]:bg-tab-active aria-[current=page]:text-navy xl:px-4 xl:py-2.5 xl:text-[15px]"
            >
              <l.Icon size={20} stroke="currentColor" className="hidden shrink-0 lg:block" />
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
