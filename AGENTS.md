# AGENTS.md — Guide for AI assistants editing this project

Circuit Studio is a schematic drawing app written in **plain HTML, CSS and JavaScript**. It has no framework, no build step and no dependencies. It must keep working when `index.html` is opened directly from disk (file://), and when it is hosted on GitHub Pages as an installable PWA.

The owner reads Traditional Chinese. UI text and code comments are in Traditional Chinese, and new UI text should be too.

## Hard rules
- Do **not** add frameworks, bundlers, npm packages, TypeScript or ES modules (`import`/`export`). Each file is a classic `<script>` that attaches to the global `window.App`. ES modules break the app when it is opened from file://.
- Do not load anything from a CDN or the network. The app must work offline.
- Script order in `index.html` matters: components → components-more → geometry → state → render → editor → export → ui → main.
- Keep saved files backward compatible. Old `.json` projects must still open. If you add a field, give it a default in `App.doc.sanitize()` (state.js). Never rename existing fields.
- Everything read from a file goes through `sanitize()`. Text is inserted into SVG/HTML only through `App.geo.esc()`.
- After any change, bump `VERSION` in **both** `sw.js` and `js/main.js` (`App.VERSION`), and add any new file to the `FILES` list in `sw.js`.

## Architecture
| File | Responsibility |
|---|---|
| `js/components.js` | `App.COMPONENTS`, the symbol library. Each entry: `cat`, `name`, `prefix`/`label`, `pins [{n,x,y}]` (multiples of 10, origin at center), `bb [x1,y1,x2,y2]`, `svg` (use `currentColor`), optional `spice {order, dflt}` and `nameInside`. Pin direction `d` is filled in automatically. |
| `js/components-more.js` | More components in the same format (switches, analog blocks, logic, signal flow, annotations, special diodes/transistors, devices) and the final `App.CATEGORIES`. |
| `js/geometry.js` | `App.geo`: transforms (`tp`, `pins`), boxes, sub/superscript text (`textSegs`, `richSVG`), label layout, orthogonal wire routing (`route`), junction dots. Pure functions. |
| `js/state.js` | `App.state` (project, selection, tool, views, undo/redo, prefs) and `App.doc` (helpers, `pushUndo`, `commit`, autosave to localStorage, `sanitize`). The data format is documented at the top of the file. |
| `js/render.js` | `App.render.contentSVG(sheet, {only})` builds the drawing (also used for export). `draw()` also builds the editing overlay with hit areas (`data-k` = item, wire, label, rh, lh). |
| `js/editor.js` | `App.ed`: pointer and touch handling, tools (select, wire, text, rect, line, place), and edit operations (rotate, flip, copy, paste, dup, del, nudge, zoom, fit). |
| `js/export.js` | `App.io`: save/open (Claude downloads, then File System Access API, then `<a download>`), SVG/PNG export, clipboard, SPICE netlist. |
| `js/ui.js` | `ACTIONS` registry (`App.actions`), `MENUS`, toolbar, keyboard map (built from each action's `key`/`keys`), component library panel, inspector panel, tabs, status bar, dialogs, toast. |
| `js/main.js` | Startup, example circuit, service worker registration and the update prompt. |

## How changes are made
- **Every edit** follows this pattern: `App.doc.pushUndo()` → mutate `App.state.project` → `App.doc.commit()`. `commit()` normalizes wires, redraws, refreshes the UI and autosaves.
- **New component:** add one entry to `App.COMPONENTS`. Nothing else is needed. The library panel, hit testing, labels and netlist pick it up automatically.
- **New command:** add an entry to `ACTIONS` in ui.js (`label`, optional `key`, `run`, optional `enabled`/`on`), then put its name in `MENUS` and/or the toolbar. The keyboard shortcut works automatically.
- **New object property:** add a control to `inspectorHTML()` with `data-p="field"` (`data-t="num"|"bool"`; `data-live` for text typed live). The generic handler writes it to the selected objects. Also render it in `render.js` and default it in `sanitize()`.
- Coordinates are world units. The grid is `App.GRID` (10). Wires connect only where points coincide exactly, so keep pins on the grid.

## Testing checklist
Open `index.html` directly and also through a local server (`python -m http.server`). Check that: components place and rotate; wires connect, and dots appear at T-junctions; dragging a component drags its wires; undo/redo work; save → open round-trips; PNG/SVG export looks right; the browser console shows no errors; the phone layout (≤760px) still works.
