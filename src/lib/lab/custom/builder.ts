import { type Edit, ExperimentCode } from "./code";

/*
 * What the lab's toolbox does to an experiment's code: put a ball, box,
 * ramp or wall somewhere, tie a spring or rod, push something, move it,
 * set how fast it starts, take it out. No React and no 3D: the editor
 * (src/components/lab/custom-lab.tsx) works out where on the experiment's
 * plane the pointer is and asks the builder for the new code. A new tool
 * is a new entry in PLACERS (things to place) or a new method.
 */

/** Tools that put a new body where you click. */
export type PlaceTool = "ball" | "box" | "ramp" | "wall";
/** Tools that tie a body to another body or a point, or push it. */
export type TieTool = "spring" | "rod" | "push";
export type Point = { x: number; y: number };

/** Positions snap to the centimetre, velocities to 0.1 m/s. */
export const snap = (v: number, step = 0.01) => Math.round(v / step) * step;

type Placer = {
  /** The name it starts with (ball, ball2, …). */
  base: string;
  /** Its height, to keep it above the ground. */
  height: number;
  /** Its fields at a point. */
  fields: (
    x: number,
    y: number,
    name: string,
  ) => Record<string, number | string | boolean>;
  kind: "ball" | "box";
};

const PLACERS: Record<PlaceTool, Placer> = {
  ball: {
    base: "ball",
    kind: "ball",
    height: 0.5,
    fields: (x, y, name) => ({
      name,
      x,
      y,
      radius: 0.25,
      mass: 1,
      color: "orange",
    }),
  },
  box: {
    base: "box",
    kind: "box",
    height: 0.5,
    fields: (x, y, name) => ({
      name,
      x,
      y,
      width: 0.5,
      height: 0.5,
      mass: 1,
      color: "teal",
    }),
  },
  ramp: {
    base: "ramp",
    kind: "box",
    height: 0.1,
    fields: (x, y, name) => ({
      name,
      x,
      y,
      width: 3,
      height: 0.1,
      angle: 20,
      fixed: true,
      color: "wood",
    }),
  },
  wall: {
    base: "wall",
    kind: "box",
    height: 2,
    fields: (x, y, name) => ({
      name,
      x,
      y,
      width: 0.2,
      height: 2,
      fixed: true,
      color: "wood",
    }),
  },
};

export class LabBuilder {
  private readonly doc: ExperimentCode;

  /** `ground`: whether the experiment has a ground to keep new things above. */
  constructor(
    source: string,
    private readonly ground: boolean,
  ) {
    this.doc = new ExperimentCode(source);
  }

  /** A new body at a point; its name, for selecting it. */
  place(tool: PlaceTool, at: Point): { code: string; name: string } {
    const p = PLACERS[tool];
    const name = this.doc.freshName(p.base);
    const y = this.ground ? Math.max(at.y, p.height / 2) : at.y;
    return {
      code: this.doc.add(
        ExperimentCode.partText(p.kind, p.fields(snap(at.x), snap(y), name)),
      ),
      name,
    };
  }

  /** A spring or rod from body a to body b, or to a point; or a steady push on a. */
  tie(tool: TieTool, a: string, b: string | null, at: Point | null): string {
    const text =
      tool === "push"
        ? ExperimentCode.partText("force", { on: a, fx: 5, fy: 0 })
        : b
          ? ExperimentCode.partText(
              tool,
              tool === "spring" ? { a, b, k: 20 } : { a, b },
            )
          : ExperimentCode.partText(
              tool,
              tool === "spring"
                ? { a, x: snap(at!.x), y: snap(at!.y), k: 20 }
                : { a, x: snap(at!.x), y: snap(at!.y) },
            );
    return this.doc.add(text);
  }

  /** Where a body starts. */
  move(name: string, at: Point): Edit {
    return this.doc.setBody(name, { x: snap(at.x), y: snap(at.y) });
  }

  /** How fast a body starts (a zero leaves the field out). */
  velocity(name: string, vx: number, vy: number): Edit {
    const x = snap(vx, 0.1);
    const y = snap(vy, 0.1);
    return this.doc.setBody(name, {
      vx: x === 0 ? null : x,
      vy: y === 0 ? null : y,
    });
  }

  /** Take a body out, with what holds or pushes it. */
  remove(name: string): Edit {
    return this.doc.removeBody(name);
  }

  /** Where a body can be dragged to: not into the ground. */
  clampToGround(y: number, height: number): number {
    return this.ground ? Math.max(height / 2, y) : y;
  }
}
