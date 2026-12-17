---
name: Rootline
description: A family cut into layered slate, each person a black granite plate with a cameo face, every fact a tap from its evidence.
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
  surface: "#1a1d20"
  raised: "#23272b"
  rule: "#2f353a"
  stone-edge: "#4b5258"
  card: "#16191c"
  card-ink: "#ece8de"
  plate-edge: "#6a737a"
  ink: "#e9e5dc"
  ink-soft: "#b1b8bc"
  ink-faint: "#8a9297"
  gold: "#d4ae55"
  accent: "#dcb862"
  accent-soft: "#3a3427"
  documented: "#f4f2ec"
  published: "#cfd4d6"
  compiled: "#aab2b7"
  tradition: "#9aa3a8"
  legend: "#86909a"
  sure-documented: "#3a4147"
  sure-published: "#2c3237"
  sure-compiled: "#1f2327"
  marked: "#2f363c"
  medal: "#0f1113"
  medal-ring: "#5d666e"
  face-rel: "#c9c2b5"
  face-mid: "#918b80"
  face-dark: "#67635c"
  seat: "#07090a"
  white: "#ffffff"
  mask: "#000000"
  cleavage: "rgba(0, 0, 0, .5)"
  stratum-lip: "rgba(255, 255, 255, .07)"
  plate-light: "rgba(255, 255, 255, .09)"
  field-edge: "rgba(255, 255, 255, .1)"
  chrome-edge: "rgba(255, 255, 255, .14)"
  select-edge: "rgba(255, 255, 255, .16)"
  scrim: "rgba(16, 19, 22, .88)"
  dev-stale: "#7a2e20"
typography:
  display:
    fontFamily: "Marcellus, Optima, Candara, Palatino, serif"
    fontSize: "32px"
    fontWeight: 400
    lineHeight: 1.1
    letterSpacing: "0.005em"
  display-compact:
    fontFamily: "Marcellus, Optima, Candara, Palatino, serif"
    fontSize: "28px"
    fontWeight: 400
    lineHeight: 1.1
    letterSpacing: "0.005em"
  display-guide:
    fontFamily: "Marcellus, Optima, Candara, Palatino, serif"
    fontSize: "34px"
    fontWeight: 400
    lineHeight: 1.1
    letterSpacing: "0.005em"
  document-title:
    fontFamily: "Marcellus, Optima, Candara, Palatino, serif"
    fontSize: "27px"
    fontWeight: 400
    lineHeight: 1.15
  headline:
    fontFamily: "Marcellus, Optima, Candara, Palatino, serif"
    fontSize: "21px"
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
  era-band:
    fontFamily: "Marcellus, Optima, Candara, Palatino, serif"
    fontSize: "15px"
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
    fontSize: "17px"
    fontWeight: 400
    fontFeature: "tnum"
  mark:
    fontFamily: "-apple-system, BlinkMacSystemFont, Segoe UI, Roboto, Helvetica Neue, Arial, sans-serif"
    fontSize: "16px"
    fontWeight: 700
  name:
    fontFamily: "-apple-system, BlinkMacSystemFont, Segoe UI, Roboto, Helvetica Neue, Arial, sans-serif"
    fontSize: "17px"
    fontWeight: 650
    lineHeight: 1.25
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
  secondary:
    fontFamily: "-apple-system, BlinkMacSystemFont, Segoe UI, Roboto, Helvetica Neue, Arial, sans-serif"
    fontSize: "15px"
    fontWeight: 400
    lineHeight: 1.4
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
  control: "6px"
  dialog: "8px"
  plate: "12px"
  sheet: "14px"
  pill: "99px"
spacing:
  target: "44px"
  xs: "6px"
  sm: "12px"
  md: "18px"
  lg: "24px"
  section: "32px"
  kind-column: "7rem"
  story-measure: "32em"
components:
  header-button:
    backgroundColor: "transparent"
    textColor: "{colors.cut}"
    typography: "{typography.secondary}"
    rounded: "{rounded.control}"
    padding: "0 12px"
    height: "44px"
  header-button-pressed:
    backgroundColor: "{colors.slate-800}"
    textColor: "{colors.cut}"
  options-mark:
    backgroundColor: "{colors.cut}"
    rounded: "{rounded.pill}"
    size: "9px"
  options-panel:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    rounded: "{rounded.dialog}"
    padding: "6px"
    width: "320px"
  option-row:
    textColor: "{colors.ink}"
    typography: "{typography.control}"
    rounded: "{rounded.xs}"
    padding: "10px"
    height: "44px"
  option-row-hover:
    backgroundColor: "{colors.raised}"
  search-field:
    backgroundColor: "{colors.slate-800}"
    textColor: "{colors.cut}"
    typography: "{typography.body}"
    rounded: "{rounded.control}"
    padding: "0 12px"
    height: "44px"
  search-results:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    rounded: "{rounded.dialog}"
    padding: "6px"
  search-option:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    typography: "{typography.name}"
    rounded: "{rounded.control}"
    padding: "8px 12px"
    height: "52px"
  search-option-active:
    backgroundColor: "{colors.raised}"
    textColor: "{colors.ink}"
  skip-link:
    backgroundColor: "{colors.slate-950}"
    textColor: "{colors.cut}"
    rounded: "{rounded.control}"
    padding: "0 16px"
    height: "44px"
  stone-plate:
    backgroundColor: "{colors.card}"
    textColor: "{colors.card-ink}"
    typography: "{typography.plate-name}"
    rounded: "{rounded.plate}"
    width: "260px"
    height: "80px"
  stone-plate-narrow:
    width: "248px"
    height: "96px"
  stone-plate-marked:
    backgroundColor: "{colors.marked}"
  face-medallion:
    backgroundColor: "{colors.medal}"
    textColor: "{colors.face-rel}"
    rounded: "{rounded.pill}"
    size: "54px"
  face-medallion-panel:
    size: "68px"
  multi-badge:
    backgroundColor: "{colors.slate-950}"
    textColor: "{colors.cut}"
    typography: "{typography.mark}"
    rounded: "{rounded.pill}"
    height: "26px"
  panel-button:
    backgroundColor: "{colors.slate-800}"
    textColor: "{colors.cut}"
    typography: "{typography.control}"
    rounded: "{rounded.control}"
    padding: "0 16px"
    height: "46px"
  panel-button-hover:
    backgroundColor: "{colors.slate-700}"
  reading-panel:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    typography: "{typography.body}"
    padding: "18px 24px 56px"
    width: "440px"
  panel-band:
    textColor: "{colors.cut}"
    typography: "{typography.era-band}"
    height: "54px"
  panel-band-sheet:
    height: "44px"
  panel-band-short:
    height: "56px"
  badge-chip:
    backgroundColor: "{colors.raised}"
    textColor: "{colors.ink}"
    typography: "{typography.secondary}"
    rounded: "{rounded.pill}"
    padding: "4px 12px 4px 8px"
  lens-key:
    backgroundColor: "{colors.slate-950}"
    textColor: "{colors.cut}"
    typography: "{typography.secondary}"
    padding: "2px 18px 2px 16px"
    height: "48px"
  lens-chip:
    backgroundColor: "{colors.slate-950}"
    textColor: "{colors.cut}"
    rounded: "{rounded.pill}"
    padding: "0 0 0 10px"
    height: "44px"
  draft-tag:
    backgroundColor: "{colors.slate-900}"
    textColor: "{colors.cut}"
    typography: "{typography.small}"
    rounded: "{rounded.control}"
    padding: "2px 9px"
  tooltip:
    backgroundColor: "{colors.slate-800}"
    textColor: "{colors.ink}"
    typography: "{typography.secondary}"
    rounded: "{rounded.dialog}"
    padding: "11px 14px"
---

# Design System: Rootline

## Overview

**Creative North Star: "Slate, Made Clear"**

The family is cut into layered slate, and each person is a black granite tablet set into it, with a cameo face at its left end and the name lettered pale. The tree carries the dignity of a carved New England stone and the plain legibility of an ordinary family-tree site: inscriptional Roman capitals for headings and era names, a clear platform sans for every name, date and fact. The vertical axis is time, so the slate darkens by era from blue-grey at the top through brownstone and granite into a weathered mist at the legendary bottom. Chrome recedes; the tree leads from the first viewport.

Every surface is dark stone; there is no pale paper anywhere. The reading panel, search results, tooltips and the document viewer are polished dark stone lettered pale, so reading never leaves the slate world. There are three inks: slate, pale stone, and gold. Gold leaf is scarce and meaningful; it marks the person opened and the nearest line from them to whoever is pointed at or tapped, with how that person is related. No one person is privileged: every tie is told from whoever is open. Each fact's source is written underneath it in plain words. The look rejects the genealogy-site default (white page, green leaves) and antique costume (parchment, sepia, scrolls), and it must never read as a software dashboard.

Rootline is an open-source engine: the palette roles (`DEFAULT_PALETTE` in `src/schema/config.ts`: surface, ink, ink-soft, accent, accent-soft, gold, card, card-ink, the strata, mist and the five line colours) are emitted as CSS custom properties by `themeCss` and overridable per family through `theme.palette` in config (fonts through `theme.fonts`). The slate chrome, edges, rules and face tones are fixed in `theme/base.css`. A family override replaces values, never roles; the rules in this file hold for any palette.

**Key Characteristics:**
- Slate strata that darken with time, with fine cleavage lines in the stone.
- Black granite plates with a cameo face set proud of the left end and the name in a pale 650-weight sans at reading size.
- Faces that say only when someone lived and whether they were a man or a woman, never who they were.
- Marcellus capitals, letterspaced and set straight on the stone, for the title, era names and the panel's era band.
- Lines drawn as grooves whose weight and dash say how sure the evidence is.
- Gold for the opened person and the nearest line to the person pointed at or tapped, only.
- Large touch targets (44px minimum) and calm, reducible motion.

## Colors

A dark, cool, mineral ground in every surface, pale warm lettering on top, and a single metallic accent held in reserve.

### Primary
- **Gold Leaf** (#d4ae55): the opened person's plate edge (3px) and the ring round their face (2.5px); the nearest line from the opened person to the one pointed at or tapped (3.6px), and the face rings of the people along it; the short stroke that leads each relation phrase; the ring of an opened face at far zoom. Nothing else.
- **Accent** (#dcb862): gold for words on dark stone, where Gold Leaf would read heavy: relation phrases (in the tooltip and search results, how someone is related to the person open). In the document viewer it outlines the marked region on the page (3px; the faint outline of every region at 42%) and insets a pressed transcription line (1.5px). Text links, name underlines, the marked search option and the active transcription line are never gold: they take Ink and Raised. **Accent Wash** (#3a3427) is its dark highlight: text selection only.

### Neutral: the slate
- **Header Slate** (#1a1e22): the topbar, the "×2" pill, the corner dock (the highlight key and the parents note), the skip link, the close disc, the 2px halo round the Options mark.
- **Field Slate** (#22272b): the body and scene background, the Draft tag, the halo behind era names, the page icon's ground.
- **Raised Slate** (#2c3237): the search field, hover and pressed header buttons, the open Options button, panel buttons, the tooltip and its caret.
- **Edge Slate** (#3b434a): a panel button under the pointer.
- **The Strata** (#424b53 down to #1f2124): ten era bands, top (recent) to bottom (deep). Bands 0 to 4 are blue-grey slate darkening; 5 to 7 turn to brownstone; 8 and 9 are granite. Each band carries a faint top-light to bottom-dark face gradient and shared cleavage grain; the panel's band is tinted with the opened person's stratum.
- **Legend Mist** (#8d97a0): a gradient (0 to 0.42 opacity) laid over the legendary eras so the oldest generations fade out, and the patch behind their era names.

### Neutral: the reading stone
- **Surface** (#1a1d20): the reading panel, search results, the document viewer and How to read. **Raised** (#23272b): a raised panel on it (source details, badge chips), and the marked or hovered row of a list on it (the marked search option, an option under the pointer, the active transcription line). **Rule** (#2f353a): hairlines between facts, under panel headings and round the panel. **Stone Edge** (#4b5258): fine edges and underlines on the reading surfaces, the tooltip and results border.
- **Ink** (#e9e5dc), **Soft Ink** (#b1b8bc), **Faint Ink** (#8a9297): text on the reading stone, from names to meta to tier words and uncited notes.
- **Cut Stone** (#e6e2d8): letters and icons on slate, every focus ring on slate, the outline of society marks, the edge of a line under the pointer, the Options mark and the oak in the page icon. **Dim Cut** (#c2c8cb): secondary text on slate, held at 4.5:1 or better on every layer.

### Neutral: the granite and the faces
- **Granite** (#16191c): the person plate. **Plate Lettering** (#ece8de): the name on it; dates are in Soft Ink. **Plate Edge** (#6a737a): the 1.5px rim, which holds against the darkest layers.
- **Medal Well** (#0f1113): the dark well each face is cut into. **Medal Ring** (#5d666e): its 1.5px rim.
- **Relief** (#c9c2b5), **Mid Relief** (#918b80), **Dark Relief** (#67635c): the three tones of a cameo face. Dark shapes carry a thin pale rim (Mid Relief at 55% into the well) so they read against the well; cut lines in the relief are drawn in the well colour.
- **Seat** (#07090a): the plate's shadow shapes.

### Evidence tiers (lines on slate)
- **Documented** (#f4f2ec, solid 3.6px), **Published** (#cfd4d6, long dash 14/4 at 2.4px), **Compiled** (#aab2b7, dashed 8/6 at 2.4px), **Tradition** (#9aa3a8, dotted 1.5/7 at 2.8px), **Legend** (#86909a, sparse dots 1/10 at 2.8px). Brightness and continuity fall together as certainty falls. Another possible parent's line keeps its tier colour but fades by an open dash (3/8 at 2px, 80% opacity), never by opacity alone, and keeps that dash on the gold line (3px); a second line to an ancestor already placed (the "×2" kind) draws at 45%. Far out every line is a 2px hairline.

### Highlight fills
- **Sure fills** (#3a4147 documented, #2c3237 published, #1f2327 compiled; Granite at 50% for tradition and legend): plate fills under the "how sure" highlight, lightest for the surest.
- **Marked** (#2f363c): a plate the "documents" or "societies" highlight marks, lifted out of the granite and edged in Ink (2.5px), with an Ink ring round its face (2.5px).

### Tints and scrims
The slate's own light and dark, as alpha tints rather than new hues: **Cleavage** (black at 50%) for stratum edges and the header's lower edge; **Stratum Lip** (white at 7%) for the 1px light lip; white at 10%, 14% and 16% for the hairline edges of the search field, the corner dock, and the Options button (and How to read beside it on phones); **Plate Light** (white at 9%) for the 1.2px light along a plate's top edge; **Scrim** (rgba(16, 19, 22, .88)) behind the document viewer. White and black also appear as the grain stroke, the 4% lift of an era name's patch, and mask channels. Translucent slate (`color-mix` of Header Slate at 55 to 60%) is the ground of controls that sit on the panel band or over the stone. **Dev Stale** (#7a2e20) is the development server's stale-build banner only and never ships in a published tree.

### Named Rules
**The Gold Leaf Rule.** Gold Leaf (#d4ae55) marks only the person opened (gold edge and gold face ring) and the nearest line from them to the person pointed at or tapped (gold line, gold face rings along it, and the stroke before the relation phrase). With no one open, gold appears nowhere; if gold appears anywhere a relative is not reading someone, it is wrong.

**The Three Inks Rule.** Every surface is dark stone, every letter and line is pale stone, and gold is the one accent; a new colour enters only as a family's configured society colour or a palette override of an existing role.

**The No Paper Rule.** Nothing is pale paper. Reading surfaces are dark stone (Surface #1a1d20) lettered in Ink; a pale fill belongs only to a line, a letter or a face's relief.

**The Certainty Shows Rule.** A line's weight, brightness and dash always encode its evidence tier; never style a line for decoration.

## Typography

**Display Font:** Marcellus (self-hosted woff2, latin and latin-ext, OFL), falling back to Optima, Candara, Palatino. A flared Roman inscriptional letter: the cut letter of the slate world.
**Text Font:** the platform UI sans (-apple-system, Segoe UI, Roboto, Helvetica Neue, Arial). Chosen for plain clarity on iPads; numerals are tabular throughout.

The scale is short: in the panel, Marcellus 32 and 21 over sans 17 and 15; on the plates, 20 and 17 tree units; in the tooltip, 17 and 15.

### Hierarchy
- **Display** (Marcellus 400, 32px, 1.1, balanced wrap): the opened person's name in the reading panel, beside their face. **Display Compact** (28px) below 760px wide and on short screens; **Display Guide** (34px) heads How to read.
- **Document Title** (Marcellus 400, 27px, 1.15): the title of a document in the viewer.
- **Headline** (Marcellus 400, 21px, 0.01em): panel section heads (Facts, Family, Story, Documents) over a Rule hairline.
- **Brand** (Marcellus 400, 21px uppercase, 0.12em tracking, one line; 15px and 0.1em below 760px and on short screens, balanced wrap below 760px): the site title in the header.
- **Band Title** (Marcellus 400, 18px, 0.02em, one line with an ellipsis): the person's name in the panel band once the heading has scrolled under it.
- **Era** (Marcellus 400, 16px uppercase, 0.16em tracking; 14px and 0.14em below 760px; 14px and 0.06em in the narrow fallback): era names on each stratum, with years beneath in 14px Dim Cut.
- **Era Band** (Marcellus 400, 15px uppercase, 0.16em): the era name in the panel band, with its years beneath in 14px sans Dim Cut.
- **Plate Name** (sans 650, 20 units, 23-unit line pitch, wrapped between words into up to two lines on wide plates and three on narrow plates, one size for every plate): names on granite plates, in Plate Lettering.
- **Plate Dates** (sans 400, 17 units, Soft Ink; italic when clamped): life dates on plates.
- **Mark** (sans 700, 16 units): "×2" on its pill; 14.4px at the reading-size floor.
- **Name** (sans 650, 17px, 1.25): a person's name in the tooltip and search results, the line kind in a line's tooltip.
- **Body** (sans 400, 17px, 1.5): the life line, fact values, family names, story text, guide prose, the search input. Story paragraphs hold a 32em measure (about 70 characters); panel paragraphs and list items use `text-wrap: pretty`.
- **Control** (sans 400, 16px, 1.3): panel buttons, transcription lines, each option's label in Options and in How to read's settings (650 when chosen).
- **Secondary** (sans 400, 15px, 1.4): fact kinds, family roles, sources, notes, the tooltip's words, header controls, the corner dock, the sheet chip, badge chips, the Wikipedia link, "Place in the tree" in the panel head.
- **Label** (sans 650, 15px): the highlight key's title and Show them or Show more, an option group's legend (Highlight, Parents, Motion, in Soft Ink), text links, relation phrases.
- **Small** (sans 400, 14px, 1.4): era years, the Draft tag, each option's hint in Soft Ink, the guide's foot. The floor for reading text.

### Named Rules
**The Letter on Stone Rule.** Marcellus capitals sit straight on the slate in Cut Stone, on a soft feathered patch of their own stratum with a slate halo, so the lines pass under a name and show again beyond it; no bevels, inset shadows or embossing to fake carving.

**The One Plate Size Rule.** Every plate name is set at 20 units and every date at 17; a long name wraps or shortens on its last line, it never shrinks.

## Layout

A full-bleed pannable scene under a slim header (64px minimum). The first view puts the tree's first person near the top centre, a starting point and nothing more: no person is fixed in the UI, and every relationship is told from whoever is open. Ancestors grow downward, positioned by when they lived. The scene opens at or above a reading-size zoom floor (k of 0.9): when the viewport is small it shows fewer generations rather than smaller names. The first-view frame keeps 40px side margins, 14px at 900px and below. Opening someone from the tree keeps the reader's zoom: the view only slides, by the least it takes, where the panel or sheet would cover them. Search and the panel's names fly to the person.

At far zoom (k of 0.75 and below) the plate fades and the face alone remains at the person's centre, with no name: up to a 20px radius on screen whatever the zoom, otherwise 45% of a row (the closest the layout sets anyone), and never below 8px. It stays a face at every zoom, never a dot; where faces would touch, and widely once a lone face is at 8px, nearby people gather into far-zoom groups (see Components). Far out a lone face's ring is Dim Cut, holding 3:1 on every layer. Each face's target reaches 22px (a 44px target) as far as half a row allows, and a tap that misses every face opens the nearest within 22px, ahead of a line's note; line targets stay 16px on screen. A zoom step already far out resizes the faces at once; they ease only as the zoom crosses into far. A hovered face grows by 35% and wears a 2.5px Cut Stone ring 4px out, and the tooltip names it; an opened face wears the ring in gold.

- **Plates:** 260 by 80 on wide screens (two name lines), 248 by 96 at 900px and below (three name lines). The face's medallion (radius 27) is centred 18 units in from the left end, so it stands proud of the tablet's edge; name and dates start 57 units in, past it, and the inked block is centred on the plate's height.
- **Era names:** placed where they cover nothing: the left edge (20px, 12px below 760px), else the right edge set ragged-left, else the name without its years, else the name set narrower.
- **Reading panel:** 440px from the right on wide screens. At 900px wide and below, and at least 501px tall, it is a bottom sheet at 64% height, 94% expanded; the handle is a draggable grip between heights or down to close. Below 501px tall the panel stays at the side at `min(440px, 55vw)`. A sticky band tops it: 54px, 44px on a sheet, 56px on a short screen.
- **Corner dock:** while a highlight is on, or the likeliest parents only are drawn, the highlight's key and the parents note sit flush in the stage's bottom-left corner as part of the frame, stacked as one surface with a Rule between them; beside a side panel the dock stops at the panel's edge. On a sheet with someone open, the dock is hidden and a chip rides the sheet's top edge through its heights.
- **The whole tree:** the farthest zoom fits the whole tree to the open stone (beside a panel, above a sheet, over a wide key), with 48px at the sides and 36px top and bottom for faces' and groups' own size on screen. A zoom that comes to rest there eases the tree into the middle; a drag is the reader's own placing and is never undone. While the reader is looking at the whole tree ("0", a refit, or a zoom come to rest all the way out), any change to the open stone or the layout (a panel or sheet opening or closing, the key wrapping, the window resized, an iPad turned past 900px wide) refits it; a view left past the limit is brought back to it.
- **Header:** title left, search (320 to 420px) then two labelled controls right above 900px: Options and How to read, each with its icon and word. No control flies to a fixed person. At 900px and below (not on a short screen) the header is one row: the title, then a Search button, Options and How to read, each with its icon and a white 16% edge; on a phone (560px and below) the buttons are their icons alone (their names still read out) and the title wraps to keep its room. Search there is a button (pressed while open) that folds the field out as a full-width row below, giving it the keyboard; it folds away once someone is found, on Escape from an empty field, or from its button, and "/" or a stale link's note folds it out. The Options panel drops from the button's right edge (from the header's right edge at 900px and below), `min(320px, 100vw - 24px)` wide. Below 501px tall the header is one row with search inline (title, search, Options, How to read).
- **Rhythm:** 44px minimum targets everywhere, grown by padding a matching negative margin takes back where a name sits inside a line of text; panel padding 18/24px (18px sides below 760px, 16px top on short screens); 32px between panel sections; fact rows with a 7rem label column (fact kinds, family roles) that stacks below 760px, with each fact's sources beneath its words.
- **Breakpoints:** 900px, 760px and 744px wide; 500px tall.

## Elevation & Depth

Depth is tonal: strata step darker with time, divided by a 2px dark edge with a 1px light lip, and the stone carries a faint face gradient. Plates are seated, and the reading surfaces float over the tree on soft ambient shadows.

**Shadow Vocabulary**
- **Header** (`0 1px 0 rgba(255,255,255,.05), 0 6px 18px rgba(0,0,0,.28)`): the topbar over the stone.
- **Plate seat** (two stacked #07090a rects, 2px down, at 0.3 and 0.4 opacity, plus a 1.2px Plate Light along the top edge): seats a granite plate in the slate; plates only, no SVG filters. Tradition plates seat at half, legend plates and a highlight's unmarked plates have no seat or top light, and another possible parent's plate has neither.
- **Panel** (`-14px 0 40px rgba(0,0,0,.35)`; sheet `0 -12px 40px rgba(0,0,0,.45)`): the reading panel over the tree.
- **Dock** (`0 -4px 16px rgba(0,0,0,.22)`): the corner dock, cast upward onto the stone; where the key and the parents note stack, only the upper one casts it.
- **Float** (`0 14px 34px rgba(0,0,0,.5)` search results and the Options panel; `0 12px 30px rgba(0,0,0,.5)` tooltip; `0 2px 8px rgba(0,0,0,.35)` document thumbnails in the panel).
- **Marked line** (`0 0 0 2px` Surface ring plus a 100vmax spread of Header Slate at 40%): the document viewer dims the rest of the page round the marked line.

### Named Rules
**The Seated Stone Rule.** A plate lifts 2px on hover and is seated by its own soft shadow; nothing else on the stone casts a shadow.

## Shapes

Cut tablets and gently eased chrome: 12px radius for plates (a cut tablet, not a pill); 6px for buttons, fields, search options, source details, thumbnails and the Draft tag; 8px for the tooltip, search results, the Options panel and the document viewer; 4px for option rows, transcriptions and the page image; 14px top corners for the bottom sheet; pills for badge chips, "×2" and the sheet chip. The face is the one circle on a plate: a medallion with a 1.5px Medal Ring. The Options mark is a 9px Cut Stone disc. The dock squares off against the stage edge with only its outer top corner rounded (6px). Plate rims are 1.5px Plate Edge; hairlines on the reading stone are 1px Rule. The tooltip has a small square caret, rotated, pointing at what it describes. The disagreement mark is a small diamond outline with an exclamation stroke in Soft Ink (1.6px), drawn beside the first name line. Society marks are shapes, dealt in the order of `bundle.meta.badges`: circle, square, hexagon, triangle, then the same four inside a ring of the society's colour, each filled with its configured colour and outlined in Cut Stone (`lib/marks.tsx`); there is no diamond, which means "sources disagree". Icons are one stroked SVG family on a 24px grid at 1.75 stroke with round joins.

## Components

### Stone plate (signature)
The person. A black granite tablet (Granite, 12px radius, 1.5px Plate Edge rim, seat shadow, 1.2px Plate Light along the top), with the cameo face set proud of its left end and the name in Plate Lettering, dates in Soft Ink. States: hover lifts 2px and warms the rim toward Cut Stone (pointer devices only); keyboard focus draws the rim in 2px Cut Stone and a 3px Cut Stone ring 6px outside the plate, so it shows on the slate and beside any gold; opened gives a 3px Gold Leaf edge and a gold face ring; on the gold line, the gold face ring alone. Living plates look like any other. A placeholder name is italic 500 in Soft Ink. Tradition and legend plates thin toward the stratum behind (Granite at 72% and 50%, the rim at 70% and 50%, the seat at half and none) and the face ring is dotted as their line is (tradition .5/4.5, legend .5/8, 2px in the tier's colour); no word is printed on the plate, since the tooltip, the panel and the spoken name say it. Another possible parent's plate is see-through (Granite at 35%) with a dashed (5/4) Dim Cut edge, Cut Stone letters, a half-clear medallion and a dashed (3/3) Dim Cut ring; under a highlight it keeps that dashed Dim Cut edge; opened or on the gold line its gold edge and ring stay dashed (6/4 and 4/3); far out its face recedes to 55%. Corner furniture: a "×n" pill on Header Slate above the top edge when reached by several lines; the disagreement mark beside the first name line; and up to three society marks (16 units, 21 apart) along the bottom right. Their names live in the tooltip and reading panel, and How to read explains them.

### Cameo face (signature)
Every person has a nonspecific cameo face in a circular medallion: a bust cut in three relief tones (Relief, Mid Relief, Dark Relief) on the dark Medal Well, with a pale rim on the dark shapes. There are 7 periods (before 500, 500 to 1300, 1300 to 1600, the 1600s, 1700s, 1800s, 1900 on) by man, woman and not recorded (`lib/faces.tsx`, 21 SVG symbols defined once in the scene). The period is chosen from birth year plus 25, the years they lived as a grown-up, or the middle of their era when no birth year is known. A face shows only the outline of a head with the hair, headwear and collar of its period, and no features; where sex is not recorded the head is plain, in the mid tone, with no hair or headwear. The same face appears on the plate (radius 27 units), alone at far zoom, at 68px in the panel head, at 44px in a far-zoom tooltip and at 36px in each search result.

### Far-zoom group (signature)
Where faces would overlap, nearby people gather into one group (`scene/groups.ts`): nested levels 1.15× apart in zoom, each made of whole groups of the one before, so zooming out only gathers and zooming in only parts. A group keeps to one era unless the layers run too thin to keep its medallion apart; the person open is never grouped. Drawn beneath the people, in screen pixels so it keeps its size: a medallion (radius 10 + 2.6·log₂n px, at most 22) with a plain-headed face of the period most of its people lived in on the Medal Well, one (for two) or two medallions fanned up and to the right behind it on Raised Slate, a Dim Cut ring (Cut Stone 3px focus ring 6px outside, which gold never takes over), and the count in 16px bold Cut Stone on a 24px Header Slate pill at its lower right. Its people's plates are hidden and their lines meet at the medallion; a level change hides and draws in the same frame. States: hover and focus enlarge it 12%; gold ring when someone on the gold line is inside; under a highlight the pill reads "3/8" with an Ink edge, and the ring is Ink when most are marked; unmarked groups dim their rings to Stone Edge and their face to 50%; under "how sure" the ring takes the majority tier's colour and far dash; all tradition or legend, every ring dotted and the face at 60%; any other possible parents, the back medallions dashed (all, the ring too). The tooltip: the count (and what a highlight marks), tiers under "how sure", the era or span ("Medieval to Tudor & Stuart England", "to our time"), families past three from recorded surnames only (a byname is no surname), the nearest relative of the person open (the gold line runs to them), names set apart by "·", who has documents and who are other possible parents, and "Click to zoom in", "Enter to zoom in" or, after a finger's first tap, "Tap again to zoom in". Opening a group zooms until their plates fit if they can, else until they part, and rings its people in Cut Stone until the view next moves; Enter focuses the top-left one with their note.

### Evidence lines
Grooves in the stone, drawn per tier (see Colors). With someone open, pointing at anyone else (or tapping them once) draws the nearest line between them (the fewest links, down and back up through anyone drawn) in solid Gold Leaf at 3.6px, and gilds the face rings of the people along it; no highlight ever dims it. A possible parent on that line keeps its open dash. A line under the pointer lifts to 4px Cut Stone; tapping or pointing at a line shows its own tooltip: whom it joins, the line sample as How to read draws it with its tier word, and that tier's plain-language explanation.

### Tooltip
Raised Slate (#2c3237) with a 1px Stone Edge, 8px radius, 11/14px padding, a rotated square caret toward what it describes, and Secondary type with the name in Name type. It never covers the open person's plate (or face, far out), the corner dock, or the panel or sheet. For a person: their life span (with the face, at far zoom), how they are related to the person open in Accent led by a Gold Leaf stroke, places, "Place in the tree:" with the tier's line and word, "Told by N sources" (with "· the sources disagree" where they do), "N documents to see" under the Documents highlight, and their societies, each with its mark. On touch, with someone open, the first tap on another plate shows this tooltip and the gold line, closed by "Tap again to open" over a Stone Edge rule; the second tap opens them. A tap on bare stone puts the preview away and closes nothing.

### Highlights
Chosen from Options or How to read, and kept for the visit only (sessionStorage). "How sure" steps each plate's fill by tier (Sure fills) and draws the tier's line on the face ring in the tier's own colour (documented solid 3px, published 9/3, compiled 5/4 at 2.2px, tradition .5/5 and legend .5/9 at 2.2px), never on the plate edge, since a dashed edge means another possible parent; far out, where five dashes don't part at a face's size, they collapse to three (documented and published solid, compiled dashed 5/3, tradition and legend dotted .5/4), and tradition and legend faces recede (60% and 40%). It dims lines less sure than Published to 40%. Gold keeps the tier's dash under "how sure", so the person opened can still be read. "Documents" and "societies" lift marked plates to Marked (#2f363c) with a 2.5px Ink edge and an Ink face ring, and thin the others (Granite at 30%, the rim Stone Edge at 45%, no seat or top light, Dim Cut letters, the face at 50%), whole, tappable and readable; far out the unmarked faces recede to 50%. Lines dim to 35% under both. The opened person and the gold line never step back. The key counts marked people inside a group's medallion as in view, and says how many are in groups ("all in view, 3 in groups").

The key is one row in the corner dock: the title, swatches, the count, "Show them" (or "Show more" once some are in view, and only while some are out of view) and "Stop highlighting" as underlined Cut Stone words. Each swatch is a small tablet with its face in a proud medallion and strokes for the name and dates, in the highlight's own fills and rings; far out and on phones it narrows to the face alone, and far out its ring takes the far three-step dashes. The total ("14 people") is read out once as the highlight comes on, the only live region; "· 6 in view" follows in Dim Cut to see, not to hear. On phones the title is hidden and "Stop highlighting" is "Stop".

### Likeliest parents only
A setting under Options (off by default, for the visit only) that hides other possible parents and the ancestors behind them. While it is on: a note stacks in the corner dock ("Likeliest parents only · N people hidden · Show all", "N hidden" on phones) in the key's own type and underlined words; search results for anyone left off say "not drawn just now"; and an opened hidden person's panel takes its era from their years, shows no "Place in the tree", and says "Another possible parent, not drawn while only the likeliest are. Show all".

### Sheet chip
On a bottom sheet with someone open, the corner dock gives way to a chip on the sheet's top edge, left of the handle, which narrows to 64px while a chip is up: a translucent Header Slate pill (55%) with a Cut Stone edge at 50%. Its label is a button that opens the highlight's key on the sheet's top edge (its chevron turns); its own 44px underlined button stops it ("Highlight: documents · Stop" from 744px, "Documents · Stop" below). With no highlight and the likeliest parents only, the chip is "Likeliest parents only · N hidden · Show all" ("N hidden · Show" on a phone).

### Era label
Marcellus capitals in Cut Stone, letterspaced, years beneath in Dim Cut, on a soft patch of the band's own stratum colour lifted 4% toward white (toward the mist on legendary layers), feathered 12px at the sides and 6px top and bottom, with a three-step slate text halo.

### Header controls
Transparent 44px buttons in Cut Stone with icon plus word; hover (pointer devices only) and pressed fill Raised Slate, pressed adds a faint stone border, and How to read, a toggle, sits in Dim Cut while unpressed. Search is a Raised Slate field that brightens its border to Cut Stone on focus. It drives a list as a combobox on Surface with a Stone Edge border: 52px options, each with the person's face, name, dates and why it matched, and with someone open, how they are related to that person in Accent led by a Gold Leaf stroke; the marked option on Raised with a 2px Soft Ink inset ring, and "Show all N" held at the foot. "Skip the tree" is the first Tab stop after the header: hidden until focused, then a Header Slate button with a Cut Stone edge over the title. "/" goes to the search; "+" and "−" zoom about the plate the keyboard is on (else, all the way out, the tree's middle; else the open stone's), and "0" shows the whole tree.

### Zoom buttons
A column of three 44px buttons in the stage's lower right on Header Slate with a white 14% edge, 6px radius and a soft shadow: zoom in (plus), zoom out (minus) and the whole tree (four corners drawn in toward a square), Rule between them, Cut Stone icons, Raised Slate under the pointer. Each is named for a screen reader; a button that can go no further dims to Dim Cut at half opacity. They keep left of a side panel and above a sheet (hidden while the sheet is dragged or fully up); the corner key stops 80px short of them and era names keep clear of them. The same as "+", "−" and "0".

### Options
One header button at every width, holding every setting: the sliders icon, "Options", a 9px Cut Stone mark (with a 2px Header Slate halo) and a Dim Cut chevron that turns when open, on a white 16% edge; open, it fills Raised Slate. The mark shows only when anything differs from how the tree first draws, and its room is always kept so the header never shifts; the button's accessible name then says what is on ("Options, highlight: documents, likeliest parents only"), and says Calm motion too, which the mark leaves out. On phones it is the word alone. It drops a panel on the reading surface (Surface, Stone Edge border, 8px radius, 6px padding, the Float shadow, .18s entrance from 4px up) with three fieldsets, each after the first under a Rule: "Highlight" (radios None, How sure, Documents, Societies), "Parents" (the "Likeliest parents only" checkbox) and "Motion" ("Calm motion", kept on the device). On a short window it is never taller than the window below the header and scrolls, with a shadow at its foot while there is more below. Each option is a 44px row (10px padding, 4px radius, Raised under the pointer) with a 22px control tinted Soft Ink, its label in Control type and a hint in Small Soft Ink read as its `aria-describedby`. The panel stays open while the reader tries each choice, except above a bottom sheet, where it closes on each; Escape, a click elsewhere or Tab past it closes it.

### Reading panel
Surface (#1a1d20) with a 1px Rule edge, slid in from the right (0.35s, 32px travel) or up as a sheet. The sticky band at the top is the Surface tinted 70% with the person's stratum, carrying the era name in Era Band capitals with its years beneath, the handle and the 44px round close (a 36px translucent slate disc); once the heading scrolls under it the era gives way to the person's name in Band Title type. On a sheet the band holds only the handle and close, and the era follows the life line instead. The head is the 68px face beside the Display name and life line, "Place in the tree:" with the tier's line and word under the dates (Secondary, Soft Ink), then other names, a living note where it applies, "Read on Wikipedia" when `identifiers.wikipedia` is set, and badge chips with each society's mark. Facts list kind and value; under each, a single record, publication or page source shows inline as a 44px row (the 32px tier glyph and word in Faint Ink, then the underlined title), and otherwise the sources collapse to one line with the surest tier and the count ("Compiled · 1 source", "Documented · 3 sources") that opens on tap. A source every fact shares is named once above the list. A disagreeing version sits under the fact it contests in Soft Ink, led by the disagree mark ("Another record says…") with its own sources. Family rows give each parent with the sources for the link, and another possible parent beneath as "or possibly".

### Wikipedia link
One quiet 44px link under the name: "Read on Wikipedia" in Secondary Ink, underlined in Stone Edge (1.5px, 4px offset), an external-link icon in Soft Ink, opening in a new tab. `lib/wiki.ts` accepts an article title, a `xx:Title` with a language, or an https wikipedia.org article link, and gives no link for anything else: the viewer links only to Wikipedia.

### Panel button
Raised Slate fill, Stone Edge border, Cut Stone text, 46px. Hover lifts to Edge Slate. Used where an action stands alone: the viewer's Zoom in, and Try again when the tree fails to load.

### Document viewer
A Surface dialog on the slate scrim: a toolbar row above the page (Zoom in or Fit to window, the outline toggle), never over it; the image column (tap to zoom to 220%) beside the transcription, which at 900px and below pins the page and tools at the top while the words scroll. The marked region on the page takes a 3px Accent outline on a Surface ring with the rest of the page dimmed by 40% slate; transcription lines sit on Granite as 44px buttons, Raised with a 1px Stone Edge inset when active and a 1.5px Accent inset when pressed. Links in it are Ink, underlined in Stone Edge. A draft transcription carries a small slate Draft tag and the reason beside it.

### How to read
The guide in the panel position; it explains and holds no settings. Counts, a five-point opening list (time runs downward; move and zoom, faces far out and groups further out; opening a name and its sources; the gold line from whoever is open; a line's note, and what Options can do), then "What the lines, plates and marks mean" in three groups (lines drawn with the scene's own `.link` classes on a stratum swatch, with a sentence defining a person's place in the tree; plates drawn small with the scene's plate classes and faces, including what a face means and a far-zoom group drawn with the scene's group classes as a picture, not a control; marks as they appear), where it comes from, and "With a keyboard" at the end (Tab, the arrows with each plate's note, "+" and "−" to zoom, "0" for the whole tree, Enter on a group, "/" for search, Escape).

## Do's and Don'ts

### Do:
- **Do** keep Gold Leaf (#d4ae55) to the opened person (edge and face ring) and the nearest line to the person pointed at or tapped (the line, the face rings along it, and the stroke before the relation phrase); use Accent (#dcb862) for gold words on dark stone.
- **Do** keep every surface dark stone: the panel, search results and document viewer on Surface (#1a1d20), tooltips on Raised Slate (#2c3237).
- **Do** set every plate name at 20 units 650 and dates at 17, and keep the zoom floor at 0.9 so names stay at reading size: frame fewer people rather than zoom out.
- **Do** give every person a cameo face chosen by period (birth year plus 25) and by man, woman or not recorded, and keep faces nonspecific: a head's outline with the period's hair, headwear and collar, and no features.
- **Do** set Marcellus capitals straight on the slate on their stratum patch with the slate halo; Marcellus is for the title, era names, the panel band and panel headings only.
- **Do** encode evidence tier in every line's weight, brightness and dash, mirror the same dashes on face rings under "how sure", and keep the key in How to read in step with it.
- **Do** tell societies apart by shape as well as colour, through `lib/marks.tsx`.
- **Do** thin a highlight's unmarked plates toward the stone behind, keeping their letters at Dim Cut or brighter; never dim the opened person or the gold line.
- **Do** give every control a 44px minimum target and a visible word; Options and How to read keep their words at every width (the words alone on phones).
- **Do** mark a view that differs from how the tree first draws with the 9px Options mark and say what is on in the button's name, keeping the mark's room so the header never shifts; while other possible parents are hidden, always say how many and offer Show all.
- **Do** keep secondary text on slate at Dim Cut (#c2c8cb) or brighter so it holds 4.5:1 on every stratum.
- **Do** put hover styles under `@media (hover: hover)`, and on touch let the first tap preview what a pointer would show, so a tap never leaves a hover stuck or opens someone unasked.
- **Do** honour `prefers-reduced-motion` and the calm motion switch, which collapse every animation and transition.
- **Do** treat palette values as defaults: a family overrides them through `theme.palette`, keeping each role's contrast.

### Don't:
- **Don't** use a white page, green leaves or pale paper surfaces (the genealogy-site default).
- **Don't** use parchment, sepia, scrolls or aged-paper textures (antique costume).
- **Don't** make a face a likeness or specific to anyone: no features, no photographs, no face drawn or chosen for one person. A face says only when someone lived and whether they were a man or a woman.
- **Don't** fake carving with bevels, inset shadows or embossed text.
- **Don't** let a plate name shrink to fit; wrap it or shorten its last line.
- **Don't** put letters or labels inside society marks, or print tier words on a plate; those belong in the tooltip, the reading panel and the key.
- **Don't** fade a plate, or another possible parent's line, by opacity alone; thin the granite toward the stone or open a dash.
- **Don't** put gold on focus, badges or decoration. The one gold a hover or first tap brings is the nearest line from the person open to the one under the pointer.
- **Don't** single out one person: no control, label or relation is worded from a fixed person. Ties are told from whoever is open, and with no one open, none are claimed.
- **Don't** add shadows to anything on the stone besides plates, or use SVG filters per plate.
- **Don't** set reading text below 14px.
- **Don't** add small labels above headings, glyph icons, or a system face for display text.
