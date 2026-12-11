"use client"

import Link from "next/link"
import { useRouter, useSearchParams } from "next/navigation"
import { useEffect, useRef, useState } from "react"
import { TriangleAlert, X } from "lucide-react"

import { cn } from "@/lib/utils"
import { useBuddy, useHydrated } from "@/lib/store"
import { messageFinder, setNotMine, setSaved } from "@/lib/report-choices"
import { toast } from "@/lib/toast"
import { buttonVariants } from "@/components/ui/button"
import { ContactForm } from "@/components/buddy/lost-search"
import {
  BookmarkIcon,
  DESK_BOOKMARK,
  deskBtn,
} from "@/components/buddy/desktop"

/** Computer, a found or spotted report (Figma D · 04): "Is this your pet?", then what the owner can do — write to the
    finder (the message form opens right here), or put it away ("Not my pet": after "Are you sure?" it moves to their archive and
    leaves the reports list). Kept on this device only. */
export function ReportActions({
  id,
  status,
  species,
}: {
  id: string
  status: "found" | "sighted"
  species: string
}) {
  const s = useBuddy()
  const ready = useHydrated()
  const router = useRouter()
  const ask = useRef<HTMLDialogElement>(null)
  const askTitle = useRef<HTMLHeadingElement>(null)
  const archived = ready && s.archivedReports.includes(id)
  const sent = ready && !!s.reportMessages?.some((m) => m.id === id)
  // the message form, opened by "Contact the finder" (or by Clue); each press brings it into view again
  const [contact, setContact] = useState(false)
  const [scroll, setScroll] = useState(0)
  // a press while it is open brings it into view again (what's typed stays)
  useEffect(() => {
    if (scroll > 1)
      document
        .getElementById("contact")
        ?.scrollIntoView({ behavior: "smooth", block: "start" })
  }, [scroll])
  const who = status === "sighted" ? "person who saw" : "person who found"

  // the report's archive and the owner's search change together (lib/report-choices)
  const archive = (on: boolean) => setNotMine(id, on)

  return (
    <div className="flex flex-col max-xl:mt-2 xl:mt-14">
      <h2 className="text-[20px] leading-[28px] font-bold text-d-title max-xl:text-[18px] max-xl:leading-[26px]">
        Is this your pet?
      </h2>
      <p className="mt-3 text-[17px] leading-[26px] text-d-secondary max-xl:mt-1 max-xl:text-[15px] max-xl:leading-[22px]">
        Get in touch with the {who} this {species}.
      </p>
      <p className="mt-2 text-[13px] leading-5 text-d-secondary max-xl:mt-1">
        Message securely through Buddy. Your personal details stay private.
      </p>

      {archived ? (
        // put away: say so, and the way back
        <p className="mt-8 text-[15px] leading-6 text-d-secondary">
          You marked this as not your pet — it’s in your archive.{" "}
          <button
            type="button"
            onClick={() => archive(false)}
            className="cursor-pointer font-bold text-[#10288b] underline underline-offset-4"
          >
            Move it back
          </button>
        </p>
      ) : (
        <div className="mt-8 flex flex-wrap items-center gap-3 max-xl:mt-4 max-xl:flex-col max-xl:items-stretch max-xl:gap-1">
          {/* opens the message form right here; data-clue-action: Clue opens it too ("contact the finder") and asks for
              the name and email it still needs */}
          {!sent && (
            <button
              type="button"
              data-clue-action="contact-form"
              aria-expanded={contact}
              aria-controls="contact"
              onClick={() => {
                setContact(true)
                setScroll((n) => n + 1)
              }}
              className={cn(buttonVariants(), deskBtn.primary, "xl:px-7")}
            >
              Contact the{" "}
              {status === "sighted" ? "person who saw it" : "finder"}
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              ask.current?.showModal()
              askTitle.current?.focus()
            }}
            className={cn(
              deskBtn.tertiary,
              // phone and tablet: the secondary button — the computer's white glass, as the search workspace's
              "max-xl:mt-2 max-xl:inline-flex max-xl:h-12 max-xl:cursor-pointer max-xl:items-center max-xl:justify-center max-xl:rounded-full max-xl:border max-xl:border-[rgb(148_140_170/0.35)] max-xl:bg-[linear-gradient(180deg,rgb(255_255_255/0.78),rgb(234_232_241/0.7))] max-xl:text-[15px] max-xl:font-bold max-xl:text-[#10288b] max-xl:shadow-[0_2px_8px_rgb(81_75_122/0.1),inset_0_1px_0_rgb(255_255_255/0.7)] max-xl:backdrop-blur-[12px] max-xl:active:bg-[linear-gradient(180deg,rgb(140_110_216/0.9),rgb(117_86_200/0.94))] max-xl:active:text-white"
            )}
          >
            Not my pet
          </button>
        </div>
      )}

      {!archived && sent && (
        // written already: said once, under the actions (the message stays on this device — no server yet)
        <p className="mt-6 text-[15px] leading-6 text-d-secondary max-xl:mt-4">
          You’ve written to the{" "}
          {status === "sighted" ? "person who saw it" : "finder"} — we’ll let
          you know when they reply.
        </p>
      )}
      {!archived && !sent && contact && (
        <div className="mt-8 max-xl:mt-5">
          <ContactForm
            bare
            kind={status === "sighted" ? "spotted" : "found"}
            send={(msg) => messageFinder(id, msg)}
            scroll={scroll > 0}
            onSent={() => setContact(false)}
            onCancel={() => setContact(false)}
          />
        </div>
      )}

      {/* "Not your pet?" before the report goes to the archive — the design system's confirmation (Desktop / Search /
          Close search confirmation: 560 wide, lilac-white glass, 26 px title, two equal buttons) in its alert form
          (Desktop / Shared / Alert confirmation): a red-lilac warning sign (color/destructive #b02fc0) in place of Clue,
          "Cancel" and the alarm glass button */}
      <dialog
        ref={ask}
        aria-labelledby={`not-mine-${id}`}
        aria-describedby={`not-mine-text-${id}`}
        className="m-auto w-[560px] max-w-[calc(100vw-48px)] rounded-[24px] border border-white/80 bg-[linear-gradient(135deg,#ffffff_30%,#f4eefc)] p-0 text-d-ink shadow-[0_24px_60px_rgb(40_40_120/0.22)] backdrop:bg-[rgb(77_92_170/0.4)] backdrop:backdrop-blur-[2px]"
      >
        <div className="px-10 py-8 max-xl:px-6 max-xl:py-6">
          <div className="flex items-center gap-4">
            <span
              className="grid size-14 shrink-0 place-items-center rounded-full bg-[#f8e6fb] text-[#b02fc0]"
              aria-hidden
            >
              <TriangleAlert className="size-7" strokeWidth={2} />
            </span>
            {/* focus starts on the title, not on a button (no focus ring on Cancel when it opens) */}
            <h2
              id={`not-mine-${id}`}
              ref={askTitle}
              tabIndex={-1}
              className="text-[26px] leading-[34px] font-bold text-d-title outline-none max-xl:text-[22px] max-xl:leading-[28px]"
            >
              Not your pet?
            </h2>
            {/* close, as Clue's column closes: a quiet × in the top right corner, in the title's row (not
                absolutely placed: Safari once drew it over the warning sign) */}
            <button
              type="button"
              aria-label="Close"
              onClick={() => ask.current?.close()}
              className="-mt-4 -mr-6 ml-auto grid size-9 shrink-0 cursor-pointer place-items-center self-start rounded-full text-d-secondary transition-colors hover:bg-[#f2edfa] hover:text-d-ink focus-visible:outline-2 focus-visible:outline-[#8052c1]"
            >
              <X size={20} strokeWidth={2} aria-hidden />
            </button>
          </div>
          <p
            id={`not-mine-text-${id}`}
            className="mt-5 text-[17px] leading-[26px] text-d-secondary max-xl:text-[15px] max-xl:leading-[22px]"
          >
            This {species} will move to your archive and leave the reports list.
            You can move it back later.
          </p>
          <form method="dialog" className="mt-6 grid grid-cols-2 gap-4">
            <button
              type="submit"
              className={cn(
                buttonVariants({ variant: "outline" }),
                deskBtn.secondary,
                "w-full"
              )}
            >
              Cancel
            </button>
            <button
              type="button"
              className={cn(
                buttonVariants({ variant: "outline" }),
                "max-xl:text-[#b02fc0]",
                deskBtn.destructive,
                "w-full"
              )}
              onClick={() => {
                archive(true)
                ask.current?.close()
                toast("Moved to your archive", {
                  label: "Undo",
                  run: () => archive(false),
                })
                router.push("/lost-found/reports")
              }}
            >
              Yes, archive it
            </button>
          </form>
        </div>
      </dialog>
    </div>
  )
}

/** The reports list: reports the person put away ("Not my pet") leave it; `?archived=1` shows only those. */
export function ArchivedAware({
  id,
  children,
}: {
  id: string
  children: React.ReactNode
}) {
  const s = useBuddy()
  const ready = useHydrated()
  const onlyArchived = useSearchParams().get("archived") === "1"
  const archived = ready && s.archivedReports.includes(id)
  return archived === onlyArchived ? <>{children}</> : null
}

/** The count over the list — of the reports showing (the archived ones left it) — and the way to the archive. */
export function ReportsCount({ ids }: { ids: string[] }) {
  const s = useBuddy()
  const ready = useHydrated()
  const onlyArchived = useSearchParams().get("archived") === "1"
  const put = ready
    ? ids.filter((id) => s.archivedReports.includes(id)).length
    : 0
  const n = onlyArchived ? put : ids.length - put
  return (
    <>
      {n} {onlyArchived ? "in your archive" : n === 1 ? "report" : "reports"}
      {onlyArchived ? (
        <>
          {" · "}
          <Link
            href="/lost-found/reports"
            className="text-[#10288b] underline underline-offset-4"
          >
            Back to all reports
          </Link>
        </>
      ) : put ? (
        <>
          {" · "}
          <Link
            href="/lost-found/reports?archived=1"
            className="text-[#10288b] underline underline-offset-4"
          >
            {put} in your archive
          </Link>
        </>
      ) : null}
    </>
  )
}

/** Beside a found or spotted report's title (computer, and the phone at the row's end): Save · Bookmark (Figma 1880:12220), the same as on a match —
    a 24 px bookmark in a 40 px round target, filled in navy once saved. Not while the report is in the archive. */
export function ReportSave({ id }: { id: string }) {
  const s = useBuddy()
  const ready = useHydrated()
  const saved = ready && s.savedReports.includes(id)
  if (ready && s.archivedReports.includes(id)) return null
  return (
    <button
      type="button"
      aria-pressed={saved}
      title={saved ? "Saved" : "Save"}
      aria-label={saved ? "Saved — remove from saved" : "Save this report"}
      onClick={() => {
        setSaved(id, !saved)
        toast(
          saved
            ? "Removed from saved"
            : "Saved — you’ll find it in your saved reports"
        )
      }}
      // the phone too: at the end of the title's row, level with its first line
      className={cn(DESK_BOOKMARK, "shrink-0 max-xl:ml-auto max-xl:self-start")}
    >
      <BookmarkIcon filled={saved} />
    </button>
  )
}
