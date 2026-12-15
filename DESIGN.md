---
name: Rootline
description: A family cut into layered slate, each person a clear pale stone plate, every fact a tap from its evidence.
colors:
  slate-950: "#1a1e22"
  slate-900: "#22272b"
  slate-800: "#2c3237"
  slate-700: "#3b434a"
  stratum-0: "#424b53"
  stratum-1: "#3d454d"
  stratum-2: "#373f46"
  stratum-3: "#323940"
  stratum-4: "#2d3439"
  stratum-5: "#36322e"
  stratum-6: "#312e2b"
  stratum-7: "#2b2a29"
  stratum-8: "#252628"
  stratum-9: "#1f2124"
  mist: "#8d97a0"
  cut: "#e6e2d8"
  cut-dim: "#c2c8cb"
  surface: "#f4f2ec"
  card: "#ece8de"
  stone-hi: "#f7f5ef"
  stone-edge: "#bdb6a6"
  rule: "#d9d4c7"
  ink: "#1d2226"
  ink-soft: "#4d555a"
  ink-faint: "#5e6569"
  gold: "#d4ae55"
  accent: "#7f5d14"
  accent-soft: "#efe3c2"
  documented: "#f4f2ec"
  published: "#cfd4d6"
  compiled: "#aab2b7"
  tradition: "#9aa3a8"
  legend: "#86909a"
  tradition-face: "#dcdad3"
  legend-face: "#cfd0cb"
  sure-documented: "#f6f3ea"
  sure-published: "#e4e1d8"
  sure-compiled: "#c9c5ba"
  sure-told: "#aeaaa1"
  seat: "#0d1013"
  white: "#ffffff"
  mask: "#000000"
  cleavage: "rgba(0, 0, 0, .5)"
  stratum-lip: "rgba(255, 255, 255, .07)"
  dock-seam: "rgba(255, 255, 255, .08)"
  field-edge: "rgba(255, 255, 255, .1)"
  chrome-edge: "rgba(255, 255, 255, .14)"
  select-edge: "rgba(255, 255, 255, .16)"
  pill-edge: "rgba(255, 255, 255, .28)"
  plate-light: "rgba(255, 255, 255, .8)"
  scrim: "rgba(16, 19, 22, .88)"
  dev-stale: "#7a2e20"
typography:
  display:
    fontFamily: "Marcellus, Optima, Candara, Palatino, serif"
    fontSize: "38px"
    fontWeight: 400
    lineHeight: 1.08
    letterSpacing: "0.005em"
  display-compact:
    fontFamily: "Marcellus, Optima, Candara, Palatino, serif"
    fontSize: "31px"
    fontWeight: 400
    lineHeight: 1.08
    letterSpacing: "0.005em"
  display-guide:
    fontFamily: "Marcellus, Optima, Candara, Palatino, serif"
    fontSize: "34px"
    fontWeight: 400
    lineHeight: 1.08
    letterSpacing: "0.005em"
  document-title:
    fontFamily: "Marcellus, Optima, Candara, Palatino, serif"
    fontSize: "27px"
    fontWeight: 400
    lineHeight: 1.15
  headline:
    fontFamily: "Marcellus, Optima, Candara, Palatino, serif"
    fontSize: "24px"
    fontWeight: 400
    letterSpacing: "0.01em"
  brand:
    fontFamily: "Marcellus, Optima, Candara, Palatino, serif"
    fontSize: "21px"
    fontWeight: 400
    lineHeight: 1.15
    letterSpacing: "0.12em"
  band-title:
    fontFamily: "Marcellus, Optima, Candara, Palatino, serif"
    fontSize: "18px"
    fontWeight: 400
    letterSpacing: "0.02em"
  era:
    fontFamily: "Marcellus, Optima, Candara, Palatino, serif"
    fontSize: "16px"
    fontWeight: 400
    lineHeight: 1.2
    letterSpacing: "0.16em"
  plate-name:
    fontFamily: "-apple-system, BlinkMacSystemFont, Segoe UI, Roboto, Helvetica Neue, Arial, sans-serif"
    fontSize: "20px"
    fontWeight: 650
    lineHeight: "23px"
  plate-dates:
    fontFamily: "-apple-system, BlinkMacSystemFont, Segoe UI, Roboto, Helvetica Neue, Arial, sans-serif"
    fontSize: "16.5px"
    fontWeight: 400
    fontFeature: "tnum"
  mark:
    fontFamily: "-apple-system, BlinkMacSystemFont, Segoe UI, Roboto, Helvetica Neue, Arial, sans-serif"
    fontSize: "16px"
    fontWeight: 600
  life:
    fontFamily: "-apple-system, BlinkMacSystemFont, Segoe UI, Roboto, Helvetica Neue, Arial, sans-serif"
    fontSize: "19px"
    fontWeight: 400
    fontFeature: "tnum"
  fact:
    fontFamily: "-apple-system, BlinkMacSystemFont, Segoe UI, Roboto, Helvetica Neue, Arial, sans-serif"
    fontSize: "18px"
    fontWeight: 400
    lineHeight: 1.5
  body:
    fontFamily: "-apple-system, BlinkMacSystemFont, Segoe UI, Roboto, Helvetica Neue, Arial, sans-serif"
    fontSize: "17px"
    fontWeight: 400
    lineHeight: 1.5
    fontFeature: "tnum"
  control:
    fontFamily: "-apple-system, BlinkMacSystemFont, Segoe UI, Roboto, Helvetica Neue, Arial, sans-serif"
    fontSize: "16px"
    fontWeight: 400
  label:
    fontFamily: "-apple-system, BlinkMacSystemFont, Segoe UI, Roboto, Helvetica Neue, Arial, sans-serif"
    fontSize: "15px"
    fontWeight: 650
  small:
    fontFamily: "-apple-system, BlinkMacSystemFont, Segoe UI, Roboto, Helvetica Neue, Arial, sans-serif"
    fontSize: "14px"
    fontWeight: 400
rounded:
  groove: "1px"
  xs: "4px"
  plate: "6px"
  dialog: "8px"
  sheet: "14px"
  pill: "99px"
spacing:
  target: "44px"
  xs: "6px"
  sm: "12px"
  md: "18px"
  lg: "24px"
  section: "34px"
  kind-column: "7rem"
  story-measure: "32em"
components:
  header-button:
    backgroundColor: "transparent"
    textColor: "{colors.cut}"
    typography: "{typography.label}"
    rounded: "{rounded.plate}"
    padding: "0 12px"
    height: "44px"
  header-button-pressed:
    backgroundColor: "{colors.slate-800}"
    textColor: "{colors.cut}"
  search-field:
    backgroundColor: "{colors.slate-800}"
    textColor: "{colors.cut}"
    typography: "{typography.body}"
    rounded: "{rounded.plate}"
    padding: "0 12px"
    height: "44px"
  search-option:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    typography: "{typography.body}"
    rounded: "{rounded.xs}"
    padding: "8px 12px"
    height: "52px"
  search-option-active:
    backgroundColor: "{colors.accent-soft}"
    textColor: "{colors.ink}"
  skip-link:
    backgroundColor: "{colors.slate-950}"
    textColor: "{colors.cut}"
    rounded: "{rounded.plate}"
    padding: "0 16px"
    height: "44px"
  stone-plate:
    backgroundColor: "{colors.card}"
    textColor: "{colors.ink}"
    typography: "{typography.plate-name}"
    rounded: "{rounded.plate}"
    width: "236px"
    height: "92px"
  stone-plate-narrow:
    width: "192px"
    height: "118px"
  stone-plate-living:
    backgroundColor: "{colors.stone-hi}"
  stone-plate-tradition:
    backgroundColor: "{colors.tradition-face}"
    textColor: "{colors.ink}"
  stone-plate-legend:
    backgroundColor: "{colors.legend-face}"
    textColor: "{colors.ink-soft}"
  multi-badge:
    backgroundColor: "{colors.slate-950}"
    textColor: "{colors.cut}"
    typography: "{typography.mark}"
    rounded: "{rounded.pill}"
    height: "26px"
  panel-button:
    backgroundColor: "{colors.slate-900}"
    textColor: "{colors.cut}"
    typography: "{typography.control}"
    rounded: "{rounded.plate}"
    padding: "0 16px"
    height: "46px"
  panel-button-on:
    backgroundColor: "{colors.slate-900}"
    textColor: "{colors.gold}"
  reading-panel:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    typography: "{typography.body}"
    padding: "22px 24px 56px"
    width: "440px"
  panel-band:
    backgroundColor: "{colors.slate-800}"
    textColor: "{colors.cut}"
    typography: "{typography.band-title}"
    height: "64px"
  panel-band-sheet:
    height: "44px"
  panel-band-short:
    height: "56px"
  line-step:
    backgroundColor: "{colors.slate-900}"
    textColor: "{colors.cut}"
    typography: "{typography.control}"
    rounded: "{rounded.plate}"
    padding: "0 14px 0 11px"
    height: "44px"
  badge-chip:
    backgroundColor: "{colors.card}"
    textColor: "{colors.ink}"
    typography: "{typography.small}"
    rounded: "{rounded.pill}"
    padding: "4px 11px 4px 7px"
  key-button:
    backgroundColor: "{colors.slate-950}"
    textColor: "{colors.cut}"
    typography: "{typography.label}"
    padding: "0 18px 0 16px"
    height: "48px"
  lens-key:
    backgroundColor: "{colors.slate-950}"
    textColor: "{colors.cut}"
    typography: "{typography.label}"
    padding: "2px 18px 2px 16px"
    height: "48px"
  lens-chip:
    backgroundColor: "{colors.slate-950}"
    textColor: "{colors.cut}"
    rounded: "{rounded.pill}"
    padding: "0 12px"
    height: "44px"
  draft-tag:
    backgroundColor: "{colors.slate-900}"
    textColor: "{colors.cut}"
    typography: "{typography.small}"
    rounded: "{rounded.plate}"
    padding: "2px 9px"
  tooltip:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    rounded: "{rounded.plate}"
    padding: "10px 13px"
---

# Design System: Rootline

## Overview

**Creative North Star: "Slate, Made Clear"**

The family is cut into layered slate, and each person is a clear, pale stone plate set into it. The tree carries the dignity of a carved New England stone and the plain legibility of an ordinary family-tree site: inscriptional Roman capitals for headings and era names, a clear platform sans for every name, date and fact. The vertical axis is time, so the slate darkens by era from blue-grey at the top through brownstone and granite into a weathered mist at the legendary bottom. Chrome recedes; the tree leads from the first viewport.

There are three inks: slate, pale stone, and gold. Gold leaf is scarce and meaningful; it marks the person opened, the line being followed, and how anyone else is related to that person. No one person is privileged: every tie is told from whoever is open. Reading happens on pale stone paper (the reading panel, document viewer and How to read), with each fact's source written underneath in plain words. The look rejects the genealogy-site default (white page, green leaves, avatar circles) and antique costume (parchment, sepia, scrolls), and it must never read as a software dashboard.

Rootline is an open-source engine: every colour token below is the default palette (`DEFAULT_PALETTE` in `src/schema/config.ts`), emitted as CSS custom properties by `themeCss` and overridable per family through `theme.palette` in config (fonts through `theme.fonts`). A family override replaces values, never roles; the rules in this file hold for any palette.

**Key Characteristics:**
- Slate strata that darken with time, with fine cleavage lines in the stone.
- Pale limestone plates carrying names in a 650-weight sans at reading size.
- Marcellus capitals, letterspaced and set straight on the stone, for the title and era names.
- Lines drawn as grooves whose weight and dash say how sure the evidence is.
- Gold for the opened person, the line being followed, and ties to the person opened, only.
- Large touch targets (44px minimum) and calm, reducible motion.

## Colors

A dark, cool, mineral ground with pale warm stone on top and a single metallic accent held in reserve.

### Primary
- **Gold Leaf** (#d4ae55): the traced line (`.link.in-path`, the 1.6s gilding sweep), the opened person's plate edge (4px; 4.5px with a 1.75px gold ring when they stand on the traced line), path plates (2.5px edge), the nearest line from the opened person to the one under the pointer, and the short stroke that leads each relation phrase. Nothing else.
- **Gilt Ink** (#7f5d14): the darker gold for text on stone paper, where Gold Leaf would fail contrast: relation phrases (in the tooltip, search results and plate names, how someone is related to the person open), text links (`.linkbtn`), the opened name's 3px underline in the line strip, hovered underlines, the document viewer's marked line. **Gilt Wash** (#efe3c2) is its highlight: selection, the marked search option, the active transcription line.

### Neutral: the slate
- **Header Slate** (#1a1e22): the topbar, the "×2" pill, the corner dock (key and highlight key), the skip link.
- **Field Slate** (#22272b): the body and scene background, slate action buttons, the Draft tag.
- **Raised Slate** (#2c3237): search field, hover and pressed header buttons, the panel's sticky slate band.
- **Edge Slate** (#3b434a): the panel button border; mixed half and half with Limestone it is the unlit face of a plate a highlight passes over.
- **The Strata** (#424b53 down to #1f2124): ten era bands, top (recent) to bottom (deep). Bands 0 to 4 are blue-grey slate darkening; 5 to 7 turn to brownstone; 8 and 9 are granite. Each band carries a faint top-light to bottom-dark face gradient and shared cleavage grain.
- **Legend Mist** (#8d97a0): a gradient (0 to 0.42 opacity) laid over the legendary eras so the oldest generations fade out; also the legend plate's edge.

### Neutral: the stone
- **Cut Stone** (#e6e2d8): letters and icons on slate, and every focus ring on slate. **Dim Cut** (#c2c8cb): secondary text on slate, held at 4.5:1 or better on every layer.
- **Stone Paper** (#f4f2ec): the reading panel, document viewer, search results and tooltip; on the stone it is the Documented line, the brightest groove.
- **Limestone Plate** (#ece8de): the person plate, plus source details and transcriptions on paper. **Fresh Stone** (#f7f5ef): living people's plates, thumbnails, and the light outline of society marks off the plate. **Stone Edge** (#bdb6a6): plate border, society-mark hairline, quiet underlines. **Paper Rule** (#d9d4c7): hairlines between facts.
- **Tradition Face** (#dcdad3) and **Legend Face** (#cfd0cb): plates of people known only from family tradition or legend, greyer and cooler toward the mist (ink 11.5:1 and Soft Ink 5.4:1 on tradition; Soft Ink 4.9:1 on legend).
- **Slate Ink** (#1d2226), **Soft Ink** (#4d555a), **Faint Ink** (#5e6569): text on stone, from names to meta to uncited notes.

### Evidence tiers (lines on slate)
- **Documented** (Stone Paper #f4f2ec, solid 3.6px), **Published** (#cfd4d6, long dash 14/4 at 2.4px), **Compiled** (#aab2b7, dashed 8/6 at 2.4px), **Tradition** (#9aa3a8, dotted 1.5/7 at 2.8px), **Legend** (#86909a, sparse dots 1/10 at 2.8px). Brightness and continuity fall together as certainty falls. Another possible parent's line keeps its tier colour but fades by an open dash (3/8 at 2px, 80% opacity), never by opacity alone; a second line to an ancestor already placed (the "×2" kind) draws at 45%. Far out every line is a 2px hairline.

### Highlight faces ("how sure")
- **Sure faces** (#f6f3ea documented, #e4e1d8 published, #c9c5ba compiled, #aeaaa1 tradition and legend): plate fills under the "how sure" highlight, with dates and names in full ink on the three darker faces.

### Tints and scrims
The slate's own light and dark, as alpha tints rather than new hues: **Cleavage** (black at 50%) for stratum edges and the header's lower edge; **Stratum Lip** (white at 7%) for the 1px light lip; white at 8%, 10%, 14%, 16% and 28% for the hairline edges of the dock seam, search field, dock and key, and header select; **Plate Light** (white at 80%) for the 1.2px top highlight on a plate; **Scrim** (rgba(16, 19, 22, .88)) behind the document viewer. White and black also appear as the grain stroke, the 4% lift of an era name's patch, and mask channels. Translucent slate (`color-mix` of Header Slate at 55 to 60%) is the ground of controls that sit on the panel band or over the stone. **Dev Stale** (#7a2e20) is the development server's stale-build banner only and never ships in a published tree.

### Named Rules
**The Gold Leaf Rule.** Gold Leaf (#d4ae55) marks only the person opened and the lines and ties to them: the line being followed, the nearest line to the person under the pointer, and the stroke before a relation phrase. With no one open, gold appears nowhere; if gold appears anywhere a relative is not following or reading someone, it is wrong.

**The Three Inks Rule.** Every surface is slate, pale stone, or gold; a new colour enters only as a family's configured badge colour or a palette override of an existing role.

**The Certainty Shows Rule.** A line's weight, brightness and dash always encode its evidence tier; never style a line for decoration.

## Typography

**Display Font:** Marcellus (self-hosted woff2, latin and latin-ext, OFL), falling back to Optima, Candara, Palatino. A flared Roman inscriptional letter: the cut letter of the slate world.
**Text Font:** the platform UI sans (-apple-system, Segoe UI, Roboto, Helvetica Neue, Arial). Chosen for plain clarity on iPads; numerals are tabular throughout.

### Hierarchy
- **Display** (Marcellus 400, 38px, 1.08, balanced wrap): the opened person's name in the reading panel. **Display Compact** (31px) below 760px wide and on short screens; **Display Guide** (34px) heads How to read.
- **Document Title** (Marcellus 400, 27px, 1.15): the title of a document in the viewer.
- **Headline** (Marcellus 400, 24px): panel section heads (Facts, Family, Story, Documents).
- **Brand** (Marcellus 400, 21px uppercase, 0.12em tracking, one line; 15px and 0.1em below 760px and on short screens, balanced wrap below 760px): the site title in the header.
- **Band Title** (Marcellus 400, 18px, 0.02em, one line with an ellipsis): the person's name in the panel's slate band once the heading has scrolled under it.
- **Era** (Marcellus 400, 16px uppercase, 0.16em tracking; 14px and 0.14em below 760px; 14px and 0.06em in the narrow fallback): era names on each stratum, with years beneath in 14px Dim Cut.
- **Plate Name** (sans 650, 20px, 23px line pitch, wrapped between words into up to two lines on wide plates and three on narrow plates, one size for every plate): names on stone plates.
- **Plate Dates** (sans 400, 16.5px, Soft Ink; italic when clamped): life dates on plates.
- **Mark** (sans 600, 16px; 700 for "×2"): the words on the stone at 16 tree units, 14.4px at the reading-size floor: "×2" and the italic "tradition" or "legend" printed on a plate.
- **Life** (sans 400, 19px): the life line under the panel name.
- **Fact** (sans 400, 18px): fact values and family names in the panel.
- **Body** (sans 400, 17px, 1.5): story text, guide prose, search input. Story paragraphs hold a 32em measure (about 70 characters); panel paragraphs and list items use `text-wrap: pretty`.
- **Control** (sans 400, 16px): slate action buttons, line-strip steps and names, transcription lines.
- **Label** (sans 650, 15px): fact kinds, family roles, the highlight key's title; 15px regular for header controls, sources and the dock.
- **Small** (sans 400, 14px): metadata, tier words, captions, the Draft tag. The floor for reading text.

### Named Rules
**The Letter on Stone Rule.** Marcellus capitals sit straight on the slate in Cut Stone, on a soft feathered patch of their own stratum with a slate halo, so the lines pass under a name and show again beyond it; no bevels, inset shadows or embossing to fake carving.

**The One Plate Size Rule.** Every plate name is set at 20px and every date at 16.5px; a long name wraps or shortens on its last line, it never shrinks.

## Layout

A full-bleed pannable scene under a slim header (64px minimum). The tree starts from the config's root person near the top centre, a starting point and nothing more; ancestors grow downward, positioned by when they lived. The scene opens at or above a reading-size zoom floor (k of 0.9): when the viewport is small it shows fewer generations rather than smaller names. The first-view frame keeps 40px side margins, 14px below 900px, so the root and two generations fit an 820px-wide iPad at the floor. Opening someone from the tree keeps the reader's zoom: the view only slides, by the least it takes, where the panel or sheet would cover them. Search, the panel's links and steps along a line fly to the person; Follow a line back frames the person with their parents beneath, where the line will go. A line brought back by Back or Forward obeys the same floor: when it will not fit at reading size, the view frames the opened person plus up to three of the next people along it, as many as fit at 0.9 (48px margin), centred in the open stone left of the panel (or above the sheet). At far zoom, plates collapse to dots with no names: each dot holds a 7px radius on screen whatever the zoom, shrinking (to 4px at least) only where neighbours a row apart would touch. A hovered dot grows by half, turns Stone Paper and wears a 2.5px ring 5px out, and the tooltip names it; an opened dot is gold with a gold ring, a dot on a traced line gold.

- **Plates:** 236 by 92 on wide screens (two name lines), 192 by 118 below 900px (three name lines); the inked block of names and dates is centred on the plate, 14px left inset.
- **Era names:** placed where they cover nothing: the left edge (20px, 12px below 760px), else the right edge set ragged-left, else the name without its years, else the name set narrower.
- **Reading panel:** 440px from the right on wide screens. Below 900px wide and at least 501px tall it is a bottom sheet at 64% height, 36% while a line is traced (the camera's trace framing assumes it), 94% expanded; the handle is a draggable grip between heights or down to close. Below 501px tall the panel stays at the side at `min(440px, 55vw)`. A sticky slate band tops it: 64px, 44px on a sheet, 56px on a short screen.
- **Corner dock:** "What the lines mean" sits flush in the stage's bottom-left corner as part of the frame, with the active highlight's key as one row beside it (wrapping beside, not over, it from 600px). While someone is open the key moves onto the panel band left of the close; on a sheet it rides the sheet's top edge through its heights, with a highlight chip beside it.
- **Header:** title left, search (320 to 420px) then labelled controls right: Other possible parents (above 1320px), the Highlight select (above 1100px), How to read. No control flies to a fixed person. Below 1100px the view settings move into How to read. Below 900px search drops to its own row; below 760px the header is a two-row grid (title and How to read; search across the second row). Below 501px tall it is one row again (title, search, How to read).
- **Rhythm:** 44px minimum targets everywhere, grown by padding a matching negative margin takes back where a name sits inside a line of text; panel padding 22/24px (18px below 760px, 16px top on short screens); 34px between panel sections; 12px fact rows with a 7rem label column (fact kinds, family roles, each source's tier word) that stacks below 760px.
- **Breakpoints:** 1320px, 1100px, 900px, 760px, 744px and 600px wide; 500px tall.

## Elevation & Depth

Depth is tonal: strata step darker with time, divided by a 2px dark edge with a 1px light lip, and the stone carries a faint face gradient. Shadows are ambient and soft, used only where a pale or slate object sits over the scene.

**Shadow Vocabulary**
- **Header** (`0 1px 0 rgba(255,255,255,.05), 0 6px 18px rgba(0,0,0,.28)`): the topbar over the stone.
- **Plate seat** (two stacked #0d1013 rects, 2px down, 0.22 and 0.32 opacity, plus a 1.2px white top highlight at 80%): seats a plate in the slate; plates only, no SVG filters. Tradition plates seat at 70%, legend at 40% without the highlight, a highlight's unlit plates at 45%.
- **Panel** (`-14px 0 40px rgba(0,0,0,.35)`; sheet `0 -12px 40px rgba(0,0,0,.45)`): the reading panel over the tree.
- **Dock** (`0 -4px 16px rgba(0,0,0,.22)`): the corner key and highlight key, cast upward onto the stone.
- **Float** (`0 14px 34px rgba(0,0,0,.4)` results; `0 10px 28px rgba(0,0,0,.45)` tooltip; `0 2px 6px rgba(0,0,0,.12)` document thumbnails on paper).
- **Marked line** (`0 0 0 2px` Stone Paper ring plus a 100vmax spread of Header Slate at 40%): the document viewer dims the rest of the page round the marked line.

### Named Rules
**The Seated Stone Rule.** A plate lifts 2px on hover (the opened plate on a traced line stands 3px proud over its seat) and is seated by its own soft shadow; nothing else on the stone casts a shadow.

## Shapes

Gently eased stone: 6px radius for plates, buttons, fields, the tooltip and the Draft tag; 4px for thumbnails, source details, transcriptions and search options; 8px for the document viewer; 14px top corners for the bottom sheet; pills for badge chips, "×2" and the highlight chip; a 1px radius rounds the short groove between names in the line strip. The dock squares off against the stage edge with only its outer top corner rounded (6px). Borders are hairlines (1px Stone Edge on plates, 1px Paper Rule between facts). The disagreement mark is a small diamond outline with an exclamation stroke in Soft Ink, drawn on the plate face. Society marks are shapes, dealt in the order of `bundle.meta.badges`: circle, square, diamond, triangle, then the same four inside a ring of the society's colour, each filled with its configured colour and outlined in light stone (`lib/marks.tsx`). Icons are one stroked SVG family on a 24px grid at 1.75 stroke with round joins.

## Components

### Stone plate (signature)
The person. Limestone face, 6px radius, 1px Stone Edge, seat shadow, white top highlight. Name and dates in Slate and Soft Ink. States: hover lifts 2px (pointer devices only); keyboard focus gives the edge a 3px Ink stroke and a 3px Cut Stone ring 6px outside the plate, so it shows on the slate and beside any gold; opened gives a 4px Gold Leaf edge; on the traced path a 2.5px gold edge; opened on the traced path, a 4.5px gold edge, a face tinted 16% gold, a 3px lift and a 1.75px gold ring 7px outside. Living uses Fresh Stone; a placeholder name is italic 500 in Soft Ink; tradition and legend plates take their own faces and print "tradition" or "legend" in italic Mark type (beside the dates where there is room, else at the top right). Another possible parent's plate is a 10%-opacity face with a dashed (5/4) Dim Cut edge and Cut text. Corner furniture: a "×n" pill on Header Slate above the top edge when reached by several lines, the ink disagreement mark, and up to three society marks (14 units) along the bottom edge; their names live in the reading panel and How to read explains them.

### Evidence lines
Grooves in the stone, drawn per tier (see Colors). The traced line is solid Gold Leaf at 3.6px, with a 6px gilding sweep (1.6s) when a trace begins; no highlight ever dims it. With someone open, pointing at anyone else draws the nearest line between them (the fewest links, down and back up through anyone drawn) the same way, without the sweep, standing in for the traced line until the pointer leaves.

### Highlights
Chosen from the header select or How to read. "How sure" paints each plate's face in its Sure face and draws its edge in Slate Ink with its tier's own dash (documented solid 3.2, published 14/4 at 2, compiled 8/6 at 2.4, tradition 1.5/7 and legend 1/10 at 2.8), and dims the less sure lines to 40%. "Documents" and "societies" give marked plates a 3.5px Ink edge; unmarked plates step back to an unlit face (Limestone half into Edge Slate) with a softened seat and full-ink lettering, whole, tappable and readable, never faded by opacity. The opened person and the traced line never step back. The key is one row at the foot of the stone beside "What the lines mean": the title, swatches drawn as small plates in the highlight's own fills and edges, the count and how many are in view in Dim Cut, "Show them" and "Stop highlighting" as underlined Cut Stone words. On a sheet it becomes a chip on the band ("Highlight: documents · Stop", "Documents · Stop" on a phone) with a 44px tap.

### Era label
Marcellus capitals in Cut Stone, letterspaced, years beneath in Dim Cut, on a soft patch of the band's own stratum colour lifted 4% toward white (toward the mist on legendary layers), feathered 12px at the sides and 6px top and bottom, with a three-step slate text halo.

### Header controls
Transparent 44px buttons in Cut Stone with icon plus word; hover (pointer devices only) and pressed fill Raised Slate, pressed adds a faint stone border, unpressed toggles drop to Dim Cut. Selects match with a drawn chevron. Search is a Raised Slate field that brightens its border to Cut Stone on focus. It drives a list as a combobox: 52px options on Stone Paper, each with dates and why it matched, and with someone open, how they are related to that person in Gilt Ink led by a Gold Leaf stroke, the marked option in Gilt Wash with a 2px Ink inset ring, and "Show all N" held at the foot. "Skip the tree" is the first Tab stop after the header: hidden until focused, then a Header Slate button with a Cut Stone edge over the title.

### Reading panel
Stone Paper slid in from the right (0.35s, 24px travel) or up as a sheet. The sticky slate band holds the handle and the 44px round close (a 36px translucent slate disc); once the heading scrolls under it, the person's name fades into it in Band Title type. Then the Display name, aka, life line, badge chips with each society's mark, and slate action buttons (46px). Facts list kind, value and, underneath, each source as a 44px row: its tier line and word in the label column, then the underlined title. Disagreeing values sit in Soft Ink with each version under the fact it contests. Family rows give each parent with the sources for the link, and another possible parent beneath as "or possibly".

### The line strip
Anyone with parents recorded can start a line with Follow a line back. While a line is followed, the panel carries it: "N generations back from" the person it starts from, Hide the line, slate step buttons (Up the line, Further back, or the next parent by role and name at the far end), and the row of names joined by short grooves, the opened one in 650 Ink with a 3px Gilt Ink underline. When the row overflows, the hidden names fade under "‹ N more" and "N more ›" buttons that bring a page of them into sight. Each step is announced in a polite live region.

### Panel button
Field Slate fill, Edge Slate border, Cut Stone text, 46px (44px in the line strip). Hover darkens to Header Slate. A step that cannot go further stays in place at 42%.

### Document viewer
A Stone Paper dialog on the slate scrim: a toolbar row above the page (Zoom in or Fit to window, the outline toggle), never over it; the image column (tap to zoom to 220%) beside the transcription, which below 900px pins the page and tools at the top while the words scroll. The marked line on the page takes a 3px Gilt Ink outline on a pale ring with the rest of the page dimmed by 40% slate; transcription lines are 44px buttons washed in Gilt Wash when active. A draft transcription carries a small slate Draft tag and the reason beside it.

### How to read
The guide in the panel position: counts, the key in three groups (lines drawn with the scene's own `.link` classes on a stratum swatch, plates drawn small with the scene's plate classes, marks as they appear), plain-language notes, and the view settings as full-row 44px settings.

## Do's and Don'ts

### Do:
- **Do** keep Gold Leaf (#d4ae55) to the opened person and the lines and ties to them; use Gilt Ink (#7f5d14) for gold-family text on paper.
- **Do** set every plate name at 20px 650 and dates at 16.5px, and keep the zoom floor at 0.9 so names stay at reading size, including while tracing a line: frame fewer people along the path rather than zoom out.
- **Do** set Marcellus capitals straight on the slate on their stratum patch with the slate halo; Marcellus is for the title, era names, the band name and panel headings only.
- **Do** encode evidence tier in every line's weight, brightness and dash, mirror the same dashes on plate edges under "how sure", and keep the key in How to read in step with it.
- **Do** tell societies apart by shape as well as colour, through `lib/marks.tsx`.
- **Do** step a highlight's unmarked plates back by their face and seat, keeping their letters at 4.5:1 or better; never dim the opened person or the traced line.
- **Do** give every control a 44px minimum target and a visible word where space allows; below 1100px keep How to read labelled.
- **Do** keep secondary text on slate at Dim Cut (#c2c8cb) or brighter so it holds 4.5:1 on every stratum.
- **Do** put hover styles under `@media (hover: hover)`, so a tap never leaves one stuck.
- **Do** honour `prefers-reduced-motion` and the calm motion switch, which collapse every animation and transition.
- **Do** treat palette values as defaults: a family overrides them through `theme.palette`, keeping each role's contrast.

### Don't:
- **Don't** use a white page, green leaves or avatar circles (the genealogy-site default).
- **Don't** use parchment, sepia, scrolls or aged-paper textures (antique costume).
- **Don't** fake carving with bevels, inset shadows or embossed text.
- **Don't** let a plate name shrink to fit; wrap it or shorten its last line.
- **Don't** put letters or labels inside society marks; a society's name belongs in the reading panel and the key.
- **Don't** fade a plate, or another possible parent's line, by opacity alone; step a face back or open a dash.
- **Don't** put gold on hover, focus, badges or decoration. The one gold a hover brings is a line: with someone open, the nearest line from them to the person under the pointer.
- **Don't** single out one person: no control, label or relation is worded from a fixed person. Ties are told from whoever is open, and with no one open, none are claimed.
- **Don't** add shadows to anything on the stone besides plates, or use SVG filters per plate.
- **Don't** set reading text below 14px.
- **Don't** show portraits or invented imagery for people; none exist.
- **Don't** add small labels above headings, glyph icons, or a system face for display text.
