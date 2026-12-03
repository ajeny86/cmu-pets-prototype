import type { Metadata } from "next"

import { SignIn } from "@/components/buddy/sign-in"
import { Screen } from "@/components/buddy/screen"

export const metadata: Metadata = { title: "Sign in" }

/* Sign in for an existing user (spec: Header — Sign in): email and password, or Google. No server yet: nothing leaves this device. */
export default function SignInPage() {
  return (
    <Screen width="wide">
      <SignIn />
    </Screen>
  )
}
