// Browser test of the 0.3.0 features: print export, figure options, and equivalence of static rendering (Node) with the
// browser export of the same props. Build first (npm run build: static rendering is imported from dist/), start the
// demo (npm run dev -- --port 5181), then:
//   PLAYWRIGHT_MODULE=/path/to/node_modules/playwright/index.mjs BROWSER=firefox node test/browser/features.test.mjs
import fs from "fs";
import os from "os";
import { renderSvg } from "../../dist/static.js";
import { figureProps, locusProps } from "../../demo/props.js";

const engine = process.env.BROWSER || "chromium";
const pw = await import(process.env.PLAYWRIGHT_MODULE || "playwright");
const BASE = process.env.DEMO_URL || "http://127.0.0.1:5181";
const out = process.env.SHOTS || os.tmpdir();
console.log(`engine: ${engine}`);
const b = await (pw[engine] || pw.default[engine]).launch();
const p = await b.newPage({ viewport: { width: 1100, height: 1000 } });
const errs = []; p.on("pageerror", (e) => errs.push(e.message.slice(0, 200))); p.on("console", (m) => m.type() === "error" && errs.push(m.text().slice(0, 200)));
let failed = 0;
const ok = (n, c, x = "") => { if (!c) failed += 1; console.log((c ? "PASS " : "FAIL ") + n + (x !== "" ? " | " + x : "")); };
const data = (l) => JSON.parse(fs.readFileSync(new URL(`../../demo/data/${l}.json`, import.meta.url)));
const open = async (query) => { await p.goto(`${BASE}/?${query}`); await p.waitForSelector("svg[role=img]"); await p.waitForTimeout(400); };

// ---- print export
await open("locus=eBMD_L0356&fixed=900");
const pr = await p.evaluate(async () => {
    const { pngDpi, pngDimensions } = window.__lp;
    const h = window.__plot.current; const size = h.getSize();
    const parse = (s) => new DOMParser().parseFromString(s, "image/svg+xml").documentElement;
    const mm = parse(h.toSVG({ widthMm: 170 }));
    const clear = h.toSVG({ background: null });
    const font = h.toSVG({ fontFace: { family: "TestSans", src: "data:font/ttf;base64,AAEAAA==" } });
    const bytes = async (o) => new Uint8Array(await (await h.toPNG(o)).arrayBuffer());
    const p300 = await bytes({ widthMm: 85, dpi: 300 }), p600 = await bytes({ widthMm: 85, dpi: 600 }), pd = await bytes({ dpi: 300 });
    const clearPng = await h.toPNG({ background: null, scale: 1 });
    const bmp = await createImageBitmap(clearPng); const c = document.createElement("canvas"); c.width = bmp.width; c.height = bmp.height;
    const ctx = c.getContext("2d"); ctx.drawImage(bmp, 0, 0); const corner = ctx.getImageData(1, 1, 1, 1).data[3];
    return {
        size, print: h.printSize({ widthMm: 170, dpi: 300 }),
        mmW: mm.getAttribute("width"), mmH: mm.getAttribute("height"), viewBox: mm.getAttribute("viewBox"),
        clearRects: (clear.match(/<rect width="\d+" height="\d+" fill=/g) || []).length,
        fontRule: /@font-face\{font-family:'TestSans'/.test(font), fontFamily: parse(font).getAttribute("font-family"),
        p300: { ...pngDimensions(p300), dpi: pngDpi(p300) }, p600: { ...pngDimensions(p600), dpi: pngDpi(p600) }, pd: { ...pngDimensions(pd), dpi: pngDpi(pd) },
        cornerAlpha: corner,
    };
});
ok("SVG export at a print width: size in mm, viewBox in plot pixels", pr.mmW === "170.00mm" && /mm$/.test(pr.mmH) && pr.viewBox === `0 0 ${pr.size.width} ${pr.size.height}`, `${pr.mmW} x ${pr.mmH}, viewBox ${pr.viewBox}`);
ok("transparent export has no background rectangle", pr.clearRects === 0);
ok("embedded font: @font-face rule and family first", pr.fontRule && /^'TestSans', Arial/.test(pr.fontFamily), pr.fontFamily);
const want = (mm, dpi) => Math.round(mm / 25.4 * dpi);
ok("PNG at 85 mm, 300 dpi: pixel size and stored resolution", pr.p300.width === want(85, 300) && pr.p300.dpi === 300 && Math.abs(pr.p300.height - want(85 * pr.size.height / pr.size.width, 300)) <= 1, JSON.stringify(pr.p300));
ok("PNG at 85 mm, 600 dpi", pr.p600.width === want(85, 600) && pr.p600.dpi === 600, JSON.stringify(pr.p600));
ok("PNG at 300 dpi without a print width keeps the plot's own size in inches", pr.pd.width === Math.round(pr.size.width / 96 * 300) && pr.pd.dpi === 300, JSON.stringify(pr.pd));
ok("transparent PNG has a transparent corner", pr.cornerAlpha === 0, pr.cornerAlpha);
ok("printSize from the ref", Math.abs(pr.print.widthMm - 170) < 1e-9 && pr.print.widthPx === want(170, 300), JSON.stringify(pr.print).slice(0, 120));

// ---- selection ring only on request
const lead = await p.evaluate(() => { let best = null; for (const e of document.querySelectorAll('[data-layer="association"] > *')) { const r = e.getBoundingClientRect(); if (!best || r.top < best.top) best = { x: r.left + r.width / 2, y: r.top + r.height / 2, top: r.top }; } return best; });
await p.mouse.click(lead.x, lead.y); await p.waitForTimeout(200);
const sel = await p.evaluate(() => { const h = window.__plot.current; return [h.toSVG().includes('data-export="selection"'), h.toSVG({ includeSelection: true }).includes('data-export="selection"')]; });
ok("selected variant's ring is left out of exports unless includeSelection", !sel[0] && sel[1], JSON.stringify(sel));

// ---- font scale
await open("locus=eBMD_L0356&fixed=900&fontScale=1.5");
const fsz = await p.evaluate(() => [...new Set([...document.querySelectorAll("svg[role=img] [font-size]")].map((e) => e.getAttribute("font-size")))].sort());
ok("fontScale multiplies every font size", fsz.includes("16.5") && fsz.includes("18") && !fsz.includes("11"), fsz.join(", "));

// ---- figure mode (Fig. 6c-like panel)
await open("locus=Ap-LM_L0225&figure=1&fixed=640");
const fig = await p.evaluate(() => {
    const q = (s) => [...document.querySelectorAll(s)];
    const axis = document.querySelector('[data-layer="x-axis"]').getBBox(), genes = document.querySelector('[data-layer="genes"]').getBBox();
    return {
        assoc: q('[data-layer="association"]').length, legend: q('[data-layer="legend"]').length, pip: q('[data-layer="pip"]').length,
        arcs: q('[data-layer="arcs"] > g').length, labels: q('[data-layer="arc-labels"] text').map((t) => t.textContent),
        labelBoxes: q('[data-layer="arc-labels"] text').map((t) => { const r = t.getBBox(); return [r.x, r.y, r.width, r.height]; }),
        markers: q('[data-layer="markers"] path').length, markerText: q('[data-layer="markers"] text').map((t) => t.textContent),
        tssEm: q('[data-layer="tss"][data-emphasis]').length, tssLabel: q('[data-layer="tss"] text').map((t) => t.textContent),
        panel: document.querySelector('[data-layer="panel-label"]')?.textContent, title: document.querySelector('[data-layer="title"]')?.textContent,
        axisBelowGenes: axis.y >= genes.y + genes.height - 6, arcLegend: q('[data-layer="arc-legend"] > g').length,
    };
});
const fd = data("Ap-LM_L0225"), gene = fd.topGenes[0];
const figArcs = fd.interactions.filter((a) => a.gene === gene);
ok("figure: no association, legend or PIP panel", fig.assoc === 0 && fig.legend === 0 && fig.pip === 0);
const labelTexts = new Set(figArcs.filter((a) => a.group === "high confidence").map((a) => `${Number(a.weight).toFixed(2)}× expected`));
ok("figure: arcs of the gene; labels on the high-confidence ones, each text once per position", fig.arcs === figArcs.length && fig.labels.length > 0 && fig.labels.length <= figArcs.filter((a) => a.group === "high confidence").length && fig.labels.every((t) => labelTexts.has(t)), `${fig.arcs} arcs, ${fig.labels.length} labels: ${[...new Set(fig.labels)].join(", ")}`);
const overlap = (a, c) => a[0] < c[0] + c[2] && c[0] < a[0] + a[2] && a[1] < c[1] + c[3] && c[1] < a[1] + a[3];
const clashes = fig.labelBoxes.reduce((n, a, i) => n + fig.labelBoxes.slice(i + 1).filter((c) => overlap(a, c)).length, 0);
ok("figure: arc labels do not overlap", clashes === 0, `${clashes} overlapping pairs`);
// 0.3.1: no label box is crossed by any arc stroke (checked on a grid of points inside each box with isPointInStroke)
const crossings = await p.evaluate(() => {
    const paths = [...document.querySelectorAll('[data-layer="arcs"] > g > path:not([data-export="skip"])')];
    let n = 0;
    for (const tx of document.querySelectorAll('[data-layer="arc-labels"] text')) {
        const r = tx.getBBox();
        const pts = [];
        for (let i = 1; i < 8; i += 1) for (let j = 1; j < 4; j += 1) pts.push([r.x + (r.width * i) / 8, r.y + (r.height * j) / 4]);
        const svg = tx.ownerSVGElement;
        if (paths.some((pa) => pts.some(([x, y]) => { const q = svg.createSVGPoint(); q.x = x; q.y = y; return pa.isPointInStroke(q); }))) n += 1;
    }
    return n;
});
ok("figure: no arc label is crossed by an arc (0.3.1)", crossings === 0, `${crossings} labels crossed`);
ok("figure: variant marker with its label", fig.markers === 1 && /PIP/.test(fig.markerText[0] || ""), fig.markerText.join(", "));
ok("figure: TSS in contact emphasised; its label drawn once where marks are close", fig.tssEm >= 1 && fig.tssLabel.includes("TSS in contact") && fig.tssLabel.length < fig.tssEm, `${fig.tssEm} emphasised, ${fig.tssLabel.length} labels`);
ok("figure: panel letter, title, arc legend, axis below the genes", fig.panel === "c" && /^IGF1R/.test(fig.title || "") && fig.arcLegend >= 1 && fig.axisBelowGenes, fig.title);
// 0.3.2: maxArcHeight 0.6 caps the arcs of the figure track at 60% of its drawing height (track height 90, of which
// 4 px are kept free above the arcs, so 0.6 x 86 px; without the cap the long arcs reach 86 px)
const arcH = await p.evaluate(() => [...document.querySelectorAll('[data-layer="arcs"] > g > path:first-child')].map((e) => e.getBBox().height));
const capPx = 0.6 * (90 - 4);
ok("figure: maxArcHeight caps every arc (0.3.2)", arcH.length > 0 && Math.max(...arcH) <= capPx + 1.5 && arcH.filter((h) => h > capPx - 1.5).length >= 1,
    `tallest ${Math.max(...arcH).toFixed(1)} px of a ${capPx.toFixed(0)} px cap; ${arcH.filter((h) => h > capPx - 1.5).length} arcs at the cap`);
await p.locator("svg[role=img]").screenshot({ path: `${out}/${engine}_figure_Ap-LM_L0225.png` });

// ---- 0.3.3: label placement in the three cases found in the atlas figures and website exports
const specProps = (n) => JSON.parse(fs.readFileSync(new URL(`../../demo/data/spec_${n}.json`, import.meta.url)));
const boxesOf = (sel) => p.evaluate((s) => [...document.querySelectorAll(s)].map((e) => { const r = e.getBBox(); return [r.x, r.y, r.width, r.height]; }), sel);
const inter = (a, c, tol = 0) => a[0] + tol < c[0] + c[2] && c[0] + tol < a[0] + a[2] && a[1] + tol < c[1] + c[3] && c[1] + tol < a[1] + a[3];
// (1) Fig. 6c: a low track with capped arcs and the default fallback
await open("spec=fig6c_DKK1");
const c1 = await p.evaluate(() => [...document.querySelectorAll('[data-layer="arc-labels"] text')].map((t) => t.textContent));
ok("0.3.3 Fig. 6c: both arc labels drawn with the default fallback", c1.length === 2 && c1.every((s) => /contacts, .*× expected/.test(s)), c1.join(" | "));
const c1x = await p.evaluate(() => {
    const paths = [...document.querySelectorAll('[data-layer="arcs"] > g > path:not([data-export="skip"])')];
    let n = 0;
    for (const tx of document.querySelectorAll('[data-layer="arc-labels"] text')) {
        const r = tx.getBBox(), svg = tx.ownerSVGElement, pts = [];
        for (let i = 1; i < 8; i += 1) for (let j = 1; j < 4; j += 1) pts.push([r.x + (r.width * i) / 8, r.y + (r.height * j) / 4]);
        if (paths.some((pa) => pts.some(([x, y]) => { const q = svg.createSVGPoint(); q.x = x; q.y = y; return pa.isPointInStroke(q); }))) n += 1;
    }
    return n;
});
ok("0.3.3 Fig. 6c: no arc label crossed by an arc", c1x === 0, `${c1x} crossed`);
await p.locator("svg[role=img]").screenshot({ path: `${out}/${engine}_033_fig6c.png` });
// (2) TSS labels and the gene names of the row above
const tssVsNames = async () => {
    const tss = await boxesOf('[data-layer="tss"] text');
    const names = await boxesOf('[data-layer="genes"] [data-gene] > text');
    let n = 0; for (const a of tss) for (const c of names) if (inter(a, c, 0.5)) n += 1;
    return { tss: tss.length, names: names.length, n };
};
for (const [name, query] of [["atlas-like TTC23 / LRRC28", "spec=tss_labels"], ["IGF1R figure", "locus=Ap-LM_L0225&figure=1&fixed=640"], ["eBMD_L0356 locus", "locus=eBMD_L0356&fixed=900"], ["Ap-LM_L0225 locus", "locus=Ap-LM_L0225&fixed=900"]]) {
    await open(query);
    const r = await tssVsNames();
    ok(`0.3.3 TSS labels clear of gene names: ${name}`, r.n === 0, `${r.tss} TSS labels, ${r.names} names, ${r.n} overlaps`);
    if (name.startsWith("atlas")) await p.locator("svg[role=img]").screenshot({ path: `${out}/${engine}_033_tss_labels.png` });
}
// (3) lead-variant labels clear of points, of each other and of the legends
for (const [name, query] of [["Fig. 6b (DKK1)", "spec=fig6b_DKK1"], ["eBMD_L0356", "locus=eBMD_L0356&fixed=900"], ["Ap-LM_L0363", "locus=Ap-LM_L0363&fixed=900"], ["Ap-LM_L0225", "locus=Ap-LM_L0225&fixed=900"]]) {
    await open(query);
    const r = await p.evaluate(() => {
        const box = (e) => { const b = e.getBBox(); return [b.x, b.y, b.width, b.height]; };
        const labels = [...document.querySelectorAll('[data-layer="labels"] text')].map(box);
        const pts = [...document.querySelectorAll('[data-layer="association"] > *')].map(box);
        const legends = [...document.querySelectorAll('[data-layer="legend"] > rect, [data-layer="set-legend"] > rect')].map(box);
        return { labels, pts, legends };
    });
    const hit = (l, pt) => {       // point as a circle inscribed in its box, label as its box
        const r = Math.min(pt[2], pt[3]) / 2, cx = pt[0] + pt[2] / 2, cy = pt[1] + pt[3] / 2;
        const x = Math.max(l[0], Math.min(cx, l[0] + l[2])), y = Math.max(l[1], Math.min(cy, l[1] + l[3]));
        return (cx - x) ** 2 + (cy - y) ** 2 < (r - 0.5) ** 2;
    };
    let onPoints = 0, onLabels = 0, onLegends = 0;
    // a label's own point is beside it, never under it, so every point counts
    for (const l of r.labels) { if (r.pts.some((pt) => hit(l, pt))) onPoints += 1; if (r.legends.some((g) => inter(l, g))) onLegends += 1; }
    r.labels.forEach((a, i) => r.labels.slice(i + 1).forEach((c) => { if (inter(a, c)) onLabels += 1; }));
    ok(`0.3.3 lead-variant labels clear of points, labels and legends: ${name}`, r.labels.length > 0 && onPoints + onLabels + onLegends === 0,
        `${r.labels.length} labels; on points ${onPoints}, on labels ${onLabels}, on legends ${onLegends}`);
    if (name.startsWith("Fig")) await p.locator("svg[role=img]").screenshot({ path: `${out}/${engine}_033_fig6b.png` });
}

// ---- 0.3.4: genes cut by the window edge, and a sweep over every demo locus and spec: in the gene panel no text box
// (gene name, TSS label) overlaps another text box or a gene body, and no text runs out of the plot area
const genePanel = async () => p.evaluate(() => {
    const svg = document.querySelector("svg[role=img]");
    const W = Number(svg.getAttribute("width")) || svg.viewBox.baseVal.width;
    const lo = 56, hi = W - 18;   // plot area (M.left, width - M.right)
    const box = (e) => { const b = e.getBBox(); return [b.x, b.y, b.width, b.height]; };
    const gid = (e) => { const g = e.closest("[data-gene]"); return g ? g.getAttribute("data-gene") + ":" + [...g.parentNode.children].indexOf(g) : ""; };
    const texts = [...document.querySelectorAll('[data-layer="genes"] [data-gene] > text, [data-layer="genes"] [data-layer="tss"] text')].map((e) => ({ b: box(e), g: gid(e), t: e.textContent }));
    const bodies = [...document.querySelectorAll('[data-layer="genes"] [data-gene] > line, [data-layer="genes"] [data-gene] > rect:not([data-export="skip"])')]
        .map((e) => { const b = box(e); const x0 = Math.max(b[0], lo), x1 = Math.min(b[0] + b[2], hi); return { b: [x0, b[1], x1 - x0, b[3]], g: gid(e) }; })
        .filter((o) => o.b[2] > 0);
    return { texts, bodies, lo, hi };
});
const sweep = [
    ["Ap-LM_L0225 window cut at both ends (atlas bug, 1100 px)", "spec=edge_genes_ApLM_L0225"],
    ["Ap-LM_L0225 window cut at both ends (760 px)", "spec=edge_genes_ApLM_L0225_narrow"],
    ["TSS label spec", "spec=tss_labels"], ["Fig. 6b", "spec=fig6b_DKK1"], ["Fig. 6c", "spec=fig6c_DKK1"],
    ["eBMD_L0356", "locus=eBMD_L0356&fixed=900"], ["Ap-LM_L0363", "locus=Ap-LM_L0363&fixed=900"], ["Ap-LM_L0225", "locus=Ap-LM_L0225&fixed=900"],
    ["eBMD_L0356 narrow", "locus=eBMD_L0356&fixed=640"], ["Ap-LM_L0225 figure", "locus=Ap-LM_L0225&figure=1&fixed=640"], ["Ap-LM_L0363 plain", "locus=Ap-LM_L0363&fixed=900&plain=1"],
];
for (const [name, query] of sweep) {
    await open(query);
    const r = await genePanel();
    let tt = 0, tb = 0, outside = 0; const ex = [];
    r.texts.forEach((a, i) => r.texts.slice(i + 1).forEach((c) => { if (inter(a.b, c.b, 0.5)) { tt += 1; ex.push(`${a.t}/${c.t}`); } }));
    for (const a of r.texts) {
        for (const c of r.bodies) if (c.g !== a.g && inter(a.b, c.b, 0.5)) { tb += 1; ex.push(`${a.t}/body ${c.g}`); }
        if (a.b[0] < r.lo - 0.5 || a.b[0] + a.b[2] > r.hi + 0.5) { outside += 1; ex.push(`${a.t} outside`); }
    }
    ok(`0.3.4 gene panel text clear of text and gene bodies, inside the plot: ${name}`, r.texts.length > 0 && tt + tb + outside === 0,
        `${r.texts.length} texts, ${r.bodies.length} bodies; text/text ${tt}, text/body ${tb}, outside ${outside}${ex.length ? " — " + ex.slice(0, 4).join("; ") : ""}`);
    if (query === "spec=edge_genes_ApLM_L0225") await p.locator("svg[role=img]").screenshot({ path: `${out}/${engine}_034_edge_genes.png` });
}

// ---- static rendering in Node equals the browser export of the same props
const canon = async (svgText) => p.evaluate((s) => {
    const doc = new DOMParser().parseFromString(s, "image/svg+xml").documentElement;
    const r = (v) => v.replace(/-?\d+\.\d+/g, (n) => Number(n).toFixed(2)).replace(/lp[A-Za-z0-9]+/g, "lpID");
    const out = [];
    const walk = (el) => {
        const attrs = [...el.attributes].filter((a) => a.name !== "id").map((a) => `${a.name}=${r(a.value)}`).sort().join(" ");
        out.push(`${el.localName}${attrs ? " " + attrs : ""}${el.childElementCount ? "" : "|" + (el.textContent || "").trim()}`);
        for (const c of el.children) walk(c);
    };
    for (const c of doc.children) if (c.localName !== "title") walk(c);
    return out;
}, svgText);
// ---- 0.4.0: room for the x-axis title and the reference label of the r² legend. The text box a browser measures spans
// the font's whole ascent and descent (Firefox's reaches about 0.33 em below the baseline with DejaVu Sans), more than the
// ink of any glyph, so a box that ends exactly at the SVG's bottom or at the next panel leaves the descenders clear
const axisRoom = () => p.evaluate(() => {
    const svg = document.querySelector("svg[role=img]");
    const t = [...svg.querySelectorAll('[data-layer="x-axis"] > text')].pop().getBBox();
    const frames = [...svg.querySelectorAll('rect[fill="none"]')].map((r) => r.getBBox()).sort((a, b) => a.y - b.y);
    // a frame starting below the axis title's top: the PIP panel under the association panel's axis
    const next = frames.find((f) => f.y > t.y);
    return { bottom: t.y + t.height, height: svg.height.baseVal.value, next: next ? next.y : null };
});
for (const fs_ of [1, 1.18, 1.5, 2]) {
    for (const spec of ["fig6c_DKK1", "tss_labels"]) {
        await open(`spec=${spec}&fontScale=${fs_}`);
        const r = await axisRoom();
        ok(`0.4.0 axis title inside the SVG without the association panel: ${spec}, fontScale ${fs_}`, r.bottom <= r.height + 0.01,
            `text box bottom ${r.bottom.toFixed(1)}, SVG height ${r.height}`);
    }
    await open(`locus=eBMD_L0356&fixed=900&fontScale=${fs_}`);
    const r = await axisRoom();
    ok(`0.4.0 axis title above the PIP panel: eBMD_L0356, fontScale ${fs_}`, r.next !== null && r.bottom <= r.next + 0.01,
        `text box bottom ${r.bottom.toFixed(1)}, next panel ${r.next}`);
}
await open("locus=eBMD_L0356&fixed=900&ldLegendTitle=r%C2%B2%20to%20locus%20lead&ldReferenceLabel=locus%20lead%20(rs10824766)");
const refL = await p.evaluate(() => {
    const g = document.querySelector('[data-layer="legend"]'), box = g.querySelector("rect").getBBox();
    // item texts sit in a <g transform="translate(x,y)">, the title directly in the layer
    const dx = (t) => Number((t.parentNode.getAttribute("transform") || "translate(0,0)").match(/translate\(([-\d.]+)/)[1]);
    const texts = [...g.querySelectorAll("text")].map((t) => ({ s: t.textContent, right: dx(t) + t.getBBox().x + t.getBBox().width }));
    return { right: box.x + box.width, labels: texts.map((t) => t.s), maxRight: Math.max(...texts.map((t) => t.right)) };
});
ok("0.4.0 ldReferenceLabel drawn inside the r² legend", refL.labels.includes("locus lead (rs10824766)") && !refL.labels.includes("reference") && refL.maxRight <= refL.right,
    `widest text ends at ${refL.maxRight.toFixed(1)}, box at ${refL.right.toFixed(1)}`);
await p.locator("svg[role=img]").screenshot({ path: `${out}/${engine}_040_ref_label.png` });

const cases = [
    ["eBMD_L0356", "locus=eBMD_L0356&fixed=900", locusProps(data("eBMD_L0356")), 900],
    ["Ap-LM_L0363 (plain)", "locus=Ap-LM_L0363&fixed=900&plain=1", locusProps(data("Ap-LM_L0363"), { plain: true }), 900],
    ["Ap-LM_L0225 (figure)", "locus=Ap-LM_L0225&figure=1&fixed=640", figureProps(data("Ap-LM_L0225"), { width: 640 }), 640],
    ["Fig. 6c spec (0.3.3)", "spec=fig6c_DKK1", specProps("fig6c_DKK1"), specProps("fig6c_DKK1").width],
    ["Fig. 6b spec (0.3.3)", "spec=fig6b_DKK1", specProps("fig6b_DKK1"), specProps("fig6b_DKK1").width],
    ["TSS label spec (0.3.3)", "spec=tss_labels", specProps("tss_labels"), specProps("tss_labels").width],
    ["Ap-LM_L0225 edge genes (0.3.4)", "spec=edge_genes_ApLM_L0225", specProps("edge_genes_ApLM_L0225"), specProps("edge_genes_ApLM_L0225").width],
    ["Ap-LM_L0225 edge genes, 760 px (0.3.4)", "spec=edge_genes_ApLM_L0225_narrow", specProps("edge_genes_ApLM_L0225_narrow"), 760],
    ["TSS label spec, fontScale 1.5 (0.4.0)", "spec=tss_labels&fontScale=1.5", { ...specProps("tss_labels"), fontScale: 1.5 }, specProps("tss_labels").width],
    // legendPlacement fixed: an interactive plot moves a legend at the right below its buttons (0.3.9), static rendering not
    ["eBMD_L0356, fontScale 1.5, reference label (0.4.0)", "locus=eBMD_L0356&fixed=900&fontScale=1.5&legendPlacement=fixed&ldReferenceLabel=locus%20lead%20(rs10824766)",
        { ...locusProps(data("eBMD_L0356")), fontScale: 1.5, legendPlacement: "fixed", ldReferenceLabel: "locus lead (rs10824766)" }, 900],
];
for (const [name, query, props, width] of cases) {
    await open(query);
    const browserSvg = await p.evaluate(() => window.__plot.current.toSVG());
    const t0 = Date.now(); const staticSvg = renderSvg({ ...props, width }).svg; const ms = Date.now() - t0;
    const [a, c] = [await canon(browserSvg), await canon(staticSvg)];
    let firstDiff = -1; for (let i = 0; i < Math.max(a.length, c.length); i += 1) if (a[i] !== c[i]) { firstDiff = i; break; }
    ok(`static rendering equals the browser export: ${name}`, firstDiff === -1,
        firstDiff === -1 ? `${a.length} elements, static ${ms} ms` : `element ${firstDiff}: browser "${(a[firstDiff] || "").slice(0, 160)}" / static "${(c[firstDiff] || "").slice(0, 160)}"`);
}

console.log("errors:", [...new Set(errs)]);
console.log(failed ? `${failed} FAILED` : "all passed");
await b.close();
process.exit(failed || errs.length ? 1 : 0);
