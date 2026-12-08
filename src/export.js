// Saving the plot as a file. svgDocument, printSize, pngSize, setPngDpi and fontFaceRule are pure; the rest needs a
// browser. The same document builder is used by the browser export and by static rendering (src/static.jsx).

export const FONT_FAMILY = "Arial, Helvetica, sans-serif";
const MM_PER_IN = 25.4;

export const escapeXml = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/**
 * Physical size of an export. Give one of widthMm, widthIn or widthPx (CSS pixels); the height follows the plot's
 * aspect ratio. dpi sets the pixel density of a PNG. Returns
 * { widthMm, heightMm, widthIn, heightIn, widthPx, heightPx, dpi, scale } where widthPx/heightPx are the PNG pixel
 * dimensions at `dpi` and `scale` is PNG pixels per plot pixel.
 */
export function printSize({ widthMm, widthIn, widthPx, dpi = 300 } = {}, plotWidth, plotHeight) {
    let wIn;
    if (widthMm) wIn = widthMm / MM_PER_IN;
    else if (widthIn) wIn = widthIn;
    else wIn = (widthPx || plotWidth) / 96;                  // CSS pixels are 1/96 inch
    const hIn = wIn * plotHeight / plotWidth;
    const widthPxOut = Math.round(wIn * dpi), heightPxOut = Math.round(hIn * dpi);
    return {
        widthIn: wIn, heightIn: hIn, widthMm: wIn * MM_PER_IN, heightMm: hIn * MM_PER_IN,
        widthPx: widthPxOut, heightPx: heightPxOut, dpi, scale: widthPxOut / plotWidth,
    };
}

/**
 * CSS @font-face rule for a font given as a data URL or a URL. `fontFace` is { family, src, format?, weight?,
 * style? }; several faces (e.g. regular and italic) can be given as an array.
 */
export function fontFaceRule(fontFace) {
    const faces = Array.isArray(fontFace) ? fontFace : [fontFace];
    return faces.filter(Boolean).map((f) => {
        const head = f.src.slice(0, 40);
        const fmt = f.format || (/woff2/.test(head) ? "woff2" : /woff/.test(head) ? "woff" : /otf|opentype/.test(head) ? "opentype" : "truetype");
        return `@font-face{font-family:'${f.family}';src:url(${f.src}) format('${fmt}');font-weight:${f.weight || "normal"};font-style:${f.style || "normal"}}`;
    }).join("");
}

/**
 * A stand-alone SVG document around already serialised content. Everything the plot draws uses presentation
 * attributes, so the file needs no style sheet; the font family is set on the root with generic fallbacks.
 * - background: a colour, or null/"" for a transparent document;
 * - size: output of printSize (width and height in mm are written to the root, the viewBox keeps plot pixels);
 * - fontFace: embeds a font (see fontFaceRule) and puts its family first, so the file looks the same everywhere.
 */
export function svgDocument({ width, height, body, background = "#ffffff", title, fontFamily = FONT_FAMILY, size, fontFace }) {
    const faces = fontFace ? (Array.isArray(fontFace) ? fontFace : [fontFace]) : [];
    const family = faces.length ? `'${faces[0].family}', ${fontFamily}` : fontFamily;
    const w = size ? `${size.widthMm.toFixed(2)}mm` : width, h = size ? `${size.heightMm.toFixed(2)}mm` : height;
    return [
        `<?xml version="1.0" encoding="UTF-8"?>`,
        `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${w}" height="${h}" viewBox="0 0 ${width} ${height}" font-family="${escapeXml(family)}" font-size="12">`,
        title ? `<title>${escapeXml(title)}</title>` : "",
        faces.length ? `<defs><style>${fontFaceRule(faces)}</style></defs>` : "",
        background ? `<rect width="${width}" height="${height}" fill="${escapeXml(background)}"/>` : "",
        body,
        `</svg>`,
    ].filter(Boolean).join("\n");
}

/** Pixel size of a PNG rendered from an SVG of the given size at `scale`. */
export function pngSize(width, height, scale = 2) {
    return { width: Math.round(width * scale), height: Math.round(height * scale) };
}

// ---- PNG resolution metadata (pHYs chunk), so that a 300-dpi file opens at its print size

let CRC_TABLE = null;
function crc32(bytes) {
    if (!CRC_TABLE) {
        CRC_TABLE = new Uint32Array(256);
        for (let n = 0; n < 256; n += 1) {
            let c = n;
            for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
            CRC_TABLE[n] = c >>> 0;
        }
    }
    let c = 0xffffffff;
    for (let i = 0; i < bytes.length; i += 1) c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
}

/**
 * Write the resolution into a PNG (bytes as a Uint8Array): an existing pHYs chunk is replaced, otherwise one is
 * inserted after IHDR. Returns a new Uint8Array. Pure, works in browsers and Node.
 */
export function setPngDpi(png, dpi) {
    const sig = [137, 80, 78, 71, 13, 10, 26, 10];
    if (!sig.every((b, i) => png[i] === b)) throw new Error("not a PNG file");
    const ppm = Math.round(dpi / 0.0254);
    const chunk = new Uint8Array(21);
    const dv = new DataView(chunk.buffer);
    dv.setUint32(0, 9); chunk.set([112, 72, 89, 115], 4);              // length, "pHYs"
    dv.setUint32(8, ppm); dv.setUint32(12, ppm); chunk[16] = 1;       // pixels per metre, unit = metre
    dv.setUint32(17, crc32(chunk.subarray(4, 17)));
    const parts = [png.subarray(0, 8)];
    let off = 8, inserted = false;
    const view = new DataView(png.buffer, png.byteOffset, png.byteLength);
    while (off < png.length) {
        const len = view.getUint32(off);
        const type = String.fromCharCode(...png.subarray(off + 4, off + 8));
        const end = off + 12 + len;
        if (type !== "pHYs") parts.push(png.subarray(off, end));
        if (type === "IHDR" && !inserted) { parts.push(chunk); inserted = true; }
        off = end;
    }
    const out = new Uint8Array(parts.reduce((s, p) => s + p.length, 0));
    let o = 0;
    for (const p of parts) { out.set(p, o); o += p.length; }
    return out;
}

/** Resolution stored in a PNG's pHYs chunk, in dots per inch (null when absent). */
export function pngDpi(png) {
    const view = new DataView(png.buffer, png.byteOffset, png.byteLength);
    let off = 8;
    while (off < png.length) {
        const len = view.getUint32(off);
        if (String.fromCharCode(...png.subarray(off + 4, off + 8)) === "pHYs") {
            return png[off + 16] === 1 ? Math.round(view.getUint32(off + 8) * 0.0254) : null;
        }
        off += 12 + len;
    }
    return null;
}

/** Width and height of a PNG from its IHDR chunk. */
export function pngDimensions(png) {
    const view = new DataView(png.buffer, png.byteOffset, png.byteLength);
    return { width: view.getUint32(16), height: view.getUint32(20) };
}

// ---- browser only

/**
 * Serialise the plot's <svg> element as a stand-alone document. Elements marked data-export="skip" (hit areas,
 * hover marks, collapse toggles) and inline styles used only on screen are left out; the ring of the selected
 * variant is left out unless includeSelection is true.
 */
export function serializeSvg(svg, { background = "#ffffff", title, size, fontFace, includeSelection = false } = {}) {
    const clone = svg.cloneNode(true);
    clone.querySelectorAll('[data-export="skip"]').forEach((e) => e.remove());
    if (!includeSelection) clone.querySelectorAll('[data-export="selection"]').forEach((e) => e.remove());
    clone.querySelectorAll("[style]").forEach((e) => e.removeAttribute("style"));
    clone.querySelectorAll("[data-hit]").forEach((e) => e.removeAttribute("data-hit"));
    const width = Number(svg.getAttribute("width")), height = Number(svg.getAttribute("height"));
    const body = new XMLSerializer().serializeToString(clone)
        .replace(/^<svg[^>]*>/, "").replace(/<\/svg>\s*$/, "")
        .replace(/ xmlns="http:\/\/www\.w3\.org\/2000\/svg"/g, "");
    return svgDocument({ width, height, body, background, title: title || svg.getAttribute("aria-label") || undefined, size, fontFace });
}

/**
 * Render an SVG document to a PNG blob at `scale` times its size. With `dpi`, the resolution is written into the
 * file. The document should be sized in plot pixels (no mm size), so that the canvas maps it exactly.
 */
export function svgToPngBlob(svgText, width, height, scale = 2, dpi) {
    return new Promise((resolve, reject) => {
        const size = pngSize(width, height, scale);
        const url = URL.createObjectURL(new Blob([svgText], { type: "image/svg+xml;charset=utf-8" }));
        const img = new Image(size.width, size.height);
        img.onload = () => {
            const canvas = document.createElement("canvas");
            canvas.width = size.width; canvas.height = size.height;
            const ctx = canvas.getContext("2d");
            ctx.drawImage(img, 0, 0, size.width, size.height);
            URL.revokeObjectURL(url);
            canvas.toBlob(async (b) => {
                if (!b) { reject(new Error("PNG encoding failed")); return; }
                if (!dpi) { resolve(b); return; }
                const bytes = setPngDpi(new Uint8Array(await b.arrayBuffer()), dpi);
                resolve(new Blob([bytes], { type: "image/png" }));
            }, "image/png");
        };
        img.onerror = () => { URL.revokeObjectURL(url); reject(new Error("The SVG could not be rendered")); };
        img.src = url;
    });
}

/** Offer a blob to the user as a download. */
export function downloadBlob(blob, fileName) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url; a.download = fileName;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
}
