import "server-only";

import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { goals, goalSteps } from "@/db/schema";
import type { StepInfo } from "./tests";

/** One of this person's goal steps, with its goal's title, or null. */
export async function ownedStep(stepId: string, userId: string) {
  const [s] = await db
    .select({
      id: goalSteps.id,
      title: goalSteps.title,
      detail: goalSteps.detail,
      status: goalSteps.status,
      goalId: goalSteps.goalId,
      goalTitle: goals.title,
      goalWhy: goals.why,
    })
    .from(goalSteps)
    .innerJoin(goals, eq(goals.id, goalSteps.goalId))
    .where(and(eq(goalSteps.id, stepId), eq(goals.userId, userId)));
  return s ?? null;
}

export const stepInfoOf = (s: Awaited<ReturnType<typeof ownedStep>> | null): StepInfo =>
  s ? { id: s.id, title: s.title, goalId: s.goalId, status: s.status } : null;
