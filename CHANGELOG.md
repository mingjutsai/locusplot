# Changelog

## 0.2.0 (unreleased)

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

## 0.1.0

First version: association, fine-mapping and gene panels; pan, zoom, tooltip, selection.
