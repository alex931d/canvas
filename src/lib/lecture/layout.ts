import { z } from "zod";
import { wrapText } from "@/lib/canvas/page";
import type { FigurePart } from "@/lib/math/figures";
import { clock } from "@/lib/canvas/voice";
import { FLASHCARD_COLORS } from "@/lib/canvas/flashcard-render";

/*
 * Lecture to board: what the AI makes of a lecture's transcript (a plan:
 * topics with their main points, equations and key words, and flashcards,
 * each with the moment in the recording it comes from), and how that plan
 * is laid out on the board: an overview frame with the recording and the
 * list of topics, a frame per topic, a mind map and the flashcards. Each
 * heading carries a cue that plays the recording from its moment. Pure.
 */

const seconds = z
  .number()
  .finite()
  .min(0)
  .max(4 * 3600);
const short = (n: number) => z.string().trim().min(1).max(n);

export const lecturePlanSchema = z.object({
  title: short(80),
  summary: z.string().trim().max(600).default(""),
  topics: z
    .array(
      z.object({
        title: short(80),
        start: seconds,
        points: z.array(short(240)).max(8).default([]),
        equations: z
          .array(z.object({ latex: short(300), note: z.string().trim().max(120).default(""), at: seconds }))
          .max(6)
          .default([]),
        terms: z
          .array(z.object({ term: short(60), meaning: short(200), at: seconds }))
          .max(8)
          .default([]),
      }),
    )
    .min(1)
    .max(14),
  cards: z
    .array(z.object({ front: short(300), back: short(400), at: seconds }))
    .max(24)
    .default([]),
});
export type LecturePlan = z.infer<typeof lecturePlanSchema>;

export type Segment = { start: number; end: number; text: string };

/** The transcript as the AI reads it: each piece with its time, "[12:34] …". */
export function transcriptText(segments: readonly Segment[], max = 120_000): string {
  const out: string[] = [];
  let length = 0;
  for (const s of segments) {
    const line = `[${clock(s.start)}] ${s.text.trim()}`;
    if (length + line.length > max) break;
    out.push(line);
    length += line.length + 1;
  }
  return out.join("\n");
}

const BRANCH_COLORS = ["blue", "green", "orange", "purple", "red", "teal", "gold", "pink"];

/** A mind map of the lecture in Orbit: the title in the middle, a branch per topic, its key words under it. */
export function lectureMindmap(plan: LecturePlan): string {
  const q = (s: string) => JSON.stringify(s.replace(/\s+/g, " ").slice(0, 60));
  const lines = [`-- ${plan.title.replace(/\n/g, " ")}: made from the lecture`, `map ${q(plan.title)} do`];
  plan.topics.forEach((t, i) => {
    const kids = [...t.terms.map((k) => k.term), ...t.equations.map((e) => e.note || e.latex)].slice(0, 5);
    const head = `  node ${q(t.title)} { color = "${BRANCH_COLORS[i % BRANCH_COLORS.length]}", id = "t${i + 1}" }`;
    if (!kids.length) lines.push(head);
    else {
      lines.push(`${head} do`);
      for (const k of kids) lines.push(`    node ${q(k)}`);
      lines.push("  end");
    }
  });
  lines.push("end");
  return `${lines.join("\n")}\n`;
}

export type LectureMedia = { id: string; kind: "voice" | "video"; duration: number };

export type LectureLayoutOptions = {
  /** The recording kept with the board (its asset), or null when it couldn't be kept. */
  media: LectureMedia | null;
  /** An equation's typeset size per unit of font size (null if it won't typeset: it goes on as text). */
  math: (latex: string) => { width: number; height: number } | null;
  /** The mind map's size for its code. */
  mindmap?: (code: string) => { w: number; h: number };
  /** What was said, kept with the recording for its transcript panel. */
  transcript?: readonly Segment[];
};

const FRAME_W = 1280;
const FRAME_H = 720;
const GAP = 120;
const PAD = 48;
const PER_ROW = 3;
const INK = "#201f24";
const GREY = "#6b6a72";
const CHAR = 0.52;
const LINE = 1.25;
const CARD = { w: 300, h: 190 };

const r1 = (v: number) => Math.round(v * 10) / 10;

/** A transcript to keep on the board: times to a tenth of a second, at most 8000 lines. */
export function keepTranscript(segments: readonly Segment[]): Segment[] {
  return segments.slice(0, 8000).map((s) => ({ start: r1(s.start), end: r1(Math.max(s.start, s.end)), text: s.text.trim().slice(0, 2000) }));
}

/** The board for a lecture: frames, text, equations, the recording, a mind map and flashcards, top-left at 0, 0. */
export function lectureLayout(plan: LecturePlan, o: LectureLayoutOptions): FigurePart[] {
  const frames: FigurePart[] = [];
  const parts: FigurePart[] = [];
  const cue = (t: number) => (o.media ? { cue: { media: o.media.id, t: Math.round(t) } } : {});
  const said = o.transcript?.length ? { transcript: keepTranscript(o.transcript) } : {};
  const when = (t: number) => (o.media ? "" : ` (${clock(t)})`);
  /** Text wrapped to `width`; returns its height. */
  const text = (s: string, x: number, y: number, size: number, width: number, extra: object = {}, color = INK) => {
    const wrapped = wrapText(s, Math.max(10, Math.floor(width / (size * CHAR))));
    if (!wrapped) return 0;
    parts.push({ type: "text", text: wrapped, font: "sans", fontSize: size, color, x: r1(x), y: r1(y), ...extra } as FigurePart);
    return wrapped.split("\n").length * size * LINE;
  };

  // ---- the overview
  frames.push({ type: "frame", x: 0, y: 0, w: FRAME_W, h: FRAME_H, title: plan.title.slice(0, 80), order: 0 } as FigurePart);
  let y = 40;
  y += text(plan.title, PAD, y, 56, 600) + 20;
  if (plan.summary) y += text(plan.summary, PAD, y, 24, 580, {}, GREY) + 28;
  if (o.media?.kind === "voice") {
    parts.push({
      type: "voice",
      assetId: o.media.id,
      duration: Math.round(o.media.duration * 10) / 10,
      color: INK,
      x: PAD,
      y: r1(y),
      w: 472,
      h: 120,
      ...said,
    } as FigurePart);
    y += 120 + 16;
  } else if (o.media?.kind === "video") {
    parts.push({ type: "video", assetId: o.media.id, x: PAD, y: r1(y), w: 576, h: 324, ...said } as FigurePart);
    y += 324 + 16;
  }
  if (o.media) text("Press a topic's ▶ to play the lecture from there.", PAD, y, 18, 580, {}, GREY);
  else text("The recording wasn't kept with the board, so times are written beside each topic.", PAD, y, 18, 580, {}, GREY);
  let ty = 48;
  ty += text("In this lecture", 700, ty, 28, 520) + 12;
  plan.topics.forEach((t, i) => {
    ty += text(`${i + 1}. ${t.title}${when(t.start)}`, 700, ty, 22, 520, cue(t.start)) + 8;
  });

  // ---- the mind map, beside the overview
  const code = lectureMindmap(plan);
  const size = o.mindmap?.(code) ?? { w: 900, h: 600 };
  // As big as fits beside the overview: about its width, no taller than it.
  const k = Math.min(FRAME_H / Math.max(1, size.h), (FRAME_W * 0.9) / Math.max(1, size.w));
  parts.push({ type: "mindmap", x: FRAME_W + GAP, y: 0, w: r1(size.w * k), h: r1(size.h * k), source: code } as FigurePart);

  // ---- a frame per topic, in rows of three below
  let bottom = FRAME_H;
  plan.topics.forEach((t, i) => {
    const fx = (i % PER_ROW) * (FRAME_W + GAP);
    const fy = FRAME_H + GAP + Math.floor(i / PER_ROW) * (FRAME_H + GAP);
    let ly = fy + 40;
    ly += text(`${t.title}${when(t.start)}`, fx + PAD, ly, 44, 1100, cue(t.start)) + 24;
    for (const p of t.points) ly += text(`• ${p}`, fx + PAD, ly, 26, 600) + 10;
    if (t.terms.length) {
      ly += 18;
      ly += text("Key words", fx + PAD, ly, 26, 600) + 8;
      for (const term of t.terms) ly += text(`${term.term}: ${term.meaning}${when(term.at)}`, fx + PAD, ly, 22, 600) + 6;
    }
    // equations down the right
    let ey = fy + 140;
    for (const eq of t.equations) {
      const m = o.math(eq.latex);
      if (m) {
        let fs = 40;
        if (m.width * fs > 500) fs = Math.max(16, 500 / m.width);
        parts.push({
          type: "math",
          syntax: "tex",
          source: eq.latex,
          color: INK,
          x: fx + 720,
          y: r1(ey),
          size: r1(fs),
          w: Math.max(0.1, r1(m.width * fs)),
          h: Math.max(0.1, r1(m.height * fs)),
        } as FigurePart);
        ey += m.height * fs + 8;
      } else ey += text(eq.latex, fx + 720, ey, 24, 500) + 8;
      if (eq.note) ey += text(`${eq.note}${when(eq.at)}`, fx + 720, ey, 18, 500, {}, GREY);
      ey += 26;
    }
    const h = Math.max(FRAME_H, Math.ceil(Math.max(ly, ey) - fy + 40));
    frames.push({ type: "frame", x: fx, y: fy, w: FRAME_W, h, title: `${i + 1}. ${t.title}`.slice(0, 80), order: 0 } as FigurePart);
    bottom = Math.max(bottom, fy + h);
  });

  // ---- flashcards, in a row (or rows) under it all
  const top = bottom + GAP;
  plan.cards.forEach((c, i) => {
    parts.push({
      type: "flashcard",
      x: (i % 4) * (CARD.w + 24),
      y: top + Math.floor(i / 4) * (CARD.h + 24),
      w: CARD.w,
      h: CARD.h,
      front: c.front.slice(0, 1000),
      back: `${c.back} (${clock(c.at)})`.slice(0, 1000),
      side: "front",
      color: FLASHCARD_COLORS[i % (FLASHCARD_COLORS.length - 1)],
    } as FigurePart);
  });
  // Frames first, so everything sits on top of them.
  return [...frames, ...parts];
}
