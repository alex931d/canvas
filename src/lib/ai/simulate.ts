import "server-only";

import { z } from "zod";
import { simModelSchema, type SimModel } from "@/lib/sim/model";
import { AiError, askAi, parseJsonReply } from "./chat";

/*
 * Sketch to simulation: the AI reads a hand-drawn physics diagram (a
 * circuit, forces, a slope, a projectile, a spring, a pendulum, or a lens
 * or mirror) and says what's in it, with where each thing is drawn as a
 * fraction of the picture. The app then simulates it (src/lib/sim).
 */

const SYSTEM = `You read a student's hand-drawn physics diagram on Studiables so it can be turned into a live simulation. Work out which of these it is, or that it's none of them.

Positions: every x, y is a fraction of the picture's width and height (0,0 top left, 1,1 bottom right), at the middle of the thing.
Numbers: use what's written beside each thing. If a number isn't written, use a sensible school value, as said for each kind.
Reply with JSON only, one of:

1. A circuit:
{"kind":"circuit","parts":[{"id":"B1","kind":"battery","label":"","value":6,"a":"n1","b":"n2","x":0.12,"y":0.5}, …]}
- kind: battery (or cell), resistor, bulb (lamp), switch, ammeter, voltmeter, wire.
- a and b name the two junctions the part joins (n1, n2, …). Parts joined by a plain wire share a junction name, so you rarely need "wire" parts. A battery's b is its POSITIVE end (the longer line).
- value: volts for a battery (else 6), ohms for a resistor (else 10) or bulb (else 4), 0 otherwise.
- closed: for a switch, false if drawn open, else true. label: what's written beside it ("R1"), or "".
- A voltmeter's a and b are the junctions either side of what it measures. An ammeter sits in the loop like a wire.

2. Forces on one object:
{"kind":"forces","body":{"label":"box","mass":2,"x":0.5,"y":0.5},"forces":[{"id":"F1","label":"weight","size":20,"angle":270}, …]}
- mass in kg if written (else 1). One force per arrow: size in newtons (if no number, in proportion to its length against arrows with numbers, or 10), angle in degrees anticlockwise from pointing right (right 0, up 90, left 180, down 270).

3. A block on a slope (an inclined plane):
{"kind":"slope","angle":30,"mass":2,"mu":0.2,"length":2,"low":{"x":0.9,"y":0.85},"high":{"x":0.1,"y":0.3},"block":{"x":0.45,"y":0.5}}
- angle of the slope in degrees (as written, or measured from the drawing). mu: coefficient of friction if written (else 0). length: the slope's length in m if written (else 2). low and high: the slope's bottom and top ends; block: the block's middle.

4. A projectile (something thrown, kicked or fired):
{"kind":"projectile","speed":15,"angle":40,"height":0,"launch":{"x":0.1,"y":0.8}}
- launch speed in m/s (else 10), angle above the horizontal in degrees (else 45; negative if thrown downwards), height above the ground it's launched from in m (else 0), launch: where it starts.

5. A mass on a spring:
{"kind":"spring","k":40,"mass":0.5,"amplitude":0.05,"anchor":{"x":0.5,"y":0.1},"end":{"x":0.5,"y":0.7}}
- k: spring constant in N/m (else 20), mass in kg (else 0.5), amplitude: how far it's pulled in m (else 0.05). anchor: where the spring is fixed; end: the mass.

6. A pendulum:
{"kind":"pendulum","length":1,"angle":10,"mass":0.2,"pivot":{"x":0.5,"y":0.1},"bob":{"x":0.6,"y":0.8}}
- length of the string in m (else 1), angle it's pulled out in degrees (else 10), mass in kg (else 0.2). pivot: the top; bob: the mass.

7. A lens or curved mirror (ray diagram):
{"kind":"optics","device":"convex lens","focal":10,"distance":25,"height":3,"axis":0.55,"lens":0.6,"object":0.2}
- device: "convex lens", "concave lens", "concave mirror" or "convex mirror". focal: focal length in cm (else 10). distance: the object's distance from the lens or mirror in cm (else measured against the focal length as drawn, or 2 × focal). height: the object's height in cm (else 2).
- axis: the principal axis's y (fraction of height). lens and object: x of the lens (or mirror) and of the object (fractions of width).

8. None of these: {"kind":"none"}

Use only what's drawn. Don't add parts or forces that aren't there.`;

const replySchema = z.union([simModelSchema, z.object({ kind: z.literal("none") })]);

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
  const pt = (p: { x: number; y: number }) => ({ x: clamp(p.x), y: clamp(p.y) });
  const seen = new Set<string>();
  const uid = (id: string, i: number) => {
    let out = (id || `p${i + 1}`).slice(0, 15);
    while (seen.has(out)) out = `${out.slice(0, 14)}_`;
    seen.add(out);
    return out;
  };
  switch (model.kind) {
    case "circuit":
      return { kind: "circuit", parts: model.parts.map((p, i) => ({ ...p, id: uid(p.id, i), x: clamp(p.x), y: clamp(p.y) })) };
    case "forces":
      return { kind: "forces", body: { ...model.body, ...pt(model.body) }, forces: model.forces.map((f, i) => ({ ...f, id: uid(f.id, i) })) };
    case "slope":
      return { ...model, low: pt(model.low), high: pt(model.high), block: pt(model.block), edited: undefined };
    case "projectile":
      return { ...model, launch: pt(model.launch), edited: undefined };
    case "spring":
      return { ...model, anchor: pt(model.anchor), end: pt(model.end), edited: undefined };
    case "pendulum":
      return { ...model, pivot: pt(model.pivot), bob: pt(model.bob), edited: undefined };
    case "optics":
      return { ...model, axis: clamp(model.axis), lens: clamp(model.lens), object: clamp(model.object), edited: undefined };
  }
}
