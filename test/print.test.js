import { describe, expect, it } from "vitest";
import zlib from "zlib";

const zlibCrc = (b) => (zlib.crc32 ? zlib.crc32(b) >>> 0 : null)?.toString(16).padStart(8, "0");
import { fontFaceRule, pngDimensions, pngDpi, printSize, setPngDpi, svgDocument } from "../src/export.js";

// smallest valid PNG: 1 x 1 grey pixel (signature, IHDR, IDAT, IEND)
const PNG = Uint8Array.from(Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAAAAAA6fptVAAAACklEQVR4nGNgAAAAAgABSK+kcQAAAABJRU5ErkJggg==", "base64"));

describe("printSize", () => {
    it("turns a width in mm and a resolution into pixels", () => {
        const s = printSize({ widthMm: 170, dpi: 300 }, 900, 600);
        expect(s.widthPx).toBe(2008);
        expect(s.heightPx).toBe(1339);
        expect(s.heightMm).toBeCloseTo(113.333, 3);
        expect(s.scale).toBeCloseTo(2008 / 900, 9);
    });
    it("takes inches, and otherwise the plot's own width at 96 pixels per inch", () => {
        expect(printSize({ widthIn: 2, dpi: 600 }, 100, 50).widthPx).toBe(1200);
        const own = printSize({ dpi: 300 }, 960, 480);
        expect(own.widthIn).toBe(10);
        expect(own.widthPx).toBe(3000);
    });
});

describe("PNG resolution", () => {
    it("is written into the file and read back", () => {
        const out = setPngDpi(PNG, 300);
        expect(pngDpi(PNG)).toBeNull();
        expect(pngDpi(out)).toBe(300);
        expect(out.length).toBe(PNG.length + 21);
        expect(pngDimensions(out)).toEqual({ width: 1, height: 1 });
    });
    it("replaces an existing resolution", () => {
        const twice = setPngDpi(setPngDpi(PNG, 300), 600);
        expect(pngDpi(twice)).toBe(600);
        expect(twice.length).toBe(PNG.length + 21);
    });
    it("comes right after the header chunk, with a valid CRC", () => {
        const out = setPngDpi(PNG, 72);
        expect(String.fromCharCode(...out.subarray(37, 41))).toBe("pHYs");
        // CRC of "pHYs" + data at 72 dpi (2835 pixels per metre, unit metre), computed independently with zlib
        expect(Buffer.from(out.subarray(50, 54)).toString("hex")).toBe(zlibCrc(out.subarray(37, 50)));
        expect(() => setPngDpi(new Uint8Array(20), 300)).toThrow(/not a PNG/);
    });
});

describe("svgDocument for print", () => {
    it("writes the size in mm and keeps the viewBox in plot pixels", () => {
        const doc = svgDocument({ width: 900, height: 600, body: "", size: printSize({ widthMm: 170 }, 900, 600) });
        expect(doc).toContain('width="170.00mm" height="113.33mm" viewBox="0 0 900 600"');
    });
    it("embeds a font and names it first", () => {
        const face = { family: "Liberation Sans", src: "data:font/ttf;base64,AAEAAA==" };
        const doc = svgDocument({ width: 10, height: 10, body: "", fontFace: face });
        expect(doc).toContain("<defs><style>@font-face{font-family:'Liberation Sans';src:url(data:font/ttf;base64,AAEAAA==) format('truetype')");
        expect(doc).toContain(`font-family="'Liberation Sans', Arial, Helvetica, sans-serif"`);
    });
    it("guesses the font format from a data URL", () => {
        expect(fontFaceRule({ family: "A", src: "data:font/woff2;base64,xx" })).toContain("format('woff2')");
        expect(fontFaceRule([{ family: "A", src: "data:font/otf;base64,xx" }, { family: "A", src: "data:font/ttf;base64,yy", style: "italic" }]))
            .toMatch(/format\('opentype'\).*font-style:italic/);
    });
});
