import Link from "next/link"

import { cn } from "@/lib/utils"

/** "‹ Home" back link above a flow page title (prototype `.back`). */
export function BackLink({ href, children, className }: { href: string; children: React.ReactNode; className?: string }) {
  return (
    <Link
      href={href}
      className={cn("self-start text-[13px] leading-[18px] font-semibold text-muted-foreground hover:underline xl:font-bold xl:text-d-title", className)}
    >
      ‹ {children}
    </Link>
  )
}

/** Flow page title: H1 32/35 + muted lede (prototype `.title`); on the computer 48/62 bold with a 19 px lede. */
export function PageTitle({ title, children, className }: { title: React.ReactNode; children?: React.ReactNode; className?: string }) {
  return (
    <div className={className}>
      <h1 className="text-h1 xl:text-[48px] xl:leading-[62px] xl:font-bold xl:tracking-[-1.07px]">{title}</h1>
      {children && <p className="mt-2 text-sm leading-[19px] text-muted-foreground xl:mt-2.5 xl:text-[19px] xl:leading-[28px] xl:tracking-[-0.38px] xl:text-d-secondary">{children}</p>}
    </div>
  )
}
