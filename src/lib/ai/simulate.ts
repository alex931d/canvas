import "server-only";

import { z } from "zod";
import { circuitModelSchema, forcesModelSchema, type SimModel } from "@/lib/sim/model";
import { AiError, askAi, parseJsonReply } from "./chat";

/*
 * Sketch to simulation: the AI reads a hand-drawn circuit or force diagram
 * and says what's in it, part by part, with where each part is drawn as a
 * fraction of the picture. The app then simulates it (src/lib/sim).
 */

const SYSTEM = `You read a student's hand-drawn diagram on Studiables so it can be turned into a live simulation. It is either an electric circuit or a force diagram (forces acting on one object), or neither.

Reply with JSON only, one of:

1. A circuit:
{"kind":"circuit","parts":[{"id":"B1","kind":"battery","label":"","value":6,"a":"n1","b":"n2","x":0.12,"y":0.5}, …]}
- kind is one of: battery (or cell), resistor, bulb (lamp), switch, ammeter, voltmeter, wire.
- a and b name the two junctions the part joins (any short names: n1, n2, …). Parts joined by a wire with nothing on it share a junction name, so you rarely need "wire" parts. A battery's b is its POSITIVE end (the longer line of the symbol).
- value: volts for a battery, ohms for a resistor or bulb, 0 otherwise. Use the number written next to it; if none is written, use 6 for a battery, 10 for a resistor and 4 for a bulb.
- closed: for a switch, false if it's drawn open (a gap or a raised arm), else true.
- label: what's written beside it ("R1", "lamp A"), or "".
- x, y: the middle of the part's symbol, as fractions of the picture's width and height (0,0 top left, 1,1 bottom right).
- A voltmeter's a and b are the junctions on either side of what it measures (it's drawn in parallel). An ammeter sits in the loop like a wire.

2. A force diagram:
{"kind":"forces","body":{"label":"box","mass":2,"x":0.5,"y":0.5},"forces":[{"id":"F1","label":"weight","size":20,"angle":270}, …]}
- body: the object the arrows act on, its mass in kg if written (else 1), and where its middle is drawn (fractions of the picture).
- one force per arrow: size in newtons as written (if an arrow has no number, give it a size in proportion to its length against arrows that have numbers, or 10), angle in degrees measured anticlockwise from pointing right: right 0, up 90, left 180, down 270.
- label: what the arrow is called ("weight", "friction", "T", "F = 5 N" → "F"), or "".

3. Anything else: {"kind":"none"}

Use only what's drawn. Don't add parts or forces that aren't there.`;

const replySchema = z.union([circuitModelSchema, forcesModelSchema, z.object({ kind: z.literal("none") })]);

/** The circuit or force diagram in a picture of a sketch, or null when it's neither. */
export async function readDiagram(imageDataUrl: string): Promise<SimModel | null> {
  const reply = await askAi({
    name: "simulator",
    system: SYSTEM,
    user: [
      { type: "text", text: "Read this diagram." },
      { type: "image_url", image_url: { url: imageDataUrl } },
    ],
    tooLong: "The AI took too long to read that diagram.",
  });
  let raw: unknown;
  try {
    raw = parseJsonReply(reply);
  } catch {
    throw new AiError("The simulator's answer couldn't be read. Try again.", 502);
  }
  const parsed = replySchema.safeParse(raw);
  if (!parsed.success) throw new AiError("The simulator's answer didn't make sense. Try again, or draw the parts more clearly.", 502);
  if (parsed.data.kind === "none") return null;
  return tidy(parsed.data);
}

/** Unique ids, and coordinates held to the picture. */
function tidy(model: SimModel): SimModel {
  const clamp = (v: number) => Math.min(1, Math.max(0, v));
  const seen = new Set<string>();
  const uid = (id: string, i: number) => {
    let out = id || `p${i + 1}`;
    while (seen.has(out)) out = `${out}_`;
    seen.add(out);
    return out.slice(0, 16);
  };
  if (model.kind === "circuit")
    return { kind: "circuit", parts: model.parts.map((p, i) => ({ ...p, id: uid(p.id, i), x: clamp(p.x), y: clamp(p.y) })) };
  return {
    kind: "forces",
    body: { ...model.body, x: clamp(model.body.x), y: clamp(model.body.y) },
    forces: model.forces.map((f, i) => ({ ...f, id: uid(f.id, i) })),
  };
}
