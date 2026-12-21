/**
 * Runs once when a server starts (Next.js instrumentation). It starts:
 *   - the email queue's worker, which sends queued mail most urgent first
 *     (src/lib/email/queue.ts; EMAIL_WORKER=off leaves it to another server)
 *   - the hourly storage sweep: ended memberships' server data is deleted
 *     after 30 days (src/lib/billing/lapsed.ts). STORAGE_SWEEP_SECONDS
 *     changes how often (the tests use a few seconds); 0 turns it off here.
 *   - the weekly "here's what you studied" email, checked hourly and sent on
 *     Sunday evenings (src/lib/digest/weekly.ts). WEEKLY_EMAIL_SECONDS changes
 *     how often it checks; 0 turns it off here.
 *   - the search index: boards' typed things, then handwriting read by the
 *     AI once a board is left alone (src/lib/search/indexer.ts).
 *     SEARCH_INDEX_SECONDS changes how often (default 20); 0 turns it off here.
 */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { EmailWorker } = await import("./lib/email/queue");
  EmailWorker.shared.start();

  every(Number(process.env.WEEKLY_EMAIL_SECONDS ?? 3600), "weekly", async () => {
    const { sendWeeklyEmails } = await import("./lib/digest/weekly");
    const result = await sendWeeklyEmails();
    if (result?.sent || result?.skipped) console.info("[weekly] emails:", JSON.stringify(result));
  });

  every(Number(process.env.SEARCH_INDEX_SECONDS ?? 20), "search", async () => {
    const { indexBoards } = await import("./lib/search/indexer");
    const result = await indexBoards();
    if (result.patches) console.info("[search] read", result.patches, "patches of handwriting");
  });

  const seconds = Number(process.env.STORAGE_SWEEP_SECONDS ?? 3600);
  if (!(seconds > 0)) return;
  const { sweepStorage } = await import("./lib/billing/lapsed");
  let running = false;
  const sweep = async () => {
    if (running) return;
    running = true;
    try {
      const result = await sweepStorage();
      if (result && (result.scheduled || result.warned || result.reminded || result.deleted)) {
        console.info("[storage] sweep:", JSON.stringify(result));
      }
    } catch (err) {
      console.error("[storage] sweep failed:", err);
    } finally {
      running = false;
    }
  };
  // A first pass shortly after starting, then on the interval; neither keeps the process alive.
  setTimeout(() => void sweep(), Math.min(seconds, 60) * 1000).unref?.();
  setInterval(() => void sweep(), seconds * 1000).unref?.();
}

/** Run `job` every `seconds` (a first pass soon after starting), never two at once; logged, not thrown. */
function every(seconds: number, name: string, job: () => Promise<void>) {
  if (!(seconds > 0)) return;
  let running = false;
  const run = async () => {
    if (running) return;
    running = true;
    try {
      await job();
    } catch (err) {
      console.error(`[${name}] failed:`, err);
    } finally {
      running = false;
    }
  };
  setTimeout(() => void run(), Math.min(seconds, 60) * 1000).unref?.();
  setInterval(() => void run(), seconds * 1000).unref?.();
}
