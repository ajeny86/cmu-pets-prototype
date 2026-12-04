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
