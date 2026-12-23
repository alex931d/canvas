import "server-only";
import { getRedis } from "@/lib/redis";
import {
  MemoryThrottler,
  MemoryTokenBucket,
  RedisThrottler,
  RedisTokenBucket,
  type Throttler,
  type TokenBucket,
} from "@/lib/rate-limit/buckets";

/**
 * The app's rate limits (how they work: src/lib/rate-limit/buckets.ts).
 *
 * With REDIS_URL set they live in Redis, shared by every server instance and
 * kept across restarts and deploys: what production needs, since serverless
 * and multi-instance hosts run many processes. Without it (local development)
 * they live in this process's memory.
 *
 * Every check is async: `const limit = await limiters.loginByIp.consume(ip)`,
 * then `limit.ok` and `limit.retryAfter` (seconds).
 */

export type { Limit } from "@/lib/rate-limit/buckets";

const redis = getRedis();

if (!redis && process.env.NODE_ENV === "production" && process.env.NEXT_PHASE !== "phase-production-build") {
  console.warn(
    "[rate-limit] Redis isn't set up, so rate limits are kept in each server's memory. Set REDIS_URL (or Upstash's UPSTASH_REDIS_REST_URL and UPSTASH_REDIS_REST_TOKEN) in production.",
  );
}

const bucket = (name: string, max: number, refillSeconds: number): TokenBucket =>
  redis ? new RedisTokenBucket(redis, name, max, refillSeconds) : new MemoryTokenBucket(max, refillSeconds);

/**
 * Kept in this server's memory even with Redis: for very frequent requests
 * where a Redis round trip each would cost more than the limit is worth.
 * With several servers, someone could get the limit once per server.
 */
const localBucket = (max: number, refillSeconds: number): TokenBucket => new MemoryTokenBucket(max, refillSeconds);

const throttler = (name: string, timeoutSeconds: number[]): Throttler =>
  redis ? new RedisThrottler(redis, name, timeoutSeconds) : new MemoryThrottler(timeoutSeconds);

// One set of limiters per server process (kept across dev hot reloads, so the
// in-memory ones keep their counts).
function makeLimiters() {
  return {
    /** 3 sign-ups, then one more every 10 s, per IP. */
    signupByIp: bucket("signupByIp", 3, 10),
    /** 20 login attempts, then one per second, per IP. */
    loginByIp: bucket("loginByIp", 20, 1),
    /** Growing waits between attempts on one account: 1 s, 2 s, 4 s … 5 min. */
    loginByAccount: throttler("loginByAccount", [1, 2, 4, 8, 16, 30, 60, 180, 300]),
    /** Email confirmation codes sent: 5, then one every 10 minutes, per account (plus 60 s between sends). */
    codeEmailsByUser: bucket("codeEmailsByUser", 5, 600),
    /** Codes entered: 10, then one every 6 s, per account (each code also allows only 5 wrong tries). */
    codeChecksByUser: bucket("codeChecksByUser", 10, 6),
    /**
     * Two-factor codes entered (logging in, or changing two-factor settings):
     * 10, then one every 30 s, per account. Guessing a 6-digit code at that
     * rate takes months.
     */
    twoFactorByUser: bucket("twoFactorByUser", 10, 30),
    /** Returns from Google sign-in: 20, then one every 3 s, per IP. */
    googleByIp: bucket("googleByIp", 20, 3),
    /** "Forgot password" requests: 10, then one every 30 s, per IP. */
    resetRequestsByIp: bucket("resetRequestsByIp", 10, 30),
    /** Reset emails: 3, then one every 20 minutes, per address, so nobody's inbox gets flooded. */
    resetEmailsByAddress: bucket("resetEmailsByAddress", 3, 1200),
    /** New passwords set from reset links: 10, then one every 10 s, per IP. */
    passwordResetsByIp: bucket("passwordResetsByIp", 10, 10),
    /** 10 AI checks, then one every 30 s, per user: protects your AI quota. */
    mathByUser: bucket("mathByUser", 10, 30),
    /** Sketch to simulation, read again as you draw: 20, then one every 10 s, per user. */
    simulateByUser: bucket("simulateByUser", 20, 10),
    /** Lecture to board: 40 pieces of a recording (over three hours), then one every 20 s, per user. */
    lectureByUser: bucket("lectureByUser", 40, 20),
    /** AI chat beside a drawing: a burst of 20 questions, then one every 6 seconds. */
    aiChatByUser: bucket("aiChatByUser", 20, 6),
    /** Answers in an AI test (marking is part of the test, not an AI use): 40, then one every 2 s, per user. */
    aiTestTurnsByUser: bucket("aiTestTurnsByUser", 40, 2),
    /** AI help inside Learn lessons (hints, marking, questions, practice): 30, then one every 4 s, per user. */
    learnAiByUser: bucket("learnAiByUser", 30, 4),
    /** Proof checks and AI worksheets: 10, then one every 30 s, per user. */
    aiToolsByUser: bucket("aiToolsByUser", 10, 30),
    /** 10 trips to Stripe (checkout or billing portal), then one every 10 s, per user. */
    billingByUser: bucket("billingByUser", 10, 10),
    /** Drawing changes: bursts of 120 requests, then 5 a second, per user. */
    changesByUser: bucket("changesByUser", 120, 0.2),
    /** Cursor updates: bursts of 60, then 20 a second, per user (per server: see localBucket). */
    presenceByUser: localBucket(60, 0.05),
    /** Flashcards made: 60, then one every 2 s, per user. */
    flashcardsByUser: bucket("flashcardsByUser", 60, 2),
    /** Drawings moved in from a browser: 50, then one every 2 s, per user. */
    importsByUser: bucket("importsByUser", 50, 2),
    /** Images, GIFs and videos uploaded: 100, then one every 6 s, per user. */
    uploadsByUser: bucket("uploadsByUser", 100, 6),
    /** Study buddy settings saved: 60, then one a second, per user. */
    buddyByUser: bucket("buddyByUser", 60, 1),
    /** Looking for stray cats: 20, then one every 10 s, per user. */
    wildByUser: bucket("wildByUser", 20, 10),
    /** Battle turns: 120, then two a second, per user. */
    battleByUser: bucket("battleByUser", 120, 0.5),
    /** Name and profile picture changes: 20, then one every 15 s, per user. */
    profileByUser: bucket("profileByUser", 20, 15),
    /** Workspace invitations emailed: 20, then one every 30 s, per user, so nobody's inbox gets flooded. */
    invitesByUser: bucket("invitesByUser", 20, 30),
    /** Chat messages on drawings: bursts of 20, then one every 1.5 s, per user. */
    messagesByUser: bucket("messagesByUser", 20, 1.5),
    /** Comments pinned on drawings (and their replies, resolves, edits): 30, then one a second, per user. */
    commentsByUser: bucket("commentsByUser", 30, 1),
    /** Backing boards up to Google Drive or OneDrive: 20, then one every 20 seconds, per user. */
    cloudByUser: bucket("cloudByUser", 20, 20),
    /** Workspace changes (made, renamed, people, links): 60, then one a second, per user. */
    workspacesByUser: bucket("workspacesByUser", 60, 1),
    /** Settings page choices saved: 60, then one a second, per user. */
    preferencesByUser: bucket("preferencesByUser", 60, 1),
    /** REST API requests (/api/v1, the MCP server): bursts of 120, then two a second, per user. */
    apiByUser: bucket("apiByUser", 120, 0.5),
    /** API tokens made: 10, then one every 30 s, per user. */
    apiTokensByUser: bucket("apiTokensByUser", 10, 30),
    /** Boards published or updated: 20, then one every 30 s, per user. */
    publishByUser: bucket("publishByUser", 20, 30),
    /** Reports of public boards: 10, then one every 60 s, per IP. */
    reportsByIp: bucket("reportsByIp", 10, 60),
    /** Public boards copied into one's own: 20, then one every 10 s, per user. */
    copiesByUser: bucket("copiesByUser", 20, 10),
    /** Study session timer changes: 60, then one a second, per user. */
    sessionsByUser: bucket("sessionsByUser", 60, 1),
    /** Hand-ins to a school platform (and their lookups): 60, then one every 2 s, per user. */
    lmsByUser: bucket("lmsByUser", 60, 2),
  };
}

const g = globalThis as unknown as { canvasLimiters?: ReturnType<typeof makeLimiters> };

// Spreading the existing set over a fresh one keeps its counts and adds any
// limiter introduced since it was created.
export const limiters = (g.canvasLimiters = { ...makeLimiters(), ...g.canvasLimiters });
