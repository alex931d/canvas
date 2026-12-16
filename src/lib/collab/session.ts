/*
 * A study-together session's timer: focus for a while, then a break, round
 * after round, the same for everyone on the board. The server stores only
 * where the timer was last set (the phase, its round, and when it ends, or
 * how long was left when paused); every browser works out the present from
 * that, so the rounds roll on without anyone saving anything.
 */

export type SessionPhase = "focus" | "break";

/** The timer as stored and sent: an anchor to count from. */
export type SessionState = {
  focusMinutes: number;
  breakMinutes: number;
  round: number;
  phase: SessionPhase;
  /** When the phase ends (ms since 1970); null while paused. */
  endsAt: number | null;
  /** Time left when paused, in ms. */
  pausedLeft: number | null;
  /** Who started it, to show. */
  startedBy: string | null;
};

/** What the timer shows at a moment. */
export type SessionNow = {
  phase: SessionPhase;
  round: number;
  /** Time left in this phase, in ms. */
  left: number;
  /** How long this phase is, in ms. */
  length: number;
  paused: boolean;
};

export const PRESETS = [
  { focus: 25, rest: 5, label: "25 / 5" },
  { focus: 50, rest: 10, label: "50 / 10" },
  { focus: 15, rest: 3, label: "15 / 3" },
] as const;

export const MIN = 60_000;
const lengthOf = (
  s: Pick<SessionState, "focusMinutes" | "breakMinutes">,
  phase: SessionPhase,
) => (phase === "focus" ? s.focusMinutes : s.breakMinutes) * MIN;
const next = (
  phase: SessionPhase,
  round: number,
): { phase: SessionPhase; round: number } =>
  phase === "focus"
    ? { phase: "break", round }
    : { phase: "focus", round: round + 1 };

/** Where the timer is at `now`: past phases rolled on (a break follows a focus, then the next round). */
export function sessionAt(s: SessionState, now: number): SessionNow {
  if (s.endsAt === null) {
    const length = lengthOf(s, s.phase);
    return {
      phase: s.phase,
      round: s.round,
      left: Math.max(0, Math.min(length, s.pausedLeft ?? length)),
      length,
      paused: true,
    };
  }
  let { phase, round } = s;
  let ends = s.endsAt;
  // A whole cycle at a time first, so a timer left for days doesn't loop for ever.
  const cycle = (s.focusMinutes + s.breakMinutes) * MIN;
  if (cycle > 0 && now - ends > cycle) {
    const skipped = Math.floor((now - ends) / cycle);
    ends += skipped * cycle;
    round += skipped;
  }
  while (now >= ends) {
    ({ phase, round } = next(phase, round));
    ends += lengthOf(s, phase);
  }
  return {
    phase,
    round,
    left: ends - now,
    length: lengthOf(s, phase),
    paused: false,
  };
}

export type SessionAction =
  | { action: "start"; focusMinutes: number; breakMinutes: number }
  | { action: "pause" }
  | { action: "resume" }
  | { action: "skip" }
  | { action: "stop" };

/** The new anchor after someone presses a button (null: the session is over). */
export function applySession(
  s: SessionState | null,
  a: SessionAction,
  now: number,
  by: string | null,
): SessionState | null {
  if (a.action === "stop") return null;
  if (a.action === "start") {
    return {
      focusMinutes: a.focusMinutes,
      breakMinutes: a.breakMinutes,
      round: 1,
      phase: "focus",
      endsAt: now + a.focusMinutes * MIN,
      pausedLeft: null,
      startedBy: by,
    };
  }
  if (!s) return null;
  const at = sessionAt(s, now);
  switch (a.action) {
    case "pause":
      return at.paused
        ? s
        : {
            ...s,
            phase: at.phase,
            round: at.round,
            endsAt: null,
            pausedLeft: at.left,
          };
    case "resume":
      return at.paused ? { ...s, endsAt: now + at.left, pausedLeft: null } : s;
    case "skip": {
      const n = next(at.phase, at.round);
      const length = lengthOf(s, n.phase);
      return {
        ...s,
        ...n,
        endsAt: at.paused ? null : now + length,
        pausedLeft: at.paused ? length : null,
      };
    }
  }
}

/** "24:59", or "1:05:00" past an hour. */
export function clock(ms: number) {
  const total = Math.ceil(ms / 1000);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const sec = total % 60;
  const mm = h ? String(m).padStart(2, "0") : String(m);
  return `${h ? `${h}:` : ""}${mm}:${String(sec).padStart(2, "0")}`;
}
