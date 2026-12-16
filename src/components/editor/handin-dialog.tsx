"use client";

import {
  Check,
  ExternalLink,
  GraduationCap,
  Link2,
  LoaderCircle,
  Plus,
  Send,
  Trash2,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import {
  Button,
  Dialog,
  DialogContent,
  Input,
  Select,
  Textarea,
  toast,
  ToggleGroup,
  ToggleGroupItem,
} from "@/components/kit";
import {
  exportFile,
  exportPages,
  framesInOrder,
  type ExportWhat,
} from "@/lib/canvas/export";
import type { Paper } from "@/lib/canvas/pdf";
import type { RenderEnv } from "@/lib/canvas/render";
import type { CanvasElement } from "@/lib/canvas/schema";
import type { LmsAssignment, LmsCourse, LmsProvider } from "@/lib/lms/types";
import { cn } from "@/lib/utils";

type Connection = {
  id: string;
  provider: LmsProvider;
  baseUrl: string;
  accountName: string;
};
type Handin = {
  provider: string;
  courseName: string;
  assignmentName: string;
  url: string;
  createdAt: string;
};
/** Where it goes: a connected platform, Google Classroom, or the form to connect one. */
type Target =
  | { kind: "connection"; id: string }
  | { kind: "classroom" }
  | { kind: "connect" };

const PROVIDER = {
  canvas: "Canvas",
  moodle: "Moodle",
  classroom: "Google Classroom",
} as Record<string, string>;
const paperFor = (): Paper =>
  /^en-(US|CA)$/.test(globalThis.navigator?.language ?? "") ? "letter" : "a4";
const host = (u: string) => u.replace(/^https?:\/\//, "");
const due = (iso: string | null) =>
  iso
    ? `due ${new Date(iso).toLocaleDateString(undefined, { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })}`
    : "no due date";

async function json<T>(res: Response): Promise<T> {
  const j = await res.json().catch(() => ({}));
  if (!res.ok)
    throw new Error(
      (j as { error?: string }).error ??
        `Something went wrong (${res.status}).`,
    );
  return j as T;
}

/**
 * Hand the board in: as a PDF, straight to an assignment on Canvas or
 * Moodle, or to Google Classroom through Google's own share window.
 */
export function HandinDialog(props: {
  open: boolean;
  onClose: () => void;
  /** The board on the server, if it's there (a board kept in the browser can be handed in too, just not remembered). */
  drawingId: string | null;
  elements: readonly CanvasElement[];
  background: string;
  selected: readonly string[];
  env: RenderEnv;
  title: string;
  fileName: string;
}) {
  return (
    <Dialog open={props.open} onOpenChange={(o) => !o && props.onClose()}>
      <DialogContent
        size="xl"
        title="Hand in"
        description="Send this board to your teacher as a PDF: to an assignment on Canvas or Moodle, or through Google Classroom."
      >
        {props.open ? <Form {...props} /> : null}
      </DialogContent>
    </Dialog>
  );
}

function Form({
  drawingId,
  elements,
  background,
  selected,
  env,
  title,
  fileName,
  onClose,
}: Parameters<typeof HandinDialog>[0]) {
  const frames = useMemo(() => framesInOrder(elements), [elements]);
  const [what, setWhat] = useState<ExportWhat["kind"]>(
    selected.length ? "selection" : frames.length > 1 ? "frames" : "board",
  );
  const pages = useMemo(
    () => exportPages(elements, { kind: what } as ExportWhat, selected),
    [elements, what, selected],
  );
  const [connections, setConnections] = useState<Connection[] | null>(null);
  const [target, setTarget] = useState<Target | null>(null);
  const [history, setHistory] = useState<Handin[]>([]);
  const [done, setDone] = useState<{ text: string; url: string } | null>(null);

  useEffect(() => {
    let alive = true;
    fetch("/api/lms/connections")
      .then((r) => json<{ connections: Connection[] }>(r))
      .then((j) => {
        if (!alive) return;
        setConnections(j.connections);
        setTarget(
          j.connections[0]
            ? { kind: "connection", id: j.connections[0].id }
            : { kind: "connect" },
        );
      })
      .catch(
        () => alive && (setConnections([]), setTarget({ kind: "connect" })),
      );
    if (drawingId)
      fetch(`/api/drawings/${drawingId}/handins`)
        .then((r) => json<{ handins: Handin[] }>(r))
        .then((j) => alive && setHistory(j.handins))
        .catch(() => {});
    return () => {
      alive = false;
    };
  }, [drawingId]);

  /** The PDF to hand in. */
  const pdf = async () => {
    const blob = await exportFile({
      pages,
      format: "pdf",
      background,
      bg: "white",
      paper: paperFor(),
      env,
      title,
    });
    return new File([blob], `${fileName}.pdf`, { type: "application/pdf" });
  };

  if (done)
    return (
      <div
        className="grid justify-items-center gap-3 py-6 text-center"
        data-testid="handin-done"
      >
        <span className="grid size-12 place-items-center rounded-full bg-green/15 text-green">
          <Check className="size-6" />
        </span>
        <p className="text-lg font-semibold">{done.text}</p>
        <div className="flex gap-2">
          <Button variant="secondary" asChild>
            <a href={done.url} target="_blank" rel="noreferrer">
              <ExternalLink /> Open it there
            </a>
          </Button>
          <Button onClick={onClose}>Done</Button>
        </div>
      </div>
    );

  return (
    <div className="grid gap-5" data-testid="handin-dialog">
      <div className="flex flex-wrap items-center gap-3 text-sm">
        <span className="font-semibold">What</span>
        <ToggleGroup
          value={what}
          onValueChange={(v) => v && setWhat(v as ExportWhat["kind"])}
          aria-label="What to hand in"
        >
          <ToggleGroupItem value="board">Whole board</ToggleGroupItem>
          {frames.length > 1 ? (
            <ToggleGroupItem value="frames">
              All {frames.length} frames
            </ToggleGroupItem>
          ) : null}
          {selected.length ? (
            <ToggleGroupItem value="selection">
              What&apos;s selected
            </ToggleGroupItem>
          ) : null}
        </ToggleGroup>
        <span className="text-muted-foreground">
          A PDF, {pages.length} page{pages.length === 1 ? "" : "s"}.
        </span>
      </div>

      <div className="grid gap-4 sm:grid-cols-[200px_minmax(0,1fr)]">
        <nav
          aria-label="Where to"
          className="grid content-start gap-1.5"
          data-testid="handin-targets"
        >
          {connections === null ? (
            <LoaderCircle className="size-5 animate-spin text-muted-foreground" />
          ) : null}
          {connections?.map((c) => (
            <TargetButton
              key={c.id}
              on={target?.kind === "connection" && target.id === c.id}
              onClick={() => setTarget({ kind: "connection", id: c.id })}
              testid={`handin-to-${c.provider}`}
            >
              <span className="font-semibold">{PROVIDER[c.provider]}</span>
              <span className="truncate text-xs text-muted-foreground">
                {host(c.baseUrl)}
              </span>
            </TargetButton>
          ))}
          <TargetButton
            on={target?.kind === "classroom"}
            onClick={() => setTarget({ kind: "classroom" })}
            testid="handin-to-classroom"
          >
            <span className="font-semibold">Google Classroom</span>
            <span className="text-xs text-muted-foreground">
              Through Google&apos;s share window
            </span>
          </TargetButton>
          <TargetButton
            on={target?.kind === "connect"}
            onClick={() => setTarget({ kind: "connect" })}
            testid="handin-connect"
          >
            <span className="flex items-center gap-1.5 font-semibold">
              <Plus className="size-4" /> Connect Canvas or Moodle
            </span>
          </TargetButton>
        </nav>

        <div className="min-h-64 rounded-xl border p-4">
          {target?.kind === "connection" ? (
            <ToAssignment
              key={target.id}
              connection={connections!.find((c) => c.id === target.id)!}
              drawingId={drawingId}
              disabled={!pages.length}
              pdf={pdf}
              onDone={setDone}
              onRemoved={(id) => {
                const rest = connections!.filter((c) => c.id !== id);
                setConnections(rest);
                setTarget(
                  rest[0]
                    ? { kind: "connection", id: rest[0].id }
                    : { kind: "connect" },
                );
              }}
            />
          ) : target?.kind === "classroom" ? (
            <ToClassroom
              drawingId={drawingId}
              title={title}
              disabled={!pages.length}
              pdf={pdf}
            />
          ) : target?.kind === "connect" ? (
            <Connect
              onConnected={(c) => {
                setConnections((cs) => [
                  c,
                  ...(cs ?? []).filter((x) => x.id !== c.id),
                ]);
                setTarget({ kind: "connection", id: c.id });
              }}
            />
          ) : null}
        </div>
      </div>

      {history.length ? (
        <section aria-labelledby="handed-in" className="grid gap-1.5 text-sm">
          <h3 id="handed-in" className="font-semibold">
            Handed in from this board
          </h3>
          <ul className="grid gap-1" data-testid="handin-history">
            {history.map((h, i) => (
              <li
                key={i}
                className="flex flex-wrap items-center gap-x-2 text-muted-foreground"
              >
                <span className="font-medium text-foreground">
                  {h.assignmentName}
                </span>
                <span>
                  {h.courseName} on {PROVIDER[h.provider] ?? h.provider},{" "}
                  {new Date(h.createdAt).toLocaleDateString()}
                </span>
                <a
                  href={h.url}
                  target="_blank"
                  rel="noreferrer"
                  className="underline underline-offset-4"
                >
                  open
                </a>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}

function TargetButton({
  on,
  onClick,
  children,
  testid,
}: {
  on: boolean;
  onClick: () => void;
  children: React.ReactNode;
  testid: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={on}
      data-testid={testid}
      className={cn(
        "grid rounded-lg border px-3 py-2 text-left text-sm transition-colors hover:border-grey-900",
        on && "border-grey-900 bg-muted",
      )}
    >
      {children}
    </button>
  );
}

/** Canvas or Moodle: pick a course and an assignment, hand it in. */
function ToAssignment({
  connection,
  drawingId,
  disabled,
  pdf,
  onDone,
  onRemoved,
}: {
  connection: Connection;
  drawingId: string | null;
  disabled: boolean;
  pdf: () => Promise<File>;
  onDone: (d: { text: string; url: string }) => void;
  onRemoved: (id: string) => void;
}) {
  const [courses, setCourses] = useState<LmsCourse[] | null>(null);
  const [courseId, setCourseId] = useState("");
  const [assignments, setAssignments] = useState<LmsAssignment[] | null>(null);
  const [assignmentId, setAssignmentId] = useState("");
  const [comment, setComment] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const base = `/api/lms/connections/${connection.id}`;

  useEffect(() => {
    let alive = true;
    fetch(`${base}/courses`)
      .then((r) => json<{ courses: LmsCourse[] }>(r))
      .then((j) => alive && setCourses(j.courses))
      .catch((e) => alive && setError(e.message));
    return () => {
      alive = false;
    };
  }, [base]);

  const pickCourse = (id: string) => {
    setCourseId(id);
    setAssignments(null);
    setAssignmentId("");
    if (!id) return;
    fetch(`${base}/courses/${encodeURIComponent(id)}/assignments`)
      .then((r) => json<{ assignments: LmsAssignment[] }>(r))
      .then((j) => setAssignments(j.assignments))
      .catch((e) => setError(e.message));
  };

  const handIn = async () => {
    setBusy(true);
    setError(null);
    try {
      const a = assignments!.find((x) => x.id === assignmentId)!;
      const c = courses!.find((x) => x.id === courseId)!;
      const form = new FormData();
      form.append("file", await pdf());
      form.append("courseId", courseId);
      form.append("assignmentId", assignmentId);
      form.append("courseName", c.name);
      form.append("assignmentName", a.name);
      form.append("comment", comment);
      if (drawingId) form.append("drawingId", drawingId);
      const j = await json<{ url: string }>(
        await fetch(`${base}/submit`, { method: "POST", body: form }),
      );
      onDone({ text: `Handed in to “${a.name}” in ${c.name}.`, url: j.url });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't hand it in.");
    } finally {
      setBusy(false);
    }
  };

  const chosen = assignments?.find((a) => a.id === assignmentId);
  return (
    <div className="grid gap-3 text-sm">
      <p className="flex flex-wrap items-center gap-2 text-muted-foreground">
        Signed in to {PROVIDER[connection.provider]} at{" "}
        {host(connection.baseUrl)} as {connection.accountName}.
        <button
          type="button"
          className="ml-auto flex items-center gap-1 underline-offset-4 hover:underline"
          onClick={async () => {
            await fetch(`/api/lms/connections/${connection.id}`, {
              method: "DELETE",
            });
            onRemoved(connection.id);
          }}
          data-testid="handin-disconnect"
        >
          <Trash2 className="size-3.5" /> Disconnect
        </button>
      </p>
      {courses === null && !error ? (
        <LoaderCircle
          className="size-5 animate-spin text-muted-foreground"
          aria-label="Loading courses"
        />
      ) : null}
      {courses ? (
        <label className="grid gap-1">
          <span className="font-semibold">Course</span>
          <Select
            fieldSize="sm"
            value={courseId}
            onChange={(e) => pickCourse(e.target.value)}
            data-testid="handin-course"
          >
            <option value="">Choose a course…</option>
            {courses.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </Select>
        </label>
      ) : null}
      {courseId && assignments === null && !error ? (
        <LoaderCircle
          className="size-5 animate-spin text-muted-foreground"
          aria-label="Loading assignments"
        />
      ) : null}
      {assignments ? (
        assignments.length ? (
          <fieldset className="grid gap-1.5">
            <legend className="mb-1 font-semibold">Assignment</legend>
            <div
              className="grid max-h-52 gap-1.5 overflow-y-auto"
              data-testid="handin-assignments"
            >
              {assignments.map((a) => (
                <label
                  key={a.id}
                  className={cn(
                    "flex items-start gap-2 rounded-lg border px-3 py-2",
                    !a.takesFiles && "opacity-50",
                    assignmentId === a.id && "border-grey-900 bg-muted",
                  )}
                >
                  <input
                    type="radio"
                    name="assignment"
                    value={a.id}
                    disabled={!a.takesFiles}
                    checked={assignmentId === a.id}
                    onChange={() => setAssignmentId(a.id)}
                    className="mt-1"
                  />
                  <span className="grid">
                    <span className="font-medium">{a.name}</span>
                    <span className="text-xs text-muted-foreground">
                      {a.takesFiles ? due(a.dueAt) : "doesn't take files"}
                      {a.submitted
                        ? ", already handed in (this replaces it)"
                        : ""}
                    </span>
                  </span>
                </label>
              ))}
            </div>
          </fieldset>
        ) : (
          <p className="text-muted-foreground">
            No assignments to hand in to in this course.
          </p>
        )
      ) : null}
      {chosen && connection.provider === "canvas" ? (
        <Textarea
          value={comment}
          onChange={(e) => setComment(e.target.value)}
          maxLength={1000}
          placeholder="A comment for your teacher (optional)"
          className="min-h-14"
          aria-label="Comment"
        />
      ) : null}
      {error ? (
        <p className="text-destructive" role="alert" data-testid="handin-error">
          {error}
        </p>
      ) : null}
      <Button
        className="justify-self-start"
        onClick={() => void handIn()}
        disabled={!chosen || busy || disabled}
        data-testid="handin-submit"
      >
        {busy ? <LoaderCircle className="animate-spin" /> : <Send />} Hand in
        {chosen ? ` to “${chosen.name}”` : ""}
      </Button>
    </div>
  );
}

/** Google Classroom: a private link to the PDF, through Google's share window. */
function ToClassroom({
  drawingId,
  title,
  disabled,
  pdf,
}: {
  drawingId: string | null;
  title: string;
  disabled: boolean;
  pdf: () => Promise<File>;
}) {
  const [busy, setBusy] = useState(false);
  const [link, setLink] = useState<{ id: string; url: string } | null>(null);
  const share = async () => {
    // Opened now, while it's a click (pop-up blockers), and pointed at Google once the link is ready.
    const win = window.open(
      "about:blank",
      "classroom-share",
      "width=640,height=720",
    );
    setBusy(true);
    try {
      const form = new FormData();
      form.append("file", await pdf());
      form.append("to", "classroom");
      if (drawingId) form.append("drawingId", drawingId);
      const j = await json<{ id: string; url: string }>(
        await fetch("/api/lms/handin", { method: "POST", body: form }),
      );
      setLink(j);
      const to = `https://classroom.google.com/share?url=${encodeURIComponent(j.url)}&title=${encodeURIComponent(title)}`;
      if (win) win.location.href = to;
      else window.open(to, "_blank");
    } catch (e) {
      win?.close();
      toast.error(e instanceof Error ? e.message : "Couldn't make the link.");
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="grid gap-3 text-sm" data-testid="handin-classroom">
      <p>
        Google Classroom lets other apps hand work in through its own window:
        you pick the class and the assignment there, it attaches your PDF as a
        link, and you press <strong>Turn in</strong>.
      </p>
      <p className="text-muted-foreground">
        The link is private: only people you give it to (your teacher, through
        Classroom) can open it. You can delete it here.
      </p>
      <Button
        className="justify-self-start"
        onClick={() => void share()}
        disabled={busy || disabled}
        data-testid="handin-classroom-share"
      >
        {busy ? <LoaderCircle className="animate-spin" /> : <GraduationCap />}{" "}
        Share to Classroom
      </Button>
      {link ? (
        <div
          className="grid gap-2 rounded-lg bg-muted p-3"
          data-testid="handin-link"
        >
          <span className="flex items-center gap-1.5 font-semibold">
            <Link2 className="size-4" /> Your PDF&apos;s link
          </span>
          <Input
            readOnly
            value={link.url}
            fieldSize="sm"
            className="font-mono text-xs"
            onFocus={(e) => e.currentTarget.select()}
            aria-label="Link to the PDF"
          />
          <Button
            size="sm"
            variant="ghost"
            className="justify-self-start"
            onClick={async () => {
              await fetch(`/api/lms/handin/${link.id}`, { method: "DELETE" });
              setLink(null);
              toast.success("Deleted. The link no longer works.");
            }}
            data-testid="handin-link-delete"
          >
            <Trash2 /> Delete the link
          </Button>
        </div>
      ) : null}
    </div>
  );
}

/** Connect Canvas or Moodle with the school's address and your own access token. */
function Connect({ onConnected }: { onConnected: (c: Connection) => void }) {
  const [provider, setProvider] = useState<LmsProvider>("canvas");
  const [baseUrl, setBaseUrl] = useState("");
  const [token, setToken] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const connect = async () => {
    setBusy(true);
    setError(null);
    try {
      const j = await json<{ connection: Connection }>(
        await fetch("/api/lms/connections", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ provider, baseUrl, token }),
        }),
      );
      setToken("");
      toast.success(
        `Connected to ${PROVIDER[provider]} as ${j.connection.accountName}.`,
      );
      onConnected(j.connection);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't connect.");
    } finally {
      setBusy(false);
    }
  };
  return (
    <form
      className="grid gap-3 text-sm"
      onSubmit={(e) => {
        e.preventDefault();
        void connect();
      }}
      data-testid="handin-connect-form"
    >
      <ToggleGroup
        value={provider}
        onValueChange={(v) => v && setProvider(v as LmsProvider)}
        aria-label="Platform"
      >
        <ToggleGroupItem value="canvas" data-testid="connect-canvas">
          Canvas
        </ToggleGroupItem>
        <ToggleGroupItem value="moodle" data-testid="connect-moodle">
          Moodle
        </ToggleGroupItem>
      </ToggleGroup>
      <label className="grid gap-1">
        <span className="font-semibold">
          Your school&apos;s {PROVIDER[provider]} address
        </span>
        <Input
          value={baseUrl}
          onChange={(e) => setBaseUrl(e.target.value)}
          placeholder={
            provider === "canvas"
              ? "https://school.instructure.com"
              : "https://moodle.school.edu"
          }
          fieldSize="sm"
          inputMode="url"
          autoComplete="url"
          data-testid="connect-url"
        />
      </label>
      <label className="grid gap-1">
        <span className="font-semibold">
          {provider === "canvas" ? "Access token" : "Security key"}
        </span>
        <Input
          value={token}
          onChange={(e) => setToken(e.target.value)}
          type="password"
          autoComplete="off"
          fieldSize="sm"
          data-testid="connect-token"
        />
        <span className="text-xs text-muted-foreground">
          {provider === "canvas"
            ? "In Canvas: Account, Settings, then New access token. Give it a purpose (Studiables) and copy the token. Some schools turn tokens off; if there's no button, ask your school."
            : "In Moodle: your name, Preferences, Security keys, then copy the key for “Moodle mobile web service”. If it isn't there, open the Moodle app once, or ask your school."}{" "}
          It&apos;s kept encrypted and only used to hand in what you choose.
          Disconnect any time.
        </span>
      </label>
      {error ? (
        <p
          className="text-destructive"
          role="alert"
          data-testid="connect-error"
        >
          {error}
        </p>
      ) : null}
      <Button
        type="submit"
        className="justify-self-start"
        disabled={busy || !baseUrl.trim() || token.trim().length < 8}
        data-testid="connect-go"
      >
        {busy ? <LoaderCircle className="animate-spin" /> : null} Connect
      </Button>
    </form>
  );
}
