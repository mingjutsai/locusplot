// Pure geometry helpers for markers, annotation tracks and arcs. No DOM, so they can be tested alone.

/** Marker shapes given to credible sets, in order; the plain circle is kept for variants outside any set. */
export const SET_SHAPES = ["square", "triangle", "triangleDown", "hexagon", "cross", "star", "pentagon", "diamond"];

const polygon = (x, y, r, n, rot = -Math.PI / 2) => {
    const p = [];
    for (let i = 0; i < n; i += 1) {
        const a = rot + (2 * Math.PI * i) / n;
        p.push(`${(x + r * Math.cos(a)).toFixed(2)},${(y + r * Math.sin(a)).toFixed(2)}`);
    }
    return `M${p.join("L")}Z`;
};

/** SVG path of a marker of the given shape centred on (x, y) with radius r. */
export function markerPath(shape, x, y, r) {
    switch (shape) {
        case "square": { const s = r * 0.9; return `M${x - s},${y - s}H${x + s}V${y + s}H${x - s}Z`; }
        case "triangle": return polygon(x, y, r * 1.2, 3);
        case "triangleDown": return polygon(x, y, r * 1.2, 3, Math.PI / 2);
        case "diamond": return polygon(x, y, r * 1.2, 4);
        case "pentagon": return polygon(x, y, r * 1.1, 5);
        case "hexagon": return polygon(x, y, r * 1.1, 6, 0);
        case "cross": {
            const a = r * 1.1, b = r * 0.4;
            return `M${x - b},${y - a}H${x + b}V${y - b}H${x + a}V${y + b}H${x + b}V${y + a}H${x - b}V${y + b}H${x - a}V${y - b}H${x - b}Z`;
        }
        case "star": {
            const p = [];
            for (let i = 0; i < 10; i += 1) {
                const a = -Math.PI / 2 + (Math.PI * i) / 5, q = i % 2 ? r * 0.55 : r * 1.35;
                p.push(`${(x + q * Math.cos(a)).toFixed(2)},${(y + q * Math.sin(a)).toFixed(2)}`);
            }
            return `M${p.join("L")}Z`;
        }
        default: {   // circle as a path, for legends and exports that want one element type
            return `M${x - r},${y}a${r},${r} 0 1,0 ${2 * r},0a${r},${r} 0 1,0 ${-2 * r},0Z`;
        }
    }
}

/**
 * Shape of each credible set. `ids` are the set ids in display order; sets beyond the number of shapes reuse them.
 * Returns a Map id -> shape.
 */
export function setShapes(ids, shapes = SET_SHAPES) {
    const m = new Map();
    ids.forEach((id, i) => m.set(id, shapes[i % shapes.length]));
    return m;
}

/**
 * Half-ellipse between two x positions, rising from the baseline. The height grows with the horizontal distance
 * and is capped at maxHeight, so short and long arcs can be told apart.
 * Returns { d, rx, ry, apex: [x, y] }.
 */
export function arcGeometry(x1, x2, baseline, maxHeight, minHeight = 5) {
    const a = Math.min(x1, x2), b = Math.max(x1, x2);
    const rx = Math.max(0.5, (b - a) / 2);
    const ry = Math.max(Math.min(minHeight, maxHeight), Math.min(maxHeight, rx * 0.45));
    return {
        d: `M${a.toFixed(2)},${baseline.toFixed(2)}A${rx.toFixed(2)},${ry.toFixed(2)} 0 0 1 ${b.toFixed(2)},${baseline.toFixed(2)}`,
        rx, ry, apex: [(a + b) / 2, baseline - ry],
    };
}

/** Midpoint of an anchor given as a position or as a [start, end] pair. */
export const anchorMid = (a) => (Array.isArray(a) ? (a[0] + a[1]) / 2 : a);

/**
 * Map weights to [0, 1] over their range (or over `domain`); missing weights give `fallback`.
 * Returns a function weight -> number.
 */
export function weightScale(weights, domain, fallback = 0.6) {
    const w = weights.filter((v) => v !== null && v !== undefined && !Number.isNaN(v));
    const lo = domain ? domain[0] : Math.min(...w), hi = domain ? domain[1] : Math.max(...w);
    return (v) => {
        if (v === null || v === undefined || Number.isNaN(v) || !w.length) return fallback;
        if (!(hi > lo)) return 1;
        return Math.max(0, Math.min(1, (v - lo) / (hi - lo)));
    };
}

/**
 * Assign intervals to rows so that intervals on one row do not overlap (first fit, by start).
 * Returns { items: [{...interval, row}], rows }.
 */
export function packIntervals(intervals, gap = 0) {
    const ends = [];
    const items = [];
    // ties are broken by id and label so that the layout does not depend on the input order
    const tie = (x) => String(x.id ?? x.label ?? "");
    for (const it of [...intervals].sort((a, b) => a.start - b.start || a.end - b.end || tie(a).localeCompare(tie(b)))) {
        let r = ends.findIndex((e) => it.start > e + gap);
        if (r === -1) { r = ends.length; ends.push(it.end); } else ends[r] = it.end;
        items.push({ ...it, row: r });
    }
    return { items, rows: ends.length };
}

/** Lead variant of each credible set: highest PIP, ties broken by -log10 P. Returns a Map set id -> variant. */
export function leadVariants(variants) {
    const lead = new Map();
    for (const v of variants) {
        if (v.cs === null || v.cs === undefined) continue;
        const cur = lead.get(v.cs);
        const better = !cur || (v.pip ?? -1) > (cur.pip ?? -1) || ((v.pip ?? -1) === (cur.pip ?? -1) && (v.logP ?? 0) > (cur.logP ?? 0));
        if (better) lead.set(v.cs, v);
    }
    return lead;
}

/**
 * Width of a text in pixels, estimated from its length (no font metrics, so the layout is the same in every browser
 * and in static rendering). The factor fits Arial/Helvetica/Liberation Sans at 0.55 em per character on average.
 */
export const estimateTextWidth = (text, fontSize = 11, perEm = 0.55) => String(text ?? "").length * fontSize * perEm;

/**
 * TSS marks of a gene, given as positions or as { pos, label?, emphasis?, color? }; returns objects sorted by
 * position with duplicates removed (an emphasised entry wins over a plain one at the same position).
 */
export function normalizeTss(tss) {
    const m = new Map();
    for (const t of tss || []) {
        const o = typeof t === "number" ? { pos: t } : { ...t };
        if (!Number.isFinite(o.pos)) continue;
        const cur = m.get(o.pos);
        if (!cur || (o.emphasis && !cur.emphasis)) m.set(o.pos, o);
    }
    return [...m.values()].sort((a, b) => a.pos - b.pos);
}

/**
 * Place labels above arc apexes without overlap. `labels` are { x, y, width, text? } in pixels (x is the centre, y the
 * baseline the label would like). Labels with the same text whose centres are within `mergePx` of each other are
 * drawn once (arcs that share a bin pair share their values). Each label is moved up by `lineHeight` until it
 * overlaps no label already placed (placed from the lowest apex upward, ties by x); a label that would rise above
 * `top` is left out. Returns the y of each label in the input order, or null for labels not drawn.
 */
export function placeLabels(labels, lineHeight = 11, gap = 4, { top = -Infinity, mergePx = 6 } = {}) {
    const order = labels.map((l, i) => i).sort((a, b) => labels[b].y - labels[a].y || labels[a].x - labels[b].x || a - b);
    const placed = [];
    const ys = new Array(labels.length).fill(null);
    for (const i of order) {
        const l = labels[i];
        if (l.text !== undefined && placed.some((p) => p.text === l.text && Math.abs(p.x - l.x) <= mergePx)) continue;
        let y = l.y;
        const clash = (yy) => placed.some((p) => Math.abs(p.y - yy) < lineHeight && Math.abs(p.x - l.x) < (p.width + l.width) / 2 + gap);
        while (clash(y) && y >= top) y -= lineHeight;
        if (y < top) continue;
        placed.push({ x: l.x, y, width: l.width, text: l.text });
        ys[i] = y;
    }
    return ys;
}
