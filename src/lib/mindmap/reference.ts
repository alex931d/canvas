import { NODE_COLORS, NODE_SHAPES } from "./orbit";

/*
 * Orbit, explained: the editor's reference panel and examples, and the
 * guide the AI reads before writing a map. One source, so they agree.
 */

export type RefEntry = { code: string; says: string };
export type RefSection = { title: string; entries: RefEntry[] };

const COLORS = Object.keys(NODE_COLORS).join(", ");
const SHAPES = NODE_SHAPES.join(", ");

export const REFERENCE: RefSection[] = [
  {
    title: "The map",
    entries: [
      { code: 'map "Cells" do … end', says: "The centre. Everything else goes inside it." },
      { code: 'node "Nucleus"', says: "A branch with no children." },
      { code: 'node "Organelles" do … end', says: "A branch with children inside." },
      { code: '-- a comment', says: "Notes to yourself: not drawn." },
      { code: 'map "Calculus" { layout = "tree" } do', says: "A tree growing down instead of branches either side." },
      { code: '{ layout = "org" }', says: "An org chart: square lines, short lists stacked." },
      { code: '{ layout = "radial" }', says: "Rings round the centre, a slice for each branch." },
      { code: '{ layout = "timeline" }', says: "The centre's children are events along a line, in order." },
      { code: '{ layout = "fishbone" }', says: "Causes on bones off a spine to the centre (the effect)." },
      { code: '{ style = "chalk" }', says: "How it looks: classic, sketch, chalk, blueprint, pastel, mono (ink) or neon." },
      { code: 'map "Divisors of 12" { layout = "hasse" }', says: "A Hasse diagram: links become lines too, and rows go by level." },
      { code: 'node "Area $\\pi r^2$"', says: "Math between $ signs is typeset, written in LaTeX." },
    ],
  },
  {
    title: "Options",
    entries: [
      { code: '{ color = "blue" }', says: `${COLORS}, or "#3f6fc4".` },
      { code: '{ shape = "box" }', says: `${SHAPES}.` },
      { code: '{ note = "holds DNA" }', says: "Smaller text under the label." },
      { code: '{ side = "left" }', says: "Which side of the centre a branch goes." },
      { code: "{ bold = true }", says: "Heavier label." },
      { code: '{ id = "dna" }', says: "A name for links, when labels repeat." },
      { code: "{ folded = true }", says: "Fold the branch away: a badge shows how many ideas are in it." },
    ],
  },
  {
    title: "Links",
    entries: [
      { code: 'link("Nucleus", "Ribosome")', says: "A dashed arrow between two nodes, by label or id." },
      { code: 'link("dna", "Ribosome", "makes proteins")', says: "With words on it." },
    ],
  },
  {
    title: "Code",
    entries: [
      { code: 'local parts = { "A", "B", "C" }', says: "A list (a table)." },
      { code: "for i, p in ipairs(parts) do node(p) end", says: "A node for each one." },
      { code: "for i = 1, 5 do node(\"Step \" .. i) end", says: "Counting; .. joins text." },
      { code: "local function topic(name, kids) … end", says: "Make your own building blocks." },
      { code: "if x > 2 then … elseif … else … end", says: "Choices; also and, or, not." },
      { code: "math.floor, string.upper, table.insert", says: "Some of Lua's standard library." },
    ],
  },
];

export type Example = { name: string; code: string };

export const EXAMPLES: Example[] = [
  {
    name: "Photosynthesis",
    code: `map "Photosynthesis" do
  node "Inputs" { color = "blue" } do
    node "Light"
    node "Water" { note = "from the roots" }
    node "Carbon dioxide"
  end
  node "Where" { color = "green" } do
    node "Chloroplasts" { id = "chl" } do
      node "Thylakoids"
      node "Stroma"
    end
  end
  node "Outputs" { color = "orange" } do
    node "Glucose"
    node "Oxygen"
  end
  link("Light", "Thylakoids", "absorbed by chlorophyll")
end
`,
  },
  {
    name: "Derivative rules (with a loop)",
    code: `local rules = {
  { "Power rule", "d/dx xⁿ = n·xⁿ⁻¹" },
  { "Product rule", "(uv)' = u'v + uv'" },
  { "Quotient rule", "(u/v)' = (u'v − uv')/v²" },
  { "Chain rule", "f(g(x))' = f'(g(x))·g'(x)" },
}

map "Derivatives" do
  node "Rules" { color = "purple" } do
    for _, r in ipairs(rules) do
      node(r[1], { note = r[2] })
    end
  end
  node "Meaning" { color = "teal", side = "left" } do
    node "Slope of the tangent"
    node "Rate of change"
  end
end
`,
  },
  {
    name: "Divisors of 12 (a Hasse diagram)",
    code: `-- Each node sits under its parent and under anything linked down to it.
map "12" { layout = "hasse" } do
  node "6" do
    node "3" do node "1" end
    node "2"
  end
  node "4"
  link("4", "2")
  link("2", "1")
end
`,
  },
  {
    name: "Calculus as a tree, with math",
    code: `map "Calculus" { layout = "tree" } do
  node "Limits" { color = "blue" } do
    node "$\\lim_{x \\to a} f(x)$"
  end
  node "Derivatives" { color = "purple" } do
    node "Power rule" { note = "slope of xⁿ" } do
      node "$\\frac{d}{dx} x^n = n x^{n-1}$"
    end
  end
  node "Integrals" { color = "teal" } do
    node "$\\int_a^b f(x)\\,dx = F(b) - F(a)$"
  end
end
`,
  },
  {
    name: "Timeline: the French Revolution",
    code: `map "French Revolution" { layout = "timeline" } do
  node "1789" { color = "blue" } do
    node "Estates-General meets"
    node "Storming of the Bastille"
  end
  node "1791" { color = "purple" } do
    node "Flight to Varennes"
  end
  node "1793" { color = "red" } do
    node "Louis XVI executed"
    node "The Terror begins"
  end
  node "1799" { color = "orange" } do
    node "Napoleon takes power"
  end
end
`,
  },
  {
    name: "Fishbone: why the plant wilted",
    code: `map "Plant wilted" { layout = "fishbone" } do
  node "Water" { color = "blue" } do
    node "Too little"
    node "Waterlogged roots"
  end
  node "Light" { color = "orange" } do
    node "Too dark"
    node "Scorched leaves"
  end
  node "Soil" { color = "gold" } do
    node "No nutrients"
    node "Wrong pH"
  end
  node "Pests" { color = "red" } do
    node "Aphids"
  end
end
`,
  },
  {
    name: "Essay plan (with a function)",
    code: `local function point(title, evidence, link)
  node(title, { shape = "box" }) do
    node("Evidence: " .. evidence)
    node("Link: " .. link)
  end
end

map "Was the Treaty of Versailles fair?" do
  node "Yes" { color = "green" } do
    point("Germany started the war", "Article 231", "justice for the Allies")
  end
  node "No" { color = "red" } do
    point("Reparations crippled Germany", "£6.6 billion", "resentment")
    point("No say in the terms", "a 'Diktat'", "humiliation")
  end
end
`,
  },
];

/** What the AI reads before writing Orbit. */
export const ORBIT_GUIDE = `Orbit is a small language for mind maps, like Lua. A program has exactly one map, the centre, with nodes inside it:

map "Cell biology" do
  node "Organelles" { color = "green" } do
    node "Nucleus" { note = "holds the DNA", id = "nucleus" }
    node "Ribosomes"
    node "Mitochondria" { note = "aerobic respiration" }
  end
  node "Membrane" { color = "blue" } do
    node "Phospholipid bilayer"
    node "Diffusion" do
      node "Facilitated"
      node "Simple"
    end
  end
  link("nucleus", "Ribosomes", "mRNA goes to")
end

Rules:
- node "Label" makes a branch; add do … end after it for children. Labels are strings in double quotes; escape " inside as \\".
- Options go in braces right after the label: color (${COLORS}, or "#rrggbb"), shape (${SHAPES}), note (a short line under the label), side ("left" or "right", top-level branches only), bold (true), id (a name for links).
- link(a, b) or link(a, b, "words") draws a dashed arrow between two nodes, found by id or by label (labels used in links must be unique).
- It's Lua underneath: local variables, tables like { "a", "b" }, for i, v in ipairs(t) do … end, for i = 1, n do … end, if … then … end, local function f(x) … end, .. to join text. node(expr) takes any expression as the label, and node(label, { … }) takes options.
- The map can take a style: "sketch", "chalk", "blueprint", "pastel", "mono" or "neon" (only if asked for a look).
- A node can take folded = true to fold its branch away (only use it if asked).
- The map can take { layout = "tree" } (a tree growing down), "org" (an org chart), "radial" (rings round the centre), "timeline" (the centre's children are events in order along a line; good for history), "fishbone" (causes of an effect: the centre is the effect, its children are categories of cause, theirs the causes), or { layout = "hasse" } (a Hasse diagram of a partial order: the map is the top element, each node sits below its parent, and link(upper, lower) adds more covering lines, drawn plain). Use the default mind map unless another fits clearly better.
- Comments start with --. Don't use any other syntax or library functions than these, standard math/string/table, and print.
- Write simple math and science in plain Unicode: x², √x, π, θ, →, H₂O, Δ. For real formulas, put LaTeX between $ signs inside a label, like node "$\\int_0^1 x^2\\,dx = \\frac{1}{3}$" (LaTeX commands keep their backslashes inside $…$). Keep math labels short.`;
