import React, { useEffect, useMemo, useRef, useState } from "react";
import {
    DEFAULT_LD_BREAKS, DEFAULT_LD_COLORS, NO_LD_COLOR, REF_COLOR,
    clampRegion, formatMb, ldColor, linear, packGenes, ticks, zoomRegion,
} from "./scale.js";

// Regional association plot of one GWAS locus, drawn as SVG.
// Panels share the x axis: association (-log10 P coloured by r2 to a reference variant), fine-mapping (PIP) and genes.
// Drag to pan, ctrl/cmd + wheel or the buttons to zoom, double-click to zoom in, hover for details, click to select.

const M = { left: 56, right: 18 };
const FONT = "12px Arial, Helvetica, sans-serif";
const AXIS = "#444";
const GRID = "#d2d2d2";
const HIT_PX = 7;
const GENE_ROW = 24;
const CHAR_PX = 6.6;

const diamond = (x, y, r) => `M${x},${y - r}L${x + r},${y}L${x},${y + r}L${x - r},${y}Z`;

const defaultTooltip = (v) => (
    <>
        <strong>{v.label || v.id}</strong>
        {v.label && v.id && v.id !== v.label ? <span> ({v.id})</span> : null}
        <br />-log10 P: {v.logP === null || v.logP === undefined ? "NA" : Number(v.logP).toPrecision(4)}
        <br />r² to reference: {v.r2 === null || v.r2 === undefined ? "NA" : Number(v.r2).toFixed(3)}
        {v.pip !== null && v.pip !== undefined ? <><br />PIP: {Number(v.pip).toPrecision(3)}</> : null}
    </>
);

/**
 * @param {object} props
 * @param {string} props.chrom chromosome name, used in the axis label
 * @param {number} props.start first base of the locus (limits panning)
 * @param {number} props.end last base of the locus
 * @param {Array<{pos:number,id?:string,label?:string,logP:number,r2?:number|null,pip?:number|null,ref?:boolean}>} props.variants
 * @param {Array<{name:string,start:number,end:number,strand?:string,exons?:Array<[number,number]>}>} [props.genes]
 * @param {[number,number]} [props.region] visible window; give it with onRegionChange to control the plot from outside
 * @param {(region:[number,number])=>void} [props.onRegionChange]
 * @param {(variant:object)=>void} [props.onVariantClick]
 * @param {number|null} [props.significance] horizontal line in the association panel (-log10 P); null to omit
 * @param {string} [props.build] genome build shown in the axis label
 */
export default function LocusPlot({
    chrom, start, end, variants, genes = [],
    region: regionProp, onRegionChange, onVariantClick,
    significance = -Math.log10(5e-8), build,
    ldBreaks = DEFAULT_LD_BREAKS, ldColors = DEFAULT_LD_COLORS,
    associationHeight = 280, pipHeight = 110, showPip, pointRadius = 3.2,
    renderTooltip = defaultTooltip, className, style,
}) {
    const wrap = useRef(null);
    const [width, setWidth] = useState(900);
    const [inner, setInner] = useState([start, end]);
    const region = regionProp || inner;
    const [hover, setHover] = useState(null);
    const [selected, setSelected] = useState(null);
    const [dragPx, setDragPx] = useState(0);
    const drag = useRef(null);

    useEffect(() => { if (!regionProp) setInner([start, end]); }, [start, end]); // eslint-disable-line react-hooks/exhaustive-deps

    useEffect(() => {
        if (!wrap.current || typeof ResizeObserver === "undefined") return undefined;
        const ro = new ResizeObserver((e) => setWidth(Math.max(320, Math.round(e[0].contentRect.width))));
        ro.observe(wrap.current);
        return () => ro.disconnect();
    }, []);

    const setRegion = (r) => {
        const c = clampRegion(r, [start, end]);
        if (!regionProp) setInner(c);
        if (onRegionChange) onRegionChange(c);
    };

    const [rs, re] = region;
    const span = re - rs;
    const x = useMemo(() => linear([rs, re], [M.left, width - M.right]), [rs, re, width]);
    const plotW = width - M.left - M.right;
    const hasPip = showPip ?? variants.some((v) => v.pip !== null && v.pip !== undefined);

    // points a little outside the window are kept so that dragging shows them before the region is committed
    const pad = span * 0.6;
    const visible = useMemo(() => {
        const rank = (v) => (v.ref ? 3 : v.r2 === null || v.r2 === undefined ? 0 : 1 + v.r2);
        return variants.filter((v) => v.pos >= rs - pad && v.pos <= re + pad).sort((a, b) => rank(a) - rank(b));
    }, [variants, rs, re, pad]);

    const inView = visible.filter((v) => v.pos >= rs && v.pos <= re);
    const yMax = Math.max(significance ? significance + 1 : 1, ...inView.map((v) => v.logP || 0)) * 1.08;

    const top = { assoc: 12, pip: 12 + associationHeight + 34 };
    const yA = linear([0, yMax], [top.assoc + associationHeight, top.assoc]);
    const yP = linear([0, 1], [top.pip + pipHeight, top.pip + 6]);
    const geneTop = (hasPip ? top.pip + pipHeight : top.assoc + associationHeight + 34) + 22;

    const packed = useMemo(() => {
        const bpPerPx = span / plotW;
        const vis = genes.filter((g) => g.end >= rs && g.start <= re);
        return packGenes(vis, (g) => (g.name.length * CHAR_PX + 14) * bpPerPx, 6 * bpPerPx);
    }, [genes, rs, re, span, plotW]);
    const height = geneTop + Math.max(1, packed.rows) * GENE_ROW + 8;

    const color = (v) => ldColor(v.r2, v.ref, ldBreaks, ldColors);
    const key = (v) => v.id || `${v.pos}`;

    // ---- interaction
    const local = (e) => {
        const b = wrap.current.getBoundingClientRect();
        return [e.clientX - b.left, e.clientY - b.top];
    };
    const nearest = (px, py) => {
        let best = null, bd = HIT_PX * HIT_PX;
        const panels = [[top.assoc, top.assoc + associationHeight, (v) => yA(v.logP || 0), () => true]];
        if (hasPip) panels.push([top.pip, top.pip + pipHeight, (v) => yP(v.pip), (v) => v.pip !== null && v.pip !== undefined]);
        for (const [t, b, y, ok] of panels) {
            if (py < t - HIT_PX || py > b + HIT_PX) continue;
            for (const v of inView) {
                if (!ok(v)) continue;
                const dx = x(v.pos) - px, dy = y(v) - py, d = dx * dx + dy * dy;
                if (d <= bd) { bd = d; best = { v, x: x(v.pos), y: y(v) }; }
            }
        }
        return best;
    };
    const onPointerDown = (e) => {
        if (e.button !== 0) return;
        const [px] = local(e);
        drag.current = { px, moved: false };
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
        } else setHover(nearest(px, py));
    };
    const onPointerUp = (e) => {
        const d = drag.current; drag.current = null;
        e.currentTarget.releasePointerCapture?.(e.pointerId);
        if (!d) return;
        if (d.moved) {
            const shift = -dragPx / plotW * span;
            setDragPx(0);
            setRegion([rs + shift, re + shift]);
        } else {
            const [px, py] = local(e);
            const h = nearest(px, py);
            setSelected(h ? key(h.v) : null);
            if (h && onVariantClick) onVariantClick(h.v);
        }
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

    // ---- drawing
    const xt = ticks(rs, re, Math.max(3, Math.floor(plotW / 110)));
    const clip = (id, t, h) => (
        <clipPath id={id}><rect x={M.left} y={t - pointRadius - 2} width={plotW} height={h + 2 * pointRadius + 4} /></clipPath>
    );
    const uid = useMemo(() => `lp${Math.random().toString(36).slice(2, 8)}`, []);
    const point = (v, y, r = pointRadius) => (
        v.ref
            ? <path key={key(v)} d={diamond(x(v.pos), y, r * 1.6)} fill={color(v)} stroke="#fff" strokeWidth="0.6" />
            : <circle key={key(v)} cx={x(v.pos)} cy={y} r={r} fill={color(v)} fillOpacity="0.9" />
    );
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
    const sel = selected && inView.find((v) => key(v) === selected);
    const ring = (v) => v && (
        <g pointerEvents="none">
            <circle cx={x(v.pos)} cy={yA(v.logP || 0)} r={pointRadius + 3.5} fill="none" stroke="#111" strokeWidth="1.4" />
            {hasPip && v.pip !== null && v.pip !== undefined
                ? <circle cx={x(v.pos)} cy={yP(v.pip)} r={pointRadius + 3.5} fill="none" stroke="#111" strokeWidth="1.4" /> : null}
        </g>
    );
    const btn = { font: FONT, width: 24, height: 22, border: "1px solid #bbb", background: "#fff", borderRadius: 3, cursor: "pointer", padding: 0 };

    return (
        <div ref={wrap} className={className} style={{ position: "relative", width: "100%", font: FONT, userSelect: "none", ...style }}>
            <div style={{ position: "absolute", right: M.right + 4, top: top.assoc + 4, display: "flex", gap: 3, zIndex: 2 }}>
                <button type="button" style={btn} title="Zoom out" aria-label="Zoom out" onClick={() => setRegion(zoomRegion(region, 2))}>−</button>
                <button type="button" style={btn} title="Zoom in" aria-label="Zoom in" onClick={() => setRegion(zoomRegion(region, 0.5))}>+</button>
                <button type="button" style={{ ...btn, width: 44 }} title="Show the whole locus" onClick={() => setRegion([start, end])}>reset</button>
            </div>
            <svg
                width={width} height={height} role="img"
                aria-label={`Regional association plot, chromosome ${chrom}, ${rs.toLocaleString("en-US")} to ${re.toLocaleString("en-US")}`}
                style={{ display: "block", cursor: drag.current ? "grabbing" : hover ? "pointer" : "grab", touchAction: "pan-y" }}
                onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp}
                onPointerLeave={() => { if (!drag.current) setHover(null); }} onDoubleClick={onDoubleClick}
            >
                <defs>
                    {clip(`${uid}a`, top.assoc, associationHeight)}
                    {clip(`${uid}p`, top.pip, pipHeight)}
                    <clipPath id={`${uid}g`}><rect x={M.left} y={geneTop - 14} width={plotW} height={height - geneTop + 14} /></clipPath>
                </defs>

                {/* association */}
                {frame(top.assoc, associationHeight)}
                {yAxis(yA, ticks(0, yMax, 6), "−log10 P", top.assoc, associationHeight)}
                {significance ? <line x1={M.left} x2={width - M.right} y1={yA(significance)} y2={yA(significance)} stroke="#999" strokeDasharray="5 4" /> : null}
                <g clipPath={`url(#${uid}a)`}><g style={moving} data-layer="association">{visible.map((v) => point(v, yA(v.logP || 0)))}</g></g>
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
                                {visible.filter((v) => v.pip !== null && v.pip !== undefined).map((v) => point(v, yP(v.pip)))}
                            </g>
                        </g>
                    </>
                ) : null}

                {/* genes */}
                <g clipPath={`url(#${uid}g)`}>
                    <g style={moving} data-layer="genes">
                        {packed.genes.map((g) => {
                            const y = geneTop + g.row * GENE_ROW;
                            const a = Math.max(x(g.start), M.left - 2000), b = Math.min(x(g.end), width + 2000);
                            const arrow = g.strand === "-" ? "← " : "";
                            const arrowEnd = g.strand === "+" ? " →" : "";
                            return (
                                <g key={`${g.name}:${g.start}`}>
                                    <line x1={a} x2={b} y1={y} y2={y} stroke="#00178c" strokeWidth="1.5" />
                                    {(g.exons || [[g.start, g.end]]).map(([s, e], i) => (
                                        <rect key={i} x={x(s)} y={y - 4} width={Math.max(1, x(e) - x(s))} height="8" fill="#00178c" fillOpacity={g.exons ? 1 : 0.25} />
                                    ))}
                                    <text x={(Math.max(a, M.left) + Math.min(b, width - M.right)) / 2} y={y + 16} textAnchor="middle" fontSize="11" fontStyle="italic" fill="#222">
                                        {arrow}{g.name}{arrowEnd}
                                    </text>
                                </g>
                            );
                        })}
                    </g>
                </g>
                {hover ? <circle cx={hover.x} cy={hover.y} r={pointRadius + 2.5} fill="none" stroke="#111" pointerEvents="none" /> : null}
            </svg>
            {hover ? (
                <div
                    role="tooltip"
                    style={{
                        position: "absolute", left: Math.min(hover.x + 12, width - 190), top: hover.y + 12, zIndex: 3, pointerEvents: "none",
                        background: "#fff", border: "1px solid #999", borderRadius: 4, padding: "5px 8px", boxShadow: "0 1px 4px rgba(0,0,0,0.2)",
                        fontSize: 12, lineHeight: 1.35, maxWidth: 240, userSelect: "text",
                    }}
                >
                    {renderTooltip(hover.v)}
                </div>
            ) : null}
        </div>
    );
}
