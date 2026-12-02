"use client"

import { useRouter, useSearchParams } from "next/navigation"

import { cap, draftHasContent, field } from "@/lib/ai/story"
import { clean, missingDate, ownMarks } from "@/lib/lost-search"
import { toSpecies } from "@/lib/lost-pets/query"
import { currentFound, currentReport, useBuddy } from "@/lib/store"
import { PetPhoto, speciesEmoji } from "@/components/buddy/kit"
import { Button } from "@/components/ui/button"

export function Flyer() {
  const found = useSearchParams().get("type") === "found"
  const s = useBuddy()
  const router = useRouter()
  const r = currentReport(s)
  const f = currentFound(s)
  // the open report is the current one (it's kept in sync with its published copy)
  const d = draftHasContent(s.draft) ? s.draft : (r?.draft ?? s.draft)
  const sp = found ? (f?.reading?.kind || f?.animal.split(/[\s·]/)[0] || "pet").toLowerCase() : (toSpecies(field(d, "species").v || d.species) || "pet")
  const v = (k: Parameters<typeof field>[1]) => clean(field(d, k).v)
  const photo = found ? f?.photo : d.lostPhoto
  const lines = found
    ? [f?.animal, f?.collar && `Collar: ${f.collar}`, f?.notes, f?.spot && `Found near ${f.spot}`, f?.time].filter(Boolean)
    : [
        [v("breed") || clean(d.photoBreed), v("size") && v("size").toLowerCase(), v("colour") && `${v("colour").toLowerCase()} coat`].filter(Boolean).join(", "),
        clean(ownMarks(d)),
        v("collar") && `Collar: ${v("collar")}`,
        [v("lost"), v("city")].some(Boolean) && `Last seen near ${[v("lost"), v("city")].filter(Boolean).join(", ")}`,
        missingDate(d) ? `Missing since ${missingDate(d)}` : v("time"),
      ].filter(Boolean)
  const phone = found ? null : field(d, "contact").v
  const contactName = found ? null : d.search?.contactName
  return (
    <div className="min-h-svh bg-[#eef1f9] p-4 print:bg-white print:p-0">
      <div className="mx-auto flex max-w-[560px] flex-col gap-4">
        <div className="flex gap-2 print:hidden">
          <Button variant="outline" onClick={() => router.back()}>
            ‹ Back
          </Button>
          <Button onClick={() => window.print()}>Print or save as PDF</Button>
        </div>
        {!found && (
          <p className="text-[13px] leading-[18px] text-muted-foreground print:hidden">
            Check the poster before printing. It uses your report as it is now — posters you printed earlier don’t change.
            {d.submitted ? " No QR code: reports are only stored on this device for now, so a link wouldn’t open for other people." : ""}
          </p>
        )}
        <article className="flex flex-col items-center gap-4 rounded-[24px] bg-white p-8 text-center shadow-lift print:shadow-none">
          <h1 className={found ? "text-[54px] leading-none font-black tracking-[-2px] text-navy" : "text-[54px] leading-none font-black tracking-[-2px] text-magenta"}>
            {found ? "FOUND" : "MISSING"} {sp.toUpperCase()}
          </h1>
          {!found && d.pet?.trim() && <p className="text-3xl font-extrabold">{cap(d.pet.trim())}</p>}
          <PetPhoto src={photo} emoji={speciesEmoji(sp)} size={300} className="rounded-[20px]" />
          <ul className="flex flex-col gap-1 text-lg leading-6">
            {lines.map((l) => (
              <li key={String(l)}>{l}</li>
            ))}
          </ul>
          {phone ? (
            <div className="flex flex-col items-center gap-2">
              {contactName && <p className="text-lg font-bold">If you’ve seen {d.pet?.trim() || `this ${sp}`}, please contact {contactName}</p>}
              <p className="rounded-full bg-navy px-6 py-3 text-2xl font-extrabold text-white">Call {phone}</p>
            </div>
          ) : (
            <p className="text-base font-semibold text-muted-foreground">{found ? `Is it yours? Open buddy.app/f/${f?.code ?? "demo"}` : "Seen this pet? Report a sighting on buddy."}</p>
          )}
          <p className="text-xs text-muted-foreground">Made with buddy · demo</p>
        </article>
      </div>
    </div>
  )
}
