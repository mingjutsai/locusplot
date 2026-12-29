import React, { forwardRef, useEffect, useId, useImperativeHandle, useMemo, useRef, useState } from "react";
import {
    DEFAULT_LD_BREAKS, DEFAULT_LD_COLORS, NO_LD_COLOR, REF_COLOR,
    clampRegion, formatMb, ldColor, linear, packGenes, ticks, zoomRegion,
} from "./scale.js";
import { anchorMid, arcGeometry, arcHeightLimit, estimateTextWidth, keepInside, leadVariants, markerPath, normalizeTss, packIntervals, placeArcLabels, placeLabels, placePointLabels, setShapes, weightScale } from "./geometry.js";
import { downloadBlob, printSize, serializeSvg, svgToPngBlob } from "./export.js";

// Regional association plot of one GWAS locus, drawn as SVG.
// Panels share the x axis: association (-log10 P coloured by r2 to a reference variant), fine-mapping (PIP),
// annotation tracks supplied by the host (intervals and arcs) and genes.
// Drag to pan, ctrl/cmd + wheel or the buttons to zoom, double-click to zoom in, hover for details, click to select.
// Keyboard (when the plot has focus): arrow keys pan, + and - zoom, 0 shows the whole locus.
// With interactive={false} the same drawing is produced without event handlers, hit areas, buttons or inline styles;
// this is what static rendering (src/static.jsx) uses, so a figure drawn in Node matches the browser export.

const M = { left: 56, right: 18 };
const FONT = "12px Arial, Helvetica, sans-serif";
const AXIS = "#444";
const GRID = "#d2d2d2";
const HIT_PX = 7;
const CHAR_PX = 6.6;
const GENE_COLOR = "#00178c";
const EMPHASIS = "#d43f3a";
const HIGHLIGHT = "#e6550d";
const ARC_COLORS = ["#1f77b4", "#d62728", "#2ca02c", "#9467bd", "#8c564b", "#e377c2", "#7f7f7f"];

const diamond = (x, y, r) => `M${x},${y - r}L${x + r},${y}L${x},${y + r}L${x - r},${y}Z`;
const has = (v) => v !== null && v !== undefined;
const num = (n) => Number(n).toLocaleString("en-US");

const DEFAULT_LD_TITLE = "r² to reference";
const DEFAULT_LD_REFERENCE_LABEL = "reference";
const BUTTON_ROW = 30;   // height of the zoom and export buttons over the top of an interactive plot, with a gap
const defaultTooltip = (v, ldTitle = DEFAULT_LD_TITLE) => (
    <>
        <strong>{v.label || v.id}</strong>
        {v.label && v.id && v.id !== v.label ? <span> ({v.id})</span> : null}
        <br />-log10 P: {has(v.logP) ? Number(v.logP).toPrecision(4) : "NA"}
        <br />{ldTitle}: {has(v.r2) ? Number(v.r2).toFixed(3) : "NA"}
        {has(v.pip) ? <><br />PIP: {Number(v.pip).toPrecision(3)}</> : null}
        {has(v.cs) ? <><br />Credible set: {String(v.cs)}</> : null}
    </>
);
const defaultItemTooltip = (kind, item, chrom) => {
    if (kind === "arc") {
        return (
            <>
                {item.label ? <><strong>{item.label}</strong><br /></> : null}
                chr{chrom}:{num(Math.round(anchorMid(item.from)))} – {num(Math.round(anchorMid(item.to)))}
                {has(item.weight) ? <><br />weight: {Number(item.weight).toPrecision(3)}</> : null}
                {has(item.group) ? <><br />{String(item.group)}</> : null}
            </>
        );
    }
    if (kind === "marker") {
        return <>{item.label ? <><strong>{item.label}</strong><br /></> : null}chr{chrom}:{num(item.pos)}</>;
    }
    if (kind === "gene") {
        return <><strong>{item.name}</strong><br />chr{chrom}:{num(item.start)}–{num(item.end)}{item.strand ? ` (${item.strand})` : ""}</>;
    }
    return (
        <>
            {item.label ? <><strong>{item.label}</strong><br /></> : null}
            chr{chrom}:{num(item.start)}–{num(item.end)}
            {has(item.group) ? <><br />{String(item.group)}</> : null}
        </>
    );
};

/**
 * @param {object} props see README.md and index.d.ts for the full list
 * @param {string} props.chrom chromosome name, used in the axis label
 * @param {number} props.start first base of the locus (limits panning)
 * @param {number} props.end last base of the locus
 * @param {Array} props.variants { pos, logP, id?, label?, r2?, pip?, ref?, cs? }
 * @param {Array} [props.genes] { name, start, end, strand?, exons?, tss? }
 * @param {Array} [props.tracks] annotation tracks: { type: "intervals" | "arcs", title, ... }
 */
const LocusPlot = forwardRef(function LocusPlot({
    chrom, start, end, variants, genes = [], tracks = [],
    region: regionProp, onRegionChange, onVariantClick, onGeneClick,
    significance = -Math.log10(5e-8), build,
    ldBreaks = DEFAULT_LD_BREAKS, ldColors = DEFAULT_LD_COLORS, ldLegendTitle = DEFAULT_LD_TITLE,
    ldReferenceLabel = DEFAULT_LD_REFERENCE_LABEL,
    associationHeight, pipHeight = 110, showPip, pointRadius = 3.2,
    credibleSets, labelLeadVariants = false, highlight, highlightGenes,
    width: widthProp, exportButtons = false, fileName = "locusplot", exportOptions,
    renderTooltip, className, style,
    interactive = true, fontScale = 1, title, panelLabel, showAssociation = true, showLegend = true,
    compact = false, maxGeneRows, showAxis = true, narrowWidth = 600, legendPlacement = "auto",
}, ref) {
    const F = (n) => Number((n * fontScale).toFixed(2));        // every font size goes through F
    const assocH = showAssociation ? (associationHeight ?? (compact ? 150 : 280)) : 0;
    const geneRowLimit = maxGeneRows ?? (compact ? 2 : Infinity);
    const wrap = useRef(null);
    const svgRef = useRef(null);
    const [measured, setMeasured] = useState(900);   // until the container is measured, and in static rendering
    const width = widthProp || measured;
    const [inner, setInner] = useState([start, end]);
    const region = regionProp || inner;
    const [hover, setHover] = useState(null);
    const [selected, setSelected] = useState(null);
    const [dragPx, setDragPx] = useState(0);
    const [collapsed, setCollapsed] = useState({});
    const drag = useRef(null);
    const hits = useRef(new Map());

    useEffect(() => { if (!regionProp) setInner([start, end]); }, [start, end]); // eslint-disable-line react-hooks/exhaustive-deps

    useEffect(() => {
        if (widthProp || !wrap.current || typeof ResizeObserver === "undefined") return undefined;
        const ro = new ResizeObserver((e) => setMeasured(Math.max(320, Math.round(e[0].contentRect.width))));
        ro.observe(wrap.current);
        return () => ro.disconnect();
    }, [widthProp]);

    const setRegion = (r) => {
        const c = clampRegion(r, [start, end]);
        if (!regionProp) setInner(c);
        if (onRegionChange) onRegionChange(c);
    };

    const [rs, re] = region;
    const span = re - rs;
    const x = useMemo(() => linear([rs, re], [M.left, width - M.right]), [rs, re, width]);
    const plotW = width - M.left - M.right;
    const hasPip = showPip ?? (compact ? false : variants.some((v) => has(v.pip)));

    // ---- credible sets
    const setIds = useMemo(() => {
        const seen = [];
        if (credibleSets) for (const c of credibleSets) if (!seen.includes(c.id)) seen.push(c.id);
        for (const v of variants) if (has(v.cs) && !seen.includes(v.cs)) seen.push(v.cs);
        return seen.filter((id) => variants.some((v) => v.cs === id));
    }, [variants, credibleSets]);
    const shapes = useMemo(() => setShapes(setIds), [setIds]);
    const setLabel = (id) => credibleSets?.find((c) => c.id === id)?.label ?? `Set ${id}`;
    const leads = useMemo(() => (labelLeadVariants ? leadVariants(variants) : new Map()), [variants, labelLeadVariants]);
    const highlighted = useMemo(() => new Set(Array.isArray(highlight) ? highlight : has(highlight) ? [highlight] : []), [highlight]);
    const isHighlighted = (v) => highlighted.size > 0 && (highlighted.has(v.id) || highlighted.has(v.label));

    // points a little outside the window are kept so that dragging shows them before the region is committed
    const pad = span * 0.6;
    const visible = useMemo(() => {
        const rank = (v) => (v.ref ? 9 : (has(v.cs) ? 4 : 0) + (has(v.r2) ? 1 + v.r2 : 0));
        return variants.filter((v) => v.pos >= rs - pad && v.pos <= re + pad).sort((a, b) => rank(a) - rank(b));
    }, [variants, rs, re, pad]);

    const inView = visible.filter((v) => v.pos >= rs && v.pos <= re);
    const yMax0 = Math.max(significance ? significance + 1 : 1, ...inView.map((v) => v.logP || 0)) * 1.08;

    // ---- legends of the association panel
    const legendItems = [
        { label: String(ldReferenceLabel), color: REF_COLOR, ref: true },
        ...ldColors.map((c, i) => ({ color: c, label: `${ldBreaks[i].toFixed(1)}–${(ldBreaks[i + 1] ?? 1).toFixed(1)}` })).reverse(),
        { label: "no r²", color: NO_LD_COLOR },
    ];
    const SET_MAX = 8;
    const setRows = setIds.slice(0, SET_MAX);
    const setLegendW = Math.max(96 * fontScale, 30 + Math.max(0, ...setRows.map((id) => String(setLabel(id)).length)) * 6.2 * fontScale);
    // the r² legend widens for a title of its own (e.g. "r² to locus lead") or a reference label of its own (e.g.
    // "locus lead (rs10824766)", 0.4.0; the label starts 22 px into the box); with the default texts it keeps its width
    const legendW = ldLegendTitle === DEFAULT_LD_TITLE && ldReferenceLabel === DEFAULT_LD_REFERENCE_LABEL ? 92 * fontScale
        : Math.max(92 * fontScale,
            ldLegendTitle === DEFAULT_LD_TITLE ? 0 : 14 * fontScale + String(ldLegendTitle).length * CHAR_PX * fontScale,
            ldReferenceLabel === DEFAULT_LD_REFERENCE_LABEL ? 0 : 28 + String(ldReferenceLabel).length * CHAR_PX * fontScale),
        legendRow = 15 * fontScale;
    const ldLegendH = legendItems.length * legendRow + 22 * fontScale;
    const setLegendH = (setRows.length + (setIds.length > SET_MAX ? 1 : 0)) * legendRow + 22 * fontScale;
    // narrow interactive plots (below narrowWidth, e.g. a phone; 0.3.6): the buttons sit in a row above the plot instead
    // of over its top-right corner. 0.3.7: the legends take the layout, among stacked or side by side at the left or the
    // right, that covers no plotted point with the least headroom; if every layout would cover a point, the -log10 P axis
    // is extended just enough that the points pass under the legends. 0.3.8: the same at every width and in static
    // rendering, starting from the fixed layout, which is kept whenever it covers no point; legendPlacement="fixed"
    // keeps the fixed layout always (figures that must not move).
    const narrow = interactive && width < narrowWidth;
    const legendLayout = useMemo(() => {
        const right = width - M.right - 8;
        const sets = showLegend && setIds.length > 0;
        const lay = (ld, st) => ({ ld, st: sets ? st : null });
        const fixed = lay({ x: M.left + 8, y: 8 }, { x: M.left + 16 + legendW, y: 8 });
        if (!showLegend || !showAssociation || legendPlacement === "fixed") return { ...fixed, yMax: yMax0, band: 0 };
        const under = 8 + ldLegendH + 6;
        const canStack = under + setLegendH <= assocH - 4;
        // on an interactive plot wider than narrowWidth the buttons sit over the panel's top-right corner, so a legend at
        // the right starts below them (0.3.9)
        const rightTop = interactive && !narrow ? 8 + BUTTON_ROW : 8;
        const stacked = canStack ? [lay({ x: M.left + 8, y: 8 }, { x: M.left + 8, y: under }),
            ...(rightTop + ldLegendH + 6 + setLegendH <= assocH - 4
                ? [lay({ x: right - Math.max(legendW, setLegendW), y: rightTop }, { x: right - Math.max(legendW, setLegendW), y: rightTop + ldLegendH + 6 })] : [])] : [];
        const others = [lay({ x: right - legendW - (sets ? setLegendW + 8 : 0), y: rightTop }, { x: right - setLegendW, y: rightTop }),
            lay({ x: M.left + 8, y: 8 }, { x: right - setLegendW, y: rightTop })];
        // narrow plots try the stacked layouts first (0.3.7); wider plots (0.3.8) keep the fixed layout whenever it
        // covers no point, so their drawing changes only where the legends used to cover points
        const candidates = narrow ? [...stacked, fixed, ...others] : [fixed, ...others, ...stacked];
        // narrow: the largest marker and two pixels to spare for every point (0.3.7); wider: each point's own marker
        // extent (the reference diamond 1.6 r, a set marker at most 1.35 x 1.35 r, a circle r), the box a browser measures
        const rOf = narrow ? () => pointRadius * 1.6 + 1 : (v) => (v.ref ? pointRadius * 1.6 : has(v.cs) ? pointRadius * 1.35 * 1.35 : pointRadius);
        // wider: 1.5 px, so that a point clears a box in every browser (Firefox measures shapes with half their stroke)
        const gap = narrow ? 2 : 1.5;
        let best = null;
        for (const c of candidates) {
            const boxes = [[c.ld.x, c.ld.y, legendW, ldLegendH], ...(c.st ? [[c.st.x, c.st.y, setLegendW, setLegendH]] : [])];
            // the smallest axis top at which every point under a box lies below it (y offsets from the panel top)
            let need = yMax0;
            for (const v of inView) {
                const px = x(v.pos), r0 = rOf(v);
                for (const [bx, by, bw, bh] of boxes) {
                    if (px + r0 < bx || px - r0 > bx + bw) continue;
                    // the point clears the box when its top, assocH (1 - logP / yMax) - r0 from the panel top, is
                    // below the box (plus the gap); a point at the bottom of the panel cannot be moved down
                    const free = 1 - (by + bh + r0 + gap) / assocH, lp = v.logP || 0;
                    need = Math.max(need, lp <= 0 ? (free >= 0 ? 0 : Infinity) : free > 0 ? lp / free : Infinity);
                }
            }
            if (!best || need < best.yMax - 1e-9) best = { ...c, yMax: need, band: 0 };
            if (need <= yMax0) break;
        }
        // a panel too short for the legends, or one whose axis would have to be raised too far (narrow: to 2.5 times,
        // squeezing the points into 40% of the panel; wider, 0.3.8: by more than a quarter, so that the data keep their
        // scale): the legends go into a band above the panel, side by side when they fit, else stacked
        if (best.yMax > yMax0 * (narrow ? 2.5 : 1.25)) {
            const side = !sets || legendW + 8 + setLegendW <= plotW - 16;
            const band = (side ? Math.max(ldLegendH, sets ? setLegendH : 0) : ldLegendH + 6 + setLegendH) + 10;
            return { ...lay({ x: M.left + 8, y: 4 - band }, side ? { x: M.left + 16 + legendW, y: 4 - band } : { x: M.left + 8, y: 10 + ldLegendH - band }),
                yMax: yMax0, band };
        }
        return best;
    }, [narrow, legendPlacement, showLegend, showAssociation, inView, x, width, assocH, legendW, setLegendW, ldLegendH, setLegendH, setIds.length, pointRadius, yMax0]); // eslint-disable-line react-hooks/exhaustive-deps
    const yMax = Number.isFinite(legendLayout.yMax) ? legendLayout.yMax : yMax0;

    // ---- layout, top to bottom
    const headH = title || panelLabel ? F(16) + 8 : 0;
    const top = { assoc: 12 + headH + legendLayout.band };
    // room for the x axis: ticks (4), tick labels (baseline F(12) below the ticks), the axis title (baseline F(14) further
    // down) and its descenders (F(4) below its baseline, the tail of the comma in "(Mb, GRCh38)"; without the association
    // panel the axis starts 4 px above the bottom of the genes, so there 4 + F(4)). 34 px at fontScale 1 as before; 0.4.0:
    // it grows with fontScale (rounded up to whole pixels), so that larger fonts are neither clipped at the bottom of the
    // SVG (association panel hidden) nor drawn into the panel below; it never shrinks below 34
    const axisGap = showAxis ? Math.max(34, Math.ceil(4 + F(12) + F(14) + F(4))) : 34;
    top.pip = showAssociation ? top.assoc + assocH + axisGap : top.assoc;
    const yA = linear([0, yMax], [top.assoc + assocH, top.assoc]);
    const yP = linear([0, 1], [top.pip + pipHeight, top.pip + 6]);
    const bpPerPx = span / plotW;

    let cursor = (hasPip ? top.pip + pipHeight : showAssociation ? top.assoc + assocH + axisGap : top.assoc) + 6;
    const laid = tracks.map((t, i) => {
        const key = t.id ?? t.title ?? `track${i}`;
        const closed = collapsed[key] ?? !!t.collapsed;
        let items = [], rows = 1, h = 0;
        if (t.type === "arcs") {
            items = (t.arcs || []).filter((a) => Math.max(anchorMid(a.from), anchorMid(a.to)) >= rs - pad && Math.min(anchorMid(a.from), anchorMid(a.to)) <= re + pad);
            h = t.height ?? 70;
        } else if (t.type === "markers") {
            items = (t.markers || []).filter((m) => m.pos >= rs - pad && m.pos <= re + pad);
            h = t.height ?? (items.some((m) => m.label) ? F(11) + 16 : 14);
        } else {
            const vis = (t.intervals || []).filter((it) => it.end >= rs - pad && it.start <= re + pad);
            if (t.pack) { const p = packIntervals(vis, 2 * bpPerPx); items = p.items; rows = Math.max(1, p.rows); }
            else items = vis.map((it) => ({ ...it, row: 0 })).sort((a, b) => a.start - b.start || a.end - b.end);   // drawing order independent of input order
            h = t.height ?? rows * (t.rowHeight ?? 12);
        }
        const titleY = cursor + 12;
        const contentTop = cursor + 18;
        const contentH = closed ? 0 : h;
        cursor = contentTop + contentH + 4;
        return { t, i, key, closed, items, rows, titleY, contentTop, contentH };
    });
    const emphasis = (name) => {
        if (!highlightGenes) return null;
        const e = Array.isArray(highlightGenes) ? (highlightGenes.includes(name) ? true : null) : highlightGenes[name];
        if (!e) return null;
        if (e === true) return { color: EMPHASIS };
        return typeof e === "string" ? { color: e } : { color: e.color || EMPHASIS, label: e.label };
    };

    const hasTss = genes.some((g) => g.tss && g.tss.length);
    const tssLabels = genes.some((g) => (g.tss || []).some((x) => typeof x === "object" && x.label));
    // with TSS labels the rows are 4 px taller, so that a label (drawn above its gene's TSS marks) clears the exons of the
    // gene in the row above (0.3.4)
    const GENE_ROW = (hasTss ? 30 : 24) + (tssLabels ? 4 : 0) + (F(11) - 11);
    const geneTop = cursor + (hasTss ? 24 : 16) + (tssLabels ? F(10) + 2 : 0);

    // TSS marks of a gene and which of their labels are drawn: one line of labels, a label that would overlap one
    // already placed is left out, so a repeated text ("TSS in contact" on several close TSSs) appears once. Used both
    // for drawing and for packing gene rows, so that the packing sees exactly what is drawn.
    const tssWidth = (label) => estimateTextWidth(label, F(10), 0.64);
    // A label is centred on its mark but kept inside the plot area (labelX, in pixels; 0.3.4).
    const plotLo = M.left, plotHi = width - M.right;
    const tssLayout = (g) => {
        const marks = normalizeTss(g.tss);
        const labelX = marks.map((ts) => (ts.label ? keepInside(x(ts.pos), tssWidth(ts.label), plotLo, plotHi) : null));
        const withLabel = marks.map((ts, k) => k).filter((k) => marks[k].label);
        const placed = placeLabels(withLabel.map((k) => ({ x: labelX[k], y: 0, width: tssWidth(marks[k].label), text: marks[k].label })),
            F(10) * 1.5, 6, { top: 0, mergePx: Infinity });
        const drawn = marks.map(() => false); withLabel.forEach((k, i) => { drawn[k] = placed[i] !== null; });
        return { marks, drawn, labelX };
    };
    // Gene names: the text drawn under the gene, its estimated width, and its centre in pixels: centred on the part of
    // the gene inside the window and kept inside the plot area. The packing uses the same position (0.3.4).
    const geneLabel = (g, em) => `${g.strand === "-" ? "← " : ""}${g.name}${g.strand === "+" ? " →" : ""}${em?.label ? ` (${em.label})` : ""}`;
    // per em: italic names with arrows measured up to 0.71 (regular) and 0.74 (bold) of the font size in Chromium and
    // Firefox with DejaVu Sans, the widest fallback font; the estimate errs on the wide side
    const geneLabelWidth = (g, em) => estimateTextWidth(geneLabel(g, em), F(11), em ? 0.76 : 0.72);
    const geneNameX = (g, em) => keepInside((Math.max(x(g.start), plotLo) + Math.min(x(g.end), plotHi)) / 2, geneLabelWidth(g, em), plotLo, plotHi);
    const toBp = (px) => rs + (px - plotLo) * bpPerPx;
    const packed = useMemo(() => {
        const vis = genes.filter((g) => g.end >= rs && g.start <= re);
        // what is drawn above a gene's line (TSS marks and their labels) reaches into the row
        // above, so the packing keeps it clear of the names and bodies of the genes there (0.3.3)
        const upper = (g) => {
            if (!g.tss || !g.tss.length) return [];
            const { marks, drawn, labelX } = tssLayout(g);
            const d = g.strand === "-" ? -1 : 1;   // the mark's flag points along the strand (about 8 px)
            return marks.flatMap((ts, k) => {
                const iv = [d > 0 ? [ts.pos - 2 * bpPerPx, ts.pos + 8 * bpPerPx] : [ts.pos - 8 * bpPerPx, ts.pos + 2 * bpPerPx]];
                if (drawn[k]) { const h = tssWidth(ts.label) / 2; iv.push([toBp(labelX[k] - h), toBp(labelX[k] + h)]); }
                return iv;
            });
        };
        // the name is placed where it is drawn (centre geneNameX), with the width estimate the packing has always used for
        // spacing (6.6 px per character of the name and its emphasis label, padded by 7 px on each side for its own row);
        // the wider estimate above only keeps the text inside the plot
        const nameAt = (g) => {
            const em = emphasis(g.name), c = geneNameX(g, em);
            const h = `${g.name}${em?.label ? ` (${em.label})` : ""}`.length * CHAR_PX * fontScale / 2;
            return [toBp(c - h), toBp(c + h)];
        };
        return packGenes(vis, (g) => (g.name.length * CHAR_PX * fontScale + 14) * bpPerPx, 6 * bpPerPx, upper, 7 * bpPerPx, { nameAt });
    }, [genes, rs, re, bpPerPx, fontScale, width, highlightGenes]); // eslint-disable-line react-hooks/exhaustive-deps
    const shownGenes = packed.genes.filter((g) => g.row < geneRowLimit);
    const hiddenGenes = packed.genes.length - shownGenes.length;
    const geneRows = Math.min(Math.max(1, packed.rows), geneRowLimit);
    const genesBottom = geneTop + geneRows * GENE_ROW + 8;
    const axisTop = showAssociation ? top.assoc + assocH : genesBottom - 4;   // without the association panel the axis goes last
    const height = genesBottom + (!showAssociation && showAxis ? axisGap : 0);

    const color = (v) => ldColor(v.r2, v.ref, ldBreaks, ldColors);
    const key = (v) => v.id || `${v.pos}`;
    // React keys of the points: unique even when variants without an id share a position (several alleles; 0.3.3)
    const pointKeys = useMemo(() => {
        const m = new WeakMap(), seen = new Map();
        for (const v of variants) { const k = key(v), n = seen.get(k) || 0; seen.set(k, n + 1); m.set(v, n ? `${k}~${n}` : k); }
        return m;
    }, [variants]); // eslint-disable-line react-hooks/exhaustive-deps
    const pkey = (v) => pointKeys.get(v) ?? key(v);
    // ---- interaction
    // pointer position in plot (SVG) coordinates; the SVG is not at the top of the wrapper when the buttons sit above it
    const local = (e) => {
        const b = (svgRef.current || wrap.current).getBoundingClientRect();
        return [e.clientX - b.left, e.clientY - b.top];
    };
    const nearest = (px, py) => {
        let best = null, bd = HIT_PX * HIT_PX;
        const panels = showAssociation ? [[top.assoc, top.assoc + assocH, (v) => yA(v.logP || 0), () => true]] : [];
        if (hasPip) panels.push([top.pip, top.pip + pipHeight, (v) => yP(v.pip), (v) => has(v.pip)]);
        for (const [t, b, y, ok] of panels) {
            if (py < t - HIT_PX || py > b + HIT_PX) continue;
            for (const v of inView) {
                if (!ok(v)) continue;
                const dx = x(v.pos) - px, dy = y(v) - py, d = dx * dx + dy * dy;
                if (d <= bd) { bd = d; best = { kind: "variant", v, x: x(v.pos), y: y(v) }; }
            }
        }
        return best;
    };
    // tracks, genes and toggles are found through the element under the pointer
    const hitAt = (e, px, py) => {
        const id = e.target?.closest?.("[data-hit]")?.getAttribute("data-hit");
        const h = id ? hits.current.get(id) : null;
        return h ? { ...h, x: px, y: py } : null;
    };
    const onPointerDown = (e) => {
        if (e.button !== 0) return;
        const [px, py] = local(e);
        drag.current = { px, moved: false, hit: nearest(px, py) || hitAt(e, px, py) };
        e.currentTarget.setPointerCapture?.(e.pointerId);
    };
    const onPointerMove = (e) => {
        const [px, py] = local(e);
        if (drag.current) {
            const d = px - drag.current.px;
            if (Math.abs(d) > 3) drag.current.moved = true;
            // keep the drag inside the locus
            const maxRight = (rs - start) / span * plotW, maxLeft = (end - re) / span * plotW;
            setDragPx(Math.max(-maxLeft, Math.min(maxRight, d)));
            setHover(null);
        } else {
            const h = nearest(px, py) || hitAt(e, px, py);
            setHover(h && h.kind !== "toggle" ? h : h ? { ...h, silent: true } : null);
        }
    };
    const onPointerUp = (e) => {
        const d = drag.current; drag.current = null;
        e.currentTarget.releasePointerCapture?.(e.pointerId);
        if (!d) return;
        if (d.moved) {
            const shift = -dragPx / plotW * span;
            setDragPx(0);
            setRegion([rs + shift, re + shift]);
            return;
        }
        const h = d.hit;
        if (!h) { setSelected(null); return; }
        if (h.kind === "variant") { setSelected(key(h.v)); if (onVariantClick) onVariantClick(h.v); }
        else if (h.kind === "toggle") setCollapsed((c) => ({ ...c, [h.key]: !(c[h.key] ?? h.closed) }));
        else if (h.kind === "gene") { if (onGeneClick) onGeneClick(h.item); }
        else if (h.track?.onClick) h.track.onClick(h.item);
    };
    const onWheel = (e) => {
        if (!(e.ctrlKey || e.metaKey)) return;       // plain scrolling moves the page
        e.preventDefault();
        const [px] = local(e);
        setRegion(zoomRegion(region, e.deltaY > 0 ? 1.25 : 0.8, x.invert(px)));
    };
    useEffect(() => {
        const el = wrap.current;
        if (!el) return undefined;
        el.addEventListener("wheel", onWheel, { passive: false });
        return () => el.removeEventListener("wheel", onWheel);
    });
    const onDoubleClick = (e) => setRegion(zoomRegion(region, 0.5, x.invert(local(e)[0])));
    const onKeyDown = (e) => {
        if (e.target !== wrap.current) return;      // keys typed on a button belong to the button
        const step = span * 0.2;
        if (e.key === "ArrowLeft") setRegion([rs - step, re - step]);
        else if (e.key === "ArrowRight") setRegion([rs + step, re + step]);
        else if (e.key === "+" || e.key === "=") setRegion(zoomRegion(region, 0.5));
        else if (e.key === "-" || e.key === "_") setRegion(zoomRegion(region, 2));
        else if (e.key === "0") setRegion([start, end]);
        else return;
        e.preventDefault();
    };

    // ---- export
    // options: background (null for transparent), title, fontFace (embedded font), widthMm | widthIn (print size),
    // dpi (PNG pixel density, written into the file), scale (PNG pixels per plot pixel when no dpi is given),
    // includeSelection (keep the ring of the selected variant)
    const sizeOf = (o = {}) => (o.widthMm || o.widthIn || o.dpi ? printSize({ widthMm: o.widthMm, widthIn: o.widthIn, dpi: o.dpi || 300 }, width, height) : null);
    const toSVG = (o = {}) => {
        const s = sizeOf(o);
        return serializeSvg(svgRef.current, { ...o, size: o.widthMm || o.widthIn ? s : undefined });
    };
    const toPNG = (o = {}) => {
        const s = sizeOf(o);
        const { widthMm, widthIn, ...rest } = o;                      // the canvas maps plot pixels, so no mm size here
        return svgToPngBlob(serializeSvg(svgRef.current, rest), width, height, s ? s.scale : (o.scale ?? 2), s ? s.dpi : undefined);
    };
    const download = async (format = "svg", name = fileName, o = exportOptions) => {
        if (format === "png") downloadBlob(await toPNG(o), `${name}.png`);
        else downloadBlob(new Blob([toSVG(o)], { type: "image/svg+xml;charset=utf-8" }), `${name}.svg`);
    };
    useImperativeHandle(ref, () => ({ toSVG, toPNG, download, getSize: () => ({ width, height }), printSize: (o) => printSize(o, width, height) }));

    // ---- drawing
    hits.current = new Map();
    const hit = (id, value) => { if (!interactive) return undefined; hits.current.set(id, value); return id; };
    const xt = ticks(rs, re, Math.max(3, Math.floor(plotW / 110)));
    const clip = (id, t, h) => (
        <clipPath id={id}><rect x={M.left} y={t - pointRadius - 2} width={plotW} height={h + 2 * pointRadius + 4} /></clipPath>
    );
    // deterministic ids (no randomness), valid in url(#...)
    const uid = `lp${useId().replace(/[^A-Za-z0-9]/g, "")}`;
    const point = (v, y, r = pointRadius) => {
        if (v.ref) {
            return <path key={pkey(v)} d={diamond(x(v.pos), y, r * 1.6)} fill={color(v)} stroke={has(v.cs) ? "#111" : "#fff"} strokeWidth={has(v.cs) ? 1 : 0.6} />;
        }
        if (has(v.cs)) {
            return <path key={pkey(v)} d={markerPath(shapes.get(v.cs), x(v.pos), y, r * 1.35)} fill={color(v)} stroke="#111" strokeWidth="0.9" data-set={String(v.cs)} />;
        }
        return <circle key={pkey(v)} cx={x(v.pos)} cy={y} r={r} fill={color(v)} fillOpacity="0.9" />;
    };
    const frame = (t, h) => <rect x={M.left} y={t} width={plotW} height={h} fill="none" stroke={GRID} />;
    const yAxis = (scale, values, label, t, h, fmt = (d) => d) => (
        <g fontSize={F(11)} fill={AXIS}>
            {values.map((d) => (
                <g key={d}>
                    <line x1={M.left - 4} x2={M.left} y1={scale(d)} y2={scale(d)} stroke={AXIS} />
                    <text x={M.left - 7} y={scale(d) + 4} textAnchor="end">{fmt(d)}</text>
                </g>
            ))}
            <text transform={`translate(14,${t + h / 2}) rotate(-90)`} textAnchor="middle" fontSize={F(12)}>{label}</text>
        </g>
    );
    const moving = interactive ? { transform: `translate(${dragPx}px,0)` } : undefined;
    const ldLegendX = legendLayout.ld.x, ldLegendY = top.assoc + legendLayout.ld.y;
    const setLegendX = legendLayout.st ? legendLayout.st.x : M.left + 16 + legendW;
    const setLegendY = top.assoc + (legendLayout.st ? legendLayout.st.y : 8);
    const sel = selected && inView.find((v) => key(v) === selected);
    const ring = (v, stroke = "#111", extra = 3.5, exportAs) => v && (
        <g pointerEvents="none" key={`ring${key(v)}${stroke}`} data-export={exportAs}>
            <circle cx={x(v.pos)} cy={yA(v.logP || 0)} r={pointRadius + extra} fill="none" stroke={stroke} strokeWidth="1.6" />
            {hasPip && has(v.pip) ? <circle cx={x(v.pos)} cy={yP(v.pip)} r={pointRadius + extra} fill="none" stroke={stroke} strokeWidth="1.6" /> : null}
        </g>
    );
    const marked = highlighted.size ? inView.filter(isHighlighted) : [];
    // labels of lead variants, placed around their points so that they cover no other point, label or legend (0.3.3)
    const markerR = (v) => (v.ref ? pointRadius * 1.6 : has(v.cs) ? pointRadius * 1.35 * 1.2 : pointRadius);
    const legendBoxes = showLegend ? [
        { x1: ldLegendX, y1: ldLegendY, x2: ldLegendX + legendW, y2: ldLegendY + ldLegendH },
        ...(setIds.length ? [{ x1: setLegendX, y1: setLegendY, x2: setLegendX + setLegendW, y2: setLegendY + setLegendH }] : []),
    ] : [];
    const leadLabels = useMemo(() => {
        if (!showAssociation || !leads.size) return [];
        const inV = visible.filter((v) => v.pos >= rs && v.pos <= re);
        const pts = inV.map((v) => ({ x: x(v.pos), y: yA(v.logP || 0), r: markerR(v) }));
        const ls = [...leads.values()].filter((v) => v.pos >= rs && v.pos <= re)
            .map((v) => ({ v, px: x(v.pos), py: yA(v.logP || 0), r: markerR(v) }));
        const placed = placePointLabels(
            ls.map((l) => ({ x: l.px, y: l.py, r: l.r, width: estimateTextWidth(l.v.label || l.v.id, F(11), 0.62), text: String(l.v.label || l.v.id) })),
            pts, { fontSize: F(11), bounds: { x1: M.left + 2, y1: top.assoc + 2, x2: width - M.right - 2, y2: top.assoc + assocH - 2 }, obstacles: legendBoxes });
        return ls.map((l, k) => ({ ...l, p: placed[k] }));
    }, [visible, leads, rs, re, width, yMax, assocH, fontScale, showAssociation, showLegend, setIds, headH, pointRadius]); // eslint-disable-line react-hooks/exhaustive-deps
    const btn = { font: FONT, minWidth: 24, height: 22, border: "1px solid #bbb", background: "#fff", borderRadius: 3, cursor: "pointer", padding: "0 5px" };

    const drawArcs = (L) => {
        const { t, i, contentTop, contentH, items } = L;
        const base = contentTop + contentH - 1;
        const groups = [...new Set(items.map((a) => a.group).filter(has))];
        const groupColor = (g) => t.colors?.[g] ?? ARC_COLORS[Math.max(0, groups.indexOf(g)) % ARC_COLORS.length];
        const w = weightScale(items.map((a) => a.weight), t.weightDomain);
        const legendX = M.left + estimateTextWidth(t.title, F(11), 0.56) + 18;
        const legendGroups = groups.length > 1 || (t.colors && groups.length) || (t.legend && groups.length) ? groups : [];
        const single = t.legend && !groups.length && t.legendLabel ? [t.legendLabel] : [];
        const strokeOf = (a) => a.color || (has(a.group) ? groupColor(a.group) : t.color || ARC_COLORS[0]);
        // t.maxArcHeight caps the arcs (fraction of the track height up to 1, pixels above 1); long arcs are flattened
        const arcRoom = arcHeightLimit(contentH - 4, t.maxArcHeight);
        const geoms = items.map((a) => arcGeometry(x(anchorMid(a.from)), x(anchorMid(a.to)), base, arcRoom));
        // labels at the apex of each arc (t.showLabels; text from a.text). By default (t.labelAvoidArcs !== false) a label
        // is moved up, and if needed sideways, until it crosses neither another label nor any arc of the track;
        // t.labelFallback = "keep" keeps a label that finds no clear place instead of leaving it out, and a label that
        // ended away from its arc gets a thin leader line (t.labelLeaders !== false).
        const labelled = t.showLabels ? items.map((a, j) => ({ a, j })).filter(({ a, j }) => has(a.text) && geoms[j].apex[0] >= M.left && geoms[j].apex[0] <= width - M.right) : [];
        const lw = (a) => estimateTextWidth(a.text, F(10), 0.64);   // widths and line height allow for fonts wider and taller than Arial
        // labels must stay inside the track's own area (from below the title down to the baseline). placeLabels limits
        // the text baseline, placeArcLabels the top edge of the label box (0.3.3: it was given the baseline limit too,
        // which left out labels that fitted between a capped arc and the top of a low track)
        const lp = t.labelAvoidArcs === false
            ? placeLabels(labelled.map(({ a, j }) => ({ x: geoms[j].apex[0], y: geoms[j].apex[1] - 4, width: lw(a), text: String(a.text) })),
                F(10) * 1.5, 6, { top: L.contentTop + F(10) }).map((y, k) => (y === null ? null : { x: geoms[labelled[k].j].apex[0], y, leader: false }))
            : placeArcLabels(labelled.map(({ a, j }) => ({ x: geoms[j].apex[0], apexY: geoms[j].apex[1], width: lw(a), text: String(a.text) })),
                geoms.map((g) => ({ cx: g.apex[0], rx: g.rx, ry: g.ry, base })),
                { lineHeight: F(10) * 1.5, fontSize: F(10), gap: 6, top: L.contentTop, fallback: t.labelFallback || "drop" });
        const ly = lp.map((v) => (v ? v.y : null));
        let legendCursor = legendX;
        return (
            <>
            {legendGroups.length || single.length ? (
                <g fontSize={F(10)} fill={AXIS} data-layer="arc-legend">
                    {[...legendGroups.map((gname) => [String(gname), groupColor(gname)]), ...single.map((s) => [String(s), t.color || ARC_COLORS[0]])].map(([name, c]) => {
                        const at = legendCursor; legendCursor += 24 + estimateTextWidth(name, F(10)) + 12;
                        return (
                            <g key={name} transform={`translate(${at},${L.titleY})`}>
                                <line x1="0" x2="14" y1="-3.5" y2="-3.5" stroke={c} strokeWidth="2" />
                                <text x="18" y="0">{name}</text>
                            </g>
                        );
                    })}
                </g>
            ) : null}
            <g clipPath={`url(#${uid}t${i})`}>
                <g style={moving} data-layer="arcs" data-track={L.key} fill="none">
                    {items.map((a, j) => {
                        const g = geoms[j];
                        const s = w(a.weight);
                        return (
                            <g key={a.id ?? j}>
                                <path d={g.d} stroke={strokeOf(a)} strokeOpacity={(t.opacity ?? (0.3 + 0.7 * s)).toFixed(2)} strokeWidth={(t.lineWidth ?? (0.8 + 1.4 * s)).toFixed(2)} />
                                {interactive ? (
                                    <path d={g.d} stroke="#000" strokeOpacity="0" strokeWidth="9" pointerEvents="stroke" data-export="skip"
                                        data-hit={hit(`a${i}:${j}`, { kind: "arc", item: a, track: t })} />
                                ) : null}
                            </g>
                        );
                    })}
                </g>
                <line x1={M.left} x2={width - M.right} y1={base + 0.5} y2={base + 0.5} stroke={GRID} />
            </g>
            {ly.some((v) => v !== null) ? (
                <g style={moving} data-layer="arc-labels" fontSize={F(10)} textAnchor="middle" pointerEvents="none">
                    {labelled.map(({ a, j }, k) => (lp[k] === null ? null : (
                        <g key={a.id ?? j}>
                            {lp[k].leader && t.labelLeaders !== false ? (
                                <line x1={geoms[j].apex[0]} y1={geoms[j].apex[1] - 1} x2={lp[k].x} y2={lp[k].y + F(10) * 0.25 + 1}
                                    stroke={strokeOf(a)} strokeWidth="0.6" strokeOpacity="0.8" data-layer="label-leader" />
                            ) : null}
                            <text x={lp[k].x} y={lp[k].y} fill={strokeOf(a)}
                                stroke="#fff" strokeWidth="3" paintOrder="stroke" strokeLinejoin="round">{a.text}</text>
                        </g>
                    )))}
                </g>
            ) : null}
            </>
        );
    };
    const drawMarkers = (L) => {
        const { t, i, contentTop, items } = L;
        const y = contentTop + 6;
        return (
            <g clipPath={`url(#${uid}t${i})`}>
                <g style={moving} data-layer="markers" data-track={L.key}>
                    {items.map((m, j) => (
                        <g key={m.id ?? `${m.pos}:${j}`}>
                            <path d={markerPath(m.shape || t.shape || "square", x(m.pos), y, m.size ?? t.size ?? 4.5)} fill={m.color || t.color || HIGHLIGHT}
                                stroke="#111" strokeWidth="0.8" data-hit={hit(`m${i}:${j}`, { kind: "marker", item: m, track: t })} />
                            {m.label ? <text x={x(m.pos)} y={y + 8 + F(11)} fontSize={F(11)} textAnchor="middle" fill="#111">{m.label}</text> : null}
                        </g>
                    ))}
                </g>
            </g>
        );
    };
    const drawIntervals = (L) => {
        const { t, i, contentTop, contentH, items, rows } = L;
        const rowH = contentH / rows;
        return (
            <g clipPath={`url(#${uid}t${i})`}>
                <g style={moving} data-layer="intervals" data-track={L.key}>
                    {items.map((it, j) => {
                        const a = x(it.start), b = x(it.end), wpx = Math.max(1.2, b - a);
                        const fill = it.color || (has(it.group) ? t.colors?.[it.group] : null) || t.color || "#555";
                        const y = contentTop + it.row * rowH + 1;
                        const showLabel = t.showLabels && it.label && wpx > estimateTextWidth(it.label, F(9.5), 0.59) + 4 && rowH >= 11;
                        return (
                            <g key={it.id ?? `${it.start}:${it.end}:${j}`}>
                                <rect x={a} y={y} width={wpx} height={Math.max(2, rowH - 2)} fill={fill} fillOpacity={it.opacity ?? 0.9}
                                    data-hit={hit(`i${i}:${j}`, { kind: "interval", item: it, track: t })} />
                                {showLabel ? <text x={a + wpx / 2} y={y + rowH / 2 + 2.5} fontSize={F(9.5)} textAnchor="middle" fill="#fff" pointerEvents="none">{it.label}</text> : null}
                            </g>
                        );
                    })}
                </g>
            </g>
        );
    };

    const axisGroup = (
        <g fontSize={F(11)} fill={AXIS} data-layer="x-axis">
            {!showAssociation ? <line x1={M.left} x2={width - M.right} y1={axisTop} y2={axisTop} stroke={AXIS} /> : null}
            {xt.map((d) => (
                <g key={d}>
                    <line x1={x(d)} x2={x(d)} y1={axisTop} y2={axisTop + 4} stroke={AXIS} />
                    <text x={x(d)} y={axisTop + 4 + F(12)} textAnchor="middle">{formatMb(d, span)}</text>
                </g>
            ))}
            <text x={M.left + plotW / 2} y={axisTop + 4 + F(12) + F(14)} textAnchor="middle" fontSize={F(12)}>
                Chromosome {chrom} (Mb{build ? `, ${build}` : ""})
            </text>
        </g>
    );
    const svg = (
        <svg
            ref={svgRef} width={width} height={height} role="img"
            aria-label={`Regional association plot, chromosome ${chrom}, ${num(rs)} to ${num(re)}`}
            style={interactive ? { display: "block", cursor: drag.current ? "grabbing" : hover ? "pointer" : "grab", touchAction: "pan-y" } : undefined}
            onPointerDown={interactive ? onPointerDown : undefined} onPointerMove={interactive ? onPointerMove : undefined}
            onPointerUp={interactive ? onPointerUp : undefined}
            onPointerLeave={interactive ? () => { if (!drag.current) setHover(null); } : undefined}
            onDoubleClick={interactive ? onDoubleClick : undefined}
        >
            <defs>
                {showAssociation ? clip(`${uid}a`, top.assoc, assocH) : null}
                {hasPip ? clip(`${uid}p`, top.pip, pipHeight) : null}
                {laid.map((L) => <clipPath key={L.key} id={`${uid}t${L.i}`}><rect x={M.left} y={L.contentTop - 1} width={plotW} height={L.contentH + 2} /></clipPath>)}
                <clipPath id={`${uid}g`}><rect x={M.left} y={geneTop - 16 - (tssLabels ? F(10) + 2 : 0)} width={plotW} height={genesBottom - geneTop + 16 + (tssLabels ? F(10) + 2 : 0)} /></clipPath>
            </defs>

            {/* title and panel letter, for figure assembly */}
            {panelLabel ? <text x={4} y={8 + F(16)} fontSize={F(16)} fontWeight="bold" fill="#111" data-layer="panel-label">{panelLabel}</text> : null}
            {title ? <text x={M.left} y={8 + F(16) - 2} fontSize={F(13)} fill="#111" data-layer="title">{title}</text> : null}

            {/* guides of highlighted variants, under everything else */}
            {marked.map((v) => (
                <line key={`guide${key(v)}`} data-layer="guide" x1={x(v.pos)} x2={x(v.pos)} y1={top.assoc} y2={genesBottom - 4}
                    stroke={HIGHLIGHT} strokeDasharray="3 3" strokeOpacity="0.8" pointerEvents="none" style={moving} />
            ))}

            {/* association */}
            {showAssociation ? (
                <>
                    {frame(top.assoc, assocH)}
                    {yAxis(yA, ticks(0, yMax, 6), "−log10 P", top.assoc, assocH)}
                    {significance ? <line x1={M.left} x2={width - M.right} y1={yA(significance)} y2={yA(significance)} stroke="#999" strokeDasharray="5 4" /> : null}
                    <g clipPath={`url(#${uid}a)`}><g style={moving} data-layer="association">{visible.map((v) => point(v, yA(v.logP || 0)))}</g></g>
                    {leadLabels.length ? (
                        <g clipPath={`url(#${uid}a)`}>
                            <g style={moving} data-layer="labels" fontSize={F(11)} fill="#111" pointerEvents="none">
                                {leadLabels.map(({ v, px, py, r, p }) => {
                                    // a label moved beyond the first ring of positions gets a thin line to its point
                                    const bx = Math.max(p.box.x1, Math.min(px, p.box.x2)), by = Math.max(p.box.y1, Math.min(py, p.box.y2));
                                    const len = Math.hypot(bx - px, by - py) || 1;
                                    // texts stay direct children of the layer, as in 0.3.2; a leader line is drawn just before its text
                                    return (
                                        <React.Fragment key={pkey(v)}>
                                            {p.leader ? (
                                                <line x1={px + (bx - px) / len * (r + 1)} y1={py + (by - py) / len * (r + 1)} x2={bx} y2={by}
                                                    stroke="#555" strokeWidth="0.7" data-layer="label-leader" />
                                            ) : null}
                                            <text x={p.x} y={p.y} textAnchor={p.anchor} data-label-clear={p.clear ? undefined : "0"}
                                                stroke="#fff" strokeWidth="3" paintOrder="stroke" strokeLinejoin="round">{v.label || v.id}</text>
                                        </React.Fragment>
                                    );
                                })}
                            </g>
                        </g>
                    ) : null}
                    {marked.map((v) => ring(v, HIGHLIGHT, 5))}
                    {interactive ? ring(sel, "#111", 3.5, "selection") : null}
                    {showLegend ? (
                        <g fontSize={F(11)} fill={AXIS} data-layer="legend">
                            <rect x={ldLegendX} y={ldLegendY} width={legendW} height={ldLegendH} fill="#fff" fillOpacity="0.85" stroke={GRID} />
                            <text x={ldLegendX + 6} y={ldLegendY + 14 * fontScale}>{ldLegendTitle}</text>
                            {legendItems.map((l, i) => (
                                <g key={l.label} transform={`translate(${ldLegendX + 12},${ldLegendY + 26 * fontScale + i * legendRow})`}>
                                    {l.ref ? <path d={diamond(0, 0, 5)} fill={l.color} /> : <circle r="4" fill={l.color} />}
                                    <text x="10" y={4 * fontScale}>{l.label}</text>
                                </g>
                            ))}
                        </g>
                    ) : null}
                    {showLegend && setIds.length ? (
                        <g fontSize={F(11)} fill={AXIS} data-layer="set-legend">
                            <rect x={setLegendX} y={setLegendY} width={setLegendW} height={setLegendH} fill="#fff" fillOpacity="0.85" stroke={GRID} />
                            <text x={setLegendX + 6} y={setLegendY + 14 * fontScale}>Credible sets</text>
                            {setRows.map((id, i) => (
                                <g key={String(id)} transform={`translate(${setLegendX + 12},${setLegendY + 26 * fontScale + i * legendRow})`}>
                                    <path d={markerPath(shapes.get(id), 0, 0, 4.2)} fill="#ddd" stroke="#111" strokeWidth="0.9" />
                                    <text x="10" y={4 * fontScale}>{setLabel(id)}</text>
                                </g>
                            ))}
                            {setIds.length > SET_MAX ? <text x={setLegendX + 6} y={setLegendY + 4 + 26 * fontScale + SET_MAX * legendRow}>+{setIds.length - SET_MAX} more</text> : null}
                        </g>
                    ) : null}
                    {/* x axis, drawn under the association panel */}
                    {showAxis ? axisGroup : null}
                </>
            ) : null}

            {/* fine-mapping */}
            {hasPip ? (
                <>
                    {frame(top.pip, pipHeight)}
                    {yAxis(yP, [0, 0.5, 1], "PIP", top.pip, pipHeight, (d) => d.toFixed(1))}
                    <g clipPath={`url(#${uid}p)`}>
                        <g style={moving} data-layer="pip">
                            {visible.filter((v) => has(v.pip)).map((v) => point(v, yP(v.pip)))}
                        </g>
                    </g>
                </>
            ) : null}

            {/* annotation tracks */}
            {laid.map((L) => (
                <g key={L.key} data-layer="track" data-track={L.key}>
                    {L.t.title ? <text x={M.left} y={L.titleY} fontSize={F(11)} fill={AXIS}>{L.t.title}</text> : null}
                    {interactive ? (
                        <text x={M.left - 14} y={L.titleY} fontSize="10" fill={AXIS} data-export="skip" style={{ cursor: "pointer" }}
                            data-hit={hit(`toggle${L.i}`, { kind: "toggle", key: L.key, closed: L.closed })}>
                            <title>{L.closed ? "Show this track" : "Hide this track"}</title>{L.closed ? "▸" : "▾"}
                        </text>
                    ) : null}
                    {L.closed ? null : L.t.type === "arcs" ? drawArcs(L) : L.t.type === "markers" ? drawMarkers(L) : drawIntervals(L)}
                </g>
            ))}

            {/* genes */}
            <g clipPath={`url(#${uid}g)`}>
                <g style={moving} data-layer="genes">
                    {shownGenes.map((g, gi) => {
                        const y = geneTop + g.row * GENE_ROW;
                        const a = Math.max(x(g.start), M.left - 2000), b = Math.min(x(g.end), width + 2000);
                        const em = emphasis(g.name);
                        const stroke = em?.color || GENE_COLOR;
                        const dir = g.strand === "-" ? -1 : g.strand === "+" ? 1 : 0;
                        const chevrons = [];
                        if (dir && b - a > 50) for (let cx = a + 20; cx < b - 10; cx += 40) chevrons.push(cx);
                        const label = geneLabel(g, em);
                        return (
                            <g key={`${g.name}:${g.start}`} data-gene={g.name} data-emphasis={em ? "1" : undefined}>
                                <line x1={a} x2={b} y1={y} y2={y} stroke={stroke} strokeWidth={em ? 2.4 : 1.5} />
                                {chevrons.map((cx) => (
                                    <path key={cx} d={`M${cx - 3 * dir},${y - 3}L${cx},${y}L${cx - 3 * dir},${y + 3}`} fill="none" stroke={stroke} strokeWidth="1" />
                                ))}
                                {(g.exons || [[g.start, g.end]]).map(([s, e], i) => (
                                    <rect key={i} x={x(s)} y={y - 4} width={Math.max(1, x(e) - x(s))} height="8" fill={stroke} fillOpacity={g.exons ? 1 : 0.25} />
                                ))}
                                {(() => {
                                    const { marks, drawn, labelX } = tssLayout(g);
                                    const ty = marks.map((ts, k) => (drawn[k] ? y - 19 : null));
                                    return marks.map((ts, k) => {
                                        const d = dir || 1, c = ts.color || (ts.emphasis ? EMPHASIS : stroke), lw = ts.emphasis ? 2 : 1, hgt = ts.emphasis ? 15 : 12;
                                        return (
                                            <g key={ts.pos} data-layer="tss" data-emphasis={ts.emphasis ? "1" : undefined}>
                                                <path d={`M${x(ts.pos)},${y - 4}V${y - hgt}h${5 * d}m${-2.5 * d},-2.5l${2.5 * d},2.5l${-2.5 * d},2.5`} fill="none" stroke={c} strokeWidth={lw} />
                                                {ts.label && ty[k] !== null ? <text x={labelX[k]} y={ty[k]} fontSize={F(10)} textAnchor="middle" fill={c}>{ts.label}</text> : null}
                                            </g>
                                        );
                                    });
                                })()}
                                <text x={geneNameX(g, em)} y={y + 5 + F(11)} textAnchor="middle" fontSize={F(11)} fontStyle="italic"
                                    fontWeight={em ? "bold" : "normal"} fill={em ? em.color : "#222"} data-gene-name="1">
                                    {label}
                                </text>
                                {interactive ? (
                                    <rect x={a} y={y - 8} width={Math.max(4, b - a)} height={26} fill="#000" fillOpacity="0" data-export="skip"
                                        data-hit={hit(`g${gi}`, { kind: "gene", item: g })} />
                                ) : null}
                            </g>
                        );
                    })}
                </g>
            </g>
            {hiddenGenes > 0 ? (
                <text x={width - M.right} y={genesBottom - 2} fontSize={F(10)} textAnchor="end" fill={AXIS} data-layer="genes-hidden">
                    +{hiddenGenes} more gene{hiddenGenes > 1 ? "s" : ""} not shown
                </text>
            ) : null}
            {!showAssociation && showAxis ? axisGroup : null}
            {interactive && hover && hover.kind === "variant" ? <circle cx={hover.x} cy={hover.y} r={pointRadius + 2.5} fill="none" stroke="#111" pointerEvents="none" data-export="skip" /> : null}
        </svg>
    );

    if (!interactive) return svg;     // static rendering: the drawing only
    // distance from the top of the wrapper to the SVG (the button row above it on narrow plots), for the tooltip
    const svgOffset = () => (narrow && svgRef.current && wrap.current
        ? svgRef.current.getBoundingClientRect().top - wrap.current.getBoundingClientRect().top : 0);
    return (
        <div
            ref={wrap} className={className} tabIndex={0} role="group" onKeyDown={onKeyDown}
            aria-label={`Regional association plot of chromosome ${chrom}. Arrow keys pan, plus and minus zoom, zero shows the whole locus.`}
            style={{ position: "relative", width: widthProp ? width : "100%", font: FONT, userSelect: "none", ...style }}
        >
            <div data-controls={narrow ? "above" : "over"} style={narrow
                ? { display: "flex", justifyContent: "flex-end", flexWrap: "wrap", gap: 3, padding: `0 ${M.right}px 4px 0` }
                : { position: "absolute", right: M.right + 4, top: (showAssociation ? top.assoc : 12 + headH) + 4, display: "flex", gap: 3, zIndex: 2 }}>
                <button type="button" style={btn} title="Zoom out" aria-label="Zoom out" onClick={() => setRegion(zoomRegion(region, 2))}>−</button>
                <button type="button" style={btn} title="Zoom in" aria-label="Zoom in" onClick={() => setRegion(zoomRegion(region, 0.5))}>+</button>
                <button type="button" style={btn} title="Show the whole locus" aria-label="Show the whole locus" onClick={() => setRegion([start, end])}>reset</button>
                {exportButtons ? (
                    <>
                        <button type="button" style={btn} title="Save the plot as an SVG file" aria-label="Save as SVG" onClick={() => download("svg")}>SVG</button>
                        <button type="button" style={btn} title="Save the plot as a PNG file" aria-label="Save as PNG" onClick={() => download("png")}>PNG</button>
                    </>
                ) : null}
            </div>
            {svg}
            {hover && !hover.silent ? (
                <div
                    role="tooltip"
                    style={{
                        position: "absolute", left: Math.max(0, Math.min(hover.x + 12, width - 190)), top: hover.y + 12 + svgOffset(), zIndex: 3, pointerEvents: "none",
                        background: "#fff", border: "1px solid #999", borderRadius: 4, padding: "5px 8px", boxShadow: "0 1px 4px rgba(0,0,0,0.2)",
                        fontSize: 12, lineHeight: 1.35, maxWidth: 260, userSelect: "text",
                    }}
                >
                    {hover.kind === "variant"
                        ? (renderTooltip ? renderTooltip(hover.v) : defaultTooltip(hover.v, ldLegendTitle))
                        : (hover.track?.renderTooltip ? hover.track.renderTooltip(hover.item) : defaultItemTooltip(hover.kind, hover.item, chrom))}
                </div>
            ) : null}
        </div>
    );
});

export default LocusPlot;
