import * as THREE from "three";
import type { CustomRun } from "@/lib/lab/custom/types";
import type { Run } from "@/lib/lab/physics";
import { CustomLabScene } from "./custom-scene";
import { BUILT_IN_SCENES, type LabScene, PAPER } from "./lab-scene";

type Builder = (run: Run) => LabScene;

/**
 * Which 3D scene draws which experiment. One for the app (a singleton):
 * the lab editor, the board's lab stage and lessons all ask it for a run's
 * scene, so a new kind of experiment is one register() call.
 */
export class LabScenes {
  static readonly shared = new LabScenes();

  private readonly builders = new Map<string, Builder>();

  private constructor() {
    for (const [sim, build] of Object.entries(BUILT_IN_SCENES))
      this.register(sim, build);
    this.register("custom", (run) => new CustomLabScene(run as CustomRun));
  }

  /** Draw runs of this experiment with this scene. */
  register(sim: string, build: Builder) {
    this.builders.set(sim, build);
  }

  /** A run's scene, on the lab's paper background. */
  build(run: Run): LabScene {
    const build = this.builders.get(run.sim);
    if (!build) throw new Error(`No scene for the experiment "${run.sim}"`);
    const s = build(run);
    s.scene.background = new THREE.Color(PAPER);
    return s;
  }
}
