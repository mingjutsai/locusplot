# Changelog

Versions follow semantic versioning; each version is a git tag `vX.Y.Z` with a GitHub release that carries the `npm pack` tarball.

## 0.3.3 (2026-12-09)

Fixed
- Arc labels were left out in low tracks although there was room for them: the plot passed the track's baseline
  limit to `placeArcLabels`, which compares it with the top of the label box, so in a 44 px track with capped arcs
  (Fig. 6c of the MSK 3D Epigenome Atlas manuscript) the first position above the apex already counted as too high.
  The default `labelFallback: "drop"` now places them; "keep" is no longer needed there.
- A TSS label (and TSS marks) could run into the gene name in the row above (TTC23's "TSS in contact" into LRRC28 in
  an atlas download). `packGenes` takes the band drawn above each gene (`upperBp`) and keeps it clear of the names in
  the row above, and a name clear of the band of the row below; across rows the drawn extents are compared without the
  spacing padding (`nameInsetBp`). Without `upperBp` the packing is unchanged.
- Lead-variant labels could sit on other points (rs74394067 and rs7095115 in Fig. 6b). They are now placed by
  `placePointLabels`: eight positions around the point at growing distances, then the nearest free place in the panel
  with a leader line, never on another point, label or legend box; same in the browser and in static rendering.
- React keys of points are unique when variants without an id share a position (several alleles at one site), which
  gave key warnings.

Added
- `placePointLabels`; `packGenes` options `upperBp` and `nameInsetBp`; `?spec=<name>` on the demo page plots the props
  in `demo/data/spec_<name>.json` (the two Fig. 6 panels and the TSS-label case are included).
- Tests: unit tests for the three fixes (including the Fig. 6c geometry); browser checks in Chromium and Firefox that
  the Fig. 6c labels are drawn and crossed by no arc, that no TSS label overlaps a gene name, and that no lead-variant
  label covers a point, another label or a legend; static rendering of the three cases equals the browser export.

Changed
- Lead-variant label boxes cover the font's full height (DejaVu Sans in Firefox included); docs/example*.png retaken.

## 0.3.2 (2026-12-08)

Added
- `maxArcHeight` on arc tracks caps the height of the arcs: a number up to 1 is a fraction of the track's drawing
  height, a larger number is pixels; arcs that would rise higher are flattened. Long arcs then leave room above them
  for labels. Same in the browser and in static rendering. Helper `arcHeightLimit`.
- README: npm badge and install from npm; "Cite" points to CITATION.cff, which Zenodo reads for archived releases.

Changed
- CITATION.cff: version, release date, abstract and npm URL.
- `examples/fig6c.mjs` and `docs/figure_panel.*` use `maxArcHeight` so the labels of long arcs sit above them.

## 0.3.1 (2026-12-08)

Changed
- Arc labels avoid arc strokes as well as other labels: each label starts above its own arc's apex and moves up, then
  sideways, until its box is crossed by no arc of the track (`placeArcLabels`, `arcCrossesBox`, `arcSpanOver`). A
  label moved away from its arc gets a thin leader line. In 0.3.0 two labels of the IGF1R example panel sat on other
  arcs. Label boxes are now one line height tall, so fonts taller than the estimate (DejaVu Sans in Firefox) still clear.

Added
- Arc-track options `labelAvoidArcs` (default true; false gives the 0.3.0 placement), `labelFallback` ("drop", the
  default, or "keep") and `labelLeaders` (default true).
- Tests: unit tests of the arc/box collision rule and the placement; a browser check (Chromium, Firefox) that no label
  of the figure panel is crossed by an arc.

## 0.3.0 (2026-12-08)

Added
- Print export: `widthMm` / `widthIn` give the SVG a physical size (viewBox stays in plot pixels); `dpi` sets the
  PNG's pixel size and writes the resolution into the file (`pHYs`); `fontFace` embeds a font (`@font-face`, one or
  more faces); `background: null` for transparent files; `includeSelection`; `exportOptions` for the toolbar buttons;
  `printSize()` on the ref. Helpers `printSize`, `setPngDpi`, `pngDpi`, `pngDimensions`, `fontFaceRule`.
- Static rendering: `locusplot/static` (`renderSvg`, `renderPng`) draws the plot in Node with the same component
  (`interactive={false}`), and the command-line tool `locusplot render spec.json -o out.svg --png out.png --dpi 300
  --width-mm 85 --font file.ttf`. PNG output uses the optional dependency `@resvg/resvg-js`.
- Figure options: `title`, `panelLabel`, `fontScale`, `showAssociation`, `showLegend`, `showAxis`, `compact`,
  `maxGeneRows`.
- Marker tracks (`type: "markers"`); arc labels (`showLabels`, `text`), forced arc legends (`legend`,
  `legendLabel`), fixed `opacity` and `lineWidth`; TSS marks as objects with `emphasis` and `label`.
- Helpers `estimateTextWidth`, `normalizeTss`, `placeLabels`; `static.d.ts`; `CITATION.cff`, `CONTRIBUTING.md`.
- Tests: unit tests for the new helpers and for static rendering (56 in all); browser tests run in Chromium and
  Firefox (`BROWSER=`), and a new browser test covers print export, figure options and the equivalence of static
  rendering with the browser export.
- `examples/fig6c.mjs`: a figure panel drawn in Node.

Changed
- Element ids no longer use random numbers (`useId`), so a given input always gives the same file.
- Genes and intervals are ordered by position with ties broken by name or id; drawing no longer depends on the
  input order.
- The component build is one file again (`dist/locusplot.js`); static rendering is built separately.
- The demo data carry the TSS of every transcript and start each interaction at the TSS in contact; the demo's props
  are built by `demo/props.js`, shared with the tests and the example.

## 0.2.0 (2026-12-07)

Added
- Saving the current view as SVG or PNG: toolbar buttons (`exportButtons`, `fileName`) and a ref with `toSVG()`,
  `toPNG({ scale })`, `download(format, fileName)` and `getSize()`; helpers `serializeSvg`, `svgToPngBlob`,
  `svgDocument`, `pngSize`, `downloadBlob`.
- Credible sets: variants with a `cs` id get the marker shape of their set in the association and fine-mapping
  panels, with a legend (`credibleSets` for order and names); `labelLeadVariants`; `highlight` for a ring and a
  vertical guide on chosen variants.
- Annotation tracks (`tracks`): interval tracks and arc tracks on the shared axis, with titles, tooltips, click
  callbacks, colours by group, weights for arcs, row packing for intervals and a collapse toggle. They follow pan
  and zoom and are part of the exports.
- Genes: `highlightGenes`, `onGeneClick`, strand chevrons along the gene, TSS marks (`tss`), gene tooltip.
- `width` for a fixed width; keyboard control (arrow keys, `+`, `-`, `0`); accessible names on all buttons.
- TypeScript declarations (`index.d.ts`).
- Tests: unit tests for arc geometry, interval packing, markers, weights and the export document; the browser test
  covers every feature, the exported files and 20,000 variants.
- Documentation: full prop reference, track formats, export API, comparison with LocusZoom.js, limits.

Changed
- The component is now created with `forwardRef`.
- The demo shows three loci with credible sets, candidate elements and interactions from the MSK 3D Epigenome
  Atlas; `scripts/fetch_demo_data.py` rebuilds the demo data.

## 0.1.0 (2026-12-06)

First version: association, fine-mapping and gene panels; pan, zoom, tooltip, selection.
