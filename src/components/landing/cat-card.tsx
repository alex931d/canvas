"use client";

import { useState } from "react";
import { cn } from "@/lib/utils";

/**
 * A little cat on a postcard, drawn in SVG, with a speech bubble above it.
 * It blinks and swishes its tail; point at it (or tap it) and it's delighted:
 * heart eyes, or stars. The bubble hangs off to the right, outside the
 * card's own width, so leave room above (about 2rem) and to the right.
 * The animation lives in globals.css (`.cat-card`).
 */

type Cat = "judging" | "nerd" | "smell" | "teacher" | "chemist";
type Reaction = "hearts" | "stars";

const FUR = {
  judging: { fur: "#f7f3ee", patch: "#8d8a93", bg: "#f2cdac" },
  nerd: { fur: "#a3a1aa", patch: "#7d7b85", bg: "#cfe5e3" },
  smell: { fur: "#faf7f2", patch: "#e9e2d8", bg: "#e6def4" },
  teacher: { fur: "#7c7a84", patch: "#fbf8f3", bg: "#dfe9d2" },
  chemist: { fur: "#e9a35f", patch: "#f6c690", bg: "#d6e7f5" },
} as const;

const NAMES: Record<Cat, string> = {
  judging: "A white cat giving you the side-eye",
  nerd: "A grey cat in thick glasses, one paw raised",
  smell: "A white cat sniffing up close",
  teacher: "A grey and white cat at a whiteboard with a pointer",
  chemist: "An orange kitten in safety goggles holding a beaker",
};

const HEART = "M0 -3 C -3 -8 -11 -6 -9 1 C -8 4 -4 7 0 10 C 4 7 8 4 9 1 C 11 -6 3 -8 0 -3 Z";
const STAR = "M0 -9 L2.4 -2.4 L9 0 L2.4 2.4 L0 9 L-2.4 2.4 L-9 0 L-2.4 -2.4 Z";

/** Eyes at the two points: open (with lids that blink), and what they turn into. */
function Eyes({ at, look = 0, half = false, fur, reaction }: { at: [number, number][]; look?: number; half?: boolean; fur: string; reaction: Reaction }) {
  return (
    <>
      <g className="cat-eyes">
        {at.map(([x, y]) => (
          <g key={x}>
            <ellipse cx={x} cy={y} rx="7" ry="7.5" fill="#fff" />
            <circle cx={x + look} cy={y + 0.5} r="4.6" fill="#201f24" />
            <circle cx={x + look + 1.6} cy={y - 1.6} r="1.4" fill="#fff" />
            {half ? <path d={`M${x - 8} ${y - 8} H${x + 8} V${y} H${x - 8} Z`} fill={fur} /> : null}
            <ellipse className="cat-lid" cx={x} cy={y} rx="8" ry="8.5" fill={fur} />
          </g>
        ))}
      </g>
      <g className="cat-love" aria-hidden>
        {at.map(([x, y]) =>
          reaction === "hearts" ? (
            <path key={x} d={HEART} transform={`translate(${x} ${y - 1}) scale(0.95)`} fill="#e0476b" />
          ) : (
            <path key={x} d={`M${x - 7} ${y + 2} Q ${x} ${y - 7} ${x + 7} ${y + 2}`} stroke="#201f24" strokeWidth="2.6" fill="none" strokeLinecap="round" />
          ),
        )}
      </g>
    </>
  );
}

/** Ears, head, body and tail, shared by every cat. */
function Body({ fur, patch, bodyFill }: { fur: string; patch: string; bodyFill?: string }) {
  return (
    <>
      <path className="cat-tail" d="M118 150 C 140 132, 150 112, 140 96" stroke={fur} strokeWidth="11" strokeLinecap="round" fill="none" />
      <ellipse cx="80" cy="150" rx="46" ry="34" fill={bodyFill ?? fur} />
      <path d="M36 66 L40 22 L68 46 Z" fill={fur} />
      <path d="M124 66 L120 22 L92 46 Z" fill={fur} />
      <path d="M42 56 L44 32 L60 46 Z" fill="#f2b6b9" />
      <path d="M118 56 L116 32 L100 46 Z" fill="#f2b6b9" />
      <ellipse cx="80" cy="80" rx="50" ry="41" fill={fur} />
      <ellipse cx="80" cy="96" rx="22" ry="15" fill={patch} opacity="0.55" />
    </>
  );
}

function Face({ mouth = "smile" }: { mouth?: "smile" | "flat" | "open" | "teeth" }) {
  return (
    <>
      <path d="M75 89 Q80 86 85 89 L80 94 Z" fill="#e98f9a" />
      {mouth === "smile" ? <path d="M73 98 Q76.5 102 80 98 Q83.5 102 87 98" stroke="#201f24" strokeWidth="2" fill="none" strokeLinecap="round" /> : null}
      {mouth === "flat" ? <path d="M74 100 H86" stroke="#201f24" strokeWidth="2.2" strokeLinecap="round" /> : null}
      {mouth === "open" ? (
        <>
          <ellipse cx="80" cy="103" rx="8" ry="9" fill="#5b2330" />
          <ellipse cx="80" cy="108" rx="5" ry="3.5" fill="#e98f9a" />
        </>
      ) : null}
      {mouth === "teeth" ? (
        <>
          <path d="M73 97 Q76.5 101 80 97 Q83.5 101 87 97" stroke="#201f24" strokeWidth="2" fill="none" strokeLinecap="round" />
          <rect x="76.5" y="98" width="7" height="7" rx="1.5" fill="#fff" stroke="#201f24" strokeWidth="1.2" />
          <path d="M80 98 V105" stroke="#201f24" strokeWidth="1" />
        </>
      ) : null}
      <g stroke="#201f24" strokeWidth="1.2" strokeLinecap="round" opacity="0.55">
        <path d="M56 92 L34 88 M56 97 L34 99" />
        <path d="M104 92 L126 88 M104 97 L126 99" />
      </g>
    </>
  );
}

/** What pops out around the cat when it's delighted. */
function Joy({ reaction }: { reaction: Reaction }) {
  const spots: [number, number, number][] = [
    [26, 40, 0],
    [138, 34, 0.25],
    [148, 78, 0.5],
    [14, 86, 0.7],
    [80, 22, 0.4],
  ];
  return (
    <g aria-hidden>
      {/* Placed by the outer groups: the animation's transform is the path's own. */}
      {spots.map(([x, y, delay]) => (
        <g key={`${x}-${y}`} transform={`translate(${x} ${y}) scale(${reaction === "hearts" ? 0.8 : 1})`}>
          <path
            className={reaction === "hearts" ? "cat-float" : "cat-spark"}
            d={reaction === "hearts" ? HEART : STAR}
            fill={reaction === "hearts" ? "#e0476b" : "#e7b416"}
            style={{ animationDelay: `${delay}s` }}
          />
        </g>
      ))}
    </g>
  );
}

function Drawing({ cat, reaction }: { cat: Cat; reaction: Reaction }) {
  const { fur, patch, bg } = FUR[cat];
  const eyes: [number, number][] = [
    [62, 78],
    [98, 78],
  ];
  return (
    <svg viewBox="0 0 160 150" className="block h-auto w-full" aria-hidden>
      <rect width="160" height="150" fill={bg} />
      {cat === "teacher" ? (
        <g>
          <rect x="4" y="5" width="34" height="24" rx="3" fill="#fff" stroke="#c9c3bb" strokeWidth="1.6" />
          <text x="8" y="23" fontFamily="Caveat, cursive" fontSize="16" fill="#201f24">
            Ha~
          </text>
        </g>
      ) : null}
      <Body fur={fur} patch={patch} bodyFill={cat === "chemist" ? "#ffffff" : undefined} />

      {cat === "judging" ? (
        <>
          <path d="M50 46 Q66 36 76 44 Q70 54 54 56 Z" fill={patch} />
          <path d="M104 44 Q116 40 124 54 Q112 58 102 52 Z" fill={patch} />
        </>
      ) : null}
      {cat === "nerd" ? (
        <g stroke={patch} strokeWidth="3" strokeLinecap="round">
          <path d="M70 44 L72 56 M80 42 V55 M90 44 L88 56" />
        </g>
      ) : null}
      {cat === "teacher" ? <path d="M58 50 Q80 40 102 50 Q104 74 80 112 Q56 74 58 50 Z" fill={patch} /> : null}
      {cat === "chemist" ? (
        <g stroke="#cf7f3d" strokeWidth="3" strokeLinecap="round">
          <path d="M72 46 L74 56 M80 44 V55 M88 46 L86 56" />
        </g>
      ) : null}

      <Eyes at={eyes} look={cat === "judging" ? 2.6 : 0} half={cat === "judging"} fur={fur} reaction={reaction} />

      {cat === "nerd" ? (
        <g fill="none" stroke="#201f24" strokeWidth="3.4">
          <rect x="49" y="66" width="26" height="23" rx="7" />
          <rect x="85" y="66" width="26" height="23" rx="7" />
          <path d="M75 76 Q80 72 85 76 M49 74 L36 70 M111 74 L124 70" />
        </g>
      ) : null}
      {cat === "chemist" ? (
        <g>
          <rect x="44" y="65" width="72" height="27" rx="12" fill="#bfe3f2" fillOpacity="0.45" stroke="#6c7a86" strokeWidth="3" />
          <path d="M80 66 V91" stroke="#6c7a86" strokeWidth="2" />
          <path d="M44 76 L30 72 M116 76 L130 72" stroke="#3d4550" strokeWidth="4" strokeLinecap="round" />
        </g>
      ) : null}

      <Face mouth={cat === "judging" ? "flat" : cat === "teacher" ? "open" : cat === "nerd" ? "teeth" : "smile"} />

      {cat === "smell" ? (
        <g className="cat-sniff" stroke="#8a7f74" strokeWidth="2" fill="none" strokeLinecap="round">
          <path d="M134 80 q3 -3 6 0 q3 3 6 0" />
          <path d="M136 89 q3 -3 6 0 q3 3 6 0" />
        </g>
      ) : null}
      {cat === "nerd" ? (
        <g>
          <ellipse cx="34" cy="118" rx="10" ry="12" fill={fur} />
          <rect x="29" y="92" width="7" height="22" rx="3.5" fill={fur} />
        </g>
      ) : null}
      {cat === "teacher" ? (
        <g>
          <path d="M120 126 L146 70" stroke="#b07a44" strokeWidth="4" strokeLinecap="round" />
          <ellipse cx="122" cy="122" rx="10" ry="9" fill={patch} />
        </g>
      ) : null}
      {cat === "chemist" ? (
        <g>
          <path d="M60 130 L80 146 L100 130" fill="none" stroke="#d9d4cc" strokeWidth="3" />
          <path d="M112 106 h18 v8 l8 22 q2 6 -4 6 h-26 q-6 0 -4 -6 l8 -22 z" fill="#fff" stroke="#6c7a86" strokeWidth="2.4" />
          <path d="M108 128 l4 -10 h18 l4 10 q2 6 -4 6 h-18 q-6 0 -4 -6 z" fill="#7cc6a8" />
          <circle className="cat-bubble" cx="120" cy="124" r="2.2" fill="#fff" />
          <circle className="cat-bubble" cx="126" cy="128" r="1.6" fill="#fff" style={{ animationDelay: "0.6s" }} />
          <ellipse cx="108" cy="134" rx="9" ry="8" fill={fur} />
        </g>
      ) : null}

      <Joy reaction={reaction} />
    </svg>
  );
}

export function CatCard({
  cat,
  says,
  reaction = "hearts",
  tilt = "-rotate-3",
  className,
}: {
  cat: Cat;
  /** What the cat says, in its speech bubble. */
  says: string;
  /** Heart eyes, or happy eyes and stars, when someone points at it. */
  reaction?: Reaction;
  /** The card's tilt, as a Tailwind rotate class. */
  tilt?: string;
  className?: string;
}) {
  const [happy, setHappy] = useState(false);
  return (
    <figure data-cat={cat} className={cn("relative w-fit pt-8", className)}>
      <button
        type="button"
        aria-label={`${NAMES[cat]}. Pet the cat`}
        aria-pressed={happy}
        onClick={() => setHappy((h) => !h)}
        data-happy={happy ? "" : undefined}
        data-reaction={reaction}
        className={cn(
          "cat-card block w-[124px] cursor-pointer overflow-hidden rounded-lg bg-white p-1.5 shadow-float ring-1 ring-grey-900/10 transition-transform duration-300 outline-none hover:scale-[1.04] hover:rotate-0 focus-visible:ring-[3px] focus-visible:ring-grey-900/40 sm:w-[140px]",
          tilt,
        )}
      >
        <span className="block overflow-hidden rounded-md">
          <Drawing cat={cat} reaction={reaction} />
        </span>
      </button>
      <figcaption className="pointer-events-none absolute top-0 left-[55%] -rotate-2 rounded-xl bg-white px-3 pt-0.5 pb-1.5 font-hand text-[23px] leading-none whitespace-nowrap text-grey-900 shadow-float ring-1 ring-grey-900/10 sm:text-[25px]">
        {says}
        {/* The bubble's tail, pointing down at the cat. */}
        <span aria-hidden className="absolute -bottom-[6px] left-4 size-3 rotate-45 border-r border-b border-grey-900/10 bg-white" />
      </figcaption>
    </figure>
  );
}
