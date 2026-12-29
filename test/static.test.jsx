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

// 0.3.4: Ap-LM_L0225 as the atlas drew it, with genes cut at both window edges (LRRC28 at the right, FAM169B near the
// left) and TTC23's emphasised TSS labelled "TSS in contact"
describe("genes cut by the window edge (0.3.4)", () => {
    const spec = JSON.parse(fs.readFileSync(new URL("../demo/data/spec_edge_genes_ApLM_L0225.json", import.meta.url)));
    for (const width of [1100, 760, 640]) {
        const { svg } = renderSvg({ ...spec, width });
        const names = [...svg.matchAll(/<g data-gene="([^"]+)"[^>]*>.*?<text x="([\d.]+)" y="([\d.]+)"[^>]*data-gene-name="1"[^>]*>([^<]*)<\/text>/gs)]
            .map((m) => ({ gene: m[1], x: Number(m[2]), y: Number(m[3]), text: m[4] }));
        it(`draws every name inside the plot area at ${width} px`, () => {
            expect(names.map((n) => n.gene).sort()).toEqual(spec.genes.map((g) => g.name).sort());
            for (const n of names) {
                const half = n.text.length * 11 * 0.72 / 2;
                expect(n.x - half, n.gene).toBeGreaterThanOrEqual(56 - 1e-6);
                expect(n.x + half, n.gene).toBeLessThanOrEqual(width - 18 + 1e-6);
            }
        });
        it(`keeps TTC23's TSS label clear of the LRRC28 name at ${width} px`, () => {
            const lab = [...svg.matchAll(/<text x="([\d.]+)" y="([\d.]+)"[^>]*>TSS in contact<\/text>/g)].map((m) => ({ x: Number(m[1]), y: Number(m[2]) }));
            const l = names.find((n) => n.gene === "LRRC28");
            expect(lab.length).toBeGreaterThan(0);
            for (const s of lab) {
                const sh = "TSS in contact".length * 10 * 0.64 / 2, lh = l.text.length * 11 * 0.72 / 2;
                const sameBand = Math.abs(s.y - l.y) < 12;
                const apart = s.x + sh <= l.x - lh || l.x + lh <= s.x - sh;
                expect(!sameBand || apart, `${JSON.stringify(s)} vs ${JSON.stringify(l)}`).toBe(true);
            }
        });
    }
});

describe("r² legend title (0.3.5)", () => {
    const base = { ...locusProps(eBMD), width: 900 };
    const legend = (svg) => svg.match(/<g[^>]*data-layer="legend"[^>]*>([\s\S]*?)<\/g>/)[1];
    const boxWidth = (svg) => Number(legend(svg).match(/<rect[^>]*width="([\d.]+)"/)[1]);
    it("keeps the default title and width", () => {
        const svg = renderSvg(base).svg;
        expect(legend(svg)).toContain(">r² to reference<");
        expect(boxWidth(svg)).toBe(92);
        expect(renderSvg({ ...base, ldLegendTitle: "r² to reference" }).svg).toBe(svg);
    });
    it("draws a title of its own and widens the legend to fit it", () => {
        const svg = renderSvg({ ...base, ldLegendTitle: "r² to locus lead" }).svg;
        expect(legend(svg)).toContain(">r² to locus lead<");
        expect(svg).not.toContain("r² to reference");
        expect(boxWidth(svg)).toBeGreaterThanOrEqual(14 + 16 * 6.6);
    });
    it("scales the widened legend with fontScale", () => {
        const svg = renderSvg({ ...base, ldLegendTitle: "r² to locus lead", fontScale: 1.5 }).svg;
        expect(boxWidth(svg)).toBeCloseTo(1.5 * (14 + 16 * 6.6), 1);
    });
});

describe("reference label of the r² legend (0.4.0)", () => {
    const base = { ...locusProps(eBMD), width: 900 };
    const legend = (svg) => svg.match(/<g[^>]*data-layer="legend"[^>]*>([\s\S]*?<\/g>)\s*<\/g>/)[1];
    const boxWidth = (svg) => Number(svg.match(/data-layer="legend"[^>]*>\s*<rect[^>]*width="([\d.]+)"/)[1]);
    it("keeps the default label and the output of 0.3.9", () => {
        const svg = renderSvg(base).svg;
        expect(legend(svg)).toContain(">reference<");
        expect(renderSvg({ ...base, ldReferenceLabel: "reference" }).svg).toBe(svg);
    });
    it("draws a label of its own and widens the legend to fit it", () => {
        const label = "locus lead (rs10824766)";
        const svg = renderSvg({ ...base, ldReferenceLabel: label, ldLegendTitle: "r² to locus lead" }).svg;
        expect(legend(svg)).toContain(`>${label}<`);
        expect(legend(svg)).not.toContain(">reference<");
        expect(boxWidth(svg)).toBeCloseTo(28 + label.length * 6.6, 1);
        // with the default title, only the label sets the width
        expect(boxWidth(renderSvg({ ...base, ldReferenceLabel: label }).svg)).toBeCloseTo(28 + label.length * 6.6, 1);
        // a short label keeps the minimum width
        expect(boxWidth(renderSvg({ ...base, ldReferenceLabel: "lead" }).svg)).toBe(92);
    });
});

describe("room for the x axis title (0.4.0)", () => {
    // the axis title is the last text of the x-axis group: its baseline plus its descender (at most 0.3 em in the fonts
    // the plot asks for or falls back to; Arial 0.21, DejaVu Sans 0.24) must stay inside the SVG when the axis goes
    // last, and above the next panel when it goes under the association panel
    const axisTitle = (svg) => {
        const g = svg.match(/data-layer="x-axis"[\s\S]*?<\/g>\s*<\/g>|data-layer="x-axis"[\s\S]*$/)[0];
        const t = [...g.matchAll(/<text x="[\d.]+" y="([\d.]+)" text-anchor="middle" font-size="([\d.]+)">Chromosome/g)][0];
        return { y: Number(t[1]), size: Number(t[2]) };
    };
    const panelSpec = JSON.parse(fs.readFileSync(new URL("../demo/data/spec_tss_labels.json", import.meta.url)));
    for (const fontScale of [0.8, 1, 1.18, 1.5, 2, 3]) {
        it(`keeps the descenders inside the SVG without the association panel, fontScale ${fontScale}`, () => {
            for (const props of [{ ...panelSpec, fontScale }, { ...locusProps(eBMD), width: 900, showAssociation: false, fontScale }]) {
                const { svg, height } = renderSvg(props);
                const t = axisTitle(svg);
                expect(t.y + 0.3 * t.size).toBeLessThanOrEqual(height);
            }
        });
        it(`keeps the axis title above the next panel, fontScale ${fontScale}`, () => {
            const { svg } = renderSvg({ ...locusProps(eBMD), width: 900, fontScale });
            const t = axisTitle(svg);
            // the next panel is the PIP frame (or the first track title); every y below the association panel
            const assocBottom = Number(svg.match(/<rect x="56" y="([\d.]+)" width="[\d.]+" height="([\d.]+)" fill="none"/).slice(1).reduce((a, b) => Number(a) + Number(b)));
            const next = Math.min(...[...svg.matchAll(/<rect x="56" y="([\d.]+)"[^>]*fill="none"/g)].map((m) => Number(m[1])).filter((y) => y > assocBottom));
            expect(t.y + 0.3 * t.size).toBeLessThanOrEqual(next);
        });
    }
    it("leaves fontScale 1 as in 0.3.9 (34 px for the axis)", () => {
        const { svg, height } = renderSvg(panelSpec);
        expect(height - axisTitle(svg).y).toBe(8);
    });
});

describe("narrow plots (0.3.6)", () => {
    it("narrowWidth does not affect static rendering; legendPlacement fixed keeps the legends side by side (0.3.8)", () => {
        const svg = renderSvg({ ...locusProps(eBMD), width: 390 }).svg;
        expect(renderSvg({ ...locusProps(eBMD), width: 390, narrowWidth: 10000 }).svg).toBe(svg);
        const fixed = renderSvg({ ...locusProps(eBMD), width: 390, legendPlacement: "fixed" }).svg;
        const x = (s, layer) => Number(s.match(new RegExp(`data-layer="${layer}"[^>]*>\\s*<rect[^>]*x="([\\d.]+)"`))[1]);
        expect(x(fixed, "set-legend")).toBeGreaterThan(x(fixed, "legend") + 92);
    });
});
