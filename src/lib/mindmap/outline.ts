import { plainText } from "@/lib/text/plain";
import { run, type MapNode } from "./orbit";

/**
 * A mind map as an indented outline (labels, their notes, and the links
 * between them), for the AI tutor to read. Null if the code has a mistake.
 */
export function mindmapOutline(source: string, maxLines = 120): { title: string; outline: string } | null {
  const r = run(source);
  if (!r.ok) return null;
  const lines: string[] = [];
  const walk = (n: MapNode) => {
    if (lines.length >= maxLines) return;
    const note = n.note ? ` (${plainText(n.note)})` : "";
    lines.push(`${"  ".repeat(n.depth)}- ${plainText(n.label)}${note}`);
    n.children.forEach(walk);
  };
  walk(r.map.root);
  for (const l of r.map.links.slice(0, 20)) lines.push(`Link: ${plainText(l.from.label)} -> ${plainText(l.to.label)}${l.label ? ` (${plainText(l.label)})` : ""}`);
  return { title: plainText(r.map.root.label), outline: lines.join("\n") };
}
