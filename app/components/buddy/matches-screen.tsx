"use client"

import { inWorkspace } from "@/lib/lost-search"
import { useBuddy, useHydrated } from "@/lib/store"
import { PotentialMatches } from "@/components/buddy/lost-search"
import { WorkspaceMatches } from "@/components/buddy/search-workspace"

/** Before the workspace: the first matching results. After: the grouped matches (New · Not reviewed yet · Saved). */
export function MatchesScreen() {
  const d = useBuddy().draft
  const ready = useHydrated()
  if (!ready) return null
  return inWorkspace(d) ? <WorkspaceMatches /> : <PotentialMatches />
}
