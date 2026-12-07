import { describe, expect, it } from "vitest";
import { pngSize, svgDocument } from "../src/export.js";

describe("svgDocument", () => {
    const doc = svgDocument({ width: 800, height: 400, body: '<circle r="3"/>', title: 'Plot of "A" & <B>' });
    it("is a stand-alone SVG file", () => {
        expect(doc.startsWith('<?xml version="1.0" encoding="UTF-8"?>')).toBe(true);
        expect(doc).toContain('xmlns="http://www.w3.org/2000/svg"');
        expect(doc).toContain('width="800" height="400" viewBox="0 0 800 400"');
        expect(doc.trim().endsWith("</svg>")).toBe(true);
    });
    it("sets a font family with generic fallbacks, a background and the content", () => {
        expect(doc).toContain('font-family="Arial, Helvetica, sans-serif"');
        expect(doc).toContain('<rect width="800" height="400" fill="#ffffff"/>');
        expect(doc).toContain('<circle r="3"/>');
    });
    it("escapes the title", () => {
        expect(doc).toContain("<title>Plot of &quot;A&quot; &amp; &lt;B&gt;</title>");
    });
    it("leaves out the background when asked", () => {
        expect(svgDocument({ width: 10, height: 10, body: "", background: null })).not.toContain("<rect");
    });
});

describe("pngSize", () => {
    it("scales and rounds", () => {
        expect(pngSize(900, 601, 2)).toEqual({ width: 1800, height: 1202 });
        expect(pngSize(333, 100, 1.5)).toEqual({ width: 500, height: 150 });
        expect(pngSize(10, 10)).toEqual({ width: 20, height: 20 });
    });
});
