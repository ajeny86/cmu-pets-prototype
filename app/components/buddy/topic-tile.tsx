import Link from "next/link"
import { cva, type VariantProps } from "class-variance-authority"

import { cn } from "@/lib/utils"
import { ArrowRightIcon } from "@/components/buddy/icons"

const topicTileVariants = cva(
  "flex min-h-[70px] items-center gap-2.5 rounded-[20px] bg-[length:100%_100%] py-[13px] pr-2.5 pl-3 text-left shadow-[0_6px_16px_rgb(16_40_139/0.07),inset_0_1px_0_rgb(255_255_255/0.65)] transition-[transform,box-shadow] duration-150 hover:-translate-y-px hover:shadow-[0_10px_22px_rgb(16_40_139/0.1),inset_0_1px_0_rgb(255_255_255/0.65)] [&>svg]:shrink-0",
  {
    variants: {
      tone: {
        navy: "bg-topic-navy bg-[url(/assets/home/card-lost-found.webp)]",
        pink: "bg-topic-pink bg-[url(/assets/home/card-adoption.webp)]",
        green: "bg-topic-green bg-[url(/assets/home/card-services.webp)]",
        lilac: "bg-topic-lilac bg-[url(/assets/home/card-shop.webp)]",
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

/** Tile on the phone Home · "Or explore by topic", on the same wave pictures as the big cards. */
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
  navy: "card-lost-found",
  pink: "card-adoption",
  green: "card-services",
  lilac: "card-shop",
} as const

/** Topic card on the tablet and desktop Home: big icon, title, a line under it and an arrow, on the topic's own
    picture (a soft gradient with a wave of colour along the bottom, public/assets/home/card-*.webp). */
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
      style={{ backgroundImage: `url(/assets/home/${topicCardTone[tone]}.webp)` }}
      className={cn(
        "group relative flex min-h-[196px] flex-col overflow-hidden rounded-[28px] bg-[length:100%_100%] p-6 shadow-[0_8px_22px_rgb(16_40_139/0.07)] transition-[transform,box-shadow] duration-150 hover:-translate-y-0.5 hover:shadow-[0_14px_30px_rgb(16_40_139/0.11)] lg:min-h-[176px] xl:min-h-[236px] xl:p-7",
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
