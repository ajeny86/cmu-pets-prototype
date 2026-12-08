import * as React from "react"
import { cn } from "@/lib/utils"

function Textarea({ className, ...props }: React.ComponentProps<"textarea">) {
  return (
    <textarea
      data-slot="textarea"
      className={cn(
        "flex field-sizing-content min-h-16 w-full resize-none rounded-[15px] border border-input bg-white px-4 py-3 text-[15px] text-navy transition-colors outline-none placeholder:text-periwinkle-2 focus-visible:border-navy focus-visible:ring-[3px] focus-visible:ring-navy/10 disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-[3px] aria-invalid:ring-destructive/20 dark:aria-invalid:border-destructive/50 dark:aria-invalid:ring-destructive/40",
        "xl:rounded-[14px] xl:border-[#ccbde6] xl:bg-white/90 xl:px-4 xl:text-[16px] xl:text-d-title xl:placeholder:text-d-secondary xl:hover:border-[#a574e8] xl:hover:bg-white xl:hover:shadow-[inset_0_0_0_0.5px_#a574e8,0_4px_12px_rgb(117_81_189/0.15)] xl:focus-visible:border-[#7046dc] xl:focus-visible:shadow-[inset_0_0_0_1px_#7046dc,0_0_6px_2px_rgb(167_139_234/0.25)] xl:focus-visible:ring-0 xl:py-3.5",
        className
      )}
      {...props}
    />
  )
}

export { Textarea }
