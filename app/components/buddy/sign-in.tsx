"use client"

import Link from "next/link"
import { useRouter } from "next/navigation"

import { signUp } from "@/lib/store"
import { toast } from "@/lib/toast"
import { BackLink, PageTitle } from "@/components/buddy/page-title"
import { Button } from "@/components/ui/button"

/** Demo sign-in: signs in to the demo account. It doesn't fill in any open report — that only happens when the user asks. */
export function SignIn() {
  const router = useRouter()
  return (
    <div className="flex flex-col gap-4 pt-2">
      <BackLink href="/">Home</BackLink>
      <PageTitle title="Sign in">Welcome back. Your pets, reports and drafts are kept in your account.</PageTitle>
      <Button
        className="self-start"
        onClick={() => {
          signUp({ name: "Demo member", email: "member@example.com", phone: "+351 900 000 000", city: "Lisbon" })
          toast("Signed in")
          router.push("/")
        }}
      >
        Sign in to the demo account
      </Button>
      <p className="text-xs text-muted-foreground">Demo: sign-in is simulated on this device, no password is asked.</p>
      <p className="text-sm">
        New to buddy?{" "}
        <Link href="/signup" className="font-bold text-navy underline">
          Create account
        </Link>
      </p>
    </div>
  )
}
