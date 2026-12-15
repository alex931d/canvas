import * as THREE from "three";
import { colorHex, type CustomRun } from "@/lib/lab/custom/types";
import {
  disposeScene,
  INK,
  type LabScene,
  type LabShow,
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

export type CustomScene = LabScene & {
  frame: Frame;
  /** The body under a ray, by name. */
  pick: (ray: THREE.Raycaster) => string | null;
  /** Where a ray meets the experiment's plane (z = 0). */
  planePoint: (ray: THREE.Raycaster) => { x: number; y: number } | null;
  /** Ring the selected body. */
  setSelected: (name: string | null) => void;
  /** Show a body somewhere else while it's dragged (at the start of the run). */
  place: (name: string, x: number, y: number) => void;
  /** The velocity handle on a body (null hides it); v is in m/s. */
  setHandle: (name: string | null, vx: number, vy: number) => void;
  handleHit: (ray: THREE.Raycaster) => boolean;
  /** Metres of arrow per m/s. */
  vScale: number;
  /** How big a pixel-ish thing should be: for handles and pins. */
  unit: number;
  /** Where a body (or "__handle", the velocity handle) is now, for tests. */
  where: (name: string) => THREE.Vector3 | null;
};

const FORCE = 0xe0823a;

/** The camera's frame for a run: everything it does, with room around it. */
export function frameOf(run: CustomRun): Frame {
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

export function buildCustomScene(
  run: CustomRun,
  frame: Frame = frameOf(run),
): CustomScene {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(PAPER);
  lights(scene);
  const span = Math.max(frame.halfW, frame.halfH) * 2;
  const unit = span * 0.012;
  if (run.ground) {
    // Deep enough to reach past the camera, so it doesn't end in a band across the bottom.
    const size = Math.max(span * 8, 12);
    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(size, size),
      mat(0xefece4, { roughness: 0.95 }),
    );
    floor.rotation.x = -Math.PI / 2;
    floor.position.set(frame.cx, -0.0005 * span, 0);
    scene.add(floor);
    const step = niceStep(span);
    const divisions = Math.max(2, Math.min(120, Math.round(size / step)));
    const grid = new THREE.GridHelper(
      divisions * step,
      divisions,
      0xd8d3c8,
      0xe3dfd6,
    );
    grid.position.set(Math.round(frame.cx / step) * step, 0, 0);
    scene.add(grid);
  }

  const n = run.t.length;
  const at = (key: string, i: number) => run.ch[key]?.[i] ?? NaN;

  // ------------------------------------------------------------ bodies
  type B = {
    name: string;
    size: number;
    mesh: THREE.Mesh;
    ring: THREE.Object3D;
    dynamic: boolean;
    vel: ReturnType<typeof makeArrow>;
    force: ReturnType<typeof makeArrow>;
    trail: THREE.Line | null;
    born: number;
  };
  const bodies: B[] = [];
  let maxSpeed = 0;
  let maxForce = 0;
  for (const b of run.bodies) {
    for (let i = 0; i < n; i++) {
      const sp = at(`${b.name}.speed`, i);
      if (!b.fixed && sp > maxSpeed) maxSpeed = sp;
      const f = Math.hypot(at(`${b.name}.fx`, i), at(`${b.name}.fy`, i));
      if (f > maxForce) maxForce = f;
    }
  }
  const vScale = (span * 0.16) / Math.max(1, maxSpeed);
  const fScale = (span * 0.14) / Math.max(1e-9, maxForce);
  const thick = Math.max(span * 0.0035, 0.002);

  let trails = 0;
  for (const b of run.bodies) {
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
    scene.add(mesh);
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
    const vel = makeArrow(VECTOR, thick);
    const force = makeArrow(FORCE, thick * 0.9);
    scene.add(vel.object, force.object);
    let trail: THREE.Line | null = null;
    if (!b.fixed && trails < 16) {
      trails++;
      const pts: THREE.Vector3[] = [];
      let last = new THREE.Vector3(
        at(`${b.name}.x`, b.born),
        at(`${b.name}.y`, b.born),
        0,
      );
      for (let i = 0; i < n; i++) {
        const x = at(`${b.name}.x`, i);
        const y = at(`${b.name}.y`, i);
        if (Number.isFinite(x) && Number.isFinite(y))
          last = new THREE.Vector3(x, y, 0);
        pts.push(last.clone());
      }
      trail = new THREE.Line(
        new THREE.BufferGeometry().setFromPoints(pts),
        new THREE.LineBasicMaterial({
          color,
          transparent: true,
          opacity: 0.75,
        }),
      );
      trail.frustumCulled = false;
      scene.add(trail);
    }
    bodies.push({
      name: b.name,
      size: b.shape === "ball" ? r : Math.max(b.w, b.h) / 2,
      mesh,
      ring,
      dynamic: !b.fixed,
      vel,
      force,
      trail,
      born: b.born,
    });
  }
  const byName = new Map(bodies.map((b) => [b.name, b]));

  // ------------------------------------------------------------ springs, rods and pins
  const up = new THREE.Vector3(0, 1, 0);
  const joints = run.joints.map((j) => {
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
    scene.add(obj);
    if (j.b === null) {
      const pin = new THREE.Mesh(
        new THREE.IcosahedronGeometry(unit * 1.1, 1),
        mat(INK),
      );
      pin.position.set(j.x, j.y, 0);
      scene.add(pin);
    }
    return { j, obj };
  });

  // ------------------------------------------------------------ the handle on a velocity arrow
  const handle = new THREE.Mesh(
    new THREE.IcosahedronGeometry(unit * 1.4, 1),
    mat(VECTOR_X),
  );
  handle.visible = false;
  const handleArrow = makeArrow(VECTOR_X, thick * 1.1);
  handleArrow.object.visible = false;
  scene.add(handle, handleArrow.object);

  const cam = orbitCamera(
    new THREE.Vector3(frame.cx, frame.cy, 0),
    frame.halfW,
    frame.halfH,
    { yaw: 0, pitch: 0.1 },
  );
  const placed = new Map<string, { x: number; y: number }>();
  const pos = new Map<string, THREE.Vector3>();
  const tmp = new THREE.Vector3();
  const v = new THREE.Vector3();

  const pose = (time: number, show: LabShow) => {
    const hi = Math.min(n - 1, Math.max(0, upTo(run, time)));
    const lo = Math.max(0, hi - 1);
    const span01 = run.t[hi] - run.t[lo];
    const k =
      span01 > 0 ? Math.min(1, Math.max(0, (time - run.t[lo]) / span01)) : 0;
    const lerp = (key: string) => {
      const a = at(key, lo);
      const b = at(key, hi);
      return Number.isFinite(a) && Number.isFinite(b)
        ? a + (b - a) * k
        : Number.isFinite(b)
          ? b
          : a;
    };
    for (const b of bodies) {
      const override = placed.get(b.name);
      let x = lerp(`${b.name}.x`);
      let y = lerp(`${b.name}.y`);
      if (override) {
        x = override.x;
        y = override.y;
      }
      const alive = Number.isFinite(x) && Number.isFinite(y);
      b.mesh.visible = alive;
      if (!alive) {
        b.vel.object.visible = b.force.object.visible = false;
        if (b.trail) b.trail.visible = false;
        pos.delete(b.name);
        continue;
      }
      b.mesh.position.set(x, y, 0);
      b.mesh.rotation.set(0, 0, lerp(`${b.name}.angle`) || 0);
      pos.set(b.name, b.mesh.position);
      b.vel.object.visible = show.vectors && b.dynamic && !override;
      if (b.vel.object.visible)
        b.vel.set(
          b.mesh.position,
          v.set(lerp(`${b.name}.vx`), lerp(`${b.name}.vy`), 0),
          vScale,
        );
      const fx = lerp(`${b.name}.fx`);
      const fy = lerp(`${b.name}.fy`);
      b.force.object.visible =
        show.vectors && !override && (fx !== 0 || fy !== 0);
      if (b.force.object.visible)
        b.force.set(b.mesh.position, v.set(fx, fy, 0), fScale);
      if (b.trail) {
        b.trail.visible = show.trail && !override;
        const from = b.born;
        b.trail.geometry.setDrawRange(from, Math.max(0, hi + 1 - from));
      }
    }
    for (const { j, obj } of joints) {
      const a = pos.get(j.a);
      const b = j.b === null ? tmp.set(j.x, j.y, 0) : pos.get(j.b);
      obj.visible = !!a && !!b;
      if (!a || !b) continue;
      v.subVectors(b, a);
      const len = v.length();
      obj.position.copy(a);
      if (j.kind === "spring") {
        obj.rotation.set(0, 0, Math.atan2(v.y, v.x));
        obj.scale.set(Math.max(len, 1e-4), 1, 1);
      } else {
        obj.quaternion.setFromUnitVectors(up, v.normalize());
        obj.scale.set(1, Math.max(len, 1e-4), 1);
      }
    }
  };

  const bodyMeshes = bodies.map((b) => b.mesh);
  const plane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);
  const hitPoint = new THREE.Vector3();
  return {
    scene,
    camera: cam.camera,
    look: cam.look,
    pose,
    frame,
    vScale,
    unit,
    pick(ray) {
      const hit = ray.intersectObjects(
        bodyMeshes.filter((m) => m.visible),
        false,
      )[0];
      return hit ? (hit.object.userData.name as string) : null;
    },
    planePoint(ray) {
      return ray.ray.intersectPlane(plane, hitPoint)
        ? { x: hitPoint.x, y: hitPoint.y }
        : null;
    },
    setSelected(name) {
      for (const b of bodies) b.ring.visible = b.name === name;
    },
    place(name, x, y) {
      placed.set(name, { x, y });
    },
    setHandle(name, vx, vy) {
      const b = name ? byName.get(name) : null;
      const at0 = b && pos.get(b.name);
      handle.visible = !!at0;
      handleArrow.object.visible = false;
      if (!b || !at0) return;
      const speed = Math.hypot(vx, vy);
      if (speed < 1e-6) {
        // Nothing yet: the handle waits just to the right of the body, to be pulled out.
        const r = Math.max(b.size, unit * 2);
        handle.position.set(at0.x + r + unit * 3, at0.y, 0);
        return;
      }
      handle.position.set(at0.x + vx * vScale, at0.y + vy * vScale, 0);
      handleArrow.object.visible = true;
      handleArrow.set(at0, v.set(vx, vy, 0), vScale);
    },
    where: (name) =>
      name === "__handle"
        ? handle.visible
          ? handle.position
          : null
        : (pos.get(name) ?? null),
    handleHit(ray) {
      return handle.visible && ray.intersectObject(handle, false).length > 0;
    },
    dispose: () => disposeScene(scene),
  };
}
