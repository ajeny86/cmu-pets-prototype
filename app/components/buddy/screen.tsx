import { cn } from "@/lib/utils"
import { AppHeader } from "@/components/buddy/app-header"
import { DeskClueHelp } from "@/components/buddy/ai"
import { ModeToggle } from "@/components/buddy/phone-mode"
import { TabBar } from "@/components/buddy/tab-bar"
import { TopNav } from "@/components/buddy/top-nav"

/**
 * Responsive page shell.
 * - Phone (< 768 px): the Figma layout — the whole width, 20 px from the edges (as the Figma phone screens, on a
 *   wider phone too), buddy header, bottom tab bar.
 * - Tablet / desktop (≥ 768 px): top navigation, wider content; `aside` becomes a second column.
 */
export function Screen({
  children,
  aside,
  className,
  tabBar = true,
  width = "narrow",
  deskHelp = false,
}: {
  children: React.ReactNode
  /** Second column on desktop (map, summary…); stacks under the content on phones. */
  aside?: React.ReactNode
  className?: string
  tabBar?: boolean
  /** narrow: forms and flows · wide: grids and lists */
  width?: "narrow" | "wide"
  /** computer: AI-Clue's fixed help launcher in the bottom right corner (pages without a large AI-Clue dialogue) */
  deskHelp?: boolean
}) {
  const main = (
    <main
      className={cn(
        "relative mx-auto flex min-h-svh w-full flex-col md:min-h-[calc(100svh-64px)] md:max-w-none md:px-8 md:pt-8 md:pb-16 xl:pt-10",
        "xl:px-[100px]",
        tabBar && "pb-[calc(120px+env(safe-area-inset-bottom))]"
        // (deskHelp: the small floating AI-Clue is gone on the computer — nothing to make room for)
      )}
    >
      <AppHeader className="md:hidden" />
      {/* phone: AI Mode or Classic Mode, on every page (Figma 1964:13924) */}
      <ModeToggle className="mx-5 mt-2 mb-1 md:hidden" />
      <div
        className={cn(
          "mx-auto flex w-full flex-1 flex-col px-5 md:px-0",
          aside
            ? "md:grid md:max-w-[1100px] md:grid-cols-[minmax(0,1fr)_minmax(300px,420px)] md:items-start md:gap-8 xl:max-w-[1240px]"
            : width === "wide"
              ? "md:max-w-[1100px] xl:max-w-[1240px]"
              : "md:max-w-[680px]",
          className
        )}
      >
        {aside ? (
          <>
            <div className="flex min-w-0 flex-col">{children}</div>
            <aside className="mt-6 flex min-w-0 flex-col gap-4 md:sticky md:top-24 md:mt-0">
              {aside}
            </aside>
          </>
        ) : (
          children
        )}
      </div>
      {tabBar && <TabBar className="md:hidden" />}
      {deskHelp && <DeskClueHelp />}
    </main>
  )
  return (
    // phone: a white page (Figma phone screens 1984:34004, 1981:28700); tablet: the soft gradient; computer: white
    <div className="min-h-svh max-md:bg-white md:bg-[#eef1f9] md:bg-(image:--page-grad) xl:bg-white xl:bg-none">
      <TopNav />
      {main}
    </div>
  )
}

/** White rounded panel used on desktop to group content (and as a card on phones). */
export function Panel({
  className,
  ...props
}: React.ComponentProps<"section">) {
  return (
    <section
      className={cn(
        "rounded-card bg-frost p-4 shadow-soft md:bg-white md:p-6",
        className
      )}
      {...props}
    />
  )
}
