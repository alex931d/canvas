import { Check } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { SignOutButton, StartMembershipButton } from "@/components/billing/membership-buttons";
import {
  INNER,
  SiteFooter,
  SiteHeader,
  linkFocus,
} from "@/components/landing/site-chrome";
import { HeaderAccount } from "@/components/landing/header-account";
import { MembershipFeatures } from "@/components/landing/membership-features";
import { LocalDate } from "@/components/local-time";
import { SeasonalEffects } from "@/components/seasonal/site-decor";
import { Button, Skeleton } from "@/components/kit";
import { getCurrentSession, type SessionUser } from "@/lib/auth/session";
import { getMembership, type Membership } from "@/lib/billing/membership";
import { FREE_INCLUDES, MEMBERSHIP, MEMBERSHIP_ANNUAL, MEMBERSHIP_INCLUDES } from "@/lib/billing/plan";
import { Reveal } from "@/components/motion/reveal";
import { ChosenSummary, PlanCard, PlanChoice } from "@/components/billing/plan-picker";
import { cn } from "@/lib/utils";

/**
 * The plans, for everyone: free (no account, drawings in the browser) and
 * the membership, paid monthly or once a year. Visitors arrive from the
 * landing page, and anyone reaching for a member feature is sent here. The
 * plans are static; the checkout part under them depends on who's looking,
 * so it renders per request.
 */

export const metadata: Metadata = {
  title: "Pricing",
  description: `Draw for free in your browser, no account needed. The membership, ${MEMBERSHIP.price} ${MEMBERSHIP.per} or ${MEMBERSHIP_ANNUAL.price} ${MEMBERSHIP_ANNUAL.per}, keeps your drawings in your account and adds math checks, geometry, circuit, free-body and proof tools, worksheets, chemistry tools, flashcards, drawing and chatting together, and AI assistant drawing on your canvas.`,
};

type Viewer =
  | { kind: "signed-out" }
  | { kind: "unconfirmed"; user: SessionUser }
  | { kind: "new" | "ended" | "member"; user: SessionUser; membership: Membership };

async function getViewer(): Promise<Viewer> {
  const { user } = await getCurrentSession();
  if (!user) return { kind: "signed-out" };
  if (!user.emailVerified) return { kind: "unconfirmed", user };
  const membership = await getMembership(user.id);
  if (membership.isMember) return { kind: "member", user, membership };
  return { kind: membership.subscription ? "ended" : "new", user, membership };
}

const quietLink = cn(linkFocus, "text-grey-900 underline underline-offset-4 hover:text-grey-500");

function Notice({ children }: { children: React.ReactNode }) {
  return (
    <p role="status" className="rounded-xl border bg-card px-4 py-3 text-sm leading-relaxed">
      {children}
    </p>
  );
}

function SignedInAs({ user }: { user: SessionUser }) {
  return (
    <p className="text-center text-sm text-grey-500">
      Signed in as <span className="text-grey-900">{user.email}</span>.{" "}
      <SignOutButton user={user} />
    </p>
  );
}

/** What the plan card offers: the next step for whoever is looking. */
async function PlanActions({ searchParams }: { searchParams: PageProps<"/pricing">["searchParams"] }) {
  const viewer = await getViewer();
  const { checkout } = await searchParams;
  const canceled = checkout === "canceled" && viewer.kind !== "member";

  switch (viewer.kind) {
    case "signed-out":
      return (
        <div className="grid gap-4">
          <Button asChild size="xl" full>
            <Link href="/signup">Create account</Link>
          </Button>
          <p className="text-center text-sm text-grey-500">
            Already have one?{" "}
            <Link href="/login?next=%2Fpricing" className={quietLink}>
              Log in
            </Link>{" "}
            to start your membership. Drawings already in this browser come with you.
          </p>
        </div>
      );
    case "unconfirmed":
      return (
        <div className="grid gap-4">
          <Notice>
            Confirm your email first: we sent a code to <strong>{viewer.user.email}</strong>.
          </Notice>
          <Button asChild size="xl" full>
            <Link href="/verify-email?next=%2Fpricing">Enter the code</Link>
          </Button>
          <SignedInAs user={viewer.user} />
        </div>
      );
    case "new":
    case "ended": {
      const ended = viewer.kind === "ended" ? viewer.membership.subscription : null;
      return (
        <div className="grid gap-4">
          {canceled ? <Notice>Checkout was canceled, so you haven&apos;t been charged.</Notice> : null}
          {ended && !canceled ? (
            <Notice>
              {ended.endedAt ? (
                <>
                  Your membership ended on <LocalDate iso={ended.endedAt.toISOString()} />.
                </>
              ) : (
                "Your membership isn't active right now."
              )}{" "}
              Renew within 30 days of it ending to keep what&apos;s in your account.
            </Notice>
          ) : null}
          <StartMembershipButton label={ended ? "Renew membership" : "Continue to checkout"} />
          <p className="text-center text-xs leading-relaxed text-grey-500">
            You&apos;ll pay on Stripe&apos;s secure checkout page, in US dollars. Monthly and annual memberships renew
            until you cancel. By starting a membership you agree to the{" "}
            <Link href="/terms#membership" className={quietLink}>
              terms of service
            </Link>
            .
          </p>
          <SignedInAs user={viewer.user} />
        </div>
      );
    }
    case "member":
      return (
        <div className="grid gap-4">
          <Notice>
            {viewer.membership.complimentary ? "Your membership is on the house." : "You're a member."} Everything above
            is yours.
          </Notice>
          <Button asChild size="xl" full>
            <Link href="/">Open your drawings</Link>
          </Button>
          <Link href="/membership" className={cn(quietLink, "justify-self-center text-sm")}>
            Manage membership
          </Link>
        </div>
      );
  }
}

function ActionsSkeleton() {
  return (
    <div className="grid gap-4" aria-label="Loading">
      <Skeleton className="h-[52px] w-full rounded-full" />
      <Skeleton className="mx-auto h-5 w-2/3" />
    </div>
  );
}


const STEPS = [
  { title: "Create an account", text: "Your name, email and a password." },
  { title: "Confirm your email", text: "Enter the 8-digit code we send you." },
  {
    title: "Start your membership",
    text: `Pay ${MEMBERSHIP.price} a month or ${MEMBERSHIP_ANNUAL.price} a year on Stripe's checkout page. Drawings already in this browser move into your account.`,
  },
] as const;

/** The three steps, with the ones already done ticked off. */
async function Steps() {
  const viewer = await getViewer();
  const done = { "signed-out": 0, unconfirmed: 1, new: 2, ended: 2, member: 3 }[viewer.kind];
  return <StepList done={done} />;
}

function StepList({ done }: { done: number }) {
  return (
    <ol className="grid gap-4 md:grid-cols-3">
      {STEPS.map((step, i) => {
        const state = i < done ? "done" : i === done ? "next" : "later";
        return (
          <li
            key={step.title}
            aria-current={state === "next" ? "step" : undefined}
            className={cn(
              "box flex gap-4 p-5 sm:p-6",
              state === "next" && "border-grey-900",
              state === "later" && "opacity-70",
            )}
          >
            <span
              className={cn(
                "grid size-9 shrink-0 place-items-center rounded-full border font-mono text-sm",
                state === "done" ? "border-green bg-green text-white" : state === "next" ? "border-grey-900 bg-grey-900 text-white" : "",
              )}
            >
              {state === "done" ? <Check className="size-4" aria-label="Done" /> : i + 1}
            </span>
            <span>
              <span className="headline block text-[22px] leading-tight">{step.title}</span>
              <span className="mt-1 block text-sm leading-relaxed text-grey-500">{step.text}</span>
            </span>
          </li>
        );
      })}
    </ol>
  );
}

const QUESTIONS = [
  {
    q: "What's free?",
    a: "Every drawing tool, with no account: pens and over twenty shapes, text, images, GIFs and videos, equations, graphs and 3D surfaces, number lines and coordinate grids, mind maps, code blocks that run Python and JavaScript, to-do boards, tracing pictures, and frames you can present as slides.",
  },
  {
    q: "Where are free drawings kept?",
    a: "In the browser you made them in, on that device. They never reach our server, so they won't be on your other devices, and clearing the browser's data deletes them. Download a backup from the Export menu to keep a copy.",
  },
  {
    q: "What does the membership add?",
    a: "Your drawings kept in your account, on every device you sign in on; step-by-step math checks; an AI chat beside every drawing; the geometry, trig, matrix, circuit, free-body and proof tools; worksheets with answer keys (math checks, proof checks, AI worksheets and chat questions share 250 AI uses a month); the chemistry tools; flashcards; drawing live with others, with a chat beside the drawing; team workspaces; study buddies that keep your streak; and AI assistant drawing on your canvas through the assistant plugin or desktop assistants.",
  },
  {
    q: "What happens to my drawings when I join?",
    a: "The drawings in your browser move into your account, pictures and all, as soon as your membership starts. Nothing to export or upload yourself.",
  },
  {
    q: "How do I pay?",
    a: `By card on Stripe's checkout page, in US dollars: ${MEMBERSHIP.price} each month, or ${MEMBERSHIP_ANNUAL.price} once a year (${MEMBERSHIP_ANNUAL.monthly} a month, ${MEMBERSHIP_ANNUAL.saving} less). You can enter a promotion code there if you have one.`,
  },
  {
    q: "Can I cancel?",
    a: "Yes, any time, from Manage billing on your membership page. You keep the membership until the end of the month or year you've paid for. After that, what's in your account is kept for 30 days and then deleted unless you renew; we email you when it ends and a week before. Move your drawings into your browser from the home page to keep them on the free plan.",
  },
  {
    q: "What if a payment doesn't go through?",
    a: "Stripe tries the payment again, and you keep the membership while it does. Update your card in billing to keep going.",
  },
  {
    q: "How do I connect AI assistant?",
    a: "Make an API token in Settings › API and AI assistant, then add the Studiables plugin in coding assistants, or the Studiables server in desktop assistants. Settings shows the exact lines with your token filled in, and the Use AI assistant with Studiables page (studiables.com/assistant) walks through it.",
  },
  {
    q: "Can classmates open my drawings?",
    a: "Drawing together is part of the membership: share a drawing with a link and anyone with a membership can join it, live. Everyone on it can talk in the drawing's chat, view-only people too.",
  },
] as const;

export default function PricingPage({ searchParams }: PageProps<"/pricing">) {
  return (
    <div className="flex min-h-dvh flex-col">
      <SiteHeader
        current="pricing"
        account={
          <Suspense fallback={<span className="h-11 w-24" />}>
            <HeaderAccount />
          </Suspense>
        }
      />

      <main className="flex-1">
        <section aria-labelledby="pricing-title" className="pt-14 sm:pt-20">
          <div className={cn(INNER, "relative")}>
            <h1 id="pricing-title" className="headline text-[48px] leading-[1.02] text-balance sm:text-[68px]">
              Studiables membership
            </h1>
            <p className="mt-4 max-w-4xl font-serif text-xl leading-snug text-grey-500 italic sm:text-2xl">
              Every drawing tool is free and needs no account. The membership keeps your drawings in your account and adds
              math checks, AI summaries and tests, math and physics tools, goals, chemistry, flashcards, and drawing and chatting together. One plan;
              choose how you&apos;d like to pay.
            </p>

            <PlanChoice>
              <div className="mt-10 grid gap-4 md:grid-cols-3">
                {/* Free: the canvas itself, in this browser */}
                <div className="box grid content-start gap-1 p-6 sm:p-7" data-testid="plan-free">
                  <h2 className="headline text-[28px] leading-tight">Free</h2>
                  <p className="font-serif text-lg text-grey-500 italic">no account needed</p>
                  <p className="mt-5 flex items-baseline gap-2">
                    <span className="headline text-[48px] leading-none">$0</span>
                    <span className="text-[15px] text-grey-500">for good</span>
                  </p>
                  <p className="text-[15px] text-grey-500">drawings stay in this browser</p>
                  <Button asChild variant="secondary" size="lg" full className="mt-6">
                    <Link href="/local/new">Start drawing</Link>
                  </Button>
                </div>
                <PlanCard plan="monthly" />
                <PlanCard plan="annual" />
              </div>

              <div className="mx-auto mt-8 grid w-full max-w-[440px] gap-4" data-testid="plan-member">
                <ChosenSummary />
                <Suspense fallback={<ActionsSkeleton />}>
                  <PlanActions searchParams={searchParams} />
                </Suspense>
              </div>
            </PlanChoice>

            <p className="mt-8 flex flex-wrap justify-center gap-x-6 gap-y-1 text-[15px] text-grey-500">
              <span>Cancel any time</span>
              <span>Promotion codes welcome</span>
              <span>Billed in US dollars</span>
            </p>

            <div className="mt-16 grid gap-4 lg:grid-cols-2">
              <div className="box p-6 sm:p-8">
                <p className="eyebrow">Free</p>
                <h2 className="headline mt-2 text-[30px] leading-tight">The whole canvas</h2>
                <ul className="mt-5 grid gap-3">
                  {FREE_INCLUDES.map((item) => (
                    <li key={item} className="flex items-start gap-3 text-[15px]">
                      <Check className="mt-0.5 size-4 shrink-0 text-green" aria-hidden />
                      {item}
                    </li>
                  ))}
                </ul>
                <p className="mt-6 text-sm text-grey-500">
                  Drawings stay on this device, in this browser.{" "}
                  <Link href="/local" className={quietLink}>
                    Your drawings here
                  </Link>
                </p>
              </div>
              <div className="box p-6 sm:p-8" data-testid="membership-includes">
                <p className="eyebrow">Membership · everything free, and</p>
                <h2 className="headline mt-2 text-[30px] leading-tight">Your account, the AI and the tools</h2>
                <ul className="mt-5 grid gap-3">
                  {MEMBERSHIP_INCLUDES.map((item) => (
                    <li key={item} className="flex items-start gap-3 text-[15px]">
                      <Check className="mt-0.5 size-4 shrink-0 text-green" aria-hidden />
                      {item}
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        </section>

        <MembershipFeatures />

        <section aria-labelledby="steps-title" className="py-20 sm:py-24">
          <div className={INNER}>
            <h2 id="steps-title" className="headline mb-8 text-[36px] leading-tight sm:text-[44px]">
              Getting the membership
            </h2>
            <Suspense fallback={<StepList done={0} />}>
              <Steps />
            </Suspense>
          </div>
        </section>

        <section aria-labelledby="questions-title" className="pb-20 sm:pb-28">
          <div className={cn(INNER, "grid gap-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]")}>
            <h2 id="questions-title" className="headline text-[36px] leading-tight sm:text-[44px]">
              Questions
            </h2>
            <dl className="grid gap-8 sm:grid-cols-2">
              {QUESTIONS.map(({ q, a }, i) => (
                <Reveal key={q} delay={(i % 2) * 0.06}>
                  <dt className="headline text-[22px] leading-tight">{q}</dt>
                  <dd className="mt-2 text-[15px] leading-relaxed text-grey-500">{a}</dd>
                </Reveal>
              ))}
            </dl>
          </div>
        </section>
      </main>

      <SiteFooter />
      <SeasonalEffects />
    </div>
  );
}
