import * as THREE from "three";
import { cartHalf, sampleAt, TRACK, type Run } from "@/lib/lab/physics";

/*
 * The 3D scenes of the physics lab: one low-poly scene per experiment,
 * built from a run (see src/lib/lab/physics.ts) and posed for any moment
 * of it. Flat shading and few faces, to match the rest of the site.
 */

export type LabShow = { trail: boolean; vectors: boolean };
export type LabView = { yaw: number; pitch: number };

export type LabScene = {
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  /** Pose everything for time t. */
  pose: (t: number, show: LabShow) => void;
  /** Turn the camera around the scene's centre (radians). */
  look: (view: LabView, aspect: number) => void;
  dispose: () => void;
};

export const PAPER = 0xfbfaf7;
export const TEAL = 0x277c78;
export const ORANGE = 0xe0823a;
export const VECTOR = 0xc9502f;
export const VECTOR_X = 0x3f6fc4;
export const VECTOR_Y = 0x2f8f5a;
export const INK = 0x2a2a30;
export const WOOD = 0xb98a5a;
export const METAL = 0x8b8f98;

export const mat = (color: number, extra: Partial<THREE.MeshStandardMaterialParameters> = {}) =>
  new THREE.MeshStandardMaterial({ color, roughness: 0.62, metalness: 0, flatShading: true, ...extra });

export function lights(scene: THREE.Scene) {
  scene.add(new THREE.HemisphereLight(0xffffff, 0xd9d2c4, 1.5));
  const sun = new THREE.DirectionalLight(0xffffff, 1.6);
  sun.position.set(4, 8, 6);
  scene.add(sun);
}

/** An arrow from `from` along `v`, rebuilt cheaply each frame by scaling a unit arrow. */
export function makeArrow(color: number, thick: number) {
  const g = new THREE.Group();
  const m = mat(color);
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(thick, thick, 1, 6), m);
  const head = new THREE.Mesh(new THREE.ConeGeometry(thick * 2.6, thick * 6, 6), m);
  g.add(shaft, head);
  const up = new THREE.Vector3(0, 1, 0);
  const dir = new THREE.Vector3();
  return {
    object: g,
    set(from: THREE.Vector3, v: THREE.Vector3, scale: number) {
      const len = v.length() * scale;
      g.visible = len > thick * 3;
      if (!g.visible) return;
      dir.copy(v).normalize();
      g.position.copy(from);
      g.quaternion.setFromUnitVectors(up, dir);
      const headLen = Math.min(thick * 6, len * 0.5);
      shaft.scale.set(1, Math.max(0.0001, len - headLen), 1);
      shaft.position.y = (len - headLen) / 2;
      head.scale.setScalar(headLen / (thick * 6));
      head.position.y = len - headLen / 2;
    },
  };
}

/** A line through many points, drawn up to a count (for trails). */
export function makeTrail(points: THREE.Vector3[], color: number, opacity = 1) {
  const geo = new THREE.BufferGeometry().setFromPoints(points);
  const line = new THREE.Line(geo, new THREE.LineBasicMaterial({ color, transparent: opacity < 1, opacity }));
  return line;
}

/** The path still to come, as a row of dots (lines in WebGL are only a pixel wide). */
function makeDots(points: THREE.Vector3[], color: number, count = 90) {
  const step = Math.max(1, Math.floor(points.length / count));
  const picked = points.filter((_, i) => i % step === 0);
  const geo = new THREE.BufferGeometry().setFromPoints(picked);
  return new THREE.Points(geo, new THREE.PointsMaterial({ color, size: 3.5, sizeAttenuation: false }));
}

/** How many samples are at or before t. */
export function upTo(run: Run, t: number) {
  let lo = 0;
  let hi = run.t.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (run.t[mid] <= t) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

/**
 * A camera that orbits a target, far enough back to show `halfW` either
 * side of it and `halfH` above and below (with a little room).
 */
export function orbitCamera(target: THREE.Vector3, halfW: number, halfH: number, base: LabView) {
  const radius = Math.max(halfW, halfH);
  const camera = new THREE.PerspectiveCamera(32, 1.6, radius * 0.05, radius * 60);
  const look = (view: LabView, aspect: number) => {
    camera.aspect = aspect;
    const yaw = base.yaw + view.yaw;
    const pitch = Math.max(-0.2, Math.min(1.45, base.pitch + view.pitch));
    const tan = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    // Turned away from straight on, the scene's depth shows too: allow for it.
    const turned = Math.min(1, Math.abs(Math.sin(yaw)) + Math.abs(Math.sin(pitch)) * 0.6);
    const fit = (Math.max(halfH, halfW / aspect) * (1.18 + turned * 0.25)) / tan;
    camera.position.set(target.x + Math.sin(yaw) * Math.cos(pitch) * fit, target.y + Math.sin(pitch) * fit, target.z + Math.cos(yaw) * Math.cos(pitch) * fit);
    camera.lookAt(target);
    camera.near = fit * 0.05;
    camera.far = fit * 10;
    camera.updateProjectionMatrix();
  };
  return { camera, look };
}

/** A soft ground with a grid every `step`. */
export function ground(scene: THREE.Scene, cx: number, size: number, step: number, y = 0) {
  const g = new THREE.Mesh(new THREE.PlaneGeometry(size, size * 0.6), mat(0xefece4, { roughness: 0.95 }));
  g.rotation.x = -Math.PI / 2;
  g.position.set(cx, y - 0.0005 * size, 0);
  scene.add(g);
  const divisions = Math.max(2, Math.min(80, Math.round(size / step)));
  const grid = new THREE.GridHelper(divisions * step, divisions, 0xd8d3c8, 0xe3dfd6);
  grid.position.set(cx, y, 0);
  grid.scale.z = 0.6;
  scene.add(grid);
}

export function niceStep(span: number) {
  const raw = span / 10;
  const mag = 10 ** Math.floor(Math.log10(raw || 1));
  const n = raw / mag;
  return (n < 1.5 ? 1 : n < 3.5 ? 2 : n < 7.5 ? 5 : 10) * mag;
}

// ------------------------------------------------------------ projectile

function projectileScene(run: Run): LabScene {
  const scene = new THREE.Scene();
  lights(scene);
  const { maxX, maxY } = run.extent;
  const span = Math.max(maxX, maxY * 1.4, 2);
  const r = span * 0.018;
  const p = run.params;
  ground(scene, maxX / 2, span * 1.6, niceStep(span));

  // The launcher: a tower if it starts high, and a barrel at the angle.
  if (p.height > 0) {
    const tower = new THREE.Mesh(new THREE.BoxGeometry(r * 5, p.height, r * 5), mat(0xc9c2b3));
    tower.position.set(-r * 1.2, p.height / 2, 0);
    scene.add(tower);
  }
  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.9, r * 1.2, r * 7, 7), mat(INK));
  barrel.geometry.translate(0, r * 3.5 - r, 0);
  barrel.position.set(0, p.height, 0);
  barrel.rotation.z = -(Math.PI / 2 - (p.angle * Math.PI) / 180);
  const wheel = new THREE.Mesh(new THREE.CylinderGeometry(r * 1.6, r * 1.6, r * 1.2, 8), mat(WOOD));
  wheel.rotation.x = Math.PI / 2;
  wheel.position.set(-r * 0.6, p.height + r * 0.2, 0);
  scene.add(barrel, wheel);

  const pts = run.t.map((_, i) => new THREE.Vector3(run.ch.x[i], run.ch.y[i], 0));
  const ghost = makeDots(pts, 0xb9b2a3, 60);
  const trail = makeTrail(pts, TEAL);
  scene.add(ghost, trail);

  const ballMesh = new THREE.Mesh(new THREE.IcosahedronGeometry(r, 1), mat(ORANGE));
  scene.add(ballMesh);
  const flag = new THREE.Group();
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.12, r * 0.12, r * 6, 5), mat(INK));
  pole.position.y = r * 3;
  const cloth = new THREE.Mesh(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, r * 6, 0), new THREE.Vector3(r * 3, r * 5, 0), new THREE.Vector3(0, r * 4, 0)]), mat(VECTOR, { side: THREE.DoubleSide }));
  flag.add(pole, cloth);
  flag.position.set(run.ch.x[run.ch.x.length - 1], 0, 0);
  scene.add(flag);

  const vel = makeArrow(VECTOR, r * 0.28);
  const vx = makeArrow(VECTOR_X, r * 0.2);
  const vy = makeArrow(VECTOR_Y, r * 0.2);
  scene.add(vel.object, vx.object, vy.object);
  const vScale = (span * 0.22) / Math.max(1, p.speed);

  const target = new THREE.Vector3(maxX / 2, maxY / 2, 0);
  const cam = orbitCamera(target, maxX * 0.55 + r * 4, Math.max(maxY * 0.55, maxX * 0.12) + r * 2, { yaw: 0.0, pitch: 0.1 });
  const here = new THREE.Vector3();
  const v = new THREE.Vector3();
  return {
    scene,
    camera: cam.camera,
    look: cam.look,
    pose(t, show) {
      const s = sampleAt(run, t);
      here.set(s.x, s.y + r, 0);
      ballMesh.position.copy(here);
      ballMesh.rotation.z = -s.x / r;
      trail.visible = show.trail;
      ghost.visible = show.trail;
      trail.geometry.setDrawRange(0, upTo(run, t));
      flag.visible = t >= run.duration - 1e-6;
      vel.object.visible = vx.object.visible = vy.object.visible = show.vectors;
      if (show.vectors) {
        vel.set(here, v.set(s.vx, s.vy, 0), vScale);
        vx.set(here, v.set(s.vx, 0, 0), vScale);
        vy.set(here, v.set(0, s.vy, 0), vScale);
      }
    },
    dispose: () => disposeScene(scene),
  };
}

// ------------------------------------------------------------ pendulum

function pendulumScene(run: Run): LabScene {
  const scene = new THREE.Scene();
  lights(scene);
  const L = run.params.length;
  const r = L * 0.06 * Math.cbrt(run.params.mass);
  // A stand: a beam over two posts, standing on the ground below the swing.
  const floorY = -L - r * 2.5;
  ground(scene, 0, L * 4, niceStep(L * 3), floorY);
  const beam = new THREE.Mesh(new THREE.BoxGeometry(L * 1.4, L * 0.05, L * 0.12), mat(WOOD));
  beam.position.y = L * 0.04;
  const postGeo = new THREE.BoxGeometry(L * 0.05, -floorY + L * 0.06, L * 0.05);
  for (const sx of [-1, 1]) {
    const post = new THREE.Mesh(postGeo, mat(WOOD));
    post.position.set(sx * L * 0.68, (floorY + L * 0.06) / 2, 0);
    scene.add(post);
  }
  scene.add(beam);

  const string = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3(0, -L, 0)]), new THREE.LineBasicMaterial({ color: INK }));
  scene.add(string);
  const bob = new THREE.Mesh(new THREE.IcosahedronGeometry(r, 1), mat(METAL, { metalness: 0.3 }));
  scene.add(bob);

  const pts = run.t.map((_, i) => new THREE.Vector3(run.ch.bx[i], run.ch.by[i], 0));
  const trail = makeTrail(pts, TEAL, 0.9);
  scene.add(trail);
  // A dashed line straight down, to read the angle from.
  const plumb = new THREE.Line(
    new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3(0, -L * 1.05, 0)]),
    new THREE.LineDashedMaterial({ color: 0xb3ad9f, dashSize: L * 0.04, gapSize: L * 0.03 }),
  );
  plumb.computeLineDistances();
  scene.add(plumb);

  const vel = makeArrow(VECTOR, r * 0.18);
  scene.add(vel.object);
  const topSpeed = Math.max(...run.ch.omega.map(Math.abs)) * L || 1;

  const cam = orbitCamera(new THREE.Vector3(0, -L * 0.5, 0), L * 0.8, L * 0.62, { yaw: 0.25, pitch: 0.12 });
  const pos = string.geometry.attributes.position as THREE.BufferAttribute;
  const here = new THREE.Vector3();
  const v = new THREE.Vector3();
  return {
    scene,
    camera: cam.camera,
    look: cam.look,
    pose(t, show) {
      const s = sampleAt(run, t);
      here.set(s.bx, s.by, 0);
      bob.position.copy(here);
      pos.setXYZ(1, s.bx, s.by, 0);
      pos.needsUpdate = true;
      trail.visible = show.trail;
      // Only the last swing or so, so the trail doesn't pile up.
      const n = upTo(run, t);
      const keep = Math.round(run.t.length / 4);
      trail.geometry.setDrawRange(Math.max(0, n - keep), Math.min(n, keep));
      vel.object.visible = show.vectors;
      if (show.vectors) {
        const a = (s.angle * Math.PI) / 180;
        const speed = s.omega * L;
        vel.set(here, v.set(Math.cos(a) * speed, Math.sin(a) * speed, 0), (L * 0.45) / topSpeed);
      }
    },
    dispose: () => disposeScene(scene),
  };
}

// ------------------------------------------------------------ spring

export function spiral(turns: number, radius: number, tube: number) {
  const pts: THREE.Vector3[] = [];
  const n = turns * 10;
  for (let i = 0; i <= n; i++) {
    const a = (i / 10) * Math.PI * 2;
    pts.push(new THREE.Vector3(i / n, Math.cos(a) * radius, Math.sin(a) * radius));
  }
  return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), n * 2, tube, 5, false);
}

function springScene(run: Run): LabScene {
  const scene = new THREE.Scene();
  lights(scene);
  const A = Math.max(...run.ch.x.map(Math.abs));
  const side = 0.18 + 0.07 * Math.cbrt(run.params.mass);
  const wallX = -1.4;
  ground(scene, 0, 5, 0.25, -side / 2 - 0.02);
  const floor = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.04, 0.6), mat(0xd9d2c4));
  floor.position.set(0.2, -side / 2 - 0.02, 0);
  const wall = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.7, 0.6), mat(WOOD));
  wall.position.set(wallX - 0.04, 0.3 - side / 2, 0);
  scene.add(floor, wall);
  const coil = new THREE.Mesh(spiral(12, 0.07, 0.012), mat(METAL, { metalness: 0.35 }));
  coil.position.x = wallX;
  scene.add(coil);
  const block = new THREE.Mesh(new THREE.BoxGeometry(side, side, side), mat(TEAL));
  scene.add(block);
  // Where it rests, dashed.
  const rest = new THREE.Line(
    new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, -side / 2, 0.32), new THREE.Vector3(0, side * 1.6, 0.32)]),
    new THREE.LineDashedMaterial({ color: 0xb3ad9f, dashSize: 0.03, gapSize: 0.025 }),
  );
  rest.computeLineDistances();
  scene.add(rest);
  const vel = makeArrow(VECTOR, 0.012);
  vel.object.position.y = side * 0.8;
  scene.add(vel.object);
  const topV = Math.max(...run.ch.v.map(Math.abs)) || 1;

  const cam = orbitCamera(new THREE.Vector3(-0.2 + A * 0.2, 0.05, 0), 1.0 + A * 0.4, 0.35, { yaw: 0.3, pitch: 0.3 });
  const here = new THREE.Vector3();
  const v = new THREE.Vector3();
  return {
    scene,
    camera: cam.camera,
    look: cam.look,
    pose(t, show) {
      const s = sampleAt(run, t);
      const x = s.x;
      block.position.set(x + side / 2, 0, 0);
      coil.scale.x = 1.4 + x;
      vel.object.visible = show.vectors;
      if (show.vectors) vel.set(here.set(x + side / 2, side * 0.75, 0), v.set(s.v, 0, 0), 0.6 / topV);
    },
    dispose: () => disposeScene(scene),
  };
}

// ------------------------------------------------------------ collision

function cartMesh(m: number, color: number) {
  const g = new THREE.Group();
  const half = cartHalf(m);
  const body = new THREE.Mesh(new THREE.BoxGeometry(half * 2, 0.16, 0.26), mat(color));
  body.position.y = 0.13;
  g.add(body);
  for (const sx of [-1, 1])
    for (const sz of [-1, 1]) {
      const w = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.03, 8), mat(INK));
      w.rotation.x = Math.PI / 2;
      w.position.set(sx * (half - 0.06), 0.045, sz * 0.13);
      g.add(w);
    }
  return g;
}

function collisionScene(run: Run): LabScene {
  const scene = new THREE.Scene();
  lights(scene);
  ground(scene, 0, 9, 0.5, -0.02);
  const track = new THREE.Mesh(new THREE.BoxGeometry(TRACK * 2 + 0.4, 0.03, 0.42), mat(0xd9d2c4));
  track.position.y = -0.015;
  scene.add(track);
  for (const sz of [-1, 1]) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(TRACK * 2 + 0.4, 0.03, 0.03), mat(METAL));
    rail.position.set(0, 0.01, sz * 0.2);
    scene.add(rail);
  }
  const a = cartMesh(run.params.m1, TEAL);
  const b = cartMesh(run.params.m2, ORANGE);
  scene.add(a, b);
  const va = makeArrow(TEAL, 0.018);
  const vb = makeArrow(ORANGE, 0.018);
  scene.add(va.object, vb.object);
  const topV = Math.max(1, ...run.ch.v1.map(Math.abs), ...run.ch.v2.map(Math.abs));
  // A flash at the crash.
  const crash = run.events.find((e) => e.label === "Crash");
  const flash = new THREE.Mesh(new THREE.IcosahedronGeometry(0.12, 0), mat(0xffd23f, { emissive: 0xffa000, emissiveIntensity: 0.9, transparent: true }));
  scene.add(flash);
  const cam = orbitCamera(new THREE.Vector3(0, 0.1, 0), TRACK * 0.62, 0.4, { yaw: 0.0, pitch: 0.38 });
  const here = new THREE.Vector3();
  const v = new THREE.Vector3();
  const hide = (o: THREE.Object3D, x: number) => (o.visible = Math.abs(x) < TRACK + 0.45);
  return {
    scene,
    camera: cam.camera,
    look: cam.look,
    pose(t, show) {
      const s = sampleAt(run, t);
      a.position.x = s.x1;
      b.position.x = s.x2;
      hide(a, s.x1);
      hide(b, s.x2);
      va.object.visible = show.vectors && a.visible;
      vb.object.visible = show.vectors && b.visible;
      if (show.vectors) {
        va.set(here.set(s.x1, 0.32, 0), v.set(s.v1, 0, 0), 0.9 / topV);
        vb.set(here.set(s.x2, 0.32, 0), v.set(s.v2, 0, 0), 0.9 / topV);
      }
      const since = crash ? t - crash.t : -1;
      flash.visible = since >= 0 && since < 0.35;
      if (flash.visible && crash) {
        const at = sampleAt(run, crash.t);
        flash.position.set(at.x1 + cartHalf(run.params.m1), 0.14, 0);
        flash.scale.setScalar(0.6 + since * 6);
        (flash.material as THREE.MeshStandardMaterial).opacity = 1 - since / 0.35;
      }
    },
    dispose: () => disposeScene(scene),
  };
}

// ------------------------------------------------------------ orbit

function orbitScene(run: Run): LabScene {
  const scene = new THREE.Scene();
  lights(scene);
  const { minX, maxX, minY, maxY } = run.extent;
  const R = Math.max(Math.abs(minX), Math.abs(maxX), Math.abs(minY), Math.abs(maxY), 0.5);
  const starR = Math.min(0.22, 0.08 * Math.cbrt(run.params.star)) * Math.max(1, R / 2);
  const star = new THREE.Mesh(new THREE.IcosahedronGeometry(starR, 1), mat(0xffc83d, { emissive: 0xff9a0a, emissiveIntensity: 0.9 }));
  scene.add(star);
  const planet = new THREE.Mesh(new THREE.IcosahedronGeometry(starR * 0.45, 1), mat(0x3f6fc4));
  scene.add(planet);
  // The orbit lies in the x–z plane (the "floor"), seen from above at an angle.
  const pts = run.t.map((_, i) => new THREE.Vector3(run.ch.px[i], 0, -run.ch.py[i]));
  const ghost = makeDots(pts, 0xb9b2a3, 140);
  const trail = makeTrail(pts, TEAL);
  scene.add(ghost, trail);
  // Faint rings every AU, for scale.
  for (let au = 1; au <= Math.ceil(R); au++) {
    const ring = new THREE.Mesh(new THREE.RingGeometry(au - 0.004 * R, au + 0.004 * R, 64), new THREE.MeshBasicMaterial({ color: 0xe0dbcf, side: THREE.DoubleSide }));
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = -0.001;
    scene.add(ring);
  }
  const vel = makeArrow(VECTOR, starR * 0.12);
  scene.add(vel.object);
  const topV = Math.max(...run.ch.speed) || 1;
  const cx = (minX + maxX) / 2;
  const cz = -(minY + maxY) / 2;
  const half = Math.max(maxX - minX, maxY - minY) * 0.5 + starR * 2;
  const cam = orbitCamera(new THREE.Vector3(cx, 0, cz), half, half * 0.75, { yaw: 0, pitch: 0.95 });
  const here = new THREE.Vector3();
  const v = new THREE.Vector3();
  return {
    scene,
    camera: cam.camera,
    look: cam.look,
    pose(t, show) {
      const s = sampleAt(run, t);
      here.set(s.px, 0, -s.py);
      planet.position.copy(here);
      planet.rotation.y = t * 4;
      star.rotation.y = t * 0.6;
      trail.visible = ghost.visible = show.trail;
      trail.geometry.setDrawRange(0, upTo(run, t));
      vel.object.visible = show.vectors;
      if (show.vectors) {
        const i = Math.min(run.t.length - 1, upTo(run, t));
        const j = Math.max(0, i - 1);
        // Direction from the nearest samples; length from the speed.
        v.set(run.ch.px[i] - run.ch.px[j], 0, -(run.ch.py[i] - run.ch.py[j]));
        if (v.lengthSq() > 0) v.normalize().multiplyScalar(s.speed);
        vel.set(here, v, (R * 0.35) / topV);
      }
    },
    dispose: () => disposeScene(scene),
  };
}

export function disposeScene(scene: THREE.Scene) {
  scene.traverse((o) => {
    const m = o as THREE.Mesh;
    m.geometry?.dispose();
    const mats = Array.isArray(m.material) ? m.material : m.material ? [m.material] : [];
    for (const x of mats) x.dispose();
  });
}

export function buildLabScene(run: Run): LabScene {
  const s =
    run.sim === "projectile"
      ? projectileScene(run)
      : run.sim === "pendulum"
        ? pendulumScene(run)
        : run.sim === "spring"
          ? springScene(run)
          : run.sim === "collision"
            ? collisionScene(run)
            : orbitScene(run);
  s.scene.background = new THREE.Color(PAPER);
  return s;
}
