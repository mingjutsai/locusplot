// A figure panel like Fig. 6c of the MSK 3D Epigenome Atlas manuscript, drawn in Node from the demo data:
// interactions between candidate elements and the promoters of IGF1R in myoblasts, with the high-confidence ones
// labelled, the lead fine-mapped variant as a marker and the TSSs in contact emphasised.
//   npm run build && node examples/fig6c.mjs [font.ttf]
// Writes examples/fig6c.spec.json (the props, usable with the command-line tool), docs/figure_panel.svg (85 mm wide)
// and docs/figure_panel.png (300 dpi; needs the optional dependency @resvg/resvg-js).
import fs from "fs";
import path from "path";
import { renderPng, renderSvg } from "../dist/static.js";
import { figureProps } from "../demo/props.js";

const here = path.dirname(new URL(import.meta.url).pathname);
const data = JSON.parse(fs.readFileSync(path.join(here, "../demo/data/Ap-LM_L0225.json")));
const props = { ...figureProps(data, { width: 640, panelLabel: "c" }), fontScale: 1.1 };
fs.writeFileSync(path.join(here, "fig6c.spec.json"), JSON.stringify(props, null, 1));

const font = process.argv[2];                     // embedded in the SVG and used for the PNG
// for the PNG only, a sans-serif family found on the machine when no font is given (resvg does not read embedded
// fonts); regular, bold and italic files so that the panel letter and the gene names keep their style
const FAMILIES = [
    ["Liberation Sans", "/usr/share/fonts/truetype/liberation/LiberationSans-", ["Regular", "Bold", "Italic", "BoldItalic"]],
    ["DejaVu Sans", "/usr/share/fonts/truetype/dejavu/DejaVuSans", ["", "-Bold", "-Oblique", "-BoldOblique"]],
];
const found = FAMILIES.map(([name, stem, faces]) => [name, faces.map((f) => `${stem}${f}.ttf`).filter((f) => fs.existsSync(f))]).find(([, files]) => files.length);
const pngFonts = font ? [font] : found ? found[1] : [];
const fontFace = font ? { family: path.basename(font).replace(/\.[^.]+$/, ""), src: `data:font/ttf;base64,${fs.readFileSync(font).toString("base64")}` } : undefined;
const svg = renderSvg(props, { widthMm: 85, fontFace });
fs.writeFileSync(path.join(here, "../docs/figure_panel.svg"), svg.svg);
console.log(`docs/figure_panel.svg: ${svg.size.widthMm.toFixed(0)} x ${svg.size.heightMm.toFixed(1)} mm`);
try {
    const png = await renderPng(props, { widthMm: 85, dpi: 300, fontFiles: pngFonts, defaultFontFamily: font ? fontFace.family : found?.[0] });
    fs.writeFileSync(path.join(here, "../docs/figure_panel.png"), png.png);
    console.log(`docs/figure_panel.png: ${png.width} x ${png.height} px at ${png.dpi} dpi`);
} catch (e) { console.log(`PNG skipped: ${e.message}`); }
