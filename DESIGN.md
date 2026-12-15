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
  documented: "#ece8de"
  published: "#cfd4d6"
  compiled: "#aab2b7"
  tradition: "#9aa3a8"
  legend: "#86909a"
typography:
  display:
    fontFamily: "Marcellus, Optima, Candara, Palatino, serif"
    fontSize: "38px"
    fontWeight: 400
    lineHeight: 1.08
    letterSpacing: "0.005em"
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
  label:
    fontFamily: "-apple-system, BlinkMacSystemFont, Segoe UI, Roboto, Helvetica Neue, Arial, sans-serif"
    fontSize: "15px"
    fontWeight: 650
  small:
    fontFamily: "-apple-system, BlinkMacSystemFont, Segoe UI, Roboto, Helvetica Neue, Arial, sans-serif"
    fontSize: "14px"
    fontWeight: 400
rounded:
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
  panel-button:
    backgroundColor: "{colors.slate-900}"
    textColor: "{colors.cut}"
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
  badge-chip:
    backgroundColor: "{colors.card}"
    textColor: "{colors.ink}"
    typography: "{typography.small}"
    rounded: "{rounded.pill}"
    padding: "4px 11px 4px 7px"
  key-button:
    backgroundColor: "{colors.slate-950}"
    textColor: "{colors.cut}"
    rounded: "{rounded.plate}"
    padding: "0 14px"
    height: "44px"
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

There are three inks: slate, pale stone, and gold. Gold leaf is scarce and meaningful; it marks only the line being followed and the person opened. Reading happens on pale stone paper (the reading panel, document viewer and How to read), with each fact's source written underneath in plain words. The look rejects the genealogy-site default (white page, green leaves, avatar circles) and antique costume (parchment, sepia, scrolls), and it must never read as a software dashboard.

Rootline is an open-source engine: every colour token below is the default palette (`DEFAULT_PALETTE` in `src/schema/config.ts`), emitted as CSS custom properties by `themeCss` and overridable per family through `theme.palette` in config (fonts through `theme.fonts`). A family override replaces values, never roles; the rules in this file hold for any palette.

**Key Characteristics:**
- Slate strata that darken with time, with fine cleavage lines in the stone.
- Pale limestone plates carrying names in a 650-weight sans at reading size.
- Marcellus capitals, letterspaced and set straight on the stone, for the title and era names.
- Lines drawn as grooves whose weight and dash say how sure the evidence is.
- Gold for the followed line and the opened person only.
- Large touch targets (44px minimum) and calm, reducible motion.

## Colors

A dark, cool, mineral ground with pale warm stone on top and a single metallic accent held in reserve.

### Primary
- **Gold Leaf** (#d4ae55): the traced line (`.link.in-path`, the 1.6s gilding sweep), the opened person's plate stroke (4px), path plates (2.5px stroke), and the Trace button's on state. Nothing else.
- **Gilt Ink** (#7f5d14): the darker gold for text on stone paper, where Gold Leaf would fail contrast: the relation line in the panel head, text links (`.linkbtn`), the active document region. **Gilt Wash** (#efe3c2) is its highlight: selection, hovered search results, the active transcription line.

### Neutral: the slate
- **Header Slate** (#1a1e22): the topbar, stub and badge grounds, the key button.
- **Field Slate** (#22272b): the body and scene background; the halo behind era names.
- **Raised Slate** (#2c3237): search field, hover and pressed header buttons, the panel's slate band.
- **Edge Slate** (#3b434a): the panel button border.
- **The Strata** (#424b53 down to #1f2124): ten era bands, top (recent) to bottom (deep). Bands 0 to 4 are blue-grey slate darkening; 5 to 7 turn to brownstone; 8 and 9 are granite. Each band carries a faint top-light to bottom-dark face gradient and shared cleavage grain.
- **Legend Mist** (#8d97a0): a gradient (0 to 0.42 opacity) laid over the legendary eras so the oldest generations fade out.

### Neutral: the stone
- **Cut Stone** (#e6e2d8): letters and icons on slate. **Dim Cut** (#c2c8cb): secondary text on slate, held at 4.5:1 or better on every layer.
- **Stone Paper** (#f4f2ec): the reading panel, document viewer, search results and tooltip.
- **Limestone Plate** (#ece8de): the person plate, plus source details and transcriptions on paper. **Fresh Stone** (#f7f5ef): living people's plates and thumbnails. **Stone Edge** (#bdb6a6): plate border and link underlines. **Paper Rule** (#d9d4c7): hairlines between facts.
- **Slate Ink** (#1d2226), **Soft Ink** (#4d555a), **Faint Ink** (#5e6569): text on stone, from names to meta to the "how known" tags.

### Evidence tiers (lines on slate)
- **Documented** (#ece8de, solid 3.2px), **Published** (#cfd4d6, solid 2.6px), **Compiled** (#aab2b7, dashed 8/6), **Tradition** (#9aa3a8, dotted 1.5/7), **Legend** (#86909a, sparse dots 1/10 at 0.6 opacity). Brightness and continuity fall together as certainty falls.

### Named Rules
**The Gold Leaf Rule.** Gold Leaf (#d4ae55) marks only the line being followed and the person opened; if gold appears anywhere a relative is not tracing or reading someone, it is wrong.

**The Three Inks Rule.** Every surface is slate, pale stone, or gold; a new colour enters only as a family's configured badge colour or a palette override of an existing role.

**The Certainty Shows Rule.** A line's weight, brightness and dash always encode its evidence tier; never style a line for decoration.

## Typography

**Display Font:** Marcellus (self-hosted woff2, latin and latin-ext, OFL), falling back to Optima, Candara, Palatino. A flared Roman inscriptional letter: the cut letter of the slate world.
**Text Font:** the platform UI sans (-apple-system, Segoe UI, Roboto, Helvetica Neue, Arial). Chosen for plain clarity on iPads; numerals are tabular throughout.

### Hierarchy
- **Display** (Marcellus 400, 38px, 1.08, balanced wrap; 31px below 760px, 34px in How to read): the opened person's name in the reading panel.
- **Headline** (Marcellus 400, 24px): panel section heads (Facts, Family, Story, Documents). Document titles use 27px.
- **Brand** (Marcellus 400, 21px uppercase, 0.12em tracking, one line; 15px, 0.1em and balanced wrap below 760px): the site title in the header.
- **Era** (Marcellus 400, 16px uppercase, 0.16em tracking; 14px below 760px): era names at the left edge of each stratum, with years beneath in 14px Dim Cut.
- **Plate Name** (sans 650, 20px, 23px line pitch, wrapped between words into up to two lines on wide plates and three on narrow plates, one size for every plate): names on stone plates.
- **Plate Dates** (sans 400, 16.5px, Soft Ink; italic when clamped): life dates on plates.
- **Fact** (sans 400, 18px): fact values and family names in the panel.
- **Body** (sans 400, 17px, 1.5, 65ch story measure): story text, guide prose, search input.
- **Label** (sans 650, 15px): fact kinds, family roles; 15px regular for header controls.
- **Small** (sans 400, 14px): metadata, source tiers, captions. The floor for reading text.

### Named Rules
**The Letter on Stone Rule.** Marcellus capitals sit straight on the slate in Cut Stone with a soft slate halo for legibility where lines cross; no bevels, inset shadows or embossing to fake carving.

**The One Plate Size Rule.** Every plate name is set at 20px and every date at 16.5px; a long name wraps or shortens on its last line, it never shrinks.

## Layout

A full-bleed pannable scene under a slim header (64px minimum). The root plate sits near the top centre; ancestors grow downward, positioned by when they lived. The scene opens at or above a reading-size zoom floor (k of 0.9): when the viewport is small it shows fewer generations rather than smaller names. The first-view frame keeps 40px side margins, 14px below 900px, so the root and two generations fit an 820px-wide iPad at the floor. Tracing a line obeys the same floor: when the whole line will not fit at reading size, the view frames the opened person plus up to three of the next people along the path toward the root, as many as fit at 0.9 (48px margin), centred in the open stone left of the panel (or above the sheet). At far zoom, plates collapse to dots and surnames float in Marcellus.

- **Plates:** 236 by 92 on wide screens (two name lines), 192 by 118 below 900px (three name lines); the inked block of names and dates is centred on the plate, 14px left inset.
- **Reading panel:** 440px from the right on wide screens; below 900px a bottom sheet at 64% height, expanding to 94%, with a grabber.
- **Header:** title left, search (320 to 420px) then labelled controls right. Below 1100px only Top and How to read remain, both labelled, and the view settings (alternate parents, highlights) move into How to read. Below 900px search drops to its own row; below 760px the header is a two-row grid (title and How to read; search and Top).
- **Rhythm:** 44px minimum targets everywhere; panel padding 22/24px (18px narrow); 34px between panel sections; 12px fact rows with a 6.6em label column that stacks below 760px.
- **Breakpoints:** 1100px, 900px, 760px.

## Elevation & Depth

Depth is tonal: strata step darker with time, divided by a 2px dark edge with a 1px light lip, and the stone carries a faint face gradient. Shadows are ambient and soft, used only where a pale or slate object sits over the scene.

**Shadow Vocabulary**
- **Header** (`0 1px 0 rgba(255,255,255,.05), 0 6px 18px rgba(0,0,0,.28)`): the topbar over the stone.
- **Plate seat** (two stacked #0d1013 rects, 2px down, 0.22 and 0.32 opacity, plus a 1.2px white top highlight): seats a plate in the slate; plates only, no SVG filters.
- **Panel** (`-14px 0 40px rgba(0,0,0,.35)`; sheet `0 -12px 40px rgba(0,0,0,.45)`): the reading panel over the tree.
- **Float** (`0 14px 34px rgba(0,0,0,.4)` results; `0 10px 28px rgba(0,0,0,.45)` tooltip; `0 4px 14px rgba(0,0,0,.35)` key button).

### Named Rules
**The Seated Stone Rule.** A plate lifts 2px on hover and is seated by its own soft shadow; nothing else on the stone casts a shadow.

## Shapes

Gently eased stone: 6px radius for plates, buttons, fields and the tooltip; 4px for thumbnails, source details and transcriptions; 8px for the document viewer; 14px top corners for the bottom sheet; pills only for badge chips and the paths count. Borders are hairlines (1px Stone Edge on plates, 1px Paper Rule between facts). The disagreement mark is a small diamond outline with an exclamation stroke in Soft Ink, drawn on the plate face. Icons are one stroked SVG family on a 24px grid at 1.75 stroke with round joins.

## Components

### Stone plate (signature)
The person. Limestone face, 6px radius, 1px Stone Edge, seat shadow, white top highlight. Name and dates in Slate and Soft Ink. States: hover lifts 2px; focus-visible gives a 3px Ink stroke; opened gives a 4px Gold Leaf stroke; on the traced path a 2.5px gold stroke; living uses Fresh Stone; a placeholder name is italic 500 in Soft Ink; a ghost (repeat appearance) is a 10%-opacity face with a dashed Dim Cut stroke and Cut text. Corner furniture: a "×n" pill on Header Slate when reached by several lines, the ink disagreement mark, and up to three plain society badge dots (6px radius, configured colour, hairline Stone Edge ring, no letters) along the bottom edge; their names live in the reading panel and How to read explains them.

### Evidence lines
Grooves in the stone, drawn per tier (see Colors). Disputed or alternate parentage draws at 0.34 to 0.45 opacity. The traced line is solid Gold Leaf at 3.6px, with a 6px gilding sweep (1.6s) when a trace begins.

### Era label
Marcellus capitals in Cut Stone, letterspaced, at the left edge of each stratum, years beneath in Dim Cut, with a three-step slate text halo.

### Header controls
Transparent 44px buttons in Cut Stone with icon plus word; hover and pressed fill Raised Slate, pressed adds a faint stone border, unpressed toggles drop to Dim Cut. Selects match with a drawn chevron. Search is a Raised Slate field that brightens its border to Cut Stone on focus; results drop on Stone Paper.

### Reading panel
Stone Paper slid in from the right (0.35s, 24px travel) or up as a sheet. A 64px slate band at the top, then the Display name, aka, life line, Gilt Ink relation line, badge chips and slate action buttons (46px). Facts list kind, value and, underneath, each source in plain words with its tier tag; disagreeing values sit in Soft Ink. Close is a 44px round slate control.

### Panel button
Field Slate fill, Edge Slate border, Cut Stone text, 46px. Hover darkens to Header Slate. On (tracing) switches border and text to Gold Leaf.

### Document viewer
A Stone Paper dialog on an 88% slate scrim: image column (tap to zoom to 220%) beside transcription, with linked regions that wash in Gilt Wash and outline in Gilt Ink when active. Draft transcriptions are labelled.

### How to read
The guide in the panel position: counts, the line key drawn with the same tiered strokes, plain-language notes, and on narrow screens the view settings.

## Do's and Don'ts

### Do:
- **Do** keep Gold Leaf (#d4ae55) to the traced line and the opened person; use Gilt Ink (#7f5d14) for gold-family text on paper.
- **Do** set every plate name at 20px 650 and dates at 16.5px, and keep the zoom floor at 0.9 so names stay at reading size, including while tracing a line: frame fewer people along the path rather than zoom out.
- **Do** set Marcellus capitals straight on the slate with the slate halo; Marcellus is for the title, era names, surnames at far zoom and panel headings only.
- **Do** encode evidence tier in every line's weight, brightness and dash, and keep the key in How to read in step with it.
- **Do** give every control a 44px minimum target and a visible word where space allows; below 1100px keep Top and How to read labelled.
- **Do** keep secondary text on slate at Dim Cut (#c2c8cb) or brighter so it holds 4.5:1 on every stratum.
- **Do** honour `prefers-reduced-motion` and the calm motion switch, which collapse every animation and transition.
- **Do** treat palette values as defaults: a family overrides them through `theme.palette`, keeping each role's contrast.

### Don't:
- **Don't** use a white page, green leaves or avatar circles (the genealogy-site default).
- **Don't** use parchment, sepia, scrolls or aged-paper textures (antique costume).
- **Don't** fake carving with bevels, inset shadows or embossed text.
- **Don't** let a plate name shrink to fit; wrap it or shorten its last line.
- **Don't** put letters or labels inside plate badge dots; a badge's name belongs in the reading panel.
- **Don't** put gold on hover, focus, badges or decoration.
- **Don't** add shadows to anything on the stone besides plates, or use SVG filters per plate.
- **Don't** show portraits or invented imagery for people; none exist.
- **Don't** add small labels above headings, glyph icons, or a system face for display text.
