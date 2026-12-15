import * as THREE from "three";
import type { LabElement } from "@/lib/canvas/schema";
import { labRun } from "@/lib/lab/draw";
import type { Run } from "@/lib/lab/physics";
import type { LabScene } from "./lab-scene";
import { LabScenes } from "./scenes";

/*
 * The board's 3D for physics labs: one WebGL renderer shared by every lab
 * on every board (browsers allow only a few contexts), so one for the app
 * (a singleton, LabStage.shared), drawing each lab's scene into its
 * own canvas and handing back the picture for the 2D board to draw. A lab
 * whose scene hasn't changed since the last frame at the same moment and
 * size gets the same picture again, without rendering.
 */

type Entry = { run: Run; scene: LabScene; out: HTMLCanvasElement; last: string; used: number };

export class LabStage {
  static readonly shared = new LabStage();

  private constructor() {}

  private renderer: THREE.WebGLRenderer | null = null;
  private failed = false;
  private entries = new Map<string, Entry>();

  private getRenderer() {
    if (this.renderer || this.failed) return this.renderer;
    try {
      this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, preserveDrawingBuffer: true, powerPreference: "low-power" });
      this.renderer.setPixelRatio(1);
      this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    } catch {
      this.failed = true;
    }
    return this.renderer;
  }

  /** The lab's picture at time t, w × h device pixels; null if 3D can't run here. */
  frame(el: LabElement, t: number, w: number, h: number): HTMLCanvasElement | null {
    const renderer = this.getRenderer();
    if (!renderer) return null;
    // Runs are kept and shared, so the same run is the same object: rebuild when it changes.
    const run = labRun(el);
    let entry = this.entries.get(el.id);
    if (!entry || entry.run !== run) {
      entry?.scene.dispose();
      const out = entry?.out ?? document.createElement("canvas");
      entry = { run, scene: LabScenes.shared.build(run), out, last: "", used: 0 };
      this.entries.set(el.id, entry);
    }
    entry.used = performance.now();
    const look = `${t.toFixed(4)}|${w}x${h}|${el.trail}|${el.vectors}|${el.view.yaw.toFixed(3)},${el.view.pitch.toFixed(3)}`;
    if (look === entry.last) return entry.out;
    entry.last = look;
    renderer.setSize(w, h, false);
    entry.scene.look(el.view, w / h);
    entry.scene.pose(t, { trail: el.trail, vectors: el.vectors });
    renderer.render(entry.scene.scene, entry.scene.camera);
    // Copy out: the shared canvas is drawn over by the next lab.
    if (entry.out.width !== w || entry.out.height !== h) {
      entry.out.width = w;
      entry.out.height = h;
    }
    const c = entry.out.getContext("2d");
    if (!c) return null;
    c.drawImage(renderer.domElement, 0, 0);
    return entry.out;
  }

  /** Forget labs that are gone, or haven't been drawn for a while. */
  prune(keep: ReadonlySet<string>) {
    const now = performance.now();
    for (const [id, e] of this.entries) {
      if (!keep.has(id) || now - e.used > 60_000) {
        e.scene.dispose();
        this.entries.delete(id);
      }
    }
  }

  dispose() {
    for (const e of this.entries.values()) e.scene.dispose();
    this.entries.clear();
    this.renderer?.dispose();
    this.renderer = null;
  }
}
