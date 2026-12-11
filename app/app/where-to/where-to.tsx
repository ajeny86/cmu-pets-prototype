"use client"

import { useRouter } from "next/navigation"

import { REPORT_PATH, startLostReport } from "@/lib/guide"
import { update, useBuddy } from "@/lib/store"
import { Clue } from "@/components/buddy/clue"
import { DesktopActionCard, DesktopTopicCard } from "@/components/buddy/desktop"
import { AiNote, LinkCard } from "@/components/buddy/kit"
import { PageTitle } from "@/components/buddy/page-title"
import { Badge } from "@/components/ui/badge"

const ROUTES = [
  {
    to: "lost",
    tag: (
      <Badge variant="lost" className="text-xs">
        lost pet
      </Badge>
    ),
    title: "I lost a pet",
    dark: true,
  },
  {
    to: "found",
    tag: (
      <Badge variant="found" className="text-xs">
        found pet
      </Badge>
    ),
    title: "I found a pet",
  },
  {
    to: "adoption",
    tag: <span className="text-xs font-bold text-periwinkle-2">01</span>,
    title: "Adoption",
  },
  {
    to: "services",
    tag: <span className="text-xs font-bold text-periwinkle-2">03</span>,
    title: "Services & Care",
  },
  {
    to: "shop",
    tag: <span className="text-xs font-bold text-periwinkle-2">04</span>,
    title: "Shop",
  },
] as const

export function WhereTo() {
  const s = useBuddy()
  const router = useRouter()
  // carries the person's message to where they chose (a lost report fills in from it)
  const carry = (to: (typeof ROUTES)[number]["to"]) => {
    const msg = s.pending
    if (to === "lost") return startLostReport(msg || "")
    update((st) => {
      st.pending = null
      if (to !== "found") st.query = msg
    })
  }
  const path = (to: (typeof ROUTES)[number]["to"]) =>
    to === "lost"
      ? REPORT_PATH
      : to === "found"
        ? "/lost-found/found"
        : `/${to}`
  const go = (to: (typeof ROUTES)[number]["to"]) => {
    carry(to)
    router.push(path(to))
  }
  return (
    <>
      {/* computer: like Lost & Found (Desktop · 02) — the title with what they wrote, then glass cards: the two
          Lost & Found actions, and the three other parts of buddy */}
      <div className="hidden xl:block">
        <PageTitle title="Where should I take you?" className="xl:mt-[27px]">
          {s.pending ? (
            <>
              I’m not sure what you meant by{" "}
              <i className="text-d-ink">“{s.pending}”</i>. Choose where to go —
              or ask AI-Clue again.
            </>
          ) : (
            "I’m not sure what you need. Choose where to go — or ask AI-Clue again."
          )}
        </PageTitle>
        <div className="mt-[62px] grid grid-cols-2 gap-[23px]">
          <DesktopActionCard
            href={path("lost")}
            onClick={() => carry("lost")}
            action="lost"
            title="I lost a pet"
            description="Start a lost report — AI-Clue fills in what you’ve told him."
          />
          <DesktopActionCard
            href={path("found")}
            onClick={() => carry("found")}
            action="found"
            title="I found a pet"
            description="Report an animal you found or saw."
          />
        </div>
        <div className="mt-[23px] grid grid-cols-3 gap-[23px]">
          <DesktopTopicCard
            href={path("adoption")}
            onClick={() => carry("adoption")}
            topic="adoption"
            title="Adoption"
            subtitle="Find a new friend"
          />
          <DesktopTopicCard
            href={path("services")}
            onClick={() => carry("services")}
            topic="services"
            title="Services & Care"
            subtitle="Vets, grooming and more"
          />
          <DesktopTopicCard
            href={path("shop")}
            onClick={() => carry("shop")}
            topic="shop"
            title="Shop"
            subtitle="Pet essentials for a happy life"
          />
        </div>
      </div>
      <div className="flex items-end gap-2 xl:hidden">
        <Clue state="no-results" width={96} />
        <AiNote className="flex-1">
          {s.pending && (
            <p className="mb-1 text-muted-foreground italic">“{s.pending}”</p>
          )}
          I’m not sure what you need. Where should I take you?
        </AiNote>
      </div>
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:hidden">
        {ROUTES.map((r) => (
          <LinkCard
            key={r.to}
            tag={r.tag}
            title={r.title}
            dark={"dark" in r}
            onClick={() => go(r.to)}
            className={r.to === "lost" ? "md:col-span-2" : undefined}
          />
        ))}
      </div>
    </>
  )
}
