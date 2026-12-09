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

/**
 * Height available to arcs in a track. `room` is the track's drawing height in pixels; `maxArcHeight` caps it: a
 * number up to 1 is a fraction of `room`, a larger number is pixels; missing, zero or negative values leave `room`
 * unchanged. Arcs keep growing with their span up to this height and are flattened beyond it, which leaves space
 * above long arcs for labels.
 */
export function arcHeightLimit(room, maxArcHeight) {
    if (maxArcHeight === null || maxArcHeight === undefined || !(maxArcHeight > 0)) return room;
    const cap = maxArcHeight <= 1 ? room * maxArcHeight : maxArcHeight;
    return Math.max(1, Math.min(room, cap));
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
 * Centre for a label of `width` that should be centred on `center` but kept inside [lo, hi] (the plot area): it moves
 * inward at the edges; a label wider than the range is centred on the range (0.3.4).
 */
export const keepInside = (center, width, lo, hi) =>
    (width >= hi - lo ? (lo + hi) / 2 : Math.min(Math.max(center, lo + width / 2), hi - width / 2));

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

/**
 * Place labels next to plotted points (the lead variants of credible sets) so that a label covers no other point, no
 * other label and no obstacle (legend boxes), and stays inside `bounds` { x1, y1, x2, y2 }. `labels` are
 * { x, y, r, width, text? } in pixels: the point's centre, its marker radius and the estimated text width. `points` are
 * all points drawn in the panel as { x, y, r } (the labelled ones included; a label never counts its own point).
 * Candidate positions are tried in a fixed order around the point (upper right, upper left, right, left, above, lower
 * right, lower left, below) at a distance of r + `offset`, then at 2, 3, ... `rings` times that distance; the first
 * clear one is used. If none is clear (a point inside a dense cloud) and `bounds` are finite, the nearest clear place
 * in the bounds is used, searched on a grid of `gridStep` pixels. A label that found no clear position at all stays at
 * the first candidate (labels of lead variants are not left out). Labels are placed from the highest point down (smallest y), ties by x, so the result does not depend
 * on the input order. Returns, in input order, { x, y, anchor, leader, clear }: x, y are the text position for
 * text-anchor `anchor` ("start", "end" or "middle") with y the baseline; `leader` is true when the label is beyond the
 * first ring, so that a thin line can connect it to its point; `clear` is false for a label kept on a collision.
 */
export function placePointLabels(labels, points, {
    fontSize = 11, gap = 2, offset = 3, rings = 6, bounds = { x1: -Infinity, y1: -Infinity, x2: Infinity, y2: Infinity },
    obstacles = [], halo = 1.5, gridStep = 6,
} = {}) {
    // the box covers the font's full height (DejaVu Sans: ascent 0.93 em, descent 0.24 em; Arial is smaller), so that
    // a label clears its neighbours in Firefox as well as in Chromium and in static rendering
    const ascent = fontSize * 0.95 + halo, descent = fontSize * 0.25 + halo;
    // grid of points for fast lookup
    const cell = 24, grid = new Map();
    points.forEach((pt, i) => {
        const k = `${Math.floor(pt.x / cell)},${Math.floor(pt.y / cell)}`;
        if (!grid.has(k)) grid.set(k, []);
        grid.get(k).push(i);
    });
    const near = (b) => {
        const out = [];
        for (let gx = Math.floor((b.x1 - 12) / cell); gx <= Math.floor((b.x2 + 12) / cell); gx += 1) {
            for (let gy = Math.floor((b.y1 - 12) / cell); gy <= Math.floor((b.y2 + 12) / cell); gy += 1) out.push(...(grid.get(`${gx},${gy}`) || []));
        }
        return out;
    };
    const circleHits = (pt, b) => {
        const cx = Math.max(b.x1, Math.min(pt.x, b.x2)), cy = Math.max(b.y1, Math.min(pt.y, b.y2));
        const dx = pt.x - cx, dy = pt.y - cy;
        return dx * dx + dy * dy < (pt.r + 0.5) * (pt.r + 0.5);
    };
    // the eight directions: [dx, dy, anchor]
    const dirs = [[1, -1, "start"], [-1, -1, "end"], [1, 0, "start"], [-1, 0, "end"], [0, -1, "middle"], [1, 1, "start"], [-1, 1, "end"], [0, 1, "middle"]];
    const candidate = (l, [dx, dy, anchor], d) => {
        // text position: horizontally beside the point for start/end, centred for middle; vertically the box is centred
        // on the point's row for dy = 0, above it for dy = -1 and below for dy = 1
        const tx = l.x + dx * d;
        const boxY1 = dy === 0 ? l.y - (ascent + descent) / 2 : dy < 0 ? l.y - d * (dx ? 0.7 : 1) - (ascent + descent) : l.y + d * (dx ? 0.7 : 1);
        const ty = boxY1 + ascent;
        const x1 = anchor === "start" ? tx : anchor === "end" ? tx - l.width : tx - l.width / 2;
        return { x: tx, y: ty, anchor, box: { x1, x2: x1 + l.width, y1: boxY1, y2: boxY1 + ascent + descent } };
    };
    const order = labels.map((l, i) => i).sort((a, b) => labels[a].y - labels[b].y || labels[a].x - labels[b].x || a - b);
    const placed = [];
    const out = new Array(labels.length).fill(null);
    const own = new Map(labels.map((l, i) => [i, points.findIndex((pt) => pt.x === l.x && pt.y === l.y)]));
    for (const i of order) {
        const l = labels[i];
        const clearAt = (c) => {
            const b = c.box;
            if (b.x1 < bounds.x1 || b.x2 > bounds.x2 || b.y1 < bounds.y1 || b.y2 > bounds.y2) return false;
            if (obstacles.some((o) => b.x1 < o.x2 && o.x1 < b.x2 && b.y1 < o.y2 && o.y1 < b.y2)) return false;
            if (placed.some((p) => b.x1 < p.x2 + gap && p.x1 < b.x2 + gap && b.y1 < p.y2 + gap && p.y1 < b.y2 + gap)) return false;
            return !near(b).some((j) => j !== own.get(i) && circleHits(points[j], b)) && !circleHits({ x: l.x, y: l.y, r: l.r + 1 }, b);
        };
        let pos = null, ring = 0;
        for (let k = 1; k <= rings && !pos; k += 1) {
            for (const dir of dirs) {
                const c = candidate(l, dir, k * (l.r + offset));
                if (clearAt(c)) { pos = c; ring = k; break; }
            }
        }
        // in a dense cloud of points (near -log10 P = 0) the rings may all be covered: then the nearest clear place
        // anywhere in the bounds is taken, on a grid of `gridStep` pixels, ordered by distance (ties by y, then x)
        if (!pos && Number.isFinite(bounds.x1) && Number.isFinite(bounds.y1) && Number.isFinite(bounds.x2) && Number.isFinite(bounds.y2)) {
            const h = ascent + descent, cands = [];
            for (let y1 = bounds.y1; y1 + h <= bounds.y2; y1 += gridStep) {
                for (let x1 = bounds.x1; x1 + l.width <= bounds.x2; x1 += gridStep) {
                    const dx = Math.max(x1 - l.x, 0, l.x - (x1 + l.width)), dy = Math.max(y1 - l.y, 0, l.y - (y1 + h));
                    cands.push([dx * dx + dy * dy, y1, x1]);
                }
            }
            cands.sort((a, b) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2]);
            for (const [, y1, x1] of cands) {
                const c = { x: x1, y: y1 + ascent, anchor: "start", box: { x1, x2: x1 + l.width, y1, y2: y1 + h } };
                if (clearAt(c)) { pos = c; ring = rings + 1; break; }
            }
        }
        const clear = !!pos;
        if (!pos) pos = candidate(l, dirs[0], l.r + offset);
        placed.push(pos.box);
        out[i] = { x: pos.x, y: pos.y, anchor: pos.anchor, leader: ring > 1, clear, box: pos.box };
    }
    return out;
}

/**
 * Vertical extent (smallest and largest y) of a half-ellipse arc over the horizontal interval [x1, x2], or null when
 * the arc does not reach that interval. The arc is { cx, rx, ry, base } as drawn by arcGeometry (it rises from `base`).
 */
export function arcSpanOver(arc, x1, x2) {
    const lo = Math.max(x1, arc.cx - arc.rx), hi = Math.min(x2, arc.cx + arc.rx);
    if (lo > hi) return null;
    const yAt = (x) => { const u = (x - arc.cx) / arc.rx; return arc.base - arc.ry * Math.sqrt(Math.max(0, 1 - u * u)); };
    const near = Math.min(Math.max(arc.cx, lo), hi);                       // the highest point of the arc in the interval
    const far = Math.abs(lo - arc.cx) > Math.abs(hi - arc.cx) ? lo : hi;   // the lowest point
    return [yAt(near), yAt(far)];
}

/**
 * Whether the stroke of an arc passes through a box { x1, x2, y1, y2 } (y1 < y2, screen coordinates), allowing
 * `pad` pixels for the stroke width. A box that lies inside the arc, under its curve, does not touch it.
 */
export function arcCrossesBox(arc, box, pad = 1.5) {
    const s = arcSpanOver(arc, box.x1, box.x2);
    if (!s) return false;
    return s[0] <= box.y2 + pad && s[1] >= box.y1 - pad;
}

/**
 * Place arc labels so that they overlap neither one another nor any arc stroke. `labels` are
 * { x, apexY, width, text?, arc? } in pixels: x is the preferred centre (the apex of the label's own arc), apexY the
 * y of that apex, width the estimated text width. `arcs` are all arcs of the track as { cx, rx, ry, base }, including
 * the unlabelled ones. A label's text baseline starts just above its own apex and moves up by `step` until its box is
 * clear; if its box would rise above `top` (the highest allowed top edge of a label box, not a baseline), the same is
 * tried at horizontal shifts of the centre (`shifts`, multiples of the
 * label width, nearest first). A label still without a clear position is left out (fallback "drop", the default) or
 * kept at its first position (fallback "keep"). Labels with the same text whose centres are within `mergePx` are drawn
 * once. Labels are placed from the lowest apex upward, ties by x, so the result does not depend on the input order.
 * Returns, in input order, { x, y, leader } or null; `leader` is true when the label ended more than `leaderAfter`
 * pixels above or beside its apex, so that a thin line can connect them.
 */
export function placeArcLabels(labels, arcs, {
    lineHeight = 11, fontSize = 10, gap = 4, top = -Infinity, mergePx = 6, step, pad = 1.5,
    shifts = [0, -0.6, 0.6, -1.2, 1.2], fallback = "drop", leaderAfter,
} = {}) {
    // the box spans one line height, so that fonts taller than the estimate (e.g. DejaVu Sans in Firefox) still clear
    const ascent = Math.max(fontSize * 0.8, lineHeight * 0.72), descent = Math.max(fontSize * 0.25, lineHeight * 0.28);
    const dy = step ?? Math.max(2, lineHeight / 3);
    const leaderMin = leaderAfter ?? lineHeight;
    const order = labels.map((l, i) => i).sort((a, b) => labels[b].apexY - labels[a].apexY || labels[a].x - labels[b].x || a - b);
    const placed = [];
    const out = new Array(labels.length).fill(null);
    const boxOf = (x, y, w) => ({ x1: x - w / 2, x2: x + w / 2, y1: y - ascent, y2: y + descent });
    const clear = (x, y, w) => {
        const b = boxOf(x, y, w);
        if (placed.some((p) => b.x1 < p.x2 + gap && b.x2 > p.x1 - gap && b.y1 < p.y2 && b.y2 > p.y1)) return false;
        return !arcs.some((a) => arcCrossesBox(a, b, pad));
    };
    for (const i of order) {
        const l = labels[i];
        if (l.text !== undefined && placed.some((p) => p.text === l.text && Math.abs(p.cx - l.x) <= mergePx)) continue;
        const y0 = l.apexY - descent - pad - 1;   // text baseline just above the label's own apex
        let pos = null;
        for (const s of shifts) {
            const x = l.x + s * l.width;
            for (let y = y0; y - ascent >= top; y -= dy) {
                if (clear(x, y, l.width)) { pos = { x, y }; break; }
            }
            if (pos) break;
        }
        if (!pos) {
            if (fallback !== "keep") continue;
            pos = { x: l.x, y: Math.max(y0, top + ascent) };
        }
        const b = boxOf(pos.x, pos.y, l.width);
        placed.push({ ...b, cx: l.x, text: l.text });
        out[i] = { x: pos.x, y: pos.y, leader: l.apexY - b.y2 > leaderMin || Math.abs(pos.x - l.x) > l.width / 2 };
    }
    return out;
}
