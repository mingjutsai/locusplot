import { chromium } from "playwright";
import fs from "fs";
import { ldColor } from "../../src/scale.js";
const out = process.env.SHOTS || "/tmp";
const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: 1100, height: 900 } });
const errs = []; p.on("pageerror", (e) => errs.push(e.message.slice(0, 200))); p.on("console", (m) => m.type() === "error" && errs.push(m.text().slice(0, 200)));
const ok = (n, c, x = "") => console.log((c ? "PASS " : "FAIL ") + n + (x ? " | " + x : ""));
const stats = () => p.evaluate(() => {
    const q = (s) => [...document.querySelectorAll(s)];
    const fills = {}; for (const e of q('[data-layer="association"] > *')) { const f = e.getAttribute("fill"); fills[f] = (fills[f] || 0) + 1; }
    return { assoc: q('[data-layer="association"] > *').length, pip: q('[data-layer="pip"] > *').length, genes: q('[data-layer="genes"] > g').length, fills, region: document.querySelector("#region")?.innerText };
});
for (const locus of ["eBMD_L0356", "Ap-LM_L0363"]) {
    await p.goto(`http://localhost:5181/?locus=${locus}`); await p.waitForSelector("svg[role=img]"); await p.waitForTimeout(500);
    const s = await stats(); console.log(locus, JSON.stringify(s));
    await p.screenshot({ path: `${out}/${locus}.png` });
}
await p.goto("http://localhost:5181/?locus=eBMD_L0356"); await p.waitForSelector("svg[role=img]");
const s0 = await stats();
ok("all variants drawn", s0.assoc === 3865, `${s0.assoc}`); ok("PIP points drawn", s0.pip === 15, `${s0.pip}`); ok("genes drawn", s0.genes === 8, `${s0.genes}`);
const data = JSON.parse(fs.readFileSync(new URL("../../demo/data/eBMD_L0356.json", import.meta.url)));
const expect = {}; for (const v of data.variants) { const c = ldColor(v.r2, v.ref); expect[c] = (expect[c] || 0) + 1; }
ok("colour of every point follows its r2", JSON.stringify(Object.entries(s0.fills).sort()) === JSON.stringify(Object.entries(expect).sort()), JSON.stringify(s0.fills));
await p.click("button[aria-label='Zoom in']"); await p.waitForTimeout(200); const s1 = await stats();
const widthOf = (r) => { const [a, b] = r.split(":")[1].split("–").map((x) => Number(x.replace(/,/g, ""))); return b - a; };
ok("zoom in halves the window", Math.abs(widthOf(s1.region) / widthOf(s0.region) - 0.5) < 0.01, s1.region);
const box = await p.locator("svg[role=img]").boundingBox();
await p.mouse.move(box.x + 500, box.y + 150); await p.mouse.down(); await p.mouse.move(box.x + 350, box.y + 150, { steps: 6 }); await p.mouse.up(); await p.waitForTimeout(200);
const s2 = await stats(); ok("drag pans", s2.region !== s1.region, s2.region);
await p.click("text=reset"); await p.waitForTimeout(200); ok("reset shows the whole locus", (await stats()).region === s0.region);
// hover and click the lead variant (highest point)
const lead = await p.evaluate(() => { let best = null; for (const e of document.querySelectorAll('[data-layer="association"] > *')) { const b = e.getBoundingClientRect(); if (!best || b.top < best.top) best = { x: b.left + b.width / 2, y: b.top + b.height / 2, top: b.top }; } return best; });
await p.mouse.move(lead.x, lead.y); await p.waitForTimeout(200);
const tip = await p.locator("[role=tooltip]").innerText().catch(() => "");
ok("tooltip on hover", /-log10 P/.test(tip), tip.replace(/\n/g, " | "));
await p.mouse.click(lead.x, lead.y); await p.waitForTimeout(200);
ok("click selects a variant", (await p.locator("#picked").innerText()).startsWith("Selected: "), await p.locator("#picked").innerText());
await p.screenshot({ path: `${out}/eBMD_selected.png` });
await p.mouse.dblclick(box.x + 500, box.y + 150); await p.waitForTimeout(200); ok("double-click zooms in", (await stats()).region !== s0.region);
await p.setViewportSize({ width: 600, height: 900 }); await p.waitForTimeout(400);
ok("resizes with its container", (await p.locator("svg[role=img]").getAttribute("width")) < 620, await p.locator("svg[role=img]").getAttribute("width"));
console.log("errors:", [...new Set(errs)]);
await b.close();
