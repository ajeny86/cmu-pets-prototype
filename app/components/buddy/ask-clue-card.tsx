"use client"

/* Lost & Found's "Something else": opens Clue to ask anything — on a computer his column expanded, with the whole
   conversation; on phones and tablets the page's assistant. (There is no separate chat page.) */

import { ChoiceCard } from "@/components/buddy/cards"
import { DesktopActionCard, openClueFull } from "@/components/buddy/desktop"
import { Badge } from "@/components/ui/badge"

const TITLE = "Something else"
const ASK = "Ask the AI Guide anything."

export function AskClueChoiceCard() {
  return (
    <ChoiceCard
      onClick={openClueFull}
      tag={
        <Badge variant="other" className="text-xs">
          ask AI
        </Badge>
      }
      title={TITLE}
      description={ASK}
    />
  )
}

export function AskClueActionCard() {
  return (
    <DesktopActionCard
      onClick={openClueFull}
      action="ask"
      title={TITLE}
      description={ASK}
    />
  )
}
