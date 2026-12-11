"use client"

import Link from "next/link"

import { useBuddy, useHydrated } from "@/lib/store"

/** Computer, a found or spotted report (Figma D · 04): "Contact the finder". With a search open it goes to this
    animal's page in the search, with the message form open (messages stay in buddy — no emails yet); without one, to
    the lost report first, since the finder is contacted from the owner's search. */
export function ContactFinderLink({
  id,
  className,
  children,
  ...rest
}: {
  id: string
  className?: string
  children: React.ReactNode
  "data-clue-action"?: string
}) {
  const s = useBuddy()
  const ready = useHydrated()
  const href =
    ready && s.draft.search
      ? `/lost-found/lost/matches/${encodeURIComponent(`db:${id}`)}?contact=1`
      : "/lost-found/lost/report"
  return (
    <Link href={href} className={className} {...rest}>
      {children}
    </Link>
  )
}
