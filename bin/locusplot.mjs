#!/usr/bin/env node
// locusplot render spec.json -o out.svg [--png out.png] [--dpi 300] [--width-mm 170] [--font file.ttf ...] [--transparent]
// --font may be given several times (regular, bold, italic files of one family); the files are embedded in the SVG and
// used for the PNG.
// spec.json holds the component's props (chrom, start, end, variants, genes, tracks, ... and width in plot pixels).
import fs from "fs";
import path from "path";
import { renderPng, renderSvg } from "../dist/static.js";

const usage = `usage: locusplot render <spec.json> -o <out.svg> [--png <out.png>] [--dpi 300] [--width-mm <mm> | --width-in <in>]
                        [--font <file.ttf|otf|woff2> [--font-family <name>]] [--transparent] [--title <text>]`;
const args = process.argv.slice(2);
if (args[0] !== "render" || !args[1]) { console.error(usage); process.exit(2); }
const opt = (name, def) => { const i = args.indexOf(name); return i > 0 ? args[i + 1] : def; };
const flag = (name) => args.includes(name);
const spec = JSON.parse(fs.readFileSync(args[1], "utf8"));
const out = opt("-o"), pngOut = opt("--png");
if (!out && !pngOut) { console.error(usage); process.exit(2); }
// family (name ID 1) and subfamily (name ID 2) from a TrueType/OpenType file's name table
function fontNames(file) {
    const names = {};
    try {
        const b = fs.readFileSync(file);
        const n = b.readUInt16BE(4);
        for (let i = 0; i < n; i += 1) {
            const rec = 12 + 16 * i;
            if (b.toString("latin1", rec, rec + 4) !== "name") continue;
            const off = b.readUInt32BE(rec + 8), count = b.readUInt16BE(off + 2), strings = off + b.readUInt16BE(off + 4);
            for (let j = 0; j < count; j += 1) {
                const r = off + 6 + 12 * j;
                const [platform, , , nameId, len, at] = [0, 2, 4, 6, 8, 10].map((k) => b.readUInt16BE(r + k));
                if ((nameId !== 1 && nameId !== 2) || names[nameId]) continue;
                const raw = Buffer.from(b.subarray(strings + at, strings + at + len));
                names[nameId] = platform === 3 || platform === 0 ? raw.swap16().toString("utf16le") : raw.toString("latin1");
            }
        }
    } catch { /* not a font we can read */ }
    return { family: names[1] || null, sub: names[2] || "" };
}

const fonts = args.flatMap((a, i) => (a === "--font" && args[i + 1] ? [args[i + 1]] : []));
const fontFace = fonts.length ? fonts.map((f) => {
    const n = fontNames(f);
    return {
        family: opt("--font-family", n.family || path.basename(f).replace(/\.[^.]+$/, "")),
        src: `data:font/${path.extname(f).slice(1)};base64,${fs.readFileSync(f).toString("base64")}`,
        weight: /bold/i.test(n.sub) ? "bold" : "normal", style: /italic|oblique/i.test(n.sub) ? "italic" : "normal",
    };
}) : undefined;
const common = {
    background: flag("--transparent") ? null : "#ffffff", title: opt("--title"), fontFace,
    widthMm: opt("--width-mm") ? Number(opt("--width-mm")) : undefined, widthIn: opt("--width-in") ? Number(opt("--width-in")) : undefined,
};
if (out) {
    const r = renderSvg(spec, common);
    fs.writeFileSync(out, r.svg);
    console.log(`${out}: ${r.width} x ${r.height} plot pixels${r.size ? `, ${r.size.widthMm.toFixed(1)} x ${r.size.heightMm.toFixed(1)} mm` : ""}`);
}
if (pngOut) {
    const r = await renderPng(spec, { ...common, fontFace: undefined, dpi: Number(opt("--dpi", 300)), fontFiles: fonts,
        defaultFontFamily: fontFace?.[0].family });
    fs.writeFileSync(pngOut, r.png);
    console.log(`${pngOut}: ${r.width} x ${r.height} px at ${r.dpi} dpi`);
}
