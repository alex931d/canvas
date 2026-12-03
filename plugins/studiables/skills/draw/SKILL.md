---
name: draw
description: Explain a topic visually on the user's Studiables canvas, with typeset equations, chemistry, graphs, notes and diagrams laid out like good study notes. Use when the user asks to draw, sketch, diagram, explain on the canvas or whiteboard, make study notes or slides in Studiables, or runs /studiables:draw.
argument-hint: "[topic, or what to add to which drawing]"
---

# Draw it on Studiables

The user wants something on their Studiables canvas: $ARGUMENTS

Use the `studiables` MCP tools (list_drawings, create_drawing, read_drawing, add_to_drawing, update_elements, delete_elements).

## Pick the drawing

- If the user named a drawing, find it with `list_drawings` and call `read_drawing` before adding, so new items fit what's there.
- Otherwise make a new one with `create_drawing`, titled after the topic ("Quadratic formula", "Stoichiometry: limiting reagent").

## Lay it out like good notes

Plan the page before adding anything: a heading, then a few short blocks, each one idea. Add it in one `add_to_drawing` call where you can, so it lands as one group.

- **Heading:** a `text` item, size 52–64.
- **Equations:** always `math` (LaTeX, no `$`), never plain text. One step per item, so the working reads top to bottom.
- **Chemistry:** `chem` with mhchem, like `2H2 + O2 -> 2H2O` or `Fe^3+`.
- **Graphs:** `graph` with functions of x; set `xRange` to where the interesting part is.
- **Asides and tips:** `note` (a sticky note), short.
- **Steps or checklists:** `todo` with columns, like To do / Done.
- **Diagrams:** `rect`, `ellipse`, `arrow` and `text` with explicit `x`/`y` (relative to the group), on a grid of about 40.
- **Presentations:** one `slide` frame per slide (1280×720), with that slide's items placed inside it.

Keep a column about 900 wide, leave about 40 between blocks, and put side notes or a graph to the right (x ≈ 960) rather than in the column.

## Finish

Share the drawing's link from the tool result, and say in a line what you put on it. If a tool says the token isn't valid or the membership has ended, tell the user to check Settings › API and Claude on studiables.com, then run `/plugin` to update the plugin's token.
