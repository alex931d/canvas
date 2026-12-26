// A stand-in for an OpenAI-compatible vision API, for tests.
// Start: node e2e/mock-ai.mjs   then run the app with AI_BASE_URL=http://localhost:4010/v1
// It records the last request to /tmp/mock-ai-last.json and answers with a fixed verdict.
import { createServer } from "node:http";
import { appendFileSync, writeFileSync } from "node:fs";

const PORT = Number(process.env.MOCK_AI_PORT ?? 4010);

const verdict = {
  transcription: "2x + 3 = 11 \\\\ 2x = 14 \\\\ x = 7",
  verdict: "incorrect",
  summary: "Line 2 adds 3 instead of subtracting it: 11 − 3 = 8, so 2x = 8 and x = 4.",
  steps: [
    { latex: "2x + 3 = 11", status: "correct", note: null },
    { latex: "2x = 14", status: "incorrect", note: "Subtract 3 from both sides: 2x = 8." },
    { latex: "x = 7", status: "incorrect", note: "Follows from the earlier slip." },
  ],
  correction: "x = 4",
};

// Proof checks and worksheets are told apart by their system prompt.
// A proof line whose reason is "Because I said so" doesn't follow; the rest do.
function proofVerdict(user) {
  const rows = user.split("\n").filter((l) => /^\d+\. /.test(l));
  const lines = rows.map((l) => {
    const reason = l.split("|").pop().trim();
    return reason === "Because I said so" ? { ok: false, note: "That isn't a reason: which theorem gives this?" } : { ok: true, note: "" };
  });
  const valid = lines.every((l) => l.ok);
  return { valid, summary: valid ? "Every line follows. Nice proof." : "Line " + (lines.findIndex((l) => !l.ok) + 1) + " needs a real reason.", lines };
}

function worksheet(system, user) {
  const count = Number(/exactly (\d+)/.exec(system)?.[1] ?? 0);
  if (/answer keys/.test(system)) {
    const prompts = user.split("\n").map((l) => l.replace(/^\d+\. /, ""));
    return {
      title: "Worksheet",
      instructions: "Solve each one. Show your work.",
      problems: prompts.map((p, i) => ({ prompt: p, answer: scripted.answers[p] ?? "\\text{answer " + (i + 1) + "}" })),
    };
  }
  const topic = /Topic: (.*)/.exec(user)?.[1] ?? "More practice";
  return {
    title: topic === "More practice" ? topic : "Practice: " + topic,
    instructions: "Solve for x.",
    problems: scripted.extra?.length
      ? scripted.extra.slice(0, count)
      : Array.from({ length: count }, (_, i) => ({ prompt: `x + ${i + 1} = ${2 * (i + 1)}`, answer: `x = ${i + 1}` })),
  };
}

// POST /__test/worksheet {"answers": {"2x + 3 = 11": "x = 4"}, "extra": [{prompt, answer}]}:
// real-looking answer keys and practice problems, for recording the feature
// videos (scripts/record-features.mjs). The suites leave it empty.
let scripted = { answers: {}, extra: null };

// POST /__test/busy {"times": n, "model": "only-this-one"}: the next n answers
// (for that model, or any) are 503 "high demand", like an overloaded provider.
let busy = { times: 0, model: null };

// Lecture to board: pieces in flight (to see them go at once), and failures to make on purpose:
// "soft" ones (a server error, tried again) and "hard" ones after `failAfter` pieces succeed.
let lectureActive = 0;
let lectureScript = { soft: 0, failAfter: null };
// Sketch to simulation: the next diagram read (undefined: the default circuit; null: "neither").
let simScript = { model: undefined };
// Run handwritten code: the next reading (undefined: the default program; null: "not code").
let codeScript = { reply: undefined };
// A short pseudocode program, as the AI would read it: written lines and their Python.
const DEFAULT_CODE = {
  kind: "code",
  language: "pseudocode",
  written: [
    { text: "total ← 0", top: 0.05, bottom: 0.2 },
    { text: "FOR i ← 1 TO 3", top: 0.25, bottom: 0.4 },
    { text: "    total ← total + i", top: 0.45, bottom: 0.6 },
    { text: "NEXT i", top: 0.62, bottom: 0.75 },
    { text: "OUTPUT total", top: 0.8, bottom: 0.95 },
  ],
  python: [
    { code: "total = 0", from: 1 },
    { code: "for i in range(1, 4):", from: 2 },
    { code: "    total = total + i", from: 3 },
    { code: "print(total)", from: 5 },
  ],
};
const DEFAULT_CIRCUIT = {
  kind: "circuit",
  parts: [
    { id: "B1", kind: "battery", label: "", value: 6, a: "n1", b: "n2", x: 0.15, y: 0.5 },
    { id: "S1", kind: "switch", label: "", closed: true, a: "n2", b: "n3", x: 0.5, y: 0.12 },
    { id: "L1", kind: "bulb", label: "", value: 4, a: "n3", b: "n4", x: 0.85, y: 0.5 },
    { id: "R1", kind: "resistor", label: "R1", value: 8, a: "n4", b: "n1", x: 0.5, y: 0.88 },
  ],
};
// Lecture to board: what's "said", and the notes made from it.
const LECTURE_LINES = [
  "Today we're looking at waves and how they carry energy.",
  "A wave carries energy from place to place, but not matter.",
  "The amplitude is the biggest distance from the rest position.",
  "Transverse waves wiggle across, longitudinal waves squash along.",
  "Now the wave equation: speed equals frequency times wavelength.",
  "So v equals f lambda, and we can rearrange it to find any one of them.",
];
let transcribed = 0;
function lecturePlan(user) {
  const times = [...user.matchAll(/^\[(\d+):(\d\d)\]/gm)].map((m) => Number(m[1]) * 60 + Number(m[2]));
  const mid = times[Math.floor(times.length / 2)] ?? 0;
  return {
    title: /about: (.*)/.exec(user)?.[1]?.trim() || "Waves",
    summary: "What waves are, how they're described, and the wave equation.",
    topics: [
      {
        title: "What a wave is",
        start: times[0] ?? 0,
        points: ["A wave carries energy, not matter", "Transverse and longitudinal waves"],
        equations: [],
        terms: [{ term: "Amplitude", meaning: "The biggest distance from rest", at: times[2] ?? 0 }],
      },
      { title: "The wave equation", start: mid, points: ["Speed is frequency times wavelength", "Rearrange it to find any one of them"], equations: [{ latex: "v = f\\lambda", note: "the wave equation", at: mid }], terms: [] },
    ],
    cards: [
      { front: "What does a wave carry?", back: "Energy, not matter", at: times[1] ?? 0 },
      { front: "What is amplitude?", back: "The biggest distance from rest", at: times[2] ?? 0 },
      { front: "Write the wave equation", back: "v = fλ", at: mid },
    ],
  };
}

// POST /__test/chat {"reply": "...", "delay": 2400}: what the AI chat answers,
// for recording the feature videos. "{}" goes back to the test answer.
let chatScript = { reply: null, delay: 1200 };

// POST /__test/study {"delay": 2000}: how long summaries and tests take to answer, for the videos.
let studyScript = { delay: 700 };

const MOCK_MAP = `-- Made by the AI from the frame
map "Solving equations" do
  node "Undo operations" { color = "blue" } do
    node "Subtract 3 from both sides"
    node "Divide both sides by 2"
  end
  node "Check" { color = "green" } do
    node "Put x = 4 back in" { note = "2(4) + 3 = 11" }
  end
  node "Mistakes" { color = "red", side = "left" } do
    node "Adding instead of subtracting"
  end
  link("Undo operations", "Check", "then")
end
`;

function studyAnswer(system, user) {
  // Mind maps in Orbit (src/lib/ai/mindmap.ts).
  if (/You draw mind maps in Orbit/.test(system)) {
    if (/has a mistake on line/.test(user)) return { title: "Fixed map", code: 'map "Fixed map" do\n  node "Fixed"\nend\n' };
    if (/MISTAKE/.test(user)) return { title: "Broken", code: 'map "Broken" do\n  node "Oops"\n' };
    const current = /The mind map's code now:\n([\s\S]*?)\n\n(?:Change it|Tidy it)/.exec(user)?.[1];
    if (current !== undefined) {
      const asked = /student asks[^:]*: (.*)$/m.exec(user)?.[1] ?? "more";
      const at = current.lastIndexOf("end");
      return { title: "Changed", code: `${current.slice(0, at)}  node "AI: ${asked.replace(/"/g, "")}"\n${current.slice(at)}` };
    }
    return { title: "Solving equations", code: MOCK_MAP };
  }
  if (/You make flashcards for a student on Studiables/.test(system)) {
    const n = Number(/Make up to (\d+) flashcards/.exec(system)?.[1] ?? 5);
    const base = /learning goal/.test(system)
      ? [
          { front: "What is a limit?", back: "The value $f(x)$ approaches as $x$ approaches a point" },
          { front: "Evaluate $\\lim_{x\\to 2} (x+3)$", back: "$5$" },
        ]
      : [
          { front: "What is the powerhouse of the cell?", back: "The mitochondrion" },
          { front: "What does the cell membrane do?", back: "Controls what goes in and out of the cell" },
          { front: "Where is DNA kept in a plant cell?", back: "In the nucleus" },
          { front: "What is $2^{10}$?", back: "$1024$" },
        ];
    return { cards: Array.from({ length: Math.min(n, 4) }, (_, i) => ({ ...base[i % base.length], front: i < base.length ? base[i].front : `${base[i % base.length].front} (${i})` })) };
  }
  if (/help students study inside Studiables/.test(system)) {
    const n = Number(/Make exactly (\d+) flashcards/.exec(system)?.[1] ?? 0);
    const cards = [
      { front: "What is the first step to solve $2x + 3 = 11$?", back: "Subtract 3 from both sides: $2x = 8$" },
      { front: "What does it mean to *isolate* $x$?", back: "Get $x$ on its own on one side of the equals sign" },
      { front: "How do you undo multiplying by 2?", back: "Divide both sides by 2" },
      { front: "Solve $2x + 3 = 11$", back: "$x = 4$" },
      { front: "How do you check a solution?", back: "Put it back in: $2(4) + 3 = 11$ ✓" },
      { front: "Inverse of adding 3?", back: "Subtracting 3" },
    ];
    return {
      title: "Solving linear equations",
      summary: /Don't write a summary/.test(system)
        ? ""
        : "- **Goal:** get $x$ on its own.\n- **Undo** each operation in reverse order: first the $+3$, then the $\\times 2$.\n- Whatever you do to one side, do to the other: $2x + 3 = 11 \\Rightarrow 2x = 8 \\Rightarrow x = 4$.\n- **Check** by substituting back.",
      keyTerms: /Don't write a summary/.test(system) ? [] : [{ term: "Inverse operation", meaning: "The operation that undoes another, like subtracting to undo adding." }],
      cards: Array.from({ length: n }, (_, i) => cards[i % cards.length]),
    };
  }
  if (/giving a student a short test/.test(system)) {
    const n = Number(/Write exactly (\d+) questions/.exec(system)?.[1] ?? 3);
    const choice = { kind: "choice", prompt: "If $2x + 3 = 11$, what is $x$?", choices: ["7", "4", "8", "5.5"], answer: "4", explain: "Subtract 3 to get $2x = 8$, then divide by 2.", hint: "Undo the $+3$ first." };
    const open = { kind: "open", prompt: "Why do you subtract 3 first when solving $2x + 3 = 11$?", answer: "To undo the +3 and get 2x on its own.", explain: "You undo operations in reverse order.", hint: "Which operation was done to $x$ last?" };
    const kind = /Every question is multiple choice/.test(system) ? "choice" : /no multiple choice/.test(system) ? "open" : "mixed";
    return {
      title: "Linear equations check",
      intro: "Let's see how well you know linear equations. Take your time!",
      questions: Array.from({ length: n }, (_, i) => (kind === "choice" ? choice : kind === "open" ? open : i % 2 === 0 ? choice : open)),
    };
  }
  if (/marking one answer in a short test/.test(system)) {
    const answer = /The student's answer: ([\s\S]*)$/.exec(user)?.[1]?.toLowerCase() ?? "";
    const isFollowUp = /This was their answer to your follow-up/.test(system);
    if (/undo|alone|on its own/.test(answer)) return { verdict: "correct", feedback: "Yes! You undo the $+3$ so $2x$ is left on its own.", followUp: null };
    if (/half/.test(answer) && !isFollowUp) return { verdict: "partly", feedback: "Close. You've got part of it.", followUp: "What does subtracting 3 do to the left side?" };
    return { verdict: "wrong", feedback: "Not quite. Think about which operation was done to $x$ last.", followUp: null };
  }
  if (/A student set a learning goal/.test(system)) {
    const fromHomework = /photo of their homework/.test(system);
    const fromCards = /flashcard deck/.test(system);
    return {
      title: fromHomework ? "Solving linear equations" : fromCards ? "Know my algebra cards" : "Learn pre-calculus",
      steps: [
        { title: "Functions and notation", detail: "What $f(x)$ means, domain and range." },
        { title: "Transformations of graphs", detail: "Shifts and stretches: $f(x) + a$, $f(x - a)$, $af(x)$." },
        { title: "Polynomials", detail: "Factor and find the roots of polynomials." },
        { title: "Exponentials and logarithms", detail: "Laws of logs and solving $a^x = b$." },
      ],
      note: "Start with **functions**: everything else builds on them.",
    };
  }
  if (/checking in on a student's learning goal/.test(system)) {
    return { note: "You've mastered **functions** — nice! Work on *transformations* next: take a short test on it today.", next: 2 };
  }
  if (/just finished a short test/.test(system)) {
    return { message: "Nice work! You know how to **undo** operations. Look again at why the order matters.", review: ["Inverse operations", "Checking a solution"] };
  }
  return null;
}

createServer((req, res) => {
  if (req.method === "POST" && req.url === "/__test/study") {
    let raw = "";
    req.on("data", (c) => (raw += c));
    req.on("end", () => {
      studyScript = { delay: 700, ...JSON.parse(raw || "{}") };
      res.writeHead(204).end();
    });
    return;
  }
  if (req.method === "POST" && req.url === "/__test/chat") {
    let raw = "";
    req.on("data", (c) => (raw += c));
    req.on("end", () => {
      chatScript = { reply: null, delay: 1200, ...JSON.parse(raw || "{}") };
      res.writeHead(204).end();
    });
    return;
  }
  if (req.method === "POST" && req.url === "/__test/worksheet") {
    let raw = "";
    req.on("data", (c) => (raw += c));
    req.on("end", () => {
      scripted = { answers: {}, extra: null, ...JSON.parse(raw || "{}") };
      res.writeHead(204).end();
    });
    return;
  }
  if (req.method === "POST" && req.url === "/__test/busy") {
    let raw = "";
    req.on("data", (c) => (raw += c));
    req.on("end", () => {
      busy = { times: 0, model: null, ...JSON.parse(raw || "{}") };
      res.writeHead(204).end();
    });
    return;
  }
  // POST /__test/simulate {"model": {...} | null}: what Sketch to simulation reads next (default: a circuit).
  if (req.method === "POST" && req.url === "/__test/simulate") {
    let raw = "";
    req.on("data", (c) => (raw += c));
    req.on("end", () => {
      simScript = { model: undefined, ...JSON.parse(raw || "{}") };
      res.writeHead(204).end();
    });
    return;
  }
  // POST /__test/code {"reply": {...} | null}: what Run code reads next (default: a short pseudocode loop).
  if (req.method === "POST" && req.url === "/__test/code") {
    let raw = "";
    req.on("data", (c) => (raw += c));
    req.on("end", () => {
      codeScript = { reply: undefined, ...JSON.parse(raw || "{}") };
      res.writeHead(204).end();
    });
    return;
  }
  // POST /__test/lecture {"soft": n, "failAfter": n | null}: lecture transcription failures.
  if (req.method === "POST" && req.url === "/__test/lecture") {
    let raw = "";
    req.on("data", (c) => (raw += c));
    req.on("end", () => {
      lectureScript = { soft: 0, failAfter: null, ...JSON.parse(raw || "{}") };
      res.writeHead(204).end();
    });
    return;
  }
  // Speech to text (src/lib/ai/lecture.ts): a line every 15 s of the WAV piece, from the lecture script.
  if (req.method === "POST" && req.url?.endsWith("/audio/transcriptions")) {
    const chunks = [];
    lectureActive++;
    req.on("data", (c) => chunks.push(c));
    req.on("end", () => {
      if (lectureScript.soft > 0) {
        lectureScript.soft--;
        appendFileSync("/tmp/mock-ai-transcribe.log", `${JSON.stringify({ at: Date.now(), failed: "soft" })}\n`);
        setTimeout(() => {
          lectureActive--;
          res.writeHead(500, { "Content-Type": "application/json" }).end(JSON.stringify({ error: { message: "busy" } }));
        }, 100);
        return;
      }
      if (lectureScript.failAfter !== null && lectureScript.failAfter <= 0) {
        appendFileSync("/tmp/mock-ai-transcribe.log", `${JSON.stringify({ at: Date.now(), failed: "hard" })}\n`);
        lectureActive--;
        res.writeHead(401, { "Content-Type": "application/json" }).end(JSON.stringify({ error: { message: "bad key" } }));
        return;
      }
      if (lectureScript.failAfter !== null) lectureScript.failAfter--;
      const buf = Buffer.concat(chunks);
      const riff = buf.indexOf("RIFF");
      const bytes = riff >= 0 ? buf.readUInt32LE(riff + 40) : 0;
      const seconds = bytes / 32000;
      const model = /name="model"\r\n\r\n([^\r]*)/.exec(buf.toString("latin1"))?.[1] ?? null;
      appendFileSync("/tmp/mock-ai-transcribe.log", `${JSON.stringify({ at: Date.now(), seconds, model, active: lectureActive, auth: req.headers.authorization ?? null })}\n`);
      const segments = [];
      for (let t = 0; t < seconds; t += 15) {
        segments.push({ start: t, end: Math.min(seconds, t + 14), text: LECTURE_LINES[transcribed++ % LECTURE_LINES.length] });
      }
      setTimeout(() => {
        lectureActive--;
        res.writeHead(200, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ text: segments.map((x) => x.text).join(" "), segments }));
      }, 600);
    });
    return;
  }
  if (req.method !== "POST" || !req.url?.endsWith("/chat/completions")) {
    res.writeHead(404).end();
    return;
  }
  let body = "";
  req.on("data", (c) => (body += c));
  req.on("end", () => {
    try {
      const json = JSON.parse(body);
      const image = json.messages?.[1]?.content?.find?.((c) => c.type === "image_url")?.image_url?.url ?? "";
      writeFileSync(
        "/tmp/mock-ai-last.json",
        JSON.stringify({ model: json.model, auth: req.headers.authorization ?? null, imagePrefix: image.slice(0, 30), imageLength: image.length, responseFormat: json.response_format ?? null }),
      );
    } catch {
      /* ignore */
    }
    let asked = null;
    try {
      asked = JSON.parse(body).model;
    } catch {
      /* ignore */
    }
    if (busy.times > 0 && (!busy.model || busy.model === asked)) {
      busy.times--;
      res.writeHead(503, { "Content-Type": "application/json" });
      res.end(JSON.stringify([{ error: { code: 503, message: "This model is currently experiencing high demand.", status: "UNAVAILABLE" } }]));
      return;
    }
    // Learn lessons (src/lib/ai/learn.ts): hints, marking, questions, more practice.
    try {
      const json = JSON.parse(body);
      const system = String(json.messages?.[0]?.content ?? "");
      if (/ lesson on Studiables|practice question on Studiables/.test(system)) {
        const user = String(json.messages[json.messages.length - 1].content ?? "");
        let content;
        if (/Give ONE hint/.test(system)) content = "Think about which two numbers **multiply** to the last term and **add** to the middle one.";
        else if (/You mark a student's answer/.test(system)) {
          const answer = user.split("Student's answer:")[1] ?? "";
          const correct = /sin\s*2x|2\s*\\?sin\s*x\s*\\?cos\s*x|42/.test(answer);
          content = JSON.stringify({ correct, feedback: correct ? "Yes: expanding and using $\\sin^2 x + \\cos^2 x = 1$ is exactly it." : "Not yet: expand the square first, then look for $\\sin^2 x + \\cos^2 x$." });
        } else if (/You write practice questions/.test(system))
          content = JSON.stringify({
            questions: [
              { prompt: "What is $6 \\times 7$?", kind: "number", value: 42, answer: "$6 \\times 7 = 42$." },
              { prompt: "Explain why $f(x) = x^2$ has no inverse on all real numbers.", kind: "written", value: null, answer: "It fails the horizontal line test: $f(2) = f(-2) = 4$." },
              { prompt: "Solve $x + 5 = 12$.", kind: "number", value: 7, answer: "$x = 12 - 5 = 7$." },
            ],
          });
        else content = `About this lesson: you asked **${user.slice(0, 80)}**. A function gives each input exactly one output, so $f(3) = 10$ for $f(x) = x^2 + 1$.`;
        writeFileSync("/tmp/mock-ai-learn.json", JSON.stringify({ system: system.slice(0, 6000), user, turns: json.messages.length - 2 }));
        setTimeout(() => {
          res.writeHead(200, { "Content-Type": "application/json" });
          res.end(JSON.stringify({ choices: [{ message: { role: "assistant", content } }] }));
        }, 150);
        return;
      }
    } catch {
      /* not a lesson */
    }
    // The AI chat (src/lib/ai/tutor.ts): a Markdown answer with math, saying
    // what it was asked and whether a picture came with it.
    try {
      const json = JSON.parse(body);
      if (/study helper inside Studiables/.test(String(json.messages?.[0]?.content ?? ""))) {
        const last = json.messages[json.messages.length - 1];
        const parts = Array.isArray(last.content) ? last.content : [{ type: "text", text: last.content }];
        const question = parts.find((p) => p.type === "text")?.text ?? "";
        const picture = parts.some((p) => p.type === "image_url");
        writeFileSync(
          "/tmp/mock-ai-chat.json",
          JSON.stringify({ turns: json.messages.length - 2, question, picture, jsonMode: !!json.response_format, history: json.messages.slice(1, -1) }),
        );
        const reply =
          chatScript.reply ??
          `You asked: ${question}\n\n` +
          (picture ? "I can see your working. **Line 2** is where it slips: subtract 3 from both sides, so $2x = 8$.\n\n" : "") +
          "$$x = \\frac{8}{2} = 4$$\n\n- Check it: $2(4) + 3 = 11$\n- Then *always* plug your answer back in.";
        setTimeout(() => {
          res.writeHead(200, { "Content-Type": "application/json" });
          res.end(JSON.stringify({ choices: [{ message: { role: "assistant", content: reply } }] }));
        }, chatScript.delay);
        return;
      }
    } catch {
      /* not the chat */
    }
    // Lecture notes and diagram reading (src/lib/ai/lecture.ts, src/lib/ai/simulate.ts).
    try {
      const json = JSON.parse(body);
      const system = String(json.messages?.[0]?.content ?? "");
      const last = json.messages[json.messages.length - 1];
      const parts = Array.isArray(last.content) ? last.content : [{ type: "text", text: last.content }];
      const user = parts.find((p) => p.type === "text")?.text ?? "";
      let reply = null;
      if (/You turn a lecture's transcript into study notes/.test(system)) {
        writeFileSync("/tmp/mock-ai-lecture.json", JSON.stringify({ user }));
        reply = lecturePlan(user);
      } else if (/hand-drawn physics diagram on Studiables so it can be turned into a live simulation/.test(system)) {
        const picture = parts.find((p) => p.type === "image_url")?.image_url?.url ?? "";
        writeFileSync("/tmp/mock-ai-sim.json", JSON.stringify({ bytes: picture.length, png: picture.startsWith("data:image/png;base64,") }));
        appendFileSync("/tmp/mock-ai-sim.log", `${Date.now()}\n`);
        reply = simScript.model === undefined ? DEFAULT_CIRCUIT : simScript.model === null ? { kind: "none" } : simScript.model;
      } else if (/student's handwritten code on Studiables/.test(system)) {
        const picture = parts.find((p) => p.type === "image_url")?.image_url?.url ?? "";
        appendFileSync("/tmp/mock-ai-code.log", `${JSON.stringify({ bytes: picture.length, png: picture.startsWith("data:image/png;base64,") })}\n`);
        reply = codeScript.reply === undefined ? DEFAULT_CODE : codeScript.reply === null ? { kind: "none" } : codeScript.reply;
      }
      if (reply) {
        setTimeout(() => {
          res.writeHead(200, { "Content-Type": "application/json" });
          res.end(JSON.stringify({ choices: [{ message: { role: "assistant", content: JSON.stringify(reply) } }] }));
        }, 300);
        return;
      }
    } catch {
      /* not one of these */
    }
    // Reading handwriting for search, in the background (src/lib/ai/read-board.ts): logged on its own.
    try {
      const json = JSON.parse(body);
      const system = String(json.messages?.[0]?.content ?? "");
      if (/You read a patch of a student's whiteboard/.test(system)) {
        const last = json.messages[json.messages.length - 1];
        const picture = (Array.isArray(last.content) ? last.content : []).find((p) => p.type === "image_url")?.image_url?.url ?? "";
        appendFileSync("/tmp/mock-ai-ink.log", `${JSON.stringify({ at: Date.now(), bytes: picture.length, png: picture.startsWith("data:image/png;base64,") })}\n`);
        const reply = { text: "Photosynthesis makes glucose: $6CO_2 + 6H_2O \\to C_6H_{12}O_6 + 6O_2$", diagram: "a labelled diagram of a leaf: stoma, chloroplast" };
        res.writeHead(200, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ choices: [{ message: { role: "assistant", content: JSON.stringify(reply) } }] }));
        return;
      }
    } catch {
      /* not the board reader */
    }
    // Summaries, tests and their marking (src/lib/ai/study.ts), told apart by their system prompts.
    try {
      const json = JSON.parse(body);
      const system = String(json.messages?.[0]?.content ?? "");
      const last = json.messages[json.messages.length - 1];
      const parts = Array.isArray(last.content) ? last.content : [{ type: "text", text: last.content }];
      const user = parts.find((p) => p.type === "text")?.text ?? "";
      const picture = parts.some((p) => p.type === "image_url");
      const study = studyAnswer(system, user);
      if (study) {
        writeFileSync("/tmp/mock-ai-study.json", JSON.stringify({ system: system.slice(0, 4000), user, picture }));
        setTimeout(() => {
          res.writeHead(200, { "Content-Type": "application/json" });
          res.end(JSON.stringify({ choices: [{ message: { role: "assistant", content: JSON.stringify(study) } }] }));
        }, studyScript.delay);
        return;
      }
    } catch {
      /* not a study request */
    }
    let answer = verdict;
    try {
      const json = JSON.parse(body);
      const system = String(json.messages?.[0]?.content ?? "");
      const user = typeof json.messages?.[1]?.content === "string" ? json.messages[1].content : "";
      if (/two-column proofs/.test(system)) answer = proofVerdict(user);
      else if (/handwritten maths so it can be typed up/.test(system)) {
        // Typing up handwriting: the worked example, one line per numbered line (line 2 in LaTeX only, to test the fallback).
        const n = Number(/numbered 1 to (\d+)/.exec(system)?.[1] ?? 1);
        const typed = [
          { typed: "2x + 3 = 11", latex: "2x+3=11" },
          { typed: null, latex: "2x = 14" },
          { typed: "x = 7", latex: "x=7" },
        ];
        answer = { lines: typed.slice(0, n).map((t, i) => ({ line: i + 1, ...t })) };
      }
      else if (/type up a photo of a page/.test(system)) {
        // Photo to board: a heading, a question, two lines of working (the second in LaTeX only) and a diagram.
        answer = {
          blocks: [
            { kind: "heading", text: "Quadratics" },
            { kind: "text", text: "(a) Solve the equation below, showing each step of your working so that the method can be followed." },
            { kind: "math", typed: "x^2 - 5x + 6 = 0", latex: "x^2-5x+6=0" },
            { kind: "math", typed: null, latex: "(x-2)(x-3)=0" },
            { kind: "diagram", text: "a parabola crossing the x-axis at 2 and 3" },
          ],
        };
      }
      else if (/worksheets/.test(system)) answer = worksheet(system, user);
      else {
        // Lines numbered in the margin: say which line each step is on, and that the slip is on line 2.
        const n = Number(/numbered 1 to (\d+)/.exec(system)?.[1] ?? 0);
        if (n >= 2) answer = { ...verdict, steps: verdict.steps.map((st, i) => ({ ...st, line: Math.min(n, i + 1) })), firstWrongLine: 2 };
      }
      writeFileSync("/tmp/mock-ai-text.json", JSON.stringify({ system: system.slice(0, 200), user, lines: Number(/numbered 1 to (\d+)/.exec(system)?.[1] ?? 0) }));
    } catch {
      /* the math check's verdict */
    }
    setTimeout(() => {
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ choices: [{ message: { role: "assistant", content: "```json\n" + JSON.stringify(answer) + "\n```" } }] }));
    }, 600);
  });
}).listen(PORT, () => console.log(`mock AI on :${PORT}`));
