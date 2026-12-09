import { describe, expect, it } from "vitest";
import { clampRegion, formatMb, ldColor, linear, packGenes, ticks, zoomRegion, NO_LD_COLOR, REF_COLOR } from "../src/scale.js";

describe("linear", () => {
    it("maps and inverts", () => {
        const f = linear([100, 200], [0, 50]);
        expect(f(150)).toBe(25);
        expect(f.invert(25)).toBe(150);
    });
    it("does not divide by zero on an empty domain", () => {
        expect(linear([5, 5], [0, 10])(5)).toBe(0);
    });
});

describe("ticks", () => {
    it("gives round values inside the range", () => {
        expect(ticks(0, 10, 5)).toEqual([0, 2, 4, 6, 8, 10]);
        expect(ticks(126838737, 127733840, 6)).toEqual([127000000, 127200000, 127400000, 127600000]);
    });
    it("handles fractions without rounding noise", () => {
        expect(ticks(0, 1, 5)).toEqual([0, 0.2, 0.4, 0.6, 0.8, 1]);
    });
});

describe("ldColor", () => {
    it("bins r2 with the lower bound inclusive", () => {
        expect(ldColor(0)).toBe("#357ebd");
        expect(ldColor(0.19)).toBe("#357ebd");
        expect(ldColor(0.2)).toBe("#46b8da");
        expect(ldColor(0.8)).toBe("#d43f3a");
        expect(ldColor(1)).toBe("#d43f3a");
    });
    it("uses grey for missing r2 and purple for the reference", () => {
        expect(ldColor(null)).toBe(NO_LD_COLOR);
        expect(ldColor(undefined)).toBe(NO_LD_COLOR);
        expect(ldColor(0.5, true)).toBe(REF_COLOR);
    });
});

describe("packGenes", () => {
    it("puts overlapping genes on different rows and reuses rows", () => {
        const { genes, rows } = packGenes([
            { name: "A", start: 0, end: 100 }, { name: "B", start: 50, end: 150 }, { name: "C", start: 200, end: 300 },
        ]);
        expect(rows).toBe(2);
        expect(genes.map((g) => [g.name, g.row])).toEqual([["A", 0], ["B", 1], ["C", 0]]);
    });
    it("accounts for label width", () => {
        const { rows } = packGenes([{ name: "A", start: 0, end: 10 }, { name: "B", start: 20, end: 30 }], () => 100);
        expect(rows).toBe(2);
    });
    // 0.3.3: TSS marks and labels drawn above a gene reach the names of the row above
    const label40 = () => 40;   // names 40 bp wide, centred on the gene
    it("keeps the TSS band of a gene clear of the name in the row above", () => {
        // A on row 0 has its name at 30-70; B overlaps A, so it cannot share row 0; its TSS label spans 55-75
        const genes = [{ name: "A", start: 0, end: 100 }, { name: "B", start: 50, end: 400, up: [[55, 75]] }];
        const without = packGenes(genes, label40);
        expect(without.genes.map((g) => g.row)).toEqual([0, 1]);
        const r = packGenes(genes, label40, 0, (g) => g.up || []);
        expect(r.genes.map((g) => [g.name, g.row])).toEqual([["A", 0], ["B", 2]]);
        expect(r.rows).toBe(3);
    });
    it("leaves a gene on the next row when its TSS band does not reach a name above", () => {
        const r = packGenes([{ name: "A", start: 0, end: 100 }, { name: "B", start: 50, end: 400, up: [[150, 170]] }], label40, 0, (g) => g.up || []);
        expect(r.genes.map((g) => g.row)).toEqual([0, 1]);
    });
    it("keeps a name clear of the TSS band of the gene in the row below", () => {
        // B (row 1) has a TSS label at 250-260; C would fit on row 0 after A, but its name (230-270) would run into it
        const genes = [{ name: "A", start: 0, end: 100 }, { name: "B", start: 50, end: 300, up: [[250, 260]] }, { name: "C", start: 230, end: 270 }];
        const r = packGenes(genes, label40, 0, (g) => g.up || []);
        expect(r.genes.map((g) => [g.name, g.row])).toEqual([["A", 0], ["B", 1], ["C", 2]]);
        // without B's label, C goes back to row 0
        const plain = packGenes(genes.map(({ up, ...g }) => g), label40, 0, (g) => g.up || []);
        expect(plain.genes.find((g) => g.name === "C").row).toBe(0);
    });
    it("is the same as before without TSS bands, and independent of the input order", () => {
        const genes = [{ name: "A", start: 0, end: 100 }, { name: "B", start: 50, end: 150 }, { name: "C", start: 200, end: 300 }];
        expect(packGenes(genes, label40, 5, () => []).genes.map((g) => g.row)).toEqual(packGenes(genes, label40, 5).genes.map((g) => g.row));
        const withUp = [...genes, { name: "D", start: 60, end: 260, up: [[90, 110]] }];
        const a = packGenes(withUp, label40, 0, (g) => g.up || []), b = packGenes([...withUp].reverse(), label40, 0, (g) => g.up || []);
        expect(b.genes.map((g) => [g.name, g.row]).sort()).toEqual(a.genes.map((g) => [g.name, g.row]).sort());
    });
});

describe("regions", () => {
    it("clamps to the allowed range and keeps the width", () => {
        expect(clampRegion([-50, 150], [0, 1000], 10)).toEqual([0, 200]);
        expect(clampRegion([900, 1100], [0, 1000], 10)).toEqual([800, 1000]);
        expect(clampRegion([0, 5000], [0, 1000], 10)).toEqual([0, 1000]);
    });
    it("zooms around a point", () => {
        expect(zoomRegion([0, 100], 0.5, 50)).toEqual([25, 75]);
        expect(zoomRegion([0, 100], 0.5, 0)).toEqual([0, 50]);
    });
    it("formats megabases by span", () => {
        expect(formatMb(127147129, 895103)).toBe("127.15");
        expect(formatMb(127147129, 5000)).toBe("127.1471");
    });
});
