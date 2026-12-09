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
 * `labelBp(gene)` gives the width of the gene's name in base pairs at the current zoom, with any padding wanted between
 * neighbours on one row (`nameInsetBp` of it on each side); the name is centred under the gene. `upperBp(gene)`
 * (optional) gives what is drawn above the gene's line, as [start, end] intervals in base pairs: TSS marks and their
 * labels. That band reaches up into the row above, to the height of the gene names there (not of
 * the gene bodies), so a gene is not put in a row whose upper band would overlap the name of a gene in the row above,
 * nor in a row where its own name would overlap the upper band of a gene in the row below (0.3.3). Without `upperBp`
 * the packing is the same as before. Genes are taken by start (ties by end and name), each in the first row that fits.
 * Returns [{...gene, row}] and the row count.
 */
export function packGenes(genes, labelBp = () => 0, gapBp = 0, upperBp = null, nameInsetBp = 0, { nameAt = null } = {}) {
    const rows = [];   // per row: end of the last gene (with its name and upper band), the names and the upper bands
    const out = [];
    // across rows the drawn extents are compared as they are: the padding that `labelBp` adds around a name for spacing
    // on its own row (`nameInsetBp` on each side) and the gap do not apply
    const hit = (list, iv) => list.some((b) => iv[0] < b[1] && b[0] < iv[1]);
    for (const g of [...genes].sort((a, b) => a.start - b.start || a.end - b.end || String(a.name).localeCompare(String(b.name)))) {
        // `nameAt(g)` gives the interval where the name is actually drawn (for a gene cut by the window edge the name
        // is centred on the visible part and kept inside the plot; 0.3.4); without it the name is centred on the gene
        let name, nameDrawn;
        if (nameAt) {
            nameDrawn = nameAt(g);
            name = [nameDrawn[0] - nameInsetBp, nameDrawn[1] + nameInsetBp];
        } else {
            const mid = (g.start + g.end) / 2;
            name = [mid - labelBp(g) / 2, mid + labelBp(g) / 2];
            nameDrawn = [name[0] + nameInsetBp, name[1] - nameInsetBp];
        }
        const upper = upperBp ? (upperBp(g) || []).filter((iv) => iv && iv[1] >= iv[0]) : [];
        const lo = Math.min(g.start, name[0], ...upper.map((iv) => iv[0])), hi = Math.max(g.end, name[1], ...upper.map((iv) => iv[1]));
        const fits = (r) => {
            const row = rows[r];
            if (row && !(lo > row.end + gapBp)) return false;
            if (upper.length && r > 0 && rows[r - 1] && upper.some((iv) => hit(rows[r - 1].names, iv))) return false;
            if (rows[r + 1] && hit(rows[r + 1].upper, nameDrawn)) return false;
            return true;
        };
        let r = 0;
        while (!fits(r)) r += 1;
        while (rows.length <= r) rows.push(null);
        if (!rows[r]) rows[r] = { end: -Infinity, names: [], upper: [] };
        rows[r].end = hi; rows[r].names.push(nameDrawn); rows[r].upper.push(...upper);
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
