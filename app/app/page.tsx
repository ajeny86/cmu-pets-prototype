import Image from "next/image"

import { cn } from "@/lib/utils"
import { AskPill } from "@/components/buddy/ai"
import { Clue } from "@/components/buddy/clue"
import { ClueGlass, DesktopTopicCard } from "@/components/buddy/desktop"
import { BagTopicIcon, CareTopicIcon, HeartTopicIcon, PawIcon } from "@/components/buddy/icons"
import { ReadAloud } from "@/components/buddy/read-aloud"
import { RecentActivity } from "@/components/buddy/recent-activity"
import { Screen } from "@/components/buddy/screen"
import { TopicCard } from "@/components/buddy/topic-tile"
import { M_CLUE_GLASS, MBagTopicIcon, MCareTopicIcon, MHeartTopicIcon, MSearchTopicIcon, MTopicRow } from "@/components/buddy/mobile"

/* 01 · Home (Figma 461:461). Three layouts:
   - phone (< 768 px): M · 01 · Home (Figma 1984:34004) — Clue's glass card, the message box, "Try asking me", the
     topics as four white rows;
   - tablet (768–1279 px): a lilac banner with the title, the message box, "Try asking me" and Clue saying hello, then
     four big topic cards — two by two on an upright tablet, in one row from 1024 px;
   - computer (≥ 1280 px): the split workspace, D01 (Figma 1968:14120) — the page (title, "Explore on your own", glass
     topic cards two by two, the person's reports) on the left, AI-Clue's own column on the right (ClueWorkspace). */
export default function HomePage() {
  return (
    <Screen width="wide" className="xl:max-w-[1040px] xl:[body:has([data-clue-column=hidden])_&]:max-w-[1240px]">
      {/* phone: M · 01 · Home (Figma 1984:34004) — Clue's glass card, the message box with "Try asking me", then the
          topics as white rows */}
      <div className="flex flex-col pt-3 md:hidden">
        <MClueHello />
        <div className="mt-5">
          <AskPill />
        </div>
        <h2 className="mt-6 text-[18px] leading-7 font-semibold tracking-[-0.44px] text-[#050133]">Or explore by topic</h2>
        <div className="mt-3.5 flex flex-col gap-3.5">
          <MTopicRow href="/lost-found" icon={<MSearchTopicIcon />} title="Lost & Found" hint="Report or find" />
          <MTopicRow href="/adoption" icon={<MHeartTopicIcon />} title="Adoption" hint="Find a friend" />
          <MTopicRow href="/services" icon={<MCareTopicIcon />} title="Services & Care" hint="Vets & Grooming" />
          <MTopicRow href="/shop" icon={<MBagTopicIcon />} title="Shop" hint="Pet essentials" />
        </div>
      </div>

      <div className="hidden md:block xl:hidden">
        <Hero />
        <div className="mt-6 grid grid-cols-2 gap-4 lg:grid-cols-4 xl:mt-8 xl:gap-5">
          <TopicCard href="/lost-found" tone="navy" icon={<PawIcon className="text-navy" />} title="Lost & Found" subtitle="Report or find a pet" />
          <TopicCard href="/adoption" tone="pink" icon={<HeartTopicIcon />} title="Adoption" subtitle="Find a new friend" />
          <TopicCard href="/services" tone="green" icon={<CareTopicIcon />} title="Services & Care" subtitle="Vets, grooming and more" />
          <TopicCard href="/shop" tone="lilac" icon={<BagTopicIcon />} title="Shop" subtitle="Pet essentials for a happy life" />
        </div>
      </div>
      {/* computer: the visual side of the split workspace (Figma 1968:14130) — AI-Clue works in his own column on the
          right, so the page has no big Clue and no message box of its own */}
      {/* Clue's column hidden (× or the header's AI-Clue): the big AI-Clue comes back to Home */}
      <div className="hidden xl:[body:has([data-clue-column=hidden])_&]:block">
        <DesktopHero />
        <div className="mt-10 grid grid-cols-4 gap-5">
          <DesktopTopicCard href="/lost-found" topic="lost" title="Lost & Found" subtitle="Report or find a pet" />
          <DesktopTopicCard href="/adoption" topic="adoption" title="Adoption" subtitle="Find a new friend" />
          <DesktopTopicCard href="/services" topic="services" title="Services & Care" subtitle="Vets, grooming and more" />
          <DesktopTopicCard href="/shop" topic="shop" title="Shop" subtitle="Pet essentials for a happy life" />
        </div>
      </div>
      <div className="hidden xl:block xl:[body:has([data-clue-column=hidden])_&]:hidden">
        <h1 className="text-[44px] leading-[52px] font-bold tracking-[-0.8px] text-[#10288b]">How can we help you today?</h1>
        <p className="mt-3 text-[18px] leading-[26px] text-d-secondary">One place for every part of pet life.</p>
        <h2 className="mt-10 text-[24px] leading-[32px] font-bold text-d-ink">Explore on your own</h2>
        <div className="mt-5 grid grid-cols-2 gap-5">
          <DesktopTopicCard href="/lost-found" topic="lost" title="Lost & Found" subtitle="Report or find a pet" />
          <DesktopTopicCard href="/adoption" topic="adoption" title="Adoption" subtitle="Find a new friend" />
          <DesktopTopicCard href="/services" topic="services" title="Services & Care" subtitle="Vets, grooming and more" />
          <DesktopTopicCard href="/shop" topic="shop" title="Shop" subtitle="Pet essentials for a happy life" />
        </div>
      </div>
      <RecentActivity />
    </Screen>
  )
}

/** Tablet and desktop: the banner. Clue sits on its bottom edge and says hello: the bubble starts beside his head, at
    the height of his mouth, clear of his ear and the yellow rays. On an upright tablet he comes between the title and
    the message box, as on the phone; from 1024 px he stands beside them. */
function Hero() {
  return (
    // the banner's own picture (soft lilac waves); the gradient under it fills its rounded corners
    <section
      className="relative isolate overflow-hidden rounded-[36px] bg-cover bg-center px-10 pt-10 shadow-[0_12px_32px_rgb(16_40_139/0.06)] xl:rounded-[48px] xl:px-14 xl:pt-12"
      style={{ backgroundImage: "url(/assets/home/hero-bg.webp), linear-gradient(120deg, #f3f1fd 0%, #e9e6fb 55%, #e3dffa 100%)" }}
    >
      {/* upright tablet, as on the phone: the title, Clue saying hello, then the message box;
          from 1024 px Clue stands on the right beside both */}
      <div className="grid [grid-template-areas:'text'_'clue'_'ask'] lg:grid-cols-[minmax(0,1fr)_auto] lg:grid-rows-[auto_1fr] lg:gap-x-6 lg:[grid-template-areas:'text_clue'_'ask_clue'] xl:gap-x-4">
        <div className="[grid-area:text]">
          <h1 className="text-display md:text-[46px] md:leading-[48px] md:tracking-[-1.6px] xl:text-[62px] xl:leading-[64px] xl:tracking-[-2.2px] min-[1440px]:text-[66px] min-[1440px]:leading-[68px] min-[1440px]:tracking-[-2.4px]">
            How can we
            <br />
            help you today?
          </h1>
          <p className="mt-3 text-[16px] leading-[22px] text-sub xl:mt-4 xl:text-[20px] xl:leading-[26px]">
            Find, report and care for pets — all in one place.
          </p>
        </div>

        {/* the bubble hangs off Clue's right side (left 96 %, bottom 46 % of his picture); the padding on the right
            keeps room for it */}
        <div className="justify-self-start pt-12 pr-[236px] [grid-area:clue] lg:self-end lg:justify-self-end xl:pr-[318px]">
          <div className="relative w-fit">
            <Clue state="hello" width={200} alt="" className="block drop-shadow-[0_14px_18px_rgb(91_75_196/0.18)] xl:hidden" />
            <Clue state="hello" width={296} alt="" priority className="hidden drop-shadow-[0_16px_22px_rgb(91_75_196/0.2)] xl:block" />
            <div className="speech-left speech-clue absolute bottom-[46%] left-[96%] z-10 w-[244px] rounded-[28px] rounded-bl-none bg-white px-6 pt-5 pb-6 xl:w-[330px] xl:rounded-[36px] xl:rounded-bl-none xl:px-9 xl:pt-8 xl:pb-9">
              <h2 className="text-[22px] leading-[26px] font-extrabold tracking-[-0.6px] text-navy xl:text-[32px] xl:leading-[36px] xl:tracking-[-0.9px]">
                Hi! I’m <em className="text-pink-ink not-italic">Clue</em>.
              </h2>
              <p className="mt-2.5 text-[15px] leading-[22px] text-sub xl:mt-4 xl:text-[19px] xl:leading-[28px]">
                I’ll help you find the right information step by step.
              </p>
            </div>
          </div>
        </div>

        <div className="mt-6 max-w-[580px] pb-10 [grid-area:ask] xl:mt-9 xl:pb-14">
          <AskPill className="xl:min-h-[68px] xl:pl-7" />
        </div>
      </div>
    </section>
  )
}

/** Computer, Clue's column hidden: the Home it was before the split workspace — the big glass AI-Clue on the left
    and his liquid-glass speech, the message box under it. */
function DesktopHero() {
  return (
    <section className="relative -mt-2 min-h-[530px]">
      <div className="absolute top-[27px] -left-[58px] size-[320px]" aria-hidden>
        <span className="absolute top-[16px] -left-[32px] size-[384px] rounded-full bg-[radial-gradient(circle,rgb(196_178_240/0.35)_0%,rgb(190_232_214/0.25)_45%,transparent_70%)] blur-[6px]" />
        <span className="absolute top-[392px] left-[76px] h-6 w-[176px] rounded-[50%] bg-[radial-gradient(closest-side,rgb(120_190_160/0.32),transparent)]" />
        <ClueGlass width={320} priority className="absolute top-[64px] left-0 -scale-x-100" />
      </div>
      {/* soft colour behind the speech, so its liquid glass has something to bend: Clue's own lilac, mint and pink */}
      <span aria-hidden className="absolute top-[30px] left-[540px] size-[240px] rounded-full bg-[rgb(196_178_240/0.3)] blur-[52px]" />
      <span aria-hidden className="absolute top-[190px] left-[330px] size-[190px] rounded-full bg-[rgb(170_225_205/0.28)] blur-[48px]" />
      <span aria-hidden className="absolute top-[210px] left-[640px] size-[150px] rounded-full bg-[rgb(240_190_235/0.24)] blur-[44px]" />
      {/* centred on Clue (the row is items-center in Figma): 27 + (320 − 256) / 2.
          Liquid glass: see-through and frosted, a bright rim along the top, a faint lilac edge, a soft shadow under it */}
      <div className="absolute top-[59px] left-[310px] flex h-[256px] w-[451px] flex-col gap-4 px-7 py-6">
        {/* the speech and its tail are ONE piece of glass (the tail points at Clue from the lower left): one outline,
            one frosted white fill, one rim and one shadow — so no seam where the tail meets the speech */}
        <span aria-hidden className="pointer-events-none absolute top-0 -left-[47px] h-[256px] w-[498px]">
          <svg width="498" height="256" viewBox="0 0 498 256" className="absolute inset-0 overflow-visible">
            <defs>
              <filter id="speech-shadow" x="-20%" y="-20%" width="140%" height="160%">
                <feGaussianBlur stdDeviation="16" />
              </filter>
            </defs>
            <path d={SPEECH} fill="rgb(101 80 128)" opacity="0.13" transform="translate(0 16)" filter="url(#speech-shadow)" />
          </svg>
          {/* the glass: frosted white, the light catching its top left, a whisper of lilac low down */}
          <span
            className={cn("absolute inset-0", GLASS_FILL)}
            style={{
              clipPath: `path('${SPEECH}')`,
              backgroundImage:
                "radial-gradient(120% 80% at 18% 0%, rgb(255 255 255 / 0.8), transparent 55%), linear-gradient(180deg, transparent 60%, rgb(204 188 232 / 0.12)), linear-gradient(135deg, rgb(255 255 255 / 0.7) 0%, rgb(255 255 255 / 0.45) 55%, rgb(250 248 255 / 0.55) 100%)",
            }}
          />
          {/* the rim: a thin lilac edge, bright white along the top */}
          <svg width="498" height="256" viewBox="0 0 498 256" className="absolute inset-0 overflow-visible">
            <defs>
              <linearGradient id="speech-light" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" stopColor="#fff" stopOpacity="0.95" />
                <stop offset="0.35" stopColor="#fff" stopOpacity="0" />
              </linearGradient>
              <clipPath id="speech-inside">
                <path d={SPEECH} />
              </clipPath>
            </defs>
            <path d={SPEECH} fill="none" stroke="#ccbce8" strokeOpacity="0.75" strokeWidth="1.2" />
            <path d={SPEECH} fill="none" stroke="url(#speech-light)" strokeWidth="3" clipPath="url(#speech-inside)" />
          </svg>
        </span>
        <div className="relative flex items-center gap-3">
          {/* computer: his name as in Figma — "AI-Clue" (phone and tablet keep "Clue") */}
          <p className="text-[20px] leading-[28px] font-bold text-[#a133e5]">Hi, I’m AI-Clue.</p>
          <ReadAloud text={`Hi, I’m AI-Clue. How can I help you today? ${SUB}`} />
        </div>
        <h1 className="relative text-[48px] leading-[56px] font-bold text-[#10288b]">
          How can I help
          <br />
          you today?
        </h1>
        <p className="relative text-[17px] leading-[26px] text-[#514b7a]">{SUB}</p>
      </div>
      {/* in the flow, not pinned: when AI-Clue answers under the message box, the hero grows and the topic cards move
          down instead of covering the answer (530 px high as in Figma until then) */}
      <div className="pointer-events-none relative ml-[379px] w-[800px] pt-[355px]">
        <div className="pointer-events-auto">
          <AskPill />
        </div>
      </div>
    </section>
  )
}

const SUB = "Find, report and care for pets — all in one place."

/** The speech with its tail, in one outline: the 451 × 256 speech (32 px corners) starts 47 px in, the tail's tip is at
    the left edge, low down (Figma: AI speech · Lower left tail, 48 × 38) */
const SPEECH =
  "M79 0H466A32 32 0 0 1 498 32V224A32 32 0 0 1 466 256H79A32 32 0 0 1 47 224V223C34 217 20 212 2 210C18 207 31 199 47 187V32A32 32 0 0 1 79 0Z"

/** Liquid glass (Apple-style plates): a see-through white that blurs and brightens what's behind it */
const GLASS_FILL =
  "bg-[linear-gradient(135deg,rgb(255_255_255/0.62)_0%,rgb(255_255_255/0.34)_55%,rgb(246_240_255/0.46)_100%)] backdrop-blur-[18px] backdrop-saturate-[1.8]"

/** Phone: Clue says hello on a lilac glass card — the sparkles, "Hi! I’m Clue." and what he does on the left, Clue
    himself on the right (Figma 1984:34078). */
function MClueHello() {
  return (
    <section className={cn("relative flex min-h-[179px] items-center rounded-[32px] py-5 pr-[124px] pl-[17px]", M_CLUE_GLASS)}>
      <div className="flex flex-col">
        <Image src="/assets/mobile/sparkles.svg" alt="" width={33} height={32} className="mb-1 ml-0.5" />
        <h2 className="text-[18px] leading-9 font-bold tracking-[-0.44px] text-[#101036]">
          Hi! I’m <span className="look-fluffy">Clue</span>
          <span className="look-glass">AI-Clue</span>.
        </h2>
        <p className="text-[14px] leading-[19px] tracking-[-0.5px] text-[#514b7a]">
          Tell me what you need. I’ll help you find the right information and guide you step by step.
        </p>
      </div>
      <Image src="/assets/mobile/clue-hello.png" alt="" width={112} height={102} priority className="look-fluffy absolute top-[52px] right-3 h-[102px] w-[112px] -scale-x-100" />
      {/* Settings → the glass look: the glass AI-Clue waves instead */}
      <Image src="/assets/desktop/clue-welcome.png" alt="" width={108} height={108} className="look-glass absolute top-[46px] right-3 size-[108px]" />
    </section>
  )
}
