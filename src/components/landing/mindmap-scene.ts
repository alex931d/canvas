import * as THREE from "three";

/*
 * The WebGL side of MindmapPlayground: a small mind map floating in 3D.
 * The centre is shown; every other idea is a "?" orb. Click one and it
 * pops open: it takes its branch's colour, its words appear, and the ideas
 * under it grow out of it on new lines. Drag to spin the map. Finding the
 * last one sets off a little burst of colour.
 *
 * Loaded on demand (three.js is big), only where WebGL works.
 */

/** `model` is a .glb shown in place of the orb once the idea is open. */
export type PlayIdea = { label: string; model?: string; children?: PlayIdea[] };
export type MindmapScene = {
  resize: (w: number, h: number) => void;
  setRunning: (on: boolean) => void;
  revealNext: () => string | null;
  revealAll: () => void;
  reset: () => void;
  dispose: () => void;
};
type Callbacks = { onReveal: (label: string, found: number, total: number) => void; onHover: (on: boolean) => void };

const PALETTE = ["#3f6fc4", "#c94736", "#277c78", "#d27a2c", "#7c5cc4", "#c4508a"];
const HIDDEN = new THREE.Color("#d8d3c8");
const INK = "#201f24";
const FONT = '"Public Sans Variable", ui-sans-serif, system-ui, sans-serif';

type Node = {
  idea: PlayIdea;
  depth: number;
  color: THREE.Color;
  parent: Node | null;
  children: Node[];
  /** Where it settles, in the map's own space. */
  home: THREE.Vector3;
  mesh: THREE.Mesh<THREE.IcosahedronGeometry, THREE.MeshStandardMaterial>;
  mark: THREE.Sprite;
  label: THREE.Sprite | null;
  line: THREE.Line<THREE.BufferGeometry, THREE.LineBasicMaterial> | null;
  /** 0 → 1 as it grows out of its parent; null until it may. */
  grow: number | null;
  revealed: boolean;
  /** 0 → 1 as it opens. */
  open: number;
  phase: number;
  hover: number;
  /** The idea's 3D model, once loaded; it takes the orb's place when open. */
  model: THREE.Object3D | null;
  /** How far above the centre the label sits. */
  lift: number;
};

const easeOutBack = (t: number) => {
  const c = 1.7;
  return 1 + (c + 1) * (t - 1) ** 3 + c * (t - 1) ** 2;
};

function textSprite(text: string, color: string, filled: boolean): THREE.Sprite {
  const scale = 3;
  const fontSize = 30 * scale;
  const c = document.createElement("canvas");
  const ctx = c.getContext("2d")!;
  ctx.font = `700 ${fontSize}px ${FONT}`;
  const w = Math.ceil(ctx.measureText(text).width + 44 * scale);
  const h = Math.ceil(fontSize * 1.75);
  c.width = w;
  c.height = h;
  ctx.font = `700 ${fontSize}px ${FONT}`;
  const r = h / 2;
  ctx.beginPath();
  ctx.roundRect(3 * scale, 3 * scale, w - 6 * scale, h - 6 * scale, r);
  ctx.fillStyle = filled ? color : "#fbfaf7";
  ctx.fill();
  ctx.lineWidth = 3 * scale;
  ctx.strokeStyle = color;
  ctx.stroke();
  ctx.fillStyle = filled ? "#ffffff" : INK;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(text, w / 2, h / 2 + scale);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false });
  const s = new THREE.Sprite(mat);
  const height = 0.52;
  s.scale.set((height * w) / h, height, 1);
  s.renderOrder = 10;
  return s;
}

function markSprite(): THREE.Sprite {
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const ctx = c.getContext("2d")!;
  ctx.font = `800 84px ${FONT}`;
  ctx.fillStyle = "#6b6a72";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("?", 64, 70);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false }));
  s.renderOrder = 5;
  return s;
}

export function createMindmapScene(canvas: HTMLCanvasElement, root: PlayIdea, cb: Callbacks, calm: boolean): MindmapScene {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 100);
  camera.position.set(0, 1.4, 12.5);
  camera.lookAt(0, 0, 0);
  scene.add(new THREE.AmbientLight(0xffffff, 1.6));
  const sun = new THREE.DirectionalLight(0xffffff, 1.6);
  sun.position.set(4, 6, 8);
  scene.add(sun);
  const world = new THREE.Group();
  scene.add(world);

  // A soft dust of dots around it, for depth.
  {
    const n = 220;
    const pos = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const v = new THREE.Vector3().randomDirection().multiplyScalar(5 + Math.random() * 6);
      pos.set([v.x, v.y * 0.6, v.z], i * 3);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    world.add(new THREE.Points(g, new THREE.PointsMaterial({ color: 0xc9c3b6, size: 0.05, transparent: true, opacity: 0.8 })));
  }

  // The ideas.
  const nodes: Node[] = [];
  const make = (idea: PlayIdea, depth: number, parent: Node | null, color: THREE.Color): Node => {
    const r = depth === 0 ? 0.78 : depth === 1 ? 0.42 : 0.3;
    const mat = new THREE.MeshStandardMaterial({ color: depth === 0 ? color : HIDDEN, roughness: 0.45, metalness: 0.05 });
    const mesh = new THREE.Mesh(new THREE.IcosahedronGeometry(r, 3), mat);
    const mark = markSprite();
    mark.scale.setScalar(r * 1.5);
    const node: Node = {
      idea,
      depth,
      color,
      parent,
      children: [],
      home: new THREE.Vector3(),
      mesh,
      mark,
      label: null,
      line: null,
      grow: null,
      revealed: depth === 0,
      open: depth === 0 ? 1 : 0,
      phase: Math.random() * Math.PI * 2,
      hover: 0,
      model: null,
      lift: depth === 0 ? 1.15 : depth === 1 ? 0.78 : 0.62,
    };
    mesh.userData.node = node;
    nodes.push(node);
    (idea.children ?? []).forEach((c, i) => {
      const own = depth === 0 ? new THREE.Color(PALETTE[i % PALETTE.length]) : color;
      node.children.push(make(c, depth + 1, node, own));
    });
    return node;
  };
  const top = make(root, 0, null, new THREE.Color(INK));

  // Where they go: the branches round the centre, tilted, and their ideas fanned out beyond.
  top.children.forEach((b, i) => {
    const a = (i / top.children.length) * Math.PI * 2 + 0.3;
    b.home.set(Math.cos(a) * 3.6, (i % 2 ? -1 : 1) * 0.9 + Math.sin(a * 2) * 0.3, Math.sin(a) * 2.4);
    const out = b.home.clone().setY(0).normalize();
    const side = new THREE.Vector3(-out.z, 0, out.x);
    b.children.forEach((c, j) => {
      const spread = b.children.length === 1 ? 0 : (j / (b.children.length - 1) - 0.5) * 2;
      c.home
        .copy(b.home)
        .addScaledVector(out, 2.1)
        .addScaledVector(side, spread * 1.3)
        .add(new THREE.Vector3(0, spread * 0.7 + (b.home.y > 0 ? 0.5 : -0.5), 0));
    });
  });

  for (const n of nodes) {
    world.add(n.mesh);
    if (n.depth > 0) {
      world.add(n.mark);
      const g = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]);
      n.line = new THREE.Line(g, new THREE.LineBasicMaterial({ color: n.color, transparent: true, opacity: 0.0 }));
      world.add(n.line);
    }
    n.mesh.visible = n.depth === 0;
    n.mark.visible = false;
  }
  top.label = textSprite(root.label, INK, true);
  top.label.scale.multiplyScalar(1.35);
  world.add(top.label);
  for (const c of top.children) c.grow = 0;

  // Real 3D models for the ideas that have one, loaded after the map is up.
  let gone = false;
  void (async () => {
    const want = nodes.filter((n) => n.idea.model);
    if (!want.length) return;
    const [{ GLTFLoader }, { MeshoptDecoder }] = await Promise.all([
      import("three/examples/jsm/loaders/GLTFLoader.js"),
      import("three/examples/jsm/libs/meshopt_decoder.module.js"),
    ]);
    const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
    await Promise.all(
      want.map(async (n) => {
        try {
          const gltf = await loader.loadAsync(n.idea.model!);
          if (gone) return;
          const obj = gltf.scene;
          // Only the meshes: the file's own lights and cameras would fight ours.
          const extra: THREE.Object3D[] = [];
          obj.traverse((o) => {
            if ((o as THREE.Light).isLight || (o as THREE.Camera).isCamera) extra.push(o);
          });
          for (const o of extra) o.removeFromParent();
          // Fit it to the orb: about as big, standing on the same centre.
          const r = n.mesh.geometry.parameters.radius;
          const box = new THREE.Box3().setFromObject(obj);
          const size = box.getSize(new THREE.Vector3());
          const fit = (r * (n.depth === 0 ? 2.9 : 2.6)) / Math.max(size.x, size.y, size.z);
          const centre = box.getCenter(new THREE.Vector3());
          const holder = new THREE.Group();
          obj.position.copy(centre).multiplyScalar(-fit);
          obj.scale.setScalar(fit);
          holder.add(obj);
          holder.visible = n.revealed;
          n.mesh.add(holder);
          n.model = holder;
          n.lift = (size.y * fit) / 2 + (n.depth === 0 ? 0.45 : 0.32);
          if (!running) renderer.render(scene, camera);
        } catch {
          // No model: the orb stays, which is fine.
        }
      }),
    );
  })();

  const total = nodes.length - 1;
  let found = 0;

  // Sparks when an idea opens.
  type Spark = { points: THREE.Points; vel: Float32Array; life: number };
  const sparks: Spark[] = [];
  const burst = (at: THREE.Vector3, color: THREE.Color, count = 26, speed = 2.6) => {
    if (calm) return;
    const pos = new Float32Array(count * 3);
    const vel = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      pos.set([at.x, at.y, at.z], i * 3);
      const v = new THREE.Vector3().randomDirection().multiplyScalar(speed * (0.5 + Math.random()));
      vel.set([v.x, v.y, v.z], i * 3);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    const points = new THREE.Points(g, new THREE.PointsMaterial({ color, size: 0.09, transparent: true, opacity: 1, depthWrite: false }));
    world.add(points);
    sparks.push({ points, vel, life: 1 });
  };

  const open = (n: Node) => {
    if (n.revealed || n.grow === null || n.grow < 0.6) return;
    n.revealed = true;
    n.open = calm ? 1 : 0;
    n.mesh.material.color.copy(n.color);
    n.label = textSprite(n.idea.label, `#${n.color.getHexString()}`, false);
    if (n.depth === 2) n.label.scale.multiplyScalar(0.85);
    world.add(n.label);
    for (const c of n.children) c.grow = calm ? 1 : 0;
    found++;
    burst(n.mesh.position.clone(), n.color);
    cb.onReveal(n.idea.label, found, total);
    if (found === total) {
      // The last one: colour everywhere.
      for (const m of nodes) burst(m.mesh.position.clone(), m.depth === 0 ? new THREE.Color(PALETTE[found % PALETTE.length]) : m.color, 14, 3.4);
    }
  };

  // Spinning: by dragging, drifting on its own when left alone.
  let spinY = 0.4;
  let spinX = 0.12;
  let velY = 0;
  let velX = 0;
  let dragging = false;
  let moved = 0;
  let last = { x: 0, y: 0 };
  let idle = 0;
  const pointer = new THREE.Vector2(-10, -10);
  const ray = new THREE.Raycaster();
  let hovered: Node | null = null;

  const pick = (): Node | null => {
    ray.setFromCamera(pointer, camera);
    const hits = ray.intersectObjects(
      nodes.filter((n) => n.mesh.visible && n.depth > 0).map((n) => n.mesh),
      false,
    );
    return (hits[0]?.object.userData.node as Node | undefined) ?? null;
  };
  const toPointer = (e: PointerEvent) => {
    const r = canvas.getBoundingClientRect();
    pointer.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
  };
  const onDown = (e: PointerEvent) => {
    dragging = true;
    moved = 0;
    last = { x: e.clientX, y: e.clientY };
    canvas.setPointerCapture(e.pointerId);
  };
  const onMove = (e: PointerEvent) => {
    toPointer(e);
    if (dragging) {
      const dx = e.clientX - last.x;
      const dy = e.clientY - last.y;
      moved += Math.abs(dx) + Math.abs(dy);
      last = { x: e.clientX, y: e.clientY };
      velY = dx * 0.006;
      velX = dy * 0.004;
      spinY += velY;
      spinX = Math.max(-0.5, Math.min(0.6, spinX + velX));
      idle = 0;
    }
  };
  const onUp = (e: PointerEvent) => {
    toPointer(e);
    if (dragging && moved < 6) {
      const n = pick();
      if (n) open(n);
    }
    dragging = false;
  };
  const onLeave = () => pointer.set(-10, -10);
  canvas.addEventListener("pointerdown", onDown);
  canvas.addEventListener("pointermove", onMove);
  canvas.addEventListener("pointerup", onUp);
  canvas.addEventListener("pointercancel", onUp);
  canvas.addEventListener("pointerleave", onLeave);

  let running = false;
  let baseZ = 12.5;
  let raf = 0;
  let prev = performance.now();
  const tmp = new THREE.Vector3();
  const frame = (now: number) => {
    raf = running ? requestAnimationFrame(frame) : 0;
    const dt = Math.min(0.05, (now - prev) / 1000);
    prev = now;
    const t = now / 1000;
    idle += dt;
    if (!dragging) {
      velY *= 0.94;
      velX *= 0.94;
      spinY += velY + (calm || idle < 2.5 ? 0 : dt * 0.12);
      spinX = Math.max(-0.5, Math.min(0.6, spinX + velX));
    }
    world.rotation.set(spinX, spinY, 0);

    for (const n of nodes) {
      if (n.grow !== null && n.grow < 1) n.grow = Math.min(1, n.grow + dt * 1.6);
      const g = n.grow === null ? 0 : easeOutBack(n.grow);
      const bob = calm ? 0 : Math.sin(t * 1.1 + n.phase) * 0.08;
      if (n.depth === 0) n.mesh.position.set(0, bob * 0.5, 0);
      else if (n.parent) n.mesh.position.copy(n.parent.mesh.position).lerp(n.home, g).add(tmp.set(0, bob, 0));
      n.mesh.visible = n.depth === 0 || n.grow !== null;
      if (n.revealed && n.open < 1) n.open = Math.min(1, n.open + dt * 3);
      n.hover += ((n === hovered ? 1 : 0) - n.hover) * Math.min(1, dt * 12);
      const pop = n.revealed ? 1 + Math.sin(n.open * Math.PI) * 0.35 : 1;
      const s = Math.max(0.001, (n.depth === 0 ? 1 : n.grow === null ? 0 : Math.min(1, n.grow * 1.4)) * pop * (1 + n.hover * 0.18));
      n.mesh.scale.setScalar(s);
      n.mesh.rotation.y = t * 0.4 + n.phase;
      if (n.model) {
        n.model.visible = n.revealed;
        n.mesh.material.visible = !n.revealed;
      }
      n.mark.visible = n.mesh.visible && !n.revealed;
      n.mark.position.copy(n.mesh.position);
      n.mark.scale.setScalar((n.depth === 1 ? 0.62 : 0.45) * s);
      if (n.label) {
        n.label.position.copy(n.mesh.position).add(tmp.set(0, n.lift, 0));
        (n.label.material as THREE.SpriteMaterial).opacity = n.depth === 0 ? 1 : n.open;
      }
      if (n.line && n.parent) {
        const p = n.line.geometry.attributes.position as THREE.BufferAttribute;
        p.setXYZ(0, n.parent.mesh.position.x, n.parent.mesh.position.y, n.parent.mesh.position.z);
        p.setXYZ(1, n.mesh.position.x, n.mesh.position.y, n.mesh.position.z);
        p.needsUpdate = true;
        n.line.material.opacity = n.grow === null ? 0 : (n.revealed ? 0.85 : 0.35) * Math.min(1, n.grow * 2);
      }
    }
    for (let i = sparks.length - 1; i >= 0; i--) {
      const s = sparks[i];
      s.life -= dt * 1.1;
      const p = s.points.geometry.attributes.position as THREE.BufferAttribute;
      for (let k = 0; k < p.count; k++) {
        p.setXYZ(k, p.getX(k) + s.vel[k * 3] * dt, p.getY(k) + s.vel[k * 3 + 1] * dt - (1 - s.life) * dt * 2, p.getZ(k) + s.vel[k * 3 + 2] * dt);
      }
      p.needsUpdate = true;
      (s.points.material as THREE.PointsMaterial).opacity = Math.max(0, s.life);
      if (s.life <= 0) {
        world.remove(s.points);
        s.points.geometry.dispose();
        (s.points.material as THREE.Material).dispose();
        sparks.splice(i, 1);
      }
    }

    // Ease the camera back so every open idea and its label stays in frame.
    const vt = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    const ht = vt * camera.aspect;
    let need = baseZ;
    for (const n of nodes) {
      if (!n.mesh.visible) continue;
      n.mesh.getWorldPosition(tmp);
      const halfW = n.label && n.open > 0.05 ? (n.depth === 1 ? 1.25 : 1.0) : 0.55;
      need = Math.max(need, tmp.z + (Math.abs(tmp.x) + halfW + 0.3) / ht, tmp.z + (Math.abs(tmp.y) + 1.1) / vt);
    }
    camera.position.z += (Math.min(need, baseZ * 1.9) - camera.position.z) * Math.min(1, dt * (calm ? 10 : 2.5));
    camera.updateProjectionMatrix();

    const h = dragging ? null : pick();
    if (h !== hovered) {
      hovered = h;
      cb.onHover(!!h && !h.revealed);
    }
    renderer.render(scene, camera);
  };

  const order = () => {
    // Breadth first: the branches, then what's under them.
    const out: Node[] = [];
    const q = [...top.children];
    while (q.length) {
      const n = q.shift()!;
      out.push(n);
      q.push(...n.children);
    }
    return out;
  };

  return {
    resize(w, h) {
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      // Pull back on narrow screens so it all fits.
      baseZ = w / h < 1 ? 12.5 / Math.max(0.55, w / h) : 12.5;
      camera.position.z = Math.max(camera.position.z, baseZ);
      camera.updateProjectionMatrix();
      if (!running) renderer.render(scene, camera);
    },
    setRunning(on) {
      if (on === running) return;
      running = on;
      if (on) {
        prev = performance.now();
        raf = requestAnimationFrame(frame);
      } else if (raf) cancelAnimationFrame(raf);
    },
    revealNext() {
      const n = order().find((m) => !m.revealed && m.grow !== null);
      if (!n) return null;
      n.grow = 1;
      open(n);
      return n.idea.label;
    },
    revealAll() {
      for (let guard = 0; guard < nodes.length; guard++) {
        const next = order().find((m) => !m.revealed);
        if (!next) break;
        next.grow = 1;
        if (next.parent && !next.parent.revealed) continue;
        open(next);
      }
    },
    reset() {
      found = 0;
      for (const n of nodes) {
        if (n.depth === 0) continue;
        n.revealed = false;
        n.open = 0;
        n.grow = n.depth === 1 ? 0 : null;
        n.mesh.material.color.copy(HIDDEN);
        if (n.label) {
          world.remove(n.label);
          (n.label.material as THREE.SpriteMaterial).map?.dispose();
          n.label.material.dispose();
          n.label = null;
        }
      }
    },
    dispose() {
      gone = true;
      running = false;
      if (raf) cancelAnimationFrame(raf);
      canvas.removeEventListener("pointerdown", onDown);
      canvas.removeEventListener("pointermove", onMove);
      canvas.removeEventListener("pointerup", onUp);
      canvas.removeEventListener("pointercancel", onUp);
      canvas.removeEventListener("pointerleave", onLeave);
      scene.traverse((o) => {
        const m = o as THREE.Mesh;
        m.geometry?.dispose();
        const mat = m.material as THREE.Material | THREE.Material[] | undefined;
        for (const x of Array.isArray(mat) ? mat : mat ? [mat] : []) {
          for (const v of Object.values(x)) if (v instanceof THREE.Texture) v.dispose();
          x.dispose();
        }
      });
      renderer.dispose();
    },
  };
}
