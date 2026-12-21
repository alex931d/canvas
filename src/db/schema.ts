import { sql } from "drizzle-orm";
import type { Role } from "@/lib/auth/roles";
import type { Outcome } from "@/lib/buddy/battle";
import type { Ability, Rarity } from "@/lib/buddy/kinds";
import {
  type AnyPgColumn,
  bigint,
  bigserial,
  boolean,
  check,
  customType,
  doublePrecision,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  real,
  smallint,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

/** Postgres `bytea`, read and written as a Node Buffer. */
const bytea = customType<{ data: Buffer; driverData: Buffer }>({
  dataType() {
    return "bytea";
  },
});

// Every table has Row Level Security switched on with no policies. The app
// connects as the tables' owner, which RLS doesn't apply to, so nothing changes
// for it; but on hosts that put an HTTP API in front of the database (Supabase's
// Data API reads the public schema), other roles can't read or write these rows.
// New tables should do the same: add .enableRLS().

// ------------------------------------------------------------------ auth
// Session design follows the Lucia guide (lucia-auth.com): see src/lib/auth.

export const users = pgTable(
  "users",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    name: text("name").notNull(),
    /** Stored lowercased and trimmed. */
    email: text("email").notNull(),
    /**
     * Argon2id PHC string ($argon2id$v=19$m=19456,t=2,p=1$...), or null for
     * accounts that only sign in with Google (they can add one with
     * "Forgot password?").
     */
    passwordHash: text("password_hash"),
    /**
     * True once they've entered the code we emailed them, or reset their
     * password through an emailed link. Until then they can only reach
     * /verify-email (src/lib/auth/session.ts requireUser).
     */
    emailVerified: boolean("email_verified").notNull().default(false),
    /** What they may do beyond using canvas (src/lib/auth/roles.ts). Set with `npm run role` or in /admin. */
    role: text("role").$type<Role>().notNull().default("user"),
    /** Their customer in Stripe (cus_...), created the first time they start a membership. */
    stripeCustomerId: text("stripe_customer_id"),
    /**
     * When they last set a profile picture (user_avatars), or null for none.
     * Also the picture's version in its URL, so browsers can keep it cached.
     */
    avatarUpdatedAt: timestamp("avatar_updated_at", { withTimezone: true }),
    /**
     * Their study level: what the points from their study_events add up to
     * (LEVELS in src/lib/buddy/shared.ts). Brought up to date whenever they
     * study, and whenever their progress is read (src/lib/buddy/progress.ts).
     */
    level: integer("level").notNull().default(1),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("users_email_idx").on(sql`lower(${t.email})`),
    uniqueIndex("users_stripe_customer_id_idx").on(t.stripeCustomerId),
    check("users_role_check", sql`${t.role} in ('user', 'support', 'admin')`),
    check("users_level_check", sql`${t.level} >= 1`),
  ],
).enableRLS();

/**
 * Profile pictures: a 256 px square the browser crops and encodes before
 * uploading (src/lib/profile). Kept out of `users` so loading a session never
 * reads image bytes.
 */
export const userAvatars = pgTable("user_avatars", {
  userId: uuid("user_id")
    .primaryKey()
    .references(() => users.id, { onDelete: "cascade" }),
  mimeType: text("mime_type").notNull(),
  bytes: bytea("bytes").notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}).enableRLS();

/**
 * Settings page choices (src/lib/preferences.ts): one row per person once
 * they change anything; until then the defaults apply.
 */
export const userPreferences = pgTable("user_preferences", {
  userId: uuid("user_id")
    .primaryKey()
    .references(() => users.id, { onDelete: "cascade" }),
  preferences: jsonb("preferences").notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date()),
}).enableRLS();

/**
 * Emails waiting to go out, most urgent first (src/lib/email/queue.ts). A
 * worker on the server claims one at a time, ordered by `priority` (0 is
 * most urgent: sign-in codes and password resets), then by when it's due,
 * then by age; failed sends are tried again later. The message (subject,
 * text and HTML) is kept encrypted with ENCRYPTION_KEY while it waits, since
 * it can hold sign-in codes and reset links, and erased once sent.
 */
export const emailJobs = pgTable(
  "email_jobs",
  {
    id: bigserial("id", { mode: "number" }).primaryKey(),
    toAddress: text("to_address").notNull(),
    /** What it is, for the admin page and logs ("sign-in code", "workspace invite"…). */
    kind: text("kind").notNull(),
    priority: smallint("priority").notNull(),
    /** queued, sending, sent, failed or cancelled. */
    status: text("status").notNull().default("queued"),
    /** The message as JSON, encrypted when ENCRYPTION_KEY is set (see `sealed`); null once sent. */
    body: bytea("body"),
    sealed: boolean("sealed").notNull().default(false),
    attempts: integer("attempts").notNull().default(0),
    runAfter: timestamp("run_after", { withTimezone: true }).notNull().defaultNow(),
    lockedAt: timestamp("locked_at", { withTimezone: true }),
    lastError: text("last_error"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    sentAt: timestamp("sent_at", { withTimezone: true }),
  },
  (t) => [
    index("email_jobs_next_idx")
      .on(t.priority, t.runAfter, t.id)
      .where(sql`${t.status} = 'queued'`),
    index("email_jobs_status_idx").on(t.status, t.createdAt),
  ],
).enableRLS();

/**
 * Server space held by someone whose membership has ended: their drawings
 * (with their files), flashcards, profile picture and settings. Found by the
 * hourly sweep (src/lib/billing/lapsed.ts), which emails them straight away
 * and a week before `deleteAfter`, then deletes it all unless they renew
 * (renewing removes the row). Without a membership, nothing new is stored.
 */
export const storageDeletions = pgTable("storage_deletions", {
  userId: uuid("user_id")
    .primaryKey()
    .references(() => users.id, { onDelete: "cascade" }),
  /** When the sweep first found them without a membership but with data here. */
  endedAt: timestamp("ended_at", { withTimezone: true }).notNull().defaultNow(),
  deleteAfter: timestamp("delete_after", { withTimezone: true }).notNull(),
  /** The "your membership ended" email. */
  warnedAt: timestamp("warned_at", { withTimezone: true }),
  /** The "a week to go" email. */
  remindedAt: timestamp("reminded_at", { withTimezone: true }),
}).enableRLS();

/**
 * AI calls (math checks, proof checks, worksheets) per member per calendar
 * month (UTC), for the monthly allowance (src/lib/billing/ai-quota.ts).
 */
export const aiUsage = pgTable(
  "ai_usage",
  {
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    /** The first of the month, "2026-11-01". */
    month: text("month").notNull(),
    calls: integer("calls").notNull().default(0),
  },
  (t) => [primaryKey({ columns: [t.userId, t.month] })],
).enableRLS();

/**
 * Personal API tokens, for the REST API (/api/v1) and so the MCP server
 * (the repository's `mcp` branch) can draw on someone's canvas. Only a
 * SHA-256 hash of each token is kept: the token itself is shown once, when
 * it's made (src/lib/api/tokens.ts). Revoking one deletes its row.
 */
export const apiTokens = pgTable(
  "api_tokens",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    /** What it's for, as its owner named it ("My assistant"). */
    name: text("name").notNull(),
    /** Hex SHA-256 of the whole token. */
    tokenHash: text("token_hash").notNull().unique(),
    /** The token's first characters ("stb_a1b2c3"), to tell tokens apart. */
    prefix: text("prefix").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    /** Updated at most every few minutes. */
    lastUsedAt: timestamp("last_used_at", { withTimezone: true }),
  },
  (t) => [index("api_tokens_user_id_idx").on(t.userId)],
).enableRLS();

export const sessions = pgTable(
  "sessions",
  {
    /** Public half of the token `<id>.<secret>`. */
    id: text("id").primaryKey(),
    /** SHA-256 of the secret half. The raw secret only ever lives in the cookie. */
    secretHash: bytea("secret_hash").notNull(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    /** Bumped at most hourly; sessions idle for 30 days expire. */
    lastVerifiedAt: timestamp("last_verified_at", { withTimezone: true }).notNull().defaultNow(),
    /**
     * Password (or Google) checked, but the account has two-factor sign-in
     * and the code hasn't been entered yet. Such a session only opens the
     * code page (/login/two-factor) and lasts 10 minutes
     * (src/lib/auth/session.ts).
     */
    twoFactorPending: boolean("two_factor_pending").notNull().default(false),
  },
  (t) => [index("sessions_user_id_idx").on(t.userId)],
).enableRLS();

/**
 * Two-factor sign-in with an authenticator app (src/lib/auth/two-factor.ts).
 * A row with no enabled_at is a setup in progress: the code from it hasn't
 * been entered yet, so it isn't asked for at login.
 */
export const userTwoFactor = pgTable("user_two_factor", {
  userId: uuid("user_id")
    .primaryKey()
    .references(() => users.id, { onDelete: "cascade" }),
  /** The app's secret key, encrypted with ENCRYPTION_KEY (AES-256-GCM: iv, tag, ciphertext). */
  totpKey: bytea("totp_key").notNull(),
  enabledAt: timestamp("enabled_at", { withTimezone: true }),
  /** The last 30-second step a code was accepted for, so a code works only once. */
  lastUsedStep: bigint("last_used_step", { mode: "number" }).notNull().default(0),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}).enableRLS();

/** One-time codes for when the authenticator app isn't at hand. Only hashes are kept. */
export const twoFactorRecoveryCodes = pgTable(
  "two_factor_recovery_codes",
  {
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    /** SHA-256 of the code (codes are random, so a fast hash is enough). */
    codeHash: bytea("code_hash").notNull(),
    usedAt: timestamp("used_at", { withTimezone: true }),
  },
  (t) => [primaryKey({ columns: [t.userId, t.codeHash] })],
).enableRLS();

/**
 * Accounts at other sign-in providers linked to a canvas account. Today only
 * Google (src/lib/auth/google.ts): provider_user_id is Google's `sub`.
 */
export const oauthAccounts = pgTable(
  "oauth_accounts",
  {
    provider: text("provider").$type<"google">().notNull(),
    providerUserId: text("provider_user_id").notNull(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    /** The address the provider gave when it was linked, to show in Settings. */
    email: text("email"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    primaryKey({ columns: [t.provider, t.providerUserId] }),
    uniqueIndex("oauth_accounts_user_provider_idx").on(t.userId, t.provider),
    check("oauth_accounts_provider_check", sql`${t.provider} in ('google')`),
  ],
).enableRLS();

/**
 * The code emailed to confirm an account's address (src/lib/auth/email-verification.ts).
 * One per account: sending a new code replaces the old one. Only SHA-256 of
 * the code is stored; it works for 15 minutes and 5 tries.
 */
export const emailVerificationCodes = pgTable("email_verification_codes", {
  userId: uuid("user_id")
    .primaryKey()
    .references(() => users.id, { onDelete: "cascade" }),
  /** The address it went to. It only verifies the account while that's still the account's email. */
  email: text("email").notNull(),
  codeHash: bytea("code_hash").notNull(),
  /** Wrong codes entered so far. */
  attempts: integer("attempts").notNull().default(0),
  sentAt: timestamp("sent_at", { withTimezone: true }).notNull().defaultNow(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
}).enableRLS();

/**
 * Password reset links (src/lib/auth/password-reset.ts). The link carries a
 * random token and only its SHA-256 is stored, like session secrets. Each
 * link works once, for an hour; setting a new password removes them all.
 */
export const passwordResetTokens = pgTable(
  "password_reset_tokens",
  {
    tokenHash: bytea("token_hash").primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    /** The address the link went to. */
    email: text("email").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  },
  (t) => [index("password_reset_tokens_user_id_idx").on(t.userId)],
).enableRLS();

/**
 * What staff did to accounts in /admin (and `npm run role`): one row per
 * change, shown as the account's history. Kept with the account.
 */
export const auditEvents = pgTable(
  "audit_events",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    /** Who did it; null for the command line (or an actor who no longer exists). */
    actorId: uuid("actor_id").references(() => users.id, { onDelete: "set null" }),
    /** The account it was done to. */
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    action: text("action").$type<AuditAction>().notNull(),
    /** What changed, e.g. { field: "name", from: "Ada", to: "Ada L." }. */
    details: jsonb("details").$type<Record<string, unknown>>().notNull().default({}),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("audit_events_user_id_created_at_idx").on(t.userId, t.createdAt)],
).enableRLS();

/**
 * Site-wide settings staff change in /admin, one row per key (src/lib/site/settings.ts).
 * "seasonal_theme": "auto" | "off" | "easter" | "halloween" | "christmas".
 */
export const siteSettings = pgTable("site_settings", {
  key: text("key").primaryKey(),
  value: jsonb("value").notNull(),
  updatedBy: uuid("updated_by").references(() => users.id, { onDelete: "set null" }),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}).enableRLS();

export type AuditAction =
  | "user.updated"
  | "role.changed"
  | "membership.granted"
  | "membership.ended"
  | "sessions.revoked"
  | "password_reset.sent"
  | "avatar.removed"
  | "two_factor.disabled"
  | "board.kept"
  | "board.removed";

export type User = typeof users.$inferSelect;
export type Session = typeof sessions.$inferSelect;

// -------------------------------------------------------------- membership

/**
 * Memberships. Most rows mirror a Stripe subscription and are only written
 * by src/lib/billing/sync.ts, which copies Stripe's current state after each
 * webhook and when someone returns from Checkout. Rows whose id starts with
 * "comp_" are complimentary memberships granted with `npm run membership`.
 * Someone is a member while any of their rows has a member status (see
 * src/lib/billing/membership.ts).
 */
export const subscriptions = pgTable(
  "subscriptions",
  {
    /** Stripe subscription id (sub_...), or comp_... for a complimentary membership. */
    id: text("id").primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    /** Stripe customer id; null for complimentary memberships. */
    customerId: text("customer_id"),
    /** Stripe's subscription status: active, trialing, past_due, canceled, unpaid, ... */
    status: text("status").notNull(),
    priceId: text("price_id"),
    /** When the current paid period ends: the next renewal date. */
    currentPeriodEnd: timestamp("current_period_end", { withTimezone: true }),
    /** Set once it's cancelled but still running: the day access stops. */
    cancelAt: timestamp("cancel_at", { withTimezone: true }),
    /** When the subscription ended, for canceled ones. */
    endedAt: timestamp("ended_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (t) => [index("subscriptions_user_id_idx").on(t.userId)],
).enableRLS();

export type Subscription = typeof subscriptions.$inferSelect;

// ---------------------------------------------------------------- drawings

export const drawings = pgTable(
  "drawings",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    /**
     * Owner. Nullable only for drawings made before sign-in existed; the first
     * account created adopts those (see src/lib/auth/account.ts).
     */
    userId: uuid("user_id").references(() => users.id, { onDelete: "cascade" }),
    /**
     * The team workspace it's in, or null for the owner's own drawings. Its
     * members can open it with their workspace role; deleting the workspace
     * gives its drawings back to their owners.
     */
    workspaceId: uuid("workspace_id").references(() => workspaces.id, { onDelete: "set null" }),
    /** The owner's course it's filed under on the dashboard, if any. */
    courseId: uuid("course_id").references((): AnyPgColumn => courses.id, { onDelete: "set null" }),
    title: text("title").notNull().default("Untitled"),
    /**
     * Vector scene (see src/lib/canvas/schema.ts). Older rows may hold the
     * version 1 format, so it's typed `unknown` and normalized on read.
     */
    data: jsonb("data").$type<unknown>().notNull(),
    /**
     * How its frames are presented (see presentationSchema in
     * src/lib/canvas/schema.ts); null until someone picks a style.
     */
    presentation: jsonb("presentation").$type<unknown>(),
    /**
     * The answers layer is kept from viewers (a worksheet): they, the
     * published page and students' copies don't get it. See src/lib/canvas/layers.ts.
     */
    answersHidden: boolean("answers_hidden").notNull().default(false),
    /** Small image data URL shown in the gallery. */
    thumbnail: text("thumbnail"),
    /**
     * Bumped once per applied change (a row in drawing_changes). Editors
     * follow the drawing live from this number; see src/lib/collab.
     */
    version: bigint("version", { mode: "number" }).notNull().default(0),
    /** Secret in the invite link (/join/<token>); null while link sharing is off. */
    shareToken: text("share_token"),
    /** What joining with the link allows: "editor" or "viewer". */
    shareRole: text("share_role").$type<MemberRole>().notNull().default("editor"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (t) => [
    index("drawings_updated_at_idx").on(t.updatedAt.desc()),
    index("drawings_user_id_idx").on(t.userId, t.updatedAt.desc()),
    uniqueIndex("drawings_share_token_idx").on(t.shareToken),
    index("drawings_workspace_id_idx").on(t.workspaceId, t.updatedAt.desc()),
  ],
).enableRLS();

/**
 * The AI chat beside a drawing: each person's own conversation about it
 * (src/app/api/drawings/[id]/chat). A message may carry a picture of the
 * part of the canvas it asks about, as a small WebP or PNG data URL.
 */
export const aiChatMessages = pgTable(
  "ai_chat_messages",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    drawingId: uuid("drawing_id")
      .notNull()
      .references(() => drawings.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    /** "user" or "assistant". */
    role: text("role").notNull(),
    content: text("content").notNull(),
    /** The picture a question was about, if any. */
    image: text("image"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("ai_chat_messages_drawing_user_idx").on(t.drawingId, t.userId, t.createdAt)],
).enableRLS();

/**
 * Each person's study space, the dashboard's top: its cover picture, title,
 * a line under it and an emoji. Missing until they change something.
 */
export const studySpaces = pgTable("study_spaces", {
  userId: uuid("user_id")
    .primaryKey()
    .references(() => users.id, { onDelete: "cascade" }),
  /** A built-in cover's name (public/covers), or "upload" for their own picture (below). */
  cover: text("cover").notNull().default("dusk"),
  /** Their own cover picture (WebP or JPEG, at most about 1 MB), served at /api/space/cover. */
  coverImage: bytea("cover_image"),
  coverMime: text("cover_mime"),
  title: text("title"),
  quote: text("quote"),
  icon: text("icon"),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}).enableRLS();

/** A course (subject) on the dashboard: drawings, goals and tests are filed under it. */
export const courses = pgTable(
  "courses",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    /** An emoji. */
    icon: text("icon").notNull().default("📘"),
    /** A pastel's name (lavender, pink, rose, peach, butter, sky, mint). */
    color: text("color").notNull().default("sky"),
    cover: text("cover").notNull().default("forest"),
    position: integer("position").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("courses_user_idx").on(t.userId, t.position)],
).enableRLS();

/**
 * Something a student wants to learn ("pre-calculus by March"), split by
 * the AI tutor into steps. Tests on a step mark it learnt.
 */
export const goals = pgTable(
  "goals",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    courseId: uuid("course_id").references(() => courses.id, { onDelete: "set null" }),
    title: text("title").notNull(),
    /** Why, or what for, in their words. */
    why: text("why"),
    /** When they'd like to get there (a date, yyyy-mm-dd). */
    targetDate: text("target_date"),
    /** What the plan came from: "text", "homework", "flashcards". */
    source: text("source").notNull().default("text"),
    /** The drawing it came from, for a goal made from homework. */
    drawingId: uuid("drawing_id").references(() => drawings.id, { onDelete: "set null" }),
    /** The tutor's latest note: how it's going and what to do next (Markdown). */
    tutorNote: text("tutor_note"),
    status: text("status").$type<"active" | "done" | "archived">().notNull().default("active"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("goals_user_idx").on(t.userId, t.status, t.createdAt)],
).enableRLS();

export const goalSteps = pgTable(
  "goal_steps",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    goalId: uuid("goal_id")
      .notNull()
      .references(() => goals.id, { onDelete: "cascade" }),
    position: integer("position").notNull(),
    title: text("title").notNull(),
    /** What to learn in this step, for the student and for tests on it. */
    detail: text("detail").notNull().default(""),
    status: text("status").$type<"todo" | "learning" | "mastered">().notNull().default("todo"),
    /** The best test score on it, 0–1. */
    bestScore: real("best_score"),
    tests: integer("tests").notNull().default(0),
    masteredAt: timestamp("mastered_at", { withTimezone: true }),
  },
  (t) => [index("goal_steps_goal_idx").on(t.goalId, t.position)],
).enableRLS();

/**
 * The AI's summary of a frame's topic, with flashcards (the study panel).
 * The latest per person and frame is shown when the frame is opened again.
 */
export const aiSummaries = pgTable(
  "ai_summaries",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    drawingId: uuid("drawing_id")
      .notNull()
      .references(() => drawings.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    /** The frame on the canvas it summarises. */
    frameId: text("frame_id").notNull(),
    settings: jsonb("settings").$type<unknown>().notNull(),
    result: jsonb("result").$type<unknown>().notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("ai_summaries_drawing_user_frame_idx").on(t.drawingId, t.userId, t.frameId, t.createdAt)],
).enableRLS();

/**
 * A test the AI gives on a frame's topic. The questions and their answers
 * stay here; the student is sent one question at a time.
 */
export const aiTests = pgTable(
  "ai_tests",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    /** The drawing a frame test is about; null for a test on a goal's step. */
    drawingId: uuid("drawing_id").references(() => drawings.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    frameId: text("frame_id"),
    /** The goal step it counts towards: a good score masters it. */
    goalStepId: uuid("goal_step_id").references((): AnyPgColumn => goalSteps.id, { onDelete: "set null" }),
    /** Seconds allowed, for a timed test; null when untimed. */
    timeLimit: integer("time_limit"),
    title: text("title").notNull(),
    settings: jsonb("settings").$type<unknown>().notNull(),
    /** The planned questions, answers included (src/lib/study/ai-study.ts). */
    questions: jsonb("questions").$type<unknown>().notNull(),
    /** Where the test is: the current question, results so far, the wrap-up. */
    progress: jsonb("progress").$type<unknown>().notNull(),
    /** AI calls made while answering, besides the plan (capped per test). */
    aiTurns: integer("ai_turns").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    finishedAt: timestamp("finished_at", { withTimezone: true }),
  },
  (t) => [index("ai_tests_user_created_idx").on(t.userId, t.createdAt)],
).enableRLS();

export type MemberRole = "editor" | "viewer";

/**
 * Team workspaces: a group of people and the drawings they share. Everyone
 * in it can open its drawings, with their workspace role (see
 * src/lib/workspaces/roles.ts).
 */
export const workspaces = pgTable(
  "workspaces",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    name: text("name").notNull(),
    /** Secret in the invite link (/join/workspace/<token>); null while the link is off. */
    inviteToken: text("invite_token"),
    /** What joining with the link makes you: "editor" or "viewer". */
    inviteRole: text("invite_role").$type<MemberRole>().notNull().default("editor"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (t) => [uniqueIndex("workspaces_invite_token_idx").on(t.inviteToken)],
).enableRLS();

export type WorkspaceRole = "owner" | "admin" | "editor" | "viewer";

/** Who's in a workspace. Exactly one owner, who made it (or was handed it). */
export const workspaceMembers = pgTable(
  "workspace_members",
  {
    workspaceId: uuid("workspace_id")
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    role: text("role").$type<WorkspaceRole>().notNull(),
    /** They let the workspace see their goals' progress and test scores (off until they turn it on). */
    shareProgress: boolean("share_progress").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.workspaceId, t.userId] }), index("workspace_members_user_id_idx").on(t.userId)],
).enableRLS();

/**
 * Invitations emailed to one address. The link's token is only in the email;
 * this keeps its SHA-256. Accepting needs an account with that (confirmed)
 * address; it's used up then, or after 14 days.
 */
export const workspaceInvites = pgTable(
  "workspace_invites",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    workspaceId: uuid("workspace_id")
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    /** Lowercased. */
    email: text("email").notNull(),
    role: text("role").$type<MemberRole>().notNull(),
    tokenHash: bytea("token_hash").notNull(),
    invitedBy: uuid("invited_by").references(() => users.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  },
  (t) => [
    uniqueIndex("workspace_invites_token_hash_idx").on(t.tokenHash),
    uniqueIndex("workspace_invites_workspace_email_idx").on(t.workspaceId, t.email),
    index("workspace_invites_email_idx").on(t.email),
  ],
).enableRLS();

/**
 * People a drawing is shared with (the owner is drawings.user_id). Rows are
 * added when someone opens an invite link; the owner can change or remove them.
 */
export const drawingMembers = pgTable(
  "drawing_members",
  {
    drawingId: uuid("drawing_id")
      .notNull()
      .references(() => drawings.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    role: text("role").$type<MemberRole>().notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.drawingId, t.userId] }), index("drawing_members_user_id_idx").on(t.userId)],
).enableRLS();

/**
 * Recent changes per drawing, one row per batch of operations a client sent
 * (see src/lib/collab/ops.ts). Editors that reconnect catch up from here;
 * the drawing itself (drawings.data) always holds the result. Old rows are
 * pruned, so this is a short history, not an archive.
 */
/**
 * The chat beside a shared drawing: short messages between the people who
 * can open it. A message can point at a place on the board (`at`), to jump
 * to. Deleted with the drawing.
 */
export const drawingMessages = pgTable(
  "drawing_messages",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    drawingId: uuid("drawing_id")
      .notNull()
      .references(() => drawings.id, { onDelete: "cascade" }),
    userId: uuid("user_id").references(() => users.id, { onDelete: "set null" }),
    body: text("body").notNull(),
    /** A spot on the board: the centre and zoom of the sender's view. */
    at: jsonb("at").$type<{ x: number; y: number; z: number } | null>(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("drawing_messages_drawing_idx").on(t.drawingId, t.createdAt)],
).enableRLS();

export const drawingChanges = pgTable(
  "drawing_changes",
  {
    drawingId: uuid("drawing_id")
      .notNull()
      .references(() => drawings.id, { onDelete: "cascade" }),
    version: bigint("version", { mode: "number" }).notNull(),
    /** Chosen by the client, so a retried request is applied only once. */
    batchId: uuid("batch_id").notNull(),
    /** The browser tab that sent it, so it can recognise its own changes. */
    clientId: text("client_id").notNull(),
    userId: uuid("user_id").references(() => users.id, { onDelete: "set null" }),
    ops: jsonb("ops").$type<unknown>().notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    primaryKey({ columns: [t.drawingId, t.version] }),
    uniqueIndex("drawing_changes_batch_id_idx").on(t.drawingId, t.batchId),
  ],
).enableRLS();

/**
 * Version history: copies of a drawing's whole scene, taken by commitBatches
 * (src/lib/collab/commit.ts) just before someone changes it after a quiet
 * spell, so each copy is the board as it was when a stretch of work began.
 * The newest SNAPSHOTS_KEPT per drawing are kept.
 */
export const drawingSnapshots = pgTable(
  "drawing_snapshots",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    drawingId: uuid("drawing_id")
      .notNull()
      .references(() => drawings.id, { onDelete: "cascade" }),
    /** The drawing's version the copy is of. */
    version: bigint("version", { mode: "number" }).notNull(),
    /** The scene, as in drawings.data. */
    data: jsonb("data").$type<unknown>().notNull(),
    /** How many things were on it, for the list. */
    count: integer("count").notNull().default(0),
    /** Whose change started the next stretch of work (null when their account is gone). */
    userId: uuid("user_id").references(() => users.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("drawing_snapshots_drawing_id_idx").on(t.drawingId, t.createdAt.desc())],
).enableRLS();

export type DrawingSnapshot = typeof drawingSnapshots.$inferSelect;

/**
 * Comments pinned to a place on a drawing. A thread is a pin (no parent,
 * with x/y in world units) and its replies (parentId set, no position).
 * Resolving a thread hides its pin until someone reopens it.
 */
export const drawingComments = pgTable(
  "drawing_comments",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    drawingId: uuid("drawing_id")
      .notNull()
      .references(() => drawings.id, { onDelete: "cascade" }),
    parentId: uuid("parent_id").references((): AnyPgColumn => drawingComments.id, { onDelete: "cascade" }),
    /** Who wrote it (null when their account is gone). */
    userId: uuid("user_id").references(() => users.id, { onDelete: "set null" }),
    body: text("body").notNull(),
    x: doublePrecision("x"),
    y: doublePrecision("y"),
    /** When the thread was resolved, and by whom; null while it's open. */
    resolvedAt: timestamp("resolved_at", { withTimezone: true }),
    resolvedBy: uuid("resolved_by").references(() => users.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    editedAt: timestamp("edited_at", { withTimezone: true }),
  },
  (t) => [
    index("drawing_comments_drawing_id_idx").on(t.drawingId, t.createdAt),
    index("drawing_comments_parent_id_idx").on(t.parentId),
  ],
).enableRLS();

export type DrawingComment = typeof drawingComments.$inferSelect;

/**
 * Images placed on a canvas (pasted screenshots, dropped files).
 * The id is generated in the browser so the image can be drawn and saved
 * locally before it's uploaded.
 */
export const assets = pgTable(
  "assets",
  {
    id: uuid("id").primaryKey(),
    drawingId: uuid("drawing_id")
      .notNull()
      .references(() => drawings.id, { onDelete: "cascade" }),
    mimeType: text("mime_type").notNull(),
    bytes: bytea("bytes").notNull(),
    byteSize: integer("byte_size").notNull(),
    width: integer("width").notNull(),
    height: integer("height").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("assets_drawing_id_idx").on(t.drawingId)],
).enableRLS();

// -------------------------------------------------------------- flashcards

/**
 * Study cards. Each belongs to one person; `drawing_id` is the drawing it was
 * made from (its deck), kept even if they later lose access to that drawing.
 * Scheduling is a Leitner system: `box` 0 is new, higher boxes come back
 * after longer gaps (src/lib/study/schedule.ts).
 */
export const flashcards = pgTable(
  "flashcards",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    drawingId: uuid("drawing_id").references(() => drawings.id, { onDelete: "set null" }),
    /** Deck name, copied from the drawing's title when the card is made. */
    deck: text("deck").notNull().default("Cards"),
    front: text("front").notNull().default(""),
    back: text("back").notNull().default(""),
    /** Part of the canvas captured as a picture (WebP or PNG), shown on one side. */
    image: bytea("image"),
    imageMimeType: text("image_mime_type"),
    imageSide: text("image_side").$type<"front" | "back">(),
    imageWidth: integer("image_width"),
    imageHeight: integer("image_height"),
    box: integer("box").notNull().default(0),
    dueAt: timestamp("due_at", { withTimezone: true }).notNull().defaultNow(),
    reviews: integer("reviews").notNull().default(0),
    lapses: integer("lapses").notNull().default(0),
    lastReviewedAt: timestamp("last_reviewed_at", { withTimezone: true }),
    /** Paused: kept, but left out of reviews until it's resumed. */
    suspended: boolean("suspended").notNull().default(false),
    /**
     * Where a ready-made card came from ("course:<course>:<lesson>:<n>",
     * "shared:<share id>:<card id>"), so the same one isn't added twice.
     */
    sourceRef: text("source_ref"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (t) => [
    index("flashcards_user_id_due_at_idx").on(t.userId, t.dueAt),
    index("flashcards_drawing_id_idx").on(t.drawingId),
    uniqueIndex("flashcards_user_source_idx").on(t.userId, t.sourceRef).where(sql`${t.sourceRef} is not null`),
  ],
).enableRLS();

/**
 * Every answer given in a study session: for the streak, the calendar,
 * minutes studied and weak spots. `mode` is how it was studied; a cram
 * answer doesn't move the card's schedule.
 */
export const cardReviews = pgTable(
  "card_reviews",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    cardId: uuid("card_id").references(() => flashcards.id, { onDelete: "set null" }),
    deck: text("deck").notNull(),
    grade: text("grade").$type<"again" | "good" | "easy">().notNull(),
    mode: text("mode").$type<"due" | "cram" | "weak">().notNull().default("due"),
    /** Typed the answer (and whether it matched), or just thought it. */
    typed: text("typed").$type<"right" | "close" | "wrong">(),
    /** Time on the card, capped at two minutes (a card left open isn't studying). */
    ms: integer("ms").notNull().default(0),
    at: timestamp("at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("card_reviews_user_at_idx").on(t.userId, t.at), index("card_reviews_card_idx").on(t.cardId)],
).enableRLS();

/** A deck's own settings: an exam date to be ready by, and a link to share it. */
export const decks = pgTable(
  "decks",
  {
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    /** YYYY-MM-DD: every card gets seen enough times before then. */
    examDate: text("exam_date"),
    /** Anyone with /study/shared/<shareId> can copy the deck. */
    shareId: text("share_id").unique(),
    sharedAt: timestamp("shared_at", { withTimezone: true }),
  },
  (t) => [primaryKey({ columns: [t.userId, t.name] })],
).enableRLS();

export type Flashcard = typeof flashcards.$inferSelect;

export type Drawing = typeof drawings.$inferSelect;
export type NewDrawing = typeof drawings.$inferInsert;
export type Asset = typeof assets.$inferSelect;

/**
 * Study buddies (src/lib/buddy): one row per person once they change
 * anything; until then the defaults apply.
 */
export const buddySettings = pgTable("buddy_settings", {
  userId: uuid("user_id")
    .primaryKey()
    .references(() => users.id, { onDelete: "cascade" }),
  /** BuddySettings (src/lib/buddy/shared.ts). */
  settings: jsonb("settings").notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date()),
}).enableRLS();

/**
 * Pandas caught in battles: yours for good. The server decided their rarity
 * and trick when they turned up (src/lib/buddy/wild.ts), so nobody can make
 * themselves a super rare one by editing their settings.
 */
export const buddyCollection = pgTable(
  "buddy_collection",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    rarity: text("rarity").$type<Rarity>().notNull(),
    ability: text("ability").$type<Ability>().notNull(),
    /** Its level when it was caught. */
    level: integer("level").notNull(),
    caughtAt: timestamp("caught_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("buddy_collection_user_id_idx").on(t.userId, t.caughtAt)],
).enableRLS();

/**
 * Wild pandas: at most one around per person at a time, gone after a few
 * minutes. A battle's state (BattleState in src/lib/buddy/battle.ts) lives
 * here while it lasts, and stays with how it ended.
 */
export const buddyEncounters = pgTable(
  "buddy_encounters",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    rarity: text("rarity").$type<Rarity>().notNull(),
    ability: text("ability").$type<Ability>().notNull(),
    level: integer("level").notNull(),
    /** wild: wandering about; battle: in one; then how it ended, or gone (it wandered off). */
    status: text("status").$type<"wild" | "battle" | "gone" | Outcome>().notNull().default("wild"),
    state: jsonb("state"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    /** It wanders off then, unless a battle started. */
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    endedAt: timestamp("ended_at", { withTimezone: true }),
  },
  (t) => [index("buddy_encounters_user_id_idx").on(t.userId, t.createdAt)],
).enableRLS();

/** Per person: bamboo offered so far, battles, and when a wild panda last had a chance to turn up. */
export const buddyStats = pgTable("buddy_stats", {
  userId: uuid("user_id")
    .primaryKey()
    .references(() => users.id, { onDelete: "cascade" }),
  bambooSpent: integer("bamboo_spent").notNull().default(0),
  caught: integer("caught").notNull().default(0),
  won: integer("won").notNull().default(0),
  lastWildAt: timestamp("last_wild_at", { withTimezone: true }),
}).enableRLS();

/**
 * What the buddies keep track of: a flashcard answered ("review") or a to-do
 * card moved into a board's last column ("task"). Tasks carry a `ref`
 * (drawing and card id) so moving the same card back and forth counts once.
 */
export const studyEvents = pgTable(
  "study_events",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    kind: text("kind").$type<"review" | "task">().notNull(),
    ref: text("ref"),
    at: timestamp("at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("study_events_user_id_at_idx").on(t.userId, t.at),
    uniqueIndex("study_events_once_idx").on(t.userId, t.kind, t.ref).where(sql`${t.ref} is not null`),
  ],
).enableRLS();

/**
 * Learn courses bought (src/lib/learn): one row per person and course,
 * from a paid Stripe Checkout session (recorded by the return page or the
 * webhook, whichever comes first; the session id keeps it to one).
 */
export const coursePurchases = pgTable(
  "course_purchases",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    /** The course's id in src/lib/learn/courses ("calc1"). */
    courseId: text("course_id").notNull(),
    /** What was paid, in cents, and the currency. */
    amount: integer("amount").notNull(),
    currency: text("currency").notNull().default("usd"),
    stripeSessionId: text("stripe_session_id"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("course_purchases_user_course_idx").on(t.userId, t.courseId),
    uniqueIndex("course_purchases_session_idx").on(t.stripeSessionId),
  ],
).enableRLS();

/** How far someone is through a Learn lesson: the furthest step, practice answered, done. */
export const lessonProgress = pgTable(
  "lesson_progress",
  {
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    courseId: text("course_id").notNull(),
    lessonId: text("lesson_id").notNull(),
    /** The furthest step reached (0-based). */
    step: integer("step").notNull().default(0),
    /** Practice questions answered right / tried, by "step.question". */
    answers: jsonb("answers").$type<Record<string, boolean>>().notNull().default({}),
    completedAt: timestamp("completed_at", { withTimezone: true }),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.courseId, t.lessonId] }), index("lesson_progress_user_course_idx").on(t.userId, t.courseId)],
).enableRLS();

/**
 * A certificate for finishing a Learn course: every lesson done and every
 * chapter test passed. Its id is the unguessable code in its link
 * (/certificates/<id>), which only works while the owner shares it.
 */
export const courseCertificates = pgTable(
  "course_certificates",
  {
    id: text("id").primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    courseId: text("course_id").notNull(),
    /** The name printed on it; the owner can change it. */
    name: text("name").notNull(),
    /** The chapter tests' scores when it was issued, by lesson id: right and total. */
    scores: jsonb("scores").$type<Record<string, { right: number; total: number }>>().notNull().default({}),
    /** Anyone with the link can see it. Off until the owner shares it. */
    shared: boolean("shared").notNull().default(false),
    issuedAt: timestamp("issued_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("course_certificates_user_course_idx").on(t.userId, t.courseId)],
).enableRLS();

/**
 * A board (or one mind map or frame of it) published to a public page,
 * /boards/<id>. A snapshot: what was there when it was published or last
 * updated, never the live board. Listed ones show in the gallery and in
 * search; link-only ones are seen only by people with the link.
 */
export const publishedBoards = pgTable(
  "published_boards",
  {
    /** The unguessable code in its link. */
    id: text("id").primaryKey(),
    /** One publication per board; publishing again updates it. */
    drawingId: uuid("drawing_id")
      .notNull()
      .references(() => drawings.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    /** The whole board, one mind map, or one frame (a study guide). */
    kind: text("kind").$type<"board" | "mindmap" | "frame">().notNull(),
    elementId: text("element_id"),
    title: text("title").notNull(),
    description: text("description").notNull().default(""),
    subject: text("subject").notNull().default(""),
    /** The snapshot: { version, background, elements }. */
    data: jsonb("data").$type<unknown>().notNull(),
    /** A small picture of it (data URL), for the gallery and link previews. */
    thumbnail: text("thumbnail"),
    listed: boolean("listed").notNull().default(true),
    showAuthor: boolean("show_author").notNull().default(true),
    views: integer("views").notNull().default(0),
    /** Taken down (by reports or an admin): the page is gone until it's reviewed. */
    hiddenAt: timestamp("hidden_at", { withTimezone: true }),
    hiddenReason: text("hidden_reason"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("published_boards_drawing_idx").on(t.drawingId),
    index("published_boards_listed_idx").on(t.listed, t.updatedAt),
  ],
).enableRLS();

/** "This shouldn't be here": reports of public boards, for review. Enough of them hide the board. */
export const boardReports = pgTable(
  "board_reports",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    boardId: text("board_id")
      .notNull()
      .references(() => publishedBoards.id, { onDelete: "cascade" }),
    /** Who reported it, or a hash of where from when signed out, so one person counts once. */
    reporter: text("reporter").notNull(),
    reason: text("reason").notNull(),
    details: text("details").notNull().default(""),
    resolvedAt: timestamp("resolved_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("board_reports_once_idx").on(t.boardId, t.reporter)],
).enableRLS();

/**
 * A study-together session on a shared board: everyone looking sees the
 * same timer (focus, then a break, round after round).
 */
export const drawingSessions = pgTable("drawing_sessions", {
  drawingId: uuid("drawing_id")
    .primaryKey()
    .references(() => drawings.id, { onDelete: "cascade" }),
  startedBy: uuid("started_by").references(() => users.id, { onDelete: "set null" }),
  focusMinutes: integer("focus_minutes").notNull().default(25),
  breakMinutes: integer("break_minutes").notNull().default(5),
  /** Round 1, 2, 3…: a focus and the break after it. */
  round: integer("round").notNull().default(1),
  phase: text("phase").$type<"focus" | "break">().notNull().default("focus"),
  /** When the current phase ends; null while paused. */
  endsAt: timestamp("ends_at", { withTimezone: true }),
  /** Time left when paused, in ms. */
  pausedLeft: integer("paused_left"),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}).enableRLS();

/**
 * A school learning platform connected for handing work in: Canvas or
 * Moodle, by the school's address and the person's own access token
 * (encrypted with ENCRYPTION_KEY). Google Classroom needs no connection:
 * work goes there through Google's own share window.
 */
export const lmsConnections = pgTable(
  "lms_connections",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    provider: text("provider").$type<"canvas" | "moodle">().notNull(),
    /** The school's address, https://school.instructure.com or https://moodle.school.edu. */
    baseUrl: text("base_url").notNull(),
    /** Who it's signed in as there, to show. */
    accountName: text("account_name").notNull().default(""),
    /** The access token, encrypted. */
    token: bytea("token").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("lms_connections_user_provider_idx").on(t.userId, t.provider, t.baseUrl)],
).enableRLS();

// -------------------------------------------------------------- LTI 1.3

/**
 * A school's learning platform (Canvas, Moodle, Blackboard, Brightspace…)
 * that launches Studiables with LTI 1.3 (src/lib/lti). Registered by a
 * Studiables member, usually the teacher or the school's admin, with the
 * details the platform gives when the tool is added to it.
 */
export const ltiPlatforms = pgTable(
  "lti_platforms",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    ownerId: uuid("owner_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    /** The platform's issuer (iss), e.g. https://canvas.instructure.com. */
    issuer: text("issuer").notNull(),
    /** The client id the platform gave this tool. */
    clientId: text("client_id").notNull(),
    /** The platform's OIDC authorisation endpoint. */
    authLoginUrl: text("auth_login_url").notNull(),
    /** Where the platform publishes its public keys (JWKS). */
    keysetUrl: text("keyset_url").notNull(),
    /** Deployment ids allowed; empty takes the first one seen and keeps it. */
    deploymentIds: jsonb("deployment_ids").$type<string[]>().notNull().default([]),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("lti_platforms_issuer_client_idx").on(t.issuer, t.clientId)],
).enableRLS();

export type LtiPlatform = typeof ltiPlatforms.$inferSelect;

/** This tool's signing keys (RSA, private half encrypted): its JWKS, and deep-linking responses. */
export const ltiKeys = pgTable("lti_keys", {
  kid: text("kid").primaryKey(),
  privateKey: bytea("private_key").notNull(),
  publicJwk: jsonb("public_jwk").$type<Record<string, string>>().notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}).enableRLS();

/** A login in flight: the state and nonce sent to the platform, checked (once) when it launches. */
export const ltiStates = pgTable("lti_states", {
  state: text("state").primaryKey(),
  nonce: text("nonce").notNull(),
  platformId: uuid("platform_id")
    .notNull()
    .references(() => ltiPlatforms.id, { onDelete: "cascade" }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}).enableRLS();

/** Which Studiables account a person on a platform is (linked once, by them, while signed in). */
export const ltiIdentities = pgTable(
  "lti_identities",
  {
    platformId: uuid("platform_id")
      .notNull()
      .references(() => ltiPlatforms.id, { onDelete: "cascade" }),
    /** The platform's id for the person (sub). */
    sub: text("sub").notNull(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.platformId, t.sub] })],
).enableRLS();

/**
 * A board put into a course by deep linking: an assignment or a page. Each
 * student who opens it gets their own copy (ltiCopies), which the teacher
 * who added it can see.
 */
export const ltiLinks = pgTable(
  "lti_links",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    platformId: uuid("platform_id")
      .notNull()
      .references(() => ltiPlatforms.id, { onDelete: "cascade" }),
    /** The board everyone starts from (the teacher's). */
    drawingId: uuid("drawing_id")
      .notNull()
      .references(() => drawings.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    /** The teacher who added it. */
    createdBy: uuid("created_by")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    /** The course, as the platform names it, once launched from there. */
    contextTitle: text("context_title"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("lti_links_created_by_idx").on(t.createdBy)],
).enableRLS();

/** A student's own copy of a linked board. */
export const ltiCopies = pgTable(
  "lti_copies",
  {
    linkId: uuid("link_id")
      .notNull()
      .references(() => ltiLinks.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    drawingId: uuid("drawing_id")
      .notNull()
      .references(() => drawings.id, { onDelete: "cascade" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.linkId, t.userId] })],
).enableRLS();

/**
 * A one-time ticket from a verified launch to a page in its own tab (where
 * Studiables' sign-in works): to link an account, or to open a board. Short
 * lived, used once.
 */
export const ltiTickets = pgTable("lti_tickets", {
  id: text("id").primaryKey(),
  /** link: link an account; open: open a board; pick: choose a board to add (deep linking). */
  kind: text("kind").$type<"link" | "open" | "pick">().notNull(),
  platformId: uuid("platform_id")
    .notNull()
    .references(() => ltiPlatforms.id, { onDelete: "cascade" }),
  sub: text("sub").notNull(),
  /** What the launch said: who it is (to show), the link to open, whether they teach it. */
  payload: jsonb("payload")
    .$type<{
      name: string;
      email: string | null;
      linkId: string | null;
      instructor: boolean;
      context: string | null;
      deploymentId?: string;
      deepLink?: { returnUrl: string; data: string | null } | null;
    }>()
    .notNull(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  usedAt: timestamp("used_at", { withTimezone: true }),
}).enableRLS();

/**
 * Cloud storage a person has connected for backing up boards
 * (src/lib/cloud): Google Drive or OneDrive. Tokens are encrypted with
 * ENCRYPTION_KEY; the refresh token gets new access tokens as they expire.
 */
export const cloudConnections = pgTable(
  "cloud_connections",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    provider: text("provider").$type<"google-drive" | "onedrive">().notNull(),
    /** Who it's signed in as there (an email), to show. */
    accountName: text("account_name").notNull().default(""),
    refreshToken: bytea("refresh_token").notNull(),
    accessToken: bytea("access_token"),
    accessExpiresAt: timestamp("access_expires_at", { withTimezone: true }),
    /** Google Drive: the "Studiables" folder made for the backups. */
    folderId: text("folder_id"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("cloud_connections_user_provider_idx").on(t.userId, t.provider)],
).enableRLS();

export type CloudConnection = typeof cloudConnections.$inferSelect;

/**
 * A board's backup in someone's cloud storage: the files it keeps
 * replacing (a PDF to read and a .canvas.json to restore from), whether it
 * backs up by itself as the board changes, and how the last one went.
 */
export const cloudBackups = pgTable(
  "cloud_backups",
  {
    drawingId: uuid("drawing_id")
      .notNull()
      .references(() => drawings.id, { onDelete: "cascade" }),
    connectionId: uuid("connection_id")
      .notNull()
      .references(() => cloudConnections.id, { onDelete: "cascade" }),
    pdfFileId: text("pdf_file_id"),
    jsonFileId: text("json_file_id"),
    /** Where to open the PDF there. */
    webUrl: text("web_url"),
    auto: boolean("auto").notNull().default(false),
    /** The drawing's version backed up last. */
    version: bigint("version", { mode: "number" }),
    backedUpAt: timestamp("backed_up_at", { withTimezone: true }),
    error: text("error"),
  },
  (t) => [primaryKey({ columns: [t.drawingId, t.connectionId] })],
).enableRLS();

export type CloudBackup = typeof cloudBackups.$inferSelect;

/**
 * A PDF handed in by link (to Google Classroom, or anywhere that takes a
 * link): served at /handin/<id>, an unguessable code, until its owner
 * deletes it.
 */
export const handinFiles = pgTable(
  "handin_files",
  {
    id: text("id").primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    drawingId: uuid("drawing_id").references(() => drawings.id, { onDelete: "set null" }),
    name: text("name").notNull(),
    bytes: bytea("bytes").notNull(),
    byteSize: integer("byte_size").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("handin_files_user_idx").on(t.userId, t.createdAt)],
).enableRLS();

/** What was handed in where, so a board shows it and the person can find it again. */
export const lmsSubmissions = pgTable(
  "lms_submissions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    drawingId: uuid("drawing_id").references(() => drawings.id, { onDelete: "set null" }),
    provider: text("provider").notNull(),
    courseName: text("course_name").notNull(),
    assignmentName: text("assignment_name").notNull(),
    /** The assignment's page on the platform. */
    url: text("url").notNull().default(""),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("lms_submissions_drawing_idx").on(t.drawingId, t.createdAt)],
).enableRLS();

export type CoursePurchase = typeof coursePurchases.$inferSelect;
export type LessonProgressRow = typeof lessonProgress.$inferSelect;
export type CourseCertificate = typeof courseCertificates.$inferSelect;
export type PublishedBoard = typeof publishedBoards.$inferSelect;
export type DrawingSession = typeof drawingSessions.$inferSelect;
export type LmsConnection = typeof lmsConnections.$inferSelect;

/**
 * The weekly "here's what you studied" email (src/lib/digest/weekly.ts): one
 * row per person once it has been sent or switched off. `token` is the
 * unguessable code in its one-click unsubscribe link.
 */
export const weeklyEmails = pgTable("weekly_emails", {
  userId: uuid("user_id")
    .primaryKey()
    .references(() => users.id, { onDelete: "cascade" }),
  token: text("token").notNull().unique(),
  off: boolean("off").notNull().default(false),
  /** The week (its Sunday send time) last summed up, sent or skipped for being empty. */
  lastWeek: timestamp("last_week", { withTimezone: true }),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date()),
}).enableRLS();

/*
 * Search across a person's boards (src/lib/search). What can be found on a
 * board, one row per piece: its title, typed text and maths, and its
 * handwriting and diagrams as the AI read them; with where it is, to jump
 * to the spot, and its layer, so viewers aren't shown what they can't see.
 */
export const boardIndex = pgTable(
  "board_index",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    drawingId: uuid("drawing_id")
      .notNull()
      .references(() => drawings.id, { onDelete: "cascade" }),
    kind: text("kind").$type<"title" | "text" | "math" | "ink" | "diagram">().notNull(),
    layer: text("layer").$type<"sketch" | "answers" | "notes">().notNull().default("sketch"),
    elementId: text("element_id"),
    text: text("text").notNull(),
    box: jsonb("box").$type<{ x: number; y: number; w: number; h: number } | null>(),
  },
  (t) => [
    index("board_index_drawing_idx").on(t.drawingId),
    index("board_index_text_idx").using("gin", sql`to_tsvector('simple', ${t.text})`),
  ],
).enableRLS();

/** How far each board's index has got: typed things by version, handwriting by version once read. */
export const boardIndexState = pgTable("board_index_state", {
  drawingId: uuid("drawing_id")
    .primaryKey()
    .references(() => drawings.id, { onDelete: "cascade" }),
  version: bigint("version", { mode: "number" }).notNull().default(-1),
  inkVersion: bigint("ink_version", { mode: "number" }).notNull().default(-1),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}).enableRLS();

/**
 * A patch of handwriting (and the drawing round it) as the AI read it, kept
 * by a hash of its strokes so unchanged writing is never read twice.
 */
export const inkReads = pgTable(
  "ink_reads",
  {
    drawingId: uuid("drawing_id")
      .notNull()
      .references(() => drawings.id, { onDelete: "cascade" }),
    hash: text("hash").notNull(),
    layer: text("layer").$type<"sketch" | "answers" | "notes">().notNull().default("sketch"),
    box: jsonb("box").$type<{ x: number; y: number; w: number; h: number }>().notNull(),
    text: text("text").notNull().default(""),
    diagram: text("diagram").notNull().default(""),
    /** Whose AI budget it came out of (the board's owner). */
    userId: uuid("user_id").references(() => users.id, { onDelete: "cascade" }),
    readAt: timestamp("read_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.drawingId, t.hash] }), index("ink_reads_user_at_idx").on(t.userId, t.readAt)],
).enableRLS();
