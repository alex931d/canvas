/**
 * Spaced repetition with Leitner boxes. A new card is in box 0. Each time
 * you remember it, it moves up a box (two for "Easy") and comes back after
 * that box's gap; forget it and it drops to box 1 and comes back in ten
 * minutes, so it repeats until it sticks. Shared by the study page and the
 * server, which does the actual scheduling.
 */

export type Grade = "again" | "good" | "easy";

/** Days until a card in each box is due again. Box 0 = new. */
export const BOX_DAYS = [0, 1, 3, 7, 16, 35, 75, 160] as const;
export const MAX_BOX = BOX_DAYS.length - 1;
const AGAIN_MINUTES = 10;
const DAY_MS = 24 * 60 * 60 * 1000;

export function schedule(box: number, grade: Grade, now = new Date()): { box: number; dueAt: Date; lapse: boolean } {
  if (grade === "again") {
    return { box: 1, dueAt: new Date(now.getTime() + AGAIN_MINUTES * 60_000), lapse: box >= 2 };
  }
  const next = Math.min(MAX_BOX, Math.max(1, box + (grade === "easy" ? 2 : 1)));
  return { box: next, dueAt: new Date(now.getTime() + BOX_DAYS[next] * DAY_MS), lapse: false };
}

/** "10 min", "1 day", "3 days", "1 week", "5 weeks", "5 months". */
export function gapLabel(box: number, grade: Grade): string {
  if (grade === "again") return `${AGAIN_MINUTES} min`;
  const days = BOX_DAYS[Math.min(MAX_BOX, Math.max(1, box + (grade === "easy" ? 2 : 1)))];
  if (days < 7) return `${days} day${days === 1 ? "" : "s"}`;
  if (days < 60) {
    const weeks = Math.round(days / 7);
    return `${weeks} week${weeks === 1 ? "" : "s"}`;
  }
  return `${Math.round(days / 30)} months`;
}

/**
 * With an exam coming (`exam`, YYYY-MM-DD, the day of the exam), a card
 * isn't left until after it: it comes back by half the time that's left, so
 * every card gets seen a few more times before the day, and is due by the
 * day before at the latest. After the exam, the usual gaps apply.
 */
export function forExam(dueAt: Date, exam: string | null | undefined, now = new Date()): Date {
  if (!exam || !/^\d{4}-\d{2}-\d{2}$/.test(exam)) return dueAt;
  const day = new Date(`${exam}T00:00:00Z`).getTime();
  const left = day - now.getTime();
  if (left <= 0) return dueAt;
  const latest = now.getTime() + Math.max(AGAIN_MINUTES * 60_000, Math.min(left / 2, left - DAY_MS));
  return new Date(Math.min(dueAt.getTime(), latest));
}

/** Whole days from `now` until an exam day (0 on the day, negative after). */
export function daysUntil(exam: string, now = new Date()): number {
  const day = Date.UTC(+exam.slice(0, 4), +exam.slice(5, 7) - 1, +exam.slice(8, 10));
  const today = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.round((day - today) / DAY_MS);
}

/** "Exam in 12 days", "Exam tomorrow", "Exam today", "Exam passed". */
export function examLabel(exam: string, now = new Date()): string {
  const d = daysUntil(exam, now);
  if (d < 0) return "Exam passed";
  if (d === 0) return "Exam today";
  if (d === 1) return "Exam tomorrow";
  return `Exam in ${d} days`;
}
