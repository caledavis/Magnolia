# Store screenshots

The seven screenshots the Microsoft Store listing uses, taken from the real
app rather than mocked up:

| | View |
| --- | --- |
| 1 | A coded PDF, scrolled to where the codings gather |
| 2 | The graphical query builder |
| 3 | Code Co-Occurrences, Visual mode |
| 4 | Word Combinations, the word tree, one branch highlighted |
| 5 | Results in Documents, Map mode, two queries either side of a border |
| 6 | A survey's overview, one question of each type Magnolia detects |
| 7 | A Framework Matrix with its cells written |

```bash
cargo build -p magnolia        # automation is compiled out of release builds
npm run store-screenshots      # ~3 minutes; writes PNGs to out/
```

Each is 1600 × 913 PNG, inside the Store's 1366 × 768 – 3840 × 2160 range.
`out/` is ignored by git: upload from there to Partner Center.

## How it works

`shots.mjs` starts the Vite dev server the debug build loads its pages
from, seeds an empty project with `qdpx_tool`, and runs Magnolia with
`MAGNOLIA_AUTOMATION` (debug-only, `src-tauri/src/automation.rs`) pointed
at `spec.js`.

`spec.js` runs inside the app. It builds the project through the app's own
stores — so text layers, survey parsing and PDF page offsets are the real
ones — then opens each view, logs `READY <name>`, and waits. `shots.mjs`
captures the window with `capture.ps1` and writes an ack file that lets the
script step on, so no shot races the view it's meant to show.

The ack files live in `src/renderer` because that is Vite's root
(`vite.config.mts`) and so the only place the dev server will serve them
from; anywhere else it answers `index.html` and the page cannot tell the
difference. They are cleared at both ends of a run.

**Windows only.** `automation_capture` in the app is macOS-only, which is
what `capture.ps1` works around: `PrintWindow` with `PW_RENDERFULLCONTENT`,
falling back to raising the window and reading the screen, then cropping
the shadow a frameless window casts.

## The manual checks that ride along

The same runner drives some of the hand-tests in `e2e/MANUAL-TESTS.md`,
which is how 1, 3, 4, 5, 6 and 8 were recorded on 2026-12-08:

```bash
node scripts/store-screenshots/shots.mjs --spec checks.js   # items 1, 3, 4, 5, 8
node scripts/store-screenshots/shots.mjs --spec item6.js    # item 6, at three widths
node scripts/store-screenshots/shots.mjs --spec charts.js   # SVG text in Code Frequencies / Code Orders
node scripts/store-screenshots/shots.mjs --spec geo.js      # items 14, 15, 16: locations, the box, the Results Map
```

Each reports `CHECK ok` / `CHECK FAIL` and captures the views worth looking
at. Two things they can't stand in for: item 2 needs real typing (the
webview's own undo stack is only filled by keystrokes), and item 5's PDF,
picture and video halves need real pointer work.

`geo.js` reaches OpenStreetMap for real — Nominatim for the search,
OpenFreeMap for the tiles — so the machine has to be online, and a run
with no network proves nothing. The Results Map is a window of its own,
which no script here runs in: it is asked about itself with
`automation_eval`, and the script it runs there reports through the same
log as everything else.

Four traps, in case a check ever looks like a bug:

- a context menu is `position: fixed`, so `offsetParent` is null and the
  usual "is it visible" test always says no — measure it instead
- `Ctrl+<n>` only codes when a code has that hotkey (`code.hotkey`)
- `Ctrl+C` only picks up something inside a `[draggable="true"]`
- each map hands its MapLibre instance to its container element in a
  development build (`GeoMap.tsx`), and `queryRenderedFeatures` is the
  honest question to ask it: a layer is there whether or not it draws

## Changing what's in them

`content.js` holds the project: a made-up supporter study for the 2026
State of Origin series, interviewed across Queensland and New South Wales.
Everything in it is invented. Interviews carry the place they were recorded
(which is what puts them on the map), the phrases to code, and which codes
go on each — a phrase with two codes is what gives Code Co-Occurrences
something to count. The survey's first four questions are deliberately one
of each type (`single-choice`, `multi-select`, `numeric`, `open-ended`) so
the overview shows how each is displayed.

`report.html` is the PDF's source; the PDF itself is printed with headless
Edge on the first run and kept in `out/`.

`spec.js` holds the shot list. Tools take their configuration directly
(`rowCodeGuids`, `queryGuids`, `rows`/`summaries`…) rather than being
dragged into, since a screenshot can't drag.

## If a shot comes out empty or wrong

- **Nothing opens, "the project never opened"**: the debug build is stale
  against the renderer — rebuild it (`cargo build -p magnolia`). The same
  staleness breaks `npm run e2e`.
- **A tool shows its empty state**: it wants configuration `spec.js` isn't
  passing. The component's `Props.savedConfig` says what it reads.
- **A shot shows the previous view**: the ack handshake has broken; check
  the ack files are being written into `src/renderer`.
