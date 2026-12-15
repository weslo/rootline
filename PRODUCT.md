# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Primary: the family member whose genealogy research the tree presents, and older relatives (parents, grandparents, aunts and uncles), mostly on iPads and sometimes on a phone, at home and at family gatherings, often handing the device around. Their job is to recognise people, follow a line back through time, read the stories and see the original documents. When needs conflict, they win over everyone else.

Secondary: younger relatives browsing on phones, and the researcher checking sources, conflicts and citations.

## Product Purpose

Rootline turns a family's genealogy research into an interactive tree in which every fact shows how it is known. Its first deployment is a private family site given as a milestone-birthday gift to the family's genealogist. Success means the honoree is moved in the first minute, and relatives can then find a person, read their story and see the evidence without help.

## Positioning

Unlike consumer genealogy sites, Rootline treats facts as claims with citations and confidence tiers. Disagreeing sources are kept and shown, not resolved silently. The tree is drawn on a time axis, so where a person sits is when they lived.

## Operating Context

Built from a compiled family-tree chart, lineage-society applications and photographs of archive documents. Later it will take a full GEDCOM export with media. The family site is served behind an email-PIN login (Cloudflare Access), and the same build can also run as a Claude artifact.

## Capabilities and Constraints

- The root person is at the top and ancestors grow downward like roots. The vertical axis is time, divided into historical eras, and the legendary generations fade out at the bottom. This is the one binding structural commitment; everything else about the look is open.
- People appear once even when reached by several lines (pedigree collapse). Alternate or disputed parentage stays visible. Living people show birth years only.
- Every fact opens to its sources: locator, quote and document image. Draft transcriptions are marked as drafts.
- There is a configurable intro: a featured person, a message, a journey down to the deepest root and back.
- The engine is generic and open source. Family-specific content lives only in the private family site, never in the engine.
- It is a static site with no runtime network requests, relative assets and plain `#id` links.

## Brand Commitments

None binding beyond the roots-growing-down structure. The current look is open to replacement.

## Evidence on Hand

Real family data lives only in the private family site: a chart of about 500 ancestors, two lineage-society applications, a heritage summary and three archive photographs with draft transcriptions. The engine ships a fictional demo family with generated placeholder documents. No portraits or photographs of people exist yet; don't fabricate any.

## Product Principles

1. Show how each fact is known. Evidence is never hidden or flattened.
2. Readable first for older eyes on an iPad: clear type, generous targets, calm motion.
3. It is a family heirloom, not an app. It must never look like a software dashboard or a generic genealogy website.
4. Disagreement is content: conflicting sources are shown, not resolved silently.

## Accessibility & Inclusion

Large touch targets and legible type sizes for older readers. Respect `prefers-reduced-motion`, and offer a manual "calm motion" switch. Keep contrast high over every background band. Everything must work on iPad and phone, by touch.
