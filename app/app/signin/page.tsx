import type { Metadata } from "next"

import { SignIn } from "@/components/buddy/sign-in"
import { Screen } from "@/components/buddy/screen"

export const metadata: Metadata = { title: "Sign in" }

/* Sign in for an existing user (spec: Header — Sign in). Demo: no password, nothing leaves this device. */
export default function SignInPage() {
  return (
    <Screen>
      <SignIn />
    </Screen>
  )
}
