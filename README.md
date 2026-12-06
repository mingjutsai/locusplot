# locusplot

A regional association plot for GWAS loci, as a React component. Association statistics, fine-mapping results and
genes are drawn as SVG on one shared axis. The package has no runtime dependencies besides React.

![Example: appendicular lean mass at the GDF5 locus](docs/example.png)

Status: early (0.1.0), not yet published to npm. It is being written to replace LocusZoom.js in the
[MSK 3D Epigenome Atlas](https://3dgenome.hsl.harvard.edu), where the plot gets its data from the site's own API.

## What it draws

| Panel | Content |
|---|---|
| Association | −log10 P of each variant, coloured by r² to a reference variant; a line at genome-wide significance |
| Fine-mapping | posterior inclusion probability (PIP) of the variants that have one; omitted when none do |
| Genes | gene bodies, exons when given, strand, names; rows are packed so that names do not overlap |

Interaction: drag to pan, ctrl or cmd + wheel to zoom (plain scrolling moves the page), double-click to zoom in,
buttons to zoom and reset, hover for details, click to select a variant.

## Use

```jsx
import { LocusPlot } from "locusplot";

<LocusPlot
  chrom="20" start={34735574} end={36196681} build="GRCh38"
  variants={[{ pos: 35437976, id: "20:35437976:G:A", label: "rs143384", logP: 308.1, r2: 1, pip: 1, ref: true } /* ... */]}
  genes={[{ name: "GDF5", start: 35433347, end: 35454746, strand: "-", exons: [[35433347, 35434913] /* ... */] }]}
  onVariantClick={(v) => console.log(v)}
/>
```

### Props

| Prop | Type | Default | Meaning |
|---|---|---|---|
| `chrom` | string | | chromosome name for the axis label |
| `start`, `end` | number | | extent of the locus; panning and zooming stay inside it |
| `variants` | array | | `{ pos, logP, id?, label?, r2?, pip?, ref? }`; `r2` and `pip` may be `null`; `ref` marks the LD reference variant |
| `genes` | array | `[]` | `{ name, start, end, strand?, exons? }`, `exons` as `[start, end]` pairs |
| `region` | `[number, number]` | whole locus | visible window; pass it with `onRegionChange` to control the plot, for example to keep a genome browser in step |
| `onRegionChange` | function | | called with the new window after a pan or zoom |
| `onVariantClick` | function | | called with the variant that was clicked |
| `significance` | number or null | 7.30 | −log10 P of the horizontal line; `null` to leave it out |
| `build` | string | | genome build for the axis label |
| `ldBreaks`, `ldColors` | arrays | 0, 0.2, 0.4, 0.6, 0.8 and the LocusZoom colours | lower bounds and colours of the r² bins |
| `associationHeight`, `pipHeight` | number | 280, 110 | panel heights in pixels |
| `showPip` | boolean | automatic | force the fine-mapping panel on or off |
| `renderTooltip` | function | built in | returns the tooltip content for a variant |

The component fills the width of its container and follows it when it is resized.

The scale helpers are exported as well: `linear`, `ticks`, `ldColor`, `packGenes`, `clampRegion`, `zoomRegion`,
`formatMb`.

## Develop

Node 20 or later.

```bash
npm install
npm test          # unit tests of the scale helpers
npm run dev       # demo page with two loci
npm run build     # dist/locusplot.js and dist/locusplot.cjs
```

`test/browser/demo.test.mjs` drives the demo page with Playwright (points drawn, colours, zoom, pan, tooltip,
selection, resizing). Start `npm run dev -- --port 5181` first and run it with a Playwright installation.

## Data in the demo

`demo/data/` holds two fine-mapped loci exported from the MSK 3D Epigenome Atlas public API (heel bone mineral
density at RSPO3 and appendicular lean mass at GDF5; GRCh38), with protein-coding genes from GENCODE v29.

## Not there yet

- canvas rendering for loci with far more than ten thousand variants
- export to SVG or PNG from the component
- recombination rate, credible-set highlighting, links to cell-type-specific tracks
- TypeScript declarations

## Licence

MIT
