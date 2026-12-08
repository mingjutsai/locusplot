import { describe, expect, it } from "vitest";
import {
    SET_SHAPES, anchorMid, arcGeometry, estimateTextWidth, leadVariants, markerPath, normalizeTss, packIntervals, placeLabels, setShapes, weightScale,
} from "../src/geometry.js";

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

describe("estimateTextWidth", () => {
    it("grows with the text and the font size", () => {
        expect(estimateTextWidth("ABCD", 10)).toBeCloseTo(22);
        expect(estimateTextWidth("ABCD", 20)).toBeCloseTo(44);
        expect(estimateTextWidth(undefined, 10)).toBe(0);
    });
});

describe("normalizeTss", () => {
    it("takes numbers and objects, sorts and drops duplicates, keeping the emphasised one", () => {
        expect(normalizeTss([300, { pos: 100, label: "a" }, 300, { pos: 300, emphasis: true }, { pos: "x" }])).toEqual([
            { pos: 100, label: "a" }, { pos: 300, emphasis: true },
        ]);
        expect(normalizeTss(undefined)).toEqual([]);
    });
});

describe("placeLabels", () => {
    it("keeps labels that do not collide where they are", () => {
        expect(placeLabels([{ x: 0, y: 50, width: 20 }, { x: 100, y: 50, width: 20 }], 10)).toEqual([50, 50]);
    });
    it("moves a colliding label up by one line", () => {
        expect(placeLabels([{ x: 0, y: 50, width: 40 }, { x: 10, y: 48, width: 40 }], 10)).toEqual([50, 38]);
    });
    it("leaves out a label that would rise above the top", () => {
        expect(placeLabels([{ x: 0, y: 50, width: 40 }, { x: 10, y: 48, width: 40 }], 10, 4, { top: 45 })).toEqual([50, null]);
    });
    it("draws a repeated text once when the copies are close", () => {
        const l = [{ x: 0, y: 50, width: 40, text: "3.2×" }, { x: 4, y: 50, width: 40, text: "3.2×" }, { x: 200, y: 50, width: 40, text: "3.2×" }];
        expect(placeLabels(l, 10)).toEqual([50, null, 50]);
    });
    it("does not depend on the input order", () => {
        const l = [{ x: 0, y: 50, width: 40 }, { x: 10, y: 50, width: 40 }, { x: 20, y: 40, width: 40 }];
        const a = placeLabels(l, 10), b = placeLabels([l[2], l[0], l[1]], 10);
        expect([b[1], b[2], b[0]]).toEqual(a);
    });
});

describe("packIntervals ties", () => {
    it("gives the same rows whatever the input order", () => {
        const items = [{ start: 0, end: 10, id: "b" }, { start: 0, end: 10, id: "a" }, { start: 5, end: 20, id: "c" }];
        const rows = (xs) => Object.fromEntries(packIntervals(xs).items.map((i) => [i.id, i.row]));
        expect(rows(items)).toEqual(rows([...items].reverse()));
    });
});
