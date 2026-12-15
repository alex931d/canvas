import type { LabElement, LabSim } from "@/lib/canvas/schema";
import { ExperimentTemplates } from "./custom/templates";
import { BuiltInExperiments } from "./physics";

/** A new built-in lab's settings: the experiment's defaults, its usual graph, trails and arrows on. */
export function newLab(sim: LabSim): Omit<LabElement, "id" | "type" | "x" | "y" | "w" | "h"> {
  return { sim, params: BuiltInExperiments.shared.params(sim), graph: BuiltInExperiments.shared.def(sim).graph, trail: true, vectors: true, speed: 1, view: { yaw: 0, pitch: 0 } };
}

/** A new custom lab, from one of the starting experiments. */
export function newCustomLab(template = "projectile"): Omit<LabElement, "id" | "type" | "x" | "y" | "w" | "h"> {
  const t = ExperimentTemplates.shared.byId(template);
  return { sim: "projectile", params: {}, source: t.source, graph: t.graph, trail: true, vectors: true, speed: 1, view: { yaw: 0, pitch: 0 } };
}
