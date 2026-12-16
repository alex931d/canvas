import { z } from "zod";
import { connect, connectionsOf } from "@/lib/lms/connections";
import { lmsRoute } from "@/lib/lms/route";

/*
 * Your school platforms:
 *   GET   the ones connected
 *   POST  { provider, baseUrl, token } connect one (the token is checked first, then kept encrypted)
 */

const body = z.object({
  provider: z.enum(["canvas", "moodle"]),
  baseUrl: z.string().trim().min(3).max(300),
  token: z.string().trim().min(8, "Paste the whole token.").max(500),
});

export async function GET() {
  return lmsRoute(async (userId) =>
    Response.json({ connections: await connectionsOf(userId) }),
  );
}

export async function POST(request: Request) {
  return lmsRoute(async (userId) => {
    const parsed = body.safeParse(await request.json().catch(() => null));
    if (!parsed.success)
      return Response.json(
        { error: parsed.error.issues[0]?.message ?? "Bad request" },
        { status: 400 },
      );
    const c = await connect(
      userId,
      parsed.data.provider,
      parsed.data.baseUrl,
      parsed.data.token,
    );
    return Response.json({ connection: c });
  });
}
