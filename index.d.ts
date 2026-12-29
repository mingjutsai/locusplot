import * as React from "react";

/** One variant of the association panel. */
export interface Variant {
    /** position in base pairs */
    pos: number;
    /** -log10 of the association P value */
    logP: number;
    /** unique id; also matched by `highlight` */
    id?: string;
    /** display name, for example an rsID */
    label?: string;
    /** r² to the reference variant; null or undefined when unknown */
    r2?: number | null;
    /** posterior inclusion probability; variants without one are left out of the fine-mapping panel */
    pip?: number | null;
    /** marks the linkage-disequilibrium reference variant */
    ref?: boolean;
    /** id of the credible set the variant belongs to */
    cs?: string | number | null;
    [key: string]: unknown;
}

export interface Gene {
    name: string;
    start: number;
    end: number;
    strand?: "+" | "-" | string;
    /** [start, end] pairs */
    exons?: Array<[number, number]>;
    /** transcription start sites to mark; objects can emphasise one (e.g. the TSS in contact) and label it */
    tss?: Array<number | TssMark>;
    [key: string]: unknown;
}

export interface TssMark {
    pos: number;
    label?: string;
    /** drawn taller, thicker and in the emphasis colour */
    emphasis?: boolean;
    color?: string;
}

export interface CredibleSet {
    id: string | number;
    /** legend text; "Set <id>" when omitted */
    label?: string;
}

export interface Interval {
    start: number;
    end: number;
    id?: string | number;
    label?: string;
    /** key into the track's `colors` */
    group?: string | number;
    color?: string;
    opacity?: number;
    [key: string]: unknown;
}

/** An anchor is a position or a [start, end] pair; arcs are drawn between anchor midpoints. */
export type Anchor = number | [number, number];

export interface Arc {
    from: Anchor;
    to: Anchor;
    id?: string | number;
    label?: string;
    /** mapped to opacity and line width over the range of the track's arcs (or `weightDomain`) */
    weight?: number | null;
    /** key into the track's `colors`; groups get a legend */
    group?: string | number;
    color?: string;
    /** text drawn at the apex when the track has showLabels (e.g. "22 contacts, 4.35×") */
    text?: string;
    [key: string]: unknown;
}

export interface Marker {
    pos: number;
    id?: string | number;
    label?: string;
    /** one of SET_SHAPES or "circle" (default "square") */
    shape?: string;
    color?: string;
    /** radius in pixels */
    size?: number;
    [key: string]: unknown;
}

interface TrackBase<T> {
    /** stable key for the collapse state; the title is used when omitted */
    id?: string;
    /** shown above the track; may be empty */
    title?: string;
    /** content height in pixels */
    height?: number;
    /** start collapsed */
    collapsed?: boolean;
    color?: string;
    /** colour of each group */
    colors?: Record<string, string>;
    onClick?: (item: T) => void;
    renderTooltip?: (item: T) => React.ReactNode;
}

export interface IntervalTrack extends TrackBase<Interval> {
    type: "intervals";
    intervals: Interval[];
    /** put overlapping intervals on separate rows */
    pack?: boolean;
    /** height of one row when `height` is not given (default 12) */
    rowHeight?: number;
    /** draw interval labels that fit */
    showLabels?: boolean;
}

export interface ArcTrack extends TrackBase<Arc> {
    type: "arcs";
    arcs: Arc[];
    /** [low, high] weights mapped to the faintest and the strongest line */
    weightDomain?: [number, number];
    /** draw each arc's `text` at its apex; labels that do not fit are left out, repeated close labels drawn once */
    showLabels?: boolean;
    /** move labels so that they cross no arc stroke as well as no other label (default true; false: avoid labels only) */
    labelAvoidArcs?: boolean;
    /** a label that finds no clear place: "drop" leaves it out (default), "keep" draws it at its first position */
    labelFallback?: "drop" | "keep";
    /** thin line from a label that was moved away to the apex of its arc (default true) */
    labelLeaders?: boolean;
    /** cap on arc height: up to 1 a fraction of the track's drawing height, above 1 pixels; arcs that would rise
     *  higher are flattened, leaving room for labels above long arcs (default: no cap) */
    maxArcHeight?: number;
    /** always show the legend (groups, or `legendLabel` for a track without groups) */
    legend?: boolean;
    legendLabel?: string;
    /** fixed opacity and line width instead of the weight scale */
    opacity?: number;
    lineWidth?: number;
}

export interface MarkerTrack extends TrackBase<Marker> {
    type: "markers";
    markers: Marker[];
    shape?: string;
    size?: number;
}

export type Track = IntervalTrack | ArcTrack | MarkerTrack;

export type GeneEmphasis = true | string | { color?: string; label?: string };

export interface FontFace {
    family: string;
    /** data URL (or URL) of the font file */
    src: string;
    format?: "truetype" | "opentype" | "woff" | "woff2";
    weight?: string | number;
    style?: string;
}

export interface ExportOptions {
    /** background colour; null for a transparent file */
    background?: string | null;
    title?: string;
    /** embed a font so the file looks the same on every machine */
    fontFace?: FontFace | FontFace[];
    /** print width; the height follows the plot (SVG: width and height in mm, viewBox in plot pixels) */
    widthMm?: number;
    widthIn?: number;
    /** PNG pixel density, written into the file (default 300 when a print width is given) */
    dpi?: number;
    /** PNG pixels per plot pixel when no dpi or print width is given (default 2) */
    scale?: number;
    /** keep the ring of the selected variant (left out by default) */
    includeSelection?: boolean;
}

export interface PrintSize {
    widthMm: number; heightMm: number; widthIn: number; heightIn: number;
    /** PNG pixel size at `dpi` */
    widthPx: number; heightPx: number; dpi: number;
    /** PNG pixels per plot pixel */
    scale: number;
}

export interface LocusPlotHandle {
    /** the current view as a stand-alone SVG document */
    toSVG(options?: ExportOptions): string;
    /** the current view as a PNG */
    toPNG(options?: ExportOptions): Promise<Blob>;
    /** save the current view; the name is given without an extension; options default to the exportOptions prop */
    download(format?: "svg" | "png", fileName?: string, options?: ExportOptions): Promise<void>;
    getSize(): { width: number; height: number };
    printSize(options: { widthMm?: number; widthIn?: number; widthPx?: number; dpi?: number }): PrintSize;
}

export interface LocusPlotProps {
    /** chromosome name, used in the axis label */
    chrom: string;
    /** extent of the locus; panning and zooming stay inside it */
    start: number;
    end: number;
    variants: Variant[];
    genes?: Gene[];
    /** annotation tracks drawn between the fine-mapping and the gene panel, in this order */
    tracks?: Track[];
    /** visible window; pass it with onRegionChange to control the plot */
    region?: [number, number];
    onRegionChange?: (region: [number, number]) => void;
    onVariantClick?: (variant: Variant) => void;
    onGeneClick?: (gene: Gene) => void;
    /** -log10 P of the horizontal line; null to leave it out (default 7.30) */
    significance?: number | null;
    /** genome build for the axis label */
    build?: string;
    ldBreaks?: number[];
    ldColors?: string[];
    /** title of the r² legend, also used in the default tooltip (default "r² to reference"; e.g. "r² to locus lead") (0.3.5) */
    ldLegendTitle?: string;
    /** label of the reference variant (the diamond) in the r² legend (default "reference"; e.g. "locus lead (rs10824766)");
     * the legend widens for a longer label (0.4.0) */
    ldReferenceLabel?: string;
    /** below this width (px) an interactive plot puts its buttons in a row above the plot (0.3.6) and places its
     * legends where they cover no plotted point (0.3.7) (default 600) */
    narrowWidth?: number;
    /** "auto" (default, 0.3.8): at every width the legends take a layout that covers no plotted point, the fixed one
     * whenever it covers none; "fixed": always top-left, side by side (as before 0.3.8, for figures that must not move) */
    legendPlacement?: "auto" | "fixed";
    associationHeight?: number;
    pipHeight?: number;
    /** force the fine-mapping panel on or off */
    showPip?: boolean;
    pointRadius?: number;
    /** order and legend text of the credible sets; sets found in `variants` are added */
    credibleSets?: CredibleSet[];
    /** label the lead variant (highest PIP) of each credible set */
    labelLeadVariants?: boolean;
    /** variant id(s) or label(s) to mark with a ring and a vertical guide */
    highlight?: string | string[];
    /** genes to emphasise: names, or name -> colour or { color, label } */
    highlightGenes?: string[] | Record<string, GeneEmphasis>;
    /** fixed width in pixels; the plot follows its container when omitted */
    width?: number;
    /** show "SVG" and "PNG" buttons next to the zoom buttons */
    exportButtons?: boolean;
    /** file name of the downloads, without extension (default "locusplot") */
    fileName?: string;
    /** options of the SVG and PNG buttons (e.g. { widthMm: 170, dpi: 300 }) */
    exportOptions?: ExportOptions;
    renderTooltip?: (variant: Variant) => React.ReactNode;
    className?: string;
    style?: React.CSSProperties;
    /** false: draw only, without event handlers, hit areas, buttons or inline styles (used by static rendering) */
    interactive?: boolean;
    /** multiplies every font size (e.g. 0.8 for a small figure panel) */
    fontScale?: number;
    /** title above the plot */
    title?: string;
    /** panel letter at the top left, for figure assembly */
    panelLabel?: string;
    /** false: no association panel; the x axis is drawn under the genes (default true) */
    showAssociation?: boolean;
    /** false: no r² and credible-set legends (default true) */
    showLegend?: boolean;
    /** false: no x axis (default true) */
    showAxis?: boolean;
    /** smaller association panel (150 px), no PIP panel unless showPip, at most two rows of genes */
    compact?: boolean;
    /** genes beyond this many rows are left out, with a note "+n more genes not shown" */
    maxGeneRows?: number;
}

export declare const LocusPlot: React.ForwardRefExoticComponent<LocusPlotProps & React.RefAttributes<LocusPlotHandle>>;
export default LocusPlot;

export declare const DEFAULT_LD_BREAKS: number[];
export declare const DEFAULT_LD_COLORS: string[];
export declare const NO_LD_COLOR: string;
export declare const REF_COLOR: string;
export declare const SET_SHAPES: string[];

export interface LinearScale { (value: number): number; invert(value: number): number; }
export declare function linear(domain: [number, number], range: [number, number]): LinearScale;
export declare function ticks(lo: number, hi: number, count?: number): number[];
export declare function ldColor(r2: number | null | undefined, isRef?: boolean, breaks?: number[], colors?: string[]): string;
export declare function formatMb(pos: number, span: number): string;
/** upperBp (0.3.3): intervals in bp drawn above the gene line (TSS marks and labels), kept clear of the row above. */
/** `nameAt` (0.3.4): the interval [start, end] in bp where a gene's name is drawn; without it the name is centred on the gene. */
export declare function packGenes<T extends { start: number; end: number }>(genes: T[], labelBp?: (gene: T) => number, gapBp?: number, upperBp?: ((gene: T) => Array<[number, number]>) | null, nameInsetBp?: number, options?: { nameAt?: ((gene: T) => [number, number]) | null }): { genes: Array<T & { row: number }>; rows: number };
export declare function clampRegion(region: [number, number], limits: [number, number], minSpan?: number): [number, number];
export declare function zoomRegion(region: [number, number], factor: number, center?: number): [number, number];

export declare function markerPath(shape: string, x: number, y: number, r: number): string;
export declare function setShapes<T>(ids: T[], shapes?: string[]): Map<T, string>;
export declare function arcHeightLimit(room: number, maxArcHeight?: number | null): number;
export declare function arcGeometry(x1: number, x2: number, baseline: number, maxHeight: number, minHeight?: number): { d: string; rx: number; ry: number; apex: [number, number] };
export declare function anchorMid(anchor: Anchor): number;
export declare function weightScale(weights: Array<number | null | undefined>, domain?: [number, number], fallback?: number): (weight: number | null | undefined) => number;
export declare function packIntervals<T extends { start: number; end: number }>(intervals: T[], gap?: number): { items: Array<T & { row: number }>; rows: number };
export declare function leadVariants(variants: Variant[]): Map<string | number, Variant>;

export declare function svgDocument(options: { width: number; height: number; body: string; background?: string | null; title?: string; fontFamily?: string; size?: PrintSize; fontFace?: FontFace | FontFace[] }): string;
export declare const FONT_FAMILY: string;
export declare function printSize(options: { widthMm?: number; widthIn?: number; widthPx?: number; dpi?: number }, plotWidth: number, plotHeight: number): PrintSize;
export declare function fontFaceRule(fontFace: FontFace | FontFace[]): string;
export declare function setPngDpi(png: Uint8Array, dpi: number): Uint8Array;
export declare function pngDpi(png: Uint8Array): number | null;
export declare function pngDimensions(png: Uint8Array): { width: number; height: number };
export declare function estimateTextWidth(text: unknown, fontSize?: number, perEm?: number): number;
/** Centre for a label of `width` centred on `center` but kept inside [lo, hi]; wider than the range: centred on it (0.3.4). */
export declare function keepInside(center: number, width: number, lo: number, hi: number): number;
export declare function normalizeTss(tss: Array<number | TssMark> | undefined): TssMark[];
export declare function placeLabels(labels: Array<{ x: number; y: number; width: number; text?: string }>, lineHeight?: number, gap?: number, options?: { top?: number; mergePx?: number }): Array<number | null>;
export interface ArcBox { cx: number; rx: number; ry: number; base: number }
export declare function arcSpanOver(arc: ArcBox, x1: number, x2: number): [number, number] | null;
export declare function arcCrossesBox(arc: ArcBox, box: { x1: number; x2: number; y1: number; y2: number }, pad?: number): boolean;
export declare function placeArcLabels(labels: Array<{ x: number; apexY: number; width: number; text?: string }>, arcs: ArcBox[], options?: {
    lineHeight?: number; fontSize?: number; gap?: number; top?: number; mergePx?: number; step?: number; pad?: number;
    shifts?: number[]; fallback?: "drop" | "keep"; leaderAfter?: number;
}): Array<{ x: number; y: number; leader: boolean } | null>;
/** Labels beside points that cover no other point, label or obstacle (0.3.3). */
export declare function placePointLabels(labels: Array<{ x: number; y: number; r: number; width: number; text?: string }>,
    points: Array<{ x: number; y: number; r: number }>, options?: {
    fontSize?: number; gap?: number; offset?: number; rings?: number; halo?: number; gridStep?: number;
    bounds?: { x1: number; y1: number; x2: number; y2: number }; obstacles?: Array<{ x1: number; y1: number; x2: number; y2: number }>;
}): Array<{ x: number; y: number; anchor: "start" | "end" | "middle"; leader: boolean; clear: boolean; box: { x1: number; x2: number; y1: number; y2: number } }>;
export declare function pngSize(width: number, height: number, scale?: number): { width: number; height: number };
export declare function serializeSvg(svg: SVGSVGElement, options?: ExportOptions): string;
export declare function svgToPngBlob(svgText: string, width: number, height: number, scale?: number, dpi?: number): Promise<Blob>;
export declare function downloadBlob(blob: Blob, fileName: string): void;
