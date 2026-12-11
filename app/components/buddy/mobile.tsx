import Image from "next/image"
import Link from "next/link"
import type * as React from "react"

import { cn } from "@/lib/utils"

/* Phone screens (< 768 px) from Figma "annotations for changes" (1984:34132): M · 01 · Home (1984:34004, guest
   1981:28354) and Lost & Found (1981:28700). Their shared pieces: the topic rows, the action cards with a round arrow,
   the lilac glass card for Clue, and the outlined icons of the tab bar and the topics — drawn from the Figma paths in
   currentColor, so a tab can turn navy when it is the page you're on. */

/** Phone ink of the Figma frames: headings #050133, card titles #101036, hints the design system's secondary. */
export const M_INK = "text-[#050133]"

type IconProps = React.SVGProps<SVGSVGElement> & { size?: number; on?: boolean }
const stroke = { stroke: "currentColor", strokeLinecap: "round", strokeLinejoin: "round" } as const

/* ---------- tab bar icons (nav · Main) ---------- */

/** Home: Figma 1984:34091 — filled navy on its own page, outlined otherwise. */
export function MHomeIcon({ size = 20, on, ...p }: IconProps) {
  return (
    <svg viewBox="0 0 20 20" width={size} height={size} fill="none" aria-hidden {...p}>
      <path
        d="M3.66667 8.66667L10 3.5L16.3333 8.66667V15.8333C16.3333 16.187 16.1929 16.5261 15.9428 16.7761C15.6928 17.0262 15.3536 17.1667 15 17.1667H12.3333V13.9167C12.3333 13.2978 12.0875 12.7043 11.6499 12.2668C11.2123 11.8292 10.6188 11.5833 10 11.5833C9.38116 11.5833 8.78767 11.8292 8.35008 12.2668C7.9125 12.7043 7.66667 13.2978 7.66667 13.9167V17.1667H5C4.64638 17.1667 4.30724 17.0262 4.05719 16.7761C3.80714 16.5261 3.66667 16.187 3.66667 15.8333V8.66667Z"
        fill={on ? "currentColor" : "none"}
        strokeWidth={1.66667}
        {...stroke}
      />
    </svg>
  )
}

/** My pets: Figma 1984:34098 (a 18.2 × 19.3 paw in a 26 px frame). */
export function MPawIcon({ size = 26, on, ...p }: IconProps) {
  const f = on ? "currentColor" : "none"
  return (
    <svg viewBox="0 0 26 26" width={size} height={size} fill="none" aria-hidden {...p}>
      <g transform="translate(3.9 3.25)" strokeWidth={2.16667} {...stroke}>
        <path fill={f} d="M11.4833 3.46667C11.4833 4.78295 10.4163 5.85 9.1 5.85C7.78372 5.85 6.71667 4.78295 6.71667 3.46667C6.71667 2.15039 7.78372 1.08333 9.1 1.08333C10.4163 1.08333 11.4833 2.15039 11.4833 3.46667Z" />
        <path fill={f} d="M5.41667 6.71667C5.41667 7.91328 4.44662 8.88333 3.25 8.88333C2.05338 8.88333 1.08333 7.91328 1.08333 6.71667C1.08333 5.52005 2.05338 4.55 3.25 4.55C4.44662 4.55 5.41667 5.52005 5.41667 6.71667Z" />
        <path fill={f} d="M17.1167 6.71667C17.1167 7.91328 16.1466 8.88333 14.95 8.88333C13.7534 8.88333 12.7833 7.91328 12.7833 6.71667C12.7833 5.52005 13.7534 4.55 14.95 4.55C16.1466 4.55 17.1167 5.52005 17.1167 6.71667Z" />
        <path fill={f} d="M9.1 9.85833C6.175 9.85833 3.03333 13.4333 3.03333 15.925C3.03333 18.0917 5.2 18.6333 6.71667 17.9833C7.58333 17.55 8.23333 17.3333 9.1 17.3333C9.96667 17.3333 10.6167 17.55 11.4833 17.9833C13 18.6333 15.1667 18.0917 15.1667 15.925C15.1667 13.4333 12.025 9.85833 9.1 9.85833Z" />
      </g>
    </svg>
  )
}

const HEART26 =
  "M13 21.125C13 21.125 5.2 16.3583 5.2 10.2917C5.19629 9.38441 5.4705 8.49778 5.98575 7.75103C6.50099 7.00427 7.23256 6.43321 8.08206 6.11465C8.93155 5.79609 9.85823 5.74531 10.7374 5.96914C11.6167 6.19297 12.4062 6.68068 13 7.36667C13.5938 6.68068 14.3833 6.19297 15.2626 5.96914C16.1418 5.74531 17.0684 5.79609 17.9179 6.11465C18.7674 6.43321 19.499 7.00427 20.0143 7.75103C20.5295 8.49778 20.8037 9.38441 20.8 10.2917C20.8 16.3583 13 21.125 13 21.125Z"

/** Adoption: Figma 1984:34106. */
export function MHeartIcon({ size = 26, on, ...p }: IconProps) {
  return (
    <svg viewBox="0 0 26 26" width={size} height={size} fill="none" aria-hidden {...p}>
      <path d={HEART26} fill={on ? "currentColor" : "none"} strokeWidth={2.33333} {...stroke} />
    </svg>
  )
}

/** Services: Figma 1984:34112 — the case (21 × 16.3) and its handle with the cross (9.3 × 16.6) in a 28 px frame. */
export function MCareIcon({ size = 28, on, ...p }: IconProps) {
  return (
    <svg viewBox="0 0 28 28" width={size} height={size} fill="none" aria-hidden {...p}>
      <g strokeWidth={2.33333} {...stroke}>
        <path
          transform="translate(3.5 7.583)"
          fill={on ? "currentColor" : "#fff"}
          d="M16.3333 1.16667H4.66667C2.73367 1.16667 1.16667 2.73367 1.16667 4.66667V11.6667C1.16667 13.5997 2.73367 15.1667 4.66667 15.1667H16.3333C18.2663 15.1667 19.8333 13.5997 19.8333 11.6667V4.66667C19.8333 2.73367 18.2663 1.16667 16.3333 1.16667Z"
        />
        <g transform="translate(9.333 3.5)">
          <path d="M1.16667 5.25V3.5C1.16667 2.88116 1.4125 2.28767 1.85008 1.85008C2.28767 1.4125 2.88116 1.16667 3.5 1.16667H5.83333C6.45217 1.16667 7.04566 1.4125 7.48325 1.85008C7.92083 2.28767 8.16667 2.88116 8.16667 3.5V5.25" />
          <path d="M4.66667 9.1V15.4M1.51667 12.25H7.81667" stroke={on ? "#fff" : "currentColor"} />
        </g>
      </g>
    </svg>
  )
}

const BAG_BODY =
  "M6.41667 9.91667H21.5833L20.4167 22.1667C20.3869 22.6412 20.1772 23.0866 19.8303 23.4118C19.4834 23.737 19.0255 23.9176 18.55 23.9167H9.45C8.9745 23.9176 8.51656 23.737 8.16966 23.4118C7.82276 23.0866 7.61305 22.6412 7.58333 22.1667L6.41667 9.91667Z"
const BAG_HANDLE =
  "M10.5 9.91667V8.16667C10.5 7.23841 10.8687 6.34817 11.5251 5.69179C12.1815 5.03542 13.0717 4.66667 14 4.66667C14.9283 4.66667 15.8185 5.03542 16.4749 5.69179C17.1313 6.34817 17.5 7.23841 17.5 8.16667V9.91667"

/** Shop: Figma 1984:34119. */
export function MBagIcon({ size = 28, on, ...p }: IconProps) {
  return (
    <svg viewBox="0 0 28 28" width={size} height={size} fill="none" aria-hidden {...p}>
      <g strokeWidth={2.33333} {...stroke}>
        <path d={BAG_BODY} fill={on ? "currentColor" : "#fff"} />
        <path d={BAG_HANDLE} />
      </g>
    </svg>
  )
}

/* ---------- topic icons (Or explore by topic), 28 px, #aaa5c4 on white ---------- */

export function MSearchTopicIcon(p: React.SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 28 28" width={28} height={28} fill="none" aria-hidden {...p}>
      <g strokeWidth={2.33333} {...stroke}>
        <path fill="#fff" d="M12.25 19.25C16.116 19.25 19.25 16.116 19.25 12.25C19.25 8.38401 16.116 5.25 12.25 5.25C8.38401 5.25 5.25 8.38401 5.25 12.25C5.25 16.116 8.38401 19.25 12.25 19.25Z" />
        <path d="M17.5 17.5L22.75 22.75" />
      </g>
    </svg>
  )
}

export function MHeartTopicIcon(p: React.SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 28 28" width={28} height={28} fill="none" aria-hidden {...p}>
      <path
        strokeWidth={2.33333}
        {...stroke}
        d="M14 22.75C14 22.75 5.6 17.6167 5.6 11.0833C5.59601 10.1063 5.89131 9.15146 6.44619 8.34726C7.00107 7.54306 7.78891 6.92807 8.70375 6.58501C9.61859 6.24194 10.6166 6.18726 11.5634 6.42831C12.5102 6.66936 13.3606 7.19458 14 7.93333C14.6394 7.19458 15.4898 6.66936 16.4366 6.42831C17.3834 6.18726 18.3814 6.24194 19.2962 6.58501C20.2111 6.92807 20.9989 7.54306 21.5538 8.34726C22.1087 9.15146 22.404 10.1063 22.4 11.0833C22.4 17.6167 14 22.75 14 22.75Z"
      />
    </svg>
  )
}

export function MCareTopicIcon(p: React.SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 28 28" width={28} height={28} fill="none" aria-hidden {...p}>
      <g strokeWidth={2.33333} {...stroke}>
        <path fill="#fff" d="M19.8333 8.75H8.16667C6.23367 8.75 4.66667 10.317 4.66667 12.25V19.25C4.66667 21.183 6.23367 22.75 8.16667 22.75H19.8333C21.7663 22.75 23.3333 21.183 23.3333 19.25V12.25C23.3333 10.317 21.7663 8.75 19.8333 8.75Z" />
        <path d="M10.5 8.75V7C10.5 6.38116 10.7458 5.78767 11.1834 5.35008C11.621 4.9125 12.2145 4.66667 12.8333 4.66667H15.1667C15.7855 4.66667 16.379 4.9125 16.8166 5.35008C17.2542 5.78767 17.5 6.38116 17.5 7V8.75M14 12.6V18.9M10.85 15.75H17.15" />
      </g>
    </svg>
  )
}

export function MBagTopicIcon(p: React.SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 28 28" width={28} height={28} fill="none" aria-hidden {...p}>
      <g strokeWidth={2.33333} {...stroke}>
        <path d={BAG_BODY} fill="#fff" />
        <path d={BAG_HANDLE} />
      </g>
    </svg>
  )
}

/* ---------- pieces of the screens ---------- */

/** A white row on Home: the outlined icon, the topic in bold and a short grey hint beside it (Figma 1984:34047). */
export function MTopicRow({ href, icon, title, hint }: { href: string; icon: React.ReactNode; title: string; hint: string }) {
  return (
    <Link
      href={href}
      className="flex h-14 items-center gap-[11px] rounded-[18px] bg-white px-4 text-[#aaa5c4] shadow-[0_10px_14px_rgb(16_40_139/0.1)] transition-shadow outline-none hover:shadow-[0_10px_20px_rgb(16_40_139/0.16)] focus-visible:shadow-[0_0_0_3px_#765f9a]"
    >
      {icon}
      <span className="flex min-w-0 items-baseline gap-2 whitespace-nowrap">
        <b className="text-[16px] font-bold tracking-[-0.48px] text-[#101036]">{title}</b>
        <span className="truncate text-[14px] tracking-[-0.47px] text-[#514b7a]">{hint}</span>
      </span>
    </Link>
  )
}

/** The lilac glass of Clue's cards (Figma 1984:34078): white light over #e9e1fc, a bright rim and a soft violet shadow. */
export const M_CLUE_GLASS =
  "border-[1.5px] border-white/80 bg-[linear-gradient(137deg,rgb(255_255_255/0.8)_13%,rgb(255_255_255/0.4)_87%),linear-gradient(#e9e1fc,#e9e1fc)] shadow-[0_12px_16px_rgb(117_97_206/0.12),inset_0_1px_5px_rgb(255_255_255/0.55)]"

/** The round arrow on an action card: dark ink, or violet for Clue (Figma 1981:28829, 1981:28854). */
export function MArrow({ ai = false }: { ai?: boolean }) {
  return (
    <span
      aria-hidden
      className={cn(
        "grid size-[42px] shrink-0 place-items-center rounded-full shadow-[0_6px_7px_rgb(16_40_139/0.3)]",
        ai ? "bg-[#a133e5]" : "bg-[#101036]"
      )}
    >
      <Image src="/assets/mobile/send-arrow.svg" alt="" width={16} height={16} />
    </span>
  )
}

/** Lost & Found's choices (Figma 1981:28748): a white card, the title and two lines on the left, the arrow on the right.
    `ai`: Clue's own card — the lilac glass, the sparkles before the title, a violet arrow (Figma 1981:28843). */
export function MActionCard({
  title,
  description,
  href,
  onClick,
  ai = false,
}: {
  title: string
  description: string
  href?: string
  onClick?: () => void
  ai?: boolean
}) {
  const cls = cn(
    "flex min-h-[105px] w-full cursor-pointer items-center justify-between gap-4 px-5 py-4 text-left outline-none transition-shadow focus-visible:shadow-[0_0_0_3px_#765f9a]",
    ai ? cn("rounded-[32px]", M_CLUE_GLASS) : "rounded-[18px] bg-white shadow-[0_10px_14px_rgb(16_40_139/0.1)] hover:shadow-[0_10px_20px_rgb(16_40_139/0.16)]"
  )
  const body = (
    <>
      <span className="flex max-w-[190px] flex-col gap-2">
        <b className="flex items-center gap-1 text-[16px] font-bold tracking-[-0.48px] text-[#101036]">
          {ai && <Image src="/assets/mobile/sparkles-small.svg" alt="" width={24} height={24} className="size-6 p-[1.5px]" />}
          {title}
        </b>
        <span className={cn("text-[#514b7a]", ai ? "text-[12px] leading-4 text-[#5a6696]" : "text-[14px] leading-[19px] tracking-[-0.47px]")}>
          {description}
        </span>
      </span>
      <MArrow ai={ai} />
    </>
  )
  return href ? (
    <Link href={href} className={cls}>
      {body}
    </Link>
  ) : (
    <button type="button" onClick={onClick} className={cls}>
      {body}
    </button>
  )
}
