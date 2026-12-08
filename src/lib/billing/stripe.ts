import "server-only";

import Stripe from "stripe";
import { MEMBERSHIP_ANNUAL } from "./plan";

/**
 * The Stripe client and settings, from the environment:
 *
 *   STRIPE_SECRET_KEY      sk_test_... or sk_live_...
 *   STRIPE_PRICE_ID        price_... for the $5/month membership (npm run stripe:setup)
 *   STRIPE_ANNUAL_PRICE_ID optional: price_... for the $48/year one. Without it, the
 *                          price with MEMBERSHIP_ANNUAL's lookup key is used, made on
 *                          the first annual checkout if there isn't one
 *   STRIPE_WEBHOOK_SECRET  whsec_... from `stripe listen` or the Dashboard's webhook endpoint
 *
 * STRIPE_API_BASE is for the e2e tests only: it points the SDK at the local
 * mock in e2e/mock-stripe.mjs.
 */

export class BillingNotConfiguredError extends Error {
  constructor(variable: string) {
    super(`Memberships need ${variable} to be set (see "Memberships" in README.md).`);
    this.name = "BillingNotConfiguredError";
  }
}

function setting(name: "STRIPE_SECRET_KEY" | "STRIPE_PRICE_ID" | "STRIPE_WEBHOOK_SECRET"): string {
  const value = process.env[name];
  if (!value) throw new BillingNotConfiguredError(name);
  return value;
}

const g = globalThis as unknown as { canvasStripe?: Stripe; canvasAnnualPrice?: string };

export function stripe(): Stripe {
  if (g.canvasStripe) return g.canvasStripe;
  const base = process.env.STRIPE_API_BASE ? new URL(process.env.STRIPE_API_BASE) : null;
  g.canvasStripe = new Stripe(setting("STRIPE_SECRET_KEY"), {
    maxNetworkRetries: 2,
    ...(base
      ? {
          host: base.hostname,
          port: base.port || (base.protocol === "https:" ? 443 : 80),
          protocol: base.protocol === "https:" ? "https" : "http",
        }
      : {}),
  });
  return g.canvasStripe;
}

export const priceId = () => setting("STRIPE_PRICE_ID");
export const webhookSecret = () => setting("STRIPE_WEBHOOK_SECRET");

/**
 * The annual price: STRIPE_ANNUAL_PRICE_ID, or the price with the annual
 * lookup key, or (the first time) a new one on the monthly price's product.
 */
export async function annualPriceId(): Promise<string> {
  const set = process.env.STRIPE_ANNUAL_PRICE_ID;
  if (set) return set;
  if (g.canvasAnnualPrice) return g.canvasAnnualPrice;
  const s = stripe();
  const found = await s.prices.list({ lookup_keys: [MEMBERSHIP_ANNUAL.lookupKey], active: true, limit: 1 });
  let price = found.data.find(
    (p) => p.unit_amount === MEMBERSHIP_ANNUAL.unitAmount && p.currency === MEMBERSHIP_ANNUAL.currency && p.recurring?.interval === "year",
  );
  if (!price) {
    const monthly = await s.prices.retrieve(priceId());
    const product = typeof monthly.product === "string" ? monthly.product : monthly.product.id;
    price = await s.prices.create({
      product,
      unit_amount: MEMBERSHIP_ANNUAL.unitAmount,
      currency: MEMBERSHIP_ANNUAL.currency,
      recurring: { interval: "year" },
      lookup_key: MEMBERSHIP_ANNUAL.lookupKey,
      transfer_lookup_key: true,
    });
  }
  g.canvasAnnualPrice = price.id;
  return price.id;
}
