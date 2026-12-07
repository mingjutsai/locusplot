# locusplot

A regional association plot for GWAS loci, as a React component. Association statistics, fine-mapping results,
annotation tracks supplied by the host page and genes are drawn as SVG on one shared axis. The plot can be saved as
SVG or PNG. The package has no runtime dependencies besides React and never fetches data itself.

![Heel bone mineral density at the RSPO3 locus, with credible sets, candidate elements and cis-regulatory interactions in osteoblasts](docs/example.png)

Status: 0.2.0, not yet published to npm. It draws the locus pages of the
[MSK 3D Epigenome Atlas](https://3dgenome.hsl.harvard.edu).

## What it draws

| Panel | Content |
|---|---|
| Association | −log10 P of each variant, coloured by r² to a reference variant; a line at genome-wide significance |
| Fine-mapping | posterior inclusion probability (PIP) of the variants that have one; omitted when none do |
| Credible sets | variants that carry a set id get the marker shape of their set in both panels, with a legend; optional labels on the lead variant of each set |
| Interval tracks | any number of tracks of intervals (candidate elements, chromatin states, credible-set spans), coloured by group, optionally packed into rows |
| Arc tracks | any number of tracks of arcs between two anchors (chromatin interactions, loops), line weight from a number, colour from a group |
| Genes | gene bodies, exons, strand, names, optional transcription start sites; chosen genes can be emphasised; rows are packed so that names do not overlap |

Interaction: drag to pan, ctrl or cmd + wheel to zoom (plain scrolling moves the page), double-click to zoom in,
buttons to zoom and reset, hover for details, click a variant, gene, interval or arc. With the keyboard, when the
plot has focus: arrow keys pan, `+` and `-` zoom, `0` shows the whole locus. Each track can be collapsed.

## Install

```bash
npm install locusplot      # [TBD: not published yet; until then build from this repository]
```

React 18 or later is a peer dependency. The package ships an ES module, a CommonJS build and TypeScript
declarations (`index.d.ts`).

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
| `associationHeight`, `pipHeight` | number | 280, 110 | panel heights in pixels |
| `showPip` | boolean | automatic | force the fine-mapping panel on or off |
| `pointRadius` | number | 3.2 | radius of a variant marker |
| `credibleSets` | `{ id, label? }[]` | from the variants | order and legend text of the credible sets |
| `labelLeadVariants` | boolean | `false` | label the lead variant (highest PIP) of each credible set |
| `highlight` | string or string[] | | variant ids or labels to mark with a ring and a vertical guide through all panels |
| `highlightGenes` | string[] or object | | genes to emphasise: names, or `name -> colour` or `name -> { color, label }` |
| `width` | number | container width | fixed width in pixels; without it the plot follows its container |
| `exportButtons` | boolean | `false` | show "SVG" and "PNG" buttons next to the zoom buttons |
| `fileName` | string | `"locusplot"` | name of the downloaded files, without extension |
| `renderTooltip` | function | built in | returns the tooltip content for a variant |
| `className`, `style` | | | passed to the outer element |

### Variants

```ts
{ pos: number, logP: number, id?: string, label?: string, r2?: number | null, pip?: number | null, ref?: boolean, cs?: string | number }
```

`ref` marks the linkage-disequilibrium reference variant (drawn as a diamond). `cs` is the id of the credible set
the variant belongs to. Variants without `pip` are left out of the fine-mapping panel. Other fields are kept and
passed to `renderTooltip` and `onVariantClick`.

### Genes

```ts
{ name: string, start: number, end: number, strand?: "+" | "-", exons?: [number, number][], tss?: number[] }
```

### Tracks

Both track types take `title`, and optionally `id` (key of the collapse state), `height`, `collapsed`, `color`,
`colors` (colour of each group), `onClick(item)` and `renderTooltip(item)`.

Interval track:

```ts
{ type: "intervals", title, intervals: [{ start, end, label?, group?, color?, opacity? }], pack?: boolean, rowHeight?: number, showLabels?: boolean }
```

With `pack`, overlapping intervals go to separate rows; without it all intervals share one row, which suits
partitions such as chromatin states (give each state a colour through `group` and `colors`).

Arc track:

```ts
{ type: "arcs", title, arcs: [{ from, to, label?, weight?, group?, color? }], weightDomain?: [number, number] }
```

`from` and `to` are positions or `[start, end]` pairs; an arc joins the midpoints. `weight` is mapped to line
opacity and width over the range of the track's weights, or over `weightDomain`. Groups get a legend on the title
row. Arcs are half ellipses whose height grows with their length up to the track height.

## Saving the plot

With `exportButtons` the toolbar offers SVG and PNG downloads. From code, use a ref:

```jsx
const plot = useRef(null);
<LocusPlot ref={plot} /* ... */ />

plot.current.toSVG();                         // string: a stand-alone SVG document of the current view
await plot.current.toPNG({ scale: 3 });       // Blob: PNG, three times the on-screen size (default 2)
await plot.current.download("png", "my_locus", { scale: 2 });
plot.current.getSize();                       // { width, height } in pixels
```

The SVG uses presentation attributes only, sets a font family with generic fallbacks on the root element and has a
white background (`{ background: null }` for a transparent file). It holds every variant, track and gene of the
current view; hover marks, hit areas and the collapse toggles are left out. The PNG is rendered from that SVG in
the browser. Fonts are not embedded: text is drawn with the viewer's Arial, Helvetica or default sans-serif font.

The helpers are exported too: `serializeSvg(svgElement)`, `svgToPngBlob(svgText, width, height, scale)`,
`svgDocument(...)`, `pngSize(...)`, `downloadBlob(blob, fileName)`.

## Other exports

Scale helpers `linear`, `ticks`, `ldColor`, `packGenes`, `clampRegion`, `zoomRegion`, `formatMb`; geometry helpers
`arcGeometry`, `packIntervals`, `markerPath`, `setShapes`, `leadVariants`, `weightScale`, `anchorMid`.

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

| | LocusZoom.js 0.14.0 | locusplot 0.2.0 |
|---|---|---|
| Latest release | 0.14.0, 16 March 2022 (npm and GitHub); the repository's last commit is from May 2025 | 0.2.0, not yet on npm |
| Runtime dependencies | d3 5, `@hapi/topo`, `gwas-credible-sets`, `just-clone`, `tabix-reader` | none (React as a peer dependency) |
| Integration | plugin configured by a layout object; draws into a DOM node | React component configured by props |
| Where data come from | data adapters that fetch from web services (association, LD, genes, recombination, GWAS Catalog) or Tabix files; custom adapters can be written | the host passes arrays; the component makes no requests |
| Association scatter coloured by LD | yes | yes |
| Fine-mapping | extension that computes credible sets from the association statistics and marks their members | draws PIPs and set membership computed elsewhere, as a panel on the same axis; does not compute them |
| Genes | yes; a filtered layout and gnomAD constraint in the tooltip | yes; emphasis, TSS marks, click callback; no filtering |
| Interval tracks | yes (extensions for interval and enrichment tracks) | yes |
| Arcs | yes (chromatin co-accessibility layer) | yes |
| Recombination rate | yes | no |
| Several studies stacked; panels moved and removed by the user | yes | no: one association panel |
| PheWAS layout, forest track, aggregation tests, GWAS Catalog annotations | yes | no |
| Changing the LD reference variant or population in the plot | yes ("Make LD Reference", population selector) | no: r² values are given by the host |
| Filter fields and display options in the toolbar | yes | no |
| Save as SVG and PNG | yes | yes |
| Keyboard control | none found in the toolbar code | arrow keys, `+`, `-`, `0`; buttons with accessible names |
| TypeScript declarations | none in the package | yes |
| Size | not measured here | 34 kB ES module, 11 kB gzipped |

In short: use LocusZoom.js when the plot should fetch and combine data itself, compare studies, or needs any of
the analyses above. locusplot fits a site that already holds the data and wants one dependable figure per locus.

## Limits

- One association panel and one fine-mapping panel; no stacked studies, no recombination track.
- Everything is SVG. The browser test draws 20,000 variants in about 0.7 s on a workstation (first render) and
  re-renders a zoom in about 0.3 s; far larger loci would need canvas rendering, which is not implemented.
- Exported files do not embed fonts.
- Touch gestures other than dragging (pinch to zoom) are not implemented.
- The automated browser test runs in Chromium only.

## Browser support

The component uses pointer events, `ResizeObserver`, SVG `paint-order` and, for PNG export, canvas and `Blob` URLs.
These are available in current Chrome, Edge, Firefox and Safari. Firefox and Safari have not been tested.

## Develop

Node 20 or later.

```bash
npm install
npm test                 # unit tests (scales, geometry, export document)
npm run dev              # demo page with three loci
npm run build            # dist/locusplot.js and dist/locusplot.cjs
npm run dev -- --port 5181 &
npm run test:browser     # needs Playwright; set PLAYWRIGHT_MODULE when it is installed elsewhere
```

The browser test drives the demo page: every variant, set marker, interval, arc and gene is drawn; colours follow
r²; zoom, pan, keyboard, tooltips, clicks, collapsing; the exported SVG is parsed and its elements counted; the PNG
is decoded and its size checked; 20,000 synthetic variants are timed.

## Data in the demo

`demo/data/` holds three fine-mapped loci fetched from the public API of the MSK 3D Epigenome Atlas with
`scripts/fetch_demo_data.py` (heel bone mineral density at RSPO3 in osteoblasts; appendicular lean mass at IGF1R in
myoblasts and at GDF5 in mesenchymal stem cells; GRCh38): association statistics, credible sets, protein-coding
genes from GENCODE v29, candidate elements and element–gene interactions from Hi-C.

## Cite

[TBD: DOI of the archived release and the atlas paper]

## Licence

MIT, see [LICENSE](LICENSE).
