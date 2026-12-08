// Props of the demo plots built from a demo data file; shared by the demo page, the browser tests and static rendering
// (scripts and tests in Node), so that the same input can be drawn in both places. Callbacks are added by the page.

/** Props for a locus. plain: association, fine-mapping and genes only. */
export function locusProps(data, { plain = false } = {}) {
    const spans = {};
    for (const v of data.variants) {
        if (v.cs === undefined) continue;
        spans[v.cs] = spans[v.cs] ? [Math.min(spans[v.cs][0], v.pos), Math.max(spans[v.cs][1], v.pos)] : [v.pos, v.pos];
    }
    const tracks = plain || !data.elements ? [] : [
        { type: "intervals", id: "sets", title: "Credible-set spans", pack: true, color: "#555",
          intervals: Object.entries(spans).map(([id, [s, e]]) => ({ start: s, end: e + 1, label: `Set ${id}`, group: `Set ${id}` })) },
        { type: "intervals", id: "elements", title: `Candidate elements (${data.cell})`, color: "#2a9d8f", intervals: data.elements },
        { type: "arcs", id: "interactions", title: `Cis-regulatory interactions (${data.cell})`, height: 80, arcs: data.interactions,
          colors: { "high confidence": "#b2182b", standard: "#2166ac" } },
    ];
    return {
        chrom: data.chrom, start: data.start, end: data.end, build: data.build,
        variants: plain ? data.variants.map(({ cs, ...v }) => v) : data.variants,
        genes: plain ? data.genes.map(({ tss, ...g }) => g) : data.genes,
        tracks,
        credibleSets: plain ? undefined : data.credibleSets,
        labelLeadVariants: !plain,
        highlight: plain ? undefined : data.leadRsid,
        highlightGenes: plain ? undefined : data.topGenes,
    };
}

/**
 * A figure panel in the style of the atlas manuscript (Fig. 6c): no association panel, the fine-mapped variant as a
 * marker, the interactions between its element and the promoters of one gene with labels, the gene's TSSs with the
 * TSS in contact emphasised, and at most two rows of genes. `gene` defaults to the first top-ranked gene.
 */
export function figureProps(data, { gene = (data.topGenes || [])[0], panelLabel = "c", width = 640 } = {}) {
    const arcs = data.interactions.filter((a) => a.gene === gene);
    const anchors = arcs.flatMap((a) => [a.from, a.to].map((p) => (Array.isArray(p) ? (p[0] + p[1]) / 2 : p)));
    const lo = Math.min(...anchors), hi = Math.max(...anchors), pad = Math.max(20000, (hi - lo) * 0.12);
    const contact = arcs.map((a) => a.from).filter((p) => typeof p === "number");
    const lead = data.variants.find((v) => v.label === data.leadRsid || v.id === data.leadRsid);
    return {
        chrom: data.chrom, start: Math.round(lo - pad), end: Math.round(hi + pad), build: data.build, width,
        variants: [], showAssociation: false, showPip: false, maxGeneRows: 2, panelLabel,
        title: `${gene}: interactions of candidate elements with its promoters (${data.cell})`,
        tracks: [
            { type: "arcs", id: "fig-arcs", title: "", height: 90, showLabels: true, legend: true, maxArcHeight: 0.6,
              colors: { "high confidence": "#b2182b", standard: "#2166ac" },
              // label the high-confidence interactions only, so that the panel stays readable
              arcs: arcs.map((a) => (a.group === "high confidence" ? { ...a, text: `${Number(a.weight).toFixed(2)}× expected` } : a)) },
            { type: "markers", id: "fig-variant", title: "",
              markers: lead ? [{ pos: lead.pos, label: `${lead.label || lead.id} (PIP ${Number(lead.pip ?? 0).toFixed(2)})`, shape: "square", color: "#d43f3a" }] : [] },
        ],
        genes: data.genes.map((g) => (g.name === gene
            ? { ...g, tss: (g.tss || []).map((p) => (contact.includes(p) ? { pos: p, emphasis: true, label: "TSS in contact" } : p)) }
            : { ...g, tss: undefined })),
        highlightGenes: { [gene]: "#d43f3a" },
    };
}
