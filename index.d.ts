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
    /** transcription start sites to mark */
    tss?: number[];
    [key: string]: unknown;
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
    [key: string]: unknown;
}

interface TrackBase<T> {
    /** stable key for the collapse state; the title is used when omitted */
    id?: string;
    title: string;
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
}

export type Track = IntervalTrack | ArcTrack;

export type GeneEmphasis = true | string | { color?: string; label?: string };

export interface ExportOptions {
    /** background colour; null for a transparent file */
    background?: string | null;
    title?: string;
}

export interface LocusPlotHandle {
    /** the current view as a stand-alone SVG document */
    toSVG(options?: ExportOptions): string;
    /** the current view as a PNG, `scale` times the on-screen size (default 2) */
    toPNG(options?: ExportOptions & { scale?: number }): Promise<Blob>;
    /** save the current view; the name is given without an extension */
    download(format?: "svg" | "png", fileName?: string, options?: ExportOptions & { scale?: number }): Promise<void>;
    getSize(): { width: number; height: number };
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
    renderTooltip?: (variant: Variant) => React.ReactNode;
    className?: string;
    style?: React.CSSProperties;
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
export declare function packGenes<T extends { start: number; end: number }>(genes: T[], labelBp?: (gene: T) => number, gapBp?: number): { genes: Array<T & { row: number }>; rows: number };
export declare function clampRegion(region: [number, number], limits: [number, number], minSpan?: number): [number, number];
export declare function zoomRegion(region: [number, number], factor: number, center?: number): [number, number];

export declare function markerPath(shape: string, x: number, y: number, r: number): string;
export declare function setShapes<T>(ids: T[], shapes?: string[]): Map<T, string>;
export declare function arcGeometry(x1: number, x2: number, baseline: number, maxHeight: number, minHeight?: number): { d: string; rx: number; ry: number; apex: [number, number] };
export declare function anchorMid(anchor: Anchor): number;
export declare function weightScale(weights: Array<number | null | undefined>, domain?: [number, number], fallback?: number): (weight: number | null | undefined) => number;
export declare function packIntervals<T extends { start: number; end: number }>(intervals: T[], gap?: number): { items: Array<T & { row: number }>; rows: number };
export declare function leadVariants(variants: Variant[]): Map<string | number, Variant>;

export declare function svgDocument(options: { width: number; height: number; body: string; background?: string | null; title?: string; fontFamily?: string }): string;
export declare function pngSize(width: number, height: number, scale?: number): { width: number; height: number };
export declare function serializeSvg(svg: SVGSVGElement, options?: ExportOptions): string;
export declare function svgToPngBlob(svgText: string, width: number, height: number, scale?: number): Promise<Blob>;
export declare function downloadBlob(blob: Blob, fileName: string): void;
