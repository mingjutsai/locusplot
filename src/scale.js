// Pure helpers: scales, ticks, linkage-disequilibrium colours and gene row packing. No DOM, so they can be tested alone.

export const DEFAULT_LD_BREAKS = [0, 0.2, 0.4, 0.6, 0.8];
export const DEFAULT_LD_COLORS = ["#357ebd", "#46b8da", "#5cb85c", "#eea236", "#d43f3a"];
export const NO_LD_COLOR = "#B8B8B8";
export const REF_COLOR = "#9632b8";

/** Linear map from a domain to a range; returns a function with .invert. */
export function linear([d0, d1], [r0, r1]) {
    const k = d1 === d0 ? 0 : (r1 - r0) / (d1 - d0);
    const f = (x) => r0 + (x - d0) * k;
    f.invert = (y) => (k === 0 ? d0 : d0 + (y - r0) / k);
    return f;
}

/** About `count` round tick values covering [lo, hi] (steps of 1, 2 or 5 times a power of ten). */
export function ticks(lo, hi, count = 6) {
    if (!(hi > lo)) return [lo];
    const raw = (hi - lo) / Math.max(1, count);
    const mag = 10 ** Math.floor(Math.log10(raw));
    const step = [1, 2, 5, 10].map((m) => m * mag).find((s) => s >= raw);
    const out = [];
    for (let v = Math.ceil(lo / step) * step; v <= hi + step * 1e-9; v += step) out.push(Number(v.toPrecision(12)));
    return out;
}

/** Colour of a variant from its r2 to the reference variant. */
export function ldColor(r2, isRef, breaks = DEFAULT_LD_BREAKS, colors = DEFAULT_LD_COLORS) {
    if (isRef) return REF_COLOR;
    if (r2 === null || r2 === undefined || Number.isNaN(r2)) return NO_LD_COLOR;
    let i = 0;
    while (i + 1 < breaks.length && r2 >= breaks[i + 1]) i += 1;
    return colors[i];
}

/** Position label in megabases with a sensible number of decimals for the visible span. */
export function formatMb(pos, span) {
    const d = span >= 2e6 ? 1 : span >= 2e5 ? 2 : span >= 2e4 ? 3 : 4;
    return (pos / 1e6).toFixed(d);
}

/**
 * Assign genes to rows so that genes (with their labels) on one row do not overlap.
 * `width(gene)` gives the label width in base pairs at the current zoom. Returns [{...gene, row}] and the row count.
 */
export function packGenes(genes, labelBp = () => 0, gapBp = 0) {
    const rows = [];
    const out = [];
    for (const g of [...genes].sort((a, b) => a.start - b.start || a.end - b.end || String(a.name).localeCompare(String(b.name)))) {
        const lo = Math.min(g.start, (g.start + g.end) / 2 - labelBp(g) / 2);
        const hi = Math.max(g.end, (g.start + g.end) / 2 + labelBp(g) / 2);
        let r = rows.findIndex((end) => lo > end + gapBp);
        if (r === -1) { r = rows.length; rows.push(hi); } else rows[r] = hi;
        out.push({ ...g, row: r });
    }
    return { genes: out, rows: rows.length };
}

/** Clamp a [start, end] window to [min, max] and to a minimum span, keeping its width where possible. */
export function clampRegion([s, e], [min, max], minSpan = 1000) {
    let span = Math.max(minSpan, Math.min(e - s, max - min));
    let start = Math.max(min, Math.min(s, max - span));
    return [Math.round(start), Math.round(start + span)];
}

/** Zoom a window by `factor` (< 1 zooms in) around `center`. */
export function zoomRegion([s, e], factor, center = (s + e) / 2) {
    return [center - (center - s) * factor, center + (e - center) * factor];
}
