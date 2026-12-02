"use client"

import Image from "next/image"
import Link from "next/link"

import { cn } from "@/lib/utils"
import { BellIcon } from "@/components/buddy/icons"
import { useBuddy, useHydrated } from "@/lib/store"

/** Round avatar button: periwinkle disc with the person glyph, white ring (prototype `.avatar`). */
export function AccountButton({ className, href = "/profile", ...props }: React.ComponentProps<"a"> & { href?: string }) {
  return (
    <Link
      href={href}
      aria-label="Profile"
      className={cn(
        "grid size-[38px] cursor-pointer place-items-center rounded-full bg-[#dfe5fa] shadow-[0_0_0_2px_#fff,0_4px_10px_rgb(16_40_139/0.15)] transition-opacity hover:opacity-80",
        className
      )}
      {...props}
    >
      <svg viewBox="0 0 24 24" width="26" height="26" aria-hidden="true">
        <circle cx="12" cy="9" r="3.6" fill="#f3f5ff" stroke="#10288b" strokeWidth="1.8" />
        <path d="M5.5 19.5c.8-3.2 3.4-5.2 6.5-5.2s5.7 2 6.5 5.2" fill="#f3f5ff" stroke="#10288b" strokeWidth="1.8" strokeLinecap="round" />
      </svg>
    </Link>
  )
}

/** Top bar on every screen: green buddy wordmark, notifications bell, account avatar. */
export function AppHeader({ className, ...props }: React.ComponentProps<"header">) {
  return (
    <header
      className={cn("flex h-[62px] items-center justify-between px-[18px] pt-[18px] pb-1.5", className)}
      {...props}
    >
      <Link href="/" aria-label="buddy home">
        <Image src="/assets/buddy-wordmark-green.svg" alt="buddy" width={101} height={32} priority />
      </Link>
      <HeaderActions />
    </header>
  )
}

/** Guests: Sign in + Create account. Signed in: notifications + profile (spec: Header — registration). */
export function HeaderActions({ className }: { className?: string }) {
  const s = useBuddy()
  const ready = useHydrated()
  if (ready && s.profile)
    return (
      <div className={cn("flex items-center gap-3", className)}>
        <Link href="/pets" aria-label="Notifications" className="grid place-items-center rounded-full transition-opacity hover:opacity-80">
          <BellIcon />
        </Link>
        <AccountButton />
      </div>
    )
  return (
    <div className={cn("flex items-center gap-2", className)}>
      <Link href="/signin" className="rounded-full px-2.5 py-2 text-[14px] font-bold text-navy hover:bg-tint">
        Sign in
      </Link>
      <Link href="/signup" className="rounded-full bg-white px-3.5 py-2 text-[14px] font-bold text-navy shadow-[0_4px_12px_rgb(16_40_139/0.12)] hover:bg-tint">
        Create account
      </Link>
    </div>
  )
}
