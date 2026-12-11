import { Button as ButtonPrimitive } from "@base-ui/react/button"
import { cva, type VariantProps } from "class-variance-authority"
import { cn } from "@/lib/utils"
import { GLASS_GREEN, GLASS_PRIMARY } from "@/components/ui/glass"

const plainVariants = cva(
  "group/button inline-flex shrink-0 items-center justify-center rounded-full border border-transparent bg-clip-padding text-[15px] font-semibold whitespace-nowrap transition-all outline-none select-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 active:not-aria-[haspopup]:translate-y-px disabled:pointer-events-none disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-[3px] aria-invalid:ring-destructive/20 dark:aria-invalid:border-destructive/50 dark:aria-invalid:ring-destructive/40 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
  {
    variants: {
      variant: {
        // Pill button · navy (Figma: "Navy 48 h")
        // computer (Figma Desktop / Interactive / Upload photo): 14 px corners, flat; hover lighter blue with a rim
        default:
          `bg-primary text-primary-foreground shadow-btn hover:bg-primary-hover xl:rounded-[14px] xl:font-bold`,
        // Pill button · white (Figma: "white 44 h")
        outline:
          "border-0 bg-white/85 text-navy shadow-[0_4px_12px_rgb(16_40_139/0.07)] hover:bg-white aria-expanded:bg-white aria-pressed:bg-tint xl:rounded-[14px] xl:bg-white xl:font-bold xl:shadow-[inset_0_0_0_1px_var(--d-line)] xl:hover:bg-[#ddd0f8] xl:hover:shadow-[inset_0_0_0_1.5px_#9162ce,0_3px_5px_rgb(117_81_189/0.15)]",
        green:
          `bg-green text-white shadow-[0_6px_8px_rgb(0_89_77/0.12)] hover:bg-[#049a3f] xl:rounded-[14px] xl:font-bold`,
        // AI actions: the pink accent is reserved for Clue
        ai: "bg-pink text-white shadow-[0_8px_18px_rgb(243_124_255/0.45)] hover:brightness-105 xl:rounded-[14px] xl:font-bold",
        secondary:
          "bg-secondary text-secondary-foreground hover:bg-tint-2 aria-expanded:bg-secondary xl:rounded-[14px] xl:bg-[#e7deff] xl:font-bold xl:hover:bg-d-hover xl:hover:shadow-[inset_0_0_0_1.5px_var(--d-hover-line),0_5px_8px_rgb(117_81_189/0.2)]",
        ghost:
          "hover:bg-tint hover:text-navy aria-expanded:bg-tint aria-expanded:text-navy",
        destructive:
          "bg-destructive/10 text-destructive hover:bg-destructive/20 focus-visible:border-destructive/40 focus-visible:ring-destructive/20",
        link: "text-primary underline-offset-4 hover:underline",
      },
      size: {
        default:
          "h-12 gap-2 px-[22px] has-data-[icon=inline-end]:pr-5 has-data-[icon=inline-start]:pl-5",
        xs: "h-7 gap-1 px-2.5 text-xs has-data-[icon=inline-end]:pr-2 has-data-[icon=inline-start]:pl-2 [&_svg:not([class*='size-'])]:size-3",
        sm: "h-9 gap-1.5 px-3.5 text-[13px] has-data-[icon=inline-end]:pr-3 has-data-[icon=inline-start]:pl-3",
        lg: "h-14 gap-2 px-6 text-base",
        icon: "size-12 [&_svg:not([class*='size-'])]:size-5",
        "icon-xs": "size-6 [&_svg:not([class*='size-'])]:size-3",
        "icon-sm": "size-10",
        "icon-lg": "size-14 [&_svg:not([class*='size-'])]:size-6",
      },
    },
    compoundVariants: [
      // white pills sit at 44 h, navy at 48 h
      { variant: "outline", size: "default", className: "h-11 px-[18px]" },
    ],
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
)

type ButtonVariantProps = Parameters<typeof plainVariants>[0]

/** Computer: the navy and green buttons are glass (GLASS_PRIMARY / GLASS_GREEN). A button whose own classes give it
    another background on a computer (Clue's chat actions, the round Send, the white-glass secondary…) keeps that one:
    the glass gradient would otherwise paint over it. */
function buttonVariants(opts: ButtonVariantProps = {}) {
  const variant = opts?.variant ?? "default"
  const own = /(^|\s)xl:(hover:)?bg-/.test(String(opts?.className ?? ""))
  const glass = own ? "" : variant === "default" ? GLASS_PRIMARY : variant === "green" ? GLASS_GREEN : ""
  return cn(plainVariants(opts), glass)
}

function Button({
  className,
  variant = "default",
  size = "default",
  ...props
}: ButtonPrimitive.Props & VariantProps<typeof plainVariants>) {
  return (
    <ButtonPrimitive
      data-slot="button"
      data-variant={variant ?? "default"}
      className={buttonVariants({ variant, size, className: typeof className === "string" ? className : undefined })}
      {...props}
    />
  )
}

export { Button, buttonVariants }
