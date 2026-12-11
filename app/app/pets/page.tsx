import type { Metadata } from "next"

import { GuestToSignUp, MyPets } from "@/components/buddy/account"
import { DeskMyPets } from "@/components/buddy/profile"
import { Screen } from "@/components/buddy/screen"

export const metadata: Metadata = { title: "My pets" }

export default function Page() {
  return (
    <Screen width="wide" deskHelp>
      <div className="flex flex-col gap-4 pt-2 xl:gap-10">
        {/* My pets is for an account: a guest is sent to create one */}
        <GuestToSignUp />
        <DeskMyPets />
        <MyPets />
      </div>
    </Screen>
  )
}
