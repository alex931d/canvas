// Unit checks for Orbit, the mind map language: the language itself
// (values, loops, functions, tables, the standard library), the map it
// makes, its error messages, its limits, and editing the code from the map.
//   npm run test:unit
import { colorOf, run, starterCode, type MapNode, type MindMap } from "../src/lib/mindmap/orbit";
import { addChild, addLink, addSibling, deleteLink, deleteNode, freshId, linkName, quote, renameNode, setOption } from "../src/lib/mindmap/edit";
import { linkAt, strokeMeaning } from "../src/lib/mindmap/gesture";
import { layoutMap, linkCurve, mathSegments, nodeAt } from "../src/lib/mindmap/layout";
import { EXAMPLES, ORBIT_GUIDE } from "../src/lib/mindmap/reference";

let failed = 0;
let passed = 0;
function check(name: string, ok: boolean, detail?: unknown) {
  if (ok) passed++;
  else {
    failed++;
    console.log(`FAIL ${name}`, detail ?? "");
  }
}
function map(src: string): MindMap {
  const r = run(src);
  if (!r.ok) throw new Error(`${r.error.message} (line ${r.error.line}) in:\n${src}`);
  return r.map;
}
function err(src: string) {
  const r = run(src);
  return r.ok ? null : r.error;
}
const labels = (n: MapNode): unknown => (n.children.length ? [n.label, n.children.map(labels)] : n.label);
const node = (m: MindMap, label: string) => m.nodes.find((n) => n.label === label)!;
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

// ---------------------------------------------------------------- the map
{
  const m = map(starterCode("Cells"));
  check("starter: root", m.root.label === "Cells" && m.root.depth === 0);
  check("starter: tree", same(labels(m.root), ["Cells", [["First idea", ["A detail"]], "Second idea", "Third idea"]]), labels(m.root));
  check("starter: depths", node(m, "A detail").depth === 2);
  check("starter: one run each", m.nodes.every((n) => n.runs === 1));
}
{
  const m = map(`map "T" do
  node "A" { color = "blue", shape = "box", note = "about A", id = "a", side = "left", bold = true }
  node("B", { color = "#123456" })
  node "C"
  link("a", "C", "leads to", { color = "red" })
end`);
  const a = node(m, "A");
  check("options", a.color === "blue" && a.shape === "box" && a.note === "about A" && a.id === "a" && a.side === "left" && a.bold, a);
  check("node(…) call form", node(m, "B").color === "#123456");
  check("link by id and label", m.links.length === 1 && m.links[0].from === a && m.links[0].to.label === "C" && m.links[0].label === "leads to" && m.links[0].color === "red");
  check("colorOf", colorOf("blue") === "#3f6fc4" && colorOf("#abcdef") === "#abcdef" && colorOf("nope") === null);
}

// ---------------------------------------------------------------- the language
{
  const m = map(`local topics = { "Sets", "Logic", "Proof" }
local function branch(name, n)
  node(name) do
    for i = 1, n do node("Part " .. i) end
  end
end
map "Maths" do
  for i, t in ipairs(topics) do
    if i % 2 == 1 then branch(t, i) else node(t .. "!") end
  end
  node(string.upper("loud") .. " " .. tostring(#topics))
  node(math.floor(7 / 2) .. "," .. 7 // 2 .. "," .. 2 ^ 3)
  local t = {}
  table.insert(t, "x")
  table.insert(t, "y")
  node(table.concat(t, "+"))
  local k = 0
  while k < 3 do k = k + 1 end
  k = k - 2
  node("k=" .. k)
  local s = { a = 1 }
  s.b = 2
  node(type(s) .. type(nil) .. type("") .. tostring(s.a + s["b"]))
  node(string.format("%d-%s", 5, "five"))
  node(not nil and "yes" or "no")
end`);
  check("functions and loops", same(m.root.children.slice(0, 3).map(labels), [["Sets", ["Part 1"]], "Logic!", ["Proof", ["Part 1", "Part 2", "Part 3"]]]), m.root.children.map(labels));
  check("loop nodes are runs>1", node(m, "Part 2").runs > 1 && node(m, "Sets").runs > 1);
  check("string lib", !!node(m, "LOUD 3"));
  check("arithmetic", !!node(m, "3,3,8"), m.nodes.map((n) => n.label));
  check("table lib", !!node(m, "x+y"));
  check("while/repeat", !!node(m, "k=1"));
  check("types and fields", !!node(m, "tablenilstring3"), m.nodes.map((n) => n.label));
  check("string.format", !!node(m, "5-five"));
  check("and/or", !!node(m, "yes"));
}
{
  const m = map(`map "Out" do
  print("hello", 1 + 1)
  node "x"
end`);
  check("print goes to output", m.output.length === 1 && m.output[0].includes("hello") && m.output[0].includes("2"), m.output);
}

// ---------------------------------------------------------------- errors
{
  const e1 = err(`map "T" do\n  node "A"\n`);
  check("missing end", !!e1 && e1.line >= 1, e1?.message);
  const e2 = err(`node "Lonely"`);
  check("node outside map", !!e2, e2?.message);
  const e3 = err(`map "T" do\n  nod "A"\nend`);
  check("typo hint", !!e3 && /node "A"/.test(e3.message) && e3.line === 2, e3?.message);
  const e4 = err(`map "T" do\n  node(1 + nil)\nend`);
  check("runtime error has a line", !!e4 && e4.line === 2, e4);
  const e5 = err(`map "T" do\n  while true do end\nend`);
  check("endless loop stops", !!e5 && /long|steps/i.test(e5.message), e5?.message);
  const e6 = err(`map "T" do\n  for i = 1, 5000 do node("n" .. i) end\nend`);
  check("too many nodes", !!e6 && /node/i.test(e6.message), e6?.message);
  const e7 = err(`local function f() return f() end\nmap "T" do f() end`);
  check("deep recursion stops", !!e7, e7?.message);
  const e8 = err(`map "T" do\n  node "A"\n  link("A", "Nope")\nend`);
  check("unknown link", !!e8 && /Nope/.test(e8.message), e8?.message);
  const e9 = err(``);
  check("empty code asks for a map", !!e9 && /map/.test(e9.message));
  const e10 = err(`map "T" do\n  error("custom")\nend`);
  check("error()", !!e10 && /custom/.test(e10.message));
}

// ---------------------------------------------------------------- editing from the map
function edit(code: string, label: string, f: (code: string, n: MapNode) => ReturnType<typeof renameNode>) {
  const r = f(code, node(map(code), label));
  if (!r.ok) throw new Error(r.error);
  map(r.code); // still runs
  return r.code;
}
{
  const base = starterCode("Cells");
  const renamed = edit(base, "Second idea", (c, n) => renameNode(c, n, 'Say "hi" \\ there'));
  check("rename", node(map(renamed), 'Say "hi" \\ there').depth === 1 && renamed.includes(quote('Say "hi" \\ there')));
  const child = edit(base, "First idea", (c, n) => addChild(c, n, "New"));
  check("add child to a block", same(labels(node(map(child), "First idea")), ["First idea", ["A detail", "New"]]), child);
  check("child indented", child.includes('\n    node "New"\n  end'), child);
  const leafChild = edit(base, "Third idea", (c, n) => addChild(c, n, "Leaf"));
  check("add child to a leaf", same(labels(node(map(leafChild), "Third idea")), ["Third idea", ["Leaf"]]) && leafChild.includes('node "Third idea" do\n    node "Leaf"\n  end'), leafChild);
  const rootChild = edit(base, "Cells", (c, n) => addChild(c, n, "Fourth"));
  check("add branch to the root", map(rootChild).root.children.at(-1)!.label === "Fourth", rootChild);
  const sib = edit(base, "First idea", (c, n) => addSibling(c, n, "Between"));
  check("sibling after a block", same(map(sib).root.children.map((n) => n.label), ["First idea", "Between", "Second idea", "Third idea"]), sib);
  const del = edit(base, "First idea", (c, n) => deleteNode(c, n));
  check("delete with children", same(labels(map(del).root), ["Cells", ["Second idea", "Third idea"]]) && !del.includes("\n\n  node"), del);
  const col = edit(base, "Second idea", (c, n) => setOption(c, n, "color", '"blue"'));
  check("set colour (no table)", node(map(col), "Second idea").color === "blue" && col.includes('node "Second idea" { color = "blue" }'), col);
  const col2 = edit(col, "Second idea", (c, n) => setOption(c, n, "color", '"red"'));
  check("change colour", node(map(col2), "Second idea").color === "red");
  const shape = edit(col2, "Second idea", (c, n) => setOption(c, n, "shape", '"box"'));
  check("add a field", node(map(shape), "Second idea").shape === "box" && shape.includes('{ color = "red", shape = "box" }'), shape);
  const uncol = edit(shape, "Second idea", (c, n) => setOption(c, n, "color", null));
  check("remove a field", node(map(uncol), "Second idea").color === null && uncol.includes('{ shape = "box" }'), uncol);
  const bare = edit(uncol, "Second idea", (c, n) => setOption(c, n, "shape", null));
  check("remove the last field", bare.includes('node "Second idea"\n'), bare);
  const blockCol = edit(base, "First idea", (c, n) => setOption(c, n, "color", '"teal"'));
  check("colour on a node with a block", blockCol.includes('node "First idea" { color = "teal" } do'), blockCol);

  const oneLine = `map "T" do node "A" do node "B" end end`;
  const ol = edit(oneLine, "A", (c, n) => addChild(c, n, "C"));
  check("one-line block", same(labels(map(ol).root), ["T", [["A", ["B", "C"]]]]), ol);

  const looped = `map "T" do\n  for i = 1, 2 do node("N" .. i) end\n  node("Worked " .. 1)\nend`;
  const lm = map(looped);
  check("loop nodes locked", !renameNode(looped, node(lm, "N1"), "x").ok && !deleteNode(looped, node(lm, "N1")).ok);
  check("worked-out label locked", !renameNode(looped, node(lm, "Worked 1"), "x").ok && deleteNode(looped, node(lm, "Worked 1")).ok);
  check("root can't be deleted", !deleteNode(base, map(base).root).ok && !addSibling(base, map(base).root, "x").ok);

  const tabs = `map "T" do\n\tnode "A" do\n\t\tnode "B"\n\tend\nend`;
  const tb = edit(tabs, "A", (c, n) => addChild(c, n, "C"));
  check("keeps tab indents", tb.includes('\t\tnode "C"\n\tend'), tb);
  const four = `map "T" do\n    node "A"\nend`;
  const fr = edit(four, "A", (c, n) => addChild(c, n, "C"));
  check("keeps 4-space indents", fr.includes('    node "A" do\n        node "C"\n    end'), fr);
}

// ---------------------------------------------------------------- examples and layout
for (const ex of EXAMPLES) check(`example runs: ${ex.name}`, run(ex.code).ok, !run(ex.code).ok && (run(ex.code) as { error: Error }).error.message);
{
  const guide = /\n\n(map [\s\S]*?\nend)\n/.exec(ORBIT_GUIDE)?.[1] ?? "";
  check("the AI's guide example runs", !!guide && run(guide).ok, guide);
}
{
  const measure = (t: string, font: string) => t.length * parseFloat(/(\d+)px/.exec(font)![1]) * 0.55;
  for (const ex of EXAMPLES) {
    const l = layoutMap(map(ex.code), measure);
    const overlaps = l.nodes.some((a, i) => l.nodes.some((b, j) => j > i && a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h));
    check(`no nodes overlap: ${ex.name}`, !overlaps);
    check(`all inside the bounds: ${ex.name}`, l.nodes.every((n) => n.x >= l.bounds.x && n.y >= l.bounds.y && n.x + n.w <= l.bounds.x + l.bounds.w && n.y + n.h <= l.bounds.y + l.bounds.h));
    if (l.mode === "mind") check(`branches on both sides: ${ex.name}`, l.root.children.some((c) => c.side === 1) && (l.root.children.length < 2 || l.root.children.some((c) => c.side === -1)));
    if (l.mode === "mind") check(`children outward of parents: ${ex.name}`, l.nodes.every((n) => !n.parent || n.parent.depth === 0 || (n.side === 1 ? n.x > n.parent.x + n.parent.w : n.x + n.w < n.parent.x)));
    const mid = { x: l.root.x + l.root.w / 2, y: l.root.y + l.root.h / 2 };
    check(`clicking the centre finds it: ${ex.name}`, nodeAt(l, mid)?.key === l.root.key);
  }
  const l = layoutMap(map(`map "T" do\n  node "A" { side = "left" }\n  node "B" { side = "left" }\n  node "C"\nend`), measure);
  check("side = left is kept", l.nodes.filter((n) => n.side === -1).map((n) => n.node.label).join() === "A,B");
  const one = layoutMap(map(`map "T" do\n  node "A" do\n    node "A1" { color = "red" } do node "A1a" end\n  end\nend`), measure);
  const byLabel = (s: string) => one.nodes.find((n) => n.node.label === s)!;
  check("children keep their branch colour", byLabel("A").color === "#3f6fc4" && byLabel("A1").color === "#c94736" && byLabel("A1a").color === "#c94736");
}


// ---------------------------------------------------------------- layouts and math
{
  const measure = (t: string) => t.length * 8;
  const hasse = map(EXAMPLES.find((e) => e.name.startsWith("Divisors"))!.code);
  check("hasse: layout option", hasse.layout === "hasse");
  const lay = layoutMap(hasse, measure);
  const y = (label: string) => lay.nodes.find((n) => n.node.label === label)!.y;
  check("hasse: rows by level", y("12") < y("6") && y("6") === y("4") && y("4") < y("2") && y("3") === y("2") && y("2") < y("1"), lay.nodes.map((n) => [n.node.label, n.y]));
  check("hasse: no bowed links", lay.mode === "hasse" && lay.links.length === 2);
  const tree = map('map "T" { layout = "tree" } do node "A" do node "A1" end node "B" end');
  const tl = layoutMap(tree, measure);
  const t = (label: string) => tl.nodes.find((n) => n.node.label === label)!;
  check("tree: children below, side by side", t("A").y > t("T").y && t("A").y === t("B").y && t("A").x < t("B").x && t("A1").y > t("A").y);
  check("layout only on the map", /Only the map has a layout/.test(err('map "M" do node "A" { layout = "tree" } end')?.message ?? ""));
  check("layout values", /layout is "mind", "tree" or "hasse"/.test(err('map "M" { layout = "radial" } do end')?.message ?? ""));
  check("default layout is mind", map('map "M" do end').layout === "mind");
  check("math segments", same(mathSegments("Area $\\pi r^2$ ok"), [{ math: false, text: "Area " }, { math: true, text: "\\pi r^2" }, { math: false, text: " ok" }]));
  check("no math, no segments", mathSegments("costs $5") === null);
  const m = map('map "M" do node "$\\theta \\neq \\rho$" node "a\\tb" end');
  check("LaTeX keeps its backslashes inside $", m.nodes[1].label === "$\\theta \\neq \\rho$", m.nodes[1].label);
  check("escapes still work outside $", m.nodes[2].label === "a\tb");
  const ml = layoutMap(m, measure, (tex) => (tex.startsWith("\\theta") ? { w: 3, h: 1 } : null));
  check("math nodes get segments", !!ml.nodes[1].segs && ml.nodes[1].segs[0].math && ml.nodes[1].segs[0].w > 40 && !ml.pending);
  check("pending math is flagged", layoutMap(map('map "M" do node "$x^2$" end'), measure).pending);
  for (const e of EXAMPLES) check(`example runs: ${e.name}`, run(e.code).ok, !run(e.code).ok && (run(e.code) as { error: Error }).error.message);
}

// ---------------------------------------------------------------- links from the map, and drawing
{
  const base = starterCode("Cells");
  const m0 = map(base);
  const r = addLink(base, m0.root, "First idea", "Third idea");
  check("addLink writes link(…) inside the map", r.ok && /\n  link\("First idea", "Third idea"\)\n/.test(r.code), r.ok && r.code);
  const m1 = map((r as { code: string }).code);
  check("and the link is made", m1.links.length === 1 && m1.links[0].from.label === "First idea" && m1.links[0].to.label === "Third idea");
  const again = addLink((r as { code: string }).code, m1.root, "Third idea", "First idea", [{ from: "First idea", to: "Third idea" }]);
  check("not twice", !again.ok);
  const measure = (t: string, font: string) => t.length * parseFloat(/(\d+)px/.exec(font)![1]) * 0.55;
  const l1 = layoutMap(m1, measure);
  check("a link knows where its code is", (r as { code: string }).code.slice(l1.links[0].src.from, l1.links[0].src.to).startsWith("link("));
  const gone = deleteLink((r as { code: string }).code, l1.links[0].src);
  check("deleteLink takes its line", gone.ok && gone.code === base, gone.ok && gone.code);
  const twice = map(`map "T" do\n  node "A"\n  node "B" do node "A" end\nend`);
  const a2 = twice.nodes.find((n) => n.label === "A" && n.depth === 2)!;
  check("a repeated label can't name a link", linkName(a2, twice.nodes) === null && linkName(twice.nodes.find((n) => n.label === "B")!, twice.nodes) === "B");
  check("so it gets a fresh id", freshId(a2, twice.nodes) === "a");

  // Strokes, in map units at zoom 1.
  const l = layoutMap(map(base), measure);
  const byLabel = (t: string) => l.nodes.find((n) => n.node.label === t)!;
  const mid = (t: string) => ({ x: byLabel(t).x + byLabel(t).w / 2, y: byLabel(t).y + byLabel(t).h / 2 });
  const line = (a: { x: number; y: number }, b: { x: number; y: number }, n = 20) => Array.from({ length: n + 1 }, (_, i) => ({ x: a.x + ((b.x - a.x) * i) / n, y: a.y + ((b.y - a.y) * i) / n }));
  const first = mid("First idea");
  const out = { x: first.x + (byLabel("First idea").side === 1 ? 260 : -260), y: first.y - 40 };
  const child = strokeMeaning(l, line(first, out));
  check("a stroke out of an idea adds one under it", child?.kind === "child" && child.parent.node.label === "First idea" && child.side === null && child.shape === null, child);
  const rootMid = mid("Cells");
  const left = strokeMeaning(l, line(rootMid, { x: rootMid.x - 500, y: rootMid.y + 300 }));
  check("out of the centre, on the side it went", left?.kind === "child" && left.parent.depth === 0 && left.side === "left", left);
  const link = strokeMeaning(l, line(mid("First idea"), mid("Third idea")));
  check("from one idea to another links them", link?.kind === "link" && link.from.node.label === "First idea" && link.to.node.label === "Third idea", link);
  const b = l.bounds;
  const far = { x: b.x + b.w + 300, y: b.y + b.h + 300 };
  const circle = Array.from({ length: 41 }, (_, i) => ({ x: far.x + 60 * Math.cos((i / 40) * 2 * Math.PI), y: far.y + 40 * Math.sin((i / 40) * 2 * Math.PI) }));
  const loop = strokeMeaning(l, circle);
  check("a loop in empty space adds an oval", loop?.kind === "child" && loop.shape === "circle", loop);
  const square = [...line(far, { x: far.x + 120, y: far.y }), ...line({ x: far.x + 120, y: far.y }, { x: far.x + 120, y: far.y + 90 }), ...line({ x: far.x + 120, y: far.y + 90 }, { x: far.x, y: far.y + 90 }), ...line({ x: far.x, y: far.y + 90 }, far)];
  const boxy = strokeMeaning(l, square);
  check("a boxy loop, a box", boxy?.kind === "child" && boxy.shape === "box", boxy);
  const n = byLabel("Second idea");
  const around = Array.from({ length: 41 }, (_, i) => ({ x: n.x + n.w / 2 + (n.w / 2 + 30) * Math.cos((i / 40) * 2 * Math.PI), y: n.y + n.h / 2 + (n.h / 2 + 30) * Math.sin((i / 40) * 2 * Math.PI) }));
  const sel = strokeMeaning(l, around);
  check("a loop round an idea selects it", sel?.kind === "select" && sel.node === n, sel);
  const zig = Array.from({ length: 30 }, (_, i) => ({ x: n.x + 6 + ((i % 2) * (n.w - 12)), y: n.y + n.h / 2 + (i % 3) - 1 }));
  const del = strokeMeaning(l, zig);
  check("a scribble deletes", del?.kind === "delete" && del.node === n, del);
  const centreScribble = Array.from({ length: 30 }, (_, i) => ({ x: l.root.x + 6 + ((i % 2) * (l.root.w - 12)), y: l.root.y + l.root.h / 2 }));
  check("but not the centre", strokeMeaning(l, centreScribble)?.kind !== "delete");
  const [a, z, k] = linkCurve(l1.links[0]);
  const onCurve = { x: 0.25 * a.x + 0.5 * k.x + 0.25 * z.x, y: 0.25 * a.y + 0.5 * k.y + 0.25 * z.y };
  check("a link is found on its curve, not far off", linkAt(l1, onCurve, 8) === l1.links[0] && linkAt(l1, { x: onCurve.x + 400, y: onCurve.y + 400 }, 8) === null);
}

console.log(`orbit: ${passed} passed, ${failed} failed`);
if (failed) process.exit(1);
