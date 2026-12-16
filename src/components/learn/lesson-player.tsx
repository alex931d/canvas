"use client";

import {
  ArrowLeft,
  ArrowRight,
  Award,
  Check,
  Lightbulb,
  MessageCircleQuestion,
  Send,
  Sparkles,
  X,
} from "lucide-react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import {
  Button,
  buttonClasses,
  Input,
  Textarea,
  toast,
} from "@/components/kit";
import { ChatMarkdown } from "@/components/editor/chat-markdown";
import { quizScore } from "@/lib/learn/score";
import { checkAnswer, readNumber } from "@/lib/learn/check";
import type { Lesson, LessonStep, Question } from "@/lib/learn/types";
import { runJavaScriptTests } from "@/lib/code/runner";
import type { TestRun } from "@/lib/code/tests";
import { cn } from "@/lib/utils";
import { LearnGraph } from "./learn-graph";

/*
 * A lesson, one step at a time: reading, worked examples revealed a line at
 * a time, a graph or physics lab to try, and practice that checks itself.
 * The AI gives hints, marks written answers, makes more practice and answers
 * questions about the lesson. Progress is saved as you go.
 */

// Code modules load CodeMirror, so only lessons that have code fetch it.
const codeLoading = () => <div className="h-40 w-full animate-pulse rounded-lg bg-[#1d1d21]" />;
const LearnCode = dynamic(() => import("./learn-code").then((m) => m.LearnCode), { ssr: false, loading: codeLoading });
const ProgramEditor = dynamic(() => import("./learn-code").then((m) => m.ProgramEditor), { ssr: false, loading: codeLoading });
const TestResults = dynamic(() => import("./learn-code").then((m) => m.TestResults), { ssr: false });

const LearnLab = dynamic(() => import("./learn-lab").then((m) => m.LearnLab), {
  ssr: false,
  loading: () => (
    <div className="aspect-[16/9] w-full animate-pulse rounded-lg border bg-muted" />
  ),
});

type Props = {
  course: { id: string; title: string };
  lesson: Lesson;
  position: { index: number; total: number };
  next: { id: string; title: string } | null;
  initial: { step: number; answers: Record<string, boolean>; done: boolean };
  /** A preview of a course they don't own: no saving beyond this lesson. */
  preview: boolean;
};

type Extra = {
  prompt: string;
  kind: "number" | "written";
  value?: number | null;
  answer: string;
};

async function ai<T>(body: object): Promise<T> {
  const res = await fetch("/api/learn/ai", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok)
    throw new Error(json.error ?? "The AI couldn't answer. Try again.");
  return json as T;
}

const STEP_LABEL: Record<LessonStep["kind"], string> = {
  read: "Read",
  example: "Example",
  graph: "Try it",
  lab: "Try it",
  code: "Code",
  practice: "Practice",
  quiz: "Quiz",
};

export function LessonPlayer({
  course,
  lesson,
  position,
  next,
  initial,
  preview,
}: Props) {
  const steps = lesson.steps;
  const [at, setAt] = useState(() =>
    Math.min(initial.done ? 0 : initial.step, steps.length - 1),
  );
  const [furthest, setFurthest] = useState(initial.step);
  const [answers, setAnswers] = useState<Record<string, boolean>>(
    initial.answers,
  );
  const [finished, setFinished] = useState(false);
  const [asking, setAsking] = useState(false);
  const step = steps[at];
  const score = quizScore(lesson, answers);
  const passed =
    !!score && score.total > 0 && score.right / score.total >= score.passMark;
  const quizAt = steps.findIndex((s) => s.kind === "quiz");
  const quizChecked =
    quizAt < 0 || Object.keys(answers).some((k) => k.startsWith(`${quizAt}.`));
  // A chapter test is done once passed; other lessons once finished.
  const done = (finished && (!lesson.test || passed)) || initial.done;

  // Save progress (a moment after it changes).
  const saved = useRef("");
  const [certificate, setCertificate] = useState<string | null>(null);
  const finishedCourse = certificate ? (
    <Link
      href={`/certificates/${certificate}`}
      className="mx-auto flex items-center gap-2 rounded-lg border border-green bg-muted px-4 py-3 font-semibold"
      data-testid="course-certificate-link"
    >
      <Award className="size-5 text-green" aria-hidden /> You finished {course.title}! See your certificate
    </Link>
  ) : null;
  useEffect(() => {
    const payload = JSON.stringify({
      course: course.id,
      lesson: lesson.id,
      step: furthest,
      answers,
      done,
    });
    if (payload === saved.current) return;
    const t = setTimeout(() => {
      saved.current = payload;
      void fetch("/api/learn/progress", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: payload,
      })
        .then((r) => (r.ok ? r.json() : null))
        // The last lesson done finishes the course: there's a certificate.
        .then((j: { certificate?: string | null } | null) => j?.certificate && setCertificate(j.certificate))
        .catch(() => {});
    }, 400);
    return () => clearTimeout(t);
  }, [course.id, lesson.id, furthest, answers, done]);

  const go = (i: number) => {
    const n = Math.max(0, Math.min(steps.length - 1, i));
    setAt(n);
    setFurthest((f) => Math.max(f, n));
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const practiceKeys = Object.keys(answers).filter(
    (k) => !k.startsWith(`${quizAt}.`),
  );
  const practiced = practiceKeys.length;
  const right = practiceKeys.filter((k) => answers[k]).length;

  if (finished && lesson.test && score)
    return (
      <div
        className="box grid gap-4 px-6 py-8 text-center"
        data-testid="test-done"
      >
        <p className="text-4xl" aria-hidden>
          {passed ? "🏅" : "📝"}
        </p>
        <h2 className="headline text-[30px]">
          {passed ? "Test passed" : "Not passed yet"}
        </h2>
        <p className="text-grey-500" data-testid="test-score">
          You got {score.right} of {score.total} (
          {Math.round((score.right / score.total) * 100)}%).{" "}
          {passed
            ? "That chapter is yours."
            : `You need ${Math.round(score.passMark * 100)}% to pass. Look back over the questions you missed, then try again.`}
        </p>
        {finishedCourse}
        <div className="flex flex-wrap justify-center gap-2">
          <Button
            variant="secondary"
            onClick={() => (setFinished(false), go(quizAt))}
            data-testid="test-review"
          >
            {passed ? "Review the test" : "Try the test again"}
          </Button>
          {passed && next ? (
            <Link
              href={`/learn/${course.id}/${next.id}`}
              className={buttonClasses({})}
              data-testid="lesson-next-lesson"
            >
              Next: {next.title} <ArrowRight />
            </Link>
          ) : (
            <Link href={`/learn/${course.id}`} className={buttonClasses({})}>
              Back to the course
            </Link>
          )}
        </div>
      </div>
    );

  if (finished)
    return (
      <div
        className="box grid gap-4 px-6 py-8 text-center"
        data-testid="lesson-done"
      >
        <p className="text-4xl" aria-hidden>
          🎉
        </p>
        <h2 className="headline text-[30px]">Lesson done</h2>
        <p className="text-grey-500">
          {lesson.goal}
          {practiced
            ? ` You got ${right} of ${practiced} practice questions right.`
            : ""}
          {score && quizChecked
            ? ` Quiz: ${score.right} of ${score.total}.`
            : ""}
        </p>
        {finishedCourse}
        <div className="flex flex-wrap justify-center gap-2">
          <Button
            variant="secondary"
            onClick={() => (setFinished(false), go(0))}
          >
            Go through it again
          </Button>
          {next ? (
            <Link
              href={`/learn/${course.id}/${next.id}`}
              className={buttonClasses({})}
              data-testid="lesson-next-lesson"
            >
              Next: {next.title} <ArrowRight />
            </Link>
          ) : (
            <Link href={`/learn/${course.id}`} className={buttonClasses({})}>
              Back to the course
            </Link>
          )}
        </div>
        {preview ? (
          <p className="text-sm text-grey-500">
            That was the free lesson.{" "}
            <Link href={`/learn/${course.id}`} className="underline">
              Buy the course
            </Link>{" "}
            to keep going.
          </p>
        ) : null}
      </div>
    );

  return (
    <div className="grid gap-6" data-testid="lesson-player">
      {/* Where you are: a segment per step. */}
      <nav aria-label="Steps" className="grid gap-2">
        <div className="flex items-center justify-between text-sm text-grey-500">
          <span data-testid="lesson-progress">
            Step {at + 1} of {steps.length} · {STEP_LABEL[step.kind]}
          </span>
          {lesson.test || step.kind === "quiz" ? (
            <span>On your own: no hints here</span>
          ) : (
            <button
              type="button"
              onClick={() => setAsking(true)}
              className="flex items-center gap-1.5 font-medium text-grey-900 hover:underline"
              data-testid="ask-open"
            >
              <MessageCircleQuestion className="size-4" /> Ask about this lesson
            </button>
          )}
        </div>
        <ol className="flex gap-1">
          {steps.map((s, i) => (
            <li key={i} className="flex-1">
              <button
                type="button"
                onClick={() => i <= furthest && go(i)}
                disabled={i > furthest}
                aria-label={`Step ${i + 1}: ${s.title}`}
                aria-current={i === at ? "step" : undefined}
                className={cn(
                  "block h-1.5 w-full rounded-full transition-colors",
                  i === at
                    ? "bg-grey-900"
                    : i <= furthest
                      ? "bg-green"
                      : "bg-muted",
                )}
              />
            </li>
          ))}
        </ol>
      </nav>

      <article className="box grid gap-5 px-5 py-6 sm:px-8" key={at}>
        <h2
          className="headline text-[26px] sm:text-[30px]"
          data-testid="lesson-step-title"
        >
          {step.title}
        </h2>
        <StepBody
          step={step}
          stepIndex={at}
          course={course}
          lesson={lesson}
          answers={answers}
          setAnswers={setAnswers}
        />
      </article>

      <div className="flex items-center justify-between gap-2">
        <Button
          variant="secondary"
          onClick={() => go(at - 1)}
          disabled={at === 0}
          data-testid="lesson-back"
        >
          <ArrowLeft /> Back
        </Button>
        {at < steps.length - 1 ? (
          <Button onClick={() => go(at + 1)} data-testid="lesson-next">
            Next <ArrowRight />
          </Button>
        ) : (
          <Button
            onClick={() => (setFurthest(steps.length - 1), setFinished(true))}
            disabled={step.kind === "quiz" && !quizChecked}
            title={
              step.kind === "quiz" && !quizChecked
                ? "Check your answers first"
                : undefined
            }
            data-testid="lesson-finish"
          >
            <Check /> {lesson.test ? "See my result" : "Finish lesson"}
          </Button>
        )}
      </div>
      <p className="text-center text-xs text-grey-500">
        Lesson {position.index + 1} of {position.total} in {course.title}
      </p>

      {asking ? (
        <AskPanel
          course={course.id}
          lesson={lesson.id}
          onClose={() => setAsking(false)}
        />
      ) : null}
    </div>
  );
}

function StepBody({
  step,
  stepIndex,
  course,
  lesson,
  answers,
  setAnswers,
}: {
  step: LessonStep;
  stepIndex: number;
  course: { id: string };
  lesson: Lesson;
  answers: Record<string, boolean>;
  setAnswers: (
    f: (a: Record<string, boolean>) => Record<string, boolean>,
  ) => void;
}) {
  switch (step.kind) {
    case "read":
      return (
        <div className="lesson-text">
          <ChatMarkdown text={step.body} />
        </div>
      );
    case "example":
      return <Example problem={step.problem} steps={step.steps} />;
    case "graph":
      return (
        <div className="grid gap-4">
          <div className="lesson-text">
            <ChatMarkdown text={step.body} />
          </div>
          <LearnGraph spec={step.graph} />
          {step.ask ? <TryThis text={step.ask} /> : null}
        </div>
      );
    case "lab":
      return (
        <div className="grid gap-4">
          <div className="lesson-text">
            <ChatMarkdown text={step.body} />
          </div>
          <LearnLab spec={step.lab} />
          {step.ask ? <TryThis text={step.ask} /> : null}
        </div>
      );
    case "code":
      return (
        <div className="grid gap-4">
          <div className="lesson-text">
            <ChatMarkdown text={step.body} />
          </div>
          <LearnCode title={step.title} source={step.code.source} />
          {step.ask ? <TryThis text={step.ask} /> : null}
        </div>
      );
    case "practice":
      return (
        <div className="grid gap-5">
          {step.questions.map((q, i) => (
            <QuestionCard
              key={i}
              q={q}
              id={`${stepIndex}.${i}`}
              n={i + 1}
              course={course.id}
              lesson={lesson.id}
              step={stepIndex}
              index={i}
              result={answers[`${stepIndex}.${i}`]}
              onResult={(ok) =>
                setAnswers((a) => ({
                  ...a,
                  [`${stepIndex}.${i}`]:
                    (a[`${stepIndex}.${i}`] ?? false) || ok,
                }))
              }
            />
          ))}
          <MorePractice course={course.id} lesson={lesson.id} />
        </div>
      );
    case "quiz":
      return (
        <Quiz
          questions={step.questions}
          passMark={step.passMark}
          stepIndex={stepIndex}
          course={course.id}
          lesson={lesson.id}
          answers={answers}
          onChecked={(results) =>
            setAnswers((a) => {
              const out = { ...a };
              results.forEach((ok, i) => (out[`${stepIndex}.${i}`] = ok));
              return out;
            })
          }
        />
      );
  }
}

/**
 * A quiz: answer everything, then check it all at once for a score. Written
 * answers are marked by the AI; there are no hints. Solutions show after.
 */
function Quiz({
  questions,
  passMark,
  stepIndex,
  course,
  lesson,
  answers,
  onChecked,
}: {
  questions: Question[];
  passMark?: number;
  stepIndex: number;
  course: string;
  lesson: string;
  answers: Record<string, boolean>;
  onChecked: (results: boolean[]) => void;
}) {
  const last = questions.map((_, i) => answers[`${stepIndex}.${i}`]);
  const fresh = () => questions.map((q) => (q.answer.type === "program" ? q.answer.starter : ""));
  const [values, setValues] = useState<string[]>(fresh);
  // Bumped to put the program editors back to their starting code.
  const [round, setRound] = useState(0);
  const [results, setResults] = useState<
    { ok: boolean; feedback?: string; run?: TestRun }[] | null
  >(null);
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState<Record<number, boolean>>({});
  const set = (i: number, v: string) =>
    setValues((vs) => vs.map((x, j) => (j === i ? v : x)));
  const blank = values.filter((v, i) => questions[i].answer.type !== "program" && !v.trim()).length;

  const checkAll = async () => {
    if (blank)
      return void toast.error(
        blank === 1
          ? "Answer the last question first."
          : `Answer all the questions first (${blank} left).`,
      );
    setBusy(true);
    try {
      const out = await Promise.all(
        questions.map(async (q, i) => {
          if (q.answer.type === "program") {
            const run = await runJavaScriptTests(values[i], q.answer.tests);
            return { ok: run.results.every((r) => r.ok), run };
          }
          if (q.answer.type === "written") {
            const m = await ai<{ correct: boolean; feedback: string }>({
              course,
              lesson,
              action: "mark",
              step: stepIndex,
              question: i,
              answer: values[i],
            });
            return { ok: m.correct, feedback: m.feedback };
          }
          const v = checkAnswer(
            q.answer,
            q.answer.type === "choice" ? Number(values[i]) : values[i],
          );
          return { ok: v.ok };
        }),
      );
      setResults(out);
      setOpen(Object.fromEntries(out.map((r, i) => [i, !r.ok])));
      onChecked(out.map((r) => r.ok));
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const right = results?.filter((r) => r.ok).length ?? 0;
  const lastRight = last.filter((x) => x === true).length;
  const hadTry = last.some((x) => x !== undefined);

  return (
    <div className="grid gap-5" data-testid="quiz">
      {results ? (
        <div
          className={cn(
            "rounded-lg px-4 py-3 font-semibold",
            passMark === undefined || right / questions.length >= passMark
              ? "bg-green/15 text-green"
              : "bg-red/10 text-red",
          )}
          role="status"
          data-testid="quiz-score"
        >
          {right} of {questions.length} right (
          {Math.round((right / questions.length) * 100)}%)
          {passMark !== undefined
            ? right / questions.length >= passMark
              ? ". Passed!"
              : `. You need ${Math.round(passMark * 100)}% to pass.`
            : "."}
        </div>
      ) : (
        <p className="text-sm text-grey-500">
          Answer every question, then check them all at once.
          {passMark !== undefined
            ? ` You need ${Math.round(passMark * 100)}% to pass.`
            : ""}
          {hadTry
            ? ` Last time: ${lastRight} of ${questions.length}.`
            : ""}
        </p>
      )}

      {questions.map((q, i) => {
        const tid = `quiz-${i}`;
        const r = results?.[i];
        return (
          <section
            key={i}
            className={cn(
              "grid gap-3 rounded-lg border px-4 py-4",
              r ? (r.ok ? "border-green" : "border-red") : "",
            )}
            data-testid={tid}
          >
            <div className="lesson-text flex gap-3">
              <span className="font-semibold">{i + 1}.</span>
              <div className="min-w-0 flex-1">
                <ChatMarkdown text={q.prompt} />
              </div>
            </div>
            {q.answer.type === "choice" ? (
              <div className="grid gap-2" role="radiogroup">
                {q.answer.choices.map((c, j) => (
                  <button
                    key={j}
                    type="button"
                    role="radio"
                    aria-checked={values[i] === String(j)}
                    disabled={!!results}
                    onClick={() => set(i, String(j))}
                    className={cn(
                      "lesson-text rounded-lg border px-3 py-2 text-left transition-colors",
                      values[i] === String(j)
                        ? "border-grey-900 bg-muted"
                        : "enabled:hover:bg-muted",
                    )}
                    data-testid={`${tid}-choice-${j}`}
                  >
                    <ChatMarkdown text={c} />
                  </button>
                ))}
              </div>
            ) : q.answer.type === "program" ? (
              <ProgramEditor
                starter={q.answer.starter}
                version={round}
                onChange={(c) => set(i, c)}
                testid={`${tid}-code`}
              />
            ) : q.answer.type === "written" ? (
              <Textarea
                value={values[i]}
                onChange={(e) => set(i, e.target.value)}
                readOnly={!!results}
                rows={3}
                placeholder="Write your answer. $…$ for math."
                data-testid={`${tid}-input`}
              />
            ) : (
              <div className="flex items-center gap-2">
                <Input
                  value={values[i]}
                  onChange={(e) => set(i, e.target.value)}
                  readOnly={!!results}
                  placeholder={
                    q.answer.type === "number"
                      ? "A number (7/2 and sqrt(2) work)"
                      : "An expression, like 2x + 1"
                  }
                  className="max-w-xs font-mono"
                  aria-label={`Answer ${i + 1}`}
                  data-testid={`${tid}-input`}
                />
                {q.answer.type === "number" && q.answer.unit ? (
                  <span className="text-sm text-grey-500">
                    {q.answer.unit}
                  </span>
                ) : null}
              </div>
            )}
            {r ? (
              <div className="flex flex-wrap items-center gap-2">
                <span
                  className={cn(
                    "text-sm font-medium",
                    r.ok ? "text-green" : "text-red",
                  )}
                  data-testid={`${tid}-verdict`}
                >
                  {r.ok ? "✓ Right" : "✗ Not right"}
                </span>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => setOpen((o) => ({ ...o, [i]: !o[i] }))}
                >
                  {open[i] ? "Hide the solution" : "Show the solution"}
                </Button>
              </div>
            ) : null}
            {r?.feedback ? (
              <div className="lesson-text rounded-lg bg-muted px-3 py-2 text-[15px]">
                <ChatMarkdown text={r.feedback} />
              </div>
            ) : null}
            {r?.run ? <TestResults run={r.run} testid={`${tid}-tests`} /> : null}
            {r && open[i] ? (
              <div
                className="lesson-text rounded-lg border px-3 py-2 text-[15px]"
                data-testid={`${tid}-solution`}
              >
                <p className="mb-1 font-semibold">Solution</p>
                <ChatMarkdown text={q.solution} />
              </div>
            ) : null}
          </section>
        );
      })}

      <div className="flex flex-wrap gap-2">
        {results ? (
          <Button
            variant="secondary"
            onClick={() => (
              setResults(null),
              setValues(fresh()),
              setRound((n) => n + 1),
              setOpen({})
            )}
            data-testid="quiz-retry"
          >
            Try again
          </Button>
        ) : (
          <Button
            onClick={checkAll}
            disabled={busy}
            data-testid="quiz-check"
          >
            <Check /> {busy ? "Checking…" : "Check my answers"}
          </Button>
        )}
      </div>
    </div>
  );
}

function TryThis({ text }: { text: string }) {
  return (
    <div className="lesson-text rounded-lg border-l-4 border-gold bg-muted px-4 py-3 text-[15px]">
      <p className="mb-1 font-semibold">Try this</p>
      <ChatMarkdown text={text} />
    </div>
  );
}

function Example({ problem, steps }: { problem: string; steps: string[] }) {
  const [shown, setShown] = useState(0);
  return (
    <div className="grid gap-4">
      <div className="lesson-text rounded-lg bg-muted px-4 py-3">
        <ChatMarkdown text={problem} />
      </div>
      <ol className="grid gap-3">
        {steps.slice(0, shown).map((s, i) => (
          <li key={i} className="lesson-text flex gap-3">
            <span className="mt-0.5 grid size-6 shrink-0 place-items-center rounded-full bg-grey-900 text-xs font-semibold text-white">
              {i + 1}
            </span>
            <div className="min-w-0 flex-1">
              <ChatMarkdown text={s} />
            </div>
          </li>
        ))}
      </ol>
      {shown < steps.length ? (
        <div className="flex gap-2">
          <Button
            variant="secondary"
            onClick={() => setShown((n) => n + 1)}
            data-testid="example-next"
          >
            {shown === 0 ? "Show the first step" : "Show the next step"}
          </Button>
          <Button variant="ghost" onClick={() => setShown(steps.length)}>
            Show it all
          </Button>
        </div>
      ) : null}
    </div>
  );
}

function QuestionCard({
  q,
  id,
  n,
  course,
  lesson,
  step,
  index,
  result,
  onResult,
}: {
  q: Question;
  id: string;
  n: number;
  course: string;
  lesson: string;
  step: number;
  index: number;
  result: boolean | undefined;
  onResult: (ok: boolean) => void;
}) {
  const [text, setText] = useState("");
  const [choice, setChoice] = useState<number | null>(null);
  const [program, setProgram] = useState(q.answer.type === "program" ? q.answer.starter : "");
  const [programVersion, setProgramVersion] = useState(0);
  const [run, setRun] = useState<TestRun | null>(null);
  const [verdict, setVerdict] = useState<{
    ok: boolean;
    message: string;
  } | null>(
    result === true ? { ok: true, message: "You got this one." } : null,
  );
  const [tries, setTries] = useState(0);
  const [solution, setSolution] = useState(false);
  const [hint, setHint] = useState<string | null>(null);
  const [busy, setBusy] = useState<"hint" | "mark" | null>(null);
  const tid = `q-${id.replace(".", "-")}`;

  const check = async () => {
    if (q.answer.type === "program") {
      setBusy("mark");
      const r = await runJavaScriptTests(program, q.answer.tests);
      setBusy(null);
      const ok = r.results.every((x) => x.ok);
      setRun(r);
      setVerdict({ ok, message: ok ? "Every test passes." : "Not every test passes yet." });
      setTries((t) => t + 1);
      onResult(ok);
      return;
    }
    if (q.answer.type === "written") {
      if (!text.trim()) return void toast.error("Write your answer first.");
      setBusy("mark");
      try {
        const m = await ai<{ correct: boolean; feedback: string }>({
          course,
          lesson,
          action: "mark",
          step,
          question: index,
          answer: text,
        });
        setVerdict({ ok: m.correct, message: m.feedback });
        onResult(m.correct);
      } catch (e) {
        toast.error((e as Error).message);
      } finally {
        setBusy(null);
      }
      return;
    }
    const v = checkAnswer(
      q.answer,
      q.answer.type === "choice" ? (choice ?? -1) : text,
    );
    if (q.answer.type === "choice" && choice === null)
      return void toast.error("Pick an answer.");
    setVerdict(v);
    setTries((t) => t + 1);
    onResult(v.ok);
  };

  const askHint = async () => {
    setBusy("hint");
    try {
      const r = await ai<{ text: string }>({
        course,
        lesson,
        action: "hint",
        step,
        question: index,
        attempt: (q.answer.type === "program" ? program : text) || undefined,
      });
      setHint(r.text);
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(null);
    }
  };

  return (
    <section
      className="grid gap-3 rounded-lg border px-4 py-4"
      data-testid={tid}
    >
      <div className="lesson-text flex gap-3">
        <span className="font-semibold">{n}.</span>
        <div className="min-w-0 flex-1">
          <ChatMarkdown text={q.prompt} />
        </div>
      </div>

      {q.answer.type === "choice" ? (
        <div className="grid gap-2" role="radiogroup">
          {q.answer.choices.map((c, i) => (
            <button
              key={i}
              type="button"
              role="radio"
              aria-checked={choice === i}
              onClick={() => (setChoice(i), setVerdict(null))}
              className={cn(
                "lesson-text rounded-lg border px-3 py-2 text-left transition-colors",
                choice === i ? "border-grey-900 bg-muted" : "hover:bg-muted",
              )}
              data-testid={`${tid}-choice-${i}`}
            >
              <ChatMarkdown text={c} />
            </button>
          ))}
        </div>
      ) : q.answer.type === "program" ? (
        <ProgramEditor
          starter={q.answer.starter}
          version={programVersion}
          onChange={(c) => (setProgram(c), setVerdict(null))}
          testid={`${tid}-code`}
        />
      ) : q.answer.type === "written" ? (
        <Textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          rows={4}
          placeholder="Write your answer and working. $…$ for math."
          data-testid={`${tid}-input`}
        />
      ) : (
        <div className="flex items-center gap-2">
          <Input
            value={text}
            onChange={(e) => (setText(e.target.value), setVerdict(null))}
            onKeyDown={(e) => e.key === "Enter" && check()}
            placeholder={
              q.answer.type === "number"
                ? "A number (7/2 and sqrt(2) work)"
                : "An expression, like 2x + 1"
            }
            className="max-w-xs font-mono"
            aria-label="Your answer"
            data-testid={`${tid}-input`}
          />
          {q.answer.type === "number" && q.answer.unit ? (
            <span className="text-sm text-grey-500">{q.answer.unit}</span>
          ) : null}
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <Button
          size="sm"
          onClick={check}
          disabled={busy !== null}
          data-testid={`${tid}-check`}
        >
          {q.answer.type === "program"
            ? busy === "mark"
              ? "Running…"
              : "Run the tests"
            : q.answer.type === "written"
              ? busy === "mark"
                ? "Marking…"
                : "Mark my answer"
              : "Check"}
        </Button>
        <Button
          size="sm"
          variant="ghost"
          onClick={askHint}
          disabled={busy !== null}
          data-testid={`${tid}-hint`}
        >
          <Lightbulb /> {busy === "hint" ? "Thinking…" : "Hint"}
        </Button>
        {(tries > 0 || verdict) && !solution ? (
          <Button
            size="sm"
            variant="ghost"
            onClick={() => setSolution(true)}
            data-testid={`${tid}-show-solution`}
          >
            Show the solution
          </Button>
        ) : null}
        {verdict ? (
          <span
            className={cn(
              "text-sm font-medium",
              verdict.ok ? "text-green" : "text-red",
            )}
            role="status"
            data-testid={`${tid}-verdict`}
          >
            {verdict.ok ? "✓ " : "✗ "}
            {q.answer.type === "written"
              ? verdict.ok
                ? "Right."
                : "Not yet."
              : verdict.message}
          </span>
        ) : null}
      </div>

      {q.answer.type === "program" ? (
        <>
          {run ? <TestResults run={run} testid={`${tid}-tests`} /> : null}
          <button
            type="button"
            className="justify-self-start text-sm text-grey-500 underline underline-offset-2 hover:text-grey-900"
            onClick={() => (setProgram(q.answer.type === "program" ? q.answer.starter : ""), setProgramVersion((v) => v + 1), setRun(null), setVerdict(null))}
          >
            Start this one again
          </button>
        </>
      ) : null}
      {q.answer.type === "written" && verdict ? (
        <div
          className="lesson-text rounded-lg bg-muted px-3 py-2 text-[15px]"
          data-testid={`${tid}-feedback`}
        >
          <ChatMarkdown text={verdict.message} />
        </div>
      ) : null}
      {hint ? (
        <div
          className="lesson-text rounded-lg border-l-4 border-gold bg-muted px-3 py-2 text-[15px]"
          data-testid={`${tid}-hint-text`}
        >
          <ChatMarkdown text={hint} />
        </div>
      ) : null}
      {solution ? (
        <div
          className="lesson-text rounded-lg border px-3 py-2 text-[15px]"
          data-testid={`${tid}-solution`}
        >
          <p className="mb-1 font-semibold">Solution</p>
          <ChatMarkdown text={q.solution} />
        </div>
      ) : null}
    </section>
  );
}

function MorePractice({ course, lesson }: { course: string; lesson: string }) {
  const [extras, setExtras] = useState<Extra[]>([]);
  const [busy, setBusy] = useState(false);
  const more = async () => {
    setBusy(true);
    try {
      const r = await ai<{ questions: Extra[] }>({
        course,
        lesson,
        action: "practice",
        avoid: extras.map((e) => e.prompt).slice(-12),
      });
      setExtras((e) => [...e, ...r.questions]);
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="grid gap-4">
      {extras.map((q, i) => (
        <ExtraCard key={i} q={q} n={i + 1} course={course} lesson={lesson} />
      ))}
      <div>
        <Button
          variant="secondary"
          onClick={more}
          disabled={busy}
          data-testid="more-practice"
        >
          <Sparkles />{" "}
          {busy
            ? "Writing questions…"
            : extras.length
              ? "Even more practice"
              : "More practice"}
        </Button>
        <p className="mt-1.5 text-xs text-grey-500">
          New questions like these, written by the AI.
        </p>
      </div>
    </div>
  );
}

function ExtraCard({
  q,
  n,
  course,
  lesson,
}: {
  q: Extra;
  n: number;
  course: string;
  lesson: string;
}) {
  const [text, setText] = useState("");
  const [verdict, setVerdict] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);
  const [solution, setSolution] = useState(false);
  const [busy, setBusy] = useState(false);
  const check = async () => {
    if (q.kind === "number" && typeof q.value === "number") {
      const v = readNumber(text);
      if (v === null)
        return setVerdict({ ok: false, message: "Type a number." });
      const tol = Math.max(0.01, Math.abs(q.value) * 0.01);
      return setVerdict(
        Math.abs(v - q.value) <= tol
          ? { ok: true, message: "Right." }
          : { ok: false, message: "Not quite." },
      );
    }
    if (!text.trim()) return void toast.error("Write your answer first.");
    setBusy(true);
    try {
      const m = await ai<{ correct: boolean; feedback: string }>({
        course,
        lesson,
        action: "mark-extra",
        prompt: q.prompt,
        model: q.answer,
        answer: text,
      });
      setVerdict({ ok: m.correct, message: m.feedback });
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <section
      className="grid gap-3 rounded-lg border border-dashed px-4 py-4"
      data-testid={`extra-${n}`}
    >
      <div className="lesson-text flex gap-3">
        <span className="font-semibold">
          <Sparkles className="inline size-3.5" /> {n}.
        </span>
        <div className="min-w-0 flex-1">
          <ChatMarkdown text={q.prompt} />
        </div>
      </div>
      {q.kind === "number" ? (
        <Input
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && check()}
          className="max-w-xs font-mono"
          aria-label="Your answer"
          data-testid={`extra-${n}-input`}
        />
      ) : (
        <Textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          rows={3}
          data-testid={`extra-${n}-input`}
        />
      )}
      <div className="flex flex-wrap items-center gap-2">
        <Button
          size="sm"
          onClick={check}
          disabled={busy}
          data-testid={`extra-${n}-check`}
        >
          {q.kind === "number" ? "Check" : busy ? "Marking…" : "Mark my answer"}
        </Button>
        {!solution ? (
          <Button size="sm" variant="ghost" onClick={() => setSolution(true)}>
            Show the solution
          </Button>
        ) : null}
        {verdict ? (
          <span
            className={cn(
              "text-sm font-medium",
              verdict.ok ? "text-green" : "text-red",
            )}
            data-testid={`extra-${n}-verdict`}
          >
            {verdict.ok ? "✓ Right." : "✗ Not yet."}
          </span>
        ) : null}
      </div>
      {verdict && q.kind === "written" ? (
        <div className="lesson-text rounded-lg bg-muted px-3 py-2 text-[15px]">
          <ChatMarkdown text={verdict.message} />
        </div>
      ) : null}
      {solution ? (
        <div className="lesson-text rounded-lg border px-3 py-2 text-[15px]">
          <ChatMarkdown text={q.answer} />
        </div>
      ) : null}
    </section>
  );
}

function AskPanel({
  course,
  lesson,
  onClose,
}: {
  course: string;
  lesson: string;
  onClose: () => void;
}) {
  const [turns, setTurns] = useState<
    { role: "user" | "assistant"; content: string }[]
  >([]);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => {
    // Braces matter: newer browsers return a promise from scrollIntoView, which React would take for a cleanup.
    end.current?.scrollIntoView({ block: "end" });
  }, [turns]);
  const send = async () => {
    const question = text.trim();
    if (!question || busy) return;
    setText("");
    setTurns((t) => [...t, { role: "user", content: question }]);
    setBusy(true);
    try {
      const r = await ai<{ text: string }>({
        course,
        lesson,
        action: "ask",
        question,
        history: turns.slice(-10),
      });
      setTurns((t) => [...t, { role: "assistant", content: r.text }]);
    } catch (e) {
      toast.error((e as Error).message);
      setTurns((t) => t.slice(0, -1));
      setText(question);
    } finally {
      setBusy(false);
    }
  };
  return (
    <aside
      className="fixed inset-x-3 bottom-3 z-40 flex max-h-[70dvh] flex-col overflow-hidden rounded-2xl border bg-card shadow-xl sm:inset-x-auto sm:right-5 sm:bottom-5 sm:w-[400px]"
      aria-label="Ask about this lesson"
      data-testid="ask-panel"
    >
      <div className="flex items-center justify-between border-b px-4 py-3">
        <p className="font-semibold">Ask about this lesson</p>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          className="rounded-md p-1 hover:bg-muted"
        >
          <X className="size-4" />
        </button>
      </div>
      <div className="grid flex-1 content-start gap-3 overflow-y-auto px-4 py-3 text-[15px]">
        {turns.length === 0 ? (
          <p className="text-sm text-grey-500">
            Ask anything about this lesson: why a step works, what a word means,
            or for another example.
          </p>
        ) : null}
        {turns.map((t, i) => (
          <div
            key={i}
            className={cn(
              "lesson-text rounded-xl px-3 py-2",
              t.role === "user"
                ? "ml-8 bg-grey-900 text-white"
                : "mr-4 bg-muted",
            )}
            data-testid={t.role === "assistant" ? "ask-answer" : undefined}
          >
            {t.role === "user" ? t.content : <ChatMarkdown text={t.content} />}
          </div>
        ))}
        {busy ? <p className="text-sm text-grey-500">Thinking…</p> : null}
        <div ref={end} />
      </div>
      <form
        className="flex gap-2 border-t px-3 py-3"
        onSubmit={(e) => {
          e.preventDefault();
          void send();
        }}
      >
        <Input
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Your question"
          aria-label="Your question"
          data-testid="ask-input"
        />
        <Button
          type="submit"
          size="icon-md"
          disabled={busy || !text.trim()}
          aria-label="Send"
          data-testid="ask-send"
        >
          <Send />
        </Button>
      </form>
    </aside>
  );
}
