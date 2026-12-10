import type { LabElement, LabSim } from "@/lib/canvas/schema";
import { paramsFor, SIMS } from "./physics";

/** A new lab's settings: the experiment's defaults, its usual graph, trails and arrows on. */
export function newLab(sim: LabSim): Omit<LabElement, "id" | "type" | "x" | "y" | "w" | "h"> {
  return { sim, params: paramsFor(sim), graph: SIMS[sim].graph, trail: true, vectors: true, speed: 1, view: { yaw: 0, pitch: 0 } };
}
