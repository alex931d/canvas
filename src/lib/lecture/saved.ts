import type { Segment } from "./layout";

/*
 * Lecture to board keeps its progress in this browser (IndexedDB), so
 * nothing's lost when the connection drops or the tab closes:
 *  - a recording is saved ten seconds at a time while it's made, so a
 *    lecture recorded in a tab that crashed can still be made into notes;
 *  - each piece of a lecture written down is saved as it comes back, so
 *    carrying on only sends the pieces still to do.
 * Jobs are keyed by the file (name, size, date) or the recording.
 */

const DB = "studiables-lectures";
const VERSION = 1;

export type LectureJob = {
  key: string;
  /** What it's called in the dialog: the file's name, or when it was recorded. */
  name: string;
  savedAt: number;
  /** Pieces in all (0 until it's been cut up), and what each written-down piece said. */
  total: number;
  pieces: Record<number, Segment[]>;
  /** A recording made here: its type, and whether it was stopped properly. */
  recording?: { mime: string; startedAt: number; finished: boolean; seconds: number };
};

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains("jobs")) db.createObjectStore("jobs", { keyPath: "key" });
      // A recording's sound, ten seconds a row: [job key, index].
      if (!db.objectStoreNames.contains("sound")) db.createObjectStore("sound");
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function run<T>(
  stores: string[],
  mode: IDBTransactionMode,
  fn: (tx: IDBTransaction) => IDBRequest<T> | void,
): Promise<T | undefined> {
  const db = await open();
  try {
    return await new Promise<T | undefined>((resolve, reject) => {
      const tx = db.transaction(stores, mode);
      const req = fn(tx);
      tx.oncomplete = () => resolve(req ? req.result : undefined);
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
}

/** Is there anywhere to save? (Private windows in some browsers say no.) */
export function canSave(): boolean {
  return typeof indexedDB !== "undefined";
}

/** The key for a picked file: the same file picked again carries on. */
export function fileKey(file: File | Blob): string {
  return file instanceof File ? `file|${file.name}|${file.size}|${file.lastModified}` : `blob|${file.size}|${file.type}`;
}

export async function loadJob(key: string): Promise<LectureJob | null> {
  if (!canSave()) return null;
  try {
    return ((await run<LectureJob>(["jobs"], "readonly", (tx) => tx.objectStore("jobs").get(key))) as LectureJob | undefined) ?? null;
  } catch {
    return null;
  }
}

export async function saveJob(job: LectureJob): Promise<void> {
  if (!canSave()) return;
  try {
    await run(["jobs"], "readwrite", (tx) => void tx.objectStore("jobs").put({ ...job, savedAt: Date.now() }));
  } catch {
    /* no room: it just won't carry on */
  }
}

/** A written-down piece, saved as soon as it comes back. */
export async function savePiece(key: string, index: number, total: number, segments: Segment[], name: string): Promise<void> {
  const job = (await loadJob(key)) ?? { key, name, savedAt: Date.now(), total, pieces: {} };
  job.total = total;
  job.pieces[index] = segments;
  await saveJob(job);
}

/** Ten more seconds of a recording being made. */
export async function saveSound(key: string, index: number, part: Blob): Promise<void> {
  if (!canSave()) return;
  try {
    await run(["sound"], "readwrite", (tx) => void tx.objectStore("sound").put(part, `${key}|${String(index).padStart(6, "0")}`));
  } catch {
    /* no room: the recording is still in memory */
  }
}

/** A recording's sound, put back together (null if none was saved). */
export async function loadSound(key: string, mime: string): Promise<Blob | null> {
  if (!canSave()) return null;
  try {
    const parts =
      (await run<Blob[]>(["sound"], "readonly", (tx) => tx.objectStore("sound").getAll(IDBKeyRange.bound(`${key}|`, `${key}|~`)))) ?? [];
    return parts.length ? new Blob(parts, { type: mime }) : null;
  } catch {
    return null;
  }
}

/** Done with (made into a board) or thrown away. */
export async function dropJob(key: string): Promise<void> {
  if (!canSave()) return;
  try {
    await run(["jobs", "sound"], "readwrite", (tx) => {
      tx.objectStore("jobs").delete(key);
      tx.objectStore("sound").delete(IDBKeyRange.bound(`${key}|`, `${key}|~`));
    });
  } catch {
    /* it'll be overwritten */
  }
}

/** Recordings made here that weren't made into a board, newest first. */
export async function unfinishedRecordings(): Promise<LectureJob[]> {
  if (!canSave()) return [];
  try {
    const all =
      ((await run<LectureJob[]>(["jobs"], "readonly", (tx) => tx.objectStore("jobs").getAll())) as LectureJob[] | undefined) ?? [];
    return all.filter((j) => j.recording).sort((a, b) => b.savedAt - a.savedAt);
  } catch {
    return [];
  }
}

/** Pieces still to write down. */
export function piecesLeft(job: LectureJob | null, total: number): number[] {
  return Array.from({ length: total }, (_, i) => i).filter((i) => !job?.pieces[i]);
}

/** Every piece's words in order, once they're all in. */
export function allSegments(job: LectureJob): Segment[] {
  return Object.keys(job.pieces)
    .map(Number)
    .sort((a, b) => a - b)
    .flatMap((i) => job.pieces[i]);
}

/**
 * Run `work` on each item, `at` most at once. The first error stops new
 * ones starting; it's thrown once the ones going have finished.
 */
export async function pool<T>(items: readonly T[], at: number, work: (item: T) => Promise<void>, signal?: AbortSignal): Promise<void> {
  let next = 0;
  let failed: unknown = null;
  const lane = async () => {
    while (next < items.length && !failed && !signal?.aborted) {
      const item = items[next++];
      try {
        await work(item);
      } catch (err) {
        failed ??= err;
      }
    }
  };
  await Promise.all(Array.from({ length: Math.min(at, items.length) }, lane));
  if (failed) throw failed;
}

export class GiveUp extends Error {}

/**
 * Try `fn` up to `tries` times: after a dropped connection, a server error
 * or "too many requests" (waiting as long as it asks), it tries again.
 * A `GiveUp` (a problem trying again won't fix) isn't retried.
 */
export async function withRetries<T>(
  fn: () => Promise<T>,
  opts: { tries?: number; signal?: AbortSignal; wait?: (ms: number) => Promise<void> } = {},
): Promise<T> {
  const tries = opts.tries ?? 4;
  const wait = opts.wait ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
  for (let attempt = 1; ; attempt++) {
    try {
      return await fn();
    } catch (err) {
      if (err instanceof GiveUp || opts.signal?.aborted || attempt >= tries) throw err;
      const after = err instanceof RetryAfter ? err.ms : 1500 * 2 ** (attempt - 1);
      await wait(Math.min(30_000, after));
    }
  }
}

/** "Try again in this long" (a 429's Retry-After). */
export class RetryAfter extends Error {
  constructor(
    message: string,
    readonly ms: number,
  ) {
    super(message);
  }
}
