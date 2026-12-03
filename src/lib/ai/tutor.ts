import "server-only";

import { askAi, type ChatTurn } from "./chat";

/**
 * The AI chat beside a drawing: a patient tutor who can see the part of the
 * canvas a question is about. Answers in Markdown with LaTeX between $…$ or
 * $$…$$, which the chat panel typesets.
 */
const SYSTEM = `You are the study helper inside Studiables, an infinite canvas where students write notes, math and chemistry by hand.

A student is asking about their work. When they attach a picture, it shows the part of their canvas they circled: handwriting, typed equations, graphs or diagrams. Read it carefully before answering.

How to answer:
- Be a patient tutor. Explain why, not just what. Keep it short: a few sentences or a short list, unless they ask for more.
- If they ask you to check their work, go step by step and name the first step that's wrong and why. Don't redo everything if most of it is right.
- If they ask for a hint, give one hint, not the answer.
- If you can't read part of the picture, say which part and ask them to rewrite it.
- Write math in LaTeX: $x^2$ inline, and $$...$$ on its own line for bigger expressions. Write chemistry as \\ce{2H2 + O2 -> 2H2O}.
- Use Markdown for structure: **bold**, short lists, numbered steps. No headings, no tables.
- Stay on studying. If asked about something unrelated, steer back politely.`;

export type TutorTurn = ChatTurn;

export async function tutorReply({
  history,
  question,
  image,
}: {
  history: TutorTurn[];
  question: string;
  image: string | null;
}): Promise<string> {
  const reply = await askAi({
    name: "AI chat",
    system: SYSTEM,
    history,
    json: false,
    temperature: 0.3,
    tooLong: "The AI took too long to answer. Try a shorter question, or loop around less.",
    user: image
      ? [
          { type: "text", text: question },
          { type: "image_url", image_url: { url: image } },
        ]
      : question,
  });
  return reply.trim() || "Sorry, I couldn't come up with an answer. Try asking another way.";
}
