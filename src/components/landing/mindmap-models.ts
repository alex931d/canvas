import * as THREE from "three";

/**
 * Low-poly models for the front-page mind map: few faces, flat shading,
 * built in code so they cost nothing to download. The molecules use real
 * bond angles (lengths scaled up) and the usual CPK colours: carbon dark
 * grey, oxygen red, hydrogen white.
 */
export type Built = { object: THREE.Object3D; update?: (t: number) => void };
export type ModelName = "plant" | "fruit" | "sun" | "water" | "co2" | "leaf" | "split" | "atp" | "fix" | "glucose" | "oxygen";

const ATOM = {
  C: { color: 0x3b3b40, r: 0.34 },
  O: { color: 0xe5432f, r: 0.36 },
  H: { color: 0xf4f2ee, r: 0.24 },
} as const;
type El = keyof typeof ATOM;

const BOND_COLOR = 0xb9b5ab;
/** Ångström to scene units. */
const A = 0.62;

function mat(color: number, extra: Partial<THREE.MeshStandardMaterialParameters> = {}) {
  return new THREE.MeshStandardMaterial({ color, roughness: 0.6, metalness: 0, flatShading: true, ...extra });
}

function atom(el: El, at: THREE.Vector3) {
  const m = new THREE.Mesh(new THREE.IcosahedronGeometry(ATOM[el].r, 1), mat(ATOM[el].color));
  m.position.copy(at);
  return m;
}

/** A bond from a to b; order 2 draws two thinner rods side by side. */
function bond(a: THREE.Vector3, b: THREE.Vector3, order = 1, side = new THREE.Vector3(0, 0, 1)) {
  const g = new THREE.Group();
  const dir = b.clone().sub(a);
  const len = dir.length();
  const mid = a.clone().add(b).multiplyScalar(0.5);
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize());
  const offs = order === 2 ? [-0.075, 0.075] : [0];
  const across = side.clone().cross(dir).normalize();
  if (across.lengthSq() < 1e-6) across.set(1, 0, 0);
  for (const o of offs) {
    const rod = new THREE.Mesh(new THREE.CylinderGeometry(order === 2 ? 0.055 : 0.075, order === 2 ? 0.055 : 0.075, len, 6), mat(BOND_COLOR));
    rod.quaternion.copy(q);
    rod.position.copy(mid).addScaledVector(across, o);
    g.add(rod);
  }
  return g;
}

type Spec = { atoms: [El, number, number, number][]; bonds: [number, number, number?][] };

function molecule(spec: Spec) {
  const g = new THREE.Group();
  const at = spec.atoms.map(([el, x, y, z]) => {
    const p = new THREE.Vector3(x, y, z).multiplyScalar(A);
    g.add(atom(el, p));
    return p;
  });
  for (const [i, j, order] of spec.bonds) g.add(bond(at[i], at[j], order ?? 1));
  return g;
}

// Water: O–H 0.96 Å, H–O–H 104.5°.
const HOH = (104.5 / 2) * (Math.PI / 180);
const WATER: Spec = {
  atoms: [
    ["O", 0, 0, 0],
    ["H", Math.sin(HOH) * 0.96 * 1.5, -Math.cos(HOH) * 0.96 * 1.5, 0],
    ["H", -Math.sin(HOH) * 0.96 * 1.5, -Math.cos(HOH) * 0.96 * 1.5, 0],
  ],
  bonds: [
    [0, 1],
    [0, 2],
  ],
};
// Carbon dioxide: straight, C=O 1.16 Å (drawn 1.5× longer so the bonds show).
const CO2: Spec = {
  atoms: [
    ["C", 0, 0, 0],
    ["O", 1.16 * 1.5, 0, 0],
    ["O", -1.16 * 1.5, 0, 0],
  ],
  bonds: [
    [0, 1, 2],
    [0, 2, 2],
  ],
};
// Oxygen gas: O=O 1.21 Å.
const O2: Spec = {
  atoms: [
    ["O", 0.6 * 1.5, 0, 0],
    ["O", -0.6 * 1.5, 0, 0],
  ],
  bonds: [[0, 1, 2]],
};

/** β-D-glucose as a chair-shaped ring: five carbons and one oxygen, with its OH groups and CH₂OH. */
function glucose() {
  const ring: El[] = ["O", "C", "C", "C", "C", "C"]; // O5, C1, C2, C3, C4, C5
  const R = 1.45 * 1.25;
  const pts = ring.map((_, i) => {
    const a = (i / 6) * Math.PI * 2;
    return [Math.cos(a) * R, (i % 2 ? 0.3 : -0.3) * 1.25, Math.sin(a) * R] as const;
  });
  const atoms: Spec["atoms"] = ring.map((el, i) => [el, ...pts[i]]);
  const bonds: Spec["bonds"] = ring.map((_, i) => [i, (i + 1) % 6]);
  // An OH oxygen on C1–C4, pointing outward (equatorial, as in the β form).
  for (const i of [1, 2, 3, 4]) {
    const [x, y, z] = pts[i];
    const k = 1.55;
    atoms.push(["O", x * k, y + (i % 2 ? 0.25 : -0.25), z * k]);
    bonds.push([i, atoms.length - 1]);
  }
  // C6 (the CH₂OH) on C5, then its oxygen.
  const [x5, y5, z5] = pts[5];
  atoms.push(["C", x5 * 1.6, y5 + 0.55, z5 * 1.6]);
  bonds.push([5, atoms.length - 1]);
  atoms.push(["O", x5 * 2.05, y5 + 1.45, z5 * 2.05]);
  bonds.push([atoms.length - 2, atoms.length - 1]);
  const g = molecule({ atoms, bonds });
  g.rotation.x = 0.55;
  return g;
}

function sun(): Built {
  const g = new THREE.Group();
  const core = new THREE.Mesh(
    new THREE.IcosahedronGeometry(0.62, 1),
    new THREE.MeshStandardMaterial({ flatShading: true, color: 0xffc83d, emissive: 0xffa20a, emissiveIntensity: 0.85, roughness: 0.6 }),
  );
  g.add(core);
  const rays = new THREE.Group();
  const rayMat = new THREE.MeshStandardMaterial({ flatShading: true, color: 0xffb21f, emissive: 0xff8a00, emissiveIntensity: 0.6, roughness: 0.5 });
  for (let i = 0; i < 12; i++) {
    const ray = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.42, 4), rayMat);
    const a = (i / 12) * Math.PI * 2;
    ray.position.set(Math.cos(a) * 0.92, Math.sin(a) * 0.92, 0);
    ray.rotation.z = a - Math.PI / 2;
    rays.add(ray);
  }
  g.add(rays);
  return {
    object: g,
    update(t) {
      rays.rotation.z = t * 0.5;
      const s = 1 + Math.sin(t * 2.4) * 0.05;
      core.scale.setScalar(s);
    },
  };
}

function leafShape() {
  const s = new THREE.Shape();
  s.moveTo(0, -1);
  s.bezierCurveTo(0.75, -0.55, 0.7, 0.5, 0, 1.05);
  s.bezierCurveTo(-0.7, 0.5, -0.75, -0.55, 0, -1);
  return s;
}

function leaf(): Built {
  const g = new THREE.Group();
  const blade = new THREE.Mesh(
    new THREE.ExtrudeGeometry(leafShape(), { depth: 0.08, bevelEnabled: false, curveSegments: 4 }),
    mat(0x3f9b4a, { roughness: 0.55 }),
  );
  blade.position.z = -0.025;
  g.add(blade);
  const vein = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.04, 2.0, 6), mat(0xa9d68a));
  vein.position.z = 0.07;
  g.add(vein);
  for (const [y, side] of [
    [-0.35, 1],
    [-0.35, -1],
    [0.15, 1],
    [0.15, -1],
    [0.55, 1],
    [0.55, -1],
  ] as const) {
    const v = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.022, 0.55, 6), mat(0xa9d68a));
    v.position.set(side * 0.2, y + 0.12, 0.07);
    v.rotation.z = -side * 0.95;
    g.add(v);
  }
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.045, 0.45, 6), mat(0x6f8f3a));
  stem.position.y = -1.18;
  g.add(stem);
  g.rotation.z = -0.5;
  return { object: g, update: (t) => (g.rotation.x = Math.sin(t * 1.3) * 0.18) };
}

function bolt(): Built {
  const s = new THREE.Shape();
  s.moveTo(0.15, 1);
  s.lineTo(-0.5, -0.05);
  s.lineTo(-0.05, -0.05);
  s.lineTo(-0.25, -1);
  s.lineTo(0.5, 0.15);
  s.lineTo(0.05, 0.15);
  s.lineTo(0.3, 1);
  s.closePath();
  const m = new THREE.Mesh(
    new THREE.ExtrudeGeometry(s, { depth: 0.22, bevelEnabled: true, bevelThickness: 0.05, bevelSize: 0.04, bevelSegments: 1 }),
    new THREE.MeshStandardMaterial({ flatShading: true, color: 0xffd23f, emissive: 0xff9f1a, emissiveIntensity: 0.55, roughness: 0.35 }),
  );
  m.position.z = -0.11;
  const g = new THREE.Group();
  g.add(m);
  return { object: g, update: (t) => ((m.material as THREE.MeshStandardMaterial).emissiveIntensity = 0.45 + Math.max(0, Math.sin(t * 5)) * 0.6) };
}

/** Water coming apart: the hydrogens drift off and back. */
function split(): Built {
  const g = new THREE.Group();
  const o = atom("O", new THREE.Vector3());
  g.add(o);
  const hs = [1, -1].map((side) => {
    const dir = new THREE.Vector3(side * Math.sin(HOH), -Math.cos(HOH), 0);
    const h = atom("H", dir.clone().multiplyScalar(0.96 * 1.5 * A));
    const b = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 1, 6), mat(BOND_COLOR));
    b.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
    g.add(h, b);
    return { h, b, dir };
  });
  const flash = new THREE.Mesh(
    new THREE.IcosahedronGeometry(0.16, 0),
    new THREE.MeshStandardMaterial({ flatShading: true, color: 0xfff1a8, emissive: 0xffd200, emissiveIntensity: 1, transparent: true }),
  );
  flash.position.y = 0.62;
  g.add(flash);
  return {
    object: g,
    update(t) {
      // 0 → together, 1 → apart, with a pause at each end.
      const k = THREE.MathUtils.smoothstep(Math.sin(t * 1.6), -0.4, 0.6);
      const d = (0.96 * 1.5 + k * 1.1) * A;
      for (const { h, b, dir } of hs) {
        h.position.copy(dir).multiplyScalar(d);
        const bl = 0.96 * 1.5 * A * (1 - k);
        b.visible = bl > 0.08;
        b.scale.y = Math.max(0.01, bl);
        b.position.copy(dir).multiplyScalar(bl / 2);
      }
      (flash.material as THREE.MeshStandardMaterial).opacity = k;
      flash.scale.setScalar(0.4 + k);
    },
  };
}

/** The Calvin cycle catching carbon dioxide: a looping arrow around a CO₂. */
function fix(): Built {
  const g = new THREE.Group();
  const ringMat = mat(0x2f8f7a, { roughness: 0.5 });
  const ring = new THREE.Mesh(new THREE.TorusGeometry(1.05, 0.08, 5, 18, Math.PI * 1.7), ringMat);
  const head = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.38, 5), ringMat);
  head.position.set(1.05, 0, 0);
  head.rotation.z = Math.PI;
  const loop = new THREE.Group();
  loop.add(ring, head);
  g.add(loop);
  const m = molecule(CO2);
  m.scale.setScalar(0.62);
  g.add(m);
  return {
    object: g,
    update(t) {
      loop.rotation.z = -t * 1.2;
      m.rotation.y = t * 0.8;
    },
  };
}

/** A faceted leaf blade, bent a little along its length. */
function bladeGeometry(len: number, width: number) {
  const s = new THREE.Shape();
  s.moveTo(0, 0);
  s.quadraticCurveTo(width, len * 0.45, 0, len);
  s.quadraticCurveTo(-width, len * 0.45, 0, 0);
  const g = new THREE.ExtrudeGeometry(s, { depth: 0.05, bevelEnabled: false, curveSegments: 3 });
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i);
    p.setZ(i, p.getZ(i) + (y / len) ** 2 * len * 0.35);
  }
  g.computeVertexNormals();
  return g;
}

/** A potted plant: a faceted pot, soil and a fan of leaves that sways. */
function plant(): Built {
  const g = new THREE.Group();
  const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.44, 0.78, 7), mat(0xc8673e));
  pot.position.y = -0.62;
  const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.66, 0.16, 7), mat(0xd77a4f));
  rim.position.y = -0.2;
  const soil = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.6, 0.05, 7), mat(0x5a3b26));
  soil.position.y = -0.13;
  g.add(pot, rim, soil);
  const crown = new THREE.Group();
  crown.position.y = -0.12;
  const greens = [0x3f9b4a, 0x4fae55, 0x358a41, 0x5fbd5e];
  const leaves = 7;
  for (let i = 0; i < leaves; i++) {
    const len = 0.95 + (i % 3) * 0.22;
    const leafMesh = new THREE.Mesh(bladeGeometry(len, 0.34), mat(greens[i % greens.length]));
    const holder = new THREE.Group();
    holder.rotation.y = (i / leaves) * Math.PI * 2;
    leafMesh.rotation.x = -0.55 - (i % 2) * 0.35;
    holder.add(leafMesh);
    crown.add(holder);
  }
  const middle = new THREE.Mesh(bladeGeometry(1.35, 0.3), mat(0x56b65a));
  crown.add(middle);
  g.add(crown);
  return { object: g, update: (t) => (crown.rotation.z = Math.sin(t * 1.1) * 0.06) };
}

/** A faceted orange with a stalk and a leaf: the sugar a plant stores. */
function fruit(): Built {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.IcosahedronGeometry(0.8, 1), mat(0xf08a24));
  body.scale.y = 0.9;
  const stalk = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.06, 0.22, 5), mat(0x6b4a2b));
  stalk.position.y = 0.78;
  const leafMesh = new THREE.Mesh(bladeGeometry(0.6, 0.22), mat(0x3f9b4a));
  leafMesh.position.set(0.04, 0.8, 0);
  leafMesh.rotation.z = -1.1;
  g.add(body, stalk, leafMesh);
  return { object: g };
}

export function buildModel(name: ModelName): Built {
  switch (name) {
    case "plant":
      return plant();
    case "fruit":
      return fruit();
    case "sun":
      return sun();
    case "water":
      return { object: molecule(WATER) };
    case "co2":
      return { object: molecule(CO2) };
    case "oxygen":
      return { object: molecule(O2) };
    case "glucose":
      return { object: glucose() };
    case "leaf":
      return leaf();
    case "atp":
      return bolt();
    case "split":
      return split();
    case "fix":
      return fix();
  }
}
