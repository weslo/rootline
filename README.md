# Rootline

An evidence-first family tree engine. Every fact and every relationship is a
**claim with citations**, and the viewer shows how each one is substantiated.
The tree is drawn as roots: the root person at the top, with ancestors growing
down through bands of history.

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
  rootline.config.ts     title, root person, intro, theme, badges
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
  intro: { featured: 'clara-penrose-1934', message: 'Happy birthday, Grandma Clara' },
  badges: { 'first-settlers': { label: 'First Settlers', color: '#2f5d50' } },
  theme: { eras: [{ id: 'now', label: 'Our time', from: 1940 }, /* … */] },
});
```

### The viewer

- **Layout:** roots grow down through era bands, on a time axis. Line styles show
  confidence. Alternate parentage is drawn as a ghost branch. Pedigree collapse
  appears as one card with a ×N badge. Deep branches fold into "+N" stubs.
- **Zoom levels:** zoomed out you see surnames; closer in, cards; closest, document
  thumbnails.
- **Exploring:** a detail panel per person with evidence and citations, "View the
  page" links into scans, and a document viewer with transcriptions. There is also a
  glowing path to the root, search, and lenses (confidence, documents, society badges).
- **Intro:** an optional intro configured in `rootline.config.ts` (`intro.featured`,
  `message`, `returnAlong`): a bloom, a camera descent to the deepest root and a
  glowing line back up.
- **Motion and sound:** the viewer honours `prefers-reduced-motion`, and the About
  panel has a "Calm motion" switch. Sound is off by default.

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

## License

MIT
