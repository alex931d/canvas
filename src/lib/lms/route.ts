import "server-only";

import { limiters } from "@/lib/auth/rate-limit";
import { getCurrentSession } from "@/lib/auth/session";
import { LmsError } from "./address";

/** Signed in, within the rate limit; then run, turning a platform's trouble into a message to show. */
export async function lmsRoute(
  run: (userId: string) => Promise<Response>,
): Promise<Response> {
  const { user } = await getCurrentSession();
  if (!user) return Response.json({ error: "Sign in first." }, { status: 401 });
  const limit = await limiters.lmsByUser.consume(user.id);
  if (!limit.ok)
    return Response.json(
      { error: `Too many in a row. Try again in ${limit.retryAfter} seconds.` },
      { status: 429 },
    );
  try {
    return await run(user.id);
  } catch (err) {
    if (err instanceof LmsError)
      return Response.json({ error: err.message }, { status: err.status });
    if (
      err instanceof Error &&
      (err.name === "TimeoutError" || err.name === "AbortError")
    ) {
      return Response.json(
        { error: "The school's platform took too long to answer." },
        { status: 504 },
      );
    }
    if (err instanceof TypeError)
      return Response.json(
        { error: "Couldn't reach the school's platform. Check the address." },
        { status: 502 },
      );
    console.error("[lms]", err);
    return Response.json(
      { error: "Something went wrong talking to the platform." },
      { status: 500 },
    );
  }
}
