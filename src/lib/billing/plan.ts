import { DEFAULT_AI_MONTHLY_CALLS } from "./ai-allowance";

/**
 * The two ways to use canvas, and what each one includes. Safe to import
 * anywhere: the landing and pricing pages list these, and the editor asks
 * `canUse` before opening something that's part of the membership.
 *
 *   free     no account needed; drawings are saved in this browser only
 *   member   $5 a month, or $48 a year; drawings are kept on the server,
 *            plus the tools below
 *
 * The prices in Stripe have to match: `npm run stripe:setup` creates them
 * from MEMBERSHIP and MEMBERSHIP_ANNUAL. To change the monthly price, change
 * it here, run the setup again and put the new STRIPE_PRICE_ID in your
 * environment. The annual price is found by its lookup key (and made on the
 * first checkout if it isn't there yet), or set STRIPE_ANNUAL_PRICE_ID.
 */
export const MEMBERSHIP = {
  productName: "Studiables membership",
  /** In the currency's smallest unit: 500 cents. */
  unitAmount: 500,
  currency: "usd",
  interval: "month",
  /** Lets the setup script find the price again instead of making another. */
  lookupKey: "canvas_membership_monthly",
  /** How the price reads on the site. */
  price: "$5",
  per: "a month",
} as const;

/** The same membership, paid once a year: $48, which is $4 a month. */
export const MEMBERSHIP_ANNUAL = {
  productName: MEMBERSHIP.productName,
  unitAmount: 4800,
  currency: "usd",
  interval: "year",
  lookupKey: "canvas_membership_yearly",
  price: "$48",
  per: "a year",
  /** What it comes to a month, for comparing. */
  monthly: "$4",
  /** Against twelve months at the monthly price. */
  saving: `${Math.round((1 - 4800 / (12 * 500)) * 100)}%`,
} as const;

/** How a member pays: every month, or once a year. */
export type BillingInterval = "monthly" | "annual";

/** About what a membership costs a day, in cents (a month taken as 30 days). */
export const CENTS_A_DAY = Math.round(MEMBERSHIP.unitAmount / 30);

export type Plan = "free" | "member";

/** What only members can do. Everything else on the canvas is free. */
export type MemberFeature =
  | "math-check"
  | "ai-chat"
  | "study-ai"
  | "math-tools"
  | "worksheets"
  | "chemistry"
  | "flashcards"
  | "sharing"
  | "workspaces"
  | "server-storage";

/**
 * How each member feature is offered to someone on the free plan: the
 * upgrade prompt's title and the line under it.
 */
export const MEMBER_FEATURES: Record<MemberFeature, { title: string; text: string }> = {
  "math-check": {
    title: "Checking math is part of the membership",
    text: "Loop around an equation, handwritten or a screenshot, and the AI checks each step and shows where it goes wrong.",
  },
  "ai-chat": {
    title: "The AI chat is part of the membership",
    text: "Loop around your work and ask about it: the AI explains, checks your steps or gives you a hint, and keeps the conversation with the drawing.",
  },
  "study-ai": {
    title: "AI summaries and tests are part of the membership",
    text: "Frame a topic and the AI summarises it the way you like and makes flashcards to put on the canvas. Then it tests you, one question at a time, and tells you what to look at again.",
  },
  "math-tools": {
    title: "The math and science tools are part of the membership",
    text: "Solve any triangle with the working shown, find exact trig values, work with matrices, groups and permutations, solve circuits and free-body diagrams, and build two-column proofs the AI checks line by line.",
  },
  worksheets: {
    title: "Worksheets are part of the membership",
    text: "Turn the equations on a drawing, or a topic you pick, into a printable worksheet with an answer key.",
  },
  chemistry: {
    title: "The chemistry tools are part of the membership",
    text: "Molar masses, an equation balancer, stoichiometry with limiting reagents, gas laws, molarity, dilution, pH and the periodic table.",
  },
  flashcards: {
    title: "Flashcards are part of the membership",
    text: "Turn any part of a drawing into a flashcard and review it with spaced repetition.",
  },
  sharing: {
    title: "Drawing together is part of the membership",
    text: "Share a drawing by link and draw on it with classmates live, with everyone's cursors on the canvas and a chat beside it.",
  },
  workspaces: {
    title: "Team workspaces are part of the membership",
    text: "Invite a class or a study group once, and everyone in it can open its drawings.",
  },
  "server-storage": {
    title: "Keeping drawings in your account is part of the membership",
    text: "Members' drawings are saved on our server, so they're on every device you sign in on and safe if this browser's data is cleared.",
  },
};

/** Whether someone on `plan` can use `feature` (only members can, today). */
export function canUse(plan: Plan, feature: MemberFeature): boolean {
  return plan === "member" && feature in MEMBER_FEATURES;
}

/** The free plan, for the landing and pricing pages. */
export const FREE_INCLUDES = [
  "Every drawing tool: pens, over twenty shapes, text, images, GIFs and videos",
  "Equations, graphs and 3D surfaces, number lines, coordinate grids, mind maps and code blocks that run",
  "To-do boards and tracing pictures",
  "Frames and slides, presented full screen",
  "Saved in this browser, no account needed",
] as const;

/** What the membership adds on top of the free plan. */
export const MEMBERSHIP_INCLUDES = [
  "Drawings kept in your account, on every device",
  `Step-by-step math checks, proof checks, AI worksheets, summaries, tests and an AI chat beside every drawing: ${DEFAULT_AI_MONTHLY_CALLS} AI uses a month`,
  "A study space with courses, ready-made course tracks, goals planned by an AI tutor, and timed tests",
  "Geometry, trig, matrices, groups, circuits, free-body diagrams and proof tools, and worksheets with answer keys",
  "Chemistry tools and flashcards",
  "Drawing live with others, with a chat beside the drawing, and team workspaces with progress charts",
  "Study buddies that keep your streak",
  "AI assistant drawing on your canvas, through the assistant plugin or desktop assistants",
  "Cancel any time",
] as const;
