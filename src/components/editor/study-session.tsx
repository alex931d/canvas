"use client";

import {
  Coffee,
  MessageSquare,
  Pause,
  Play,
  SkipForward,
  Square,
  Timer,
  Volume2,
  VolumeX,
} from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  Button,
  Input,
  Popover,
  PopoverContent,
  PopoverTrigger,
  toast,
} from "@/components/kit";
import type { SessionWire } from "@/lib/collab/notify";
import {
  clock,
  PRESETS,
  sessionAt,
  type SessionAction,
  type SessionNow,
} from "@/lib/collab/session";
import { cn } from "@/lib/utils";

const SOUND_KEY = "canvas-session-sound";

/** A soft two-note chime for the end of a phase (no sound file to load). */
function chime(up: boolean) {
  try {
    const ctx = new AudioContext();
    const notes = up ? [523.25, 783.99] : [783.99, 523.25];
    notes.forEach((f, i) => {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = "sine";
      o.frequency.value = f;
      const t = ctx.currentTime + i * 0.22;
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(0.18, t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.6);
      o.connect(g).connect(ctx.destination);
      o.start(t);
      o.stop(t + 0.65);
    });
    setTimeout(() => void ctx.close(), 1500);
  } catch {
    // No audio here: the toast still says it.
  }
}

/**
 * The study-together timer on a shared board: the same for everyone
 * looking (it comes and goes with the live stream), ticking here.
 */
export function useStudySession(drawingId: string, enabled: boolean) {
  const [session, setSession] = useState<SessionWire | null>(null);
  /** The server's clock minus this one, so everyone's timer agrees. */
  const skew = useRef(0);
  const [now, setNow] = useState<SessionNow | null>(null);

  useEffect(() => {
    if (!enabled) return;
    let alive = true;
    const t0 = Date.now();
    fetch(`/api/drawings/${drawingId}/session`)
      .then((r) => (r.ok ? r.json() : null))
      .then((j: { session: SessionWire | null; now: number } | null) => {
        if (!alive || !j) return;
        skew.current = j.now - (t0 + Date.now()) / 2;
        setSession(j.session);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [drawingId, enabled]);

  // Tick while it runs; tell everyone here when a phase ends.
  const last = useRef<{ phase: string; round: number } | null>(null);
  useEffect(() => {
    if (!session) {
      last.current = null;
      const t = setTimeout(() => setNow(null), 0);
      return () => clearTimeout(t);
    }
    const tick = () => {
      const at = sessionAt(session, Date.now() + skew.current);
      setNow(at);
      const prev = last.current;
      if (
        prev &&
        (prev.phase !== at.phase || prev.round !== at.round) &&
        !at.paused
      ) {
        let sound = true;
        try {
          sound = localStorage.getItem(SOUND_KEY) !== "off";
        } catch {}
        if (sound) chime(at.phase === "focus");
        toast.info(
          at.phase === "break"
            ? `Break: ${session.breakMinutes} minutes. Stretch, drink some water.`
            : `Round ${at.round}: back to it for ${session.focusMinutes} minutes.`,
          {
            id: "session-phase",
          },
        );
      }
      last.current = { phase: at.phase, round: at.round };
    };
    tick();
    const t = setInterval(tick, 250);
    return () => clearInterval(t);
  }, [session]);

  const act = useCallback(
    async (a: SessionAction) => {
      const t0 = Date.now();
      const res = await fetch(`/api/drawings/${drawingId}/session`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(a),
      }).catch(() => null);
      const j = await res?.json().catch(() => null);
      if (!res?.ok) {
        toast.error(j?.error ?? "Couldn't reach the server.");
        return;
      }
      skew.current = j.now - (t0 + Date.now()) / 2;
      last.current = null;
      setSession(j.session);
    },
    [drawingId],
  );

  /** A change from someone else, through the live stream. */
  const receive = useCallback((s: SessionWire | null) => {
    last.current = null;
    setSession(s);
  }, []);

  return { session, now, act, receive };
}

/**
 * The timer's button in the board's top bar: "Study together" to start
 * one, or the time left (for everyone on the board) once it runs.
 */
export function StudySessionButton({
  study,
  peopleHere,
  onOpenChat,
  className,
}: {
  study: ReturnType<typeof useStudySession>;
  peopleHere: number;
  onOpenChat: () => void;
  className?: string;
}) {
  const { session, now, act } = study;
  const [open, setOpen] = useState(false);
  const [focus, setFocus] = useState(25);
  const [rest, setRest] = useState(5);
  const [busy, setBusy] = useState(false);
  const [sound, setSound] = useState(() => {
    try {
      return localStorage.getItem(SOUND_KEY) !== "off";
    } catch {
      return true;
    }
  });
  const run = async (a: SessionAction) => {
    setBusy(true);
    await act(a);
    setBusy(false);
  };
  const live = !!session && !!now;
  const onBreak = live && now.phase === "break";

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          variant="light"
          className={cn(
            "h-10 gap-2 px-3 tabular-nums",
            onBreak && "bg-green/15",
            className,
          )}
          aria-label={
            live
              ? `Study timer: ${now.phase === "focus" ? "focus" : "break"}, ${clock(now.left)} left`
              : "Study together"
          }
          data-testid="session-button"
        >
          {onBreak ? <Coffee /> : <Timer />}
          {live ? (
            <span data-testid="session-pill">
              {clock(now.left)}
              {now.paused ? " ‖" : ""}
            </span>
          ) : (
            <span className="max-2xl:hidden">Study together</span>
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent
        align="end"
        className="w-80 p-4"
        data-testid="session-panel"
      >
        {live ? (
          <div className="grid gap-4">
            <div className="grid justify-items-center gap-1 text-center">
              <p
                className="text-sm font-semibold text-muted-foreground"
                data-testid="session-phase"
              >
                {now.phase === "focus"
                  ? `Focus, round ${now.round}`
                  : `Break after round ${now.round}`}
                {now.paused ? " (paused)" : ""}
              </p>
              <p
                className="font-mono text-5xl font-semibold tabular-nums"
                data-testid="session-clock"
              >
                {clock(now.left)}
              </p>
              <div
                className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-muted"
                aria-hidden
              >
                <div
                  className={cn(
                    "h-full rounded-full",
                    now.phase === "focus" ? "bg-grey-900" : "bg-green",
                  )}
                  style={{ width: `${(1 - now.left / now.length) * 100}%` }}
                />
              </div>
              <p className="text-xs text-muted-foreground">
                {session.focusMinutes} min focus, {session.breakMinutes} min
                break
                {session.startedByName
                  ? `, started by ${session.startedByName}`
                  : ""}
                . Everyone on this board sees the same timer.
              </p>
            </div>
            <div className="flex flex-wrap justify-center gap-2">
              {now.paused ? (
                <Button
                  size="sm"
                  onClick={() => void run({ action: "resume" })}
                  disabled={busy}
                  data-testid="session-resume"
                >
                  <Play /> Resume
                </Button>
              ) : (
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => void run({ action: "pause" })}
                  disabled={busy}
                  data-testid="session-pause"
                >
                  <Pause /> Pause
                </Button>
              )}
              <Button
                size="sm"
                variant="secondary"
                onClick={() => void run({ action: "skip" })}
                disabled={busy}
                data-testid="session-skip"
              >
                <SkipForward />{" "}
                {now.phase === "focus" ? "Break now" : "End break"}
              </Button>
              <Button
                size="sm"
                variant="ghost"
                onClick={() => void run({ action: "stop" })}
                disabled={busy}
                data-testid="session-stop"
              >
                <Square /> Stop
              </Button>
            </div>
          </div>
        ) : (
          <div className="grid gap-3">
            <div>
              <p className="font-semibold">Study together</p>
              <p className="text-sm text-muted-foreground">
                A shared timer: focus, then a short break, round after round.
                Everyone on this board sees it
                {peopleHere ? ` (${peopleHere} here now)` : ""}.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              {PRESETS.map((p) => (
                <Button
                  key={p.label}
                  size="sm"
                  variant={
                    focus === p.focus && rest === p.rest
                      ? "primary"
                      : "secondary"
                  }
                  onClick={() => (setFocus(p.focus), setRest(p.rest))}
                >
                  {p.label}
                </Button>
              ))}
            </div>
            <div className="flex items-center gap-2 text-sm">
              <label className="flex items-center gap-1.5">
                Focus
                <Input
                  type="number"
                  min={1}
                  max={180}
                  value={focus}
                  onChange={(e) =>
                    setFocus(
                      Math.max(1, Math.min(180, Number(e.target.value) || 1)),
                    )
                  }
                  fieldSize="sm"
                  className="w-16"
                  aria-label="Focus minutes"
                />
              </label>
              <label className="flex items-center gap-1.5">
                Break
                <Input
                  type="number"
                  min={1}
                  max={60}
                  value={rest}
                  onChange={(e) =>
                    setRest(
                      Math.max(1, Math.min(60, Number(e.target.value) || 1)),
                    )
                  }
                  fieldSize="sm"
                  className="w-16"
                  aria-label="Break minutes"
                />
              </label>
              <span className="text-muted-foreground">min</span>
            </div>
            <Button
              onClick={() =>
                void run({
                  action: "start",
                  focusMinutes: focus,
                  breakMinutes: rest,
                })
              }
              disabled={busy}
              data-testid="session-start"
            >
              <Play /> Start the timer
            </Button>
          </div>
        )}
        <div className="mt-4 flex items-center justify-between border-t pt-3">
          <Button
            size="sm"
            variant="ghost"
            onClick={() => (setOpen(false), onOpenChat())}
            data-testid="session-chat"
          >
            <MessageSquare /> Chat
          </Button>
          <Button
            size="sm"
            variant="ghost"
            onClick={() => {
              const on = !sound;
              setSound(on);
              try {
                localStorage.setItem(SOUND_KEY, on ? "on" : "off");
              } catch {}
            }}
            aria-pressed={sound}
            aria-label={
              sound
                ? "Chime at the end of each phase: on"
                : "Chime at the end of each phase: off"
            }
          >
            {sound ? <Volume2 /> : <VolumeX />}{" "}
            {sound ? "Chime on" : "Chime off"}
          </Button>
        </div>
      </PopoverContent>
    </Popover>
  );
}
