import * as THREE from "three";
import { colorHex, type CustomRun } from "@/lib/lab/custom/types";
import {
  disposeScene,
  INK,
  type LabScene,
  type LabShow,
  type LabView,
  lights,
  makeArrow,
  mat,
  METAL,
  niceStep,
  orbitCamera,
  PAPER,
  spiral,
  upTo,
  VECTOR,
  VECTOR_X,
} from "./lab-scene";

/*
 * The 3D scene of a custom experiment: its bodies, springs, rods and pins,
 * the ground, trails, and velocity and force arrows, in the same low-poly
 * look as the built-in experiments, seen side on. It can also be pointed
 * at: which body is under the pointer, where on the flat plane of the
 * experiment it is, and a handle on the selected body's velocity arrow,
 * for the toolbox (./custom-lab.tsx).
 */

export type Frame = { cx: number; cy: number; halfW: number; halfH: number };
type Point = { x: number; y: number };
type Arrow = ReturnType<typeof makeArrow>;

/** A body as drawn. */
type BodyView = {
  name: string;
  /** Its radius, or half its longest side: how far a handle sits from it. */
  size: number;
  mesh: THREE.Mesh;
  ring: THREE.Object3D;
  dynamic: boolean;
  vel: Arrow;
  force: Arrow;
  trail: THREE.Line | null;
  born: number;
};

type JointView = { j: CustomRun["joints"][number]; obj: THREE.Object3D };

const FORCE = 0xe0823a;
const UP = new THREE.Vector3(0, 1, 0);
/** Most trails drawn at once. */
const MAX_TRAILS = 16;

export class CustomLabScene implements LabScene {
  /** The camera's frame for a run: everything it does, with room around it. */
  static frameOf(run: CustomRun): Frame {
    const e = run.extent;
    const w = Math.max(1.5, e.maxX - e.minX);
    const h = Math.max(1, e.maxY - e.minY);
    return {
      cx: (e.minX + e.maxX) / 2,
      cy: (e.minY + e.maxY) / 2,
      halfW: w / 2 + Math.max(w, h) * 0.08,
      halfH: h / 2 + Math.max(w, h) * 0.08,
    };
  }

  readonly scene = new THREE.Scene();
  readonly camera: THREE.PerspectiveCamera;
  /** Metres of arrow per m/s. */
  readonly vScale: number;
  /** How big a pixel-ish thing should be: for handles and pins. */
  readonly unit: number;

  private readonly span: number;
  private readonly fScale: number;
  private readonly thick: number;
  private readonly bodies: BodyView[] = [];
  private readonly byName = new Map<string, BodyView>();
  private readonly joints: JointView[];
  private readonly handle: THREE.Mesh;
  private readonly handleArrow: Arrow;
  private readonly orbit: ReturnType<typeof orbitCamera>;
  /** Bodies being dragged: shown where the pointer has them. */
  private readonly placed = new Map<string, Point>();
  /** Where each body is in the pose shown. */
  private readonly pos = new Map<string, THREE.Vector3>();
  private readonly plane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);
  private readonly hitPoint = new THREE.Vector3();
  private readonly v = new THREE.Vector3();
  private readonly tmp = new THREE.Vector3();

  constructor(
    private readonly run: CustomRun,
    readonly frame: Frame = CustomLabScene.frameOf(run),
  ) {
    this.scene.background = new THREE.Color(PAPER);
    lights(this.scene);
    this.span = Math.max(frame.halfW, frame.halfH) * 2;
    this.unit = this.span * 0.012;
    this.thick = Math.max(this.span * 0.0035, 0.002);
    const { maxSpeed, maxForce } = this.extremes();
    this.vScale = (this.span * 0.16) / Math.max(1, maxSpeed);
    this.fScale = (this.span * 0.14) / Math.max(1e-9, maxForce);

    if (run.ground) this.addGround();
    for (const b of run.bodies) this.addBody(b);
    this.joints = run.joints.map((j) => this.addJoint(j));

    this.handle = new THREE.Mesh(
      new THREE.IcosahedronGeometry(this.unit * 1.4, 1),
      mat(VECTOR_X),
    );
    this.handle.visible = false;
    this.handleArrow = makeArrow(VECTOR_X, this.thick * 1.1);
    this.handleArrow.object.visible = false;
    this.scene.add(this.handle, this.handleArrow.object);

    this.orbit = orbitCamera(
      new THREE.Vector3(frame.cx, frame.cy, 0),
      frame.halfW,
      frame.halfH,
      { yaw: 0, pitch: 0.1 },
    );
    this.camera = this.orbit.camera;
  }

  // ------------------------------------------------------------ building it

  private at(key: string, i: number) {
    return this.run.ch[key]?.[i] ?? NaN;
  }

  /** The fastest anything goes and the biggest push, to size the arrows. */
  private extremes() {
    let maxSpeed = 0;
    let maxForce = 0;
    for (const b of this.run.bodies)
      for (let i = 0; i < this.run.t.length; i++) {
        const sp = this.at(`${b.name}.speed`, i);
        if (!b.fixed && sp > maxSpeed) maxSpeed = sp;
        const f = Math.hypot(
          this.at(`${b.name}.fx`, i),
          this.at(`${b.name}.fy`, i),
        );
        if (f > maxForce) maxForce = f;
      }
    return { maxSpeed, maxForce };
  }

  private addGround() {
    const { span, frame } = this;
    // Deep enough to reach past the camera, so it doesn't end in a band across the bottom.
    const size = Math.max(span * 8, 12);
    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(size, size),
      mat(0xefece4, { roughness: 0.95 }),
    );
    floor.rotation.x = -Math.PI / 2;
    floor.position.set(frame.cx, -0.0005 * span, 0);
    this.scene.add(floor);
    const step = niceStep(span);
    const divisions = Math.max(2, Math.min(120, Math.round(size / step)));
    const grid = new THREE.GridHelper(
      divisions * step,
      divisions,
      0xd8d3c8,
      0xe3dfd6,
    );
    grid.position.set(Math.round(frame.cx / step) * step, 0, 0);
    this.scene.add(grid);
  }

  private addBody(b: CustomRun["bodies"][number]) {
    const { unit, span } = this;
    const color = new THREE.Color(colorHex(b.color)).getHex();
    const depth = Math.min(1.5, Math.max(0.4, Math.min(b.w, b.h)));
    // A ball too small to see at this scale is drawn a little bigger (its physics keeps its real size).
    const r = Math.max(b.w / 2, span * 0.011);
    const geo =
      b.shape === "ball"
        ? new THREE.IcosahedronGeometry(r, r > span * 0.05 ? 2 : 1)
        : new THREE.BoxGeometry(b.w, b.h, depth);
    const mesh = new THREE.Mesh(
      geo,
      mat(color, b.fixed ? { roughness: 0.8 } : {}),
    );
    mesh.userData.name = b.name;
    this.scene.add(mesh);
    // A ring for when it's selected: round for a ball, the edges for a box.
    const ring =
      b.shape === "ball"
        ? new THREE.Mesh(
            new THREE.TorusGeometry(r + unit * 0.9, unit * 0.22, 6, 40),
            mat(INK),
          )
        : new THREE.LineSegments(
            new THREE.EdgesGeometry(
              new THREE.BoxGeometry(b.w + unit, b.h + unit, depth + unit),
            ),
            new THREE.LineBasicMaterial({ color: INK }),
          );
    ring.visible = false;
    mesh.add(ring);
    const vel = makeArrow(VECTOR, this.thick);
    const force = makeArrow(FORCE, this.thick * 0.9);
    this.scene.add(vel.object, force.object);
    const trails = this.bodies.filter((x) => x.trail).length;
    const trail =
      !b.fixed && trails < MAX_TRAILS
        ? this.addTrail(b.name, b.born, color)
        : null;
    const view: BodyView = {
      name: b.name,
      size: b.shape === "ball" ? r : Math.max(b.w, b.h) / 2,
      mesh,
      ring,
      dynamic: !b.fixed,
      vel,
      force,
      trail,
      born: b.born,
    };
    this.bodies.push(view);
    this.byName.set(b.name, view);
  }

  /** The path a body takes, drawn up to now as it plays. */
  private addTrail(name: string, born: number, color: number) {
    const pts: THREE.Vector3[] = [];
    let last = new THREE.Vector3(
      this.at(`${name}.x`, born),
      this.at(`${name}.y`, born),
      0,
    );
    for (let i = 0; i < this.run.t.length; i++) {
      const x = this.at(`${name}.x`, i);
      const y = this.at(`${name}.y`, i);
      if (Number.isFinite(x) && Number.isFinite(y))
        last = new THREE.Vector3(x, y, 0);
      pts.push(last.clone());
    }
    const trail = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints(pts),
      new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.75 }),
    );
    trail.frustumCulled = false;
    this.scene.add(trail);
    return trail;
  }

  private addJoint(j: CustomRun["joints"][number]): JointView {
    const { unit, thick } = this;
    let obj: THREE.Object3D;
    if (j.kind === "spring") {
      obj = new THREE.Mesh(
        spiral(10, Math.max(unit * 1.1, 0.02), Math.max(unit * 0.18, 0.004)),
        mat(METAL, { metalness: 0.35 }),
      );
    } else {
      const rod = new THREE.Mesh(
        new THREE.CylinderGeometry(thick * 0.9, thick * 0.9, 1, 6),
        mat(INK),
      );
      obj = new THREE.Group();
      rod.position.y = 0.5;
      obj.add(rod);
    }
    this.scene.add(obj);
    if (j.b === null) {
      const pin = new THREE.Mesh(
        new THREE.IcosahedronGeometry(unit * 1.1, 1),
        mat(INK),
      );
      pin.position.set(j.x, j.y, 0);
      this.scene.add(pin);
    }
    return { j, obj };
  }

  // ------------------------------------------------------------ showing a moment

  look(view: LabView, aspect: number) {
    this.orbit.look(view, aspect);
  }

  pose(time: number, show: LabShow) {
    const { run, v } = this;
    const n = run.t.length;
    const hi = Math.min(n - 1, Math.max(0, upTo(run, time)));
    const lo = Math.max(0, hi - 1);
    const gap = run.t[hi] - run.t[lo];
    const k = gap > 0 ? Math.min(1, Math.max(0, (time - run.t[lo]) / gap)) : 0;
    const lerp = (key: string) => {
      const a = this.at(key, lo);
      const b = this.at(key, hi);
      return Number.isFinite(a) && Number.isFinite(b)
        ? a + (b - a) * k
        : Number.isFinite(b)
          ? b
          : a;
    };
    for (const b of this.bodies) {
      const override = this.placed.get(b.name);
      const x = override ? override.x : lerp(`${b.name}.x`);
      const y = override ? override.y : lerp(`${b.name}.y`);
      const alive = Number.isFinite(x) && Number.isFinite(y);
      b.mesh.visible = alive;
      if (!alive) {
        b.vel.object.visible = b.force.object.visible = false;
        if (b.trail) b.trail.visible = false;
        this.pos.delete(b.name);
        continue;
      }
      b.mesh.position.set(x, y, 0);
      b.mesh.rotation.set(0, 0, lerp(`${b.name}.angle`) || 0);
      this.pos.set(b.name, b.mesh.position);
      b.vel.object.visible = show.vectors && b.dynamic && !override;
      if (b.vel.object.visible)
        b.vel.set(
          b.mesh.position,
          v.set(lerp(`${b.name}.vx`), lerp(`${b.name}.vy`), 0),
          this.vScale,
        );
      const fx = lerp(`${b.name}.fx`);
      const fy = lerp(`${b.name}.fy`);
      b.force.object.visible =
        show.vectors && !override && (fx !== 0 || fy !== 0);
      if (b.force.object.visible)
        b.force.set(b.mesh.position, v.set(fx, fy, 0), this.fScale);
      if (b.trail) {
        b.trail.visible = show.trail && !override;
        b.trail.geometry.setDrawRange(b.born, Math.max(0, hi + 1 - b.born));
      }
    }
    for (const { j, obj } of this.joints) this.poseJoint(j, obj);
  }

  private poseJoint(j: JointView["j"], obj: THREE.Object3D) {
    const a = this.pos.get(j.a);
    const b = j.b === null ? this.tmp.set(j.x, j.y, 0) : this.pos.get(j.b);
    obj.visible = !!a && !!b;
    if (!a || !b) return;
    const v = this.v.subVectors(b, a);
    const len = v.length();
    obj.position.copy(a);
    if (j.kind === "spring") {
      obj.rotation.set(0, 0, Math.atan2(v.y, v.x));
      obj.scale.set(Math.max(len, 1e-4), 1, 1);
    } else {
      obj.quaternion.setFromUnitVectors(UP, v.normalize());
      obj.scale.set(1, Math.max(len, 1e-4), 1);
    }
  }

  // ------------------------------------------------------------ pointing at it

  /** The body under a ray, by name. */
  pick(ray: THREE.Raycaster): string | null {
    const hit = ray.intersectObjects(
      this.bodies.map((b) => b.mesh).filter((m) => m.visible),
      false,
    )[0];
    return hit ? (hit.object.userData.name as string) : null;
  }

  /** Where a ray meets the experiment's plane (z = 0). */
  planePoint(ray: THREE.Raycaster): Point | null {
    return ray.ray.intersectPlane(this.plane, this.hitPoint)
      ? { x: this.hitPoint.x, y: this.hitPoint.y }
      : null;
  }

  /** Ring the selected body. */
  setSelected(name: string | null) {
    for (const b of this.bodies) b.ring.visible = b.name === name;
  }

  /** Show a body somewhere else while it's dragged (at the start of the run). */
  place(name: string, x: number, y: number) {
    this.placed.set(name, { x, y });
  }

  /** The velocity handle on a body (null hides it); v is in m/s. */
  setHandle(name: string | null, vx: number, vy: number) {
    const { handle, handleArrow, unit } = this;
    const b = name ? this.byName.get(name) : null;
    const at0 = b && this.pos.get(b.name);
    handle.visible = !!at0;
    handleArrow.object.visible = false;
    if (!b || !at0) return;
    if (Math.hypot(vx, vy) < 1e-6) {
      // Nothing yet: the handle waits just to the right of the body, to be pulled out.
      const r = Math.max(b.size, unit * 2);
      handle.position.set(at0.x + r + unit * 3, at0.y, 0);
      return;
    }
    handle.position.set(at0.x + vx * this.vScale, at0.y + vy * this.vScale, 0);
    handleArrow.object.visible = true;
    handleArrow.set(at0, this.v.set(vx, vy, 0), this.vScale);
  }

  handleHit(ray: THREE.Raycaster): boolean {
    return (
      this.handle.visible && ray.intersectObject(this.handle, false).length > 0
    );
  }

  /** Where a body (or "__handle", the velocity handle) is now, for tests. */
  where(name: string): THREE.Vector3 | null {
    if (name === "__handle")
      return this.handle.visible ? this.handle.position : null;
    return this.pos.get(name) ?? null;
  }

  dispose() {
    disposeScene(this.scene);
  }
}
