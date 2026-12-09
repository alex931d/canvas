import { CatCard } from "@/components/landing/cat-card";
import { FeatureVideo } from "@/components/landing/feature-video";
import Link from "next/link";
import { INNER, linkFocus, OUTER } from "@/components/landing/site-chrome";
import { Reveal } from "@/components/motion/reveal";
import { cn } from "@/lib/utils";

/**
 * The pricing page's tour of what the membership adds: for each feature a
 * heading, a line, and a short recording of the real app doing it, in a
 * browser window. Some have a cat on a postcard by their heading.
 */

const FEATURES: {
  name: string;
  title: string;
  text: string;
  video: string;
  /** A page that explains more, linked under the text. */
  more?: { href: string; label: string };
  cat?: { cat: "judging" | "nerd" | "smell" | "teacher" | "chemist"; says: string; reaction?: "hearts" | "stars" };
}[] = [
  {
    name: "math-check",
    title: "Step-by-step math checks",
    text: "Loop the lasso round your working, typed or handwritten. The AI reads each line, marks the step that slipped and shows what it should say.",
    video: "The lasso goes round three lines of algebra, and the math check marks the second line wrong: 2x should be 8.",
    cat: { cat: "judging", says: "Step 2? Really?" },
  },
  {
    name: "ai-chat",
    title: "Ask the AI about your work",
    text: "Stuck? Loop around it and choose Ask AI. A chat opens beside your drawing: ask it to explain, check your steps or give you a hint, then put the answer on the canvas. The conversation stays with the drawing.",
    video: "The lasso goes round three lines of algebra and Ask AI opens a chat with a picture of them. Check my work: while the AI thinks, a line scans the picture; then it answers that line 2 slips and x is 4, and the answer goes onto the canvas as a sticky note.",
    cat: { cat: "teacher", says: "Ooh, a hint!", reaction: "stars" },
  },
  {
    name: "geometry",
    title: "Geometry and trig",
    text: "Solve any triangle from three parts, the ambiguous case included, and get exact trig values with the reference angle. Draw the triangle or the unit circle right onto your page.",
    video: "A 3, 4, 5 triangle is solved and drawn, then the exact value of cos 5π/4 is found and the unit circle is drawn.",
    cat: { cat: "teacher", says: "SOH CAH TOA!", reaction: "stars" },
  },
  {
    name: "proof",
    title: "Two-column proofs",
    text: "Write the statements and the reasons. The AI checks that each line follows and points at the one that doesn't, with a hint.",
    video: "A congruent-triangles proof is checked and holds; a made-up reason is then flagged, and the proof goes onto the canvas as a table.",
    cat: { cat: "nerd", says: "Um, actually…", reaction: "stars" },
  },
  {
    name: "physics",
    title: "Circuits and free-body diagrams",
    text: "Write a circuit as a list of parts and get every node voltage, current and power, exactly. Add forces to a point, a box or a beam and see the net force and the working. Both draw themselves onto your page. Matrices, groups and permutations are in the same panel.",
    video: "A circuit with a battery and three resistors is solved and its diagram, labelled with each part's voltage and current, goes onto the canvas; then a block on a 30° slope gets its free-body diagram.",
  },
  {
    name: "worksheet",
    title: "Worksheets with answer keys",
    text: "Turn the equations on your page, or any topic, into a worksheet with extra practice and an answer key. Print it, or put it on the canvas as pages.",
    video: "Two equations on the page become a worksheet with two more problems and an answer key, then pages on the canvas.",
  },
  {
    name: "chemistry",
    title: "Chemistry tools",
    text: "Molar masses with a grams-to-moles converter, a balancer that handles ions and half equations, and a periodic table with IUPAC atomic weights.",
    video: "The molar mass of calcium hydroxide and its moles from grams, an equation balanced and added to the page, then iron on the periodic table.",
    cat: { cat: "chemist", says: "So easy now!" },
  },
  {
    name: "flashcards",
    title: "Flashcards that come back when you need them",
    text: "Make a card from anything on your page, then review on the study page. Cards you miss come back sooner; the ones you know wait longer.",
    video: "An equation on the page becomes a flashcard, which is then reviewed on the study page.",
    cat: { cat: "smell", says: "*sniff* smells like an A" },
  },
  {
    name: "together",
    title: "Drawing together, live",
    text: "Share a link and draw on the same page at once, with everyone's pointer and pen strokes as they happen. Talk it through in the chat beside the drawing, and point at the part you mean. Classmates join with their own membership.",
    video: "Two people on one drawing: one writes the question, the other's pointer and working appear live, and the first circles the answer. Then he asks in the chat, pointing at the line, and she answers.",
  },
  {
    name: "assistant",
    title: "AI assistant draws on your canvas",
    text: "Connect AI assistant with the Studiables plugin for coding assistants, or in desktop assistants, and ask it to explain a topic. It puts typeset equations, chemistry, graphs, notes and diagrams straight onto your drawing, and you watch them appear.",
    video: "AI assistant solves x² − 5x + 6 = 0 on an open drawing: a heading, the quadratic formula and two lines of working, a graph of the parabola and a note appear one after another.",
    more: { href: "/assistant", label: "How to set it up" },
    cat: { cat: "nerd", says: "AI assistant did my notes!", reaction: "hearts" },
  },
];

/** A browser window around a recording, like the app in a tab. */
export function Window({ children }: { children: React.ReactNode }) {
  return (
    <div className="overflow-hidden box shadow-float">
      <div aria-hidden className="flex items-center gap-3 border-b border-grey-900/10 bg-beige-100 px-4 py-2.5">
        <span className="flex gap-1.5">
          <span className="size-2.5 rounded-full bg-grey-900/15" />
          <span className="size-2.5 rounded-full bg-grey-900/15" />
          <span className="size-2.5 rounded-full bg-grey-900/15" />
        </span>
        <span className="mx-auto w-full max-w-[20rem] truncate rounded-md bg-white px-3 py-1 text-center text-xs text-grey-500 ring-1 ring-grey-900/5">
          studiables.com
        </span>
        <span className="w-[42px]" />
      </div>
      {children}
    </div>
  );
}

export function MembershipFeatures() {
  return (
    <section aria-labelledby="features-title" className={cn(OUTER, "pt-20 sm:pt-28")}>
      <div className={INNER}>
        <Reveal className="max-w-[40rem]">
          <h2 id="features-title" className="text-[34px] leading-[1.1] font-bold tracking-[-0.02em] sm:text-[40px]">
            What the membership adds
          </h2>
          <p className="mt-4 text-lg leading-relaxed text-grey-500">
            Everything below is the real app. Math checks, proof checks, AI worksheets and AI chat questions share 250 AI uses a month.
          </p>
        </Reveal>

        <div className="mt-14 grid gap-20 sm:mt-16 sm:gap-28">
          {FEATURES.map((f) => (
            <article key={f.name} data-feature={f.name} aria-labelledby={`feature-${f.name}`}>
              <Reveal className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
                <div className="max-w-[40rem]">
                  <h3 id={`feature-${f.name}`} className="text-[26px] leading-tight font-bold tracking-[-0.02em] sm:text-[30px]">
                    {f.title}
                  </h3>
                  <p className="mt-3 text-lg leading-relaxed text-grey-500">{f.text}</p>
                  {f.more ? (
                    <Link
                      href={f.more.href}
                      className={cn(
                        linkFocus,
                        "mt-3 inline-block font-semibold text-green underline underline-offset-4 hover:text-grey-900",
                      )}
                    >
                      {f.more.label}
                    </Link>
                  ) : null}
                </div>
                {f.cat ? <CatCard {...f.cat} className="lg:mr-40" /> : null}
              </Reveal>
              <Reveal className="mt-8">
                <Window>
                  <FeatureVideo name={f.name} label={f.video} />
                </Window>
              </Reveal>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
