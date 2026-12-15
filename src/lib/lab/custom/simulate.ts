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
 * One Simulation per run: Simulation.run(lua, source). Its parts are
 * methods, so something new for the code to say is a method and a line in
 * installApi(). No DOM: it runs in a Web Worker in the browser
 * (./worker.ts) and in Node for the tests.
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

/** A mistake in how the code used the lab (a wrong field, an unknown body): its message is for the person. */
class UserError extends Error {}
const fail = (msg: string): never => {
  throw new UserError(msg);
};

const isNum = (v: unknown): v is number =>
  typeof v === "number" && Number.isFinite(v);

/** Reading a table the code passed in, checking each field as it goes. */
class Fields {
  constructor(
    private readonly spec: Spec,
    private readonly what: string,
  ) {}

  static of(v: unknown, what: string, example: string): Fields {
    if (!v || typeof v !== "object" || Array.isArray(v))
      fail(`${what} needs a table, like ${example}`);
    return new Fields(v as Spec, what);
  }

  get raw() {
    return this.spec;
  }

  has(key: string) {
    return this.spec[key] !== undefined && this.spec[key] !== null;
  }

  num(key: string, def: number, min: number, max: number): number {
    const v = this.spec[key];
    if (v === undefined || v === null) return def;
    if (!isNum(v)) fail(`${this.what}: ${key} needs to be a number`);
    if ((v as number) < min || (v as number) > max)
      fail(`${this.what}: ${key} needs to be between ${min} and ${max}`);
    return v as number;
  }

  bool(key: string, def: boolean): boolean {
    const v = this.spec[key];
    if (v === undefined || v === null) return def;
    if (typeof v !== "boolean") fail(`${this.what}: ${key} is true or false`);
    return v as boolean;
  }

  str(key: string): string | null {
    const v = this.spec[key];
    if (v === undefined || v === null) return null;
    if (typeof v !== "string" && typeof v !== "number")
      fail(`${this.what}: ${key} needs to be a string`);
    return String(v);
  }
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

/** A body in the running world. */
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
type Material = { m: CANNON.Material; friction: number; bounce: number };
type LuaFn = (...a: unknown[]) => unknown;

const Z = new CANNON.Vec3(0, 0, 1);
const CHANNELS = ["x", "y", "angle", "vx", "vy", "speed", "ke", "fx", "fy"];

export class Simulation {
  /** Run an experiment's code in a fresh Lua engine. */
  static async run(lua: LuaEngine, source: string): Promise<CustomRun> {
    return new Simulation(lua).run(source);
  }

  private readonly opts = {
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
  private readonly output: string[] = [];
  private readonly readouts = new Map<string, string>();
  private readonly plots = new Map<string, number>();
  private readonly plotCh = new Map<string, number[]>();
  private readonly live = new Map<string, Live>();
  private readonly order: Live[] = [];
  private readonly joints: Joint[] = [];
  private readonly forces: Force[] = [];
  private readonly pending: Spec[] = [];
  private readonly pendingJoints: Spec[] = [];
  private phase: "setup" | "run" = "setup";
  private stopped = false;
  private samples = 0;
  private time = 0;
  private auto = 0;
  private world: CANNON.World | null = null;
  private groundBody: CANNON.Body | null = null;
  private readonly t: number[] = [];
  private readonly totals: Record<string, number[]> = {
    "total.ke": [],
    "total.pe": [],
    "total.energy": [],
  };
  private readonly extent = {
    minX: Infinity,
    maxX: -Infinity,
    minY: Infinity,
    maxY: -Infinity,
  };
  // One material per (friction, bounce); against the ground a body uses its own values, between two bodies their average.
  private readonly groundMat = new CANNON.Material("ground");
  private readonly mats = new Map<string, Material>();
  private readonly contacts: [string, string][] = [];
  private readonly forceVec = new CANNON.Vec3();

  private constructor(private readonly lua: LuaEngine) {}

  // ---------------------------------------------------------------- the run, start to end

  private async run(source: string): Promise<CustomRun> {
    await this.installApi();
    try {
      await this.lua.doString(source);
    } catch (e) {
      return this.buildRun(luaError(e, null));
    }
    try {
      this.buildWorld();
    } catch (e) {
      return this.buildRun(luaError(e, null));
    }
    const update = this.luaFunction("update");
    const hit = this.luaFunction("hit");
    const start = this.luaFunction("start");
    if (hit) this.listenForContacts();

    const dt = 1 / STEPS_PER_SECOND;
    const steps = Math.round(this.opts.duration * STEPS_PER_SECOND);
    try {
      if (start) start();
      for (let i = 0; i <= steps && !this.stopped; i++) {
        this.time = i * dt;
        for (const l of this.order) l.fx = l.fy = 0;
        if (update) update(this.time, dt);
        this.addSteadyForces();
        if (i % STEPS_PER_SAMPLE === 0 || i === steps) this.record();
        if (i === steps) break;
        this.applyForces();
        this.world!.step(dt);
        if (hit) this.callHits(hit);
      }
    } catch (e) {
      if (this.t.length === 0) this.record();
      return this.buildRun(luaError(e, this.time));
    }
    return this.buildRun(null);
  }

  /** The scene the code set up, in Cannon: the world, the ground, bodies, springs and rods. */
  private buildWorld() {
    const world = new CANNON.World({
      gravity: new CANNON.Vec3(0, -this.opts.gravity, 0),
    });
    world.allowSleep = false;
    (world.solver as CANNON.GSSolver).iterations = 20;
    // Cannon caps friction at μ·m·g but applies that as an impulse each step:
    // scale the g it uses by the step, so sliding slows at μ·g as it should,
    // and average a box's corner contacts into one, so they don't add up.
    world.frictionGravity = new CANNON.Vec3(
      0,
      Math.abs(this.opts.gravity) / STEPS_PER_SECOND,
      0,
    );
    world.narrowphase.enableFrictionReduction = true;
    this.world = world;
    for (const m of this.mats.values()) this.addContacts(m);
    if (this.opts.ground) {
      const ground = new CANNON.Body({
        mass: 0,
        type: CANNON.Body.STATIC,
        shape: new CANNON.Plane(),
        material: this.groundMat,
      });
      ground.quaternion.setFromAxisAngle(
        new CANNON.Vec3(1, 0, 0),
        -Math.PI / 2,
      );
      world.addBody(ground);
      this.groundBody = ground;
      this.grow(0, 0);
    }
    this.phase = "run";
    for (const s of this.pending) this.addBody(s);
    for (const s of this.pendingJoints) this.addJoint(s);
    for (const f of this.forces) this.find(f.on, "force");
  }

  private luaFunction(name: string): LuaFn | null {
    const f = this.lua.global.get(name);
    return typeof f === "function" ? (f as LuaFn) : null;
  }

  // ---------------------------------------------------------------- what the code can call

  private async installApi() {
    // No files, no other code, no clock: the same code always does the same thing.
    await this.lua.doString(
      "io = nil os = nil package = nil require = nil load = nil loadfile = nil dofile = nil debug = nil collectgarbage = nil math.randomseed(7)",
    );
    const api: Record<string, LuaFn> = {
      print: (...args) => this.print(args),
      world: (t) => this.setWorld(t),
      ball: (t) => this.makeBody("ball", t),
      box: (t) => this.makeBody("box", t),
      spring: (t) => this.makeJoint("spring", t),
      rod: (t) => this.makeJoint("rod", t),
      force: (t) => this.addForce(t),
      get: (name) => this.get(name),
      push: (name, fx, fy) => this.push(name, fx, fy),
      kick: (name, jx, jy) => this.kick(name, jx, jy),
      move: (name, t) => this.move(name, t),
      remove: (name) => this.remove(name),
      plot: (label, value) => this.plot(label, value),
      show: (label, value) => this.show(label, value),
      stop: () => {
        this.stopped = true;
      },
    };
    for (const [name, fn] of Object.entries(api)) this.lua.global.set(name, fn);
  }

  private print(args: unknown[]) {
    if (this.output.length < LAB_LIMITS.output)
      this.output.push(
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
  }

  private setWorld(raw: unknown) {
    if (this.phase !== "setup")
      fail(
        "world{…} sets up the experiment: put it at the top, not inside a function",
      );
    const s = Fields.of(raw, "world{…}", "world { gravity = 9.81 }");
    const o = this.opts;
    o.gravity = s.num("gravity", o.gravity, -1000, 1000);
    o.ground = s.bool("ground", o.ground);
    o.duration = s.num("duration", o.duration, 0.5, LAB_LIMITS.duration);
    o.air = s.num("air", o.air, 0, 10);
    o.G = s.num("G", o.G, 0, 1e12);
    o.bounce = s.num("bounce", o.bounce, 0, 1);
    o.friction = s.num("friction", o.friction, 0, 5);
    o.playback = s.num("playback", o.playback, 0.01, 100);
    o.unit = s.str("unit")?.slice(0, 6) ?? o.unit;
  }

  private addForce(raw: unknown) {
    const s = Fields.of(
      raw,
      "force{…}",
      'force { on = "ball", fx = 5, fy = 0 }',
    );
    if (typeof s.raw.on !== "string")
      fail("force{…} needs on = the name of the body it pushes");
    if (this.forces.length >= LAB_LIMITS.forces)
      fail(`An experiment can have up to ${LAB_LIMITS.forces} forces`);
    this.forces.push({
      on: s.raw.on as string,
      fx: s.num("fx", 0, -1e9, 1e9),
      fy: s.num("fy", 0, -1e9, 1e9),
      from: s.num("from", 0, 0, 1e5),
      to: s.num("to", Infinity, 0, Infinity),
    });
  }

  private get(name: unknown) {
    const l = this.find(name, "get");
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
  }

  private push(name: unknown, fx: unknown, fy: unknown) {
    const l = this.find(name, "push");
    if (!isNum(fx) || !isNum(fy ?? 0))
      fail(
        "push(name, fx, fy) needs two numbers: the force across and up, in newtons",
      );
    l.fx += fx as number;
    l.fy += (fy as number) ?? 0;
  }

  private kick(name: unknown, jx: unknown, jy: unknown) {
    const l = this.find(name, "kick");
    if (!isNum(jx) || !isNum(jy ?? 0))
      fail("kick(name, jx, jy) needs two numbers: the impulse across and up");
    l.body.applyImpulse(new CANNON.Vec3(jx as number, (jy as number) ?? 0, 0));
  }

  private move(name: unknown, raw: unknown) {
    const l = this.find(name, "move");
    const s = Fields.of(
      raw,
      "move",
      'move("ball", { x = 0, y = 2, vx = 0, vy = 0 })',
    );
    const p = l.body.position;
    const v = l.body.velocity;
    p.set(s.num("x", p.x, -1e5, 1e5), s.num("y", p.y, -1e5, 1e5), 0);
    v.set(s.num("vx", v.x, -1e5, 1e5), s.num("vy", v.y, -1e5, 1e5), 0);
    if (s.has("angle"))
      l.body.quaternion.setFromAxisAngle(
        Z,
        (s.num("angle", 0, -36000, 36000) * Math.PI) / 180,
      );
  }

  private remove(name: unknown) {
    const l = this.find(name, "remove");
    l.removed = true;
    this.world?.removeBody(l.body);
    for (const j of this.joints)
      if (j.constraint && (j.a === l.info.name || j.b === l.info.name)) {
        this.world?.removeConstraint(j.constraint);
        j.constraint = null;
      }
  }

  private plot(label: unknown, value: unknown) {
    if (typeof label !== "string" || !label.trim())
      fail('plot(label, value) needs a label, like plot("height", y)');
    if (!isNum(value)) fail(`plot("${label}", …) needs a number`);
    const key = (label as string).trim().slice(0, 30);
    if (!this.plots.has(key) && this.plots.size >= LAB_LIMITS.plots)
      fail(`An experiment can plot up to ${LAB_LIMITS.plots} things`);
    this.plots.set(key, value as number);
  }

  private show(label: unknown, value: unknown) {
    if (typeof label !== "string" || !label.trim())
      fail('show(label, value) needs a label, like show("Range", x)');
    const key = (label as string).trim().slice(0, 40);
    if (!this.readouts.has(key) && this.readouts.size >= LAB_LIMITS.readouts)
      fail(`An experiment can show up to ${LAB_LIMITS.readouts} numbers`);
    this.readouts.set(
      key,
      isNum(value)
        ? fmt(value as number)
        : value === undefined || value === null
          ? "—"
          : String(value).slice(0, 60),
    );
  }

  // ---------------------------------------------------------------- materials

  private materialFor(friction: number, bounce: number) {
    const key = `${friction}|${bounce}`;
    const hit = this.mats.get(key);
    if (hit) return hit.m;
    const entry = { m: new CANNON.Material(key), friction, bounce };
    this.mats.set(key, entry);
    if (this.world) this.addContacts(entry);
    return entry.m;
  }

  private addContacts(e: Material) {
    const world = this.world;
    if (!world) return;
    world.addContactMaterial(
      new CANNON.ContactMaterial(this.groundMat, e.m, {
        friction: e.friction,
        restitution: e.bounce,
      }),
    );
    for (const o of this.mats.values())
      world.addContactMaterial(
        new CANNON.ContactMaterial(o.m, e.m, {
          friction: Math.sqrt(o.friction * e.friction),
          restitution: (o.bounce + e.bounce) / 2,
        }),
      );
  }

  // ---------------------------------------------------------------- bodies

  private makeBody(shape: Shape, raw: unknown): string {
    const what = `${shape}{…}`;
    const s = Fields.of(
      raw,
      what,
      shape === "ball"
        ? "ball { x = 0, y = 1 }"
        : "box { x = 0, y = 1, width = 1, height = 1 }",
    );
    if (this.live.size + this.pending.length >= LAB_LIMITS.bodies)
      fail(`An experiment can have up to ${LAB_LIMITS.bodies} bodies`);
    const taken = (n: string) =>
      this.live.has(n) || this.pending.some((p) => p.name === n);
    let name = s.str("name");
    if (name === null) {
      do name = `${shape}${++this.auto}`;
      while (taken(name));
    } else if (!NAME.test(name))
      fail(
        `${what}: a name is up to 24 letters, digits, spaces, _ or -, starting with a letter`,
      );
    else if (name === "ground")
      fail(`${what}: "ground" is the ground's name; pick another`);
    if (taken(name)) fail(`There's already a body called "${name}"`);
    const full: Spec = { ...s.raw, name, shape };
    // Check everything now, so a mistake points at this line.
    this.readBody(full);
    if (this.phase === "setup") this.pending.push(full);
    else this.addBody(full);
    return name;
  }

  private readBody(spec: Spec) {
    const shape = spec.shape as Shape;
    const s = new Fields(spec, `${shape}{…}`);
    const r = shape === "ball" ? s.num("radius", 0.25, 0.01, 50) : 0;
    const w = shape === "ball" ? r * 2 : s.num("width", 0.5, 0.02, 200);
    const h = shape === "ball" ? r * 2 : s.num("height", 0.5, 0.02, 200);
    return {
      shape,
      name: spec.name as string,
      r,
      w,
      h,
      x: s.num("x", 0, -1e5, 1e5),
      y: s.num("y", shape === "ball" ? r : h / 2, -1e5, 1e5),
      angle: s.num("angle", 0, -36000, 36000),
      vx: s.num("vx", 0, -1e5, 1e5),
      vy: s.num("vy", 0, -1e5, 1e5),
      mass: s.num("mass", 1, 1e-9, 1e12),
      fixed: s.bool("fixed", false),
      bounce: s.num("bounce", this.opts.bounce, 0, 1),
      friction: s.num("friction", this.opts.friction, 0, 5),
      color: s.str("color") ?? (shape === "ball" ? "orange" : "teal"),
    };
  }

  private addBody(spec: Spec) {
    const b = this.readBody(spec);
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
      material: this.materialFor(b.friction, b.bounce),
    });
    body.quaternion.setFromAxisAngle(Z, (b.angle * Math.PI) / 180);
    body.linearFactor.set(1, 1, 0);
    body.angularFactor.set(0, 0, 1);
    body.linearDamping = 0;
    body.angularDamping = 0;
    this.world!.addBody(body);
    const info: BodyInfo = {
      name: b.name,
      shape: b.shape,
      w: b.w,
      h: b.h,
      color: b.color,
      fixed: b.fixed,
      mass: b.mass,
      born: this.samples,
      top: this.phase === "setup",
    };
    const ch: Record<string, number[]> = {};
    for (const k of CHANNELS) ch[k] = new Array(this.samples).fill(NaN);
    const l: Live = {
      info,
      body,
      mass: b.mass,
      removed: false,
      fx: 0,
      fy: 0,
      ch,
    };
    this.live.set(b.name, l);
    this.order.push(l);
    this.grow(b.x, b.y, Math.max(b.w, b.h) / 2);
  }

  private find(name: unknown, what: string): Live {
    if (typeof name !== "string")
      fail(`${what} needs a body's name, like ${what}("ball", …)`);
    const l = this.live.get(name as string);
    if (!l) {
      if (this.phase === "setup" && this.pending.some((p) => p.name === name))
        fail(
          `${what}("${name}") only works once the experiment runs: use it in start() or update()`,
        );
      fail(`There's no body called "${name}"`);
    }
    if (l!.removed) fail(`"${name}" has been removed`);
    return l!;
  }

  // ---------------------------------------------------------------- springs and rods

  private makeJoint(kind: "spring" | "rod", raw: unknown) {
    const what = `${kind}{…}`;
    const s = Fields.of(
      raw,
      what,
      kind === "spring"
        ? 'spring { a = "block", x = 0, y = 2, k = 20 }'
        : 'rod { a = "bob", x = 0, y = 3 }',
    );
    if (this.joints.length + this.pendingJoints.length >= LAB_LIMITS.joints)
      fail(
        `An experiment can have up to ${LAB_LIMITS.joints} springs and rods`,
      );
    if (typeof s.raw.a !== "string")
      fail(`${what} needs a = the name of the body it holds`);
    if (s.raw.b !== undefined && typeof s.raw.b !== "string")
      fail(`${what}: b is the other body's name`);
    s.num("k", 20, 0, 1e9);
    s.num("damping", 0, 0, 1e6);
    if (s.has("length")) s.num("length", 1, 0, 1e5);
    s.num("x", 0, -1e5, 1e5);
    s.num("y", 0, -1e5, 1e5);
    const full = { ...s.raw, kind };
    if (this.phase === "setup") this.pendingJoints.push(full);
    else this.addJoint(full);
  }

  private addJoint(spec: Spec) {
    const kind = spec.kind as "spring" | "rod";
    const what = `${kind}{…}`;
    const s = new Fields(spec, what);
    const a = this.find(spec.a, what);
    const b = typeof spec.b === "string" ? this.find(spec.b, what) : null;
    const x = s.num("x", 0, -1e5, 1e5);
    const y = s.num("y", 0, -1e5, 1e5);
    const pb = b ? b.body.position : new CANNON.Vec3(x, y, 0);
    const natural = Math.hypot(
      pb.x - a.body.position.x,
      pb.y - a.body.position.y,
    );
    const length = s.has("length") ? s.num("length", 1, 0, 1e5) : natural;
    const j: Joint = {
      kind,
      a: a.info.name,
      b: b ? b.info.name : null,
      x,
      y,
      length,
      k: s.num("k", 20, 0, 1e9),
      damping: s.num("damping", 0, 0, 1e6),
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
        this.world!.addBody(j.anchor);
        other = j.anchor;
      }
      const c = new CANNON.DistanceConstraint(a.body, other, length);
      c.collideConnected = false;
      this.world!.addConstraint(c);
      j.constraint = c;
    }
    if (!b) this.grow(x, y);
    this.joints.push(j);
  }

  /** A spring's two ends (the other may be a point), or null if one has been removed. */
  private ends(j: Joint) {
    const a = this.live.get(j.a)!;
    const b = j.b ? this.live.get(j.b)! : null;
    if (a.removed || b?.removed) return null;
    return {
      a,
      b,
      bx: b ? b.body.position.x : j.x,
      by: b ? b.body.position.y : j.y,
    };
  }

  // ---------------------------------------------------------------- each step

  /** force{}s, while they're on. */
  private addSteadyForces() {
    for (const f of this.forces) {
      if (this.time < f.from || this.time >= f.to) continue;
      const l = this.live.get(f.on);
      if (l && !l.removed) {
        l.fx += f.fx;
        l.fy += f.fy;
      }
    }
  }

  /** The code's pushes, air, springs and pulls between masses, onto the bodies. */
  private applyForces() {
    const { air, G } = this.opts;
    const v3 = this.forceVec;
    for (const l of this.order) {
      if (l.removed || l.info.fixed) continue;
      let fx = l.fx;
      let fy = l.fy;
      if (air > 0) {
        const v = l.body.velocity;
        const sp = Math.hypot(v.x, v.y);
        fx -= air * l.mass * sp * v.x;
        fy -= air * l.mass * sp * v.y;
      }
      if (fx || fy) l.body.applyForce(v3.set(fx, fy, 0));
    }
    for (const j of this.joints) {
      if (j.kind !== "spring") continue;
      const e = this.ends(j);
      if (!e) continue;
      const { a, b } = e;
      const pa = a.body.position;
      const dx = e.bx - pa.x;
      const dy = e.by - pa.y;
      const d = Math.hypot(dx, dy);
      if (d < 1e-9) continue;
      const ux = dx / d;
      const uy = dy / d;
      const rel =
        ((b ? b.body.velocity.x : 0) - a.body.velocity.x) * ux +
        ((b ? b.body.velocity.y : 0) - a.body.velocity.y) * uy;
      const f = j.k * (d - j.length) + j.damping * rel;
      if (!a.info.fixed) a.body.applyForce(v3.set(f * ux, f * uy, 0));
      if (b && !b.info.fixed) b.body.applyForce(v3.set(-f * ux, -f * uy, 0));
    }
    if (G > 0)
      this.eachPair((a, b) => {
        const dx = b.body.position.x - a.body.position.x;
        const dy = b.body.position.y - a.body.position.y;
        const r2 = dx * dx + dy * dy + 1e-6;
        const f = (G * a.mass * b.mass) / r2;
        const r = Math.sqrt(r2);
        if (!a.info.fixed)
          a.body.applyForce(v3.set((f * dx) / r, (f * dy) / r, 0));
        if (!b.info.fixed)
          b.body.applyForce(v3.set((-f * dx) / r, (-f * dy) / r, 0));
      });
  }

  /** Every pair of bodies still in the experiment. */
  private eachPair(fn: (a: Live, b: Live) => void) {
    const o = this.order;
    for (let i = 0; i < o.length; i++)
      for (let k = i + 1; k < o.length; k++)
        if (!o[i].removed && !o[k].removed) fn(o[i], o[k]);
  }

  /** Collisions, by name, for hit(a, b). */
  private listenForContacts() {
    const nameOf = (b: CANNON.Body) =>
      b === this.groundBody
        ? "ground"
        : (this.order.find((l) => l.body === b)?.info.name ?? null);
    this.world!.addEventListener(
      "beginContact",
      (e: { bodyA: CANNON.Body; bodyB: CANNON.Body }) => {
        const a = nameOf(e.bodyA);
        const b = nameOf(e.bodyB);
        if (a && b && this.contacts.length < 64) this.contacts.push([a, b]);
      },
    );
  }

  private callHits(hit: LuaFn) {
    if (!this.contacts.length) return;
    const seen = new Set<string>();
    for (const [a, b] of this.contacts.splice(0)) {
      const key = a < b ? `${a}|${b}` : `${b}|${a}`;
      if (seen.has(key)) continue;
      seen.add(key);
      hit(a, b);
    }
  }

  // ---------------------------------------------------------------- writing it down

  private grow(x: number, y: number, pad = 0) {
    if (!Number.isFinite(x) || !Number.isFinite(y)) return;
    const e = this.extent;
    e.minX = Math.min(e.minX, x - pad);
    e.maxX = Math.max(e.maxX, x + pad);
    e.minY = Math.min(e.minY, y - pad);
    e.maxY = Math.max(e.maxY, y + pad);
  }

  private record() {
    this.t.push(this.time);
    const g = this.opts.gravity;
    let ke = 0;
    let pe = 0;
    for (const l of this.order) {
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
      if (!l.info.fixed) pe += l.mass * g * p.y;
      this.grow(p.x, p.y, Math.max(l.info.w, l.info.h) / 2);
    }
    for (const j of this.joints) {
      if (j.kind !== "spring") continue;
      const e = this.ends(j);
      if (!e) continue;
      const d = Math.hypot(
        e.bx - e.a.body.position.x,
        e.by - e.a.body.position.y,
      );
      pe += 0.5 * j.k * (d - j.length) ** 2;
    }
    const G = this.opts.G;
    if (G > 0)
      this.eachPair((a, b) => {
        const r = Math.hypot(
          a.body.position.x - b.body.position.x,
          a.body.position.y - b.body.position.y,
        );
        if (r > 1e-9) pe -= (G * a.mass * b.mass) / r;
      });
    this.totals["total.ke"].push(ke);
    this.totals["total.pe"].push(pe);
    this.totals["total.energy"].push(ke + pe);
    for (const [label, v] of this.plots) {
      let col = this.plotCh.get(label);
      if (!col)
        this.plotCh.set(label, (col = new Array(this.samples).fill(NaN)));
      col.push(v);
    }
    this.samples++;
  }

  private buildRun(error: LabError | null): CustomRun {
    const t = this.t;
    if (t.length === 0) {
      // Nothing ran: one sample of nothing, so views still have something to show.
      t.push(0);
      for (const col of Object.values(this.totals)) col.push(0);
    }
    const ch: Record<string, number[]> = {};
    const quantities: Quantity[] = [];
    for (const l of this.order) {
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
    for (const [label, col] of this.plotCh) {
      while (col.length < t.length) col.push(NaN);
      ch[`plot:${label}`] = col;
      quantities.unshift({ key: `plot:${label}`, label, unit: "" });
    }
    Object.assign(ch, this.totals);
    quantities.push(
      { key: "total.ke", label: "Total kinetic energy", unit: "J" },
      { key: "total.pe", label: "Total potential energy", unit: "J" },
      { key: "total.energy", label: "Total energy", unit: "J" },
    );
    const extent = this.extent;
    if (!Number.isFinite(extent.minX))
      Object.assign(extent, { minX: -2, maxX: 2, minY: 0, maxY: 2 });
    const readouts: Readout[] = [...this.readouts].map(([label, value]) => ({
      label,
      value,
    }));
    return {
      sim: "custom",
      params: {},
      t,
      ch,
      duration: t[t.length - 1],
      readouts,
      events: error && error.t !== null ? [{ t: error.t, label: "error" }] : [],
      extent,
      quantities,
      timeScale: this.opts.playback,
      timeUnit: this.opts.unit,
      bodies: this.order.map((l) => l.info),
      joints: this.joints.map(({ kind, a, b, x, y, length }) => ({
        kind,
        a,
        b,
        x,
        y,
        length,
      })),
      ground: this.opts.ground,
      gravity: this.opts.gravity,
      output: this.output,
      error,
    };
  }
}
