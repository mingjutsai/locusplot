import fs from "fs";
import { describe, expect, it } from "vitest";
import { renderSvg } from "../src/static.jsx";
import { figureProps, locusProps } from "../demo/props.js";

const data = (l) => JSON.parse(fs.readFileSync(new URL(`../demo/data/${l}.json`, import.meta.url)));
const count = (svg, re) => (svg.match(re) || []).length;
const eBMD = data("eBMD_L0356"), IGF1R = data("Ap-LM_L0225");

describe("static rendering", () => {
    const base = { ...locusProps(eBMD), width: 900 };
    const { svg, width, height } = renderSvg(base);
    it("draws every variant, gene and track", () => {
        expect(width).toBe(900);
        expect(height).toBeGreaterThan(500);
        expect(count(svg, /data-layer="association"/g)).toBe(1);
        expect(count(svg, /data-gene="/g)).toBe(eBMD.genes.length);
        expect(count(svg, /data-layer="track"/g)).toBe(3);
    });
    it("is the same on every run (no random ids, no measurement)", () => {
        expect(renderSvg(base).svg).toBe(svg);
    });
    it("leaves out everything interactive", () => {
        for (const s of ["data-hit", 'data-export="skip"', "<button", "<div", "cursor:", "px,0)", " style="]) expect(svg.includes(s), s).toBe(false);
    });
    it("does not depend on the order of genes or intervals", () => {
        const shuffled = { ...base, genes: [...base.genes].reverse(), tracks: base.tracks.map((t) => (t.intervals ? { ...t, intervals: [...t.intervals].reverse() } : t)) };
        expect(renderSvg(shuffled).svg).toBe(svg);
    });
    it("writes a print size", () => {
        const r = renderSvg(base, { widthMm: 85 });
        expect(r.svg).toMatch(/width="85.00mm" height="[\d.]+mm" viewBox="0 0 900 /);
        expect(r.size.widthMm).toBe(85);
    });
});

describe("figure options", () => {
    it("scales every font size", () => {
        const r = renderSvg({ ...locusProps(eBMD), width: 900, fontScale: 1.5 }).svg;
        const sizes = new Set([...r.matchAll(/font-size="([\d.]+)"/g)].map((m) => m[1]));
        expect(sizes.has("16.5")).toBe(true);
        expect(sizes.has("11")).toBe(false);
    });
    it("draws a panel letter and a title and makes room for them", () => {
        const plain = renderSvg({ ...locusProps(eBMD), width: 900 });
        const r = renderSvg({ ...locusProps(eBMD), width: 900, panelLabel: "b", title: "RSPO3 locus" });
        expect(r.svg).toContain('data-layer="panel-label">b</text>');
        expect(r.svg).toContain('data-layer="title">RSPO3 locus</text>');
        expect(r.height).toBeGreaterThan(plain.height);
    });
    it("compact mode drops the PIP panel and limits the gene rows", () => {
        const r = renderSvg({ ...locusProps(data("Ap-LM_L0363")), width: 900, compact: true });
        expect(r.svg).not.toContain('data-layer="pip"');
        expect(r.svg).toMatch(/\+\d+ more genes? not shown/);
        const full = renderSvg({ ...locusProps(data("Ap-LM_L0363")), width: 900 });
        expect(r.height).toBeLessThan(full.height);
    });
    it("a panel without association: arcs with labels, a marker, the TSS in contact, the axis last", () => {
        const r = renderSvg(figureProps(IGF1R, { width: 640 })).svg;
        expect(r).not.toContain('data-layer="association"');
        expect(r).toContain('data-layer="arc-labels"');
        expect(count(r, /× expected<\/text>/g)).toBeGreaterThan(0);
        expect(r).toContain('data-layer="markers"');
        expect(r).toContain(">TSS in contact</text>");
        expect(r.indexOf('data-layer="x-axis"')).toBeGreaterThan(r.indexOf('data-layer="genes"'));
    });
    it("hides the legends on request", () => {
        const r = renderSvg({ ...locusProps(eBMD), width: 900, showLegend: false }).svg;
        expect(r).not.toContain('data-layer="legend"');
        expect(r).not.toContain('data-layer="set-legend"');
    });
});

// 0.3.3: the three label problems found in the atlas figures and website exports
describe("label placement (0.3.3)", () => {
    const spec = (n) => data(`spec_${n}`);
    it("Fig. 6c: both arc labels are drawn with the default fallback", () => {
        const s = spec("fig6c_DKK1");
        expect(s.tracks.every((t) => t.labelFallback === undefined)).toBe(true);
        const r = renderSvg(s).svg;
        expect(count(r, /data-layer="arc-labels"/g)).toBe(2);
        expect(r).toContain(">22 contacts, 4.35× expected, q = 3.5e-06</text>");
        expect(r).toContain(">15 contacts, 4.60× expected, q = 2.1e-04</text>");
    });
    it("a TSS label does not share the rows of the gene name it would run into", () => {
        const r = renderSvg(spec("tss_labels")).svg;
        const rowOf = (name) => Number(r.match(new RegExp(`data-gene="${name}"[^>]*>\\s*<line x1="[^"]+" x2="[^"]+" y1="([\\d.]+)"`))[1]);
        // TTC23 carries the label; LRRC28 overlaps it and would sit on the row above it, under the label
        expect(rowOf("LRRC28")).toBeGreaterThan(rowOf("TTC23"));
    });
    it("Fig. 6b: lead-variant labels are placed and the result is stable", () => {
        const s = spec("fig6b_DKK1");
        const a = renderSvg(s).svg;
        expect(count(a, /<text[^>]*text-anchor="(start|end|middle)"[^>]*stroke="#fff"[^>]*>rs\d+<\/text>/g)).toBeGreaterThanOrEqual(3);
        expect(a).not.toContain('data-label-clear="0"');
        expect(renderSvg(s).svg).toBe(a);
    });
});
