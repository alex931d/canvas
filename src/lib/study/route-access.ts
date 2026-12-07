import "server-only";

import { z } from "zod";
import { getCurrentSession } from "@/lib/auth/session";
import { membershipRequiredResponse } from "@/lib/billing/membership";
import { getRole } from "@/lib/collab/access";

/*
 * Who may use the AI study tools on a drawing (summaries and tests): a
 * signed-in member who can see the drawing. Viewers too: what's made is theirs.
 */

export const IMAGE_DATA_URL = /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/;

/** A picture of the frame and the words in it, as sent by the editor. */
export const materialSchema = z.object({
  frameId: z.string().min(1).max(64),
  image: z.string().max(3_000_000, "That frame's picture is too large. Make the frame smaller.").regex(IMAGE_DATA_URL, "Expected an image data URL"),
  text: z.string().max(4000).default(""),
});

export async function studyAccess(drawingId: string, feature: string) {
  const { user } = await getCurrentSession();
  if (!user) return { error: Response.json({ error: `Sign in to use ${feature}.` }, { status: 401 }) } as const;
  if (!z.uuid().safeParse(drawingId).success || !(await getRole(drawingId, user.id))) {
    return { error: Response.json({ error: "Drawing not found." }, { status: 404 }) } as const;
  }
  const notMember = await membershipRequiredResponse(user.id, feature);
  if (notMember) return { error: notMember } as const;
  return { user } as const;
}

export const firstIssue = (err: z.ZodError) => err.issues[0]?.message ?? "Invalid body";
