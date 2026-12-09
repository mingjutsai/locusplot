import { describe, expect, it } from "vitest";
import { keepInside,
    SET_SHAPES, anchorMid, arcCrossesBox, arcGeometry, arcHeightLimit, arcSpanOver, estimateTextWidth, placeArcLabels, placePointLabels, leadVariants, markerPath, normalizeTss, packIntervals, placeLabels, setShapes, weightScale,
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

describe("arcSpanOver and arcCrossesBox", () => {
    const arc = { cx: 100, rx: 50, ry: 40, base: 100 };   // apex at (100, 60), feet at x 50 and 150
    it("gives the highest and lowest point of the arc over an interval", () => {
        expect(arcSpanOver(arc, 90, 110)[0]).toBeCloseTo(60);
        expect(arcSpanOver(arc, 140, 200)).toEqual([expect.closeTo(100 - 40 * Math.sqrt(1 - 0.64)), 100]);
        expect(arcSpanOver(arc, 200, 300)).toBeNull();
    });
    it("finds a box crossed by the stroke and ignores boxes above it or inside it", () => {
        expect(arcCrossesBox(arc, { x1: 90, x2: 110, y1: 55, y2: 65 })).toBe(true);    // on the apex
        expect(arcCrossesBox(arc, { x1: 90, x2: 110, y1: 40, y2: 52 })).toBe(false);   // above the apex
        expect(arcCrossesBox(arc, { x1: 90, x2: 110, y1: 80, y2: 90 })).toBe(false);   // inside the arc, under its curve
        expect(arcCrossesBox(arc, { x1: 40, x2: 60, y1: 80, y2: 99 })).toBe(true);     // across a foot
    });
});

describe("placeArcLabels", () => {
    const big = { cx: 100, rx: 80, ry: 40, base: 100 };      // apex y 60
    const small = { cx: 60, rx: 20, ry: 9, base: 100 };      // apex y 91, under the big arc's left side
    const box = (p, w, fs = 10) => ({ x1: p.x - w / 2, x2: p.x + w / 2, y1: p.y - fs * 0.8, y2: p.y + fs * 0.25 });
    it("keeps a label just above its own apex when nothing is in the way", () => {
        const [p] = placeArcLabels([{ x: 100, apexY: 60, width: 30 }], [big]);
        expect(p.y).toBeLessThan(60); expect(p.y).toBeGreaterThan(54); expect(p.leader).toBe(false);
        expect(arcCrossesBox(big, box(p, 30))).toBe(false);
    });
    it("moves a label off another arc's stroke", () => {
        const [, p] = placeArcLabels([{ x: 100, apexY: 60, width: 30 }, { x: 60, apexY: 91, width: 40 }], [big, small]);
        expect(p).not.toBeNull();
        expect(arcCrossesBox(big, box(p, 40))).toBe(false);
        expect(arcCrossesBox(small, box(p, 40))).toBe(false);
    });
    it("leaves out, or keeps on request, a label with no clear place", () => {
        const wall = Array.from({ length: 40 }, (_, k) => ({ cx: 100, rx: 200, ry: 2 + k * 2.5, base: 100 }));   // arcs every 2.5 px
        expect(placeArcLabels([{ x: 100, apexY: 98, width: 30 }], wall, { top: 0, shifts: [0] })).toEqual([null]);
        expect(placeArcLabels([{ x: 100, apexY: 98, width: 30 }], wall, { top: 0, shifts: [0], fallback: "keep" })[0]).not.toBeNull();
    });
    it("does not depend on the input order", () => {
        const l = [{ x: 100, apexY: 60, width: 30, text: "a" }, { x: 60, apexY: 91, width: 40, text: "b" }, { x: 70, apexY: 91, width: 40, text: "c" }];
        const a = placeArcLabels(l, [big, small]), b = placeArcLabels([l[2], l[0], l[1]], [big, small]);
        expect([b[1], b[2], b[0]]).toEqual(a);
    });
});

describe("arcHeightLimit (maxArcHeight)", () => {
    it("leaves the room unchanged without a cap", () => {
        expect(arcHeightLimit(86)).toBe(86);
        expect(arcHeightLimit(86, null)).toBe(86);
        expect(arcHeightLimit(86, 0)).toBe(86);
        expect(arcHeightLimit(86, -3)).toBe(86);
    });
    it("reads a number up to 1 as a fraction and a larger one as pixels, never above the room", () => {
        expect(arcHeightLimit(100, 0.6)).toBeCloseTo(60);
        expect(arcHeightLimit(100, 1)).toBe(100);
        expect(arcHeightLimit(100, 40)).toBe(40);
        expect(arcHeightLimit(100, 400)).toBe(100);
    });
    it("flattens long arcs and leaves short arcs as they were", () => {
        const cap = arcHeightLimit(86, 0.5);                     // 43 px
        expect(arcGeometry(0, 1000, 100, cap).ry).toBeCloseTo(43);
        expect(arcGeometry(0, 1000, 100, 86).ry).toBe(86);
        expect(arcGeometry(100, 140, 100, cap).ry).toBeCloseTo(arcGeometry(100, 140, 100, 86).ry);
    });
    it("gives a label above a capped long arc a place next to its apex", () => {
        const room = 86, base = 100, top = 10;
        const long = arcGeometry(0, 600, base, room), capped = arcGeometry(0, 600, base, arcHeightLimit(room, 0.6));
        const arcs = (g) => [{ cx: g.apex[0], rx: g.rx, ry: g.ry, base }];
        const free = placeArcLabels([{ x: capped.apex[0], apexY: capped.apex[1], width: 60 }], arcs(capped), { top });
        expect(free[0]).not.toBeNull();
        expect(free[0].leader).toBe(false);
        expect(free[0].y).toBeLessThan(capped.apex[1]);
        // without the cap the apex is at the top of the track and the label has no room above it
        expect(long.apex[1]).toBeLessThan(top + 10 * 0.8 + 6);
    });
});

// 0.3.3: the geometry of Fig. 6c of the atlas manuscript (DKK1; tracks 44 px high, fontScale 1.18, maxArcHeight
// 0.35, width 960, window chr10:52,300,000-52,830,000). The track used to pass a baseline limit as the top of the label
// box, so in a low track the first position was already "too high" and the label was dropped.
describe("arc labels in a low track (Fig. 6c)", () => {
    const fs = 10 * 1.18, contentTop = 0, contentH = 44, base = contentTop + contentH - 1;
    const px = (pos) => 56 + (pos - 52300000) / (52830000 - 52300000) * (960 - 56 - 18);
    const g = arcGeometry(px((52652247 + 52653071) / 2), px(52314680), base, arcHeightLimit(contentH - 4, 0.35));
    const label = [{ x: g.apex[0], apexY: g.apex[1], width: estimateTextWidth("22 contacts, 4.35× expected, q = 3.5e-06", fs, 0.64) }];
    const arcs = [{ cx: g.apex[0], rx: g.rx, ry: g.ry, base }];
    const opts = { lineHeight: fs * 1.5, fontSize: fs, gap: 6 };
    it("places the label above the apex when the top limit is the top of the track", () => {
        const [p] = placeArcLabels(label, arcs, { ...opts, top: contentTop });
        expect(p).not.toBeNull();
        expect(p.leader).toBe(false);
        expect(p.y).toBeLessThan(g.apex[1]);
        expect(p.y - Math.max(fs * 0.8, fs * 1.5 * 0.72)).toBeGreaterThanOrEqual(contentTop);
    });
    it("would drop it with the old limit (baseline one font size below the top)", () => {
        expect(placeArcLabels(label, arcs, { ...opts, top: contentTop + fs })[0]).toBeNull();
    });
});

describe("placePointLabels", () => {
    const overlapsCircle = (b, pt) => {
        const cx = Math.max(b.x1, Math.min(pt.x, b.x2)), cy = Math.max(b.y1, Math.min(pt.y, b.y2));
        return (pt.x - cx) ** 2 + (pt.y - cy) ** 2 < pt.r ** 2;
    };
    it("puts a label at the upper right of its point when that is free", () => {
        const [p] = placePointLabels([{ x: 100, y: 100, r: 4, width: 50 }], [{ x: 100, y: 100, r: 4 }]);
        expect(p.anchor).toBe("start");
        expect(p.x).toBeGreaterThan(100);
        expect(p.box.y2).toBeLessThan(100);
        expect(p.leader).toBe(false);
        expect(p.clear).toBe(true);
    });
    it("moves a label off other points", () => {
        const pts = [{ x: 100, y: 100, r: 4 }, { x: 125, y: 88, r: 4 }, { x: 150, y: 88, r: 4 }];   // points to the upper right
        const [p] = placePointLabels([{ x: 100, y: 100, r: 4, width: 50 }], pts);
        expect(p.clear).toBe(true);
        expect(pts.slice(1).some((pt) => overlapsCircle(p.box, pt))).toBe(false);
        expect(p.anchor).not.toBe("start");
    });
    it("keeps labels apart, inside the bounds and off obstacles", () => {
        const pts = [{ x: 100, y: 100, r: 4 }, { x: 104, y: 104, r: 4 }];
        const out = placePointLabels([{ x: 100, y: 100, r: 4, width: 60 }, { x: 104, y: 104, r: 4, width: 60 }], pts,
            { bounds: { x1: 0, y1: 0, x2: 300, y2: 200 }, obstacles: [{ x1: 105, y1: 40, x2: 200, y2: 98 }] });
        const [a, b] = out.map((o) => o.box);
        expect(a.x1 < b.x2 && b.x1 < a.x2 && a.y1 < b.y2 && b.y1 < a.y2).toBe(false);
        for (const o of out) {
            expect(o.clear).toBe(true);
            expect(o.box.x1 >= 0 && o.box.x2 <= 300 && o.box.y1 >= 0 && o.box.y2 <= 200).toBe(true);
            expect(o.box.x1 < 200 && 105 < o.box.x2 && o.box.y1 < 98 && 40 < o.box.y2).toBe(false);
        }
    });
    it("goes further out with a leader line in a dense cloud, and keeps a label it cannot clear", () => {
        const cloud = [];
        for (let i = -6; i <= 6; i += 1) for (let j = -2; j <= 2; j += 1) cloud.push({ x: 200 + i * 9, y: 100 + j * 9, r: 4 });
        const [p] = placePointLabels([{ x: 200, y: 100, r: 4, width: 40 }], cloud);
        expect(p.clear).toBe(true);
        expect(p.leader).toBe(true);
        expect(cloud.some((pt) => overlapsCircle(p.box, pt))).toBe(false);
        const [q] = placePointLabels([{ x: 10, y: 10, r: 4, width: 40 }], [{ x: 10, y: 10, r: 4 }], { bounds: { x1: 0, y1: 0, x2: 20, y2: 20 } });
        expect(q.clear).toBe(false);
        expect(q).not.toBeNull();
    });
    it("does not depend on the input order", () => {
        const pts = [{ x: 100, y: 100, r: 4 }, { x: 108, y: 96, r: 4 }, { x: 160, y: 60, r: 4 }];
        const ls = [{ x: 100, y: 100, r: 4, width: 50, text: "a" }, { x: 108, y: 96, r: 4, width: 50, text: "b" }, { x: 160, y: 60, r: 4, width: 50, text: "c" }];
        const a = placePointLabels(ls, pts), b = placePointLabels([...ls].reverse(), [...pts].reverse()).reverse();
        expect(b.map((o) => [o.x, o.y, o.anchor])).toEqual(a.map((o) => [o.x, o.y, o.anchor]));
    });
});

describe("keepInside (0.3.4)", () => {
    it("leaves a label that fits where it is", () => expect(keepInside(500, 100, 56, 1082)).toBe(500));
    it("moves a label inward at the right and left edges", () => {
        expect(keepInside(1070, 100, 56, 1082)).toBe(1032);
        expect(keepInside(60, 100, 56, 1082)).toBe(106);
    });
    it("centres a label wider than the range on the range", () => expect(keepInside(10, 2000, 56, 1082)).toBe(569));
});
