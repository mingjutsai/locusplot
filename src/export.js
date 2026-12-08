// Saving the plot as a file. svgDocument and pngSize are pure; the rest needs a browser.

const FONT_FAMILY = "Arial, Helvetica, sans-serif";

const escapeXml = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/**
 * A stand-alone SVG document around already serialised content. Everything the plot draws uses presentation
 * attributes, so the file needs no style sheet; the font family is set on the root with generic fallbacks.
 */
export function svgDocument({ width, height, body, background = "#ffffff", title, fontFamily = FONT_FAMILY }) {
    return [
        `<?xml version="1.0" encoding="UTF-8"?>`,
        `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" font-family="${escapeXml(fontFamily)}" font-size="12">`,
        title ? `<title>${escapeXml(title)}</title>` : "",
        background ? `<rect width="${width}" height="${height}" fill="${escapeXml(background)}"/>` : "",
        body,
        `</svg>`,
    ].filter(Boolean).join("\n");
}

/** Pixel size of a PNG rendered from an SVG of the given size at `scale`. */
export function pngSize(width, height, scale = 2) {
    return { width: Math.round(width * scale), height: Math.round(height * scale) };
}

/**
 * Serialise the plot's <svg> element as a stand-alone document. Elements marked data-export="skip" (hit areas,
 * hover marks, collapse toggles) and inline styles used only on screen are left out.
 */
export function serializeSvg(svg, { background = "#ffffff", title } = {}) {
    const clone = svg.cloneNode(true);
    clone.querySelectorAll('[data-export="skip"]').forEach((e) => e.remove());
    clone.querySelectorAll("[style]").forEach((e) => e.removeAttribute("style"));
    clone.querySelectorAll("[data-hit]").forEach((e) => e.removeAttribute("data-hit"));
    const width = Number(svg.getAttribute("width")), height = Number(svg.getAttribute("height"));
    const body = new XMLSerializer().serializeToString(clone)
        .replace(/^<svg[^>]*>/, "").replace(/<\/svg>\s*$/, "")
        .replace(/ xmlns="http:\/\/www\.w3\.org\/2000\/svg"/g, "");
    return svgDocument({ width, height, body, background, title: title || svg.getAttribute("aria-label") || undefined });
}

/** Render an SVG document to a PNG blob at `scale` times its size. */
export function svgToPngBlob(svgText, width, height, scale = 2) {
    return new Promise((resolve, reject) => {
        const size = pngSize(width, height, scale);
        const url = URL.createObjectURL(new Blob([svgText], { type: "image/svg+xml;charset=utf-8" }));
        const img = new Image();
        img.onload = () => {
            const canvas = document.createElement("canvas");
            canvas.width = size.width; canvas.height = size.height;
            const ctx = canvas.getContext("2d");
            ctx.drawImage(img, 0, 0, size.width, size.height);
            URL.revokeObjectURL(url);
            canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("PNG encoding failed"))), "image/png");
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
