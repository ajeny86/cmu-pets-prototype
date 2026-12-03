import type { Metadata } from "next"

import { PetProfile } from "@/components/buddy/profile"
import { Screen } from "@/components/buddy/screen"

export const metadata: Metadata = { title: "Pet profile" }

/* Pet profile (animal-hub wireframes 10–12): details, status (at home / lost), what needs attention, care tabs.
   Pets live in this browser, so the page reads the id on the device. */
export default async function Page({ params }: PageProps<"/pets/[id]">) {
  const { id } = await params
  return (
    <Screen width="wide">
      <PetProfile id={id} />
    </Screen>
  )
}
