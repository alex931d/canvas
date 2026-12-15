import * as CANNON from "cannon-es";
import type { LuaEngine } from "wasmoon";
import type { Quantity, Readout } from "../physics";
import {
  type BodyInfo,
  type CustomRun,
  type JointInfo,
  LAB_LIMITS,
  type LabError,
  type Shape,
  STEPS_PER_SAMPLE,
  STEPS_PER_SECOND,
} from "./types";

/*
 * Running a custom experiment: its Lua code runs once to set the scene
 * (world, ball, box, spring, rod, force), then the Cannon physics engine
 * steps it STEPS_PER_SECOND times a second, calling the code's own
 * start(), update(t, dt) and hit(a, b) if it has them, and every
 * STEPS_PER_SAMPLE steps the state is written down. Everything is kept to
 * the flat x–y plane (the lab is seen side on), and the same code always
 * gives the same run (random numbers are seeded), so the board and the
 * editor agree.
 *
 * No DOM: it runs in a Web Worker in the browser (./worker.ts) and in Node
 * for the tests.
 */

type Spec = Record<string, unknown>;

/** A Lua error as a message, the line it's on and when in the run. */
export function luaError(e: unknown, t: number | null): LabError {
  const raw = e instanceof Error ? e.message : String(e);
  const line = /\[string "[^\n]*?"\]:(\d+):/.exec(raw);
  const message = raw
    .split("\n")[0]
    .replace(/^\[string "[^\n]*?"\]:\d+:\s*/, "")
    .trim();
  return {
    message: message || "Something went wrong in the code",
    line: line ? Number(line[1]) : null,
    t,
  };
}

class UserError extends Error {}
const fail = (msg: string): never => {
  throw new UserError(msg);
};

const isNum = (v: unknown): v is number =>
  typeof v === "number" && Number.isFinite(v);

function num(
  spec: Spec,
  key: string,
  what: string,
  def: number,
  min: number,
  max: number,
): number {
  const v = spec[key];
  if (v === undefined || v === null) return def;
  if (!isNum(v)) fail(`${what}: ${key} needs to be a number`);
  if ((v as number) < min || (v as number) > max)
    fail(`${what}: ${key} needs to be between ${min} and ${max}`);
  return v as number;
}
function bool(spec: Spec, key: string, what: string, def: boolean): boolean {
  const v = spec[key];
  if (v === undefined || v === null) return def;
  if (typeof v !== "boolean") fail(`${what}: ${key} is true or false`);
  return v as boolean;
}
function str(spec: Spec, key: string, what: string): string | null {
  const v = spec[key];
  if (v === undefined || v === null) return null;
  if (typeof v !== "string" && typeof v !== "number")
    fail(`${what}: ${key} needs to be a string`);
  return String(v);
}
function table(v: unknown, what: string, example: string): Spec {
  if (!v || typeof v !== "object" || Array.isArray(v))
    fail(`${what} needs a table, like ${example}`);
  return v as Spec;
}

const NAME = /^[A-Za-z_][\w -]{0,23}$/;
const fmt = (v: number) => {
  if (!Number.isFinite(v)) return "—";
  const a = Math.abs(v);
  const digits = a >= 100 ? 1 : a >= 1 ? 2 : 3;
  const r = Number(v.toFixed(digits));
  return (Object.is(r, -0) ? 0 : r).toLocaleString("en-US", {
    maximumFractionDigits: digits,
  });
};

type Live = {
  info: BodyInfo;
  body: CANNON.Body;
  /** The mass it pulls with (fixed bodies have no mass in Cannon). */
  mass: number;
  removed: boolean;
  /** Forces the code applies, for this step and for the arrows. */
  fx: number;
  fy: number;
  ch: Record<string, number[]>;
};

type Joint = JointInfo & {
  k: number;
  damping: number;
  constraint: CANNON.Constraint | null;
  anchor: CANNON.Body | null;
};
type Force = { on: string; fx: number; fy: number; from: number; to: number };

const Z = new CANNON.Vec3(0, 0, 1);

/** Run an experiment's code in a fresh Lua engine. */
export async function simulate(
  lua: LuaEngine,
  source: string,
): Promise<CustomRun> {
  const opts = {
    gravity: 9.81,
    ground: true,
    duration: 6,
    air: 0,
    G: 0,
    bounce: 0.3,
    friction: 0.3,
    playback: 1,
    unit: "s",
  };
  const output: string[] = [];
  const readouts = new Map<string, string>();
  const plots = new Map<string, number>();
  const plotCh = new Map<string, number[]>();
  const live = new Map<string, Live>();
  const order: Live[] = [];
  const joints: Joint[] = [];
  const forces: Force[] = [];
  let phase: "setup" | "run" = "setup";
  let stopped = false;
  let samples = 0;
  let time = 0;
  let world: CANNON.World | null = null;
  const t: number[] = [];
  const totals: Record<string, number[]> = {
    "total.ke": [],
    "total.pe": [],
    "total.energy": [],
  };
  const extent = {
    minX: Infinity,
    maxX: -Infinity,
    minY: Infinity,
    maxY: -Infinity,
  };
  const grow = (x: number, y: number, pad = 0) => {
    if (!Number.isFinite(x) || !Number.isFinite(y)) return;
    extent.minX = Math.min(extent.minX, x - pad);
    extent.maxX = Math.max(extent.maxX, x + pad);
    extent.minY = Math.min(extent.minY, y - pad);
    extent.maxY = Math.max(extent.maxY, y + pad);
  };

  // ---------------------------------------------------------------- materials
  // One material per (friction, bounce); against the ground a body uses its own values, between two bodies their average.
  const groundMat = new CANNON.Material("ground");
  const mats = new Map<
    string,
    { m: CANNON.Material; friction: number; bounce: number }
  >();
  const materialFor = (friction: number, bounce: number) => {
    const key = `${friction}|${bounce}`;
    const hit = mats.get(key);
    if (hit) return hit.m;
    const m = new CANNON.Material(key);
    const entry = { m, friction, bounce };
    mats.set(key, entry);
    if (world) addContacts(entry);
    return m;
  };
  const addContacts = (e: {
    m: CANNON.Material;
    friction: number;
    bounce: number;
  }) => {
    if (!world) return;
    world.addContactMaterial(
      new CANNON.ContactMaterial(groundMat, e.m, {
        friction: e.friction,
        restitution: e.bounce,
      }),
    );
    for (const o of mats.values())
      world.addContactMaterial(
        new CANNON.ContactMaterial(o.m, e.m, {
          friction: Math.sqrt(o.friction * e.friction),
          restitution: (o.bounce + e.bounce) / 2,
        }),
      );
  };

  // ---------------------------------------------------------------- bodies
  const pending: Spec[] = [];
  let auto = 0;

  const makeBody = (shape: Shape, raw: unknown): string => {
    const what = `${shape}{…}`;
    const spec = table(
      raw,
      what,
      shape === "ball"
        ? "ball { x = 0, y = 1 }"
        : "box { x = 0, y = 1, width = 1, height = 1 }",
    );
    if (live.size + pending.length >= LAB_LIMITS.bodies)
      fail(`An experiment can have up to ${LAB_LIMITS.bodies} bodies`);
    let name = str(spec, "name", what);
    if (name === null) {
      do name = `${shape}${++auto}`;
      while (live.has(name) || pending.some((p) => p.name === name));
    } else if (!NAME.test(name))
      fail(
        `${what}: a name is up to 24 letters, digits, spaces, _ or -, starting with a letter`,
      );
    else if (name === "ground")
      fail(`${what}: "ground" is the ground's name; pick another`);
    if (live.has(name) || pending.some((p) => p.name === name))
      fail(`There's already a body called "${name}"`);
    const full: Spec = { ...spec, name, shape };
    // Check everything now, so a mistake points at this line.
    readBody(full);
    if (phase === "setup") pending.push(full);
    else addBody(full);
    return name;
  };

  const readBody = (s: Spec) => {
    const shape = s.shape as Shape;
    const what = `${shape}{…}`;
    const r = shape === "ball" ? num(s, "radius", what, 0.25, 0.01, 50) : 0;
    const w = shape === "ball" ? r * 2 : num(s, "width", what, 0.5, 0.02, 200);
    const h = shape === "ball" ? r * 2 : num(s, "height", what, 0.5, 0.02, 200);
    const color =
      str(s, "color", what) ?? (shape === "ball" ? "orange" : "teal");
    return {
      shape,
      name: s.name as string,
      r,
      w,
      h,
      x: num(s, "x", what, 0, -1e5, 1e5),
      y: num(s, "y", what, shape === "ball" ? r : h / 2, -1e5, 1e5),
      angle: num(s, "angle", what, 0, -36000, 36000),
      vx: num(s, "vx", what, 0, -1e5, 1e5),
      vy: num(s, "vy", what, 0, -1e5, 1e5),
      mass: num(s, "mass", what, 1, 1e-9, 1e12),
      fixed: bool(s, "fixed", what, false),
      bounce: num(s, "bounce", what, opts.bounce, 0, 1),
      friction: num(s, "friction", what, opts.friction, 0, 5),
      color,
    };
  };

  const addBody = (s: Spec) => {
    const b = readBody(s);
    const moving = b.fixed && (b.vx !== 0 || b.vy !== 0);
    const depth = Math.min(1.5, Math.max(0.4, Math.min(b.w, b.h)));
    const body = new CANNON.Body({
      mass: b.fixed ? 0 : b.mass,
      type: b.fixed
        ? moving
          ? CANNON.Body.KINEMATIC
          : CANNON.Body.STATIC
        : CANNON.Body.DYNAMIC,
      shape:
        b.shape === "ball"
          ? new CANNON.Sphere(b.r)
          : new CANNON.Box(new CANNON.Vec3(b.w / 2, b.h / 2, depth / 2)),
      position: new CANNON.Vec3(b.x, b.y, 0),
      velocity: new CANNON.Vec3(b.vx, b.vy, 0),
      material: materialFor(b.friction, b.bounce),
    });
    body.quaternion.setFromAxisAngle(Z, (b.angle * Math.PI) / 180);
    body.linearFactor.set(1, 1, 0);
    body.angularFactor.set(0, 0, 1);
    body.linearDamping = 0;
    body.angularDamping = 0;
    world!.addBody(body);
    const info: BodyInfo = {
      name: b.name,
      shape: b.shape,
      w: b.w,
      h: b.h,
      color: b.color,
      fixed: b.fixed,
      mass: b.mass,
      born: samples,
      top: phase === "setup",
    };
    const ch: Record<string, number[]> = {};
    for (const k of ["x", "y", "angle", "vx", "vy", "speed", "ke", "fx", "fy"])
      ch[k] = new Array(samples).fill(NaN);
    const l: Live = {
      info,
      body,
      mass: b.mass,
      removed: false,
      fx: 0,
      fy: 0,
      ch,
    };
    live.set(b.name, l);
    order.push(l);
    grow(b.x, b.y, Math.max(b.w, b.h) / 2);
  };

  const find = (name: unknown, what: string): Live => {
    if (typeof name !== "string")
      fail(`${what} needs a body's name, like ${what}("ball", …)`);
    const l = live.get(name as string);
    if (!l) {
      if (phase === "setup" && pending.some((p) => p.name === name))
        fail(
          `${what}("${name}") only works once the experiment runs: use it in start() or update()`,
        );
      fail(`There's no body called "${name}"`);
    }
    if (l!.removed) fail(`"${name}" has been removed`);
    return l!;
  };

  // ---------------------------------------------------------------- joints
  const pendingJoints: Spec[] = [];
  const makeJoint = (kind: "spring" | "rod", raw: unknown) => {
    const what = `${kind}{…}`;
    const s = table(
      raw,
      what,
      kind === "spring"
        ? 'spring { a = "block", x = 0, y = 2, k = 20 }'
        : 'rod { a = "bob", x = 0, y = 3 }',
    );
    if (joints.length + pendingJoints.length >= LAB_LIMITS.joints)
      fail(
        `An experiment can have up to ${LAB_LIMITS.joints} springs and rods`,
      );
    if (typeof s.a !== "string")
      fail(`${what} needs a = the name of the body it holds`);
    if (s.b !== undefined && typeof s.b !== "string")
      fail(`${what}: b is the other body's name`);
    num(s, "k", what, 20, 0, 1e9);
    num(s, "damping", what, 0, 0, 1e6);
    if (s.length !== undefined) num(s, "length", what, 1, 0, 1e5);
    num(s, "x", what, 0, -1e5, 1e5);
    num(s, "y", what, 0, -1e5, 1e5);
    const full = { ...s, kind };
    if (phase === "setup") pendingJoints.push(full);
    else addJoint(full);
  };

  const addJoint = (s: Spec) => {
    const kind = s.kind as "spring" | "rod";
    const what = `${kind}{…}`;
    const a = find(s.a, what);
    const b = typeof s.b === "string" ? find(s.b, what) : null;
    const x = num(s, "x", what, 0, -1e5, 1e5);
    const y = num(s, "y", what, 0, -1e5, 1e5);
    const pb = b ? b.body.position : new CANNON.Vec3(x, y, 0);
    const natural = Math.hypot(
      pb.x - a.body.position.x,
      pb.y - a.body.position.y,
    );
    const length =
      s.length === undefined ? natural : num(s, "length", what, 1, 0, 1e5);
    const j: Joint = {
      kind,
      a: a.info.name,
      b: b ? b.info.name : null,
      x,
      y,
      length,
      k: num(s, "k", what, 20, 0, 1e9),
      damping: num(s, "damping", what, 0, 0, 1e6),
      constraint: null,
      anchor: null,
    };
    if (kind === "rod") {
      let other = b?.body;
      if (!other) {
        j.anchor = new CANNON.Body({
          mass: 0,
          type: CANNON.Body.STATIC,
          position: new CANNON.Vec3(x, y, 0),
        });
        world!.addBody(j.anchor);
        other = j.anchor;
      }
      const c = new CANNON.DistanceConstraint(a.body, other, length);
      c.collideConnected = false;
      world!.addConstraint(c);
      j.constraint = c;
    }
    if (!b) grow(x, y);
    joints.push(j);
  };

  // ---------------------------------------------------------------- the Lua side
  const g = lua.global;
  // No files, no other code, no clock: the same code always does the same thing.
  await lua.doString(
    "io = nil os = nil package = nil require = nil load = nil loadfile = nil dofile = nil debug = nil collectgarbage = nil math.randomseed(7)",
  );

  g.set("print", (...args: unknown[]) => {
    if (output.length < LAB_LIMITS.output)
      output.push(
        args
          .map((a) =>
            a === undefined || a === null
              ? "nil"
              : typeof a === "object"
                ? "table"
                : String(a),
          )
          .join("\t"),
      );
  });
  g.set("world", (raw: unknown) => {
    if (phase !== "setup")
      fail(
        "world{…} sets up the experiment: put it at the top, not inside a function",
      );
    const s = table(raw, "world{…}", "world { gravity = 9.81 }");
    opts.gravity = num(s, "gravity", "world{…}", opts.gravity, -1000, 1000);
    opts.ground = bool(s, "ground", "world{…}", opts.ground);
    opts.duration = num(
      s,
      "duration",
      "world{…}",
      opts.duration,
      0.5,
      LAB_LIMITS.duration,
    );
    opts.air = num(s, "air", "world{…}", opts.air, 0, 10);
    opts.G = num(s, "G", "world{…}", opts.G, 0, 1e12);
    opts.bounce = num(s, "bounce", "world{…}", opts.bounce, 0, 1);
    opts.friction = num(s, "friction", "world{…}", opts.friction, 0, 5);
    opts.playback = num(s, "playback", "world{…}", opts.playback, 0.01, 100);
    opts.unit = str(s, "unit", "world{…}")?.slice(0, 6) ?? opts.unit;
  });
  g.set("ball", (s: unknown) => makeBody("ball", s));
  g.set("box", (s: unknown) => makeBody("box", s));
  g.set("spring", (s: unknown) => makeJoint("spring", s));
  g.set("rod", (s: unknown) => makeJoint("rod", s));
  g.set("force", (raw: unknown) => {
    const s = table(raw, "force{…}", 'force { on = "ball", fx = 5, fy = 0 }');
    if (typeof s.on !== "string")
      fail("force{…} needs on = the name of the body it pushes");
    if (forces.length >= LAB_LIMITS.forces)
      fail(`An experiment can have up to ${LAB_LIMITS.forces} forces`);
    forces.push({
      on: s.on as string,
      fx: num(s, "fx", "force{…}", 0, -1e9, 1e9),
      fy: num(s, "fy", "force{…}", 0, -1e9, 1e9),
      from: num(s, "from", "force{…}", 0, 0, 1e5),
      to: num(s, "to", "force{…}", Infinity, 0, Infinity),
    });
  });
  g.set("get", (name: unknown) => {
    const l = find(name, "get");
    const p = l.body.position;
    const v = l.body.velocity;
    const e = new CANNON.Vec3();
    l.body.quaternion.toEuler(e);
    return {
      name: l.info.name,
      x: p.x,
      y: p.y,
      vx: v.x,
      vy: v.y,
      speed: Math.hypot(v.x, v.y),
      angle: (e.z * 180) / Math.PI,
      mass: l.mass,
      fixed: l.info.fixed,
    };
  });
  g.set("push", (name: unknown, fx: unknown, fy: unknown) => {
    const l = find(name, "push");
    if (!isNum(fx) || !isNum(fy ?? 0))
      fail(
        "push(name, fx, fy) needs two numbers: the force across and up, in newtons",
      );
    l.fx += fx as number;
    l.fy += (fy as number) ?? 0;
  });
  g.set("kick", (name: unknown, jx: unknown, jy: unknown) => {
    const l = find(name, "kick");
    if (!isNum(jx) || !isNum(jy ?? 0))
      fail("kick(name, jx, jy) needs two numbers: the impulse across and up");
    l.body.applyImpulse(new CANNON.Vec3(jx as number, (jy as number) ?? 0, 0));
  });
  g.set("move", (name: unknown, raw: unknown) => {
    const l = find(name, "move");
    const s = table(
      raw,
      "move",
      'move("ball", { x = 0, y = 2, vx = 0, vy = 0 })',
    );
    const p = l.body.position;
    const v = l.body.velocity;
    p.set(
      num(s, "x", "move", p.x, -1e5, 1e5),
      num(s, "y", "move", p.y, -1e5, 1e5),
      0,
    );
    v.set(
      num(s, "vx", "move", v.x, -1e5, 1e5),
      num(s, "vy", "move", v.y, -1e5, 1e5),
      0,
    );
    if (s.angle !== undefined)
      l.body.quaternion.setFromAxisAngle(
        Z,
        (num(s, "angle", "move", 0, -36000, 36000) * Math.PI) / 180,
      );
  });
  g.set("remove", (name: unknown) => {
    const l = find(name, "remove");
    l.removed = true;
    world?.removeBody(l.body);
    for (const j of joints)
      if (j.constraint && (j.a === l.info.name || j.b === l.info.name)) {
        world?.removeConstraint(j.constraint);
        j.constraint = null;
      }
  });
  g.set("plot", (label: unknown, value: unknown) => {
    if (typeof label !== "string" || !label.trim())
      fail('plot(label, value) needs a label, like plot("height", y)');
    if (!isNum(value)) fail(`plot("${label}", …) needs a number`);
    const key = (label as string).trim().slice(0, 30);
    if (!plots.has(key) && plots.size >= LAB_LIMITS.plots)
      fail(`An experiment can plot up to ${LAB_LIMITS.plots} things`);
    plots.set(key, value as number);
  });
  g.set("show", (label: unknown, value: unknown) => {
    if (typeof label !== "string" || !label.trim())
      fail('show(label, value) needs a label, like show("Range", x)');
    const key = (label as string).trim().slice(0, 40);
    if (!readouts.has(key) && readouts.size >= LAB_LIMITS.readouts)
      fail(`An experiment can show up to ${LAB_LIMITS.readouts} numbers`);
    readouts.set(
      key,
      isNum(value)
        ? fmt(value as number)
        : value === undefined || value === null
          ? "—"
          : String(value).slice(0, 60),
    );
  });
  g.set("stop", () => {
    stopped = true;
  });

  const done = (error: LabError | null): CustomRun => buildRun(error);

  // ---------------------------------------------------------------- set up
  try {
    await lua.doString(source);
  } catch (e) {
    return done(luaError(e, null));
  }
  world = new CANNON.World({ gravity: new CANNON.Vec3(0, -opts.gravity, 0) });
  world.allowSleep = false;
  (world.solver as CANNON.GSSolver).iterations = 20;
  // Cannon caps friction at μ·m·g but applies that as an impulse each step:
  // scale the g it uses by the step, so sliding slows at μ·g as it should,
  // and average a box's corner contacts into one, so they don't add up.
  world.frictionGravity = new CANNON.Vec3(
    0,
    Math.abs(opts.gravity) / STEPS_PER_SECOND,
    0,
  );
  world.narrowphase.enableFrictionReduction = true;
  for (const m of mats.values()) addContacts(m);
  let groundBody: CANNON.Body | null = null;
  if (opts.ground) {
    groundBody = new CANNON.Body({
      mass: 0,
      type: CANNON.Body.STATIC,
      shape: new CANNON.Plane(),
      material: groundMat,
    });
    groundBody.quaternion.setFromAxisAngle(
      new CANNON.Vec3(1, 0, 0),
      -Math.PI / 2,
    );
    world.addBody(groundBody);
    grow(0, 0);
  }
  phase = "run";
  try {
    for (const s of pending) addBody(s);
    for (const s of pendingJoints) addJoint(s);
    for (const f of forces) find(f.on, "force");
  } catch (e) {
    return done(luaError(e, null));
  }

  const fn = (name: string) => {
    const f = g.get(name);
    return typeof f === "function" ? (f as (...a: unknown[]) => unknown) : null;
  };
  const update = fn("update");
  const hit = fn("hit");
  const startFn = fn("start");

  // Collisions, named, for hit(a, b).
  const nameOf = (b: CANNON.Body) =>
    b === groundBody
      ? "ground"
      : (order.find((l) => l.body === b)?.info.name ?? null);
  const contacts: [string, string][] = [];
  if (hit)
    world.addEventListener(
      "beginContact",
      (e: { bodyA: CANNON.Body; bodyB: CANNON.Body }) => {
        const a = nameOf(e.bodyA);
        const b = nameOf(e.bodyB);
        if (a && b && contacts.length < 64) contacts.push([a, b]);
      },
    );

  const record = () => {
    t.push(time);
    let ke = 0;
    let pe = 0;
    for (const l of order) {
      const { ch, body } = l;
      if (l.removed) {
        for (const k in ch) ch[k].push(NaN);
        continue;
      }
      const p = body.position;
      const v = body.velocity;
      const e = new CANNON.Vec3();
      body.quaternion.toEuler(e);
      const speed = Math.hypot(v.x, v.y);
      const k = l.info.fixed ? 0 : 0.5 * l.mass * speed * speed;
      ch.x.push(p.x);
      ch.y.push(p.y);
      ch.angle.push(e.z);
      ch.vx.push(v.x);
      ch.vy.push(v.y);
      ch.speed.push(speed);
      ch.ke.push(k);
      ch.fx.push(l.fx);
      ch.fy.push(l.fy);
      ke += k;
      if (!l.info.fixed) pe += l.mass * opts.gravity * p.y;
      grow(p.x, p.y, Math.max(l.info.w, l.info.h) / 2);
    }
    for (const j of joints) {
      if (j.kind !== "spring") continue;
      const a = live.get(j.a)!;
      const b = j.b ? live.get(j.b)! : null;
      if (a.removed || b?.removed) continue;
      const d = Math.hypot(
        (b ? b.body.position.x : j.x) - a.body.position.x,
        (b ? b.body.position.y : j.y) - a.body.position.y,
      );
      pe += 0.5 * j.k * (d - j.length) ** 2;
    }
    if (opts.G > 0)
      for (let i = 0; i < order.length; i++)
        for (let k = i + 1; k < order.length; k++) {
          const a = order[i];
          const b = order[k];
          if (a.removed || b.removed) continue;
          const r = Math.hypot(
            a.body.position.x - b.body.position.x,
            a.body.position.y - b.body.position.y,
          );
          if (r > 1e-9) pe -= (opts.G * a.mass * b.mass) / r;
        }
    totals["total.ke"].push(ke);
    totals["total.pe"].push(pe);
    totals["total.energy"].push(ke + pe);
    for (const [label, v] of plots) {
      let col = plotCh.get(label);
      if (!col) plotCh.set(label, (col = new Array(samples).fill(NaN)));
      col.push(v);
    }
    for (const [label, col] of plotCh)
      if (col.length < samples + 1) col.push(plots.get(label) ?? NaN);
    samples++;
  };

  const dt = 1 / STEPS_PER_SECOND;
  const steps = Math.round(opts.duration * STEPS_PER_SECOND);
  const forceVec = new CANNON.Vec3();
  try {
    if (startFn) startFn();
    for (let i = 0; i <= steps && !stopped; i++) {
      time = i * dt;
      for (const l of order) l.fx = l.fy = 0;
      if (update) update(time, dt);
      // Forces from the code: constant force{}s, then springs, pulls between masses and air.
      for (const f of forces) {
        if (time < f.from || time >= f.to) continue;
        const l = live.get(f.on);
        if (l && !l.removed) {
          l.fx += f.fx;
          l.fy += f.fy;
        }
      }
      if (i % STEPS_PER_SAMPLE === 0 || i === steps) record();
      if (i === steps) break;
      for (const l of order) {
        if (l.removed || l.info.fixed) continue;
        let fx = l.fx;
        let fy = l.fy;
        if (opts.air > 0) {
          const v = l.body.velocity;
          const sp = Math.hypot(v.x, v.y);
          fx -= opts.air * l.mass * sp * v.x;
          fy -= opts.air * l.mass * sp * v.y;
        }
        if (fx || fy) l.body.applyForce(forceVec.set(fx, fy, 0));
      }
      for (const j of joints) {
        if (j.kind !== "spring") continue;
        const a = live.get(j.a)!;
        const b = j.b ? live.get(j.b)! : null;
        if (a.removed || b?.removed) continue;
        const pa = a.body.position;
        const bx = b ? b.body.position.x : j.x;
        const by = b ? b.body.position.y : j.y;
        const dx = bx - pa.x;
        const dy = by - pa.y;
        const d = Math.hypot(dx, dy);
        if (d < 1e-9) continue;
        const ux = dx / d;
        const uy = dy / d;
        const rel =
          ((b ? b.body.velocity.x : 0) - a.body.velocity.x) * ux +
          ((b ? b.body.velocity.y : 0) - a.body.velocity.y) * uy;
        const f = j.k * (d - j.length) + j.damping * rel;
        if (!a.info.fixed) a.body.applyForce(forceVec.set(f * ux, f * uy, 0));
        if (b && !b.info.fixed)
          b.body.applyForce(forceVec.set(-f * ux, -f * uy, 0));
      }
      if (opts.G > 0)
        for (let m = 0; m < order.length; m++)
          for (let n = m + 1; n < order.length; n++) {
            const a = order[m];
            const b = order[n];
            if (a.removed || b.removed) continue;
            const dx = b.body.position.x - a.body.position.x;
            const dy = b.body.position.y - a.body.position.y;
            const r2 = dx * dx + dy * dy + 1e-6;
            const f = (opts.G * a.mass * b.mass) / r2;
            const r = Math.sqrt(r2);
            if (!a.info.fixed)
              a.body.applyForce(forceVec.set((f * dx) / r, (f * dy) / r, 0));
            if (!b.info.fixed)
              b.body.applyForce(forceVec.set((-f * dx) / r, (-f * dy) / r, 0));
          }
      world.step(dt);
      if (hit && contacts.length) {
        const seen = new Set<string>();
        for (const [a, b] of contacts.splice(0)) {
          const key = a < b ? `${a}|${b}` : `${b}|${a}`;
          if (seen.has(key)) continue;
          seen.add(key);
          hit(a, b);
        }
      }
    }
  } catch (e) {
    if (t.length === 0) record();
    return done(luaError(e instanceof UserError ? e : e, time));
  }
  return done(null);

  // ---------------------------------------------------------------- the run
  function buildRun(error: LabError | null): CustomRun {
    if (t.length === 0) {
      // Nothing ran: one sample of nothing, so views still have something to show.
      t.push(0);
      for (const col of Object.values(totals)) col.push(0);
    }
    const ch: Record<string, number[]> = {};
    const quantities: Quantity[] = [];
    for (const l of order) {
      const n = l.info.name;
      for (const [k, col] of Object.entries(l.ch)) ch[`${n}.${k}`] = col;
      if (l.info.fixed) continue;
      quantities.push(
        { key: `${n}.y`, label: `${n}: height`, unit: "m" },
        { key: `${n}.x`, label: `${n}: across`, unit: "m" },
        { key: `${n}.speed`, label: `${n}: speed`, unit: "m/s" },
        { key: `${n}.vx`, label: `${n}: velocity across`, unit: "m/s" },
        { key: `${n}.vy`, label: `${n}: velocity up`, unit: "m/s" },
        { key: `${n}.ke`, label: `${n}: kinetic energy`, unit: "J" },
      );
    }
    for (const [label, col] of plotCh) {
      while (col.length < t.length) col.push(NaN);
      ch[`plot:${label}`] = col;
      quantities.unshift({ key: `plot:${label}`, label, unit: "" });
    }
    Object.assign(ch, totals);
    quantities.push(
      { key: "total.ke", label: "Total kinetic energy", unit: "J" },
      { key: "total.pe", label: "Total potential energy", unit: "J" },
      { key: "total.energy", label: "Total energy", unit: "J" },
    );
    if (!Number.isFinite(extent.minX))
      Object.assign(extent, { minX: -2, maxX: 2, minY: 0, maxY: 2 });
    const readList: Readout[] = [...readouts].map(([label, value]) => ({
      label,
      value,
    }));
    return {
      sim: "custom",
      params: {},
      t,
      ch,
      duration: t[t.length - 1],
      readouts: readList,
      events: error && error.t !== null ? [{ t: error.t, label: "error" }] : [],
      extent,
      quantities,
      timeScale: opts.playback,
      timeUnit: opts.unit,
      bodies: order.map((l) => l.info),
      joints: joints.map(({ kind, a, b, x, y, length }) => ({
        kind,
        a,
        b,
        x,
        y,
        length,
      })),
      ground: opts.ground,
      gravity: opts.gravity,
      output,
      error,
    };
  }
}
