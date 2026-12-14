import "server-only";

import { z } from "zod";
import type { Course, Lesson, Question } from "@/lib/learn/types";
import { askAi, type ChatTurn } from "./chat";
import { parseJsonReply } from "./json-reply";

/*
 * The AI inside a Learn lesson. It knows the lesson's material (and, for a
 * question, its solution, which it keeps to itself when giving a hint):
 *
 *   hint      one nudge towards the next step, never the answer
 *   mark      marks a typed answer against the model answer
 *   ask       answers a question about the lesson
 *   practice  three new questions like the lesson's, with answers
 */

const STYLE = `Write math in LaTeX: $x^2$ inline, $$...$$ on its own line. Use short Markdown (bold, short lists). No headings, no tables. Be warm and brief.`;

/** The lesson as text, for the AI. Solutions are included only when asked. */
export function lessonText(
  course: Course,
  lesson: Lesson,
  withSolutions: boolean,
): string {
  const out = [
    `Course: ${course.title}. Lesson: ${lesson.title}. Goal: ${lesson.goal}`,
  ];
  for (const s of lesson.steps) {
    if (s.kind === "read") out.push(`## ${s.title}\n${s.body}`);
    else if (s.kind === "example")
      out.push(`## Example: ${s.title}\n${s.problem}\n${s.steps.join("\n")}`);
    else if (s.kind === "graph" || s.kind === "lab")
      out.push(`## ${s.title}\n${s.body}${s.ask ? `\n${s.ask}` : ""}`);
    else if (s.kind === "practice")
      for (const q of s.questions)
        out.push(
          `## Practice question\n${q.prompt}${withSolutions ? `\nSolution: ${q.solution}` : ""}`,
        );
    // Quiz questions stay out: the tutor mustn't give their answers away.
  }
  return out.join("\n\n");
}

const answerOf = (q: Question) =>
  q.answer.type === "number"
    ? String(q.answer.value) + (q.answer.unit ? ` ${q.answer.unit}` : "")
    : q.answer.type === "choice"
      ? q.answer.choices[q.answer.correct]
      : q.answer.type === "expr"
        ? q.answer.value
        : q.answer.model;

export async function lessonHint(
  course: Course,
  lesson: Lesson,
  q: { prompt: string; solution: string; attempt?: string },
): Promise<string> {
  const reply = await askAi({
    name: "lesson hint",
    json: false,
    temperature: 0.3,
    system: `You are a patient tutor inside a ${course.title} lesson on Studiables. The student is stuck on a practice question. Give ONE hint: the next idea or step to try. Never give the final answer or do the whole working, even if asked. If they've shown an attempt, point at the first thing to rethink. One to three sentences. ${STYLE}\n\nThe lesson:\n${lessonText(course, lesson, false)}`,
    user: `Question: ${q.prompt}\n\n(Solution, for you only, never to be revealed: ${q.solution})${q.attempt ? `\n\nThe student's attempt so far: ${q.attempt}` : ""}`,
  });
  return reply.trim();
}

const markSchema = z.object({
  correct: z.boolean(),
  feedback: z.string().min(1).max(2000),
});
export type Marking = z.infer<typeof markSchema>;

export async function markLessonAnswer(
  course: Course,
  lesson: Lesson,
  q: { prompt: string; model: string; answer: string },
): Promise<Marking> {
  const reply = await askAi({
    name: "lesson marking",
    temperature: 0,
    system: `You mark a student's answer to a ${course.title} practice question on Studiables. Compare it with the model answer. Mark it correct if the reasoning and result are right, even if worded or set out differently; equivalent forms count. If it's wrong or incomplete, say what's wrong first, kindly, and what to fix, without simply handing over the full solution. Reply with JSON: {"correct": boolean, "feedback": "..."} where feedback is 1-4 sentences. ${STYLE}\n\nThe lesson:\n${lessonText(course, lesson, false)}`,
    user: `Question: ${q.prompt}\n\nModel answer: ${q.model}\n\nStudent's answer: ${q.answer}`,
  });
  return markSchema.parse(parseJsonReply(reply));
}

export async function askAboutLesson(
  course: Course,
  lesson: Lesson,
  history: ChatTurn[],
  question: string,
): Promise<string> {
  const reply = await askAi({
    name: "lesson chat",
    json: false,
    temperature: 0.3,
    history,
    system: `You are a patient tutor inside a ${course.title} lesson on Studiables. Answer the student's questions about this lesson and the ideas around it. Explain why, not just what; keep it short unless they ask for more. If they ask for the answer to one of the lesson's practice questions, help them get there with a hint and a nudge instead of giving it away. Stay on studying. ${STYLE}\n\nThe lesson:\n${lessonText(course, lesson, true)}`,
    user: question,
  });
  return (
    reply.trim() ||
    "Sorry, I couldn't come up with an answer. Try asking another way."
  );
}

const practiceSchema = z.object({
  questions: z
    .array(
      z.object({
        prompt: z.string().min(3).max(1000),
        /** A number to type, or words and working. */
        kind: z.enum(["number", "written"]),
        value: z.number().finite().nullish(),
        answer: z.string().min(1).max(1500),
      }),
    )
    .min(1)
    .max(5),
});
export type ExtraQuestion = z.infer<typeof practiceSchema>["questions"][number];

export async function morePractice(
  course: Course,
  lesson: Lesson,
  avoid: string[],
): Promise<ExtraQuestion[]> {
  const examples = lesson.steps
    .flatMap((s) => (s.kind === "practice" ? s.questions : []))
    .map((q) => `- ${q.prompt} (answer: ${answerOf(q)})`);
  const reply = await askAi({
    name: "lesson practice",
    temperature: 0.7,
    system: `You write practice questions for a ${course.title} lesson on Studiables: like the lesson's own, at the same level, on the same ideas, but with new numbers and situations. Work each answer out carefully and double-check it. Prefer questions with a single number as the answer ("kind": "number", with "value" the exact number and "answer" a short worked solution). Use "kind": "written" for explain-or-show questions, with a model answer. Reply with JSON: {"questions": [{"prompt": "...", "kind": "number"|"written", "value": number|null, "answer": "..."}]} with exactly 3 questions. ${STYLE}\n\nThe lesson:\n${lessonText(course, lesson, false)}\n\nIts own questions:\n${examples.join("\n")}`,
    user: avoid.length
      ? `Make 3 new ones, different from these:\n${avoid.map((a) => `- ${a}`).join("\n")}`
      : "Make 3 new ones.",
  });
  const parsed = practiceSchema.parse(parseJsonReply(reply));
  return parsed.questions.map((q) =>
    q.kind === "number" && (q.value === null || q.value === undefined)
      ? { ...q, kind: "written" as const }
      : q,
  );
}
