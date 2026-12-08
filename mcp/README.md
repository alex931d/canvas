# Studiables for AI assistant

This is an MCP server that lets AI assistant draw on your Studiables canvas. Ask
AI assistant to explain something, and it can put the equations, chemistry, graphs,
notes, diagrams, to-do boards and slides straight onto a drawing. If you have
the drawing open, you see them appear as AI assistant adds them.

It works with coding assistants, desktop assistants and any other MCP client. It needs a
Studiables membership and Node.js 18 or later.

## Set it up

### 1. Make an API token

In Studiables, open **Settings › API and AI assistant**, give the token a name (like
"desktop assistants") and select **Make token**.

The token is shown once. Studiables fills it into the setup lines below for
you, so you can copy them from there.

### 2. Add the server to AI assistant

**coding assistants**: run this in a terminal, with your token and the address of
your Studiables site:

```bash
assistant mcp add --env STUDIABLES_TOKEN=stb_your_token --env STUDIABLES_URL=https://your-studiables-site --scope user studiables -- npx -y github:alex931d/canvas#mcp
```

`--scope user` makes Studiables available in every project. Leave it out to add
it to the current project only. Check it's connected with `assistant mcp list`, or
`/mcp` inside coding assistants.

**assistant plugin**: instead of the command above, you can install the
Studiables plugin, which also teaches AI assistant to lay out good study notes
(`/studiables:draw <topic>`). Run these in coding assistants:

```
/plugin marketplace add alex931d/canvas
/plugin install studiables@studiables
```

It asks for your token when you enable it and keeps it in your system's
secure storage. Change it later with `/plugin configure studiables@studiables`.

**desktop assistants**: open **Settings › Developer › Edit Config** and add
`studiables` to `mcpServers` in `mcp.json`:

```json
{
  "mcpServers": {
    "studiables": {
      "command": "npx",
      "args": ["-y", "github:alex931d/canvas#mcp"],
      "env": {
        "STUDIABLES_TOKEN": "stb_your_token",
        "STUDIABLES_URL": "https://your-studiables-site"
      }
    }
  }
}
```

Then quit and reopen desktop assistants.

**Other MCP clients**: run `npx -y github:alex931d/canvas#mcp` as a stdio
server with the two environment variables set.

| Variable           | What it is                                                     |
| ------------------ | -------------------------------------------------------------- |
| `STUDIABLES_TOKEN` | Your API token. Required.                                      |
| `STUDIABLES_URL`   | Your Studiables site. Defaults to `https://studiables.com`.    |

### 3. Ask AI assistant to draw

For example:

- "Make a drawing called Quadratics and work through solving x² − 5x + 6 = 0, with a graph of the parabola."
- "On my Chemistry drawing, balance the combustion of propane and add a note on why the coefficients change."
- "Make three slides introducing Newton's laws, one law per slide, each with an equation and a diagram."
- "Read my Revision drawing and add a to-do board for the topics I haven't covered yet."

AI assistant shares the drawing's link when it's done.

## What AI assistant can do

| Tool              | What it does                                                                 |
| ----------------- | ---------------------------------------------------------------------------- |
| `list_drawings`   | Lists your drawings and the ones shared with you.                            |
| `create_drawing`  | Makes a new drawing in your account.                                         |
| `read_drawing`    | Describes what's on a drawing, so AI assistant can add to it or change it.         |
| `add_to_drawing`  | Puts items on a drawing (see below).                                         |
| `update_elements` | Moves elements, or changes their text, equation, color or size.              |
| `delete_elements` | Removes elements by id. AI assistant is told to delete only what you ask it to.    |

AI assistant can only reach drawings you can reach. On a drawing shared with you as
view only, it can read but not change anything.

## Items

`add_to_drawing` takes a list of items. Studiables works out their sizes (it
typesets equations on the server), stacks them top to bottom, and places the
group below what's already on the drawing. Give an item `x` and `y` to place
it yourself; they're relative to the group's top-left corner.

| Type      | Fields                                                                                   |
| --------- | ---------------------------------------------------------------------------------------- |
| `text`    | `text`, `size` (28), `font` (`sans`, `hand`, `mono`), `color`                             |
| `math`    | `latex` (no `$`), `size` (36), `color`                                                   |
| `chem`    | `formula` in mhchem notation, like `2H2 + O2 -> 2H2O`                                    |
| `graph`   | `functions` of x, like `"x^2 - 4"` or `{ "expr": "sin(x)", "color": "#2a62c9" }`; `xRange`, `yRange`, `w`, `h`, `grid` |
| `note`    | `text`, `w` (280), `size`, `fill`: a sticky note in handwriting, wrapped to its width     |
| `rect`    | `w`, `h`, `color`, `fill`, `width`, `sketchy`                                            |
| `ellipse` | `w`, `h`, `color`, `fill`, `width`, `sketchy`                                            |
| `arrow`   | `from`, `to` as `[x, y]`, `color`, `width`, `sketchy`                                    |
| `line`    | `from`, `to`, `color`, `width`, `sketchy`                                                |
| `pen`     | `points` as `[[x, y], …]`, `color`, `width`, `brush` (`ink`, `marker`, `highlighter`)    |
| `todo`    | `title`, `columns` as `[{ "title": "To do", "cards": ["…"] }, …]`; the last column is done |
| `slide`   | `title`, `w` (1280), `h` (720): a frame for presenting                                    |
| `mindmap` | `code` (Orbit, a Lua-like language: `map "Topic" do node "Idea" end`), `w`: a mind map |

Colors are `#rrggbb`. Coordinates are canvas units, about a pixel at 100% zoom,
with y growing downward.

## The REST API

The MCP server is a thin layer over the Studiables REST API, which you can
also call yourself. Every request needs your token:

```bash
export STUDIABLES_URL=https://your-studiables-site
export STUDIABLES_TOKEN=stb_your_token
curl -H "Authorization: Bearer $STUDIABLES_TOKEN" "$STUDIABLES_URL/api/v1/me"
```

| Method   | Path                                 | Body                                                  |
| -------- | ------------------------------------ | ----------------------------------------------------- |
| `GET`    | `/api/v1/me`                         |                                                       |
| `GET`    | `/api/v1/drawings`                   |                                                       |
| `POST`   | `/api/v1/drawings`                   | `{ "title": "…" }`                                    |
| `GET`    | `/api/v1/drawings/:id`               | Add `?raw=1` for the canvas's own element format.     |
| `POST`   | `/api/v1/drawings/:id/items`         | `{ "items": [...], "place": "below", "gap": 40 }`     |
| `PATCH`  | `/api/v1/drawings/:id/elements`      | `{ "changes": [{ "id": "…", "dx": 0, "dy": 0, "set": { … } }] }` |
| `DELETE` | `/api/v1/drawings/:id/elements`      | `{ "ids": ["…"] }`                                    |

`place` is `"below"` (the default), `"right"`, or a point like
`{ "x": 0, "y": 600 }`.

For example, to add a heading and an equation:

```bash
curl -X POST "$STUDIABLES_URL/api/v1/drawings/$DRAWING_ID/items" \
  -H "Authorization: Bearer $STUDIABLES_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"items":[{"type":"text","text":"Kinematics","size":56},{"type":"math","latex":"v = u + at"}]}'
```

The answer lists what was added, with each item's element ids and position.

### Errors

Errors come back as JSON, like `{ "error": "items[1]: That LaTeX can't be typeset: Missing close brace" }`.

| Status | Meaning                                                                 |
| ------ | ----------------------------------------------------------------------- |
| 400    | The body isn't JSON.                                                    |
| 401    | The token is missing, wrong or revoked.                                 |
| 402    | Your membership has ended.                                              |
| 403    | The drawing is shared with you as view only.                            |
| 404    | No drawing with that id that you can see, or none of those elements.    |
| 413    | The body is over 2 MB.                                                  |
| 422    | Something in the body doesn't fit. The error names the item and the problem, and nothing is added. |
| 429    | Too many requests. Wait for the number of seconds in `Retry-After`.     |

You can make 120 requests in a burst, then two a second.

## Keeping your token safe

A token can read and change every drawing you can. Treat it like a password:

- Don't commit it or paste it into shared documents.
- Make one token per app, so you can revoke one without affecting the others.
- Revoke a token in **Settings › API and AI assistant** if it leaks. It stops working at once.

Studiables stores only a hash of each token, so it can't show you a token
again. If you lose one, revoke it and make a new one.

## Run it from a copy

To run the server from your own copy instead of through `npx`:

```bash
git clone --branch mcp https://github.com/alex931d/canvas.git studiables-mcp
cd studiables-mcp
npm install
```

Then use `node /full/path/to/studiables-mcp/server.mjs` as the command in your
client's setup, in place of `npx -y github:alex931d/canvas#mcp`.

## Troubleshooting

- **"STUDIABLES_TOKEN isn't set"**: the token isn't in the server's environment. Check the `env` in your setup, then restart the client.
- **"That API token isn't valid"**: the token was revoked or mistyped. Make a new one.
- **"Couldn't reach …"** or **"something that isn't JSON"**: check `STUDIABLES_URL`. It's the address of the site, without `/api`.
- **desktop assistants doesn't show the tools**: check that `node --version` is 18 or later, and that `npx` runs in a terminal. Then quit and reopen desktop assistants.

The server's code is on the [`main` branch](https://github.com/alex931d/canvas/tree/main/mcp),
in `mcp/`. This branch is generated from that folder.
