import type { NextRequest } from "next/server";
import { createSession, getCurrentSession, setSessionCookie } from "@/lib/auth/session";
import { twoFactorPath } from "@/lib/auth/next-path";
import { twoFactorStatus } from "@/lib/auth/two-factor";
import { errorPage } from "@/lib/lti/page";
import { boardForLaunch, LtiError, takeTicket, userFor } from "@/lib/lti/launch";

/**
 * GET ?t=<ticket>: from a launch, in its own tab. The platform vouched for
 * who this is and their account is linked, so they're signed in to it here
 * (still asked for their two-factor code if they use one), and their board
 * opens: the teacher's original, or their own copy.
 */
export async function GET(request: NextRequest) {
  const ticket = await takeTicket(request.nextUrl.searchParams.get("t") ?? "");
  if (!ticket || ticket.kind !== "open" || !ticket.payload.linkId) {
    return errorPage("This link has expired or was already used. Open Studiables again from your course.");
  }
  const userId = await userFor(ticket.platformId, ticket.sub);
  if (!userId) return errorPage("Your account isn't linked any more. Open Studiables again from your course.");
  let board: string;
  try {
    board = await boardForLaunch(
      ticket.payload.linkId,
      ticket.platformId,
      userId,
      ticket.payload.instructor,
      ticket.payload.name,
      ticket.payload.context,
    );
  } catch (err) {
    if (err instanceof LtiError) return errorPage(err.message, 404);
    throw err;
  }
  const to = `/drawings/${board}`;
  const { user } = await getCurrentSession();
  if (user?.id !== userId) {
    const twoFactor = (await twoFactorStatus(userId)).enabled;
    await setSessionCookie(await createSession(userId, { twoFactorPending: twoFactor }));
    if (twoFactor) return Response.redirect(new URL(twoFactorPath(to), request.nextUrl), 303);
  }
  return Response.redirect(new URL(to, request.nextUrl), 303);
}
