import "server-only";

import type { WeekSummary } from "@/lib/digest/weekly";
import type { Email } from "./send";

/*
 * The emails Studiables sends. Each has a plain-text part (what the console
 * fallback prints) and a simple HTML part with inline styles, which is what
 * email clients need.
 */

type Message = Omit<Email, "to">;

const esc = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

// Single quotes only: this goes inside double-quoted style attributes.
const FONT = `'Public Sans', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif`;

/** One centred white card on the app's beige background. `body` is trusted HTML. */
function page(preview: string, body: string) {
  return `<!doctype html>
<html lang="en">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="color-scheme" content="light"></head>
<body style="margin:0;padding:0;background:#f8f4f0;">
<div style="display:none;max-height:0;overflow:hidden;">${esc(preview)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f8f4f0;">
<tr><td align="center" style="padding:32px 16px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#ffffff;border-radius:12px;">
<tr><td style="padding:32px;font-family:${FONT};color:#201f24;font-size:15px;line-height:1.6;">
<div style="font-size:24px;font-weight:800;letter-spacing:-0.04em;margin-bottom:24px;">studiables<span style="color:#98908b;">.com</span></div>
${body}
</td></tr>
</table>
</td></tr>
</table>
</body>
</html>`;
}

const p = (html: string, muted = false) =>
  `<p style="margin:0 0 16px;${muted ? "color:#696868;font-size:13px;" : ""}">${html}</p>`;

const button = (href: string, label: string) =>
  `<p style="margin:24px 0;"><a href="${esc(href)}" style="display:inline-block;font-family:${FONT};background:#201f24;color:#ffffff;text-decoration:none;font-weight:700;font-size:14px;padding:14px 24px;border-radius:8px;">${esc(label)}</a></p>`;

/** "12345678" → "1234 5678", easier to read and type. */
const grouped = (code: string) => `${code.slice(0, 4)} ${code.slice(4)}`;

export function verificationEmail({ name, code, link }: { name: string; code: string; link: string | null }): Message {
  const text = [
    `Hi ${name},`,
    "",
    "Here's your code to confirm your email for Studiables:",
    "",
    `    ${grouped(code)}`,
    "",
    link ? `Enter it on the page that asked for it, or open this link to fill it in:\n${link}` : "Enter it on the page that asked for it.",
    "",
    "The code works for 15 minutes. If you didn't sign up for Studiables, you can ignore this email.",
  ].join("\n");
  const html = page(
    `Your Studiables code is ${grouped(code)}`,
    p(`Hi ${esc(name)},`) +
      p("Here's your code to confirm your email for Studiables:") +
      `<p style="margin:0 0 16px;font-family:${FONT};font-size:32px;font-weight:800;letter-spacing:0.12em;font-variant-numeric:tabular-nums;background:#f8f4f0;border-radius:8px;padding:12px 20px;display:inline-block;">${grouped(code)}</p>` +
      (link
        ? p("Enter it on the page that asked for it, or fill it in from here:") + button(link, "Confirm my email")
        : p("Enter it on the page that asked for it.")) +
      p("The code works for 15 minutes. If you didn't sign up for Studiables, you can ignore this email.", true),
  );
  return { subject: `${grouped(code)} is your Studiables code`, text, html };
}

export function passwordResetEmail({ name, link }: { name: string; link: string }): Message {
  const text = [
    `Hi ${name},`,
    "",
    "Someone asked to reset the password for the Studiables account that uses this email. Open this link to choose a new password:",
    "",
    link,
    "",
    "The link works once, for 1 hour. If you didn't ask for this, ignore this email and your password stays the same.",
  ].join("\n");
  const html = page(
    "Choose a new password for Studiables",
    p(`Hi ${esc(name)},`) +
      p("Someone asked to reset the password for the Studiables account that uses this email. Choose a new password here:") +
      button(link, "Choose a new password") +
      p(`Or paste this link into your browser:<br><a href="${esc(link)}" style="color:#277c78;word-break:break-all;">${esc(link)}</a>`, true) +
      p("The link works once, for 1 hour. If you didn't ask for this, ignore this email and your password stays the same.", true),
  );
  return { subject: "Reset your Studiables password", text, html };
}

export function passwordChangedEmail({ name, email, resetLink }: { name: string; email: string; resetLink: string | null }): Message {
  const ifNotYou = resetLink
    ? `If you didn't, reset your password now: ${resetLink}`
    : "If you didn't, reset your password now from the Studiables login page.";
  const text = [
    `Hi ${name},`,
    "",
    `The password for your Studiables account (${email}) was just changed, and every device that was signed in has been signed out.`,
    "",
    `If you changed it, there's nothing else to do. ${ifNotYou}`,
  ].join("\n");
  const html = page(
    "Your Studiables password was changed",
    p(`Hi ${esc(name)},`) +
      p(`The password for your Studiables account (${esc(email)}) was just changed, and every device that was signed in has been signed out.`) +
      p("If you changed it, there's nothing else to do.") +
      (resetLink
        ? p("If you didn't, reset your password now:") + button(resetLink, "Reset my password")
        : p("If you didn't, reset your password now from the Studiables login page.")),
  );
  return { subject: "Your Studiables password was changed", text, html };
}

/**
 * A security change to the account: what happened, then "if you didn't, reset
 * your password". Two-factor and Google sign-in changes use this.
 */
function securityNotice({
  subject,
  name,
  lines,
  resetLink,
}: {
  subject: string;
  name: string;
  /** Plain sentences (escaped for the HTML part). */
  lines: string[];
  resetLink: string | null;
}): Message {
  const ifNotYou = resetLink
    ? `If it wasn't you, reset your password now: ${resetLink}`
    : "If it wasn't you, reset your password now from the Studiables login page.";
  const text = [`Hi ${name},`, "", ...lines.flatMap((l) => [l, ""]), ifNotYou].join("\n");
  const html = page(
    subject,
    p(`Hi ${esc(name)},`) +
      lines.map((l) => p(esc(l))).join("") +
      (resetLink
        ? p("If it wasn't you, reset your password now:") + button(resetLink, "Reset my password")
        : p("If it wasn't you, reset your password now from the Studiables login page.")),
  );
  return { subject, text, html };
}

type Notice = { name: string; email: string; resetLink: string | null };

export function twoFactorOnEmail({ name, email, resetLink }: Notice): Message {
  return securityNotice({
    subject: "Two-factor sign-in is on for your Studiables account",
    name,
    lines: [
      `Two-factor sign-in was just turned on for your Studiables account (${email}). Logging in now also needs a code from your authenticator app, or one of your recovery codes.`,
      "Every other device that was signed in has been signed out.",
    ],
    resetLink,
  });
}

export function twoFactorOffEmail({ name, email, resetLink, byStaff }: Notice & { byStaff: boolean }): Message {
  return securityNotice({
    subject: "Two-factor sign-in is off for your Studiables account",
    name,
    lines: [
      byStaff
        ? `Two-factor sign-in was turned off for your Studiables account (${email}) by the Studiables team, as you asked. Logging in now only needs your password. You can turn it on again in Settings.`
        : `Two-factor sign-in was just turned off for your Studiables account (${email}). Logging in now only needs your password.`,
    ],
    resetLink,
  });
}

export function recoveryCodeUsedEmail({ name, email, resetLink, left }: Notice & { left: number }): Message {
  return securityNotice({
    subject: "A recovery code was used to log in to Studiables",
    name,
    lines: [
      `Someone just logged in to your Studiables account (${email}) with one of your two-factor recovery codes. Each code works once; you have ${left} left.`,
      left <= 3
        ? "You're running low: make new ones in Settings, under Signing in."
        : "You can make a new set any time in Settings, under Signing in.",
    ],
    resetLink,
  });
}

export function googleLinkedEmail({ name, email, resetLink, googleEmail }: Notice & { googleEmail: string }): Message {
  return securityNotice({
    subject: "Google sign-in was added to your Studiables account",
    name,
    lines: [
      `Your Studiables account (${email}) can now be logged in to with the Google account ${googleEmail}.`,
      "You can disconnect it in Settings, under Signing in.",
    ],
    resetLink,
  });
}

export function workspaceInviteEmail({
  inviter,
  workspace,
  role,
  link,
}: {
  inviter: string;
  workspace: string;
  role: "editor" | "viewer";
  link: string;
}): Message {
  const what = role === "editor" ? "draw on its drawings together, live" : "open its drawings and follow along as they change";
  const subject = `${inviter} invited you to ${workspace} on Studiables`;
  const text = [
    "Hi,",
    "",
    `${inviter} invited you to the workspace "${workspace}" on Studiables, where you'll be able to ${what}.`,
    "",
    `Join it here (it works for 14 days, with an account for this email address):\n${link}`,
    "",
    "If you weren't expecting this, you can ignore this email.",
  ].join("\n");
  const html = page(
    subject,
    p(`${esc(inviter)} invited you to the workspace <strong>${esc(workspace)}</strong> on Studiables, where you'll be able to ${esc(what)}.`) +
      button(link, "Join the workspace") +
      p("The link works for 14 days, with a Studiables account for this email address. If you weren't expecting this, you can ignore this email.", true),
  );
  return { subject, text, html };
}

/** What's held in an account after its membership ended, in words: "3 drawings and 12 flashcards". */
function heldWords({ drawings, flashcards }: { drawings: number; flashcards: number }) {
  const parts = [
    drawings ? `${drawings} ${drawings === 1 ? "drawing" : "drawings"}` : null,
    flashcards ? `${flashcards} ${flashcards === 1 ? "flashcard" : "flashcards"}` : null,
  ].filter(Boolean);
  return parts.length ? parts.join(" and ") : "profile picture";
}

type Held = {
  name: string;
  drawings: number;
  flashcards: number;
  /** The day it goes, written out ("December 26, 2026"). */
  deleteOn: string;
  /** Where to renew and where to move drawings into the browser; null when the site's address isn't known. */
  pricingLink: string | null;
  homeLink: string | null;
};

/** Sent when a membership ends with things still in the account: what happens, and when. */
export function storageEndedEmail(held: Held): Message {
  const what = heldWords(held);
  const subject = `Your Studiables membership has ended: your ${what} will be deleted on ${held.deleteOn}`;
  const steps = [
    `Renew any time before then and everything stays as it is${held.pricingLink ? `: ${held.pricingLink}` : "."}`,
    `Or keep your drawings for free: open Studiables${held.homeLink ? ` (${held.homeLink})` : ""} and move them into your browser from the home page. Flashcards are part of the membership and can't be moved.`,
  ];
  const text = [
    `Hi ${held.name},`,
    "",
    `Your Studiables membership has ended. Without a membership, Studiables keeps drawings in your browser rather than on our server, so the ${what} in your account will be deleted on ${held.deleteOn}, 30 days from now.`,
    "",
    ...steps,
    "",
    "We'll remind you a week before.",
  ].join("\n");
  const html = page(
    subject,
    p(`Hi ${esc(held.name)},`) +
      p(
        `Your Studiables membership has ended. Without a membership, Studiables keeps drawings in your browser rather than on our server, so the <strong>${esc(what)}</strong> in your account will be deleted on <strong>${esc(held.deleteOn)}</strong>, 30 days from now.`,
      ) +
      (held.pricingLink ? button(held.pricingLink, "Renew membership") : "") +
      p(
        `Or keep your drawings for free: open Studiables${held.homeLink ? ` (<a href="${esc(held.homeLink)}" style="color:#201f24;">${esc(held.homeLink)}</a>)` : ""} and move them into your browser from the home page. Flashcards are part of the membership and can't be moved.`,
      ) +
      p("We'll remind you a week before.", true),
  );
  return { subject, text, html };
}

/** A week before the account's drawings and flashcards are deleted. */
export function storageReminderEmail(held: Held): Message {
  const what = heldWords(held);
  const subject = `Your ${what} on Studiables will be deleted on ${held.deleteOn}`;
  const text = [
    `Hi ${held.name},`,
    "",
    `A reminder: your Studiables membership has ended, and the ${what} in your account will be deleted on ${held.deleteOn}, a week from now.`,
    "",
    `Renew to keep everything${held.pricingLink ? `: ${held.pricingLink}` : "."}`,
    `Or move your drawings into your browser from the home page${held.homeLink ? ` (${held.homeLink})` : ""} to keep them on the free plan.`,
  ].join("\n");
  const html = page(
    subject,
    p(`Hi ${esc(held.name)},`) +
      p(
        `A reminder: your Studiables membership has ended, and the <strong>${esc(what)}</strong> in your account will be deleted on <strong>${esc(held.deleteOn)}</strong>, a week from now.`,
      ) +
      (held.pricingLink ? button(held.pricingLink, "Renew membership") : "") +
      p(
        `Or move your drawings into your browser from the home page${held.homeLink ? ` (<a href="${esc(held.homeLink)}" style="color:#201f24;">${esc(held.homeLink)}</a>)` : ""} to keep them on the free plan.`,
        true,
      ),
  );
  return { subject, text, html };
}

// ------------------------------------------------------------ weekly summary

type WeekLinks = { site: string; settingsLink: string; unsubscribeLink: string };

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const DAY_LETTERS = ["M", "T", "W", "T", "F", "S", "S"];
const DAY_NAMES = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

/** "42 flashcards, 2 lessons and 1 test", or null when there's nothing to count. */
function weekCounts(s: WeekSummary): string | null {
  const lessons = s.courses.reduce((n, c) => n + c.finished, 0);
  const parts = [
    s.cards ? plural(s.cards, "flashcard") : null,
    lessons ? plural(lessons, "lesson") : null,
    s.tests.count ? plural(s.tests.count, "test") : null,
    s.boards.count ? plural(s.boards.count, "board") : null,
  ].filter((p): p is string => !!p);
  if (!parts.length) return null;
  return parts.length === 1 ? parts[0] : `${parts.slice(0, -1).join(", ")} and ${parts.at(-1)}`;
}

const andMore = (titles: string[], count: number) =>
  titles.join(", ") + (count > titles.length ? ` and ${plural(count - titles.length, "more", "more")}` : "");

/** Sunday evening: what someone studied in the week just gone (src/lib/digest/weekly.ts). */
export function weeklySummaryEmail(s: WeekSummary, links: WeekLinks): Message {
  const counts = weekCounts(s);
  const studiedDays = s.days.filter(Boolean).length;
  const subject =
    s.streak >= 2
      ? `${s.streak} days in a row: your week on Studiables`
      : `Your week on Studiables${counts ? `: ${counts}` : ""}`;
  const streakLine =
    s.streak >= 2
      ? `You've studied ${s.streak} days in a row. Study a little tomorrow to keep the streak going.`
      : s.streak === 1
        ? "You studied today. Study a little tomorrow to start a streak."
        : `You studied on ${plural(studiedDays, "day")} this week. A little each day starts a streak.`;
  const courseHref = (id: string) => `${links.site}/learn/${id}`;
  const certHref = (id: string) => `${links.site}/certificates/${id}`;

  const text = [
    `Hi ${s.name},`,
    "",
    `Here's your week on Studiables${counts ? `: ${counts}` : ""}.`,
    "",
    `Days studied: ${s.days.map((d, i) => (d ? DAY_NAMES[i].slice(0, 3) : null)).filter(Boolean).join(", ") || "none"}`,
    streakLine,
    ...(s.tests.count ? ["", `Tests: ${andMore(s.tests.titles, s.tests.count)}`] : []),
    ...(s.boards.count ? ["", `Boards you worked on: ${andMore(s.boards.titles, s.boards.count)}`] : []),
    ...(s.courses.length
      ? [
          "",
          "Courses:",
          ...s.courses.map(
            (c) => `- ${c.title}: ${c.done} of ${c.total} lessons done${c.finished ? ` (${c.finished} this week)` : ""}. ${courseHref(c.id)}`,
          ),
        ]
      : []),
    ...s.certificates.flatMap((c) => ["", `You finished ${c.courseTitle}. Your certificate: ${certHref(c.id)}`]),
    "",
    `Open Studiables: ${links.site}/`,
    "",
    "You get this on Sundays after a week you've studied.",
    `Turn it off: ${links.unsubscribeLink}  (or in Settings: ${links.settingsLink})`,
  ].join("\n");

  const strip = `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:0 0 12px;"><tr>${s.days
    .map(
      (d, i) =>
        `<td style="padding:0 6px 0 0;"><div title="${DAY_NAMES[i]}${d ? ": studied" : ""}" style="width:34px;height:34px;line-height:34px;border-radius:17px;text-align:center;font-weight:700;font-size:13px;${
          d ? "background:#201f24;color:#ffffff;" : "background:#efe9e3;color:#98908b;"
        }">${DAY_LETTERS[i]}</div></td>`,
    )
    .join("")}</tr></table>`;

  const bar = (done: number, total: number) => {
    const pct = total ? Math.max(0, Math.min(100, Math.round((done / total) * 100))) : 0;
    return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:6px 0 0;border-radius:4px;background:#efe9e3;"><tr>${
      pct ? `<td width="${pct}%" style="height:8px;line-height:8px;font-size:0;background:#201f24;border-radius:4px;">&nbsp;</td>` : ""
    }<td style="height:8px;line-height:8px;font-size:0;">&nbsp;</td></tr></table>`;
  };
  const link = (href: string, label: string) => `<a href="${esc(href)}" style="color:#201f24;font-weight:700;">${esc(label)}</a>`;

  const html = page(
    subject,
    p(`Hi ${esc(s.name)},`) +
      p(`Here's your week on Studiables${counts ? `: <strong>${esc(counts)}</strong>` : ""}.`) +
      strip +
      p(esc(streakLine)) +
      (s.tests.count ? p(`<strong>Tests:</strong> ${esc(andMore(s.tests.titles, s.tests.count))}`) : "") +
      (s.boards.count ? p(`<strong>Boards you worked on:</strong> ${esc(andMore(s.boards.titles, s.boards.count))}`) : "") +
      (s.courses.length
        ? `<div style="margin:0 0 16px;">${s.courses
            .map(
              (c) =>
                `<div style="margin:0 0 14px;">${link(courseHref(c.id), c.title)}<span style="color:#696868;font-size:13px;"> · ${c.done} of ${c.total} lessons${
                  c.finished ? `, ${c.finished} this week` : ""
                }</span>${bar(c.done, c.total)}</div>`,
            )
            .join("")}</div>`
        : "") +
      s.certificates.map((c) => p(`You finished <strong>${esc(c.courseTitle)}</strong>. ${link(certHref(c.id), "See your certificate")}`)).join("") +
      button(`${links.site}/`, "Open Studiables") +
      p(
        `You get this on Sundays after a week you've studied. <a href="${esc(links.unsubscribeLink)}" style="color:#696868;">Turn it off</a> in one click, or in <a href="${esc(links.settingsLink)}" style="color:#696868;">Settings</a>.`,
        true,
      ),
  );
  return { subject, text, html };
}
