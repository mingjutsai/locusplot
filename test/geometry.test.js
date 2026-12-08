import { describe, expect, it } from "vitest";
import { SET_SHAPES, anchorMid, arcGeometry, leadVariants, markerPath, packIntervals, setShapes, weightScale } from "../src/geometry.js";

describe("arcGeometry", () => {
    it("joins the two anchors on the baseline", () => {
        const g = arcGeometry(100, 300, 50, 40);
        expect(g.d).toBe("M100.00,50.00A100.00,40.00 0 0 1 300.00,50.00");
        expect(g.apex).toEqual([200, 10]);
    });
    it("does not depend on the order of the anchors", () => {
        expect(arcGeometry(300, 100, 50, 40).d).toBe(arcGeometry(100, 300, 50, 40).d);
    });
    it("is lower for short arcs and never below the minimum height", () => {
        expect(arcGeometry(100, 140, 50, 40).ry).toBeCloseTo(9);
        expect(arcGeometry(100, 102, 50, 40).ry).toBe(5);
        expect(arcGeometry(0, 1000, 50, 40).ry).toBe(40);
    });
    it("stays inside a track lower than the minimum height", () => {
        expect(arcGeometry(100, 102, 50, 3).ry).toBe(3);
    });
});

describe("anchorMid", () => {
    it("takes positions and intervals", () => {
        expect(anchorMid(10)).toBe(10);
        expect(anchorMid([10, 20])).toBe(15);
    });
});

describe("weightScale", () => {
    it("maps the range of the weights to 0..1", () => {
        const w = weightScale([2, 4, 6]);
        expect([w(2), w(4), w(6)]).toEqual([0, 0.5, 1]);
    });
    it("uses a given domain and clamps", () => {
        const w = weightScale([2, 4, 6], [0, 4]);
        expect([w(2), w(6), w(-1)]).toEqual([0.5, 1, 0]);
    });
    it("gives the fallback for missing weights and 1 when all weights are equal", () => {
        expect(weightScale([1, null, 3])(null)).toBe(0.6);
        expect(weightScale([])(5)).toBe(0.6);
        expect(weightScale([3, 3])(3)).toBe(1);
    });
});

describe("packIntervals", () => {
    it("keeps intervals that do not overlap on one row", () => {
        const p = packIntervals([{ start: 30, end: 40 }, { start: 0, end: 10 }]);
        expect(p.rows).toBe(1);
        expect(p.items.map((i) => i.start)).toEqual([0, 30]);
    });
    it("moves overlapping intervals to further rows and reuses rows", () => {
        const p = packIntervals([{ start: 0, end: 10, id: "a" }, { start: 5, end: 15, id: "b" }, { start: 12, end: 20, id: "c" }, { start: 8, end: 9, id: "d" }]);
        expect(p.rows).toBe(3);
        expect(Object.fromEntries(p.items.map((i) => [i.id, i.row]))).toEqual({ a: 0, b: 1, d: 2, c: 0 });
    });
    it("counts the gap", () => {
        expect(packIntervals([{ start: 0, end: 10 }, { start: 12, end: 20 }], 5).rows).toBe(2);
        expect(packIntervals([]).rows).toBe(0);
    });
});

describe("credible-set markers", () => {
    it("gives each set its own shape and reuses shapes past the end", () => {
        const m = setShapes(["a", "b", "c"]);
        expect([m.get("a"), m.get("b"), m.get("c")]).toEqual(SET_SHAPES.slice(0, 3));
        const many = setShapes([...Array(SET_SHAPES.length + 1).keys()]);
        expect(many.get(SET_SHAPES.length)).toBe(SET_SHAPES[0]);
    });
    it("draws every shape as a closed path around the centre", () => {
        for (const s of [...SET_SHAPES, "circle"]) {
            const d = markerPath(s, 10, 20, 4);
            expect(d.startsWith("M")).toBe(true);
            expect(d.endsWith("Z")).toBe(true);
            expect(d).not.toMatch(/NaN/);
        }
        expect(markerPath("square", 10, 20, 10)).toBe("M1,11H19V29H1Z");
    });
    it("finds the lead variant of each set", () => {
        const v = [
            { id: "a", cs: 1, pip: 0.2, logP: 9 }, { id: "b", cs: 1, pip: 0.7, logP: 5 }, { id: "c", cs: 2, pip: 0.5, logP: 3 },
            { id: "d", cs: 2, pip: 0.5, logP: 8 }, { id: "e", pip: 0.9, logP: 50 }, { id: "f", cs: null, pip: 1 },
        ];
        const lead = leadVariants(v);
        expect([...lead.keys()]).toEqual([1, 2]);
        expect(lead.get(1).id).toBe("b");
        expect(lead.get(2).id).toBe("d");
    });
});
