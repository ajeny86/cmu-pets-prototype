import type { Metadata, Viewport } from "next"
import { cookies } from "next/headers"
import { Geist_Mono, Google_Sans_Flex, Manrope } from "next/font/google"

import "./globals.css"
import { ClueWorkspace } from "@/components/buddy/clue-workspace"
import { PhoneClue } from "@/components/buddy/phone-mode"
import { IconDefs } from "@/components/buddy/icons"
import { Toaster } from "@/components/buddy/kit"
import { ReportEditorHost } from "@/components/buddy/report-editor"
import { PhotoClashDialog } from "@/components/buddy/photo-clash-dialog"
import { DevFreshCss } from "@/components/dev-fresh-css"
import { ThemeProvider } from "@/components/theme-provider"
import { publicOrigin } from "@/lib/lost-pets/origin"
import { cn } from "@/lib/utils"
import { CLUE_COOKIE, CLUE_GRIP, clueCol, readClueView } from "@/lib/clue-view"

const googleSansFlex = Google_Sans_Flex({
  subsets: ["latin"],
  variable: "--font-sans",
  // next/font has no metrics for this family, so name the fallback ourselves
  adjustFontFallback: false,
  fallback: ["system-ui", "-apple-system", "Segoe UI", "sans-serif"],
})

// the computer (≥ 1280 px) uses Manrope, as in Figma · Desktop · redis; phones and tablets keep Google Sans Flex
const manrope = Manrope({
  subsets: ["latin"],
  variable: "--font-manrope",
})

const fontMono = Geist_Mono({
  subsets: ["latin"],
  variable: "--font-mono",
})

export const metadata: Metadata = {
  // absolute links for page previews (a report's photo)
  metadataBase: new URL(publicOrigin()),
  title: { default: "buddy", template: "%s · buddy" },
  description: "Everything for you and your pet, in one place.",
}

export const viewport: Viewport = {
  themeColor: "#f5f7fd",
}

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  // computer: Clue's column as it was left (hidden, split or expanded, and its width) — a reload opens it the same way
  const clue = readClueView((await cookies()).get(CLUE_COOKIE)?.value)
  return (
    <html
      lang="en"
      suppressHydrationWarning
      // Clue's column as the server knows it (the script keeps it up to date): the header lines up with the page from
      // the first paint, and in Safari too (globals.css)
      data-clue-panel={clue.mode}
      style={
        {
          "--clue-w": `calc(${clueCol(clue.w)} + ${CLUE_GRIP}px)`,
        } as React.CSSProperties
      }
      className={cn(
        "antialiased",
        fontMono.variable,
        "font-sans",
        googleSansFlex.variable,
        manrope.variable
      )}
    >
      <body>
        <IconDefs />
        {/* buddy has no dark mode yet */}
        <ThemeProvider forcedTheme="light">{children}</ThemeProvider>
        {/* computer: AI-Clue's column, open from page to page (the split workspace) */}
        <ClueWorkspace initial={clue} />
        {/* phone: AI Mode — the conversation with Clue across the screen, one from page to page */}
        <PhoneClue />
        {/* the report's photo shows another animal or breed than the report: asks which is right, on any page */}
        <PhotoClashDialog />
        <Toaster />
        <ReportEditorHost />
        {/* local development only: Safari kept an old copy of the stylesheet; this loads the current one */}
        <DevFreshCss />
      </body>
    </html>
  )
}
