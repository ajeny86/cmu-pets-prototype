"use client"

import Link from "next/link"
import { useRouter } from "next/navigation"
import { useState } from "react"

import { markReportChosen } from "@/lib/drafts"
import { backPath, REPORT_PATH } from "@/lib/guide"
import {
  TEST_OWNER,
  TEST_PET,
  TEST_PET_PIP,
  signInTestAccount,
} from "@/lib/pet-status"
import { signUp, useBuddy, useHydrated } from "@/lib/store"
import { toast } from "@/lib/toast"
import { Clue } from "@/components/buddy/clue"
import { ClueWelcome, deskBtn, glassForm } from "@/components/buddy/desktop"
import { AiNote } from "@/components/buddy/kit"
import { BackLink, PageTitle } from "@/components/buddy/page-title"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { cn } from "@/lib/utils"

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/

/** Phone and tablet (Figma M · 05): 14 px semibold navy labels; 44 px fields with 14 px corners and a lilac rim.
    The computer keeps its own (the xl classes of Label and Input). */
const LABEL = "text-[14px] font-semibold text-[#0b1d66]"
const FIELD = "rounded-[14px] border-[#dfd9fc] placeholder:text-[#6b637f]"

const WELCOME =
  "Welcome back. Your pets, reports and drafts are kept in your account."

/** Test account for trying the app quickly: the test owner Alex Demo with Max. Not a secret — there is no server. */
const TEST = { email: TEST_OWNER.email, password: "1" }

/** "maria.silva@…" → "Maria": a first name for the demo account until the profile has one. */
const nameFrom = (email: string) => {
  const w =
    email
      .split("@")[0]
      .split(/[._\-+0-9]/)
      .find(Boolean) ?? "Member"
  return w[0].toUpperCase() + w.slice(1).toLowerCase()
}

/** The Google "G", as Google asks it to be shown on a sign-in button. */
function GoogleG() {
  return (
    <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true">
      <path
        fill="#EA4335"
        d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
      />
      <path
        fill="#4285F4"
        d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
      />
      <path
        fill="#FBBC05"
        d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
      />
      <path
        fill="#34A853"
        d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
      />
    </svg>
  )
}

/**
 * Sign in (spec: Header — Sign in): email and password, or Google.
 * There is no server yet (decided 2026-12-02), so nothing is checked or sent: email sign-in opens the account on
 * this device, and Google says plainly that it comes with the server instead of pretending to work.
 */
export function SignIn() {
  const s = useBuddy()
  const router = useRouter()
  const hydrated = useHydrated()
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [show, setShow] = useState(false)
  const [tried, setTried] = useState(false)
  const [google, setGoogle] = useState(false)

  if (hydrated && s.profile)
    return (
      <div className="flex flex-col gap-4 pt-2">
        <BackLink href="/">Home</BackLink>
        <AiNote title="✓  You’re signed in">
          Signed in as {s.profile.name}.{" "}
          <Link href="/profile" className="underline">
            Open your profile
          </Link>
        </AiNote>
      </div>
    )

  const emailOk = EMAIL.test(email.trim())
  const ready = emailOk && password.length > 0
  const enter = (name: string, mail: string) => {
    if (mail === TEST.email) signInTestAccount()
    else signUp({ name, email: mail, phone: "", city: "Lisbon" }, false)
    toast(`Welcome back, ${mail === TEST.email ? TEST_OWNER.name : name}`)
    const next = backPath("/")
    if (next.startsWith(REPORT_PATH)) markReportChosen() // back to the report they were on: no "continue or new?"
    router.push(next)
  }

  // computer (≥ 1280 px): Desktop · redis D · 05 (Figma 1243:1773) — the title and Clue saying welcome on the left,
  // the glass form on the right; with Clue's column open, the title and the form in one column in the middle of the page
  return (
    <div className="flex flex-1 flex-col gap-4 pt-2 xl:pt-0">
      {/* phone: Figma M · 05 · Sign in (1980:8708) — no back link, no Clue; the tab bar is the way back */}
      <BackLink href="/" className="hidden md:block">
        Home
      </BackLink>
      <div className="flex flex-1 flex-col gap-4 md:grid md:flex-none md:grid-cols-2 md:gap-8 xl:mt-[46px] xl:grid-cols-[560px_580px] xl:justify-between xl:gap-0 xl:[body:has([data-clue-column=split])_&]:grid-cols-[minmax(0,580px)] xl:[body:has([data-clue-column=split])_&]:justify-center xl:[body:has([data-clue-column=split])_&]:gap-8">
        <div className="flex flex-col gap-3 xl:gap-0">
          <div className="flex flex-col gap-1 md:hidden">
            <h1 className="text-[18px] leading-[35px] font-semibold text-[#050133]">
              Sign in
            </h1>
            <p className="text-[14px] leading-[19px] text-[#514b7a]">
              {WELCOME}
            </p>
          </div>
          <div className="hidden flex-col gap-3 md:flex xl:hidden">
            <Clue state="hello" width={120} />
            <PageTitle title="Sign in">{WELCOME}</PageTitle>
          </div>
          <h1 className="hidden text-[52px] leading-[66px] font-bold tracking-[-1.27px] text-navy xl:block">
            Sign in
          </h1>
          {/* computer: the words of Figma D · 05 */}
          <ClueWelcome className="mt-[15px] hidden xl:block">
            Welcome back.
            <br />
            Let’s pick up where you left off.
          </ClueWelcome>
        </div>

        <div className="flex flex-1 flex-col gap-4 xl:gap-0">
          <form
            className={cn(
              "flex flex-col gap-3 rounded-[18px] bg-white p-4 shadow-[0_10px_14px_rgb(16_40_139/0.1)] md:p-6 xl:gap-0",
              glassForm
            )}
            noValidate
            onSubmit={(e) => {
              e.preventDefault()
              setTried(true)
              if (!ready) return
              const mail = email.trim().toLowerCase()
              // the test account comes with Max, so "Mark as lost" can be tried straight away
              enter(nameFrom(mail), mail)
            }}
          >
            <div className="flex flex-col gap-1.5 xl:gap-3">
              <Label htmlFor="si-email" className={LABEL}>
                Email
              </Label>
              <Input
                id="si-email"
                type="email"
                autoComplete="email"
                inputMode="email"
                placeholder="name@example.com"
                value={email}
                aria-invalid={tried && !emailOk}
                className={FIELD}
                onChange={(e) => setEmail(e.target.value)}
              />
              {tried && !emailOk && (
                <span className="text-xs font-semibold text-destructive">
                  Enter an email like name@example.com
                </span>
              )}
            </div>

            <div className="flex flex-col gap-1.5 xl:mt-[26px] xl:gap-3">
              <Label htmlFor="si-password" className={LABEL}>
                Password
              </Label>
              <div className="relative">
                <Input
                  id="si-password"
                  type={show ? "text" : "password"}
                  autoComplete="current-password"
                  placeholder="Your password"
                  value={password}
                  aria-invalid={tried && !password}
                  className={cn(FIELD, "pr-16")}
                  onChange={(e) => setPassword(e.target.value)}
                />
                <button
                  type="button"
                  onClick={() => setShow((v) => !v)}
                  aria-pressed={show}
                  aria-label={show ? "Hide password" : "Show password"}
                  className="absolute inset-y-0 right-3 my-auto h-8 rounded-full px-2 text-[13px] font-semibold text-navy hover:bg-tint xl:right-[7px] xl:rounded-[16px] xl:font-bold xl:text-d-secondary xl:hover:bg-d-glass"
                >
                  {show ? "Hide" : "Show"}
                </button>
              </div>
              {tried && !password && (
                <span className="text-xs font-semibold text-destructive">
                  Enter your password
                </span>
              )}
            </div>

            <Button
              type="submit"
              className="mt-1 max-xl:rounded-[14px] max-xl:bg-[#0b1d66] max-xl:text-[15px] max-xl:font-semibold max-xl:shadow-[0_6px_7px_rgb(16_40_139/0.3)] xl:mt-6 xl:h-[52px] xl:text-[16px]"
            >
              Sign in
            </Button>

            <div
              className="flex items-center gap-3 text-xs font-semibold text-[#514b7a] xl:my-[11px] xl:gap-[26px] xl:font-bold xl:text-d-secondary"
              aria-hidden="true"
            >
              <span className="h-px flex-1 bg-[#dfe3f0] xl:bg-border" />
              or
              <span className="h-px flex-1 bg-[#dfe3f0] xl:bg-border" />
            </div>

            <Button
              type="button"
              variant="secondary"
              onClick={() => setGoogle(true)}
              aria-describedby={google ? "si-google-note" : undefined}
              // computer (Figma D · 05, 1692:3381): the design system's secondary glass button, 48 high, navy label, no logo
              className={cn(
                deskBtn.secondary,
                "max-xl:rounded-[24px] max-xl:bg-[#e7dffa] max-xl:text-[15px] max-xl:font-semibold max-xl:text-[#0b1d66] max-xl:shadow-none xl:h-12 xl:w-full"
              )}
            >
              <span className="contents xl:hidden">
                <GoogleG />
              </span>
              Continue with Google
            </Button>
            {google && (
              <p
                id="si-google-note"
                role="status"
                className="text-xs text-muted-foreground xl:mt-3 xl:text-[13px] xl:text-d-secondary"
              >
                Google sign-in needs the buddy server, which isn’t ready yet.
                For now, sign in with your email.
              </p>
            )}
          </form>

          <div className="mt-auto flex flex-col gap-4 pt-8 md:contents">
            <p className="text-[14px] text-[#0b1d66] md:text-sm xl:mt-7 xl:text-[15px] xl:text-d-title">
              New to buddy?{" "}
              <Link
                href="/signup"
                className="font-bold text-navy underline xl:ml-1.5 xl:text-[17px]"
                // keep "?next=…", so a new account also comes back to the page that sent them
                onClick={(e) => {
                  e.preventDefault()
                  router.push(`/signup${window.location.search}`)
                }}
              >
                Create account
              </Link>
            </p>
            {/* computer (Figma D · 05): "Demo account · 1@1.com / 1", and Fill it in at the right */}
            <p className="text-xs text-[#514b7a] xl:mt-8 xl:flex xl:items-center xl:justify-between xl:text-[13px] xl:leading-[22px] xl:text-d-secondary">
              <span className="xl:hidden">
                Test account:{" "}
                <span className="font-semibold text-navy">{TEST.email}</span>,
                password{" "}
                <span className="font-semibold text-navy">{TEST.password}</span>{" "}
                — {TEST_OWNER.name} with {TEST_PET.name}, a{" "}
                {TEST_PET.breed.toLowerCase()}, and {TEST_PET_PIP.name}, a{" "}
                {TEST_PET_PIP.breed.toLowerCase()}.{" "}
              </span>
              <span className="hidden xl:inline">
                Demo account · {TEST.email} / {TEST.password}
              </span>
              <button
                type="button"
                // computer: the tertiary compact underlined action (Figma: Desktop / Buttons / Label · Compact underlined)
                className="font-semibold text-navy underline xl:mr-[100px] xl:leading-[18px] xl:font-bold xl:underline-offset-2 xl:hover:text-[#7046dc]"
                onClick={() => {
                  setEmail(TEST.email)
                  setPassword(TEST.password)
                  setTried(false)
                }}
              >
                Fill it in
              </button>
            </p>
            <p className="text-xs text-[#514b7a] xl:hidden">
              Demo: there is no server yet, so the password isn’t checked and
              nothing leaves this device.
            </p>
          </div>
        </div>
      </div>
    </div>
  )
}
