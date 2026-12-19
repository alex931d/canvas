import { redirect } from "next/navigation";
import { deleteSessionCookie, getCurrentSession, invalidateSession } from "@/lib/auth/session";
import { boardForLaunch, linkIdentity, LtiError, takeTicket } from "@/lib/lti/launch";

/**
 * POST { t }: link the signed-in Studiables account to the platform user the
 * ticket came from, then open their board if the launch was for one.
 */
export async function POST(request: Request) {
  const form = await request.formData().catch(() => null);
  const t = String(form?.get("t") ?? "");
  if (form?.get("switch")) {
    const { session } = await getCurrentSession();
    if (session) await invalidateSession(session.id);
    await deleteSessionCookie();
    redirect(`/login?next=${encodeURIComponent(`/lti/link?t=${t}`)}`);
  }
  const { user } = await getCurrentSession();
  if (!user) redirect(`/login?next=${encodeURIComponent(`/lti/link?t=${t}`)}`);
  const ticket = await takeTicket(t);
  if (!ticket || ticket.kind !== "link") redirect("/lti/link?expired=1");
  await linkIdentity(ticket.platformId, ticket.sub, user.id);
  if (ticket.payload.linkId) {
    try {
      const board = await boardForLaunch(
        ticket.payload.linkId,
        ticket.platformId,
        user.id,
        ticket.payload.instructor,
        user.name || ticket.payload.name,
        ticket.payload.context,
      );
      redirect(`/drawings/${board}`);
    } catch (err) {
      if (!(err instanceof LtiError)) throw err;
    }
  }
  redirect("/lti/link?done=1");
}
