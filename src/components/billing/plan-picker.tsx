"use client";

import { createContext, useContext, useState, type ReactNode } from "react";
import { MEMBERSHIP, MEMBERSHIP_ANNUAL, type BillingInterval } from "@/lib/billing/plan";
import { cn } from "@/lib/utils";

/*
 * Choosing how to pay for the membership on the pricing page: monthly or
 * once a year (picked to start with). The cards set the choice; the
 * summary line and the checkout button under them read it.
 */

const Choice = createContext<{ plan: BillingInterval; choose: (p: BillingInterval) => void } | null>(null);

/** The plan chosen on the pricing page, or "monthly" outside it. */
export function useChosenPlan(): BillingInterval {
  return useContext(Choice)?.plan ?? "monthly";
}

export function PlanChoice({ children, initial = "annual" }: { children: ReactNode; initial?: BillingInterval }) {
  const [plan, choose] = useState<BillingInterval>(initial);
  return <Choice.Provider value={{ plan, choose }}>{children}</Choice.Provider>;
}

const PLANS = {
  monthly: {
    name: "Monthly",
    tagline: "flexible, cancel any time",
    price: MEMBERSHIP.price,
    per: "/ month",
    note: "billed monthly",
    due: MEMBERSHIP.price,
  },
  annual: {
    name: "Annual",
    tagline: "a full twelve months",
    price: MEMBERSHIP_ANNUAL.monthly,
    per: "/ month",
    note: `${MEMBERSHIP_ANNUAL.price} billed yearly`,
    due: MEMBERSHIP_ANNUAL.price,
  },
} as const;

/** One way to pay, as a card you pick like a radio button. */
export function PlanCard({ plan }: { plan: BillingInterval }) {
  const ctx = useContext(Choice);
  const on = ctx?.plan === plan;
  const p = PLANS[plan];
  return (
    <label
      className={cn(
        "relative grid cursor-pointer content-start gap-1 rounded-xl border bg-card p-6 transition-colors outline-none sm:p-7",
        "has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring",
        on ? "border-grey-900" : "hover:border-grey-300",
      )}
      data-testid={`plan-${plan}`}
    >
      {plan === "annual" ? (
        <span className="absolute -top-3 left-5 rounded-full bg-primary px-2.5 py-1 font-mono text-[10px] font-medium tracking-[0.12em] text-primary-foreground uppercase">
          Most popular · save {MEMBERSHIP_ANNUAL.saving}
        </span>
      ) : null}
      <input type="radio" name="billing" value={plan} checked={on} onChange={() => ctx?.choose(plan)} className="peer sr-only" />
      <span
        aria-hidden
        className={cn("absolute top-6 right-6 grid size-5 place-items-center rounded-full border", on ? "border-grey-900" : "border-grey-300")}
      >
        {on ? <span className="size-2.5 rounded-full bg-grey-900" /> : null}
      </span>
      <span className="headline text-[28px] leading-tight">{p.name}</span>
      <span className="font-serif text-lg text-grey-500 italic">{p.tagline}</span>
      <span className="mt-5 flex items-baseline gap-2">
        <span className="headline text-[48px] leading-none">{p.price}</span>
        <span className="text-[15px] text-grey-500">{p.per}</span>
      </span>
      <span className="text-[15px] text-grey-500">{p.note}</span>
    </label>
  );
}

/** "Annual   $48 due today", above the checkout button. */
export function ChosenSummary() {
  const plan = useChosenPlan();
  const p = PLANS[plan];
  return (
    <p className="flex items-baseline justify-between gap-4" data-testid="plan-summary">
      <span className="headline text-[24px]">{p.name}</span>
      <span className="text-[15px] text-grey-500">
        <span className="font-semibold text-grey-900">{p.due}</span> due today
      </span>
    </p>
  );
}

/** The chosen plan, for the checkout form. */
export function PlanInput() {
  return <input type="hidden" name="plan" value={useChosenPlan()} />;
}
