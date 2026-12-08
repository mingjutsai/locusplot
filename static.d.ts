// Static rendering for Node: import from "locusplot/static".
import type { ExportOptions, LocusPlotProps, PrintSize } from "./index";

export type StaticOptions = Pick<ExportOptions, "background" | "title" | "fontFace" | "widthMm" | "widthIn">;

/** Render a plot to a stand-alone SVG document (width defaults to 900 plot pixels). */
export declare function renderSvg(props: LocusPlotProps, options?: StaticOptions): { svg: string; width: number; height: number; size: PrintSize | null };

/** Render a plot to PNG bytes with the optional dependency @resvg/resvg-js; the dpi is written into the file. */
export declare function renderPng(props: LocusPlotProps, options?: StaticOptions & { dpi?: number; fontFiles?: string[]; defaultFontFamily?: string }):
    Promise<{ png: Uint8Array; width: number; height: number; dpi: number }>;

export declare function printSize(options: { widthMm?: number; widthIn?: number; widthPx?: number; dpi?: number }, plotWidth: number, plotHeight: number): PrintSize;
