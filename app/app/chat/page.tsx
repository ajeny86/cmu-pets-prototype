import type { Metadata } from "next"

import { Screen } from "@/components/buddy/screen"
import { Chat } from "./chat"

export const metadata: Metadata = { title: "Chat with Clue" }

/* 04 · Chat with Clue (Figma 461:859). Computer: Desktop · redis D · 07 (Figma 1243:1294) — conversations on the left. */
export default function ChatPage() {
  return (
    <Screen tabBar={false} className="xl:max-w-[1240px]">
      <Chat />
    </Screen>
  )
}
