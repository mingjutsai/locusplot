import React, { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { LocusPlot } from "../src/index.js";

// Two fine-mapped loci from the MSK 3D Epigenome Atlas (https://3dgenome.hsl.harvard.edu), GRCh38.
const LOCI = { "eBMD_L0356": "Heel bone mineral density, RSPO3 locus", "Ap-LM_L0363": "Appendicular lean mass, GDF5 locus" };

function Demo() {
    const [locus, setLocus] = useState(new URLSearchParams(location.search).get("locus") || "eBMD_L0356");
    const [data, setData] = useState(null);
    const [picked, setPicked] = useState(null);
    const [region, setRegion] = useState(null);
    useEffect(() => {
        setData(null); setPicked(null);
        fetch(`./data/${locus}.json`).then((r) => r.json()).then((d) => { setData(d); setRegion([d.start, d.end]); });
    }, [locus]);
    return (
        <>
            <h1 style={{ fontSize: 20 }}>locusplot</h1>
            <p>
                <label>Locus{" "}
                    <select value={locus} onChange={(e) => setLocus(e.target.value)}>
                        {Object.entries(LOCI).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                    </select>
                </label>
                {region ? <span id="region" style={{ marginLeft: 16 }}>chr{data?.chrom}:{region[0].toLocaleString("en-US")}–{region[1].toLocaleString("en-US")}</span> : null}
            </p>
            {data ? (
                <LocusPlot
                    chrom={data.chrom} start={data.start} end={data.end} build={data.build}
                    variants={data.variants} genes={data.genes}
                    onRegionChange={setRegion} onVariantClick={setPicked}
                />
            ) : <p>Loading…</p>}
            <p id="picked">{picked ? `Selected: ${picked.label || picked.id}` : "Drag to pan; ctrl or cmd + wheel, the buttons or a double-click to zoom; click a point to select it."}</p>
        </>
    );
}

createRoot(document.getElementById("root")).render(<Demo />);
