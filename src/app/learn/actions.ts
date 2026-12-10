"use server";

import { redirect } from "next/navigation";
import { limiters } from "@/lib/auth/rate-limit";
import { requireUser } from "@/lib/auth/session";
import { BillingNotConfiguredError } from "@/lib/billing/stripe";
import { getOrCreateCustomerId } from "@/lib/billing/sync";
import { courseCheckout } from "@/lib/learn/billing";
import { courseById } from "@/lib/learn/catalog";
import { ownsCourse } from "@/lib/learn/data";
import { siteOrigin } from "@/lib/site-url";

export type BuyState = { error?: string };

/** Sends the signed-in person to Stripe to buy a course (or to it, if they own it). */
export async function buyCourse(
  _prev: BuyState,
  form: FormData,
): Promise<BuyState> {
  const courseId = String(form.get("course") ?? "");
  const course = courseById(courseId);
  if (!course) return { error: "There's no such course." };
  const user = await requireUser();
  if (await ownsCourse(user.id, course.id)) redirect(`/learn/${course.id}`);
  const limit = await limiters.billingByUser.consume(user.id);
  if (!limit.ok)
    return {
      error: `Too many tries in a row. Wait ${limit.retryAfter} seconds and try again.`,
    };
  let url: string | null;
  try {
    url = await courseCheckout({
      userId: user.id,
      customerId: await getOrCreateCustomerId(user),
      courseId: course.id,
      origin: await siteOrigin(),
    });
  } catch (err) {
    if (err instanceof BillingNotConfiguredError) {
      console.error("[learn]", err.message);
      return {
        error:
          "Buying courses isn't available right now. Please try again later.",
      };
    }
    console.error("[learn] couldn't start checkout:", err);
    return {
      error: "We couldn't reach our payment provider. Please try again.",
    };
  }
  if (!url)
    return { error: "Stripe didn't return a checkout page. Please try again." };
  redirect(url);
}
