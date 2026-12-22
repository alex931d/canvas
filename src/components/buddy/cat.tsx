"use client";

import { useId, useSyncExternalStore } from "react";
import type { Coat } from "@/lib/buddy/kinds";
import { RARITY } from "@/lib/buddy/kinds";
import { BUDDY_COLORS, type Accessory } from "@/lib/buddy/shared";
import { cn } from "@/lib/utils";

/**
 * A small ink cat: solid black with huge white eyes, drawn in SVG and animated
 * with CSS (see .buddy-* in globals.css). Everything is black and white; rarer
 * cats wear white markings instead of colours (src/lib/buddy/kinds.ts). The
 * lines wobble a little, like ink on paper, and boil gently unless the reader
 * asks for less motion. `view="back"` draws it from behind, for your side of
 * a battle.
 */

export type Pose = "idle" | "walk" | "run" | "roll" | "drag" | "cheer" | "nod" | "wave" | "sleep" | "happy" | "snack" | "dance" | "twinkle";

const INK = "#1b1a1f";
const PAPER = "#ffffff";

/** Each scarf colour a buddy can pick is a black-and-white print instead. */
const PRINTS = ["stripes", "dots", "checks", "zigzag", "plain", "ink"] as const;
export type ScarfPrint = (typeof PRINTS)[number];
export function scarfPrint(color: string): ScarfPrint {
  const i = BUDDY_COLORS.indexOf(color as (typeof BUDDY_COLORS)[number]);
  return PRINTS[i < 0 ? 0 : i];
}
export const PRINT_LABEL: Record<ScarfPrint, string> = {
  stripes: "Stripes",
  dots: "Dots",
  checks: "Checks",
  zigzag: "Zigzag",
  plain: "Plain white",
  ink: "Plain black",
};

function PrintPattern({ id, print }: { id: string; print: ScarfPrint }) {
  return (
    <pattern id={id} width="6" height="6" patternUnits="userSpaceOnUse">
      <rect width="6" height="6" fill={print === "ink" ? INK : PAPER} />
      {print === "stripes" ? <path d="M0 6 L6 0 M-1 1 L1 -1 M5 7 L7 5" stroke={INK} strokeWidth="1.6" /> : null}
      {print === "dots" ? <circle cx="3" cy="3" r="1.3" fill={INK} /> : null}
      {print === "checks" ? <path d="M0 0 h3 v3 h-3 Z M3 3 h3 v3 h-3 Z" fill={INK} /> : null}
      {print === "zigzag" ? <path d="M0 4 L1.5 2 L3 4 L4.5 2 L6 4" fill="none" stroke={INK} strokeWidth="1.1" /> : null}
    </pattern>
  );
}

/** A scarf print as a round swatch, for picking one. */
export function ScarfSwatch({ color, className }: { color: string; className?: string }) {
  const id = `swatch${useId().replace(/:/g, "")}`;
  return (
    <svg viewBox="0 0 20 20" className={className} aria-hidden>
      <defs>
        <PrintPattern id={id} print={scarfPrint(color)} />
      </defs>
      <circle cx="10" cy="10" r="9" fill={`url(#${id})`} stroke={INK} strokeWidth="1.5" />
    </svg>
  );
}

const reducedQuery = "(prefers-reduced-motion: reduce)";
function subscribeMotion(onChange: () => void) {
  const mq = window.matchMedia(reducedQuery);
  mq.addEventListener("change", onChange);
  return () => mq.removeEventListener("change", onChange);
}
function useReducedMotion() {
  return useSyncExternalStore(
    subscribeMotion,
    () => window.matchMedia(reducedQuery).matches,
    () => true,
  );
}

/** A four-point sparkle centred on (x, y). */
function star(x: number, y: number, r: number) {
  const k = r * 0.28;
  return `M${x} ${y - r} L${x + k} ${y - k} L${x + r} ${y} L${x + k} ${y + k} L${x} ${y + r} L${x - k} ${y + k} L${x - r} ${y} L${x - k} ${y - k} Z`;
}

export function Cat({
  pose = "idle",
  color = BUDDY_COLORS[0],
  accessories = [],
  coat = RARITY.common.coat,
  view = "front",
  className,
}: {
  pose?: Pose;
  /** Which scarf print (one per buddy colour). */
  color?: string;
  accessories?: readonly Accessory[];
  coat?: Coat;
  view?: "front" | "back";
  className?: string;
}) {
  const uid = useId().replace(/:/g, "");
  const inkId = `ink${uid}`;
  const printId = `print${uid}`;
  const still = useReducedMotion();
  const closedEyes = pose === "sleep" || pose === "happy" || pose === "cheer" || pose === "dance" || pose === "twinkle";
  const openMouth = pose === "cheer" || pose === "drag" || pose === "run";
  const back = view === "back";
  const print = scarfPrint(color);
  return (
    <svg
      viewBox="0 0 100 112"
      className={cn("buddy-svg", className)}
      data-pose={pose}
      data-view={view}
      shapeRendering="crispEdges"
      aria-hidden
    >
      <defs>
        {/* a wobble on every edge, like a quick brush line; it boils a few frames a second unless motion is turned down */}
        <filter id={inkId} x="-10%" y="-10%" width="120%" height="120%">
          <feTurbulence type="fractalNoise" baseFrequency="0.05" numOctaves="2" seed="3">
            {still ? null : <animate attributeName="seed" values="3;8;13;21" dur="0.4s" repeatCount="indefinite" calcMode="discrete" />}
          </feTurbulence>
          <feDisplacementMap in="SourceGraphic" scale="2.2" xChannelSelector="R" yChannelSelector="G" />
        </filter>
        <PrintPattern id={printId} print={print} />
      </defs>
      {coat.halo ? (
        <circle
          className="buddy-glow"
          cx="50"
          cy="58"
          r="47"
          fill="none"
          stroke={INK}
          strokeWidth="1.4"
          strokeDasharray="1.5 5"
          strokeLinecap="round"
        />
      ) : null}
      {/* a hatched shadow, as a pen would scribble it */}
      <g className="buddy-shadow" stroke={INK} strokeWidth="0.9" strokeDasharray="1.2 1.2">
        <path d="M24 104.5 H78" />
        <path d="M18 106.5 H84" />
        <path d="M26 108.5 H74" />
      </g>
      {/* puffs of dust and speed lines behind a sprint */}
      <g className="buddy-dust" fill={PAPER} stroke={INK} strokeWidth="1.4">
        <circle cx="20" cy="101" r="4.6" />
        <circle cx="10" cy="97" r="3.4" />
        <circle cx="4" cy="103" r="2.4" />
      </g>
      <g className="buddy-speed" stroke={INK} strokeWidth="2.2" strokeLinecap="round">
        <path d="M-6 62 h14" />
        <path d="M-12 74 h18" />
        <path d="M-4 86 h12" />
      </g>
      <g filter={`url(#${inkId})`}>
        <g className="buddy-body">
          {/* a thin tail, wiggling along the ground */}
          <path
            className="buddy-tail"
            d="M60 97 C70 103 76 94 84 97 C91 100 88 107 97 103"
            fill="none"
            stroke={INK}
            strokeWidth="3.4"
            strokeLinecap="round"
          />
          {coat.pattern === "stripes" ? <path d="M78 96 v3 M90 101 l-1 3" stroke={PAPER} strokeWidth="1.2" strokeLinecap="round" /> : null}
          {/* feet */}
          <ellipse className="buddy-leg buddy-leg-l" cx="41" cy="100" rx="6.5" ry="4.2" fill={INK} stroke={PAPER} strokeWidth="1.1" />
          <ellipse className="buddy-leg buddy-leg-r" cx="59" cy="100" rx="6.5" ry="4.2" fill={INK} stroke={PAPER} strokeWidth="1.1" />
          {/* a small, skinny body */}
          <path d="M38 66 C30 76 31 92 37 99 L63 99 C69 92 70 76 62 66 Z" fill={INK} />
          {back ? <path d="M50 68 q-1.5 12 0 26" fill="none" stroke={PAPER} strokeWidth="1.3" strokeLinecap="round" /> : null}
          {coat.pattern === "stripes" ? (
            <g fill="none" stroke={PAPER} strokeWidth="1.6" strokeLinecap="round">
              <path d="M34 80 q4 1 6 -2" />
              <path d="M34 88 q4 1 6 -2" />
              <path d="M66 80 q-4 1 -6 -2" />
              <path d="M66 88 q-4 1 -6 -2" />
              {back ? <path d="M42 76 q8 3 16 0 M42 86 q8 3 16 0" /> : null}
            </g>
          ) : null}
          {coat.pattern === "stars" ? (
            <g fill={PAPER}>
              <path d={star(41, 88, 2.6)} />
              <path d={star(60, 92, 2.2)} />
              <path d={star(55, 76, 1.8)} />
              <circle cx="45" cy="95" r="0.9" />
              <circle cx="63" cy="82" r="0.9" />
            </g>
          ) : null}
          {accessories.includes("scarf") ? (
            <g className="buddy-scarf" stroke={print === "ink" ? PAPER : INK} strokeWidth="1.5" strokeLinejoin="round">
              <path d="M35 62 Q50 70 65 62 L66 67 Q50 76 34 67 Z" fill={`url(#${printId})`} />
              {back ? null : <path d="M56 69 L62 84 L55 85 L52 71 Z" fill={`url(#${printId})`} />}
            </g>
          ) : null}
          {/* a ball of yarn to hug and bite */}
          <g className="buddy-yarn">
            <path d="M58 92 q10 8 18 4" fill="none" stroke={INK} strokeWidth="1.3" strokeLinecap="round" />
            <circle cx="50" cy="84" r="12" fill={PAPER} stroke={INK} strokeWidth="2" />
            <g fill="none" stroke={INK} strokeWidth="1.3" strokeLinecap="round">
              <path d="M39 79 q11 -3 22 0" />
              <path d="M38.5 84 q11.5 -3 23 0" />
              <path d="M39 89 q11 -3 22 0" />
              <path d="M42 93 q8 -2.5 16 0" />
              <path d="M46 72.5 q-4 11 1 23" />
            </g>
          </g>
          {/* skinny front paws, with a white line where they cross the body */}
          <path
            className="buddy-arm buddy-arm-l"
            d="M35 68 C31 76 32 86 35 91 C37 93 40 92 40 89 C39 83 40 75 41 69 Z"
            fill={INK}
            stroke={PAPER}
            strokeWidth="1.1"
            strokeLinejoin="round"
          />
          <path
            className="buddy-arm buddy-arm-r"
            d="M65 68 C69 76 68 86 65 91 C63 93 60 92 60 89 C61 83 60 75 59 69 Z"
            fill={INK}
            stroke={PAPER}
            strokeWidth="1.1"
            strokeLinejoin="round"
          />

          <g className="buddy-head">
            <g transform="rotate(-5 50 44)">
              {/* long whiskers, fanning out well past the face */}
              {back ? null : (
                <g fill="none" stroke={INK} strokeWidth="1.1" strokeLinecap="round">
                  <path d="M26 50 Q12 47 -2 48" />
                  <path d="M26 54 Q12 55 0 59" />
                  <path d="M28 58 Q17 63 6 69" />
                  <path d="M74 49 Q88 45 101 45" />
                  <path d="M74 53 Q88 53 102 56" />
                  <path d="M72 57 Q83 61 95 67" />
                </g>
              )}
              {/* a big, wide head: tall ears leaning out, and a scruffy tuft between them */}
              <path
                d="M19 49 C16 40 17 32 22 26 L9 4 L37 15 L40 8 L43 14 L46 5 L50 13 L53 6 L56 13 L60 8 L63 15 L90 5 L79 27 C84 34 85 43 82 50 C77 60 65 65 50 65 C35 65 23 59 19 49 Z"
                fill={INK}
                strokeLinejoin="round"
              />
              {back ? (
                <path d="M27 33 q5 -9 15 -12" fill="none" stroke={PAPER} strokeWidth="1.4" strokeLinecap="round" />
              ) : (
                <>
                  {closedEyes ? (
                    <g fill="none" stroke={PAPER} strokeWidth="3" strokeLinecap="round">
                      {pose === "sleep" ? (
                        <>
                          <path d="M28 42 q9 5 18 0" />
                          <path d="M54 41 q10 5 19 0" />
                        </>
                      ) : (
                        <>
                          <path d="M28 44 q9 -10 18 0" />
                          <path d="M54 43 q10 -10 19 0" />
                        </>
                      )}
                    </g>
                  ) : (
                    <g className="buddy-eyes">
                      {/* enormous eyes, nearly touching, a touch different in size as if drawn by hand */}
                      <ellipse cx="37.5" cy="40" rx="11.5" ry="14" fill={PAPER} transform="rotate(-6 37.5 40)" />
                      <ellipse cx="63" cy="39" rx="12.5" ry="15.5" fill={PAPER} transform="rotate(5 63 39)" />
                      {/* tiny slanted pupils */}
                      <path className="buddy-pupil" d="M41 41 L42.6 46" stroke={INK} strokeWidth="3" strokeLinecap="round" />
                      <path className="buddy-pupil" d="M59 40 L60.4 45.4" stroke={INK} strokeWidth="3" strokeLinecap="round" />
                    </g>
                  )}
                  {accessories.includes("glasses") ? (
                    <g fill="none" stroke={PAPER} strokeWidth="1.6">
                      <ellipse cx="37.5" cy="40" rx="12.6" ry="15" />
                      <ellipse cx="63" cy="39" rx="12.8" ry="16.5" />
                      <path d="M24.9 37 l-4 -2 M75.8 36 l4 -2" />
                    </g>
                  ) : null}
                  {/* mouth: a small white smile, or open wide */}
                  {openMouth || pose === "snack" ? (
                    <path d="M45 57 q5 7 10 0 Z" fill={PAPER} strokeLinejoin="round" />
                  ) : (
                    <path d="M46 58 q2 2 4 0 q2 2 4 0" fill="none" stroke={PAPER} strokeWidth="1.4" strokeLinecap="round" />
                  )}
                </>
              )}
              {coat.pattern === "stripes" ? (
                <g fill="none" stroke={PAPER} strokeWidth="1.6" strokeLinecap="round">
                  <path d="M19 38 l5 1" />
                  <path d="M19 44 l5 0" />
                  <path d="M81 37 l-5 1" />
                  <path d="M81 43 l-5 0" />
                  {back ? <path d="M40 30 v6 M50 28 v7 M60 30 v6" /> : null}
                </g>
              ) : null}
              {coat.pattern === "stars" ? (
                <g fill={PAPER}>
                  <path d={star(22, 32, 1.8)} />
                  <path d={star(79, 31, 1.6)} />
                  <circle cx="25" cy="55" r="0.9" />
                </g>
              ) : null}
              {coat.mark === "crescent" ? (
                <path className="buddy-mark" d="M48 18.5 a4.5 4.5 0 1 0 5 5 a3.6 3.6 0 1 1 -5 -5 Z" fill={PAPER} />
              ) : coat.mark === "star" ? (
                <path
                  className="buddy-mark"
                  d="M50 15.5 l1.6 3.3 3.6 .5 -2.6 2.5 .7 3.6 -3.3 -1.8 -3.3 1.8 .7 -3.6 -2.6 -2.5 3.6 -.5 Z"
                  fill={PAPER}
                  strokeLinejoin="round"
                />
              ) : null}
              {accessories.includes("cap") ? (
                <g>
                  <path d="M35 14 Q50 8 65 14 L64 19 Q50 14 36 19 Z" fill={INK} stroke={PAPER} strokeWidth="1.2" />
                  <path d="M22 11 L50 1 L78 11 L50 21 Z" fill={INK} stroke={PAPER} strokeWidth="1.4" strokeLinejoin="round" />
                  {/* the tassel, drawn twice so it shows against the cat and the page */}
                  <g className="buddy-tassel" fill="none" strokeLinecap="round">
                    <path d="M50 11 L75 13 L76 24" stroke={INK} strokeWidth="3.4" />
                    <path d="M50 11 L75 13 L76 24" stroke={PAPER} strokeWidth="1.4" />
                  </g>
                  <circle cx="76" cy="25" r="2.4" fill={PAPER} stroke={INK} strokeWidth="1.2" />
                </g>
              ) : null}
            </g>
          </g>
        </g>
      </g>
      {/* sparkles while cheering (and always near a starry coat), z's while asleep */}
      <g className="buddy-sparkles" fill={INK}>
        <path d={star(10, 30, 6)} />
        <path d={star(92, 22, 5)} />
        <path d={star(94, 76, 4)} />
      </g>
      <g className="buddy-zzz" fill={INK} fontFamily="ui-sans-serif, system-ui, sans-serif" fontWeight="800">
        <text x="78" y="20" fontSize="11">
          z
        </text>
        <text x="86" y="10" fontSize="8">
          z
        </text>
      </g>
    </svg>
  );
}
