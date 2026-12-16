import { NextResponse } from "next/server";
import { setByToken } from "@/lib/digest/weekly";

/*
 * The List-Unsubscribe link of the weekly summary email. A mail app's own
 * "Unsubscribe" POSTs here (RFC 8058 one-click) and that turns it off; the
 * proxy lets it through without an Origin (src/proxy.ts). Opening it in a
 * browser shows the page instead, which asks first: link checkers that open
 * every link in an email mustn't unsubscribe anyone.
 */

export async function POST(
  _request: Request,
  { params }: RouteContext<"/api/unsubscribe/[token]">,
) {
  const { token } = await params;
  const ok = await setByToken(token, false);
  return new NextResponse(
    ok ? "Unsubscribed from the weekly summary." : "That link isn't valid.",
    {
      status: ok ? 200 : 404,
      headers: { "content-type": "text/plain; charset=utf-8" },
    },
  );
}

export async function GET(
  request: Request,
  { params }: RouteContext<"/api/unsubscribe/[token]">,
) {
  const { token } = await params;
  return NextResponse.redirect(
    new URL(`/unsubscribe/${encodeURIComponent(token)}`, request.url),
    303,
  );
}
