import { Check, Cloud, HardDrive, Minus, Plus } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import editorScreenshot from "@/components/landing/editor.webp";
import { FlickerImage } from "@/components/landing/flicker-image";
import { HeroDemo } from "@/components/landing/hero-demo";
import { CatCard } from "@/components/landing/cat-card";
import { MindmapPlayground } from "@/components/landing/mindmap-playground";
import { FeatureVideo } from "@/components/landing/feature-video";
import { Window } from "@/components/landing/membership-features";
import { Button, Kbd } from "@/components/kit";
import { FREE_INCLUDES, MEMBERSHIP, MEMBERSHIP_INCLUDES } from "@/lib/billing/plan";
import { Reveal } from "@/components/motion/reveal";
import { cn } from "@/lib/utils";
import { Panda } from "@/components/buddy/panda";
import { JsonLd, ORGANIZATION, siteUrl } from "@/components/seo/json-ld";
import { PixelScene } from "@/components/landing/pixel/pixel-scene";
import {
  DOT_GRID,
  INNER,
  OUTER,
  SignedOutLinks,
  SiteFooter,
  SiteHeader,
  linkFocus,
} from "@/components/landing/site-chrome";

/**
 * The landing page. src/proxy.ts serves it at "/" to visitors without a
 * session (signed-in people get their drawings there instead), and it is
 * always reachable at /welcome. It reads no request data, so it's built once
 * as static HTML. The price comes from src/lib/billing/plan.ts.
 */

export const metadata: Metadata = {
  title: { absolute: "Studiables: sketch it, paste it, check it" },
  description:
    `An infinite canvas for notes, math and chemistry, free in your browser with no account. The membership, ${MEMBERSHIP.price} ${MEMBERSHIP.per}, keeps your drawings in your account and adds AI math checks, math, physics and chemistry tools, flashcards and drawing live with classmates.`,
  // Signed out, "/" shows this page (src/proxy.ts): that's the address to index.
  alternates: { canonical: "/" },
};

/** Who and what this is, for search engines: the organization, the site, and the app. */
const STRUCTURED = {
  "@context": "https://schema.org",
  "@graph": [
    ORGANIZATION,
    { "@type": "WebSite", "@id": siteUrl("/#website"), name: "Studiables", url: siteUrl("/"), publisher: { "@id": ORGANIZATION["@id"] } },
    {
      "@type": "SoftwareApplication",
      name: "Studiables",
      url: siteUrl("/"),
      applicationCategory: "EducationalApplication",
      operatingSystem: "Web browser",
      description: "An infinite canvas for notes, math and chemistry, free in your browser with no account.",
      publisher: { "@id": ORGANIZATION["@id"] },
      offers: [
        { "@type": "Offer", name: "Free", price: "0", priceCurrency: "USD" },
        { "@type": "Offer", name: MEMBERSHIP.productName, price: (MEMBERSHIP.unitAmount / 100).toFixed(2), priceCurrency: "USD" },
      ],
    },
  ],
};

const TOOLS = [
  { name: "Pen", keys: ["P"], text: "Ink that follows pen pressure, plus a marker and a highlighter." },
  {
    name: "Shapes",
    keys: ["R", "O", "Y", "L", "A"],
    text: "Rectangles, ellipses, lines and arrows, plus twenty more: triangles, stars, cubes, clouds, speech bubbles. Turn on Sketchy for a hand-drawn look.",
  },
  { name: "Text", keys: ["T"], text: "Type in handwriting, sans or mono." },
  {
    name: "Images and video",
    keys: ["I"],
    text: "Paste or drop a screenshot, a GIF or a short video clip. GIFs keep moving; click a video to play it.",
  },
  { name: "Lasso", keys: ["S"], text: "Loop around anything to move, copy or check it." },
  { name: "Pan and zoom", keys: ["H", "Space"], text: "Drag the page around, pinch, or scroll with Ctrl or ⌘ held." },
  {
    name: "Equations",
    keys: ["M"],
    text: "Type LaTeX, or chemistry like 2H2 + O2 -> 2H2O, and it's typeset on the page.",
  },
  {
    name: "Graphs",
    keys: ["G"],
    text: "Plot functions, parametric and polar curves, tangents and areas, with sliders. Or a 3D surface that turns as you drag it.",
  },
  {
    name: "Number lines and grids",
    keys: ["B", "J"],
    text: "Click to plot points, shade an inequality like −2 < x ≤ 3, or join points into a shape and read its area.",
  },
  {
    name: "Code blocks",
    keys: ["Q"],
    text: "Python, JavaScript, Java, SQL and more, coloured on the page. Run Python and JavaScript right there and keep the output.",
  },
  { name: "Mind maps", keys: ["N"], text: "Draw branches and links straight onto the map, or write it as a few lines of code. Each stroke is written into the code for you." },
  {
    name: "To-do boards",
    keys: ["K"],
    text: "To do, Doing and Done columns right next to your notes. Drag a card along as you work through it.",
  },
];

const TOGETHER = [
  {
    title: "Draw together, live",
    text: "Share a drawing with a link. Everyone on it sees each stroke land and each cursor move, and talks it through in the chat beside it. Undo only takes back your own work. Give edit or view access; only members can open shared drawings.",
  },
  {
    title: "Chemistry at hand",
    text: "Molar masses with a grams-to-moles converter, a balancer that handles ions and half equations, and a periodic table with IUPAC atomic weights. Put any result on the canvas.",
  },
  {
    title: "Flashcards from your notes",
    text: "Select part of a drawing and choose Flashcard: your work becomes the answer. Each card comes back just before you'd forget it, sooner if you didn't know it.",
  },
  {
    title: "Study buddies",
    text: "Little pandas keep you company and keep count. They cheer when you reach your daily goal or finish a to-do card, nap when you stop, and dress up as you level up. Study enough and wild pandas, some of them rare, wander onto your drawings: battle one and offer bamboo to keep it.",
  },
];

const ASK_STEPS = [
  {
    title: "Loop around it",
    text: "Draw a loop with the lasso round the line you're stuck on, and choose Ask AI.",
  },
  {
    title: "Ask what you need",
    text: "Explain this, check my work, or just a hint. Follow up in your own words.",
  },
  {
    title: "Keep the answer",
    text: "Put it on the canvas as a note. The chat stays with the drawing for next time.",
  },
];

const SPACE_POINTS = [
  {
    title: "Goals with an AI tutor",
    text: "Say what you want to learn, or show it your homework or a flashcard deck. The tutor splits it into steps; a test on each step marks it mastered.",
    bg: "bg-pastel-lavender",
  },
  {
    title: "Timed tests",
    text: "Give a test a time limit and practise against the clock. The countdown sits at the top; your time is in the results.",
    bg: "bg-pastel-peach",
  },
  {
    title: "Courses, a clock and a Pomodoro",
    text: "File notes and goals under each subject, see how far through the week you are, and focus in 25-minute blocks.",
    bg: "bg-pastel-mint",
  },
];

const CHECK_STEPS = [
  {
    title: "Press Check math",
    text: "It's at the top of every drawing, and on the toolbar above anything you select.",
  },
  { title: "Loop around the working", text: "Handwriting, typed text and pasted screenshots all work." },
  { title: "Read the verdict", text: "See what was read, which steps hold up, and what the wrong line should be." },
  { title: "Keep it on the page", text: "Add note to canvas writes the verdict next to your work." },
];

const SAVE_STEPS = [
  {
    when: "Instantly",
    text: "Each stroke, shape, line of text and pasted image is kept in your browser until your account has it.",
  },
  {
    when: "A moment later",
    text: "It reaches your account, ready on any device you log in from, and on the screens of anyone you share it with.",
  },
  {
    when: "If something goes wrong",
    text: "Offline, or closed the tab too soon? Unsynced changes come back the next time you open the drawing. If browser storage fills up, Studiables clears copies the server already has and keeps saving.",
  },
];

function SectionHeading({ id, children }: { id: string; children: React.ReactNode }) {
  return (
    <h2 id={id} className="headline text-[36px] leading-[1.08] text-balance sm:text-[46px]">
      {children}
    </h2>
  );
}

/** A cursor arrow with its owner's name, as collaborators see each other. */
function Cursor({ name, color, className }: { name: string; color: string; className: string }) {
  return (
    <span className={cn("absolute flex flex-col items-start", className)}>
      <svg width="16" height="22" viewBox="0 0 16 22" className="drop-shadow-sm">
        <path d="M1 1v17l4.6-4.4 3 6.8 3-1.3-2.9-6.5h6.3z" fill={color} stroke="#fff" strokeWidth="1.5" strokeLinejoin="round" />
      </svg>
      <span className="ml-3 -mt-1 rounded-md px-2 py-0.5 text-xs font-bold text-[#fff]" style={{ backgroundColor: color }}>
        {name}
      </span>
    </span>
  );
}

/** A still from a shared drawing: two people at work, a balanced equation, a flashcard made from it. */
function TogetherScene() {
  return (
    <div
      aria-hidden
      className="relative overflow-hidden box p-6 sm:min-h-[460px] sm:p-10"
      style={DOT_GRID}
    >
      <p className="inline-block rounded-lg bg-grey-900 px-3 py-1.5 text-xs font-semibold text-white">
        CuSO<sub>4</sub>·5H<sub>2</sub>O = 249.677 g/mol
      </p>
      <p className="mt-10 font-serif text-[26px] whitespace-nowrap text-grey-900 sm:text-[34px]">
        4Fe + 3O<sub>2</sub> <span className="px-1">⟶</span> 2Fe<sub>2</sub>O<sub>3</sub>
      </p>
      <svg viewBox="0 0 300 24" className="mt-1 h-5 w-[230px] sm:w-[300px]" fill="none">
        <path d="M4 14 C 60 6, 140 20, 296 9" stroke="#277c78" strokeWidth="4" strokeLinecap="round" />
      </svg>
      <Cursor name="Maya" color="#277c78" className="top-[160px] left-[66%] sm:top-[150px] sm:left-[62%]" />

      <svg viewBox="0 0 220 110" className="mt-8 h-[90px] w-[180px] sm:h-[110px] sm:w-[220px]" fill="none">
        <path d="M6 55 H214 M110 6 V104" stroke="#b3b3b3" strokeWidth="1.5" />
        <path
          d="M6 55 C 30 10, 52 10, 76 55 S 122 100, 146 55 S 192 10, 214 40"
          stroke="#3f82b2"
          strokeWidth="3.5"
          strokeLinecap="round"
        />
      </svg>
      <Cursor name="Alex" color="#c94736" className="top-[250px] left-[40%] sm:top-[300px] sm:left-[30%]" />

      <div className="absolute right-[318px] bottom-9 z-10 hidden w-16 sm:block">
        <span className="absolute bottom-[calc(100%+6px)] left-1/2 w-max -translate-x-1/2 rounded-full border bg-card px-3 py-1.5 font-mono text-[12px] text-grey-900 shadow-float">
          4 days in a row!
        </span>
        <Panda color="#c94736" accessories={["scarf", "glasses"]} />
      </div>
      <div className="relative mt-8 flex max-w-[260px] flex-col gap-1.5 sm:absolute sm:top-8 sm:right-8 sm:mt-0">
        <p className="self-start rounded-2xl rounded-bl-md bg-beige-100 px-3.5 py-2 text-sm">
          <span className="block text-xs font-bold text-red">Alex</span>
          Why 2Fe₂O₃ and not Fe₂O₃?
        </p>
        <p className="self-end rounded-2xl rounded-br-md bg-green px-3.5 py-2 text-sm text-white">Count the oxygens on each side</p>
      </div>

      <div className="relative mt-8 ml-auto w-full max-w-[270px] box p-4 shadow-float sm:absolute sm:right-8 sm:bottom-8 sm:mt-0 sm:w-[270px]">
        <p className="text-xs text-grey-500">Flashcard</p>
        <p className="mt-1 text-[15px] leading-snug font-bold">Balance the rusting of iron</p>
        <div className="mt-4 grid grid-cols-3 gap-1.5 text-center text-[11px] font-bold text-white">
          <span className="rounded-md bg-red py-1.5">
            Again
            <span className="block font-normal opacity-80">10 min</span>
          </span>
          <span className="rounded-md bg-grey-900 py-1.5">
            Good
            <span className="block font-normal opacity-80">1 day</span>
          </span>
          <span className="rounded-md bg-green py-1.5">
            Easy
            <span className="block font-normal opacity-80">3 days</span>
          </span>
        </div>
      </div>
    </div>
  );
}

export default function WelcomePage() {
  return (
    <div className="flex min-h-dvh flex-col">
      <JsonLd data={STRUCTURED} />
      <SiteHeader account={<SignedOutLinks />} />

      <main className="flex-1">
        {/* ------------------------------------------------------------ hero: a piece of canvas */}
        <section aria-labelledby="hero-title" className="px-3 pt-3 sm:px-6 sm:pt-6">
          <div className="relative mx-auto max-w-[1392px] overflow-hidden box" style={DOT_GRID}>
            <div className="grid grid-cols-[minmax(0,1fr)] gap-12 px-5 pt-10 pb-14 sm:px-12 sm:pt-16 sm:pb-20 xl:grid-cols-[minmax(0,1fr)_632px] xl:items-center xl:gap-10 xl:px-16 xl:pb-24">
              <div>
                <div aria-hidden className="mb-8 grid size-20 place-items-center rounded-xl border bg-card text-[44px] leading-none sm:size-24 sm:text-[52px]">
                  ✏️
                </div>
                <h1
                  id="hero-title"
                  className="headline text-[52px] leading-[0.98] sm:text-[76px] xl:text-[88px]"
                >
                  <span className="block">Sketch it,</span>
                  <span className="block">paste it,</span>
                  <span className="block">check it</span>
                </h1>
                <p className="mt-7 max-w-[30rem] border-l-[3px] border-grey-900 pl-4 text-lg leading-relaxed text-grey-500 sm:text-xl sm:leading-relaxed">
                  An infinite canvas for notes, math and chemistry. Write by hand or paste a screenshot, loop around your
                  working, and AI checks each step.
                </p>
                <div className="mt-9 flex flex-wrap items-center gap-3">
                  <Button asChild size="xl">
                    <Link href="/local/new">Start drawing</Link>
                  </Button>
                  <Button asChild variant="secondary" size="xl">
                    <Link href="/pricing">See the membership</Link>
                  </Button>
                </div>
                <p className="mt-4 max-w-[30rem] text-sm leading-relaxed text-grey-500">
                  Free, with no account: drawings save in your browser. Math checks, chemistry tools and drawing with
                  classmates come with the membership, {MEMBERSHIP.price} {MEMBERSHIP.per}.
                </p>
              </div>

              <HeroDemo />
            </div>

            {/* The editor's zoom control, for the feel of the real thing */}
            <div
              aria-hidden
              className="absolute right-5 bottom-5 hidden items-center gap-5 rounded-lg bg-white px-3.5 py-2 text-sm shadow-float md:flex"
            >
              <Minus className="size-4" />
              <span className="tabular-nums">100%</span>
              <Plus className="size-4" />
            </div>
          </div>
        </section>

        {/* Four small evenings in pixel art: fireflies, a lamp in the snow, lanterns over the city, a cat at a rainy window. */}
        <section aria-hidden className="px-3 pt-3 sm:px-6" data-testid="pixel-strip">
          <div className="mx-auto grid max-w-[1392px] grid-cols-2 gap-3 lg:grid-cols-4">
            {(["fireflies", "lamp", "lanterns", "window"] as const).map((scene) => (
              <div key={scene} className="overflow-hidden rounded-xl border">
                <PixelScene scene={scene} className="aspect-square" />
              </div>
            ))}
          </div>
        </section>

        {/* ------------------------------------------------------------ tools */}
        <section aria-labelledby="tools-title" className={cn(OUTER, "py-20 sm:py-28")}>
          <div className={INNER}>
            <div className="grid gap-10 lg:grid-cols-[minmax(0,24rem)_minmax(0,1fr)] lg:gap-16">
              <Reveal>
                <SectionHeading id="tools-title">A canvas that keeps going</SectionHeading>
                <p className="mt-4 text-lg leading-relaxed text-grey-500">
                  Pan in any direction and zoom from a whole page of notes down to a single digit. There&apos;s no edge
                  to run into.
                </p>
                <CatCard cat="teacher" says="Ha~ more room!" reaction="stars" tilt="rotate-2" className="mt-10" />
              </Reveal>
              <dl className="grid gap-x-10 gap-y-7 sm:grid-cols-2 xl:grid-cols-3">
                {TOOLS.map((tool, i) => (
                  <Reveal key={tool.name} delay={(i % 3) * 0.06}>
                    <dt className="flex flex-wrap items-center gap-x-2.5 gap-y-1 font-bold">
                      {tool.name}
                      <span className="flex gap-1">
                        {tool.keys.map((key) => (
                          <Kbd key={key}>{key}</Kbd>
                        ))}
                      </span>
                    </dt>
                    <dd className="mt-1.5 text-[15px] leading-relaxed text-grey-500">{tool.text}</dd>
                  </Reveal>
                ))}
              </dl>
            </div>

            <Reveal className="mt-14">
              {/* Its edge flutters a little near the cursor; it opens a drawing. */}
              <FlickerImage
                src={editorScreenshot}
                alt="The canvas editor: a worked example card with a red note, handwritten working with a boxed answer and a tick, a graph of two lines meeting at (3, 16), a code block that checks the answer, a sticky note, and the tool dock."
                sizes="(min-width: 1392px) 1216px, (min-width: 640px) calc(100vw - 144px), calc(100vw - 64px)"
                href="/local/new"
                label="Start drawing"
              />
            </Reveal>
          </div>
        </section>

        {/* ------------------------------------------------------------ graphs and code, free */}
        <section aria-labelledby="graph-title" className={cn(OUTER, "pb-20 sm:pb-28")}>
          <div className={INNER}>
            <Reveal className="max-w-[40rem]">
              <SectionHeading id="graph-title">Graph it, then run it</SectionHeading>
              <p className="mt-4 text-lg leading-relaxed text-grey-500">
                Graphs, number lines and code live on the same page as your notes, and they&apos;re free. Change a line and
                the picture follows.
              </p>
            </Reveal>
            <div className="mt-12 grid gap-10 lg:grid-cols-2 lg:gap-8">
              <Reveal>
                <Window>
                  <FeatureVideo
                    name="graphs"
                    label="A graph becomes the 3D surface z = sin(x) cos(y) and turns as it's dragged; then a number line gets two points and the interval −2 < x ≤ 3, shown as (−2, 3]."
                  />
                </Window>
                <h3 className="mt-5 font-bold">Graphs in 2D and 3D</h3>
                <p className="mt-1.5 text-[15px] leading-relaxed text-grey-500">
                  Curves with tangents and areas, surfaces you can turn, and number lines that write the interval for you.
                </p>
              </Reveal>
              <Reveal delay={0.06}>
                <Window>
                  <FeatureVideo
                    name="code"
                    label="A code block in JavaScript works out how far something falls after 1 to 4 seconds; Run shows 4.9, 19.6, 44.1 and 78.5 metres, and the block lands on the canvas with its output."
                  />
                </Window>
                <h3 className="mt-5 font-bold">Code that runs on the page</h3>
                <p className="mt-1.5 text-[15px] leading-relaxed text-grey-500">
                  Write Python or JavaScript beside your working, run it, and keep the output on the canvas.
                </p>
              </Reveal>
            </div>
          </div>
        </section>

        {/* ------------------------------------------------------------ a mind map to play with */}
        <section aria-labelledby="mindmap-title" className={cn(OUTER, "pb-20 sm:pb-28")}>
          <div className={cn(INNER, "grid items-center gap-10 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-14")}>
            <Reveal>
              <SectionHeading id="mindmap-title">Open up a mind map</SectionHeading>
              <p className="mt-4 text-lg leading-relaxed text-grey-500">
                Every idea on this one is hidden. Click a question mark to open it, and the ideas under it grow out. Can you find all of them?
              </p>
              <p className="mt-4 leading-relaxed text-grey-500">
                In the app, mind maps are written as a few lines of code or drawn straight onto the map, in seven layouts and seven styles. You can
                practise them the same way: every idea hidden, opened one at a time, with a score at the end.
              </p>
            </Reveal>
            <Reveal delay={0.06}>
              <MindmapPlayground />
            </Reveal>
          </div>
        </section>

        {/* ------------------------------------------------------------ checking */}
        <section aria-labelledby="check-title" className={cn(OUTER, "pb-20 sm:pb-28")}>
          <div className={INNER}>
            {/* Room on the right for the cat's speech bubble, which hangs past its card. */}
            <Reveal className="flex flex-col gap-8 lg:flex-row lg:items-end lg:justify-between">
              <div className="max-w-[40rem]">
                <SectionHeading id="check-title">Find the step that went wrong</SectionHeading>
                <p className="mt-4 text-lg leading-relaxed text-grey-500">
                  A right or wrong answer only gets you so far. Studiables reads your working line by line, marks each
                  step, and shows what the line that slipped should say.
                </p>
              </div>
              <CatCard cat="judging" says="Step 3? Really?" className="lg:mr-36" />
            </Reveal>

            <ol className="mt-12 grid gap-x-10 gap-y-9 sm:grid-cols-2 xl:grid-cols-4">
              {CHECK_STEPS.map((step, i) => (
                <Reveal as="li" key={step.title} delay={i * 0.06}>
                  <span className="grid size-8 place-items-center rounded-full bg-grey-900 text-sm font-bold text-white">
                    {i + 1}
                  </span>
                  <h3 className="mt-4 font-bold">{step.title}</h3>
                  <p className="mt-1.5 text-[15px] leading-relaxed text-grey-500">{step.text}</p>
                </Reveal>
              ))}
            </ol>
          </div>
        </section>

        {/* ------------------------------------------------------------ AI chat */}
        <section aria-labelledby="ask-title" className={cn(OUTER, "pb-20 sm:pb-28")}>
          <div className={INNER}>
            <div className="grid gap-12 lg:grid-cols-[minmax(0,24rem)_minmax(0,1fr)] lg:items-center lg:gap-16">
              <Reveal>
                <SectionHeading id="ask-title">Stuck? Loop it and ask</SectionHeading>
                <p className="mt-4 text-lg leading-relaxed text-grey-500">
                  An AI tutor sits beside your drawing and sees exactly what you circled.
                </p>
                <ol className="mt-8 space-y-6">
                  {ASK_STEPS.map((step, i) => (
                    <li key={step.title} className="flex gap-4">
                      <span className="grid size-8 shrink-0 place-items-center rounded-full bg-grey-900 text-sm font-bold text-white">
                        {i + 1}
                      </span>
                      <div>
                        <h3 className="font-bold">{step.title}</h3>
                        <p className="mt-1 text-[15px] leading-relaxed text-grey-500">{step.text}</p>
                      </div>
                    </li>
                  ))}
                </ol>
                <p className="mt-8 text-[15px] text-grey-500">
                  Part of the{" "}
                  <Link href="/pricing" className="font-semibold text-grey-900 underline underline-offset-4 hover:text-green">
                    membership
                  </Link>
                  .
                </p>
              </Reveal>
              <Reveal>
                <Window>
                  <FeatureVideo
                    name="ai-chat"
                    label="The lasso goes round three lines of algebra and Ask AI opens a chat with a picture of them. Check my work: while the AI thinks, a line scans the picture; then it answers that line 2 slips and x is 4, and the answer goes onto the canvas as a sticky note."
                  />
                </Window>
              </Reveal>
            </div>
          </div>
        </section>

        {/* ------------------------------------------------------------ together + study */}
        {/* ------------------------------------------------------------ the study space */}
        <section aria-labelledby="space-title" className={cn(OUTER, "pb-20 sm:pb-28")}>
          <div className={INNER}>
            <Reveal className="grid gap-10 lg:grid-cols-[minmax(0,26rem)_minmax(0,1fr)] lg:items-center lg:gap-16">
              <div>
                <SectionHeading id="space-title">A study space that&apos;s yours</SectionHeading>
                <p className="mt-4 text-lg leading-relaxed text-grey-500">
                  Your courses, your goals and this week, on one page under a cover you pick. Light or dark, as you like it.
                </p>
                <ul className="mt-8 grid gap-3">
                  {SPACE_POINTS.map((p) => (
                    <li key={p.title} className={cn("rounded-xl px-5 py-4", p.bg)}>
                      <p className="font-mono text-sm font-semibold">{p.title}</p>
                      <p className="mt-1 text-[15px] leading-relaxed text-grey-900/75">{p.text}</p>
                    </li>
                  ))}
                </ul>
                <p className="mt-6 text-sm text-grey-500">
                  <Link href="/pricing" className={cn(linkFocus, "font-bold text-green underline-offset-4 hover:underline")}>
                    Part of the membership
                  </Link>
                </p>
              </div>
              <Window>
                {/* eslint-disable-next-line @next/next/no-img-element -- static screenshots, one per theme */}
                <img src="/features/space-light.webp" alt="The study space: a cover picture, this week's strip, a clock, courses, the goal tracker and recent tests." width={1440} height={1100} className="block h-auto w-full dark:hidden" loading="lazy" />
                {/* eslint-disable-next-line @next/next/no-img-element -- static screenshots, one per theme */}
                <img src="/features/space-dark.webp" alt="The study space in the dark theme." width={1440} height={1100} className="hidden h-auto w-full dark:block" loading="lazy" />
              </Window>
            </Reveal>
          </div>
        </section>

        <section aria-labelledby="together-title" className={cn(OUTER, "pb-20 sm:pb-28")}>
          <div className={INNER}>
            <div className="grid gap-12 lg:grid-cols-[minmax(0,26rem)_minmax(0,1fr)] lg:items-center lg:gap-16">
              <Reveal>
                <SectionHeading id="together-title">Study it together, then remember it</SectionHeading>
                <ul className="mt-8 space-y-7">
                  {TOGETHER.map((item) => (
                    <li key={item.title}>
                      <h3 className="font-bold">{item.title}</h3>
                      <p className="mt-1.5 text-[15px] leading-relaxed text-grey-500">{item.text}</p>
                    </li>
                  ))}
                </ul>
                <CatCard cat="nerd" says="Um, actually…" reaction="stars" tilt="rotate-2" className="mt-10" />
              </Reveal>
              <Reveal>
                <TogetherScene />
              </Reveal>
            </div>
          </div>
        </section>

        {/* ------------------------------------------------------------ saving */}
        <section aria-labelledby="saving-title" className={cn(OUTER, "pb-20 sm:pb-28")}>
          <div className={INNER}>
            <div className="grid gap-12 lg:grid-cols-2 lg:gap-16">
              <Reveal>
                <SectionHeading id="saving-title">Saved the moment you lift the pen</SectionHeading>
                <p className="mt-4 max-w-[34rem] text-lg leading-relaxed text-grey-500">
                  There&apos;s no save button. Every drawing shows where your work is safe, the same way it does here.
                </p>
                <div
                  aria-hidden
                  className="mt-8 inline-flex items-center gap-5 rounded-lg bg-white px-4 py-3 text-sm font-bold"
                >
                  <span className="flex items-center gap-2">
                    <HardDrive className="size-4" /> Saved here
                  </span>
                  <span className="flex items-center gap-2">
                    <Cloud className="size-4" /> Synced
                  </span>
                </div>
                <p className="mt-8 max-w-[34rem] text-[15px] leading-relaxed text-grey-500">
                  Drawings are private to your account until you share them. Passwords are only ever stored as Argon2id
                  hashes, and you stay logged in until you&apos;ve been away for 30 days.
                </p>
                <CatCard cat="chemist" says="Lab notes: saved!" className="mt-10" />
              </Reveal>

              <ol className="space-y-9 border-l-2 border-grey-900/10 pl-8 lg:mt-3">
                {SAVE_STEPS.map((step, i) => (
                  <Reveal as="li" key={step.when} delay={i * 0.06} className="relative">
                    <span
                      aria-hidden
                      className="absolute top-1 -left-[41px] size-4 rounded-full border-[3px] border-background bg-green"
                    />
                    <h3 className="font-bold">{step.when}</h3>
                    <p className="mt-1.5 max-w-[34rem] text-[15px] leading-relaxed text-grey-500">{step.text}</p>
                  </Reveal>
                ))}
              </ol>
            </div>
          </div>
        </section>

        {/* ------------------------------------------------------------ free, then the membership */}
        <section aria-labelledby="start-title" className="px-3 sm:px-6">
          {/* A cabin on a hill at dusk, with fireflies, over the last call to action. */}
          <div className="mx-auto max-w-[1392px] overflow-hidden rounded-t-xl border border-b-0 border-white/10">
            <PixelScene scene="hill" className="h-[160px] sm:h-[240px] xl:h-[300px]" position="30% 72%" />
          </div>
          <Reveal className="relative mx-auto grid max-w-[1392px] gap-12 ink-island border border-t-0 border-white/10 rounded-b-xl bg-grey-900 px-5 py-14 text-white sm:px-12 sm:py-16 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:items-center xl:px-16 xl:py-20">
            <div>
              <h2
                id="start-title"
                className="text-[34px] leading-[1.1] font-bold tracking-[-0.02em] text-balance sm:text-[40px]"
              >
                Start free. Join when you want more.
              </h2>
              <p className="mt-4 max-w-[28rem] text-lg leading-relaxed text-grey-300">
                Every drawing tool is free, right in your browser. The membership keeps your drawings in your account
                and adds the tools that check, quiz and share.
              </p>
              <div className="mt-9 flex flex-wrap items-center gap-3">
                <Button asChild variant="light" size="xl">
                  <Link href="/local/new">Start drawing</Link>
                </Button>
                <Link
                  href="/pricing"
                  className={cn(
                    linkFocus,
                    "px-3 py-2 text-sm font-bold underline underline-offset-4 hover:text-grey-300",
                  )}
                >
                  Compare the plans
                </Link>
              </div>
              <CatCard cat="smell" says="*sniff* smells free" className="mt-10" />
            </div>

            <div className="grid gap-px overflow-hidden box/10 ring-1 ring-white/10 sm:grid-cols-2">
              <div className="bg-grey-900 p-6 sm:p-7">
                <p className="flex items-baseline gap-2">
                  <span className="text-[44px] leading-none font-extrabold tracking-[-0.03em]">Free</span>
                </p>
                <p className="mt-2 text-sm text-grey-300">No account needed</p>
                <ul className="mt-6 space-y-3 text-[15px]">
                  {FREE_INCLUDES.map((item) => (
                    <li key={item} className="flex items-start gap-3">
                      <Check className="mt-0.5 size-5 shrink-0 text-grey-300" aria-hidden />
                      {item}
                    </li>
                  ))}
                </ul>
              </div>
              <div className="bg-white/[0.06] p-6 sm:p-7">
                <p className="flex items-baseline gap-2">
                  <span className="text-[44px] leading-none font-extrabold tracking-[-0.03em]">{MEMBERSHIP.price}</span>
                  <span className="text-grey-300">{MEMBERSHIP.per}</span>
                </p>
                <p className="mt-2 text-sm text-grey-300">Everything free, and</p>
                <ul className="mt-6 space-y-3 text-[15px]">
                  {MEMBERSHIP_INCLUDES.map((item) => (
                    <li key={item} className="flex items-start gap-3">
                      <Check className="mt-0.5 size-5 shrink-0 text-cyan" aria-hidden />
                      {item}
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </Reveal>
        </section>
      </main>

      <SiteFooter />
    </div>
  );
}
