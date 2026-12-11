"use client"

/* The report's photo clearly shows another animal or breed than the report says (a dachshund on a Labrador's
   report): the photo isn't taken as it is. One question, wherever it happened — the report, its editor, the search
   workspace, a photo or a word changed: keep what the report says (the photo goes), or fill the report in from
   the photo. Matching goes by the report, so the two must agree. */

import { Button } from "@/components/ui/button"
import { deskDialog } from "@/components/buddy/desktop"
import { phoneDialog } from "@/components/buddy/lost-search"
import { setDraft } from "@/components/buddy/lost-report"
import { usePhotoBusy } from "@/lib/photo-busy"
import { dropPhoto, fillFromPhoto, photoClash } from "@/lib/report/photo-clash"
import { useBuddy } from "@/lib/store"
import { toast } from "@/lib/toast"
import { cn } from "@/lib/utils"

const a = (w: string) => (/^[aeiou]/i.test(w) ? `an ${w}` : `a ${w}`)

export function PhotoClashDialog() {
  const d = useBuddy().draft
  const busy = usePhotoBusy()
  const c = photoClash(d)
  if (!c || busy) return null
  const card = c.k === "species" ? c.card.toLowerCase() : c.card
  const photo = c.k === "species" ? c.photo.toLowerCase() : c.photo
  return (
    <div
      className={cn("fixed inset-0 z-[950] grid place-items-center bg-navy/30 p-5", deskDialog.overlay)}
      role="dialog"
      aria-modal="true"
      aria-labelledby="photo-clash-title"
      aria-describedby="photo-clash-text"
    >
      <div
        className={cn(
          "flex w-full max-w-[420px] flex-col gap-3 rounded-[24px] bg-white p-5 shadow-[0_20px_50px_rgb(16_40_139/0.25)]",
          phoneDialog.card,
          deskDialog.card
        )}
      >
        <div className={cn("flex items-center gap-3", deskDialog.head)}>
          {d.lostPhoto && (
            // eslint-disable-next-line @next/next/no-img-element -- the owner's own photo (a data URL)
            <img src={d.lostPhoto} alt="" className="size-16 shrink-0 rounded-[12px] object-cover" />
          )}
          <h2 id="photo-clash-title" className={cn("text-[18px] font-extrabold", phoneDialog.title, deskDialog.title)}>
            This photo shows {a(photo)}
          </h2>
        </div>
        <p id="photo-clash-text" className={cn("text-sm text-muted-foreground", phoneDialog.text, deskDialog.text)}>
          Your report says {a(card)}. Matches are found by what the report says, so the photo and the report have to
          show the same pet.
        </p>
        <div className={cn("flex flex-wrap justify-end gap-2", phoneDialog.row, deskDialog.row)}>
          <Button
            variant="outline"
            className={cn(phoneDialog.secondary, deskDialog.btn, deskDialog.white)}
            onClick={() => {
              setDraft(dropPhoto)
              toast(`Kept ${a(card)} — this photo isn’t used`)
            }}
          >
            Keep {a(card)}
          </Button>
          <Button
            className={cn(phoneDialog.primary, deskDialog.btn)}
            onClick={() => {
              setDraft(fillFromPhoto)
              toast(`Changed to ${a(photo)} — please check the details`)
            }}
          >
            Change to {a(photo)}
          </Button>
        </div>
      </div>
    </div>
  )
}
