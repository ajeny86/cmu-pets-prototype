import type { Metadata } from "next"

import { OwnerProfile } from "@/components/buddy/profile"
import { Screen } from "@/components/buddy/screen"

export const metadata: Metadata = { title: "My profile" }

/* Owner profile (animal-hub wireframe 09): who you are, your pets, what needs attention, upcoming requests. */
export default function Page() {
  return (
    <Screen width="wide">
      <OwnerProfile />
    </Screen>
  )
}
