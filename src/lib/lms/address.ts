import "server-only";

import { lookup } from "node:dns/promises";
import { isIP } from "node:net";
import { isPrivateAddress } from "./private";

/*
 * The school's address is typed by the person, and the server calls it: so
 * it must be a public https address, never one inside our own network (an
 * internal service, the cloud's metadata address). LMS_ALLOW_PRIVATE=1
 * lets the tests' stand-in platforms on localhost through.
 */

const allowPrivate = () => process.env.LMS_ALLOW_PRIVATE === "1";

/** The school's address, cleaned up (no path, no trailing slash), or an error to show. */
export async function schoolAddress(
  raw: string,
): Promise<{ ok: true; url: string } | { ok: false; error: string }> {
  let u: URL;
  try {
    u = new URL(
      /^https?:\/\//i.test(raw.trim()) ? raw.trim() : `https://${raw.trim()}`,
    );
  } catch {
    return {
      ok: false,
      error:
        "That isn't a web address. It looks like https://school.instructure.com",
    };
  }
  if (u.username || u.password)
    return { ok: false, error: "Leave the sign-in out of the address." };
  if (u.protocol !== "https:" && !(allowPrivate() && u.protocol === "http:"))
    return { ok: false, error: "The address has to start with https://" };
  if (!allowPrivate()) {
    const host = u.hostname.replace(/^\[|\]$/g, "");
    let addresses: string[];
    try {
      addresses = isIP(host)
        ? [host]
        : (await lookup(host, { all: true })).map((a) => a.address);
    } catch {
      return {
        ok: false,
        error: `Couldn't find ${u.hostname}. Check the address.`,
      };
    }
    if (!addresses.length || addresses.some(isPrivateAddress))
      return { ok: false, error: "That address isn't on the public internet." };
  }
  // Moodle often lives under a path (https://school.edu/moodle): keep it, without a trailing slash.
  const path = u.pathname
    .replace(/\/+$/, "")
    .replace(/\/(login|my|course|mod)(\/.*)?$/, "");
  return { ok: true, url: `${u.protocol}//${u.host}${path}` };
}

/** fetch with a time limit, and no following redirects to somewhere else unchecked. */
export async function lmsFetch(
  url: string,
  init: RequestInit = {},
  ms = 20_000,
): Promise<Response> {
  const res = await fetch(url, {
    ...init,
    redirect: "manual",
    signal: AbortSignal.timeout(ms),
  });
  if (res.status >= 300 && res.status < 400) {
    const to = res.headers.get("location");
    if (!to) return res;
    const next = new URL(to, url);
    const checked = await schoolAddress(next.origin);
    if (!checked.ok)
      throw new LmsError("The platform sent us somewhere we can't follow.");
    return lmsFetch(
      next.href,
      {
        ...init,
        method:
          init.method === "POST" && res.status === 303 ? "GET" : init.method,
        body: res.status === 303 ? undefined : init.body,
      },
      ms,
    );
  }
  return res;
}

export class LmsError extends Error {
  constructor(
    message: string,
    readonly status = 502,
  ) {
    super(message);
  }
}
