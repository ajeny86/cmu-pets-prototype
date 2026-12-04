import Link from "next/link"
import { cva, type VariantProps } from "class-variance-authority"

import { cn } from "@/lib/utils"
import { ArrowRightIcon } from "@/components/buddy/icons"

const topicTileVariants = cva(
  "flex min-h-[70px] items-center gap-2.5 rounded-[20px] py-[13px] pr-2.5 pl-3 text-left shadow-[0_6px_16px_rgb(16_40_139/0.07),inset_0_1px_0_rgb(255_255_255/0.65)] transition-[transform,box-shadow] duration-150 hover:-translate-y-px hover:shadow-[0_10px_22px_rgb(16_40_139/0.1),inset_0_1px_0_rgb(255_255_255/0.65)] [&>svg]:shrink-0",
  {
    variants: {
      tone: {
        navy: "bg-topic-navy",
        pink: "bg-topic-pink",
        green: "bg-topic-green",
        lilac: "bg-topic-lilac",
      },
    },
    defaultVariants: { tone: "navy" },
  }
)

type TopicTileProps = VariantProps<typeof topicTileVariants> & {
  href: string
  icon: React.ReactNode
  title: string
  subtitle: string
  className?: string
}

/** Tinted tile on Home · "Or explore by topic". */
export function TopicTile({ href, icon, title, subtitle, tone, className }: TopicTileProps) {
  return (
    <Link href={href} className={cn(topicTileVariants({ tone }), className)}>
      {icon}
      <span className="min-w-0">
        <b className="block text-[13.5px] leading-[17px] font-extrabold tracking-[-0.35px] whitespace-nowrap text-navy">
          {title}
        </b>
        <small className="mt-0.5 block text-[11px] leading-[14px] text-sub">{subtitle}</small>
      </span>
    </Link>
  )
}

const topicCardTone = {
  navy: "bg-[linear-gradient(160deg,#dfe6fb_0%,#e9edfc_100%)]",
  pink: "bg-[linear-gradient(160deg,#f8dcfb_0%,#fbeafd_100%)]",
  green: "bg-[linear-gradient(160deg,#d3eedf_0%,#e6f5ec_100%)]",
  lilac: "bg-[linear-gradient(160deg,#e3ddfc_0%,#eeeafd_100%)]",
} as const

/** Topic card on the tablet and desktop Home: big icon, title, a line under it and an arrow; a soft wave of light
    runs along the bottom. */
export function TopicCard({
  href,
  icon,
  title,
  subtitle,
  tone = "navy",
  className,
}: Omit<TopicTileProps, "tone"> & { tone?: keyof typeof topicCardTone }) {
  return (
    <Link
      href={href}
      className={cn(
        "group relative isolate flex min-h-[168px] flex-col overflow-hidden rounded-[28px] p-6 shadow-[0_8px_22px_rgb(16_40_139/0.07),inset_0_1px_0_rgb(255_255_255/0.7)] transition-[transform,box-shadow] duration-150 hover:-translate-y-0.5 hover:shadow-[0_14px_30px_rgb(16_40_139/0.11),inset_0_1px_0_rgb(255_255_255/0.7)] xl:min-h-[236px] xl:p-7",
        "after:absolute after:inset-x-[-20%] after:bottom-[-58%] after:-z-10 after:h-[95%] after:rounded-[50%] after:bg-white/45",
        topicCardTone[tone],
        className
      )}
    >
      <span className="[&>svg]:size-11 xl:[&>svg]:size-[52px]">{icon}</span>
      <b className="mt-3 text-[22px] leading-[26px] font-extrabold tracking-[-0.5px] text-navy xl:mt-4 xl:text-[27px] xl:leading-[31px]">
        {title}
      </b>
      <span className="mt-1 max-w-[80%] text-[15px] leading-[20px] text-sub xl:text-[17px] xl:leading-[23px]">
        {subtitle}
      </span>
      <span
        aria-hidden
        className="absolute right-5 bottom-5 grid size-11 place-items-center rounded-full bg-white text-navy shadow-[0_6px_14px_rgb(16_40_139/0.12)] transition-transform group-hover:translate-x-0.5 xl:right-6 xl:bottom-6 xl:size-[50px]"
      >
        <ArrowRightIcon size={22} />
      </span>
    </Link>
  )
}
