"use client"

/* The owner's archive: lost searches closed because the pet came home ("Mark as found", Clue's "Yes, do it").
   Kept on this device with the account until the owner deletes one. Shown on My pets (all of them) and on a pet's page
   (that pet's). Phone: white plates in the profile pages' look; tablet and computer: the lilac report tiles. */

import { deleteClosedSearch } from "@/lib/lost-search"
import { useBuddy, useHydrated, type ClosedSearch } from "@/lib/store"
import { cn } from "@/lib/utils"
import { PetPhoto, speciesEmoji } from "@/components/buddy/kit"

const DAY = 86_400_000
const day = (at: number) => new Date(at).toLocaleDateString("en-GB", { day: "numeric", month: "long" })

/** "Lost 2 Dec · Home 11 Dec · 9 days" */
function when(r: ClosedSearch) {
  const days = Math.max(0, Math.round((r.closedAt - r.startedAt) / DAY))
  return [`Lost ${r.lost || day(r.startedAt)}`, `Home ${day(r.closedAt)}`, days ? `${days} ${days === 1 ? "day" : "days"}` : ""]
    .filter(Boolean)
    .join(" · ")
}

export function ClosedSearches({ petId, className }: { petId?: string; className?: string }) {
  const s = useBuddy()
  const ready = useHydrated()
  if (!ready || !s.profile) return null
  const list = (s.closedSearches ?? []).filter((r) => !petId || r.petId === petId)
  if (!list.length) return null
  return (
    <section className={cn("flex flex-col gap-3 xl:gap-5", className)} aria-labelledby="archive-title">
      <div className="flex flex-col gap-1">
        <h2
          id="archive-title"
          className="text-section max-md:text-[18px] max-md:font-semibold max-md:tracking-[-0.44px] max-md:text-[#050133] xl:text-[26px] xl:leading-[36px] xl:font-bold xl:text-[#10288b]"
        >
          Archive
        </h2>
        <p className="text-[13.5px] leading-5 text-[#514b7a] xl:text-[16px] xl:leading-6">
          Lost reports you closed when your pet came home. Only you see them.
        </p>
      </div>
      <ul className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:gap-4">
        {list.map((r) => (
          <li
            key={r.id}
            className="flex items-center gap-3 rounded-[18px] bg-white p-4 shadow-[0_10px_14px_rgb(16_40_139/0.1)] md:rounded-[20px] md:bg-[#f8f5fe] md:shadow-none xl:gap-4"
          >
            <PetPhoto src={r.photo} emoji={speciesEmoji(r.species)} size={64} className="shrink-0 rounded-[14px]" />
            <span className="flex min-w-0 flex-1 flex-col gap-1">
              <span className="self-start rounded-full bg-[#e5daf8] px-2.5 py-0.5 text-[12px] font-semibold text-[#0b1d66]">Back home</span>
              <b className="truncate text-[16px] leading-6 font-bold text-[#101036] xl:text-[18px] xl:text-[#10288b]">{r.pet}</b>
              <span className="text-[13px] leading-[18px] text-[#514b7a] xl:text-[14px] xl:leading-5">
                {[when(r), r.city].filter(Boolean).join(" · ")}
              </span>
            </span>
            <button
              type="button"
              className="shrink-0 cursor-pointer self-end text-[13px] font-semibold text-[#6b637f] underline underline-offset-4 hover:text-[#7556c8]"
              onClick={() => confirm(`Delete ${r.pet}’s closed report from your archive? This can’t be undone.`) && deleteClosedSearch(r.id)}
            >
              Delete
            </button>
          </li>
        ))}
      </ul>
    </section>
  )
}
