/*
 * The starting experiments a new lab can open from: the five classic ones
 * the lab used to have built in, and a blank one, all as Lua that the
 * toolbox and the code edit alike. Numbers are written out (not worked out
 * in the code) so every object can be dragged and changed with the toolbox.
 */

export type ReferenceEntry = { name: string; sig: string; doc: string };

export type Template = {
  id: string;
  title: string;
  blurb: string;
  graph: string;
  source: string;
};

const STARTERS: Template[] = [
  {
    id: "blank",
    title: "Blank",
    blurb:
      "An empty world with the ground and gravity. Add things from the toolbox or the code.",
    graph: "total.energy",
    source: `-- A physics experiment in Lua. Build it with the toolbox, or write it here.
world { gravity = 9.81, duration = 6 }

ball { name = "ball", x = 0, y = 2, radius = 0.25, mass = 1, color = "orange" }

-- update runs 120 times a second while the experiment plays.
function update(t, dt)
end
`,
  },
  {
    id: "projectile",
    title: "Projectile",
    blurb:
      "A ball launched at 45°. Change its velocity, gravity or the air and see where it lands.",
    graph: "ball.y",
    source: `-- A ball launched at 18 m/s and 45 degrees.
world { gravity = 9.81, duration = 3, air = 0 }

ball { name = "ball", x = 0, y = 0.2, radius = 0.2, mass = 1, vx = 12.73, vy = 12.73, color = "orange", bounce = 0.2 }

local flying = false
local landed = false
local top = 0

function update(t, dt)
  local b = get("ball")
  if b.y > 1 then flying = true end
  if b.y > top then
    top = b.y
    show("Highest point", top - 0.2)
  end
end

-- hit runs when two things touch: here, the ball and the ground.
function hit(a, b)
  -- Only once it has flown (it starts sitting on the ground).
  if flying and not landed and (a == "ground" or b == "ground") then
    landed = true
    show("Range", get("ball").x)
  end
end
`,
  },
  {
    id: "pendulum",
    title: "Pendulum",
    blurb:
      "A weight on a rod, let go from 30°. Watch the swing, its period and where the energy goes.",
    graph: "bob.x",
    source: `-- A 1.5 m pendulum let go from 30 degrees.
world { gravity = 9.81, duration = 8, ground = false }

ball { name = "bob", x = 0.75, y = 1.701, radius = 0.12, mass = 1, color = "grey" }
rod { a = "bob", x = 0, y = 3 }

-- Time the swings: each time the bob passes the middle going right.
local last = 0.75
local first = nil
local swings = 0
function update(t, dt)
  local x = get("bob").x
  if last < 0 and x >= 0 then
    if first then
      swings = swings + 1
      show("Period", (t - first) / swings)
    else
      first = t
    end
  end
  last = x
end
`,
  },
  {
    id: "spring",
    title: "Mass on a spring",
    blurb:
      "A block on a spring, pulled out and let go: simple harmonic motion. Stiffer springs bounce faster.",
    graph: "block.x",
    source: `-- A 1 kg block on a 20 N/m spring, pulled 0.4 m to the right.
world { gravity = 9.81, duration = 8, friction = 0 }

box { name = "block", x = 0.4, y = 0.15, width = 0.3, height = 0.3, mass = 1, color = "teal" }
box { name = "wall", x = -1.5, y = 0.5, width = 0.1, height = 1, fixed = true, color = "wood" }
spring { a = "block", x = -1.45, y = 0.15, k = 20, length = 1.45, damping = 0.2 }

show("Period (theory)", 2 * math.pi * math.sqrt(1 / 20))
`,
  },
  {
    id: "collision",
    title: "Collision",
    blurb:
      "Two carts crash on a smooth track. Momentum is always kept; how bouncy they are decides the energy.",
    graph: "teal.vx",
    source: `-- Two carts on a smooth track.
world { gravity = 9.81, duration = 4, friction = 0 }

box { name = "teal", x = -1.5, y = 0.15, width = 0.4, height = 0.3, mass = 1, vx = 2, color = "teal", bounce = 0.8 }
box { name = "orange", x = 1, y = 0.18, width = 0.5, height = 0.36, mass = 2, vx = -0.5, color = "orange", bounce = 0.8 }

function update(t, dt)
  local a = get("teal")
  local b = get("orange")
  show("Total momentum", 1 * a.vx + 2 * b.vx)
  plot("momentum", 1 * a.vx + 2 * b.vx)
end
`,
  },
  {
    id: "orbit",
    title: "Orbit",
    blurb:
      "A planet around a star, in years and astronomical units. Too slow and it falls in close; fast enough and it escapes.",
    graph: "planet.speed",
    source: `-- A planet around a star. Distances in AU, time in years, masses in Suns,
-- so G = 4π² and a circular orbit at 1 AU takes one year.
world { gravity = 0, ground = false, G = 39.48, duration = 3, unit = "yr", playback = 0.5 }

ball { name = "star", x = 0, y = 0, radius = 0.15, mass = 1, fixed = true, color = "gold" }
ball { name = "planet", x = 1, y = 0, radius = 0.05, mass = 0.000003, vy = 5.03, color = "blue" }

function update(t, dt)
  local p = get("planet")
  plot("distance", math.sqrt(p.x * p.x + p.y * p.y))
end
`,
  },
];

/** The Lua the lab adds to the language, for the help panel and completions. */
const REFERENCE: ReferenceEntry[] = [
  {
    name: "world",
    sig: "world { gravity = 9.81, duration = 6, ground = true, air = 0, G = 0, bounce = 0.3, friction = 0.3 }",
    doc: "Sets up the experiment: gravity (m/s²), how long it runs (s), the ground, air resistance, a pull between all masses (G), and the usual bounce and friction.",
  },
  {
    name: "ball",
    sig: 'ball { name = "ball", x = 0, y = 1, radius = 0.25, mass = 1, vx = 0, vy = 0, color = "orange" }',
    doc: "A ball. Also bounce, friction (0 to 1) and fixed = true to pin it. Gives back its name.",
  },
  {
    name: "box",
    sig: 'box { name = "box", x = 0, y = 1, width = 0.5, height = 0.5, angle = 0, mass = 1, color = "teal" }',
    doc: "A box, turned by angle (degrees). fixed = true makes a wall, floor or ramp.",
  },
  {
    name: "spring",
    sig: 'spring { a = "ball", b = "box", k = 20, length = 1, damping = 0 }',
    doc: 'A spring between two bodies, or from a body to a point: spring { a = "ball", x = 0, y = 3, k = 20 }.',
  },
  {
    name: "rod",
    sig: 'rod { a = "bob", x = 0, y = 3 }',
    doc: "A light rigid rod between two bodies (b = …) or from a body to a fixed point.",
  },
  {
    name: "force",
    sig: 'force { on = "ball", fx = 5, fy = 0, from = 0, to = 2 }',
    doc: "A steady force (newtons) on a body, from one time to another.",
  },
  {
    name: "get",
    sig: 'get("ball")',
    doc: "Where a body is now: a table with x, y, vx, vy, speed, angle, mass.",
  },
  {
    name: "push",
    sig: 'push("ball", fx, fy)',
    doc: "Pushes with a force for this step (use it in update).",
  },
  {
    name: "kick",
    sig: 'kick("ball", jx, jy)',
    doc: "A sudden impulse: changes the velocity at once.",
  },
  {
    name: "move",
    sig: 'move("ball", { x = 0, y = 2, vx = 0, vy = 0 })',
    doc: "Puts a body somewhere, or sets its velocity.",
  },
  {
    name: "remove",
    sig: 'remove("ball")',
    doc: "Takes a body out of the experiment.",
  },
  {
    name: "plot",
    sig: 'plot("label", value)',
    doc: "Adds a number to graph over time.",
  },
  {
    name: "show",
    sig: 'show("label", value)',
    doc: "Shows a number beside the experiment.",
  },
  { name: "stop", sig: "stop()", doc: "Ends the experiment early." },
  {
    name: "update",
    sig: "function update(t, dt) … end",
    doc: "Your function, run 120 times a second while it plays.",
  },
  {
    name: "hit",
    sig: "function hit(a, b) … end",
    doc: 'Your function, run when two bodies (or a body and "ground") start touching.',
  },
  {
    name: "start",
    sig: "function start() … end",
    doc: "Your function, run once just before it starts.",
  },
];

const n = (v: number) => String(Number(v.toFixed(3)));

/**
 * One of the five built-in experiments, with its settings, as a custom one:
 * for "make it your own" on a lab made before custom experiments.
 */
function fromBuiltIn(
  sim: string,
  p: Record<string, number>,
): { source: string; graph: string } {
  const rad = Math.PI / 180;
  switch (sim) {
    case "projectile": {
      const vx = p.speed * Math.cos(p.angle * rad);
      const vy = p.speed * Math.sin(p.angle * rad);
      const h = p.height ?? 0;
      const t = (vy + Math.sqrt(vy * vy + 2 * p.g * h)) / p.g;
      const tower =
        h > 0
          ? `box { name = "tower", x = -0.3, y = ${n(h / 2)}, width = 0.4, height = ${n(h)}, fixed = true, color = "wood" }\n`
          : "";
      return {
        graph: "ball.y",
        source: `-- A ball launched at ${n(p.speed)} m/s and ${n(p.angle)} degrees${h > 0 ? `, from ${n(h)} m up` : ""}.
world { gravity = ${n(p.g)}, duration = ${n(Math.min(60, Math.max(1, t + 0.4)))}, air = ${n(p.drag ?? 0)} }

${tower}ball { name = "ball", x = 0, y = ${n(h + 0.2)}, radius = 0.2, mass = 1, vx = ${n(vx)}, vy = ${n(vy)}, color = "orange", bounce = 0.2 }

local flying = false
local landed = false
function update(t, dt)
  local b = get("ball")
  if b.y > ${n(h + 1)} then flying = true end
end
function hit(a, b)
  if flying and not landed and (a == "ground" or b == "ground") then
    landed = true
    show("Range", get("ball").x)
  end
end
`,
      };
    }
    case "pendulum": {
      const a = p.angle * rad;
      const top = p.length + 0.5;
      return {
        graph: "bob.x",
        source: `-- A ${n(p.length)} m pendulum let go from ${n(p.angle)} degrees.
world { gravity = ${n(p.g)}, duration = 10, ground = false }

ball { name = "bob", x = ${n(p.length * Math.sin(a))}, y = ${n(top - p.length * Math.cos(a))}, radius = 0.12, mass = ${n(p.mass)}, color = "grey" }
rod { a = "bob", x = 0, y = ${n(top)} }

-- Damping: a push against the motion, ${n(p.damping)} per second.
function update(t, dt)
  local b = get("bob")
  push("bob", -${n(p.damping)} * b.mass * b.vx, -${n(p.damping)} * b.mass * b.vy)
end
`,
      };
    }
    case "spring":
      return {
        graph: "block.x",
        source: `-- A ${n(p.mass)} kg block on a ${n(p.k)} N/m spring, pulled ${n(p.amplitude)} m to the right.
world { gravity = 9.81, duration = 8, friction = 0 }

box { name = "block", x = ${n(p.amplitude)}, y = 0.15, width = 0.3, height = 0.3, mass = ${n(p.mass)}, color = "teal" }
box { name = "wall", x = -1.5, y = 0.5, width = 0.1, height = 1, fixed = true, color = "wood" }
spring { a = "block", x = -1.45, y = 0.15, k = ${n(p.k)}, length = 1.45, damping = ${n(p.damping)} }
`,
      };
    case "collision": {
      const w = (m: number) => n(2 * (0.18 + 0.06 * Math.sqrt(m)));
      return {
        graph: "teal.vx",
        source: `-- Two carts on a smooth track.
world { gravity = 9.81, duration = 4, friction = 0 }

box { name = "teal", x = -1.5, y = 0.15, width = ${w(p.m1)}, height = 0.3, mass = ${n(p.m1)}, vx = ${n(p.u1)}, color = "teal", bounce = ${n(p.e)} }
box { name = "orange", x = 1, y = 0.15, width = ${w(p.m2)}, height = 0.3, mass = ${n(p.m2)}, vx = ${n(p.u2)}, color = "orange", bounce = ${n(p.e)} }

function update(t, dt)
  show("Total momentum", ${n(p.m1)} * get("teal").vx + ${n(p.m2)} * get("orange").vx)
end
`,
      };
    }
    case "orbit": {
      const v = p.speed * Math.sqrt((39.48 * p.star) / p.distance);
      return {
        graph: "planet.speed",
        source: `-- A planet around a star. Distances in AU, time in years, masses in Suns.
world { gravity = 0, ground = false, G = 39.48, duration = 3, unit = "yr", playback = 0.5 }

ball { name = "star", x = 0, y = 0, radius = 0.15, mass = ${n(p.star)}, fixed = true, color = "gold" }
ball { name = "planet", x = ${n(p.distance)}, y = 0, radius = 0.05, mass = 0.000003, vy = ${n(v)}, color = "blue" }
`,
      };
    }
    default:
      return { source: STARTERS[0].source, graph: STARTERS[0].graph };
  }
}

/**
 * The starting experiments and the reference to the lab's Lua. One for the
 * app (a singleton): the editor's template buttons, new labs, the code
 * completions and the help list all ask it, so a new starting experiment
 * is one register() call.
 */
export class ExperimentTemplates {
  static readonly shared = new ExperimentTemplates();

  private readonly list: Template[] = [...STARTERS];

  private constructor() {}

  get all(): readonly Template[] {
    return this.list;
  }

  /** What the lab adds to Lua, for the help list and completions. */
  get reference(): readonly ReferenceEntry[] {
    return REFERENCE;
  }

  /** A template by id, or the first (Blank). */
  byId(id: string): Template {
    return this.list.find((t) => t.id === id) ?? this.list[0];
  }

  /** Whether code is exactly one of the templates (so replacing it loses nothing). */
  isTemplate(source: string): boolean {
    return this.list.some((t) => t.source === source);
  }

  /** Add a starting experiment (or replace one with the same id). */
  register(t: Template) {
    const at = this.list.findIndex((x) => x.id === t.id);
    if (at >= 0) this.list[at] = t;
    else this.list.push(t);
  }

  /** One of the five built-in experiments, with its settings, as Lua. */
  fromBuiltIn(sim: string, params: Record<string, number>) {
    return fromBuiltIn(sim, params);
  }
}
