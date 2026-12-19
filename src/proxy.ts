import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE, SESSION_COOKIE_MAX_AGE, isPrivatePath, isPublicPath, secureCookies } from "@/lib/auth/constants";

/**
 * Runs before every request (see `config.matcher`):
 *
 * 1. CSRF protection (Lucia guide): non-GET requests must come from this
 *    site. Browsers send Sec-Fetch-Site, which must be "same-origin"; the
 *    Origin header must also match this host (a missing Origin is rejected
 *    in production). Server Actions also get Next.js's own check. The
 *    Stripe webhook is exempt: it's verified by Stripe's signature.
 * 2. Optimistic routing on the cookie alone: "/" without a session cookie
 *    shows the landing page (/welcome) instead of the drawings; the parts of
 *    the site that need an account (PRIVATE_PREFIXES) go to /login, and any
 *    other address is left to the app, so a missing page is a real 404. Every page, action and route still validates
 *    the session against the database.
 * 3. Keeps the cookie alive: re-sets it on page loads so active users stay
 *    signed in (Lucia's Next.js notes). Expiry itself is decided server-side.
 *
 * The REST API (/api/v1) is for programs, which send no Origin header: a
 * request there with an `Authorization: Bearer` token skips the CSRF check.
 * That's safe because those routes only accept the token (never the session
 * cookie), and another site can't make a browser send someone's token.
 */
const STRIPE_WEBHOOK_PATH = "/api/stripe/webhook";
/**
 * One-click unsubscribe (RFC 8058): mail providers POST to the link in an
 * email's List-Unsubscribe header from their own servers, with no Origin. The
 * unguessable token in the path is what lets it turn the email off, and
 * that's all it can do (src/lib/digest/weekly.ts).
 */
const UNSUBSCRIBE_PREFIX = "/api/unsubscribe/";
const API_PREFIX = "/api/v1/";
/**
 * LTI 1.3: a learning platform posts its login and its signed launch from
 * its own site, inside its frame. Neither uses cookies: the login only sends
 * the browser back to the platform, and a launch counts only with a valid
 * signature, state and nonce (src/lib/lti/launch.ts).
 */
const LTI_CROSS_SITE = new Set(["/api/lti/login", "/api/lti/launch"]);

export function proxy(request: NextRequest) {
  const { method, nextUrl } = request;

  // Stripe's servers send no Origin header; the route checks Stripe's signature instead.
  if (nextUrl.pathname === STRIPE_WEBHOOK_PATH) return NextResponse.next();
  if (nextUrl.pathname.startsWith(UNSUBSCRIBE_PREFIX)) return NextResponse.next();
  if (LTI_CROSS_SITE.has(nextUrl.pathname)) return NextResponse.next();
  if (nextUrl.pathname.startsWith(API_PREFIX) && /^Bearer\s/i.test(request.headers.get("authorization") ?? "")) {
    return NextResponse.next();
  }

  if (method !== "GET" && method !== "HEAD") {
    const fetchSite = request.headers.get("sec-fetch-site");
    if (fetchSite !== null && fetchSite !== "same-origin") {
      return new NextResponse("Forbidden: cross-site request", { status: 403 });
    }
    const origin = request.headers.get("origin");
    const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host");
    if (origin === null) {
      if (process.env.NODE_ENV === "production") {
        return new NextResponse("Forbidden: missing Origin header", { status: 403 });
      }
    } else {
      let originHost: string | null = null;
      try {
        originHost = new URL(origin).host;
      } catch {
        originHost = null;
      }
      if (!host || originHost !== host) {
        return new NextResponse("Forbidden: cross-site request", { status: 403 });
      }
    }
    return NextResponse.next();
  }

  const token = request.cookies.get(SESSION_COOKIE)?.value ?? null;
  const path = nextUrl.pathname;
  const isPublic = isPublicPath(path);
  const isApi = path.startsWith("/api/");

  if (!token && path === "/") {
    const welcome = nextUrl.clone();
    welcome.pathname = "/welcome";
    return NextResponse.rewrite(welcome);
  }

  if (!token && !isPublic && !isApi && isPrivatePath(path)) {
    const login = new URL("/login", request.url);
    login.searchParams.set("next", path + nextUrl.search);
    return NextResponse.redirect(login);
  }

  const response = NextResponse.next();
  if (token && !isApi) {
    response.cookies.set(SESSION_COOKIE, token, {
      httpOnly: true,
      secure: secureCookies(),
      sameSite: "lax",
      path: "/",
      maxAge: SESSION_COOKIE_MAX_AGE,
    });
  }
  return response;
}

export const config = {
  // Everything except build assets and the site's icons (browser tabs,
  // home screens and the web app manifest fetch them without a session),
  // and the service worker, which the browser fetches on its own.
  matcher: ["/((?!_next/static|_next/image|favicon.ico|icon.svg|apple-icon.png|icons/|manifest.webmanifest|sw.js|analytics.js|stats/).*)"],
};
