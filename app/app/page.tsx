import { AskPill, ClueGreeting } from "@/components/buddy/ai"
import { Clue } from "@/components/buddy/clue"
import { BagTopicIcon, CareTopicIcon, HeartTopicIcon, PawIcon, SearchTopicIcon } from "@/components/buddy/icons"
import { RecentActivity } from "@/components/buddy/recent-activity"
import { Screen } from "@/components/buddy/screen"
import { TopicCard, TopicTile } from "@/components/buddy/topic-tile"

/* 01 · Home (Figma 461:461). Three layouts:
   - phone (< 768 px): the Figma screen — title, Clue's greeting, the message box, "Try asking me", four small tiles;
   - tablet (768–1279 px) and desktop (≥ 1280 px): a lilac banner with the title, the message box, "Try asking me" and
     Clue saying hello, then four big topic cards — two by two on an upright tablet, in one row from 1024 px. */
export default function HomePage() {
  return (
    <Screen width="wide" className="xl:max-w-[1240px]">
      <div className="md:hidden">
        <div className="pt-[22px]">
          <h1 className="text-display">
            How can we
            <br />
            help you today?
          </h1>
          <p className="mt-2 max-w-[220px] text-sm leading-[19px] text-muted-foreground">Everything for you and your pet, in one place.</p>
        </div>

        <div className="mt-[26px] flex flex-col gap-3.5">
          <ClueGreeting />
          <AskPill />
        </div>

        <h2 className="mt-[30px] text-lg font-extrabold tracking-[-0.4px]">Or explore by topic</h2>
        <div className="mt-3 grid grid-cols-2 gap-2.5">
          <TopicTile href="/lost-found" tone="navy" icon={<SearchTopicIcon />} title="Lost & Found" subtitle="Report or find" />
          <TopicTile href="/adoption" tone="pink" icon={<HeartTopicIcon />} title="Adoption" subtitle="Find a friend" />
          <TopicTile href="/services" tone="green" icon={<CareTopicIcon />} title="Services & Care" subtitle="Vets & grooming" />
          <TopicTile href="/shop" tone="lilac" icon={<BagTopicIcon />} title="Shop" subtitle="Pet essentials" />
        </div>
      </div>

      <div className="hidden md:block">
        <Hero />
        <div className="mt-6 grid grid-cols-2 gap-4 lg:grid-cols-4 xl:mt-8 xl:gap-5">
          <TopicCard href="/lost-found" tone="navy" icon={<PawIcon className="text-navy" />} title="Lost & Found" subtitle="Report or find a pet" />
          <TopicCard href="/adoption" tone="pink" icon={<HeartTopicIcon />} title="Adoption" subtitle="Find a new friend" />
          <TopicCard href="/services" tone="green" icon={<CareTopicIcon />} title="Services & Care" subtitle="Vets, grooming and more" />
          <TopicCard href="/shop" tone="lilac" icon={<BagTopicIcon />} title="Shop" subtitle="Pet essentials for a happy life" />
        </div>
      </div>
      <RecentActivity />
    </Screen>
  )
}

/** Tablet and desktop: the banner. Clue sits on its bottom edge and says hello — above him on a tablet, beside him on
    a desktop. */
function Hero() {
  return (
    // the banner's own picture (soft lilac waves); the gradient under it fills its rounded corners
    <section
      className="relative isolate overflow-hidden rounded-[36px] bg-cover bg-center px-10 pt-10 shadow-[0_12px_32px_rgb(16_40_139/0.06)] xl:rounded-[48px] xl:px-14 xl:pt-12"
      style={{ backgroundImage: "url(/assets/home/hero-bg.webp), linear-gradient(120deg, #f3f1fd 0%, #e9e6fb 55%, #e3dffa 100%)" }}
    >
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-end gap-6 xl:gap-4">
        <div className="pb-10 xl:pb-14">
          <h1 className="text-display md:text-[46px] md:leading-[48px] md:tracking-[-1.6px] xl:text-[66px] xl:leading-[68px] xl:tracking-[-2.4px]">
            How can we
            <br />
            help you today?
          </h1>
          <p className="mt-3 text-[16px] leading-[22px] text-sub xl:mt-4 xl:text-[20px] xl:leading-[26px]">
            Find, report and care for pets — all in one place.
          </p>
          <div className="mt-6 max-w-[580px] xl:mt-9">
            <AskPill className="xl:min-h-[68px] xl:pl-7" />
          </div>
        </div>

        <div className="flex flex-col items-end xl:flex-row xl:items-start">
          <div className="speech-left relative z-10 order-first mb-2 max-w-[270px] rounded-[28px] bg-white px-7 pt-6 pb-7 xl:order-last xl:mt-24 xl:-ml-14 xl:max-w-[330px] xl:rounded-[32px] xl:px-9 xl:pt-8 xl:pb-9">
            <h2 className="text-[24px] leading-[28px] font-extrabold tracking-[-0.6px] text-navy xl:text-[30px] xl:leading-[34px] xl:tracking-[-0.8px]">
              Hi! I’m <em className="text-pink-ink not-italic">Clue</em>.
            </h2>
            <p className="mt-3 text-[15px] leading-[23px] text-sub xl:mt-4 xl:text-[17px] xl:leading-[27px]">
              I’ll help you find the right information step by step.
            </p>
          </div>
          <Clue state="hello" width={200} alt="" className="-mr-2 drop-shadow-[0_14px_18px_rgb(91_75_196/0.18)] xl:hidden" />
          <Clue state="hello" width={330} alt="" priority className="hidden drop-shadow-[0_16px_22px_rgb(91_75_196/0.2)] xl:block" />
        </div>
      </div>
    </section>
  )
}
