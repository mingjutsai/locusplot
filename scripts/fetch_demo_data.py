#!/usr/bin/env python3
"""Fetch one fine-mapped locus from the MSK 3D Epigenome Atlas public API and write demo/data/<locus>.json.

usage: fetch_demo_data.py <locus id> <cell type as the site names it> <title>
The file holds what the demo passes to <LocusPlot>: variants (with credible-set ids), genes, candidate elements of
the cell type in the window, element-gene interactions of the genes in the window, and the top-ranked genes.
Genes carry all their TSSs (one per transcript, from the site's gene_tss_v29.json, as the atlas defines promoters);
each interaction starts at the TSS in contact.
"""
import json
import sys
import urllib.parse
import urllib.request

API = "https://3dgenome-api.hsl.harvard.edu"
locus_id, cell, title = sys.argv[1], sys.argv[2], sys.argv[3]
CISLINK_CELL = {"hMSC": "hMSC", "Osteoblast": "osteoblast", "Osteocyte": "osteocyte", "Myoblast": "myoblast", "Myotube": "myotube"}[cell]


def get(path):
    with urllib.request.urlopen(f"{API}{path}", timeout=120) as r:
        return json.load(r)


a = get(f"/phenotypes/loci/{locus_id}/assoc")
loc = get(f"/phenotypes/loci/{locus_id}?celltype={cell}")
genes = get(f"/phenotypes/loci/{locus_id}/genes")
cs_of = {v["pos38"]: v["cs_id"] for v in loc["variants"]}
variants = []
for i, pos in enumerate(a["pos"]):
    rsid = a["rsid"][i]
    v = {"pos": pos, "id": f"{a['chrom']}:{pos}_{a['nea'][i]}/{a['ea'][i]}", "logP": a["log_pvalue"][i], "r2": a["r2"][i], "pip": a["pip"][i]}
    if str(rsid).startswith("rs"):
        v["label"] = rsid
    if pos == a["ld_ref_pos"]:
        v["ref"] = True
    if pos in cs_of and a["pip"][i] is not None:
        v["cs"] = cs_of[pos]
    variants.append(v)

tss_all = get("/public/igv/annotation/gene_tss_v29.json")   # gene -> {chrom: [TSS, ...]}
elements, arcs = {}, []
for g in genes:
    try:
        e = get(f"/genes/{urllib.parse.quote(g['name'])}/elements?celltype={cell}")
    except Exception:
        continue
    for el in e.get("elements", []):
        if not (el["el_end"] >= a["start"] and el["el_start"] <= a["end"]):
            continue
        elements[(el["el_start"], el["el_end"])] = {"start": el["el_start"], "end": el["el_end"], "label": f"{el['class']} element of {g['name']}"}
        if el["class"] == "distal":
            arcs.append({"from": el.get("tss_contact", el["tss"]), "to": [el["el_start"], el["el_end"]], "weight": el.get("hic_ratio"),
                         "group": "high confidence" if el.get("confidence") == "high" else "standard",
                         "label": f"{g['name']} promoter – element", "gene": g["name"], "q": el.get("q")})
    ts = tss_all.get(g["name"], {}).get(f"chr{a['chrom']}") or tss_all.get(g["name"], {}).get(str(a["chrom"]))
    if ts:
        g["tss"] = sorted(set(ts))

ranked = sorted((x for x in loc["genes"] if x.get("cell") == CISLINK_CELL and x.get("rank") == 1), key=lambda x: x["cs_uid"])
out = {
    "locus": locus_id, "title": title, "cell": cell, "source": f"{API} (fetched once; see scripts/fetch_demo_data.py)",
    "chrom": a["chrom"], "start": a["start"], "end": a["end"], "build": "GRCh38",
    "variants": variants, "genes": genes,
    "credibleSets": [{"id": c["cs_uid"].split("|")[-1], "label": f"Set {c['cs_uid'].split('|')[-1]} ({c['n_variants']} variant{'' if c['n_variants'] == 1 else 's'})"} for c in loc["locus"]["credible_sets"]],
    "elements": sorted(elements.values(), key=lambda x: x["start"]),
    "interactions": arcs,
    "topGenes": sorted({x["gene"] for x in ranked}),
    "leadRsid": loc["locus"].get("lead_rsid"),
}
# credible-set ids are integers in the variants and strings in the uid; keep one type
for c in out["credibleSets"]:
    c["id"] = int(c["id"]) if str(c["id"]).isdigit() else c["id"]
json.dump(out, open(f"demo/data/{locus_id}.json", "w"), separators=(",", ":"))
print(locus_id, "variants", len(variants), "in sets", sum("cs" in v for v in variants), "genes", len(genes), "elements", len(out["elements"]),
      "interactions", len(arcs), "top genes", out["topGenes"], "sets", [c["id"] for c in out["credibleSets"]])
