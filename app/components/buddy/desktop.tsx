import Image from "next/image"
import Link from "next/link"

import { cn } from "@/lib/utils"
import { GLASS_ALARM, GLASS_PRIMARY } from "@/components/ui/glass"
import { useBigClueShown } from "@/lib/use-big-clue"

/* Desktop · redis (Figma 1243:1073) — the computer's own parts, from 1280 px. Phones and tablets don't use them.
   States come from the design system frame (Figma 1280:584): Default / Hover / Active. */

/* ---------- header icons (Desktop / Icon / *, 20 px) ----------
   Grey outline when idle; on hover and on the page you're on they fill with the section's colour. */

type NavIconProps = { className?: string }
const stroke = {
  strokeWidth: 1.66667,
  strokeLinecap: "round",
  strokeLinejoin: "round",
} as const

export function NavHomeIcon({ className }: NavIconProps) {
  return (
    <svg
      viewBox="0 0 20 20"
      width="20"
      height="20"
      aria-hidden
      className={cn("nav-ico [--on:#10288b]", className)}
    >
      <path
        {...stroke}
        className="nav-fill"
        d="M3.66667 8.66667L10 3.5L16.3333 8.66667V15.8333C16.3333 16.187 16.1929 16.5261 15.9428 16.7761C15.6928 17.0262 15.3536 17.1667 15 17.1667H12.3333V13.9167C12.3333 13.2978 12.0875 12.7043 11.6499 12.2668C11.2123 11.8292 10.6188 11.5833 10 11.5833C9.38116 11.5833 8.78767 11.8292 8.35008 12.2668C7.9125 12.7043 7.66667 13.2978 7.66667 13.9167V17.1667H5C4.64638 17.1667 4.30724 17.0262 4.05719 16.7761C3.80714 16.5261 3.66667 16.187 3.66667 15.8333V8.66667Z"
      />
    </svg>
  )
}

export function NavPawIcon({ className }: NavIconProps) {
  return (
    <svg
      viewBox="-3 -2.57 20 20"
      width="20"
      height="20"
      aria-hidden
      className={cn("nav-ico [--on:#10288b]", className)}
    >
      <g {...stroke} className="nav-fill">
        <path d="M7 4.5C8.01252 4.5 8.83333 3.67919 8.83333 2.66667C8.83333 1.65414 8.01252 0.833333 7 0.833333C5.98748 0.833333 5.16667 1.65414 5.16667 2.66667C5.16667 3.67919 5.98748 4.5 7 4.5Z" />
        <path d="M2.5 6.83333C3.42047 6.83333 4.16667 6.08714 4.16667 5.16667C4.16667 4.24619 3.42047 3.5 2.5 3.5C1.57953 3.5 0.833333 4.24619 0.833333 5.16667C0.833333 6.08714 1.57953 6.83333 2.5 6.83333Z" />
        <path d="M11.5 6.83333C12.4205 6.83333 13.1667 6.08714 13.1667 5.16667C13.1667 4.24619 12.4205 3.5 11.5 3.5C10.5795 3.5 9.83333 4.24619 9.83333 5.16667C9.83333 6.08714 10.5795 6.83333 11.5 6.83333Z" />
        <path d="M7 7.58333C4.75 7.58333 2.33333 10.3333 2.33333 12.25C2.33333 13.9167 4 14.3333 5.16667 13.8333C5.83333 13.5 6.33333 13.3333 7 13.3333C7.66667 13.3333 8.16667 13.5 8.83333 13.8333C10 14.3333 11.6667 13.9167 11.6667 12.25C11.6667 10.3333 9.25 7.58333 7 7.58333Z" />
      </g>
    </svg>
  )
}

export function NavHeartIcon({ className }: NavIconProps) {
  return (
    <svg
      viewBox="0 0 20 20"
      width="20"
      height="20"
      aria-hidden
      className={cn("nav-ico [--on:#d741a6]", className)}
    >
      <path
        {...stroke}
        className="nav-fill"
        d="M10 16.25C10 16.25 4 12.5833 4 7.91667C3.99715 7.21878 4.20808 6.53676 4.60442 5.96233C5.00076 5.3879 5.56351 4.94862 6.21697 4.70358C6.87042 4.45853 7.58325 4.41947 8.25957 4.59165C8.93589 4.76383 9.54326 5.13899 10 5.66667C10.4567 5.13899 11.0641 4.76383 11.7404 4.59165C12.4167 4.41947 13.1296 4.45853 13.783 4.70358C14.4365 4.94862 14.9992 5.3879 15.3956 5.96233C15.7919 6.53676 16.0029 7.21878 16 7.91667C16 12.5833 10 16.25 10 16.25Z"
      />
    </svg>
  )
}

export function NavCareIcon({ className }: NavIconProps) {
  return (
    <svg
      viewBox="0 0 20 20"
      width="20"
      height="20"
      aria-hidden
      className={cn("nav-ico [--on:#188166]", className)}
    >
      <path
        {...stroke}
        className="nav-fill"
        d="M5.83333 6.25H14.1667C15.5474 6.25 16.6667 7.36929 16.6667 8.75V13.75C16.6667 15.1307 15.5474 16.25 14.1667 16.25H5.83333C4.45262 16.25 3.33333 15.1307 3.33333 13.75V8.75C3.33333 7.36929 4.45262 6.25 5.83333 6.25Z"
      />
      <path
        {...stroke}
        className="nav-line"
        d="M7.5 6.25V5C7.5 4.55797 7.6756 4.13405 7.98816 3.82149C8.30072 3.50893 8.72464 3.33333 9.16667 3.33333H10.8333C11.2754 3.33333 11.6993 3.50893 12.0118 3.82149C12.3244 4.13405 12.5 4.55797 12.5 5V6.25"
      />
      {/* the cross: grey on the outline, white on the filled bag */}
      <path {...stroke} className="nav-cross" d="M10 9V13.5M7.75 11.25H12.25" />
    </svg>
  )
}

export function NavBagIcon({ className }: NavIconProps) {
  return (
    <svg
      viewBox="0 0 20 20"
      width="20"
      height="20"
      aria-hidden
      className={cn("nav-ico [--on:#7c35de]", className)}
    >
      <path
        {...stroke}
        className="nav-fill"
        d="M4.58333 7.08333H15.4167L14.5833 15.8333C14.5621 16.1723 14.4123 16.4904 14.1645 16.7227C13.9167 16.955 13.5896 17.084 13.25 17.0833H6.75C6.41035 17.084 6.08326 16.955 5.83547 16.7227C5.58769 16.4904 5.43789 16.1723 5.41667 15.8333L4.58333 7.08333Z"
      />
      <path
        {...stroke}
        className="nav-line"
        d="M7.5 7.08333V5.83333C7.5 5.17029 7.76339 4.53441 8.23223 4.06557C8.70107 3.59673 9.33696 3.33333 10 3.33333C10.663 3.33333 11.2989 3.59673 11.7678 4.06557C12.2366 4.53441 12.5 5.17029 12.5 5.83333V7.08333"
      />
    </svg>
  )
}

/* ---------- topic cards on Home (Desktop / Topic card / *) ---------- */

const topics = {
  lost: {
    glass: "#d6def8",
    hover: "#879eff",
    icon: "topic-paw-default.svg",
    iconHover: "topic-paw-hover.svg",
    w: 34.27,
    h: 36.52,
  },
  adoption: {
    glass: "#f5d8fa",
    hover: "#eaa5ef",
    icon: "topic-adoption.svg",
    iconHover: "topic-adoption-hover.svg",
    w: 52,
    h: 52,
  },
  services: {
    glass: "#cdeadb",
    hover: "#90d5b4",
    icon: "topic-services.svg",
    iconHover: "topic-services-hover.svg",
    w: 52,
    h: 52,
  },
  shop: {
    glass: "#dfd9fc",
    hover: "#b8a0f3",
    icon: "topic-shop.svg",
    iconHover: "topic-shop-hover.svg",
    w: 52,
    h: 52,
  },
} as const

/** Two pictures for one icon: the outline, and the filled one shown on hover. */
function SwapIcon({
  icon,
  iconHover,
  w,
  h,
}: {
  icon: string
  iconHover: string
  w: number
  h: number
}) {
  return (
    <span className="relative grid size-[52px] place-items-center">
      <Image
        src={`/assets/desktop/${icon}`}
        alt=""
        width={w}
        height={h}
        className="group-hover:invisible group-focus-visible:invisible group-data-[clue-spot]:invisible"
        style={{ width: w, height: h }}
      />
      <Image
        src={`/assets/desktop/${iconHover}`}
        alt=""
        width={w}
        height={h}
        className="invisible absolute group-hover:visible group-focus-visible:visible group-data-[clue-spot]:visible"
        style={{ width: w, height: h }}
      />
    </span>
  )
}

export function DesktopTopicCard({
  href,
  onClick,
  topic,
  title,
  subtitle,
}: {
  href: string
  /** runs before it opens (Where to?: carries the person's message there) */
  onClick?: () => void
  topic: keyof typeof topics
  title: string
  subtitle: string
}) {
  const t = topics[topic]
  return (
    <Link
      href={href}
      onClick={onClick}
      style={
        { "--glass": t.glass, "--glass-hover": t.hover } as React.CSSProperties
      }
      className="group glass-card flex h-[236px] flex-col rounded-[40px] px-[26.5px] pt-[26.5px] outline-none"
    >
      <SwapIcon {...t} />
      <b className="mt-[15px] text-[25px] leading-[34px] font-bold tracking-[-0.5px] text-d-ink">
        {title}
      </b>
      <span className="mt-[2px] max-w-[160px] text-[16px] leading-[23px] text-d-secondary">
        {subtitle}
      </span>
    </Link>
  )
}

/* ---------- action cards on Lost & Found (Desktop / Actions / *) ---------- */

const actions = {
  lost: {
    glass: "#d6def8",
    hover: "#879eff",
    icon: "action-paw.svg",
    iconHover: "action-paw-hover.svg",
    w: 34.27,
    h: 36.52,
  },
  found: {
    glass: "#cdeadb",
    hover: "#90d5b4",
    icon: "action-search.svg",
    iconHover: "action-search-hover.svg",
    w: 52,
    h: 52,
  },
  ask: {
    glass: "#dfd9fc",
    hover: "#b8a0f3",
    icon: "action-sparkles.svg",
    iconHover: "action-sparkles-hover.svg",
    w: 46.15,
    h: 44.53,
  },
  // Lost flow · Are you already a member? (Desktop / Lost flow / Sign in, Continue as guest)
  signin: {
    glass: "#d6def8",
    hover: "#879eff",
    icon: "action-paw.svg",
    iconHover: "action-paw-hover.svg",
    w: 34.27,
    h: 36.52,
  },
  guest: {
    glass: "#cdeadb",
    hover: "#90d5b4",
    icon: "choice-guest.svg",
    iconHover: "choice-guest-hover.svg",
    w: 52,
    h: 52,
  },
} as const

export function DesktopActionCard({
  href,
  onClick,
  action,
  title,
  description,
  clue,
  wide,
}: {
  /** a link, or a button when it runs something first (signing in) */
  href?: string
  onClick?: () => void
  action: keyof typeof actions
  title: string
  description: string
  /** Clue peeks in the corner (Something else). */
  clue?: boolean
  /** the two big choices of the Lost flow: 270 high, 28 radius, 18 px text */
  wide?: boolean
}) {
  const a = actions[action]
  const className = cn(
    // the same glass card as Home's topics (globals.css glass-card): one look, default and hover, everywhere
    "group glass-card flex flex-col px-[26.5px] pt-[26.5px] text-left outline-none",
    wide
      ? "h-[270px] cursor-pointer rounded-[28px]"
      : "h-[260px] rounded-[32px]"
  )
  const body = (
    <>
      <SwapIcon {...a} />
      {clue && (
        <ClueGlass width={88} className="absolute top-[18.5px] right-[28px]" />
      )}
      <b className="mt-[37px] text-[26px] leading-[36px] font-bold tracking-[-0.45px] text-d-title">
        {title}
      </b>
      <span
        className={
          wide
            ? "mt-[17px] max-w-[500px] text-[18px] leading-[27px] tracking-[-0.5px] text-d-secondary"
            : "mt-[10px] max-w-[330px] text-[17px] leading-[26px] tracking-[-0.3px] text-d-secondary"
        }
      >
        {description}
      </span>
    </>
  )
  const style = {
    "--glass": a.glass,
    "--glass-hover": a.hover,
  } as React.CSSProperties
  return href ? (
    <Link href={href} onClick={onClick} style={style} className={className}>
      {body}
    </Link>
  ) : (
    <button type="button" onClick={onClick} style={style} className={className}>
      {body}
    </button>
  )
}

/* ---------- Clue ---------- */

/** Clue as on the computer: the glass mascot (Buddy / Approved glass mascot). */
export function ClueGlass({
  width,
  priority,
  className,
  alt = "",
}: {
  width: number
  priority?: boolean
  className?: string
  alt?: string
}) {
  return (
    <Image
      src="/assets/desktop/clue-glass.png"
      alt={alt}
      data-big-clue={width >= 100 || undefined}
      width={width}
      height={width}
      priority={priority}
      className={cn(
        "pointer-events-none h-auto shrink-0 select-none",
        className
      )}
      style={{ width }}
    />
  )
}

/** Clue as the lost-pet flow shows him on a computer (Desktop / Clue / Calm without smile): attentive, two eyebrows,
    no mouth, looking right at the report. */
export function ClueCalm({
  width,
  className,
}: {
  width: number
  className?: string
}) {
  return (
    <Image
      src="/assets/desktop/clue-calm.png"
      alt=""
      data-big-clue={width >= 100 || undefined}
      width={width}
      height={width}
      className={cn(
        "pointer-events-none h-auto shrink-0 -scale-x-100 select-none",
        className
      )}
      style={{ width }}
    />
  )
}

/** Clue happy, for a good outcome (Desktop / Clue / Original · happy heart eyes). */
export function ClueHearts({
  width,
  className,
}: {
  width: number
  className?: string
}) {
  return (
    <Image
      src="/assets/desktop/clue-hearts.png"
      alt=""
      data-big-clue={width >= 100 || undefined}
      width={width}
      height={width}
      className={cn(
        "pointer-events-none h-auto shrink-0 select-none",
        className
      )}
      style={{ width }}
    />
  )
}

/** No photo, on a computer (Desktop / Matches / No photo available): a lilac square with a cat outline. */
export function DeskNoPhoto({
  size,
  className,
}: {
  size: number
  className?: string
}) {
  return (
    <div
      aria-label="No photo available"
      className={cn(
        "flex shrink-0 flex-col items-center justify-center gap-2 rounded-[12px] bg-[#f1ebfc] text-[14px] text-[#8a76b3]",
        className
      )}
      style={{ width: size, height: size }}
    >
      <Image
        src="/assets/desktop/empty-pet.svg"
        alt=""
        width={64}
        height={64}
        style={{
          width: Math.round(size * 0.44),
          height: Math.round(size * 0.44),
        }}
      />
      No photo
    </div>
  )
}

/** Three dots that take turns lighting up, under Clue while he works (Searching for potential matches). */
export function DotsLoading({ className }: { className?: string }) {
  return (
    <span aria-hidden className={cn("items-center gap-[7px]", className)}>
      {[0, 1, 2].map((i) => (
        <span
          key={i}
          className="size-[7px] animate-pulse rounded-full bg-[#8e5bd9]"
          style={{ animationDelay: `${i * 0.25}s`, opacity: 1 - i * 0.3 }}
        />
      ))}
    </span>
  )
}

/** Clue's glass speech bubble (Clue / Digital speech message): the tail points up-right, at Clue's mouth. */
export function ClueSpeech({
  title,
  children,
  action,
  className,
}: {
  title: React.ReactNode
  children: React.ReactNode
  action?: React.ReactNode
  className?: string
}) {
  return (
    <div
      className={cn(
        "relative w-[344px] drop-shadow-[0_6px_10px_rgb(171_110_234/0.15)]",
        className
      )}
    >
      <svg
        aria-hidden
        viewBox="0 0 372 117"
        preserveAspectRatio="none"
        className="absolute inset-0 h-full w-[calc(100%+28px)] overflow-visible"
      >
        <defs>
          <linearGradient
            id="clue-speech"
            x1="0"
            y1="0"
            x2="344"
            y2="117"
            gradientUnits="userSpaceOnUse"
          >
            <stop stopColor="white" stopOpacity="0.9" />
            <stop offset="1" stopColor="#EEE4FF" stopOpacity="0.7" />
          </linearGradient>
        </defs>
        <path
          d="M16 0.5H328C338.333 0.5 343.5 5.66667 343.5 16L369 13L343.5 40V101C343.5 111.333 338.333 116.5 328 116.5H16C5.66667 116.5 0.5 111.333 0.5 101V16C0.5 5.66667 5.66667 0.5 16 0.5Z"
          fill="url(#clue-speech)"
          stroke="#C4A0EC"
          strokeOpacity="0.6"
          strokeLinejoin="round"
          vectorEffect="non-scaling-stroke"
        />
      </svg>
      <div className="relative px-5 pt-[15px] pb-3">
        <div className="flex items-start justify-between gap-3">
          <h2 className="text-[21px] leading-[29px] font-bold text-[#a133e5]">
            {title}
          </h2>
          {action}
        </div>
        <div className="mt-2 text-[17px] leading-[24px] text-d-secondary">
          {children}
        </div>
      </div>
    </div>
  )
}

/** Clue welcoming you on Sign in and Create account (Clue / Mouthless welcoming smile + Desktop / Account /
    Welcome speech): Clue on the left, his glass bubble lower right with its tail pointing back up at him. */
export function ClueWelcome({
  children,
  className,
  bubbleClassName,
  sparkles = false,
}: {
  children: React.ReactNode
  className?: string
  /** where the bubble sits: lower on Sign in (default), higher on Create account */
  bubbleClassName?: string
  /** Desktop / Clue / Three welcome sparkles, over Clue’s right ear (Create account) */
  sparkles?: boolean
}) {
  return (
    // the whole welcome (Clue and his bubble) is the big Clue: it gives way to Clue's column
    <div
      data-big-clue
      className={cn("relative h-[330px] w-[591px]", className)}
    >
      <Image
        src="/assets/desktop/clue-welcome.png"
        alt=""
        width={264}
        height={250}
        priority
        className="pointer-events-none absolute top-0 left-[-31px] h-[250px] w-[264px] -scale-x-100 object-contain select-none"
      />
      {sparkles && (
        <div
          aria-hidden
          className="pointer-events-none absolute top-[-11px] left-[182px] h-[72px] w-[100px]"
        >
          <Image
            src="/assets/desktop/welcome-sparkle-1.svg"
            alt=""
            width={18.24}
            height={18.24}
            className="absolute top-[28px] left-0 size-[18.24px]"
          />
          <Image
            src="/assets/desktop/welcome-sparkle-2.svg"
            alt=""
            width={24.96}
            height={24.96}
            className="absolute top-0 left-[28px] size-[24.96px]"
          />
          <Image
            src="/assets/desktop/welcome-sparkle-3.svg"
            alt=""
            width={13.44}
            height={13.44}
            className="absolute top-[29px] left-[66px] size-[13.44px]"
          />
        </div>
      )}
      <div
        className={cn(
          "absolute top-[217px] left-[234px] w-[326px] drop-shadow-[0_8px_12px_rgb(117_97_206/0.12)]",
          bubbleClassName
        )}
      >
        <svg
          aria-hidden
          viewBox="0 0 350 134"
          preserveAspectRatio="none"
          className="absolute -top-[22px] -left-[22px] h-[calc(100%+22px)] w-[calc(100%+24px)] overflow-visible"
        >
          <defs>
            <linearGradient
              id="clue-welcome"
              x1="22"
              y1="22"
              x2="348"
              y2="134"
              gradientUnits="userSpaceOnUse"
            >
              <stop stopColor="white" />
              <stop offset="1" stopColor="#EEE4FF" stopOpacity="0.8" />
            </linearGradient>
          </defs>
          <path
            d="M54 22.5H328C341 22.5 347.5 29 347.5 42V114C347.5 127 341 133.5 328 133.5H42C29 133.5 22.5 127 22.5 114V38L2 2L54 22.5Z"
            fill="url(#clue-welcome)"
            stroke="#D8C3F0"
            strokeLinejoin="round"
            vectorEffect="non-scaling-stroke"
          />
        </svg>
        <div className="relative px-5 py-[25px] text-[18px] leading-[27px] tracking-[-0.37px] text-d-secondary">
          {children}
        </div>
      </div>
    </div>
  )
}

/** The glass panel a form sits in on the computer (Desktop / Account / Sign-in form). */
export const glassForm =
  "xl:rounded-[28px] xl:border xl:border-[#e1d5f6] xl:bg-[linear-gradient(128.6deg,rgb(255_255_255/0.8)_13.4%,rgb(255_255_255/0.4)_86.6%),linear-gradient(#e8dffd,#e8dffd)] xl:p-[27px] xl:shadow-[0_12px_24px_rgb(117_97_206/0.12)]"

/** computer (Figma D · S07 / L14): a question over the page — a lilac-blue veil, a white-to-lilac glass card,
    the small glass Clue beside the title and two equal buttons in a row. */
export const deskDialog = {
  overlay: "xl:bg-[rgb(77_92_170/0.4)]",
  card: "xl:max-w-[560px] xl:gap-0 xl:rounded-[24px] xl:border xl:border-white/80 xl:bg-[linear-gradient(135deg,#ffffff_30%,#f4eefc)] xl:px-10 xl:py-8 xl:shadow-[0_24px_60px_rgb(40_40_120/0.22)]",
  head: "xl:gap-4",
  title: "xl:text-[26px] xl:leading-[34px] xl:font-bold xl:text-d-title",
  text: "xl:mt-5 xl:text-[16px] xl:leading-[26px] xl:text-d-secondary",
  row: "xl:mt-6 xl:grid xl:grid-cols-2 xl:gap-4",
  btn: "xl:h-12 xl:rounded-[12px] xl:text-[16px]",
  white: "xl:border xl:border-[#c7cad5] xl:bg-white xl:shadow-none",
}

/* ---------- Clue's chat over the page ----------
   Computer (Desktop / Chat / Floating Clue assistant, Figma 1457:738; D · S06): one 480 px lilac-white card — the
   smiling glass Clue and "Clue" on top, his messages in white boxes with a thin lilac edge, the suggestions as two
   columns of small lilac chips, the line to type in, and a grey caption under it. Phones and tablets keep their own. */
/** Message inputs · Shared interaction states (Figma 1624:1115), on every message box on a computer: a 1.5 px lilac
    outline on hover, a 2 px violet one while typing (focus wins over hover). */
export const DESK_INPUT_STATES =
  "xl:[&:hover:not(:focus-within)]:border-[1.5px] xl:[&:hover:not(:focus-within)]:border-[#ad8bd7] xl:focus-within:border-2 xl:focus-within:border-[#8052c1]"

/** Camera & microphone · Matching hover feedback (Figma 1625:552): a faint lilac circle behind the icon on hover. */
export const DESK_ICON_HOVER =
  "xl:rounded-full xl:hover:bg-[rgb(239_235_255/0.35)]"

/** Secondary as matte silver glass, computer only (Figma Desktop / Buttons / Button, Role=Secondary): frosted see-through
    white with a faint cool silver towards the bottom, a thin soft rim and a light shadow, navy words; on hover matte lilac
    glass with white words, a shade deeper when pressed; grey and flat when disabled. */
/** Computer: a way on that AI-Clue offers in a conversation ("Report a lost pet →"). Clearly something to press, but
    not navy, so it never looks like one of the person's own messages: white with a lilac edge and violet words,
    an arrow at the end, lilac on hover. */
export const DESK_CHAT_ACTION =
  "xl:inline-flex xl:h-11 xl:items-center xl:gap-2 xl:rounded-[14px] xl:border-[1.5px] xl:border-[#b08be4] xl:bg-white xl:px-5 xl:text-[15px] xl:leading-5 xl:font-bold xl:text-[#6b3fb0] xl:shadow-none xl:hover:border-[#8052c1] xl:hover:bg-d-hover xl:hover:text-d-ink"

export const DESK_GLASS_SECONDARY =
  "xl:border xl:bg-transparent xl:hover:bg-transparent xl:border-[rgb(148_140_170/0.35)] xl:bg-[linear-gradient(180deg,rgb(255_255_255/0.78),rgb(234_232_241/0.7))] xl:text-[#10288b] xl:shadow-[0_2px_8px_rgb(81_75_122/0.1),inset_0_1px_0_rgb(255_255_255/0.7)] xl:backdrop-blur-[12px] xl:transition-[color,box-shadow,border-color] xl:hover:border-[rgb(96_66_184/0.45)] xl:hover:bg-[linear-gradient(180deg,rgb(140_110_216/0.9),rgb(117_86_200/0.94))] xl:hover:text-white xl:hover:shadow-[0_3px_10px_rgb(96_66_184/0.2),inset_0_1px_0_rgb(255_255_255/0.22)] xl:active:bg-[linear-gradient(180deg,rgb(122_92_204/0.94),rgb(102_72_186/0.96))] xl:focus-visible:outline-2 xl:focus-visible:outline-offset-2 xl:focus-visible:outline-[#765f9a] xl:disabled:border-transparent! xl:disabled:bg-none! xl:disabled:bg-[#f2f0f6]! xl:disabled:text-[#81799b]! xl:disabled:shadow-none! xl:aria-disabled:border-transparent! xl:aria-disabled:bg-none! xl:aria-disabled:bg-[#f2f0f6]! xl:aria-disabled:text-[#81799b]! xl:aria-disabled:shadow-none!"

export const deskChat = {
  /** the card itself (put on the element that holds the answers and the line) */
  card: "xl:w-[480px] xl:gap-4 xl:rounded-[24px] xl:border xl:border-[#dcd0f0] xl:bg-[rgb(251_249_255/0.98)] xl:p-[23px] xl:shadow-[0_8px_16px_rgb(69_48_97/0.14)]",
  /** the answers' box: no box of its own inside the card */
  panel:
    "xl:max-h-[min(58svh,440px)] xl:rounded-none xl:bg-transparent xl:shadow-none",
  /** the scrolling list of messages */
  list: "xl:gap-4 xl:p-0 xl:pt-0",
  /** the × in the corner */
  close:
    "xl:top-0 xl:-right-1 xl:size-8 xl:rounded-[10px] xl:bg-transparent xl:text-[26px] xl:font-normal xl:text-[#69649a] xl:hover:bg-[#f1ebfb]",
  /** one of Clue's messages: a white box as wide as the card, no tail */
  msg: "desk-flat xl:w-full xl:max-w-none xl:rounded-[18px] xl:border xl:border-[#d8c8ee] xl:bg-white xl:py-3 xl:pr-3 xl:pl-[17px] xl:text-[17px] xl:leading-[26px] xl:text-[#69649a] xl:shadow-none",
  /** the user's own message */
  mine: "desk-flat xl:rounded-[18px] xl:px-4 xl:py-3 xl:text-[16px] xl:leading-6",
  /** the suggestions: two columns */
  chips: "xl:grid xl:grid-cols-2 xl:gap-2",
  /** Figma S06: Desktop / Buttons / Button, compact — Secondary (matte silver glass) */
  chip:
    "xl:flex xl:h-10 xl:items-center xl:justify-center xl:rounded-[14px] xl:px-2.5 xl:text-center xl:text-[13px] xl:leading-[18px] xl:font-bold " +
    DESK_GLASS_SECONDARY,
  /** …and the one recommended next: Primary (navy) */
  chipMain:
    "xl:border-[#10288b] xl:bg-none xl:bg-[#10288b] xl:text-white xl:shadow-none xl:backdrop-blur-none xl:hover:border-[#203b9c] xl:hover:bg-none xl:hover:bg-[#203b9c] xl:hover:text-white xl:hover:shadow-none xl:active:bg-none xl:active:bg-[#0b1d66]",
  /** the line to type in */
  line: "xl:h-16 xl:rounded-[20px] xl:border-[1.5px] xl:border-[#9482b0] xl:bg-white xl:py-0 xl:pr-3 xl:pl-5 xl:shadow-[0_8px_12px_rgb(117_97_206/0.12)] xl:[&:hover:not(:focus-within)]:border-[1.5px] xl:[&:hover:not(:focus-within)]:border-[#ad8bd7] xl:focus-within:border-2 xl:focus-within:border-[#8052c1]",
  /** the grey caption under the line */
  foot: "hidden text-[13px] leading-4 text-[#77738d] xl:block",
}

/** The top of Clue's chat on a computer: the smiling glass Clue, "Clue", and (when there is one) the way to the full chat. */
export function DeskChatHead({
  link,
}: {
  link?: { href: string; label: string }
}) {
  // read when the assistant opens; on the server (and while hydrating) assume no big Clue
  const big = useBigClueShown()
  return (
    <div
      className={cn("hidden items-center gap-3 pr-10 xl:flex", big && "pt-1")}
    >
      {/* a big AI-Clue already on the page (as on Home): the window doesn't repeat him */}
      {!big && (
        <Image
          src="/assets/desktop/clue-chat-avatar.png"
          alt=""
          width={76}
          height={76}
          className="pointer-events-none -my-2 -ml-1 size-[76px] -scale-x-100 select-none"
        />
      )}
      <div className="flex flex-col gap-1">
        <b className="text-[24px] leading-[30px] font-bold text-d-ink">
          AI-Clue
        </b>
        {link && (
          <Link
            href={link.href}
            className="text-[15px] leading-5 font-bold text-d-secondary underline underline-offset-[3px] hover:text-[#8052c1]"
          >
            {link.label}
          </Link>
        )}
      </div>
    </div>
  )
}

/* ---------- section status (Desktop / Status / Section completion, Figma 1588:6275 · 1588:6277) ----------
   Next to a section's heading: a muted lilac ! — details are missing; a muted green check — the section is complete.
   Just the sign: fine 1.7 px rounded strokes, no circle, background or shadow. 24 px by default, 20 px in compact rows. */
export function SectionStatus({
  done,
  size = 24,
  className,
}: {
  done: boolean
  size?: 20 | 24
  className?: string
}) {
  return done ? (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      aria-label="Done"
      role="img"
      className={cn("shrink-0", className)}
    >
      <path
        d="M5.5 12.2L9.8 16.5L18.6 7.6"
        fill="none"
        stroke="#2E8A6D"
        strokeWidth="1.7"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  ) : (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      aria-label="Needs filling in"
      role="img"
      className={cn("shrink-0", className)}
    >
      {/* a rounder "!": a soft, thicker stroke with round ends and a round dot */}
      <path
        d="M12 6.4V13.2"
        stroke="#8A6AB0"
        strokeWidth="2.4"
        strokeLinecap="round"
      />
      <circle cx="12" cy="17.6" r="1.5" fill="#8A6AB0" />
    </svg>
  )
}

/* ---------- shared links (Figma 1642:552 · Desktop / Action / Underlined link 1537:3840, Section toggle link 1639:560) ----------
   Navy bold 17/26 with one continuous 1 px line under the pencil and the words; violet on hover. No fill, border or
   pill. DESK_LINK where the element is only on a computer, DESK_LINK_XL where a phone shows the same element its way. */
export const DESK_LINK =
  "relative inline-flex w-fit shrink-0 cursor-pointer items-center gap-2 text-[17px] leading-[26px] font-bold text-navy no-underline hover:no-underline after:pointer-events-none after:absolute after:inset-x-0 after:bottom-0 after:h-px after:bg-current hover:text-[#a133e5] disabled:cursor-wait disabled:opacity-60"
export const DESK_LINK_XL =
  "xl:relative xl:inline-flex xl:w-fit xl:shrink-0 xl:cursor-pointer xl:items-center xl:gap-2 xl:text-[17px] xl:leading-[26px] xl:font-bold xl:text-navy xl:no-underline xl:hover:no-underline xl:after:pointer-events-none xl:after:absolute xl:after:inset-x-0 xl:after:bottom-0 xl:after:h-px xl:after:bg-current xl:hover:text-[#a133e5]"

/** Desktop / Icon / Edit pencil — 18 px, drawn in the link's colour (navy, violet on hover). */
export function DeskPencil({ className }: { className?: string }) {
  return (
    <svg
      viewBox="-1.9 -1.28 20 20"
      width={18}
      height={18}
      fill="none"
      aria-hidden
      className={cn("shrink-0", className)}
    >
      <path
        d="M11.1 2.72132L14.1 5.72132M2.10002 11.7213L1.10002 15.7213L5.10002 14.7213L15.1 4.72132C15.4978 4.3235 15.7213 3.78393 15.7213 3.22132C15.7213 2.65871 15.4978 2.11915 15.1 1.72132C14.7022 1.3235 14.1626 1.1 13.6 1.1C13.0374 1.1 12.4978 1.3235 12.1 1.72132L2.10002 11.7213Z"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}

/** Desktop / Action / Section toggle link: "Expand section" / "Collapse section", top right of a section's heading.
    The section keeps what was typed or chosen while it is folded. */
export function SectionToggle({
  open,
  onToggle,
  className,
}: {
  open: boolean
  onToggle: () => void
  className?: string
}) {
  return (
    <button
      type="button"
      aria-expanded={open}
      onClick={onToggle}
      className={cn(DESK_LINK, className)}
    >
      {open ? "Collapse section" : "Expand section"}
    </button>
  )
}

/* ---------- AI-Clue in the header (computer) ----------
   On a computer AI-Clue lives in the header (HeaderClue in top-nav), so the corner launcher is hidden there; a click on
   him asks the page's assistant to open (openClueDock), which then opens under the header in the top right. Phones and
   tablets keep the corner launcher. */
export const DESK_HELP_BUTTON = "xl:hidden"

/** The header's AI-Clue always opens the small assistant right under him (x: his centre on the screen), never the
    full chat: the page's own assistant when it has one (it knows the page), otherwise the header's general one.
    The whole conversation is Clue's column expanded (EXPAND_CLUE_EVENT); there is no separate chat page. */
export const OPEN_CLUE_EVENT = "buddy:open-clue"
/** Computer, split workspace: Clue's column says whether it is shown ("split", "expanded") or not ("hidden", ""),
    on <html data-clue-panel> and with this event, so the header's AI-Clue can step back while the column is open. */
export const CLUE_PANEL_EVENT = "buddy:clue-panel"
/** The header's AI-Clue, while the split workspace is there: hide Clue's column, or bring it back. */
export const TOGGLE_CLUE_PANEL_EVENT = "buddy:toggle-clue-panel"
export const OPEN_CLUE_FALLBACK_EVENT = "buddy:open-clue-general"
/** Computer, split workspace: Clue's column opens expanded — the whole conversation on the page's width */
export const EXPAND_CLUE_EVENT = "buddy:expand-clue"
/** "Ask Clue anything": the whole conversation where there is room for it (computer: the column expanded), otherwise
    the page's assistant */
export function openClueFull() {
  if (
    document.documentElement.dataset.cluePanel &&
    window.matchMedia("(min-width: 1280px)").matches
  ) {
    window.dispatchEvent(new Event(EXPAND_CLUE_EVENT))
    return
  }
  openClueDock()
}
export function openClueDock(x?: number) {
  // computer with the split workspace: the header's AI-Clue hides or brings back Clue's column, no small window
  if (
    document.documentElement.dataset.cluePanel &&
    window.matchMedia("(min-width: 1280px)").matches
  ) {
    window.dispatchEvent(new Event(TOGGLE_CLUE_PANEL_EVENT))
    return
  }
  const handled = !window.dispatchEvent(
    new CustomEvent(OPEN_CLUE_EVENT, { cancelable: true, detail: { x } })
  )
  if (!handled)
    window.dispatchEvent(
      new CustomEvent(OPEN_CLUE_FALLBACK_EVENT, { detail: { x } })
    )
}

/** Computer: the floating assistant, centred under the header's AI-Clue (--clue-x), kept on the screen. */
export const DESK_CLUE_DOCK_AT =
  "xl:top-[88px] xl:right-auto xl:bottom-auto xl:left-[clamp(24px,calc(var(--clue-x,50vw)-240px),calc(100vw-504px))]"
export const clueX = (e: Event) => (e as CustomEvent<{ x?: number }>).detail?.x

/* ---------- Desktop / Buttons / Button (Figma 1702:9685) ----------
   Role = Primary / Secondary / Tertiary / Destructive; State = Default / Hover / Pressed / Focus / Disabled.
   48 high (40 in result cards), 14 px corners, 16 px bold. Blue is only for the main action; Secondary is matte silver
   glass (frosted white, a faint silver rim) that turns matte lilac glass with white words on hover; Destructive is white
   with a red outline.
   Computer only: every class is xl:, so phones and tablets keep their own buttons. */
const DESK_BTN_BASE =
  "xl:inline-flex xl:h-12 xl:min-w-0 xl:cursor-pointer xl:items-center xl:justify-center xl:gap-2 xl:rounded-[14px] xl:px-5 xl:text-[16px] xl:leading-6 xl:font-bold xl:transition-colors xl:outline-none xl:disabled:cursor-not-allowed xl:aria-disabled:cursor-not-allowed"
export const deskBtn = {
  primary: cn(
    DESK_BTN_BASE,
    // navy glass, like the secondary's white glass (components/ui/glass.ts)
    GLASS_PRIMARY
  ),
  secondary: cn(DESK_BTN_BASE, DESK_GLASS_SECONDARY),
  tertiary: cn(
    DESK_BTN_BASE,
    "xl:bg-transparent xl:text-[#10288b] xl:shadow-none xl:hover:bg-[#f2edfa] xl:focus-visible:shadow-[inset_0_0_0_3px_#765f9a] xl:active:bg-[#e6daf8] xl:disabled:bg-[#f2f0f6] xl:disabled:text-[#81799b]"
  ),
  // the alarm action: white glass with a red-lilac label (color/destructive #b02fc0), filled with it on hover
  destructive: cn(DESK_BTN_BASE, GLASS_ALARM),
}

/** Save · Bookmark (Figma 1880:12220): a 24 px bookmark in a 40 px round target; filled when saved. */
export function BookmarkIcon({ filled }: { filled?: boolean }) {
  return (
    <svg viewBox="0 0 24 24" width={24} height={24} aria-hidden fill="none">
      <path
        d="M6.9 3.9h10.2v16.2L12 16.4l-5.1 3.7V3.9Z"
        stroke="currentColor"
        strokeWidth={1.8}
        strokeLinejoin="round"
        fill={filled ? "currentColor" : "none"}
      />
    </svg>
  )
}

export const DESK_BOOKMARK =
  "grid size-10 cursor-pointer place-items-center rounded-full text-[#10288b] transition-colors outline-none hover:bg-[#f2edfa] active:bg-[#e6daf8] focus-visible:shadow-[inset_0_0_0_3px_#765f9a] disabled:cursor-default disabled:opacity-60"

/** Report thumbnail · Photo or placeholder (Figma 1886:12570): 40 × 40 at the card's top left. The report's own
    photo when it has one; otherwise the approved empty-photo icon — never another pet's photo. */
/* ---------- Desktop / Interactive / Send (Figma 1310:917) ----------
   Every "send" in a chat with AI-Clue on a computer and on a phone: an arrow pointing up (as in other chats). The
   tablet keeps its arrow. Put DESK_SEND on the button and <SendGlyph /> inside it. */
export const DESK_SEND =
  "xl:size-10 xl:rounded-full xl:bg-[#0b1e70] xl:shadow-none xl:hover:bg-[#203b9c] xl:hover:shadow-none"
export function SendGlyph({ phone }: { phone: React.ReactNode }) {
  return (
    <>
      <span className="contents max-md:hidden xl:hidden">{phone}</span>
      <Image
        src="/assets/desktop/send-up.svg"
        alt=""
        width={16}
        height={16}
        className="hidden max-md:block xl:block"
      />
    </>
  )
}

export function ReportThumb({
  photo,
  className,
  size = 40,
  any,
}: {
  photo?: string | null
  className?: string
  /** a paw, for any animal, in place of the cat face (the phone report form, where the animal may be a dog, a bird…) */
  any?: boolean
  /** px; set on the element itself, so the thumbnail keeps its square even where a stylesheet lags behind */
  size?: number
}) {
  const box = { width: size, height: size }
  return photo ? (
    // eslint-disable-next-line @next/next/no-img-element -- a data URL or the report's own photo
    <img
      src={photo}
      alt=""
      width={size}
      height={size}
      style={box}
      className={cn("size-10 shrink-0 rounded-full object-cover", className)}
    />
  ) : (
    <span
      aria-label="No photo"
      style={box}
      className={cn(
        "grid size-10 shrink-0 place-items-center rounded-full bg-[#f1ebfc]",
        className
      )}
    >
      <Image
        src={
          any
            ? "/assets/desktop/empty-paw.svg"
            : "/assets/desktop/empty-pet.svg"
        }
        alt=""
        width={26}
        height={26}
      />
    </span>
  )
}

/** Desktop / Status / Semantic tag (Figma 1688:3192): one shared pill — Lost violet, Published / At home / Found green,
    Unpublished / Draft grey-violet, Spotted slate, Reunited teal. */
export type SemanticStatus =
  | "lost"
  | "published"
  | "unpublished"
  | "home"
  | "found"
  | "spotted"
  | "reunited"
  | "draft"
const SEMANTIC_BG: Record<SemanticStatus, string> = {
  lost: "bg-[#a32cf0]",
  published: "bg-[#178244]",
  home: "bg-[#178244]",
  found: "bg-[#178244]",
  unpublished: "bg-[#6b637f]",
  draft: "bg-[#6b637f]",
  spotted: "bg-[#5a6696]",
  reunited: "bg-[#175a54]",
}
export function StatusTag({
  status,
  compact,
  children,
  className,
}: {
  status: SemanticStatus
  compact?: boolean
  children: React.ReactNode
  className?: string
}) {
  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center self-start rounded-full font-semibold whitespace-nowrap text-white",
        compact
          ? "h-6 px-[9px] text-[12px] leading-[18px]"
          : "h-7 px-3 text-[14px] leading-5",
        SEMANTIC_BG[status],
        className
      )}
    >
      {children}
    </span>
  )
}

/** A thin rounded chevron for a disclosure heading (filter groups): points down when closed, up when open. */
export function DisclosureChevron({
  open,
  className,
}: {
  open: boolean
  className?: string
}) {
  return (
    <svg
      viewBox="0 0 20 20"
      width={20}
      height={20}
      fill="none"
      aria-hidden
      className={cn(
        "shrink-0 transition-transform",
        open && "rotate-180",
        className
      )}
    >
      <path
        d="M5 7.5l5 5 5-5"
        stroke="currentColor"
        strokeWidth={1.6}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}
