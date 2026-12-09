#!/usr/bin/env node
// The Studiables MCP server: lets AI assistant (or any MCP client) draw on your
// Studiables canvas through the app's REST API.
//
//   STUDIABLES_TOKEN  your API token (Settings › API and AI assistant). Required.
//   STUDIABLES_URL    the site, if not https://studiables.com.
//
// It talks to the client over stdio. See README.md for setup.
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";

const VERSION = "1.0.0";
const BASE = (process.env.STUDIABLES_URL || "https://studiables.com").trim().replace(/\/+$/, "");
const TOKEN = (process.env.STUDIABLES_TOKEN || "").trim();

// ------------------------------------------------------------ the REST API

class ApiError extends Error {}

async function api(method, path, body) {
  if (!TOKEN) {
    throw new ApiError(
      "STUDIABLES_TOKEN isn't set. Make a token in Studiables (Settings › API and AI assistant) and add it to this server's environment.",
    );
  }
  for (let attempt = 0; ; attempt++) {
    let res;
    try {
      res = await fetch(`${BASE}/api/v1${path}`, {
        method,
        headers: {
          Authorization: `Bearer ${TOKEN}`,
          Accept: "application/json",
          "User-Agent": `studiables-mcp/${VERSION}`,
          ...(body === undefined ? {} : { "Content-Type": "application/json" }),
        },
        body: body === undefined ? undefined : JSON.stringify(body),
        signal: AbortSignal.timeout(30_000),
      });
    } catch (err) {
      throw new ApiError(`Couldn't reach ${BASE}: ${err instanceof Error ? err.message : err}`);
    }
    // One polite retry when the API says to slow down.
    if (res.status === 429 && attempt === 0) {
      const wait = Math.min(10, Number(res.headers.get("retry-after")) || 2);
      await new Promise((r) => setTimeout(r, wait * 1000));
      continue;
    }
    const text = await res.text();
    let data;
    try {
      data = text ? JSON.parse(text) : {};
    } catch {
      throw new ApiError(`${BASE} answered ${res.status} with something that isn't JSON. Is STUDIABLES_URL right?`);
    }
    if (!res.ok) throw new ApiError(data.error || `Request failed (${res.status}).`);
    return data;
  }
}

/** A tool's answer: a line for people, then the details as JSON. */
const reply = (summary, data) => ({
  content: [{ type: "text", text: data === undefined ? summary : `${summary}\n\n${JSON.stringify(data, null, 2)}` }],
});
const failure = (err) => ({ isError: true, content: [{ type: "text", text: err instanceof Error ? err.message : String(err) }] });
const safely = (fn) => async (args) => {
  try {
    return await fn(args);
  } catch (err) {
    return failure(err);
  }
};

// ------------------------------------------------------------ what can go on a canvas

const hex = z.string().regex(/^#[0-9a-fA-F]{6}$/).describe("A color as #rrggbb");
const point = z.tuple([z.number(), z.number()]).describe("[x, y]");
const at = {
  x: z.number().optional().describe("Left edge, relative to the group's top-left. Give x and y to place it; leave both out to stack it below the item before."),
  y: z.number().optional().describe("Top edge, relative to the group's top-left."),
};

const item = z.discriminatedUnion("type", [
  z
    .object({
      type: z.literal("text"),
      text: z.string().describe("Plain text; \\n for new lines (it isn't wrapped automatically)."),
      size: z.number().optional().describe("Font size, default 28. Headings 44–64."),
      font: z.enum(["sans", "hand", "mono"]).optional().describe("sans (default), hand (handwriting), mono"),
      color: hex.optional(),
      ...at,
    })
    .describe("Text"),
  z
    .object({
      type: z.literal("math"),
      latex: z.string().describe("LaTeX without $ delimiters, e.g. \\frac{-b \\pm \\sqrt{b^2-4ac}}{2a}. Use \\begin{aligned}…\\end{aligned} for steps."),
      size: z.number().optional().describe("Default 36."),
      color: hex.optional(),
      ...at,
    })
    .describe("A typeset equation"),
  z
    .object({
      type: z.literal("chem"),
      formula: z.string().describe("mhchem notation, e.g. 2H2 + O2 -> 2H2O, or CuSO4.5H2O"),
      size: z.number().optional(),
      color: hex.optional(),
      ...at,
    })
    .describe("A chemical formula or equation"),
  z
    .object({
      type: z.literal("graph"),
      functions: z
        .array(
          z.union([
            z.string(),
            z.object({
              expr: z.string(),
              expr2: z.string().optional().describe("param: y(t); vector: the y part Q(x, y)"),
              kind: z
                .enum(["y", "param", "polar", "xy", "slope", "vector", "surface"])
                .optional()
                .describe(
                  "Default y (y = f(x)). param: x = expr(t), y = expr2(t). polar: r = f(θ). xy: an equation like \"x^2 + y^2 = 25\" or f(x, y) as contour lines. slope: dy/dx = f(x, y). vector: F = (expr, expr2). surface: z = f(x, y), drawn in 3D over the x and y ranges.",
                ),
              color: hex.optional(),
              tMin: z.number().optional(),
              tMax: z.number().optional().describe("param/polar: the range of t (default 0 to 2π)"),
              tangent: z.number().optional().describe("y: draw the tangent line at this x, with its slope"),
              derivative: z.boolean().optional().describe("y: draw f′(x) dashed"),
              area: z
                .object({ a: z.number(), b: z.number(), rule: z.enum(["exact", "left", "right", "mid", "trap"]), n: z.number().int().min(1).max(200) })
                .optional()
                .describe("y: shade the area from a to b, exactly or as a Riemann sum with n pieces"),
              seeds: z.array(z.object({ x: z.number(), y: z.number() })).max(8).optional().describe("slope: solution curves through these points"),
            }),
          ]),
        )
        .max(6)
        .optional()
        .describe("Functions of x, e.g. \"x^2 - 1\", \"sin(2x)\", \"e^(-x)\", \"abs(x)\", \"sqrt(x)\", \"ln(x)\"; or objects for other kinds and calculus extras"),
      params: z
        .array(z.object({ name: z.enum(["a", "b", "c", "d", "h", "k", "m", "n", "p", "q", "s", "u", "v", "w"]), value: z.number(), min: z.number(), max: z.number() }))
        .max(5)
        .optional()
        .describe("Slider constants the functions can use"),
      mode: z.enum(["plane", "numberline"]).optional().describe("numberline: a number line (x only); functions are ignored"),
      points: z
        .array(z.object({ x: z.number(), y: z.number().optional(), label: z.string().optional(), color: hex.optional(), open: z.boolean().optional() }))
        .optional()
        .describe("Plotted points (open: a hollow dot on a number line)"),
      join: z.enum(["path", "polygon"]).optional().describe("Join the points in order; a polygon shows its perimeter and area"),
      intervals: z.array(z.string()).optional().describe('Number lines: inequalities to shade, like "-2 < x <= 3" or "x < 0 or x > 4"'),
      view: z
        .object({ yaw: z.number(), pitch: z.number().min(0).max(90) })
        .optional()
        .describe("For surfaces: degrees turned round the z axis, and tilted above the floor (default -35, 28)"),
      xRange: z.tuple([z.number(), z.number()]).optional().describe("Default [-10, 10]"),
      yRange: z.tuple([z.number(), z.number()]).optional().describe("Default: fitted to the functions"),
      w: z.number().optional().describe("Default 480"),
      h: z.number().optional().describe("Default 360"),
      grid: z.boolean().optional(),
      ...at,
    })
    .describe("A plot: functions of x, parametric and polar curves, equations and contours, slope and vector fields"),
  z
    .object({
      type: z.literal("note"),
      text: z.string().describe("Wrapped to the note's width."),
      w: z.number().optional().describe("Default 280"),
      size: z.number().optional().describe("Default 26"),
      fill: hex.optional().describe("Default yellow #fff1a8"),
      ...at,
    })
    .describe("A sticky note in handwriting"),
  z
    .object({
      type: z.literal("rect"),
      w: z.number(),
      h: z.number(),
      color: hex.optional().describe("Outline, default near-black"),
      fill: hex.nullable().optional(),
      width: z.number().optional().describe("Outline width, default 3"),
      sketchy: z.boolean().optional().describe("Hand-drawn look"),
      shape: z
        .enum(["triangle", "right-triangle", "diamond", "pentagon", "hexagon", "octagon", "star", "parallelogram", "trapezoid", "rounded", "cylinder", "cube", "cloud", "heart", "speech", "arrow-right", "arrow-left", "double-arrow", "cross", "chevron"])
        .optional()
        .describe("Draw this shape in the box instead of a rectangle (flowcharts: diamond, parallelogram, rounded, cylinder)"),
      ...at,
    })
    .describe("A rectangle (a box in a diagram), or another shape in its box"),
  z
    .object({
      type: z.literal("ellipse"),
      w: z.number(),
      h: z.number(),
      color: hex.optional(),
      fill: hex.nullable().optional(),
      width: z.number().optional(),
      sketchy: z.boolean().optional(),
      ...at,
    })
    .describe("An ellipse or circle"),
  z
    .object({ type: z.literal("arrow"), from: point, to: point, color: hex.optional(), width: z.number().optional(), sketchy: z.boolean().optional() })
    .describe("An arrow; points relative to the group's top-left"),
  z
    .object({ type: z.literal("line"), from: point, to: point, color: hex.optional(), width: z.number().optional(), sketchy: z.boolean().optional() })
    .describe("A straight line; points relative to the group's top-left"),
  z
    .object({
      type: z.literal("pen"),
      points: z.array(point).min(2).describe("The path, relative to the group's top-left"),
      color: hex.optional(),
      width: z.number().optional().describe("Default 4"),
      brush: z.enum(["ink", "marker", "highlighter"]).optional(),
    })
    .describe("A freehand stroke (circling or underlining something, a curve)"),
  z
    .object({
      type: z.literal("todo"),
      title: z.string(),
      columns: z
        .array(z.object({ title: z.string(), cards: z.array(z.string()).optional() }))
        .min(1)
        .max(6)
        .describe("The last column counts as done"),
      w: z.number().optional(),
      ...at,
    })
    .describe("A to-do board with columns of cards"),
  z
    .object({
      type: z.literal("slide"),
      title: z.string(),
      w: z.number().optional().describe("Default 1280"),
      h: z.number().optional().describe("Default 720"),
      ...at,
    })
    .describe("A slide frame for presenting: put it around content to make a slide"),
  z
    .object({
      type: z.literal("mindmap"),
      code: z
        .string()
        .describe(
          'Orbit code (like Lua): map "Topic" do node "Idea" { color = "blue", note = "detail" } do node "Sub-idea" end link("Idea", "Other", "words") end. Colours: red, orange, gold, green, teal, blue, purple, pink, grey. Loops, functions and tables work as in Lua. map "T" { layout = "tree" } grows down; { layout = "hasse" } draws a Hasse diagram (link(upper, lower) adds covers). $LaTeX$ in a label is typeset.',
        ),
      w: z.number().optional().describe("Default: the map's own size"),
      ...at,
    })
    .describe("A mind map, written in Orbit code; the student can open it beside its code to edit"),
  z
    .object({
      type: z.literal("theorem"),
      kind: z.enum(["definition", "theorem", "lemma", "proposition", "corollary", "example", "remark", "proof"]),
      title: z.string().optional().describe('A name, like "Mean value theorem"'),
      body: z.string().describe("The statement or proof: words with $inline$ and $$display$$ LaTeX"),
      w: z.number().optional().describe("Default 560"),
      ...at,
    })
    .describe("A definition, theorem or proof card, numbered automatically on the board (proofs end with ∎)"),
  z
    .object({
      type: z.literal("code"),
      lang: z.enum(["python", "javascript", "typescript", "java", "c", "cpp", "csharp", "sql", "html", "css", "text"]).optional().describe("Default python"),
      source: z.string().describe("The code"),
      title: z.string().optional(),
      w: z.number().optional().describe("Default 560; the text size follows the width"),
      ...at,
    })
    .describe("A code block with syntax colours; students can open it and run Python or JavaScript"),
]);

const drawingId = z.string().describe("The drawing's id, from list_drawings or create_drawing");

// ------------------------------------------------------------ the server

const server = new McpServer(
  { name: "studiables", version: VERSION },
  {
    instructions: `Draw on the user's Studiables canvas (an infinite whiteboard for math and science).

- Find a drawing with list_drawings, or make one with create_drawing. Call read_drawing before changing a drawing someone has worked on.
- add_to_drawing puts items on a drawing. The items form a group placed below what's already there (or "right", or at {x, y}). Inside the group, items stack top to bottom; give an item x and y (relative to the group's top-left) to lay it out yourself, as in a diagram.
- Coordinates are canvas units: about a pixel at 100% zoom, y grows downward. A comfortable column is about 900 wide. Text is 28 by default, equations 36, headings 44–64.
- Write equations as "math" (LaTeX) and chemistry as "chem" (mhchem), never as plain text. Graph functions of x with "graph". Use "note" for short asides, "todo" for checklists, "slide" frames for presentations, "mindmap" (Orbit code) for mind maps of a topic.
- Changes appear live for anyone with the drawing open. Share the drawing's url with the user when you're done.`,
  },
);

server.registerTool(
  "list_drawings",
  {
    title: "List drawings",
    description: "The drawings in the user's Studiables account and the ones shared with them, most recently changed first.",
    inputSchema: {},
    annotations: { readOnlyHint: true },
  },
  safely(async () => {
    const { drawings } = await api("GET", "/drawings");
    if (!drawings.length) return reply("No drawings yet. Make one with create_drawing.");
    return reply(`${drawings.length} drawing${drawings.length === 1 ? "" : "s"}:`, drawings);
  }),
);

server.registerTool(
  "create_drawing",
  {
    title: "Create a drawing",
    description: "Makes a new, empty drawing in the user's account and returns its id and link.",
    inputSchema: { title: z.string().min(1).max(120).optional().describe("Default \"Untitled\"") },
  },
  safely(async ({ title }) => {
    const made = await api("POST", "/drawings", title ? { title } : {});
    return reply(`Made “${made.title}”: ${made.url}`, made);
  }),
);

server.registerTool(
  "read_drawing",
  {
    title: "Read a drawing",
    description:
      "What's on a drawing: each element's id, type, position, size and content (text, LaTeX, functions…), and the bounds of everything. Use it before adding to or changing a drawing someone has worked on.",
    inputSchema: { drawing_id: drawingId },
    annotations: { readOnlyHint: true },
  },
  safely(async ({ drawing_id }) => {
    const d = await api("GET", `/drawings/${encodeURIComponent(drawing_id)}`);
    return reply(`“${d.title}” (${d.count} element${d.count === 1 ? "" : "s"}, you can ${d.role === "viewer" ? "only view it" : "edit it"}): ${d.url}`, d);
  }),
);

server.registerTool(
  "add_to_drawing",
  {
    title: "Add to a drawing",
    description:
      "Puts items on a drawing: text, equations (LaTeX), chemistry (mhchem), graphs, sticky notes, shapes, arrows, freehand strokes, to-do boards and slide frames. They appear live. Returns each item's element ids and where it landed.",
    inputSchema: {
      drawing_id: drawingId,
      items: z.array(item).min(1).max(200),
      place: z
        .union([z.enum(["below", "right"]), z.object({ x: z.number(), y: z.number() })])
        .optional()
        .describe("Where the group goes: below what's there (default), to its right, or at a canvas point"),
      gap: z.number().optional().describe("Space between stacked items, default 40"),
    },
  },
  safely(async ({ drawing_id, items, place, gap }) => {
    const r = await api("POST", `/drawings/${encodeURIComponent(drawing_id)}/items`, { items, place, gap });
    return reply(`Added ${r.added.length} item${r.added.length === 1 ? "" : "s"}: ${r.url}`, r);
  }),
);

server.registerTool(
  "update_elements",
  {
    title: "Change elements",
    description:
      "Moves elements (dx, dy) or changes their fields: e.g. {\"text\": \"…\"} or {\"color\": \"#c2362f\"} for text, {\"latex\": \"…\"} or {\"size\": 48} for an equation. Element ids come from read_drawing or add_to_drawing.",
    inputSchema: {
      drawing_id: drawingId,
      changes: z
        .array(
          z.object({
            id: z.string(),
            dx: z.number().optional(),
            dy: z.number().optional(),
            set: z.record(z.string(), z.unknown()).optional().describe("Fields to change"),
          }),
        )
        .min(1)
        .max(500),
    },
  },
  safely(async ({ drawing_id, changes }) => {
    const r = await api("PATCH", `/drawings/${encodeURIComponent(drawing_id)}/elements`, { changes });
    const missed = r.missing.length ? ` (${r.missing.length} not found)` : "";
    return reply(`Changed ${r.updated.length} element${r.updated.length === 1 ? "" : "s"}${missed}.`, r);
  }),
);

server.registerTool(
  "delete_elements",
  {
    title: "Delete elements",
    description: "Removes elements from a drawing by id. Only delete what the user asked you to remove.",
    inputSchema: { drawing_id: drawingId, ids: z.array(z.string()).min(1).max(5000) },
    annotations: { destructiveHint: true },
  },
  safely(async ({ drawing_id, ids }) => {
    const r = await api("DELETE", `/drawings/${encodeURIComponent(drawing_id)}/elements`, { ids });
    return reply(`Deleted ${r.deleted.length} element${r.deleted.length === 1 ? "" : "s"}.`, r);
  }),
);

await server.connect(new StdioServerTransport());
