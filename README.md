# locusplot

[![npm](https://img.shields.io/npm/v/locusplot)](https://www.npmjs.com/package/locusplot) [![DOI](https://zenodo.org/badge/DOI/10.5281/zenodo.24987404.svg)](https://doi.org/10.5281/zenodo.24987404)

A regional association plot for GWAS loci, as a React component. Association statistics, fine-mapping results,
annotation tracks supplied by the host page and genes are drawn as SVG on one shared axis. The plot can be saved as
print-ready SVG or PNG (size in mm, resolution in dpi, embedded fonts), and the same drawing can be rendered in Node
without a browser, from a script or the command line, for figures. The component has no runtime dependencies besides
React and never fetches data itself.

![Heel bone mineral density at the RSPO3 locus, with credible sets, candidate elements and cis-regulatory interactions in osteoblasts](docs/example.png)

Status: 0.3.2, published on npm. It draws the locus pages of the
[MSK 3D Epigenome Atlas](https://3dgenome.hsl.harvard.edu), and the atlas manuscript draws its figure panels of loci
(Fig. 6) with the static renderer and print export of a pinned release.

## What it draws

| Panel | Content |
|---|---|
| Association | −log10 P of each variant, coloured by r² to a reference variant; a line at genome-wide significance |
| Fine-mapping | posterior inclusion probability (PIP) of the variants that have one; omitted when none do |
| Credible sets | variants that carry a set id get the marker shape of their set in both panels, with a legend; optional labels on the lead variant of each set |
| Interval tracks | any number of tracks of intervals (candidate elements, chromatin states, credible-set spans), coloured by group, optionally packed into rows |
| Arc tracks | any number of tracks of arcs between two anchors (chromatin interactions, loops), line weight from a number, colour from a group, optional labels at the apex |
| Marker tracks | single positions (a fine-mapped variant, a CRISPR target) as marker shapes with labels |
| Genes | gene bodies, exons, strand, names, transcription start sites (one emphasised and labelled, e.g. the TSS in contact); chosen genes can be emphasised; rows are packed so that names do not overlap |

For figures the association panel, the fine-mapping panel and the legends can be left out, the gene rows limited, all
fonts scaled, and a title and a panel letter added (see [Figures](#figures)).

Interaction: drag to pan, ctrl or cmd + wheel to zoom (plain scrolling moves the page), double-click to zoom in,
buttons to zoom and reset, hover for a tooltip with the details of the variant or item under the pointer, click a
variant, gene, interval or arc. With the keyboard, when the plot has focus: arrow keys pan, `+` and `-` zoom, `0`
shows the whole locus. Each track can be collapsed.

## Install

```bash
npm install locusplot
```

React 18 or later is a peer dependency (React DOM too, for static rendering). The package ships the component as
one ES module and one CommonJS file, static rendering for Node (`locusplot/static`), a command-line tool
(`locusplot render`) and TypeScript declarations (`index.d.ts`, `static.d.ts`). PNG output in Node uses the optional
dependency [`@resvg/resvg-js`](https://github.com/yisibl/resvg-js) (MPL-2.0); the component itself does not need it.

## Quick start

```jsx
import { LocusPlot } from "locusplot";

<LocusPlot
  chrom="20" start={34735574} end={36196681} build="GRCh38"
  variants={[{ pos: 35437976, id: "20:35437976_G/A", label: "rs143384", logP: 308.1, r2: 1, pip: 1, ref: true, cs: 1 } /* ... */]}
  genes={[{ name: "GDF5", start: 35433347, end: 35454746, strand: "-", exons: [[35433347, 35434913] /* ... */], tss: [35454746] }]}
  tracks={[
    { type: "intervals", title: "Candidate elements", color: "#2a9d8f", intervals: [{ start: 35437800, end: 35438300 }] },
    { type: "arcs", title: "Interactions", arcs: [{ from: 35454746, to: [35437800, 35438300], weight: 2.4, group: "standard" }] },
  ]}
  highlightGenes={["GDF5"]}
  exportButtons fileName="GDF5_locus"
  onVariantClick={(v) => console.log(v)}
/>
```

Positions are base pairs on one chromosome. Intervals are drawn from `start` to `end`; the component does not
interpret the coordinate convention, so give all inputs in the same one.

## Props

| Prop | Type | Default | Meaning |
|---|---|---|---|
| `chrom` | string | | chromosome name for the axis label |
| `start`, `end` | number | | extent of the locus; panning and zooming stay inside it |
| `variants` | `Variant[]` | | see [Variants](#variants) |
| `genes` | `Gene[]` | `[]` | see [Genes](#genes) |
| `tracks` | `Track[]` | `[]` | annotation tracks between the fine-mapping and the gene panel, in the given order; see [Tracks](#tracks) |
| `region` | `[number, number]` | whole locus | visible window; pass it with `onRegionChange` to control the plot, for example to keep a genome browser in step |
| `onRegionChange` | function | | called with the new window after a pan or zoom |
| `onVariantClick` | function | | called with the variant that was clicked |
| `onGeneClick` | function | | called with the gene that was clicked |
| `significance` | number or null | 7.30 | −log10 P of the horizontal line; `null` to leave it out |
| `build` | string | | genome build for the axis label |
| `ldBreaks`, `ldColors` | arrays | 0, 0.2, 0.4, 0.6, 0.8 and the LocusZoom colours | lower bounds and colours of the r² bins |
| `ldLegendTitle` | string | "r² to reference" | title of the r² legend, also used in the default tooltip; name the reference variant, e.g. "r² to locus lead" |
| `ldReferenceLabel` | string | "reference" | label of the reference variant (the diamond) in the r² legend, e.g. "locus lead (rs10824766)"; the legend widens for a longer label (0.4.0) |
| `narrowWidth` | number | 600 | below this width an interactive plot (e.g. on a phone) puts its buttons in a row above the plot instead of over its top-right corner, and places the legends where they cover no plotted point: stacked or side by side at the left or the right of the panel, with just enough extra room at the top of the −log10 P axis if every layout would cover a point, or in a band above a panel too short for them; static rendering and wider plots are not affected |
| `legendPlacement` | `"auto"` \| `"fixed"` | `"auto"` | `"auto"` (0.3.8): at every width, interactive and static, the legends keep their fixed top-left place when it covers no plotted point; otherwise they move (side by side at the right, split, or stacked), the −log10 P axis is raised by at most a quarter, or they go into a band above the panel. `"fixed"`: always top-left side by side, as before 0.3.8 (figures that must not move) |
| `associationHeight`, `pipHeight` | number | 280, 110 | panel heights in pixels |
| `showPip` | boolean | automatic | force the fine-mapping panel on or off |
| `pointRadius` | number | 3.2 | radius of a variant marker |
| `credibleSets` | `{ id, label? }[]` | from the variants | order and legend text of the credible sets |
| `labelLeadVariants` | boolean | `false` | label the lead variant (highest PIP) of each credible set, placed so that the label covers no other point, label or legend (leader line when moved away) |
| `highlight` | string or string[] | | variant ids or labels to mark with a ring and a vertical guide through all panels |
| `highlightGenes` | string[] or object | | genes to emphasise: names, or `name -> colour` or `name -> { color, label }` |
| `width` | number | container width | fixed width in pixels; without it the plot follows its container |
| `exportButtons` | boolean | `false` | show "SVG" and "PNG" buttons next to the zoom buttons |
| `fileName` | string | `"locusplot"` | name of the downloaded files, without extension |
| `exportOptions` | object | | options of those buttons, e.g. `{ widthMm: 170, dpi: 300 }` (see [Saving the plot](#saving-the-plot)) |
| `renderTooltip` | function | built in | returns the tooltip content for a variant |
| `className`, `style` | | | passed to the outer element |
| `title` | string | | title above the plot |
| `panelLabel` | string | | panel letter at the top left, for figure assembly |
| `fontScale` | number | 1 | multiplies every font size (0.8 for a small panel, 1.3 for slides); the room for the x axis grows with it (0.4.0) |
| `showAssociation` | boolean | `true` | `false` leaves out the association panel; the x axis then goes under the genes |
| `showLegend` | boolean | `true` | `false` leaves out the r² and credible-set legends |
| `showAxis` | boolean | `true` | `false` leaves out the x axis |
| `compact` | boolean | `false` | association panel 150 px high, no fine-mapping panel unless `showPip`, at most two rows of genes |
| `maxGeneRows` | number | all | genes beyond this many rows are left out, with a note "+n more genes not shown" |
| `interactive` | boolean | `true` | `false` draws only: no event handlers, hit areas, buttons or inline styles (what static rendering uses) |

### Variants

```ts
{ pos: number, logP: number, id?: string, label?: string, r2?: number | null, pip?: number | null, ref?: boolean, cs?: string | number }
```

`ref` marks the linkage-disequilibrium reference variant (drawn as a diamond). `cs` is the id of the credible set
the variant belongs to. Variants without `pip` are left out of the fine-mapping panel. Other fields are kept and
passed to `renderTooltip` and `onVariantClick`.

### Genes

```ts
{ name: string, start: number, end: number, strand?: "+" | "-", exons?: [number, number][],
  tss?: (number | { pos: number, label?: string, emphasis?: boolean, color?: string })[] }
```

A TSS with `emphasis` is drawn taller, thicker and in the emphasis colour; its `label` is written above it. Labels
that would overlap are left out, and a text repeated on several TSSs of a gene is written once. TSS marks and labels
reach up to the gene names of the row above, so genes are packed into rows that keep them clear of those names.

### Tracks

All track types take `title` (may be empty), and optionally `id` (key of the collapse state), `height`,
`collapsed`, `color`, `colors` (colour of each group), `onClick(item)` and `renderTooltip(item)`.

Interval track:

```ts
{ type: "intervals", title, intervals: [{ start, end, label?, group?, color?, opacity? }], pack?: boolean, rowHeight?: number, showLabels?: boolean }
```

With `pack`, overlapping intervals go to separate rows; without it all intervals share one row, which suits
partitions such as chromatin states (give each state a colour through `group` and `colors`).

Arc track:

```ts
{ type: "arcs", title, arcs: [{ from, to, label?, text?, weight?, group?, color? }], weightDomain?: [number, number],
  showLabels?: boolean, labelAvoidArcs?: boolean, labelFallback?: "drop" | "keep", labelLeaders?: boolean,
  maxArcHeight?: number,
  legend?: boolean, legendLabel?: string, opacity?: number, lineWidth?: number }
```

`from` and `to` are positions or `[start, end]` pairs; an arc joins the midpoints. `weight` is mapped to line
opacity and width over the range of the track's weights, or over `weightDomain` (`opacity` and `lineWidth` fix
them instead). Groups get a legend on the title row (`legend: true` forces it; `legendLabel` names a track without
groups). Arcs are half ellipses whose height grows with their length up to the track height, or up to
`maxArcHeight` (a fraction of the track height up to 1, pixels above 1); longer arcs are then flattened. With `showLabels`,
each arc's `text` is written at its apex in the arc's colour. A label is moved up, and if needed sideways, until it
crosses neither another label nor the stroke of any arc of the track (a label may sit inside a larger arc, under its
curve); a label that ends away from its arc gets a thin leader line to the apex (`labelLeaders: false` turns these
off). A label with no clear place is left out (`labelFallback: "keep"` draws it at its first position instead), and a
text repeated on arcs that end close together (arcs of one bin pair) is written once. `labelAvoidArcs: false` restores
the 0.3.0 rule (labels avoid only other labels).
`label` is the tooltip title. To compare cell types in one panel, put their arcs in one track with the cell type as
`group`; for separate panels use one track per cell type.

Marker track:

```ts
{ type: "markers", title, markers: [{ pos, label?, shape?, color?, size? }], shape?: string, size?: number }
```

`shape` is one of `SET_SHAPES` or `"circle"` (default `"square"`); the label is written under the marker.

## Saving the plot

With `exportButtons` the toolbar offers SVG and PNG downloads (with `exportOptions`, if given). From code, use a ref:

```jsx
const plot = useRef(null);
<LocusPlot ref={plot} /* ... */ />

plot.current.toSVG();                                   // stand-alone SVG document of the current view, plot pixels
plot.current.toSVG({ widthMm: 170 });                   // the same, 170 mm wide (width/height in mm, viewBox in pixels)
await plot.current.toPNG({ widthMm: 85, dpi: 300 });    // Blob: 1004 pixels wide, 300 dpi written into the file
await plot.current.toPNG({ dpi: 600 });                 // the plot's own size in inches (96 px per inch) at 600 dpi
await plot.current.toPNG({ scale: 3 });                 // three times the on-screen size, no resolution stored
plot.current.toSVG({ background: null });               // transparent
plot.current.toSVG({ fontFace: { family: "Liberation Sans", src: "data:font/ttf;base64,..." } });   // embedded font
await plot.current.download("png", "my_locus", { widthMm: 170, dpi: 300 });
plot.current.getSize();                                 // { width, height } in plot pixels
plot.current.printSize({ widthMm: 170, dpi: 300 });     // { widthMm, heightMm, widthPx, heightPx, scale, ... }
```

The SVG uses presentation attributes only, sets a font family with generic fallbacks on the root element and has a
white background unless `background: null`. It holds every variant, track and gene of the current view; hover
marks, hit areas, the collapse toggles and the ring of the selected variant are left out (`includeSelection: true`
keeps the ring). Without `fontFace`, text is drawn with the viewer's Arial, Helvetica or default sans-serif font,
so a file can look different on another machine; with `fontFace` the font is embedded (`@font-face` with a data URL;
several faces, e.g. regular, bold and italic, as an array), and the file looks the same everywhere that renders
SVG fonts (browsers, Inkscape; Illustrator may substitute). Converting text to paths is not implemented. The PNG is
rendered from that SVG in the browser and, with `dpi` or a print width, carries the resolution in its `pHYs` chunk.

Helpers: `serializeSvg(svgElement, options)`, `svgToPngBlob(svgText, width, height, scale, dpi)`,
`svgDocument(...)`, `printSize(options, width, height)`, `setPngDpi(bytes, dpi)`, `pngDpi(bytes)`,
`pngDimensions(bytes)`, `fontFaceRule(fontFace)`, `pngSize(...)`, `downloadBlob(blob, fileName)`.

## Static rendering (Node) and the command line

The same component draws the plot in Node with `interactive={false}`; nothing is measured (text widths are
estimated from the number of characters), so a given input always gives the same file, and it matches the browser
export of the same props element by element (checked by `test/browser/features.test.mjs`).

```js
import { renderSvg, renderPng } from "locusplot/static";

const props = { chrom: "15", start: 98.4e6, end: 99.2e6, variants: [], showAssociation: false, width: 640, /* ... */ };
const { svg, width, height, size } = renderSvg(props, { widthMm: 85 });          // string, 85 mm wide
const { png } = await renderPng(props, { widthMm: 85, dpi: 300,                 // Uint8Array, 1004 px wide, 300 dpi
    fontFiles: ["LiberationSans-Regular.ttf", "LiberationSans-Bold.ttf", "LiberationSans-Italic.ttf"],
    defaultFontFamily: "Liberation Sans" });
```

`renderPng` needs `@resvg/resvg-js`. It does not read fonts embedded in the SVG: give the font files and the family
to use for the plot's Arial/Helvetica/sans-serif text; without them system fonts are used and the PNG depends on
the machine.

Command line (the spec is the props as JSON):

```bash
npx locusplot render spec.json -o panel.svg --png panel.png --width-mm 85 --dpi 300 \
    --font LiberationSans-Regular.ttf --font LiberationSans-Bold.ttf --font LiberationSans-Italic.ttf
```

`--font` (repeatable) embeds the files in the SVG and uses them for the PNG; the family name is read from the font
file. `--transparent` leaves out the background, `--width-in` gives the width in inches, `--title` sets the
document title. Python figure scripts can write the spec and call the command.

## Figures

`examples/fig6c.mjs` draws a panel in the style of Fig. 6c of the MSK 3D Epigenome Atlas manuscript from the demo
data: the interactions of candidate elements with the promoters of IGF1R in myoblasts, high-confidence ones
labelled with their observed/expected ratio, the lead fine-mapped variant as a marker and the TSSs in contact
emphasised; no association panel, at most two rows of genes, a panel letter and a title.

```bash
npm run build && node examples/fig6c.mjs          # docs/figure_panel.svg (85 mm) and docs/figure_panel.png (300 dpi)
```

![A figure panel drawn in Node](docs/figure_panel.png)

Recipes:
- a panel of a multi-panel figure: `width` in plot pixels for the layout, `widthMm` for the print size, `fontScale`
  so that text is 6–8 pt at the final size (12 px fonts at 640 px for 85 mm are about 4.5 pt, so use 1.4–1.6),
  `panelLabel`, `showLegend: false` when the legend is drawn once elsewhere;
- interactions of several cell types: one arc track with `group` = cell type and `colors`, or one track per cell type;
- the gene a variant is linked to: `highlightGenes`, and its TSS in contact as `{ pos, emphasis: true, label }`;
- a small association panel: `compact`;
- labels above long arcs: an arc spanning most of the window otherwise reaches the top of its track and leaves no room
  for a label above it; `maxArcHeight: 0.6` flattens such arcs to 60% of the track height so their labels fit.

The layout is deterministic: no random ids, genes and intervals are ordered by position (ties by name or id), and
labels are placed by fixed rules.

## Other exports

Scale helpers `linear`, `ticks`, `ldColor`, `packGenes`, `clampRegion`, `zoomRegion`, `formatMb`; geometry helpers
`arcGeometry`, `arcHeightLimit`, `packIntervals`, `markerPath`, `setShapes`, `leadVariants`, `weightScale`, `anchorMid`;
label placement `placeLabels`, `placeArcLabels`, `placePointLabels`.

### Label placement

All labels are placed from estimated text widths (never measured), so the browser and static rendering draw the same
thing, and the result does not depend on the input order.

- **Arc labels** (`placeArcLabels`): above the label's own apex, moving up and then sideways until no other label and
  no arc stroke crosses the box; `top` is the highest allowed top edge of the box (0.3.3: the plot used to pass a
  baseline limit here, which dropped labels that fitted between a capped arc and the top of a low track).
- **Lead-variant labels** (`placePointLabels`): eight positions around the point (upper right first), at growing
  distances; in a dense cloud, the nearest free place in the panel, with a leader line. A label never covers another
  point, another label or a legend box; one that finds no free place at all is still drawn, marked
  `data-label-clear="0"`.
- **Gene rows** (`packGenes(genes, labelBp, gapBp, upperBp, nameInsetBp, { nameAt })`): with `upperBp`, the TSS marks
  and labels drawn above a gene are kept clear of the names in the row above; with `nameAt` (0.3.4) each name is taken
  where it is drawn. A gene cut by the window edge has its name centred on the visible part and kept inside the plot
  area (`keepInside`), and TSS labels are kept inside the same way.

## How it compares with LocusZoom.js

[LocusZoom.js](https://github.com/statgen/locuszoom) is the established tool for these plots and does much more
than this package. locusplot was written because the atlas needed a small component that lives inside a React
page, takes its data from the page and depends on nothing else. The table was checked against the LocusZoom.js
repository and its npm record on 7 December 2026 ([README](https://github.com/statgen/locuszoom/blob/develop/README.md),
[`package.json`](https://github.com/statgen/locuszoom/blob/develop/package.json),
[data layers](https://github.com/statgen/locuszoom/tree/develop/esm/components/data_layer),
[extensions](https://github.com/statgen/locuszoom/tree/develop/esm/ext),
[layouts](https://github.com/statgen/locuszoom/blob/develop/esm/layouts/index.js),
[toolbar widgets](https://github.com/statgen/locuszoom/blob/develop/esm/components/toolbar/widgets.js),
[npm](https://www.npmjs.com/package/locuszoom)).

| | LocusZoom.js 0.14.0 | locusplot 0.4.0 |
|---|---|---|
| Latest release | 0.14.0, 16 March 2022 (npm and GitHub); the repository's last commit is from May 2025 | 0.4.0, on npm (`npm install locusplot`), archived on Zenodo |
| Runtime dependencies | d3 5, `@hapi/topo`, `gwas-credible-sets`, `just-clone`, `tabix-reader` | none (React as a peer dependency) |
| Integration | plugin configured by a layout object; draws into a DOM node | React component configured by props |
| Where data come from | data adapters that fetch from web services (association, LD, genes, recombination, GWAS Catalog) or Tabix files; custom adapters can be written | the host passes arrays; the component makes no requests |
| Association scatter coloured by LD | yes | yes |
| Fine-mapping | extension that computes credible sets from the association statistics and marks their members | draws PIPs and set membership computed elsewhere, as a panel on the same axis; does not compute them |
| Genes | yes; a filtered layout and gnomAD constraint in the tooltip | yes; emphasis, TSS marks, click callback; no filtering |
| Interval tracks | yes (extensions for interval and enrichment tracks) | yes |
| Arcs | yes (chromatin co-accessibility layer) | yes, with labels at the apex |
| Recombination rate | yes | no |
| Several studies stacked; panels moved and removed by the user | yes | no: one association panel |
| PheWAS layout, forest track, aggregation tests, GWAS Catalog annotations | yes | no |
| Changing the LD reference variant or population in the plot | yes ("Make LD Reference", population selector) | no: r² values are given by the host |
| Filter fields and display options in the toolbar | yes | no |
| Save as SVG and PNG | yes | yes; print size in mm, dpi stored in the PNG, embedded fonts, transparent background |
| Rendering without a browser (Node, command line) | not found in the package | yes (`locusplot/static`, `locusplot render`) |
| Keyboard control | none found in the toolbar code | arrow keys, `+`, `-`, `0`; buttons with accessible names |
| TypeScript declarations | none in the package | yes |
| Size | not measured here | 56 kB ES module, 18 kB gzipped (component, 0.4.0); static rendering is a separate entry |

In short: use LocusZoom.js when the plot should fetch and combine data itself, compare studies, or needs any of
the analyses above. locusplot fits a site that already holds the data and wants one dependable figure per locus.

An example from the [MSK 3D Epigenome Atlas](https://3dgenome.hsl.harvard.edu), whose website now pins locusplot
0.3.9 exactly: when its LocusZoom.js plot was replaced by locusplot (then 0.1.0;
[website PR 34](https://github.com/elainefan331/Musculoskeletal_3D_epigenome_browser/pull/34)), the website's
JavaScript bundle shrank from 1,766 kB to 1,364 kB, and the two version `overrides` that LocusZoom.js's
dependencies had needed in the site's `package.json` to clear security advisories could be removed. These figures
belong to that website and its build, not to the package.

## Limits

- One association panel and one fine-mapping panel; no stacked studies, no recombination track.
- Everything is SVG. On a shared workstation under load, 20,000 variants take 0.7–1.4 s to draw first in Chromium
  and 0.8 s in Firefox, and a zoom 0.4–0.6 s; far larger loci would need canvas rendering, which is not implemented.
- Text widths are estimated, not measured (so that layouts are the same everywhere). Fonts much wider than Arial
  can make labels a little longer than the space reserved for them.
- Text is not converted to paths; embed the font instead.
- Touch gestures other than dragging (pinch to zoom) are not implemented.
- WebKit (Safari's engine) has not been tested; see [Tested platforms](#tested-platforms).

## Tested platforms

Building locusplot and running its command-line renderer need Node.js 20 or later (`engines` in `package.json`).
The 96 unit tests (`npm test`) and the command-line renderer were run on Linux (Ubuntu 24.04, x86-64) under
Node.js 20; under Node.js 18 one unit test fails, because it checks the PNG checksum against `zlib.crc32`, which
older Node.js lacks. The browser tests pass in Chromium 130 and Firefox 131 (Playwright 1.48). macOS, Windows and
Safari (WebKit) were not tested: WebKit could not be run on the test machine (its system libraries are missing and
installing them needs administrator rights).

The component uses pointer events, `ResizeObserver`, SVG `paint-order` and, for PNG export, canvas and `Blob` URLs.
These are available in current Chrome, Edge, Firefox and Safari.

## Develop

Node 20 or later.

```bash
npm install
npm test                 # unit tests (scales, geometry, export and print helpers, static rendering)
npm run dev              # demo page with three loci (?figure=1 for the figure panel, ?fontScale=1.5)
npm run build            # dist/locusplot.{js,cjs} (component) and dist/static.{js,cjs} (Node)
npm run dev -- --port 5181 &
npm run test:browser     # needs Playwright; set PLAYWRIGHT_MODULE when it is installed elsewhere, BROWSER=firefox
node test/browser/features.test.mjs   # print export, figure options, static rendering against the browser export
```

The browser tests drive the demo page: every variant, set marker, interval, arc and gene is drawn; colours follow
r²; zoom, pan, keyboard, tooltips, clicks, collapsing; the exported SVG is parsed and its elements counted; PNGs are
decoded and their size and stored resolution checked; arc labels do not overlap; the static rendering in Node of the
same props equals the browser export element by element; 20,000 synthetic variants are timed.

## Data in the demo

`demo/data/` holds three fine-mapped loci fetched from the public API of the MSK 3D Epigenome Atlas with
`scripts/fetch_demo_data.py` (heel bone mineral density at RSPO3 in osteoblasts; appendicular lean mass at IGF1R in
myoblasts and at GDF5 in mesenchymal stem cells; GRCh38): association statistics, credible sets, protein-coding
genes from GENCODE v29 with the TSS of every transcript, candidate elements and element–gene interactions from Hi-C
(each starting at the TSS in contact). Refreshed on 8 December 2026.

## Cite

Please cite the archived release you used; the metadata are in [CITATION.cff](CITATION.cff), from which GitHub shows
"Cite this repository" and Zenodo describes each archived release. All versions: [10.5281/zenodo.24987404](https://doi.org/10.5281/zenodo.24987404)
(resolves to the latest); version 0.3.2: [10.5281/zenodo.24987405](https://doi.org/10.5281/zenodo.24987405). Earlier versions (0.1.0–0.3.1) were
released before the Zenodo archive was set up and have no DOI. The atlas paper: [TBD].

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md).

## Licence

MIT, see [LICENSE](LICENSE).
