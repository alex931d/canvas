import { eq } from "drizzle-orm";
import { db } from "@/db";
import { drawings } from "@/db/schema";
import { normalizeDrawing, emptyDrawing } from "@/lib/canvas/schema";
import { templateById } from "@/lib/canvas/templates";
import { autoPost, errorPage } from "@/lib/lti/page";
import { createLink, deepLinkResponse, takeTicket, userFor } from "@/lib/lti/launch";
import { platformById } from "@/lib/lti/platforms";
import { siteOrigin } from "@/lib/site-url";

/**
 * The teacher's choice from the deep-linking picker (posted from inside the
 * platform's frame, with its one-time ticket): make the link, sign the
 * response and post it back to the platform.
 */
export async function POST(request: Request) {
  const form = await request.formData().catch(() => null);
  const t = form?.get("t");
  const choice = String(form?.get("choice") ?? "");
  const named = String(form?.get("title") ?? "")
    .trim()
    .slice(0, 120);
  const ticket = typeof t === "string" ? await takeTicket(t) : null;
  if (!ticket || ticket.kind !== "pick" || !ticket.payload.deepLink || !ticket.payload.deploymentId) {
    return errorPage("This took too long. Choose Studiables again from your course.");
  }
  const platform = await platformById(ticket.platformId);
  const userId = platform ? await userFor(platform.id, ticket.sub) : null;
  if (!platform || !userId) return errorPage("Your account isn't linked any more. Open Studiables again from your course.");

  let drawingId: string;
  let title: string;
  if (choice.startsWith("board:")) {
    const [d] = await db
      .select({ id: drawings.id, title: drawings.title, userId: drawings.userId })
      .from(drawings)
      .where(eq(drawings.id, choice.slice(6)));
    if (!d || d.userId !== userId) return errorPage("That board isn't yours to add.", 403);
    drawingId = d.id;
    title = named || d.title;
  } else if (choice.startsWith("template:")) {
    const tpl = templateById(choice.slice(9));
    if (!tpl) return errorPage("Choose a board or a template.");
    title = named || (tpl.id === "blank" ? "Studiables board" : tpl.title);
    const [row] = await db
      .insert(drawings)
      .values({ userId, title, data: tpl.id === "blank" ? emptyDrawing() : normalizeDrawing(tpl.build()) })
      .returning({ id: drawings.id });
    drawingId = row.id;
  } else return errorPage("Choose a board or a template.");

  const link = await createLink(platform.id, drawingId, title, userId, ticket.payload.context);
  const jwt = await deepLinkResponse(
    { platform, deploymentId: ticket.payload.deploymentId, deepLink: ticket.payload.deepLink },
    [{ title, linkId: link.id }],
    `${await siteOrigin()}/api/lti/launch`,
  );
  return autoPost(ticket.payload.deepLink.returnUrl, { JWT: jwt });
}
