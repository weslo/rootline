# Rootline

An evidence-first family tree engine. Every fact and every relationship is a
**claim with citations**, and the viewer shows how each one is substantiated.
The tree is drawn as roots: one person at the top, with ancestors growing down
through bands of history.

- **Claims, not facts.** Births, deaths, marriages, offices and even parentage are
  claims. Each has citations and a confidence tier: documented, published, compiled,
  tradition or legend. Competing claims are kept and shown.
- **A validator that reports and never fixes.** It flags impossible ages, posthumous
  births, cycles, likely duplicates, uncited claims, conflicts and unparseable Old
  Style dates.
- **Two layers.** An imported *base* layer (a chart, a GEDCOM) plus hand-curated
  *overlays*. Overlays refer to people by stable canonical ids, and `matches.yaml`
  maps import keys onto those ids.
- **Privacy is applied at build time.** Anyone born within the last 110 years with
  no death record counts as living: family audience only, birth year only.
  `--audience public` strips everything that isn't public. A privacy lint fails
  the build if it finds email addresses, phone numbers or street addresses.
- **One static site, two targets:** a static host such as Cloudflare Pages, or a
  Claude artifact, with the artifact size budget and sandbox rules enforced.

## Quick start

```bash
pnpm install
pnpm demo                                  # dev server on the fictional demo family
node bin/rootline.js validate examples/demo-family
node bin/rootline.js build examples/demo-family --target static --out out/static
node bin/rootline.js build examples/demo-family --target artifact --out out/artifact
pnpm test
```

## A family site

A family site is just data and config; it holds no viewer code:

```
my-family/
  rootline.config.ts     title, root person, theme, badges
  data/base/*.yaml       imported layers (keys like chart:26)
  data/overlay/*.yaml    curated claims, citations, media, review items
  data/overlay/**/*.md   stories (YAML frontmatter: title, about)
  data/matches.yaml      canonical id: [import keys]
  media/                 scans and photos referenced by overlays
```

```ts
import { defineConfig } from 'rootline';
export default defineConfig({
  title: 'The Ashdown Roots',
  root: 'juniper-ashdown-1996',
  badges: { 'first-settlers': { label: 'First Settlers', color: '#2f5d50' } },
  theme: { eras: [{ id: 'now', label: 'Our time', from: 1940 }, /* … */] },
});
```

### The viewer

- **Look:** the family is cut into layered slate, one layer per era, with each
  person on a dark granite plate. Every surface is dark stone. Headings are set in
  Marcellus (bundled, OFL); names and reading text use the device's own sans for
  clarity. Each person wears a nonspecific cameo face for their period (seven, from
  before 500 to 1900 on) and for man, woman or not recorded; none is a likeness. Gold marks the person
  you opened, the nearest line from them to anyone you point at, and how that person
  is related to them.
  Palette and era names come from the config.
- **Layout:** ancestors grow down from the first person on a time axis. Line
  styles show how sure each link is. Other possible parents are drawn as faint,
  dashed branches; "Likeliest parents only", under Options, hides them for the
  visit, and the corner says how many it hides. Someone reached along two lines
  appears once, with a ×2 badge. Every ancestor is drawn, however far back.
- **Zoom levels:** zoomed out, the plates draw in to the faces (hover one for its
  name); further out, where faces would crowd, nearby people gather into groups with
  a count, which part again as you zoom in; closer in, name plates. Buttons in the
  corner zoom in, out and to the whole tree, as "+", "-" and "0" do.
- **Reading:** a panel per person lists each fact with its source underneath, links
  into the scanned page, and a document viewer with transcriptions. There is also
  search, the nearest line and tie to whoever is open (on a touch screen, tap once
  to see it and again to open), a tooltip on every line saying what kind it is, and
  highlights under Options (how sure each person's place in the tree is, documents,
  societies) with a key in the corner. A person with
  `identifiers: { wikipedia: "Title" }` gets a "Read on Wikipedia" link.
- **Motion:** the viewer honours `prefers-reduced-motion`, and Options has a
  "Calm motion" switch.

See `examples/demo-family` for every feature: pedigree collapse, a disputed
parentage drawn as a ghost branch, a legend line in the mist, placeholder
documents with transcriptions, stories and living people. All of it is invented.

## CLI

| Command | |
|---|---|
| `rootline validate [project]` | Readable report (pre-1500 and legend findings go in an appendix); `--json` |
| `rootline build [project] --target static\|artifact --audience family\|public --out dir` | Static site |
| `rootline dev [project]` | Viewer with hot reload of data, media and config |
| `rootline match [project] --write` | Persist minted canonical ids into `matches.yaml` |
| `rootline review [project]` | Generate `REVIEW.md` from review items and the validator |

### Claude artifact target

`--target artifact` produces a folder that follows the artifact rules:

- assets load by relative path, with no runtime network requests (fonts are bundled);
- routing uses plain `#person-id` hashes only;
- images are WebP;
- there are no `window.open`, `alert` or download calls, and storage calls are wrapped.

It then checks the budget: at most 256 files and 64 MiB in total, and an
`index.html` under 16 MiB. If any limit is broken, the build fails with a size
report. A Claude plugin that wraps build and publish is planned; see `plugin/`.

## Guardrails for contributors

This repository must never contain real family data. `.githooks/pre-commit`
(enabled by `pnpm install`) rejects:

- `*.ged` and `*.ftm*` files;
- pdf, jpg, png and tif files outside `examples/`;
- any staged text that matches a term in your git-ignored `.private-terms` file.

[CONTRIBUTING.md](CONTRIBUTING.md) covers the code layout, the checks to run, and
how the CLI and the viewer build fit together.

## License

MIT
