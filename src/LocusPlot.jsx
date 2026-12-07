import React, { forwardRef, useEffect, useImperativeHandle, useMemo, useRef, useState } from "react";
import {
    DEFAULT_LD_BREAKS, DEFAULT_LD_COLORS, NO_LD_COLOR, REF_COLOR,
    clampRegion, formatMb, ldColor, linear, packGenes, ticks, zoomRegion,
} from "./scale.js";
import { anchorMid, arcGeometry, leadVariants, markerPath, packIntervals, setShapes, weightScale } from "./geometry.js";
import { downloadBlob, serializeSvg, svgToPngBlob } from "./export.js";

// Regional association plot of one GWAS locus, drawn as SVG.
// Panels share the x axis: association (-log10 P coloured by r2 to a reference variant), fine-mapping (PIP),
// annotation tracks supplied by the host (intervals and arcs) and genes.
// Drag to pan, ctrl/cmd + wheel or the buttons to zoom, double-click to zoom in, hover for details, click to select.
// Keyboard (when the plot has focus): arrow keys pan, + and - zoom, 0 shows the whole locus.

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

const defaultTooltip = (v) => (
    <>
        <strong>{v.label || v.id}</strong>
        {v.label && v.id && v.id !== v.label ? <span> ({v.id})</span> : null}
        <br />-log10 P: {has(v.logP) ? Number(v.logP).toPrecision(4) : "NA"}
        <br />r² to reference: {has(v.r2) ? Number(v.r2).toFixed(3) : "NA"}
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
    ldBreaks = DEFAULT_LD_BREAKS, ldColors = DEFAULT_LD_COLORS,
    associationHeight = 280, pipHeight = 110, showPip, pointRadius = 3.2,
    credibleSets, labelLeadVariants = false, highlight, highlightGenes,
    width: widthProp, exportButtons = false, fileName = "locusplot",
    renderTooltip = defaultTooltip, className, style,
}, ref) {
    const wrap = useRef(null);
    const svgRef = useRef(null);
    const [measured, setMeasured] = useState(900);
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
    const hasPip = showPip ?? variants.some((v) => has(v.pip));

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
    const yMax = Math.max(significance ? significance + 1 : 1, ...inView.map((v) => v.logP || 0)) * 1.08;

    // ---- layout, top to bottom
    const top = { assoc: 12, pip: 12 + associationHeight + 34 };
    const yA = linear([0, yMax], [top.assoc + associationHeight, top.assoc]);
    const yP = linear([0, 1], [top.pip + pipHeight, top.pip + 6]);
    const bpPerPx = span / plotW;

    let cursor = (hasPip ? top.pip + pipHeight : top.assoc + associationHeight + 34) + 6;
    const laid = tracks.map((t, i) => {
        const key = t.id ?? t.title ?? `track${i}`;
        const closed = collapsed[key] ?? !!t.collapsed;
        let items = [], rows = 1, h = 0;
        if (t.type === "arcs") {
            items = (t.arcs || []).filter((a) => Math.max(anchorMid(a.from), anchorMid(a.to)) >= rs - pad && Math.min(anchorMid(a.from), anchorMid(a.to)) <= re + pad);
            h = t.height ?? 70;
        } else {
            const vis = (t.intervals || []).filter((it) => it.end >= rs - pad && it.start <= re + pad);
            if (t.pack) { const p = packIntervals(vis, 2 * bpPerPx); items = p.items; rows = Math.max(1, p.rows); } else items = vis.map((it) => ({ ...it, row: 0 }));
            h = t.height ?? rows * (t.rowHeight ?? 12);
        }
        const titleY = cursor + 12;
        const contentTop = cursor + 18;
        const contentH = closed ? 0 : h;
        cursor = contentTop + contentH + 4;
        return { t, i, key, closed, items, rows, titleY, contentTop, contentH };
    });
    const hasTss = genes.some((g) => g.tss && g.tss.length);
    const GENE_ROW = hasTss ? 30 : 24;
    const geneTop = cursor + (hasTss ? 24 : 16);

    const packed = useMemo(() => {
        const vis = genes.filter((g) => g.end >= rs && g.start <= re);
        return packGenes(vis, (g) => (g.name.length * CHAR_PX + 14) * bpPerPx, 6 * bpPerPx);
    }, [genes, rs, re, bpPerPx]);
    const height = geneTop + Math.max(1, packed.rows) * GENE_ROW + 8;

    const color = (v) => ldColor(v.r2, v.ref, ldBreaks, ldColors);
    const key = (v) => v.id || `${v.pos}`;
    const emphasis = (name) => {
        if (!highlightGenes) return null;
        const e = Array.isArray(highlightGenes) ? (highlightGenes.includes(name) ? true : null) : highlightGenes[name];
        if (!e) return null;
        if (e === true) return { color: EMPHASIS };
        return typeof e === "string" ? { color: e } : { color: e.color || EMPHASIS, label: e.label };
    };

    // ---- interaction
    const local = (e) => {
        const b = wrap.current.getBoundingClientRect();
        return [e.clientX - b.left, e.clientY - b.top];
    };
    const nearest = (px, py) => {
        let best = null, bd = HIT_PX * HIT_PX;
        const panels = [[top.assoc, top.assoc + associationHeight, (v) => yA(v.logP || 0), () => true]];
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
    const toSVG = (opts) => serializeSvg(svgRef.current, opts);
    const toPNG = ({ scale = 2, ...opts } = {}) => svgToPngBlob(toSVG(opts), width, height, scale);
    const download = async (format = "svg", name = fileName, opts) => {
        if (format === "png") downloadBlob(await toPNG(opts), `${name}.png`);
        else downloadBlob(new Blob([toSVG(opts)], { type: "image/svg+xml;charset=utf-8" }), `${name}.svg`);
    };
    useImperativeHandle(ref, () => ({ toSVG, toPNG, download, getSize: () => ({ width, height }) }));

    // ---- drawing
    hits.current = new Map();
    const hit = (id, value) => { hits.current.set(id, value); return id; };
    const xt = ticks(rs, re, Math.max(3, Math.floor(plotW / 110)));
    const clip = (id, t, h) => (
        <clipPath id={id}><rect x={M.left} y={t - pointRadius - 2} width={plotW} height={h + 2 * pointRadius + 4} /></clipPath>
    );
    const uid = useMemo(() => `lp${Math.random().toString(36).slice(2, 8)}`, []);
    const point = (v, y, r = pointRadius) => {
        if (v.ref) {
            return <path key={key(v)} d={diamond(x(v.pos), y, r * 1.6)} fill={color(v)} stroke={has(v.cs) ? "#111" : "#fff"} strokeWidth={has(v.cs) ? 1 : 0.6} />;
        }
        if (has(v.cs)) {
            return <path key={key(v)} d={markerPath(shapes.get(v.cs), x(v.pos), y, r * 1.35)} fill={color(v)} stroke="#111" strokeWidth="0.9" data-set={String(v.cs)} />;
        }
        return <circle key={key(v)} cx={x(v.pos)} cy={y} r={r} fill={color(v)} fillOpacity="0.9" />;
    };
    const frame = (t, h) => <rect x={M.left} y={t} width={plotW} height={h} fill="none" stroke={GRID} />;
    const yAxis = (scale, values, label, t, h, fmt = (d) => d) => (
        <g fontSize="11" fill={AXIS}>
            {values.map((d) => (
                <g key={d}>
                    <line x1={M.left - 4} x2={M.left} y1={scale(d)} y2={scale(d)} stroke={AXIS} />
                    <text x={M.left - 7} y={scale(d) + 4} textAnchor="end">{fmt(d)}</text>
                </g>
            ))}
            <text transform={`translate(14,${t + h / 2}) rotate(-90)`} textAnchor="middle" fontSize="12">{label}</text>
        </g>
    );
    const moving = { transform: `translate(${dragPx}px,0)` };
    const legendItems = [
        { label: "reference", color: REF_COLOR, ref: true },
        ...ldColors.map((c, i) => ({ color: c, label: `${ldBreaks[i].toFixed(1)}–${(ldBreaks[i + 1] ?? 1).toFixed(1)}` })).reverse(),
        { label: "no r²", color: NO_LD_COLOR },
    ];
    const SET_MAX = 8;
    const setRows = setIds.slice(0, SET_MAX);
    const setLegendW = Math.max(96, 30 + Math.max(0, ...setRows.map((id) => String(setLabel(id)).length)) * 6.2);
    const sel = selected && inView.find((v) => key(v) === selected);
    const ring = (v, stroke = "#111", extra = 3.5) => v && (
        <g pointerEvents="none" key={`ring${key(v)}${stroke}`}>
            <circle cx={x(v.pos)} cy={yA(v.logP || 0)} r={pointRadius + extra} fill="none" stroke={stroke} strokeWidth="1.6" />
            {hasPip && has(v.pip) ? <circle cx={x(v.pos)} cy={yP(v.pip)} r={pointRadius + extra} fill="none" stroke={stroke} strokeWidth="1.6" /> : null}
        </g>
    );
    const marked = highlighted.size ? inView.filter(isHighlighted) : [];
    const btn = { font: FONT, minWidth: 24, height: 22, border: "1px solid #bbb", background: "#fff", borderRadius: 3, cursor: "pointer", padding: "0 5px" };

    const drawArcs = (L) => {
        const { t, i, contentTop, contentH, items } = L;
        const base = contentTop + contentH - 1;
        const groups = [...new Set(items.map((a) => a.group).filter(has))];
        const groupColor = (g) => t.colors?.[g] ?? ARC_COLORS[Math.max(0, groups.indexOf(g)) % ARC_COLORS.length];
        const w = weightScale(items.map((a) => a.weight), t.weightDomain);
        const legendX = M.left + String(t.title || "").length * 6.1 + 18;
        return (
            <>
            {groups.length > 1 || (t.colors && groups.length) ? (
                <g fontSize="10" fill={AXIS} data-layer="arc-legend">
                    {groups.map((gname, k) => (
                        <g key={String(gname)} transform={`translate(${legendX + k * 118},${L.titleY})`}>
                            <line x1="0" x2="14" y1="-3.5" y2="-3.5" stroke={groupColor(gname)} strokeWidth="2" />
                            <text x="18" y="0">{String(gname)}</text>
                        </g>
                    ))}
                </g>
            ) : null}
            <g clipPath={`url(#${uid}t${i})`}>
                <g style={moving} data-layer="arcs" data-track={L.key} fill="none">
                    {items.map((a, j) => {
                        const g = arcGeometry(x(anchorMid(a.from)), x(anchorMid(a.to)), base, contentH - 4);
                        const s = w(a.weight);
                        const stroke = a.color || (has(a.group) ? groupColor(a.group) : t.color || ARC_COLORS[0]);
                        return (
                            <g key={a.id ?? j}>
                                <path d={g.d} stroke={stroke} strokeOpacity={(0.3 + 0.7 * s).toFixed(2)} strokeWidth={(0.8 + 1.4 * s).toFixed(2)} />
                                <path d={g.d} stroke="#000" strokeOpacity="0" strokeWidth="9" pointerEvents="stroke" data-export="skip"
                                    data-hit={hit(`a${i}:${j}`, { kind: "arc", item: a, track: t })} />
                            </g>
                        );
                    })}
                </g>
                <line x1={M.left} x2={width - M.right} y1={base + 0.5} y2={base + 0.5} stroke={GRID} />
            </g>
            </>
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
                        const showLabel = t.showLabels && it.label && wpx > String(it.label).length * 5.6 + 4 && rowH >= 11;
                        return (
                            <g key={it.id ?? `${it.start}:${it.end}:${j}`}>
                                <rect x={a} y={y} width={wpx} height={Math.max(2, rowH - 2)} fill={fill} fillOpacity={it.opacity ?? 0.9}
                                    data-hit={hit(`i${i}:${j}`, { kind: "interval", item: it, track: t })} />
                                {showLabel ? <text x={a + wpx / 2} y={y + rowH / 2 + 2.5} fontSize="9.5" textAnchor="middle" fill="#fff" pointerEvents="none">{it.label}</text> : null}
                            </g>
                        );
                    })}
                </g>
            </g>
        );
    };

    return (
        <div
            ref={wrap} className={className} tabIndex={0} role="group" onKeyDown={onKeyDown}
            aria-label={`Regional association plot of chromosome ${chrom}. Arrow keys pan, plus and minus zoom, zero shows the whole locus.`}
            style={{ position: "relative", width: widthProp ? width : "100%", font: FONT, userSelect: "none", ...style }}
        >
            <div style={{ position: "absolute", right: M.right + 4, top: top.assoc + 4, display: "flex", gap: 3, zIndex: 2 }}>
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
            <svg
                ref={svgRef} width={width} height={height} role="img"
                aria-label={`Regional association plot, chromosome ${chrom}, ${num(rs)} to ${num(re)}`}
                style={{ display: "block", cursor: drag.current ? "grabbing" : hover ? "pointer" : "grab", touchAction: "pan-y" }}
                onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp}
                onPointerLeave={() => { if (!drag.current) setHover(null); }} onDoubleClick={onDoubleClick}
            >
                <defs>
                    {clip(`${uid}a`, top.assoc, associationHeight)}
                    {clip(`${uid}p`, top.pip, pipHeight)}
                    {laid.map((L) => <clipPath key={L.key} id={`${uid}t${L.i}`}><rect x={M.left} y={L.contentTop - 1} width={plotW} height={L.contentH + 2} /></clipPath>)}
                    <clipPath id={`${uid}g`}><rect x={M.left} y={geneTop - 16} width={plotW} height={height - geneTop + 16} /></clipPath>
                </defs>

                {/* guides of highlighted variants, under everything else */}
                {marked.map((v) => (
                    <line key={`guide${key(v)}`} data-layer="guide" x1={x(v.pos)} x2={x(v.pos)} y1={top.assoc} y2={height - 4}
                        stroke={HIGHLIGHT} strokeDasharray="3 3" strokeOpacity="0.8" pointerEvents="none" style={moving} />
                ))}

                {/* association */}
                {frame(top.assoc, associationHeight)}
                {yAxis(yA, ticks(0, yMax, 6), "−log10 P", top.assoc, associationHeight)}
                {significance ? <line x1={M.left} x2={width - M.right} y1={yA(significance)} y2={yA(significance)} stroke="#999" strokeDasharray="5 4" /> : null}
                <g clipPath={`url(#${uid}a)`}><g style={moving} data-layer="association">{visible.map((v) => point(v, yA(v.logP || 0)))}</g></g>
                {leads.size ? (
                    <g clipPath={`url(#${uid}a)`}>
                        <g style={moving} data-layer="labels" fontSize="11" fill="#111" pointerEvents="none">
                            {[...leads.values()].filter((v) => v.pos >= rs - pad && v.pos <= re + pad).map((v) => {
                                const px = x(v.pos), right = px < width - M.right - 90;
                                return (
                                    <text key={key(v)} x={px + (right ? 8 : -8)} y={Math.max(top.assoc + 11, yA(v.logP || 0) - 6)} textAnchor={right ? "start" : "end"}
                                        stroke="#fff" strokeWidth="3" paintOrder="stroke" strokeLinejoin="round">{v.label || v.id}</text>
                                );
                            })}
                        </g>
                    </g>
                ) : null}
                {marked.map((v) => ring(v, HIGHLIGHT, 5))}
                {ring(sel)}
                <g fontSize="11" fill={AXIS} data-layer="legend">
                    <rect x={M.left + 8} y={top.assoc + 8} width="92" height={legendItems.length * 15 + 22} fill="#fff" fillOpacity="0.85" stroke={GRID} />
                    <text x={M.left + 14} y={top.assoc + 22} fontSize="11">r² to reference</text>
                    {legendItems.map((l, i) => (
                        <g key={l.label} transform={`translate(${M.left + 20},${top.assoc + 34 + i * 15})`}>
                            {l.ref ? <path d={diamond(0, 0, 5)} fill={l.color} /> : <circle r="4" fill={l.color} />}
                            <text x="10" y="4">{l.label}</text>
                        </g>
                    ))}
                </g>
                {setIds.length ? (
                    <g fontSize="11" fill={AXIS} data-layer="set-legend">
                        <rect x={M.left + 108} y={top.assoc + 8} width={setLegendW} height={(setRows.length + (setIds.length > SET_MAX ? 1 : 0)) * 15 + 22} fill="#fff" fillOpacity="0.85" stroke={GRID} />
                        <text x={M.left + 114} y={top.assoc + 22} fontSize="11">Credible sets</text>
                        {setRows.map((id, i) => (
                            <g key={String(id)} transform={`translate(${M.left + 120},${top.assoc + 34 + i * 15})`}>
                                <path d={markerPath(shapes.get(id), 0, 0, 4.2)} fill="#ddd" stroke="#111" strokeWidth="0.9" />
                                <text x="10" y="4">{setLabel(id)}</text>
                            </g>
                        ))}
                        {setIds.length > SET_MAX ? <text x={M.left + 114} y={top.assoc + 38 + SET_MAX * 15}>+{setIds.length - SET_MAX} more</text> : null}
                    </g>
                ) : null}

                {/* x axis, drawn under the association panel */}
                <g fontSize="11" fill={AXIS}>
                    {xt.map((d) => (
                        <g key={d}>
                            <line x1={x(d)} x2={x(d)} y1={top.assoc + associationHeight} y2={top.assoc + associationHeight + 4} stroke={AXIS} />
                            <text x={x(d)} y={top.assoc + associationHeight + 16} textAnchor="middle">{formatMb(d, span)}</text>
                        </g>
                    ))}
                    <text x={M.left + plotW / 2} y={top.assoc + associationHeight + 30} textAnchor="middle" fontSize="12">
                        Chromosome {chrom} (Mb{build ? `, ${build}` : ""})
                    </text>
                </g>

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
                        <text x={M.left} y={L.titleY} fontSize="11" fill={AXIS}>{L.t.title}</text>
                        <text x={M.left - 14} y={L.titleY} fontSize="10" fill={AXIS} data-export="skip" style={{ cursor: "pointer" }}
                            data-hit={hit(`toggle${L.i}`, { kind: "toggle", key: L.key, closed: L.closed })}>
                            <title>{L.closed ? "Show this track" : "Hide this track"}</title>{L.closed ? "▸" : "▾"}
                        </text>
                        {L.closed ? null : L.t.type === "arcs" ? drawArcs(L) : drawIntervals(L)}
                    </g>
                ))}

                {/* genes */}
                <g clipPath={`url(#${uid}g)`}>
                    <g style={moving} data-layer="genes">
                        {packed.genes.map((g, gi) => {
                            const y = geneTop + g.row * GENE_ROW;
                            const a = Math.max(x(g.start), M.left - 2000), b = Math.min(x(g.end), width + 2000);
                            const em = emphasis(g.name);
                            const stroke = em?.color || GENE_COLOR;
                            const dir = g.strand === "-" ? -1 : g.strand === "+" ? 1 : 0;
                            const chevrons = [];
                            if (dir && b - a > 50) for (let cx = a + 20; cx < b - 10; cx += 40) chevrons.push(cx);
                            const label = `${g.strand === "-" ? "← " : ""}${g.name}${g.strand === "+" ? " →" : ""}`;
                            return (
                                <g key={`${g.name}:${g.start}`} data-gene={g.name} data-emphasis={em ? "1" : undefined}>
                                    <line x1={a} x2={b} y1={y} y2={y} stroke={stroke} strokeWidth={em ? 2.4 : 1.5} />
                                    {chevrons.map((cx) => (
                                        <path key={cx} d={`M${cx - 3 * dir},${y - 3}L${cx},${y}L${cx - 3 * dir},${y + 3}`} fill="none" stroke={stroke} strokeWidth="1" />
                                    ))}
                                    {(g.exons || [[g.start, g.end]]).map(([s, e], i) => (
                                        <rect key={i} x={x(s)} y={y - 4} width={Math.max(1, x(e) - x(s))} height="8" fill={stroke} fillOpacity={g.exons ? 1 : 0.25} />
                                    ))}
                                    {(g.tss || []).map((t) => (
                                        <path key={t} data-layer="tss" d={`M${x(t)},${y - 4}V${y - 12}h${5 * (dir || 1)}m${-2.5 * (dir || 1)},-2.5l${2.5 * (dir || 1)},2.5l${-2.5 * (dir || 1)},2.5`}
                                            fill="none" stroke={stroke} strokeWidth="1" />
                                    ))}
                                    <text x={(Math.max(a, M.left) + Math.min(b, width - M.right)) / 2} y={y + 16} textAnchor="middle" fontSize="11" fontStyle="italic"
                                        fontWeight={em ? "bold" : "normal"} fill={em ? em.color : "#222"}>
                                        {label}{em?.label ? ` (${em.label})` : ""}
                                    </text>
                                    <rect x={a} y={y - 8} width={Math.max(4, b - a)} height={26} fill="#000" fillOpacity="0" data-export="skip"
                                        data-hit={hit(`g${gi}`, { kind: "gene", item: g })} />
                                </g>
                            );
                        })}
                    </g>
                </g>
                {hover && hover.kind === "variant" ? <circle cx={hover.x} cy={hover.y} r={pointRadius + 2.5} fill="none" stroke="#111" pointerEvents="none" data-export="skip" /> : null}
            </svg>
            {hover && !hover.silent ? (
                <div
                    role="tooltip"
                    style={{
                        position: "absolute", left: Math.max(0, Math.min(hover.x + 12, width - 190)), top: hover.y + 12, zIndex: 3, pointerEvents: "none",
                        background: "#fff", border: "1px solid #999", borderRadius: 4, padding: "5px 8px", boxShadow: "0 1px 4px rgba(0,0,0,0.2)",
                        fontSize: 12, lineHeight: 1.35, maxWidth: 260, userSelect: "text",
                    }}
                >
                    {hover.kind === "variant"
                        ? renderTooltip(hover.v)
                        : (hover.track?.renderTooltip ? hover.track.renderTooltip(hover.item) : defaultItemTooltip(hover.kind, hover.item, chrom))}
                </div>
            ) : null}
        </div>
    );
});

export default LocusPlot;
