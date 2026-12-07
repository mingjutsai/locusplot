import React, { useEffect, useMemo, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { LocusPlot } from "../src/index.js";

// Fine-mapped loci from the MSK 3D Epigenome Atlas (https://3dgenome.hsl.harvard.edu), GRCh38; see scripts/fetch_demo_data.py.
const LOCI = {
    "eBMD_L0356": "Heel bone mineral density, RSPO3 locus (osteoblast)",
    "Ap-LM_L0225": "Appendicular lean mass, IGF1R locus (myoblast)",
    "Ap-LM_L0363": "Appendicular lean mass, GDF5 locus (hMSC)",
};
const q = new URLSearchParams(location.search);

// ?perf=<n>: n synthetic variants, to time the first render
function synthetic(n) {
    let s = 12345;
    const rnd = () => { s = (s * 1103515245 + 12345) % 2147483648; return s / 2147483648; };
    const start = 1_000_000, end = 2_000_000, variants = [];
    for (let i = 0; i < n; i += 1) {
        const pos = Math.round(start + rnd() * (end - start));
        const peak = Math.exp(-(((pos - 1_500_000) / 60_000) ** 2));
        variants.push({ pos, id: `v${i}`, logP: rnd() * 6 + 80 * peak * rnd(), r2: rnd() < 0.2 ? null : peak * rnd(), pip: rnd() < 0.002 ? rnd() : null });
    }
    variants[0].ref = true;
    return { chrom: "1", start, end, build: "synthetic", variants, genes: [], title: `${n} synthetic variants` };
}

function Demo() {
    const [locus, setLocus] = useState(q.get("locus") || "eBMD_L0356");
    const [data, setData] = useState(null);
    const [picked, setPicked] = useState(null);
    const [region, setRegion] = useState(null);
    const [plain, setPlain] = useState(q.get("plain") === "1");
    const plot = useRef(null);
    const perf = Number(q.get("perf") || 0);
    useEffect(() => {
        setData(null); setPicked(null);
        if (perf) { const d = synthetic(perf); window.__t0 = performance.now(); setData(d); setRegion([d.start, d.end]); return; }
        fetch(`./data/${locus}.json`).then((r) => r.json()).then((d) => { setData(d); setRegion([d.start, d.end]); });
    }, [locus]); // eslint-disable-line react-hooks/exhaustive-deps
    useEffect(() => {
        if (data && perf) requestAnimationFrame(() => requestAnimationFrame(() => { window.__renderMs = performance.now() - window.__t0; }));
    }, [data]); // eslint-disable-line react-hooks/exhaustive-deps
    useEffect(() => { window.__plot = plot; }, []);

    const tracks = useMemo(() => {
        if (!data || plain || !data.elements) return [];
        const spans = {};
        for (const v of data.variants) {
            if (v.cs === undefined) continue;
            spans[v.cs] = spans[v.cs] ? [Math.min(spans[v.cs][0], v.pos), Math.max(spans[v.cs][1], v.pos)] : [v.pos, v.pos];
        }
        return [
            { type: "intervals", id: "sets", title: "Credible-set spans", pack: true, color: "#555",
              intervals: Object.entries(spans).map(([id, [s, e]]) => ({ start: s, end: e + 1, label: `Set ${id}`, group: `Set ${id}` })) },
            { type: "intervals", id: "elements", title: `Candidate elements (${data.cell})`, color: "#2a9d8f", intervals: data.elements,
              onClick: (it) => setPicked({ label: `element ${it.start}-${it.end}` }) },
            { type: "arcs", id: "interactions", title: `Cis-regulatory interactions (${data.cell})`, height: 80, arcs: data.interactions,
              colors: { "high confidence": "#b2182b", standard: "#2166ac" },
              renderTooltip: (a) => <><strong>{a.label}</strong><br />observed / expected {a.weight}<br />q {a.q}<br />{a.group}</>,
              onClick: (a) => setPicked({ label: `interaction of ${a.gene}` }) },
        ];
    }, [data, plain]);

    return (
        <>
            <h1 style={{ fontSize: 20 }}>locusplot</h1>
            <p>
                <label>Locus{" "}
                    <select value={locus} onChange={(e) => setLocus(e.target.value)} disabled={!!perf}>
                        {Object.entries(LOCI).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                    </select>
                </label>
                <label style={{ marginLeft: 16 }}><input type="checkbox" checked={plain} onChange={(e) => setPlain(e.target.checked)} /> association, fine-mapping and genes only</label>
                {region ? <span id="region" style={{ marginLeft: 16 }}>chr{data?.chrom}:{region[0].toLocaleString("en-US")}–{region[1].toLocaleString("en-US")}</span> : null}
            </p>
            {data ? (
                <div style={q.get("width") ? { width: Number(q.get("width")) } : undefined}>
                    <LocusPlot
                        ref={plot}
                        chrom={data.chrom} start={data.start} end={data.end} build={data.build}
                        variants={plain ? data.variants.map(({ cs, ...v }) => v) : data.variants} genes={plain ? data.genes.map(({ tss, ...g }) => g) : data.genes}
                        tracks={tracks}
                        credibleSets={plain ? undefined : data.credibleSets}
                        labelLeadVariants={!plain}
                        highlight={plain ? undefined : data.leadRsid}
                        highlightGenes={plain ? undefined : data.topGenes}
                        exportButtons fileName={data.locus || "locusplot"}
                        width={q.get("fixed") ? Number(q.get("fixed")) : undefined}
                        onRegionChange={setRegion} onVariantClick={setPicked}
                        onGeneClick={(g) => setPicked({ label: `gene ${g.name}` })}
                    />
                </div>
            ) : <p>Loading…</p>}
            <p id="picked">{picked ? `Selected: ${picked.label || picked.id}` : "Drag to pan; ctrl or cmd + wheel, the buttons, a double-click or the keyboard to zoom; click a point, a gene, an element or an arc to select it."}</p>
        </>
    );
}

createRoot(document.getElementById("root")).render(<Demo />);
