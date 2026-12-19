import { and, desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { drawings } from "@/db/schema";
import { esc, errorPage, ltiPage } from "@/lib/lti/page";
import { LtiError, makeTicket, userFor, verifyLaunch, type Launch } from "@/lib/lti/launch";
import { TEMPLATES } from "@/lib/canvas/templates";

/**
 * LTI 1.3 step 2: the platform posts its signed launch here. After checking
 * it, the page in the platform's frame offers what's next: linking a
 * Studiables account the first time, opening the board (in its own tab,
 * where Studiables' sign-in works), or, for a teacher adding Studiables to
 * the course, choosing which board.
 */
export async function POST(request: Request) {
  const form = await request.formData().catch(() => null);
  const idToken = form?.get("id_token");
  const state = form?.get("state");
  if (typeof idToken !== "string" || typeof state !== "string") {
    const error = form?.get("error_description") ?? form?.get("error");
    return errorPage(typeof error === "string" ? `The platform said: ${error}` : "The platform didn't send a launch.");
  }
  let l: Launch;
  try {
    l = await verifyLaunch(idToken, state);
  } catch (err) {
    if (err instanceof LtiError) return errorPage(err.message, 401);
    console.error("[lti] launch", err);
    return errorPage("Something went wrong checking the launch. Try again.", 500);
  }

  const userId = await userFor(l.platform.id, l.sub);
  if (!userId) {
    const t = await makeTicket("link", l);
    return ltiPage(
      "Link your Studiables account",
      `<h1>Hi ${esc(l.name.split(" ")[0])}, link your Studiables account</h1>
<p>The first time you use Studiables from ${esc(l.platform.name)}, sign in (or make an account) so your boards are kept in it.</p>
<div class="row"><a class="button" href="/lti/link?t=${t}" target="_blank" rel="opener" data-testid="lti-link">Link my account</a></div>
<p class="muted">It opens in a new tab.${l.kind === "resource" && l.linkId ? " Your board opens there once it's linked." : " Then come back here and open Studiables again."}</p>`,
    );
  }

  if (l.kind === "deep-link") {
    if (!l.instructor) return errorPage("Only teachers can add Studiables to a course.", 403);
    const t = await makeTicket("pick", l);
    const mine = await db
      .select({ id: drawings.id, title: drawings.title })
      .from(drawings)
      .where(and(eq(drawings.userId, userId)))
      .orderBy(desc(drawings.updatedAt))
      .limit(40);
    const boards = mine
      .map(
        (d, i) =>
          `<label class="choice"><input type="radio" name="choice" value="board:${d.id}" ${i === 0 ? "checked" : ""}> ${esc(d.title)}</label>`,
      )
      .join("");
    const templates = TEMPLATES.filter((x) => x.id !== "blank")
      .map(
        (x) =>
          `<label class="choice"><input type="radio" name="choice" value="template:${x.id}" ${!mine.length && x.id === "problem-set" ? "checked" : ""}> ${esc(x.title)} <span class="muted">${esc(x.blurb)}</span></label>`,
      )
      .join("");
    return ltiPage(
      "Add a board",
      `<h1>Add a Studiables board</h1>
<p>Each student gets their own copy to work on. You can see all of them.</p>
<form method="post" action="/api/lti/deep-link" class="card" data-testid="lti-picker">
<input type="hidden" name="t" value="${t}">
${mine.length ? `<h2>Your boards</h2><div class="list">${boards}</div>` : ""}
<h2>A new board from a template</h2><div class="list">${templates}
<label class="choice"><input type="radio" name="choice" value="template:blank"> Blank</label></div>
<label class="muted" for="title">Title in the course</label>
<input type="text" id="title" name="title" maxlength="120" placeholder="Uses the board's own title">
<div class="row"><button class="button" data-testid="lti-add">Add to the course</button></div>
</form>`,
    );
  }

  if (!l.linkId) {
    return errorPage(
      l.instructor
        ? "This link doesn't point at a board yet. Add Studiables to the course again and choose a board."
        : "This link doesn't point at a board yet. Ask your teacher.",
    );
  }
  const t = await makeTicket("open", l);
  return ltiPage(
    "Open your board",
    `<h1>${l.instructor ? "Open the board" : "Open your board"}</h1>
<p>${l.instructor ? "Your students each work on their own copy." : "It's your own copy: your teacher can see it."}</p>
<div class="row"><a class="button" href="/lti/open?t=${t}" target="_blank" data-testid="lti-open">Open in Studiables</a>
${l.instructor ? `<a class="button secondary" href="/lti/class/${esc(l.linkId)}" target="_blank" data-testid="lti-class">See students' boards</a>` : ""}</div>
<p class="muted">It opens in a new tab.</p>`,
  );
}
