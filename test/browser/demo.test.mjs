// Browser test of the demo page. Start the demo first (npm run dev -- --port 5181), then:
//   PLAYWRIGHT_MODULE=/path/to/node_modules/playwright/index.mjs BROWSER=firefox node test/browser/demo.test.mjs
// PLAYWRIGHT_MODULE is only needed when Playwright is not installed in this package. BROWSER is chromium (default),
// firefox or webkit. SHOTS sets the screenshot folder.
import fs from "fs";
import os from "os";
import path from "path";
import { ldColor } from "../../src/scale.js";

const engine = process.env.BROWSER || "chromium";
const pw = await import(process.env.PLAYWRIGHT_MODULE || "playwright");
console.log(`engine: ${engine}`);
const BASE = process.env.DEMO_URL || "http://127.0.0.1:5181";
const out = process.env.SHOTS || os.tmpdir();
const b = await (pw[engine] || pw.default[engine]).launch();
const p = await b.newPage({ viewport: { width: 1100, height: 1000 }, acceptDownloads: true });
const errs = []; p.on("pageerror", (e) => errs.push(e.message.slice(0, 200))); p.on("console", (m) => m.type() === "error" && errs.push(m.text().slice(0, 200)));
let failed = 0;
const ok = (n, c, x = "") => { if (!c) failed += 1; console.log((c ? "PASS " : "FAIL ") + n + (x !== "" ? " | " + x : "")); };
const data = (l) => JSON.parse(fs.readFileSync(new URL(`../../demo/data/${l}.json`, import.meta.url)));
const open = async (query) => { await p.goto(`${BASE}/?${query}`); await p.waitForSelector("svg[role=img]"); await p.waitForTimeout(400); };
const stats = () => p.evaluate(() => {
    const q = (s) => [...document.querySelectorAll(s)];
    const fills = {}; for (const e of q('[data-layer="association"] > *')) { const f = e.getAttribute("fill"); fills[f] = (fills[f] || 0) + 1; }
    return {
        assoc: q('[data-layer="association"] > *').length, pip: q('[data-layer="pip"] > *').length, genes: q('[data-layer="genes"] > g').length, fills,
        region: document.querySelector("#region")?.innerText,
        setMarkers: q('[data-layer="association"] > [data-set]').length, setLegend: q('[data-layer="set-legend"] > g').length,
        labels: q('[data-layer="labels"] > text').map((t) => t.textContent), guides: q('[data-layer="guide"]').length,
        tracks: q('[data-layer="track"]').map((t) => t.getAttribute("data-track")),
        intervals: Object.fromEntries(q('[data-layer="intervals"]').map((g) => [g.getAttribute("data-track"), g.querySelectorAll("rect").length])),
        arcs: q('[data-layer="arcs"] > g').length, arcLegend: q('[data-layer="arc-legend"] > g').length,
        emphasised: q('[data-layer="genes"] > g[data-emphasis]').map((g) => g.getAttribute("data-gene")), tss: q('[data-layer="tss"]').length,
        height: Number(document.querySelector("svg[role=img]").getAttribute("height")), width: Number(document.querySelector("svg[role=img]").getAttribute("width")),
    };
});
const picked = () => p.locator("#picked").innerText();
const widthOf = (r) => { const [a, c] = r.split(":")[1].split("–").map((x) => Number(x.replace(/,/g, ""))); return c - a; };

// ---- every locus renders
for (const locus of ["eBMD_L0356", "Ap-LM_L0225", "Ap-LM_L0363"]) {
    await open(`locus=${locus}`); const s = await stats(), d = data(locus);
    ok(`${locus}: all variants, sets, tracks and genes drawn`, s.assoc === d.variants.length && s.setLegend === Math.min(8, d.credibleSets.length) && s.tracks.length === 3 && s.genes === d.genes.length,
        `variants ${s.assoc}, set markers ${s.setMarkers}, sets in legend ${s.setLegend}, arcs ${s.arcs}, genes ${s.genes}`);
    await p.screenshot({ path: `${out}/${engine}_${locus}.png`, fullPage: true });
}

// ---- association, fine-mapping and genes (as in 0.1.0)
await open("locus=eBMD_L0356&plain=1");
const d = data("eBMD_L0356");
const s0 = await stats();
ok("plain: all variants drawn", s0.assoc === 3865, s0.assoc); ok("plain: PIP points drawn", s0.pip === d.variants.filter((v) => v.pip !== null).length, s0.pip); ok("plain: genes drawn", s0.genes === 8, s0.genes);
ok("plain: no tracks, set markers, labels or guides", s0.tracks.length === 0 && s0.setMarkers === 0 && s0.labels.length === 0 && s0.guides === 0 && s0.emphasised.length === 0 && s0.tss === 0);
const expect = {}; for (const v of d.variants) { const c = ldColor(v.r2, v.ref); expect[c] = (expect[c] || 0) + 1; }
ok("colour of every point follows its r2", JSON.stringify(Object.entries(s0.fills).sort()) === JSON.stringify(Object.entries(expect).sort()), JSON.stringify(s0.fills));
await p.click("button[aria-label='Zoom in']"); await p.waitForTimeout(200); const s1 = await stats();
ok("zoom in halves the window", Math.abs(widthOf(s1.region) / widthOf(s0.region) - 0.5) < 0.01, s1.region);
const box = await p.locator("svg[role=img]").boundingBox();
await p.mouse.move(box.x + 500, box.y + 150); await p.mouse.down(); await p.mouse.move(box.x + 350, box.y + 150, { steps: 6 }); await p.mouse.up(); await p.waitForTimeout(200);
const s2 = await stats(); ok("drag pans", s2.region !== s1.region, s2.region);
await p.click("button[aria-label='Show the whole locus']"); await p.waitForTimeout(200); ok("reset shows the whole locus", (await stats()).region === s0.region);
const lead = await p.evaluate(() => { let best = null; for (const e of document.querySelectorAll('[data-layer="association"] > *')) { const r = e.getBoundingClientRect(); if (!best || r.top < best.top) best = { x: r.left + r.width / 2, y: r.top + r.height / 2, top: r.top }; } return best; });
await p.mouse.move(lead.x, lead.y); await p.waitForTimeout(200);
const tip = await p.locator("[role=tooltip]").innerText().catch(() => "");
ok("tooltip on hover", /-log10 P/.test(tip), tip.replace(/\n/g, " | "));
ok("default r² wording in legend and tooltip", /r² to reference: /.test(tip)
    && (await p.locator('[data-layer="legend"] text').first().textContent()) === "r² to reference", tip.replace(/\n/g, " | "));
await p.mouse.click(lead.x, lead.y); await p.waitForTimeout(200);
ok("click selects a variant", (await picked()).startsWith("Selected: rs"), await picked());
await p.mouse.dblclick(box.x + 500, box.y + 250); await p.waitForTimeout(200); ok("double-click zooms in", (await stats()).region !== s0.region);

// ---- keyboard
await open("locus=eBMD_L0356&plain=1");
await p.locator("[role=group]").focus();
await p.keyboard.press("+"); await p.waitForTimeout(150); const k1 = await stats();
ok("keyboard: + zooms in", Math.abs(widthOf(k1.region) / widthOf(s0.region) - 0.5) < 0.01, k1.region);
await p.keyboard.press("ArrowRight"); await p.waitForTimeout(150); const k2 = await stats();
ok("keyboard: arrow pans", k2.region !== k1.region && widthOf(k2.region) === widthOf(k1.region), k2.region);
await p.keyboard.press("0"); await p.waitForTimeout(150); ok("keyboard: 0 shows the whole locus", (await stats()).region === s0.region);
const labels = await p.$$eval("button", (bs) => bs.map((x) => x.getAttribute("aria-label")));
ok("buttons have accessible names", ["Zoom out", "Zoom in", "Show the whole locus", "Save as SVG", "Save as PNG"].every((l) => labels.includes(l)), labels.join(", "));

// ---- credible sets, labels, highlight
await open("locus=eBMD_L0356");
const f = await stats();
const inSets = d.variants.filter((v) => v.cs !== undefined);
ok("credible-set variants have their own markers", f.setMarkers === inSets.filter((v) => !v.ref).length && f.assoc === 3865, `${f.setMarkers} of ${inSets.length} set variants (the reference keeps its diamond)`);
ok("one legend entry per credible set", f.setLegend === d.credibleSets.length, f.setLegend);
const shapes = await p.$$eval('[data-layer="association"] > [data-set]', (es) => { const m = {}; for (const e of es) { const k = e.getAttribute("data-set"); (m[k] = m[k] || new Set()).add(e.getAttribute("d").replace(/[0-9.,-]+/g, "#")); } return Object.fromEntries(Object.entries(m).map(([k, v]) => [k, [...v].length])); });
const shapeKinds = await p.$$eval('[data-layer="association"] > [data-set]', (es) => new Set(es.map((e) => e.getAttribute("data-set") + ":" + (e.getAttribute("d").match(/[A-Za-z]/g) || []).join(""))).size);
ok("each credible set has one shape and the sets differ", Object.values(shapes).every((n) => n === 1) && shapeKinds === d.credibleSets.length, JSON.stringify(shapes));
ok("lead variant of each set is labelled", f.labels.length === d.credibleSets.length, f.labels.join(", "));
ok("highlighted variant has a guide", f.guides === 1 && f.labels.includes(d.leadRsid), d.leadRsid);

// ---- tracks
ok("three tracks in the given order", JSON.stringify(f.tracks) === JSON.stringify(["sets", "elements", "interactions"]), f.tracks.join(", "));
ok("interval tracks draw every interval", f.intervals.elements === d.elements.length && f.intervals.sets === d.credibleSets.length, JSON.stringify(f.intervals));
ok("arc track draws every interaction", f.arcs === d.interactions.length, f.arcs);
ok("arc groups have a legend", f.arcLegend === new Set(d.interactions.map((a) => a.group)).size, f.arcLegend);
const arcBox = await p.evaluate(() => { const e = document.querySelector('[data-layer="arcs"] [data-hit]'); const g = e.getBBox(), m = e.getScreenCTM(); return { x: m.e + (g.x + g.width / 2) * m.a, y: m.f + g.y * m.d + 1 }; });
await p.mouse.move(arcBox.x, arcBox.y); await p.waitForTimeout(250);
const arcTip = await p.locator("[role=tooltip]").innerText().catch(() => "");
ok("arc tooltip on hover", /observed \/ expected/.test(arcTip), arcTip.replace(/\n/g, " | "));
await p.mouse.click(arcBox.x, arcBox.y); await p.waitForTimeout(200);
ok("arc click reaches the host", /interaction of/.test(await picked()), await picked());
const elBox = await p.locator('[data-layer="intervals"][data-track="elements"] rect').first().boundingBox();
await p.mouse.click(elBox.x + elBox.width / 2, elBox.y + elBox.height / 2); await p.waitForTimeout(200);
ok("interval click reaches the host", /^Selected: element/.test(await picked()), await picked());
const h0 = f.height;
const toggle = await p.locator('[data-layer="track"][data-track="interactions"] [data-hit^="toggle"]').boundingBox();
await p.mouse.click(toggle.x + toggle.width / 2, toggle.y + toggle.height / 2); await p.waitForTimeout(250);
const c1 = await stats();
ok("collapsing a track hides its content and shortens the plot", c1.arcs === 0 && c1.height === h0 - 80 && c1.tracks.length === 3, `${h0} -> ${c1.height}`);
const toggle2 = await p.locator('[data-layer="track"][data-track="interactions"] [data-hit^="toggle"]').boundingBox();
await p.mouse.click(toggle2.x + toggle2.width / 2, toggle2.y + toggle2.height / 2); await p.waitForTimeout(250);
ok("expanding it again restores it", (await stats()).arcs === d.interactions.length);
await p.click("button[aria-label='Zoom in']"); await p.waitForTimeout(250); const z = await stats();
ok("tracks follow zoom", z.arcs <= d.interactions.length && z.intervals.elements <= d.elements.length && widthOf(z.region) < widthOf(f.region), `arcs ${z.arcs}, elements ${z.intervals.elements}`);
await p.screenshot({ path: `${out}/${engine}_eBMD_zoomed_tracks.png`, fullPage: true });

// ---- genes
await open("locus=eBMD_L0356");
ok("top-ranked genes are emphasised", JSON.stringify(f.emphasised.sort()) === JSON.stringify([...d.topGenes].sort()), f.emphasised.join(", "));
const tssMarks = d.genes.filter((g) => g.end >= d.start && g.start <= d.end).reduce((s, g) => s + new Set(g.tss || []).size, 0);
ok("TSS markers drawn (one per TSS)", f.tss === tssMarks && f.tss > 0, `${f.tss} of ${tssMarks}`);
const gb = await p.locator('[data-layer="genes"] > g[data-gene="RSPO3"] [data-hit]').boundingBox();
await p.mouse.click(gb.x + gb.width / 2, gb.y + gb.height / 2); await p.waitForTimeout(200);
ok("gene click reaches the host", (await picked()) === "Selected: gene RSPO3", await picked());

// ---- export
const exp = await p.evaluate(async () => {
    const h = window.__plot.current; const svg = h.toSVG(); const size = h.getSize();
    const doc = new DOMParser().parseFromString(svg, "image/svg+xml");
    const png = await h.toPNG({ scale: 2 }); const bmp = await createImageBitmap(png);
    const png1 = await h.toPNG({ scale: 1 }); const bmp1 = await createImageBitmap(png1);
    // a few pixels must not be background
    const c = document.createElement("canvas"); c.width = bmp.width; c.height = bmp.height; const ctx = c.getContext("2d"); ctx.drawImage(bmp, 0, 0);
    const px = ctx.getImageData(0, 0, bmp.width, bmp.height).data; let ink = 0; for (let i = 0; i < px.length; i += 4 * 97) if (px[i] < 250 || px[i + 1] < 250 || px[i + 2] < 250) ink += 1;
    return {
        size, bytes: svg.length, parseError: doc.querySelector("parsererror") ? doc.querySelector("parsererror").textContent.slice(0, 120) : null,
        root: doc.documentElement.nodeName, xmlns: doc.documentElement.getAttribute("xmlns"), w: doc.documentElement.getAttribute("width"), hgt: doc.documentElement.getAttribute("height"),
        font: doc.documentElement.getAttribute("font-family"),
        assoc: doc.querySelectorAll('[data-layer="association"] > *').length, arcs: doc.querySelectorAll('[data-layer="arcs"] > g > path').length,
        intervals: doc.querySelectorAll('[data-layer="intervals"] rect').length, genes: doc.querySelectorAll('[data-layer="genes"] > g').length,
        skipped: doc.querySelectorAll('[data-export="skip"]').length, styled: doc.querySelectorAll("[style]").length, hitAttr: (svg.match(/data-hit=/g) || []).length,
        titles: [...doc.querySelectorAll('[data-layer="track"] > text')].map((t) => t.textContent),
        png: { bytes: png.size, type: png.type, w: bmp.width, h: bmp.height, ink }, png1: { w: bmp1.width, h: bmp1.height },
    };
});
ok("SVG export is a well-formed stand-alone document", !exp.parseError && exp.root === "svg" && exp.xmlns === "http://www.w3.org/2000/svg" && Number(exp.w) === exp.size.width && Number(exp.hgt) === exp.size.height && /sans-serif/.test(exp.font), `${exp.bytes} bytes, ${exp.w} x ${exp.hgt}`);
ok("SVG export holds every variant, arc, interval and gene", exp.assoc === 3865 && exp.arcs === d.interactions.length && exp.intervals === d.elements.length + d.credibleSets.length && exp.genes === 8, `variants ${exp.assoc}, arcs ${exp.arcs}, intervals ${exp.intervals}, genes ${exp.genes}`);
ok("SVG export leaves out hit areas, toggles and screen styles", exp.skipped === 0 && exp.styled === 0 && exp.hitAttr === 0 && exp.titles.length === 3, `titles: ${exp.titles.join(" / ")}`);
ok("PNG export has the requested size and is not blank", exp.png.type === "image/png" && exp.png.w === exp.size.width * 2 && exp.png.h === exp.size.height * 2 && exp.png1.w === exp.size.width && exp.png.ink > 200, `${exp.png.w} x ${exp.png.h}, ${exp.png.bytes} bytes, ${exp.png.ink} sampled inked pixels`);
for (const [label, ext] of [["Save as SVG", "svg"], ["Save as PNG", "png"]]) {
    const [dl] = await Promise.all([p.waitForEvent("download"), p.click(`button[aria-label='${label}']`)]);
    const file = path.join(out, `${engine}_export_eBMD_L0356.${ext}`); await dl.saveAs(file);
    ok(`${ext.toUpperCase()} button downloads a file named after fileName`, dl.suggestedFilename() === `eBMD_L0356.${ext}` && fs.statSync(file).size > 10000, `${dl.suggestedFilename()}, ${fs.statSync(file).size} bytes`);
}

// ---- width
await p.setViewportSize({ width: 600, height: 900 }); await p.waitForTimeout(400);
ok("follows its container when no width is given", (await stats()).width < 620, (await stats()).width);
await p.setViewportSize({ width: 1100, height: 1000 });
await open("locus=eBMD_L0356&fixed=700"); ok("keeps a given width", (await stats()).width === 700, (await stats()).width);

// ---- many variants
for (const n of [20000]) {
    const times = [];
    for (let i = 0; i < 3; i += 1) { await p.goto(`${BASE}/?perf=${n}`); await p.waitForFunction(() => window.__renderMs !== undefined, null, { timeout: 60000 }); times.push(Math.round(await p.evaluate(() => window.__renderMs))); }
    const s = await stats();
    const t0 = Date.now(); await p.click("button[aria-label='Zoom in']"); await p.waitForFunction((w) => document.querySelector("#region").innerText.length && document.querySelectorAll('[data-layer="association"] > *').length < w, s.assoc + 1); const zoomMs = Date.now() - t0;
    ok(`${n} variants are all drawn`, s.assoc === n, `first render ${times.join(", ")} ms (three runs); zoom ${zoomMs} ms`);
}

// 0.3.5: ldLegendTitle names the reference in the legend and the default tooltip, and the legend widens to fit it
{
    await p.goto(`${BASE}/?locus=eBMD_L0356&ldLegendTitle=${encodeURIComponent("r² to locus lead")}`); await p.waitForSelector("svg[role=img]"); await p.waitForTimeout(400);
    const lg = await p.evaluate(() => { const g = document.querySelector('[data-layer="legend"]'); const t = g.querySelector("text"); const r = g.querySelector("rect");
        return { text: t.textContent, textW: t.getBBox().width, textX: t.getBBox().x, boxX: r.getBBox().x, boxW: r.getBBox().width }; });
    ok("0.3.5 legend title of its own, inside its box", lg.text === "r² to locus lead" && lg.textX + lg.textW <= lg.boxX + lg.boxW - 2, JSON.stringify(lg));
    const top = await p.evaluate(() => { let best = null; for (const e of document.querySelectorAll('[data-layer="association"] > *')) { const r = e.getBoundingClientRect(); if (!best || r.top < best.top) best = { x: r.left + r.width / 2, y: r.top + r.height / 2, top: r.top }; } return best; });
    await p.mouse.move(top.x, top.y); await p.waitForTimeout(200);
    const tip2 = await p.locator("[role=tooltip]").innerText().catch(() => "");
    ok("0.3.5 default tooltip uses the legend title", /r² to locus lead: /.test(tip2) && !/r² to reference/.test(tip2), tip2.replace(/\n/g, " | "));
}

// 0.3.6: below narrowWidth (600 px) the buttons sit in a row above the plot and the credible-set legend is stacked under
// the r² legend when the panel has room for both (else it stays beside it); at desktop width both stay as before. Hover
// still finds the point under the pointer and the tooltip sits beside it.
for (const [q, w, want] of [["locus=eBMD_L0356", 390, "above", "under"], ["spec=fig6b_DKK1", 390, "above", "beside"],
    ["spec=fig6b_DKK1", 900, "over", "beside"], ["locus=eBMD_L0356", 900, "over", "beside"]]) {
    await p.goto(`${BASE}/?${q}&fixed=${w}`); await p.waitForSelector("svg[role=img]"); await p.waitForTimeout(500);
    const g = await p.evaluate(() => {
        const svg = document.querySelector("svg[role=img]").getBoundingClientRect();
        const c = document.querySelector("[data-controls]");
        const btns = [...c.querySelectorAll("button")].map((b) => b.getBoundingClientRect());
        const box = (sel) => { const r = document.querySelector(sel)?.getBoundingClientRect(); return r ? { top: r.top, bottom: r.bottom, left: r.left, right: r.right } : null; };
        return { mode: c.getAttribute("data-controls"), svgTop: svg.top, btnBottom: Math.max(...btns.map((b) => b.bottom)),
            ld: box('[data-layer="legend"] rect'), sets: box('[data-layer="set-legend"] rect'),
            hitBtn: btns.some((b) => { const s = document.querySelector('[data-layer="set-legend"] rect')?.getBoundingClientRect(); return s && b.left < s.right && s.left < b.right && b.top < s.bottom && s.top < b.bottom; }) };
    });
    ok(`0.3.6 ${q} width ${w}: buttons ${want} the plot`, g.mode === want && (want === "over" || g.btnBottom <= g.svgTop + 0.5), JSON.stringify(g));
    ok(`0.3.6 ${q} width ${w}: no button on the credible-set legend`, g.sets && !g.hitBtn, JSON.stringify(g.sets));
    // 0.3.7: on narrow plots the layout is chosen by the points it would cover (checked below); at desktop width it is fixed
    if (want === "over") ok(`0.3.6 ${q} width ${w}: set legend beside the r² legend`, Math.abs(g.sets.top - g.ld.top) < 1 && g.sets.left > g.ld.right);
    const top = await p.evaluate(() => { let best = null; for (const e of document.querySelectorAll('[data-layer="association"] > *')) { const r = e.getBoundingClientRect(); if (r.width && (!best || r.top < best.top)) best = { x: r.left + r.width / 2, y: r.top + r.height / 2, top: r.top }; } return best; });
    await p.mouse.move(top.x, top.y); await p.waitForTimeout(200);
    const tipBox = await p.locator("[role=tooltip]").boundingBox().catch(() => null);
    ok(`0.3.6 ${q} width ${w}: hover finds the top point and the tooltip sits beside it`, tipBox && Math.abs(tipBox.y - (top.y + 12)) < 3, JSON.stringify({ tipBox, top }));
}

// 0.3.7: at phone widths no legend box covers any plotted point of the association panel, in the demo loci, the specs
// with credible sets and a synthetic case built so that every layout at the top of the panel would cover points
// Firefox's getBoundingClientRect of a stroked path includes the stroke's miter at sharp corners (about 1.5 px around
// the reference diamond), so there a box counts as covering a point only when they overlap by more than that
const TOL = engine === "firefox" ? 1.5 : 0;
const covered = () => p.evaluate((TOL) => {
    const boxes = [...document.querySelectorAll('[data-layer="legend"] > rect, [data-layer="set-legend"] > rect')].map((r) => r.getBoundingClientRect());
    const pts = [...document.querySelectorAll('[data-layer="association"] > *')].map((e) => e.getBoundingClientRect()).filter((r) => r.width > 0);
    const hit = pts.filter((q) => boxes.some((b) => q.left + TOL < b.right && b.left + TOL < q.right && q.top + TOL < b.bottom && b.top + TOL < q.bottom));
    // 0.3.9: no zoom or export button over a legend (on desktop the buttons sit over the panel's top-right corner)
    const btns = [...document.querySelectorAll("[data-controls] button")].map((x) => x.getBoundingClientRect());
    const onLegend = btns.filter((q) => boxes.some((b) => q.left < b.right && b.left < q.right && q.top < b.bottom && b.top < q.bottom)).length;
    return { boxes: boxes.length, points: pts.length, covered: hit.length, onLegend, first: hit[0] ? [Math.round(hit[0].left), Math.round(hit[0].top)] : null };
}, TOL);
// 0.3.8: the same at desktop widths, and for a dense wide case like the atlas locus eBMD_L0179 (spec dense_wide);
// Fig. 6c has no association panel, so no legends
for (const q of ["locus=eBMD_L0356", "locus=Ap-LM_L0225", "locus=Ap-LM_L0363", "spec=fig6b_DKK1", "spec=narrow_legends", "spec=dense_wide"]) {
    for (const w of [320, 390, 480, 900, 1100, 1400]) {
        await p.goto(`${BASE}/?${q}&fixed=${w}`); await p.waitForSelector("svg[role=img]"); await p.waitForTimeout(400);
        const c = await covered();
        ok(`0.3.7/0.3.8 ${q} width ${w}: no legend covers a plotted point`, c.boxes >= 1 && c.points > 0 && c.covered === 0, JSON.stringify(c));
        ok(`0.3.9 ${q} width ${w}: no button over a legend`, c.onLegend === 0, JSON.stringify(c));
    }
}
// legendPlacement=fixed keeps the fixed layout at any width (figures that must not move)
await p.goto(`${BASE}/?spec=narrow_legends&fixed=900&legendPlacement=fixed`); await p.waitForSelector("svg[role=img]"); await p.waitForTimeout(400);
ok("0.3.8 spec=narrow_legends width 900, legendPlacement=fixed: fixed layout", await p.evaluate(() => {
    const a = document.querySelector('[data-layer="legend"] > rect').getBBox(), b = document.querySelector('[data-layer="set-legend"] > rect').getBBox();
    return Math.abs(a.y - b.y) < 0.5 && b.x > a.x + a.width; }));

console.log("errors:", [...new Set(errs)]);
console.log(failed ? `${failed} FAILED` : "all passed");
await b.close();
process.exit(failed || errs.length ? 1 : 0);
