import * as React from "react"
import { Input as InputPrimitive } from "@base-ui/react/input"
import { cn } from "@/lib/utils"

function Input({ className, type, ...props }: React.ComponentProps<"input">) {
  return (
    <InputPrimitive
      type={type}
      data-slot="input"
      className={cn(
        "h-11 w-full min-w-0 rounded-full border border-input bg-white px-4 py-1 text-[15px] text-navy transition-colors outline-none file:inline-flex file:h-7 file:border-0 file:bg-transparent file:text-sm file:font-medium file:text-foreground placeholder:text-periwinkle-2 focus-visible:border-navy focus-visible:ring-[3px] focus-visible:ring-navy/10 disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-[3px] aria-invalid:ring-destructive/20 dark:aria-invalid:border-destructive/50 dark:aria-invalid:ring-destructive/40",
        // computer: Desktop / Interactive / Email field — Default / Hover / Focus
        "xl:h-[52px] xl:rounded-[14px] xl:border-[#ccbde6] xl:bg-white/90 xl:px-4 xl:text-[16px] xl:text-d-title xl:placeholder:text-d-secondary xl:hover:border-[#a574e8] xl:hover:bg-white xl:hover:shadow-[inset_0_0_0_0.5px_#a574e8,0_4px_12px_rgb(117_81_189/0.15)] xl:focus-visible:border-[#7046dc] xl:focus-visible:shadow-[inset_0_0_0_1px_#7046dc,0_0_6px_2px_rgb(167_139_234/0.25)] xl:focus-visible:ring-0",
        className
      )}
      {...props}
    />
  )
}

export { Input }
