import "server-only";

import type Stripe from "stripe";
import { stripe } from "@/lib/billing/stripe";
import { courseById } from "./catalog";
import { recordPurchase } from "./data";
import { COURSE_PRICE_CENTS } from "./types";

/*
 * Paying for a Learn course: a one-time Stripe Checkout (mode "payment")
 * for $13, tagged with the course and the person in its metadata. Once
 * Stripe says it's paid, by the return page or the webhook, the purchase is
 * recorded.
 */

export const COURSE_KIND = "learn-course";

/** The checkout page for a course. */
export async function courseCheckout(p: {
  userId: string;
  customerId: string;
  courseId: string;
  origin: string;
}): Promise<string | null> {
  const course = courseById(p.courseId);
  if (!course) throw new Error(`No such course: ${p.courseId}`);
  const metadata = { kind: COURSE_KIND, courseId: course.id, userId: p.userId };
  const session = await stripe().checkout.sessions.create({
    mode: "payment",
    customer: p.customerId,
    client_reference_id: p.userId,
    line_items: [
      {
        quantity: 1,
        price_data: {
          currency: "usd",
          unit_amount: COURSE_PRICE_CENTS,
          product_data: {
            name: `${course.title} course`,
            description: `${course.lessons.length} lessons on Studiables, yours to keep`,
          },
        },
      },
    ],
    metadata,
    payment_intent_data: { metadata },
    allow_promotion_codes: true,
    success_url: `${p.origin}/learn/${course.id}?checkout=success&session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${p.origin}/learn/${course.id}?checkout=canceled`,
  });
  return session.url;
}

/**
 * Record the course a finished checkout paid for. Only a paid session of
 * ours counts, and (when given) only for the person who's looking.
 */
export async function recordPaidSession(
  session: Stripe.Checkout.Session,
  forUser?: string,
): Promise<string | null> {
  const meta = session.metadata ?? {};
  if (
    session.mode !== "payment" ||
    meta.kind !== COURSE_KIND ||
    !meta.courseId ||
    !meta.userId
  )
    return null;
  if (
    session.payment_status !== "paid" &&
    session.payment_status !== "no_payment_required"
  )
    return null;
  if (forUser && meta.userId !== forUser) return null;
  await recordPurchase({
    userId: meta.userId,
    courseId: meta.courseId,
    amount: session.amount_total ?? COURSE_PRICE_CENTS,
    currency: session.currency ?? "usd",
    sessionId: session.id,
  });
  return meta.courseId;
}

/** The return page: look the session up at Stripe and record it if it's paid. */
export async function confirmCheckout(
  sessionId: string,
  userId: string,
): Promise<string | null> {
  if (!/^cs_[A-Za-z0-9_]+$/.test(sessionId)) return null;
  const session = await stripe().checkout.sessions.retrieve(sessionId);
  return recordPaidSession(session, userId);
}
