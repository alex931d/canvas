import type { Answer, Course, Lesson } from "@/lib/learn/types";

/*
 * Ready-made flashcards from a course lesson: its practice and quiz
 * questions, with the answer and the worked solution on the back. Program
 * questions are left out (they need running, not remembering). Each card
 * has a source, so adding a lesson's deck twice doesn't double it.
 */

export type ReadyCard = { front: string; back: string; sourceRef: string };

export function answerText(a: Answer): string | null {
  switch (a.type) {
    case "number":
      return `${a.value}${a.unit ? ` ${a.unit}` : ""}`;
    case "choice":
      return a.choices[a.correct] ?? null;
    case "expr":
      return `\`${a.value}\`${a.upToConstant ? " + C" : ""}`;
    case "written":
      return a.model;
    case "program":
      return null;
  }
}

export function lessonCards(course: Course, lesson: Lesson): ReadyCard[] {
  const out: ReadyCard[] = [];
  let n = 0;
  for (const step of lesson.steps) {
    if (step.kind !== "practice" && step.kind !== "quiz") continue;
    for (const q of step.questions) {
      n++;
      const answer = answerText(q.answer);
      if (!answer) continue;
      const choices = q.answer.type === "choice" ? `\n\n${q.answer.choices.map((c) => `- ${c}`).join("\n")}` : "";
      out.push({
        front: `${q.prompt.trim()}${choices}`.slice(0, 2000),
        back: `**${answer}**${q.solution.trim() ? `\n\n${q.solution.trim()}` : ""}`.slice(0, 2000),
        sourceRef: `course:${course.id}:${lesson.id}:${n}`,
      });
    }
  }
  return out;
}

/** The deck a course's cards go in. */
export const courseDeck = (course: Course) => course.title;
