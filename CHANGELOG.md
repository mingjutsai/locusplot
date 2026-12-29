# Changelog

Versions follow semantic versioning; each version is a git tag `vX.Y.Z` with a GitHub release that carries the `npm pack` tarball.

## 0.4.0 (2026-12-29)

Added
- `ldReferenceLabel`: the label of the reference variant (the diamond) in the r² legend, for example "locus lead
  (rs10824766)" together with `ldLegendTitle: "r² to locus lead"`. The default stays "reference", so plots that do not
  set it are drawn exactly as before; a longer label widens the legend box to fit it (as a custom `ldLegendTitle` does),
  scaled with `fontScale`. The demo takes `?ldReferenceLabel=`.
- Tests: static checks that the axis title with its descenders stays inside the SVG without the association panel and
  above the next panel with it, at `fontScale` 0.8–3 (they fail with 0.3.9 from 1.18 up), and of the reference label;
  browser checks in Chromium and Firefox of the same with the text boxes the browsers measure, and two more
  static-versus-browser comparisons (`fontScale` 1.5, and the reference label).

Fixed
- With the association panel hidden (`showAssociation: false`, the axis under the genes) and `fontScale` above 1, the
  bottom of the x-axis title was clipped by the edge of the SVG: the comma in "(Mb, GRCh38)" lost its tail and looked
  like a period (Fig. 6c, `fontScale` 1.18), and at 1.5 the whole lower part of the title was cut off. The room for the
  axis was a fixed 34 px; it now grows with `fontScale` (ticks, tick labels, title and its descenders, rounded up to whole
  pixels) and never shrinks below 34 px. With the association panel shown, the same room separates the axis title from
  the PIP panel or the first track, which a larger font made the title run into before.
- Output: at `fontScale` 1 (and below) every rendering is byte-identical to 0.3.9 (all demo loci and specs at
  320–1400 px). At `fontScale` above 1, plots with an x axis are a few pixels taller and everything below the
  association panel moves down by the same amount; a figure drawn with a larger `fontScale` should be re-rendered.
- README: the component's size in the comparison table (56 kB ES module, 18 kB gzipped) had not been updated since an
  earlier version (it read 43 kB and 14 kB).

## 0.3.9 (2026-12-18)

Fixed
- Interactive plots wider than `narrowWidth`: when the legends moved to the right of the panel (0.3.8), they could lie
  under the zoom and export buttons, which sit over the panel's top-right corner (the atlas locus MONDO_0005319_L0001 on
  a desktop). A legend at the right now starts below the button row. Static rendering has no buttons and is unchanged
  by this.
- The clearance between a legend and the nearest plotted point on wider plots is 1.5 px (0.6 px in 0.3.8), so that the
  rendered markers, strokes included, stay clear of the legends in every browser. This moves the legends of 9 of the
  104 static renderings of the demo specs (the synthetic `narrow_legends` and `dense_wide` only); the demo loci and
  Fig. 6b render as in 0.3.8.

Added
- Tests: a browser check in Chromium and Firefox that no button lies over a legend at 320–1400 px for the demo loci,
  Fig. 6b and the synthetic specs (it fails with 0.3.8 at 900–1400 px). The no-cover check allows for Firefox measuring
  a stroked path with its miter (1.5 px).

## 0.3.8 (2026-12-17)

Changed
- The legend layout of 0.3.7 (no legend box over a plotted point) now applies at every width, interactive and static
  (`legendPlacement`, default `"auto"`). The fixed top-left layout is tried first and kept whenever it covers no point, so
  a plot changes only where its legends covered points before (for example the atlas locus eBMD_L0179 on a desktop).
  Otherwise the legends move (side by side at the right, split left and right, or stacked); if every layout covers a
  point, the top of the −log10 P axis is raised by at most a quarter, and beyond that the legends go into a band above
  the panel so that the data keep their scale. A point counts as covered when it overlaps a box or comes within 0.6 px
  of it (the extent browsers measure).
- `legendPlacement: "fixed"` keeps the layout of 0.3.7 and earlier at every width: all 104 static renderings of the demo
  loci and specs (320–1400 px) are then byte-identical to 0.3.7.
- With `"auto"`, 66 of the 104 renderings are byte-identical to 0.3.7 and the other 38 are exactly those in which a
  legend covered points in 0.3.7 (now none): the demo loci at 320–640 px (Ap-LM_L0225 also at 900 px), Fig. 6b
  (`spec_fig6b_DKK1`) at 320–900 px, and the synthetic specs `narrow_legends` and `dense_wide` at every width.
- The clearance test of a point at the bottom of a short panel no longer counts it as covered when it lies below the
  legend (before, a legend reaching within 5% of the panel bottom counted every point under it as covered).

Added
- `legendPlacement`; demo spec `dense_wide` (synthetic dense desktop case, no real data); the demo takes
  `?legendPlacement=`.
- Tests: browser checks in Chromium and Firefox that no legend box covers any plotted point at 320, 390, 480, 900, 1100
  and 1400 px for the demo loci, Fig. 6b and the two synthetic specs, and that `legendPlacement=fixed` keeps the fixed
  layout; the static test of narrow widths updated for 0.3.8.

## 0.3.7 (2026-12-17)

Fixed
- Narrow plots (0.3.6 layout): the stacked credible-set legend could cover points, for example the marker of credible
  set #1 at −log10 P 8.5 on the left of the atlas locus MONDO_0005381_L0001 on a phone. Below `narrowWidth` the legends
  now take the first layout that covers no plotted point of the association panel, among stacked at the left, stacked
  at the right, side by side at the left, side by side at the right, and the r² legend left with the credible-set legend
  right. If every layout would cover a point, the one needing the least extra room is used and the top of the −log10 P
  axis is raised just enough that the points pass under the legends. A panel too short for the legends (or one that
  would have to be squeezed to under 40% of its height) gets them in a band above it instead.
- Wider plots and static rendering are unchanged: every static rendering of the demo loci and specs at 320–1400 px is
  byte-identical to 0.3.6.

Added
- Tests: browser checks in Chromium and Firefox that at 320, 390 and 480 px no legend box covers any plotted point of
  the association panel, for the three demo loci, Fig. 6b and a synthetic case built so that every layout at the top
  of the panel would cover points (demo spec `narrow_legends`, no real data); the synthetic case keeps the fixed layout
  at 900 px.

## 0.3.6 (2026-12-17)

Fixed
- On narrow interactive plots (a phone), the zoom and export buttons sat over the top-right corner of the association
  panel and covered the credible-set legend and the top of the peak. Below `narrowWidth` (default 600 px) the buttons
  now sit in a row above the plot, and the credible-set legend is stacked under the r² legend when the panel has room
  for both (otherwise it stays beside it). Pointer positions and tooltips are measured from the SVG, so hover and click
  find the same points with the buttons above. Wider plots and static rendering are unchanged: every static rendering
  of the demo loci and specs at 320–1400 px is byte-identical to 0.3.5.

Added
- `narrowWidth`.
- Tests: a static test that rendering below `narrowWidth` is unchanged; browser checks in Chromium and Firefox at 390
  and 900 px (buttons above or over the plot, no button on the credible-set legend, set legend under or beside the r²
  legend, tooltip next to the hovered point).

## 0.3.5 (2026-12-17)

Added
- `ldLegendTitle`: the title of the r² legend, which is also used in the default tooltip (for example "r² to locus
  lead" where the reference is a locus lead). The default stays "r² to reference", so plots that do not set it are
  drawn exactly as before. A custom title widens the legend box to fit it, scaled with `fontScale`; with the default title
  the box keeps its width of 92 px.
- Tests: static rendering with the default and a custom title (text, box width, `fontScale`); browser checks in
  Chromium and Firefox that the default wording is unchanged, that a custom title is drawn inside its box and that
  the default tooltip uses it. The demo takes `?ldLegendTitle=`.

## 0.3.4 (2026-12-09)

Fixed
- Gene names of genes cut by the window edge: a name is drawn centred on the visible part of its gene and is now also
  kept inside the plot area (`keepInside`), so it is no longer cut at the edge (for example `← THEMIS` at the right
  edge of the RSPO3 locus). TSS labels are kept inside the plot the same way.
- Gene-row packing now uses the drawn position of each name (`packGenes` option `nameAt`), not the centre of the whole
  gene. With 0.3.3 a name drawn near the edge could run into a TSS label of the row below that the packing believed to
  be clear (in the atlas, TTC23's "TSS in contact" under the LRRC28 name at the Ap-LM_L0225 locus, myoblasts).
- With TSS labels, gene rows are 4 px taller so that a label clears the exons of the gene in the row above.
- The width estimate used to keep names inside the plot allows for the strand arrows and an emphasis label, and for
  wide fallback fonts (measured up to 0.71 em regular and 0.74 em bold in Chromium and Firefox).

Added
- `keepInside(center, width, lo, hi)`; `packGenes(..., { nameAt })`.
- Tests: unit tests for genes cut at the left and right edges with and without TSS labels and for `keepInside`; a
  static-rendering test of the atlas case at three widths; a browser sweep (Chromium and Firefox) over every demo
  locus and spec asserting that no gene-panel text overlaps other text or a gene body and that none leaves the plot
  area; the Ap-LM_L0225 case in the static-versus-browser equivalence test. Demo specs `edge_genes_ApLM_L0225` and
  `edge_genes_ApLM_L0225_narrow`.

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
