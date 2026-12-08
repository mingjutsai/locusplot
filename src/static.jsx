// Static rendering: the plot drawn from data in Node (or any JavaScript runtime) without a browser, for figures.
// The same component draws it with interactive={false}, so a static SVG matches the browser export of the same props.
// Text is laid out from estimated widths (see estimateTextWidth), never measured, so the result is deterministic.
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import LocusPlot from "./LocusPlot.jsx";
import { printSize, setPngDpi, svgDocument } from "./export.js";

/**
 * Render a plot to a stand-alone SVG document. `props` are the component's props (a `width` is required; it
 * defaults to 900); `options` are those of the browser export: background, title, fontFace, widthMm | widthIn.
 * Returns { svg, width, height, size } where width/height are plot pixels and size the print size (or null).
 */
export function renderSvg(props, options = {}) {
    const width = props.width || 900;
    const markup = renderToStaticMarkup(<LocusPlot {...props} width={width} interactive={false} />);
    const m = markup.match(/^<svg([^>]*)>([\s\S]*)<\/svg>$/);
    if (!m) throw new Error("unexpected markup from the component");
    const height = Number(m[1].match(/\sheight="([\d.]+)"/)[1]);
    const size = options.widthMm || options.widthIn ? printSize(options, width, height) : null;
    const title = options.title ?? (m[1].match(/aria-label="([^"]*)"/) || [])[1]?.replace(/&amp;/g, "&");
    const svg = svgDocument({ width, height, body: m[2], background: options.background === undefined ? "#ffffff" : options.background,
        title, fontFace: options.fontFace, size: size || undefined });
    return { svg, width, height, size };
}

/**
 * Render a plot to PNG bytes (Uint8Array). Needs the optional dependency @resvg/resvg-js. Pixel size from
 * widthMm | widthIn and dpi (default 300 dpi at the plot's own width in CSS pixels); the dpi is written into the file.
 * `fontFiles` are font files resvg may use (an embedded fontFace is not read by resvg; give its file here) and
 * `defaultFontFamily` the family to use for the plot's Arial/Helvetica/sans-serif text. Without them, system fonts are
 * used and the result depends on the machine; give a font file for reproducible PNGs.
 */
export async function renderPng(props, options = {}) {
    let Resvg;
    try { ({ Resvg } = await import("@resvg/resvg-js")); } catch {
        throw new Error("PNG output needs the optional dependency @resvg/resvg-js (npm install @resvg/resvg-js)");
    }
    const { widthMm, widthIn, dpi = 300, fontFiles = [], defaultFontFamily, ...rest } = options;
    const { svg, width, height } = renderSvg(props, rest);
    const size = printSize({ widthMm, widthIn, dpi }, width, height);
    const r = new Resvg(svg, {
        fitTo: { mode: "width", value: size.widthPx },
        // the plot asks for Arial, Helvetica, sans-serif: with a font file, that family stands in for all of them
        font: defaultFontFamily
            ? { fontFiles, loadSystemFonts: fontFiles.length === 0, defaultFontFamily, sansSerifFamily: defaultFontFamily }
            : { fontFiles, loadSystemFonts: fontFiles.length === 0 },
        background: rest.background === null ? undefined : (rest.background || "#ffffff"),
    });
    const png = new Uint8Array(r.render().asPng());
    return { png: setPngDpi(png, dpi), width: size.widthPx, height: size.heightPx, dpi };
}

export { printSize };
