# Working on Rootline

Notes for whoever maintains the engine next: how the pieces fit, how to run and
check them, and the rules that keep real family data out of this public
repository. [README.md](README.md) covers what Rootline is and how a family site
uses it. [PRODUCT.md](PRODUCT.md) says who it is for, and [DESIGN.md](DESIGN.md)
holds the visual system.

## Setup

```bash
pnpm install        # also points git at .githooks (the privacy guardrails)
pnpm demo           # the invented demo family at http://localhost:5173
pnpm demo --port 5195 --host   # another port, reachable from an iPad on the network
```

Before committing:

```bash
pnpm lint
pnpm typecheck
pnpm test
```

`pnpm lint` runs typescript-eslint's recommended rules everywhere, and the React
hooks rules (rules of hooks, exhaustive effect dependencies) on the viewer. The
hooks plugin's React Compiler rules stay off. The viewer isn't compiled by the
React Compiler, and it keeps its camera and latest handlers in refs on purpose;
`eslint.config.js` explains why. Where an effect leaves out a dependency
deliberately, the disable comment says why. The test suite takes a few seconds. If tests time out on a busy machine (for
example while Spotlight is indexing), rerun once the load drops before you
investigate.

## Layout

| Path | What it holds |
|---|---|
| `src/schema/` | zod schemas: records (people, claims, citations), site config, the built bundle, genealogical dates |
| `src/build/load.ts`, `model.ts`, `ids.ts`, `pipeline.ts` | Read base and overlay YAML, resolve canonical ids through `matches.yaml`, merge into one model |
| `src/build/bundle.ts` | Turn the model into the viewer's `bundle.json`: audience rules, living-person privacy, the privacy lint |
| `src/build/media.ts` | Image variants (WebP) through sharp |
| `src/build/emit.ts` | `rootline build`: viewer + bundle + media into one static folder; the artifact budget lives in `budget.ts` |
| `src/build/dev.ts` | `rootline dev`: Vite dev server fed by a live bundle that reloads on data changes |
| `src/build/review.ts`, `authoring.ts` | `rootline review` (REVIEW.md) and helpers for writing overlays |
| `src/build/config-load.ts` | Finds and loads `rootline.config.*`; finds the engine's own folder |
| `src/validate/` | The validator and its readable report. It reports and never fixes |
| `src/viewer/` | The React viewer. `App.tsx` holds the header, search, options and panels. `scene/` draws and moves the tree, including far-zoom groups and the camera. `pane/` is the reading panel and guide. `layout/` places people. `lib/` holds data, search, kinship, faces and icons. `theme/` holds the CSS and fonts |
| `src/cli.ts`, `bin/rootline.js` | The command line |
| `src/index.ts` | What a site's `rootline.config.ts` imports as `rootline` |
| `examples/demo-family/` | The invented Ashdown family used for every demo, screenshot and test |
| `scripts/gen-demo-docs.ts` | `pnpm demo:docs`: redraws the demo family's placeholder documents |
| `scripts/faces-sheet.tsx` | A contact sheet of every cameo face: `tsx scripts/faces-sheet.tsx out.html` |
| `.impeccable/` | Design tooling state. `design.json` lags DESIGN.md; regenerate it from DESIGN.md before relying on it |

## How the CLI runs

- `bin/rootline.js` runs the bundled `dist/cli.js` when it exists, otherwise the
  TypeScript source through tsx. Set `ROOTLINE_FROM_SOURCE=1` to force the source.
- `pnpm build` produces `dist/cli.js` and `dist/index.js` (tsup) and
  `dist/viewer/` (Vite). `dist/` is git-ignored.
- The engine finds its own folder by walking up to the `package.json` named
  `rootline`. Counting folders up from the current file breaks, because the
  bundle sits one folder shallower than the source.
- A site's `rootline.config.ts` is loaded with jiti, with `rootline` aliased to
  `src/index.ts`. Config changes need no build.

## The viewer build

`rootline build` copies the prebuilt viewer from `dist/viewer/`. If any file in
`src/viewer/`, `src/schema/` or `vite.config.ts` is newer than that copy, it runs
the Vite build first. Without this check, a site once shipped an old viewer with
new data. `--rebuild-viewer` forces a rebuild. `rootline dev` always serves the
viewer source through Vite, so it never goes stale. A change to the build code
(`src/build`, `src/schema`, `src/validate`) needs a restart of `rootline dev`; it
prints a warning when that happens.

## Working next to a private family site

A family site lives in its own private repository, checked out beside this one,
and depends on the engine with `"rootline": "link:../rootline"`. Its builds and
deploys use **this working tree as it is**, uncommitted changes included. Run the
tests before you build or deploy a family site after editing the engine.

Use the demo family for everything that leaves your machine: screenshots, design
reviews, bug reports, commit messages, issues, examples. Reviewers and agents
should open the demo server, not a family site's.

## Privacy guardrails

This repository must never contain real family data. `.githooks/pre-commit` blocks:

- GEDCOM and Family Tree Maker files (`*.ged`, `*.ftm*`);
- pdf, jpg, png and tif files outside `examples/`;
- any staged text or path matching a term in `.private-terms`.

`.private-terms` is git-ignored and local to each checkout: one term per line,
`#` for comments. Put the real surnames, places and other identifying words from
your own family there. The hook skips that check, with a warning, when the file
is missing. Never commit the file or quote its contents.

## Commits and releases

- One commit per logical change. The message explains why, not just what.
- The repository is public on GitHub. It is not published to npm yet; family
  sites link to a local checkout.
- Run `pnpm audit --prod` before each release.
- The license is MIT, "The Rootline contributors".
