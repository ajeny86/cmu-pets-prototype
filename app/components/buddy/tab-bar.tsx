"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"

import { useBuddy, useHydrated } from "@/lib/store"
import { cn } from "@/lib/utils"
import { PlusIcon } from "@/components/buddy/icons"
import {
  MBagIcon,
  MCareIcon,
  MHeartIcon,
  MHomeIcon,
  MPawIcon,
} from "@/components/buddy/mobile"

/* Figma nav · Main (1984:34085): Home, My pets, Adoption, Services, Shop. The profile and settings are in the
   account avatar's menu in the header ("access profile and settings here"). */
const tabs = [
  { href: "/", label: "Home", Icon: MHomeIcon },
  { href: "/pets", label: "My pets", Icon: MPawIcon },
  { href: "/adoption", label: "Adoption", Icon: MHeartIcon },
  { href: "/services", label: "Services", Icon: MCareIcon },
  { href: "/shop", label: "Shop", Icon: MBagIcon },
] as const

type TabBarProps = React.ComponentProps<"nav"> & {
  /** Signed-in members get four flat tabs: no "Create account" FAB. Defaults to the saved sign-in. */
  member?: boolean
  /** Render in place (design-system page) instead of pinned to the viewport bottom. */
  inline?: boolean
}

/** Tab bar (Figma: "5 tabs + pink FAB"). White bar with a notch for the raised pink button. */
export function TabBar({
  member: memberProp,
  inline = false,
  className,
  ...props
}: TabBarProps) {
  const pathname = usePathname()
  // four flat tabs for everyone: "Create account" lives in the header now (spec: Bottom Navigation)
  const member = memberProp ?? true
  // "My pets" is for an account: a guest only reports a lost or found animal and searches, so their bar has no My pets
  const s = useBuddy()
  const guest = useHydrated() && !s.profile && !inline
  const own = guest ? tabs.filter((t) => t.href !== "/pets") : tabs
  const items = member ? own : [own[0], own[1], null, ...own.slice(2)]
  // Home stays lit on the pages reached from it that have no tab of their own (Lost & Found in Figma 1981:28700);
  // the profile and settings (from the avatar's menu) light none
  const elsewhere =
    /^\/(pets|adoption|services|shop|profile|settings)(\/|$)/.test(pathname)

  return (
    <nav
      aria-label="Main"
      // the phone's AI Mode screen ends above it (globals.css)
      data-tab-bar={inline ? undefined : ""}
      className={cn(
        // full width on any phone or small tablet; the notched guest bar keeps the Figma 393 px
        "z-20 h-[calc(92px+env(safe-area-inset-bottom))] w-full",
        !member && "max-w-[393px]",
        inline ? "relative" : "fixed bottom-0 left-1/2 -translate-x-1/2",
        className
      )}
      {...props}
    >
      {member ? (
        // a white sheet with rounded top corners: stays round at any width (an SVG would stretch them)
        <div className="absolute inset-x-0 top-1.5 bottom-0 rounded-t-[14px] bg-white shadow-[0_-3px_10px_rgb(16_40_139/0.07)]" />
      ) : (
        <>
          <svg
            className="absolute inset-x-0 top-0 h-[92px] w-full drop-shadow-[0_-3px_10px_rgb(16_40_139/0.07)]"
            viewBox="0 0 393 92"
            preserveAspectRatio="none"
            aria-hidden="true"
          >
            <path
              fill="#fff"
              d="M0 20 Q0 6 14 6 H148 C165 6 167 34 196.5 34 C226 34 228 6 245 6 H379 Q393 6 393 20 V92 H0 Z"
            />
          </svg>
          <div className="absolute inset-x-0 top-[91px] bottom-0 bg-white" />
        </>
      )}

      {!member && (
        <Link
          href="/signup"
          aria-label="Create account"
          className="absolute top-[-22px] left-1/2 z-10 -ml-[27px] grid size-[54px] place-items-center rounded-full bg-pink text-white shadow-[0_8px_18px_rgb(243_124_255/0.45)] transition-[filter] hover:brightness-105"
        >
          <PlusIcon />
        </Link>
      )}

      <div
        className={cn(
          "absolute inset-x-2.5 top-4 z-10 mx-auto grid max-w-[480px] text-center", // tabs stay together on wider screens
          // a member's tabs share the row evenly (the hidden Clue can join them: one more column)
          member
            ? "auto-cols-fr grid-flow-col"
            : items.length === 5
              ? "grid-cols-5"
              : "grid-cols-6"
        )}
      >
        {items.flatMap((tab) => [
          tab === null ? (
            <span
              key="plus"
              className="flex flex-col items-center justify-end pt-[38px] text-[11px] font-semibold tracking-[-0.2px] whitespace-nowrap text-pink-ink"
            >
              Create account
            </span>
          ) : (
            <TabLink
              key={tab.href}
              tab={tab}
              on={tab.href === "/" ? !elsewhere : pathname.startsWith(tab.href)}
            />
          ),
          // where Clue's icon goes while he's hidden, between Adoption and Services (PhoneClueFloat puts it here)
          tab?.href === "/adoption" && !inline ? (
            <span key="clue" id={TAB_CLUE_SLOT} className="contents" />
          ) : null,
        ])}
      </div>
    </nav>
  )
}

/** The tab bar's place for Clue's icon while he's hidden (components/buddy/phone-mode.tsx, PhoneClueFloat). */
export const TAB_CLUE_SLOT = "tab-bar-clue"

/** One tab: the outlined icon and its name in soft grey; the page you're on in navy, its icon filled, its name in ink
    (Figma 1984:34088). */
function TabLink({ tab, on }: { tab: (typeof tabs)[number]; on: boolean }) {
  return (
    <Link
      href={tab.href}
      aria-current={on ? "page" : undefined}
      className="group flex flex-col items-center text-[12px] font-semibold tracking-[-0.55px] text-[#8e89ae] aria-[current=page]:text-[#08082d]"
    >
      <span className="grid h-[34px] w-[52px] place-items-center rounded-[15px] text-[#8e89ae] opacity-80 group-aria-[current=page]:text-[#10288b] group-aria-[current=page]:opacity-100">
        <tab.Icon on={on} />
      </span>
      {tab.label}
    </Link>
  )
}
