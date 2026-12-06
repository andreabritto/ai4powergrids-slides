"""Build assets/workshop-data.js: data-driven slides on the accepted AI4PowerGrids
papers and how they compare with the NeurIPS 2026 main conference.

Inputs
  tools/data/accepted-papers.json        31 accepted papers (title, abstract, keywords) from OpenReview
  tools/data/workshop-labels.json        hand-coded problem area / benchmark flag per paper (editable)
  tools/data/main-track-power-energy.json hand-reviewed main-conference power & energy papers (all sites; the Sydney ones are counted)
  ../../neurips-2026-program             the main-conference dataset + analysis helpers (Sydney site only)

Method notes (mirrors the NeurIPS main-track deck):
  * A paper counts for a keyword theme when the keyword is in its title or appears at least twice in its
    abstract (analyze.focus_match), applied identically to workshop and main-conference papers.
  * Workshop vs main-conference shares are compared with Fisher's exact test; all comparisons are
    Benjamini-Hochberg corrected together. With only 31 workshop papers, only large gaps are detectable.
  * The theme list was fixed before looking at results: ML themes relevant to grid ML, and evaluation
    themes taken from the workshop CFP (benchmarks, open datasets, structural/out-of-distribution shift,
    feasibility).

Re-run after changing the labels or refreshing the data:  python tools/build_workshop_data.py
"""

from __future__ import annotations

import json
import re
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
DECK = HERE.parent
PROGRAM_DIR = DECK.parent / "neurips-2026-program"
sys.path.insert(0, str(PROGRAM_DIR))

from scipy.stats import fisher_exact  # noqa: E402

from neurips_program import analyze  # noqa: E402
from neurips_program.client import ProgramClient  # noqa: E402
from neurips_program.models import Paper  # noqa: E402

OUT = DECK / "assets" / "workshop-data.js"
ALPHA = 0.05
SITE = "Sydney"  # NeurIPS 2026 also runs in Atlanta and Paris; the comparison uses the Sydney papers only

ML_THEMES = [
    ("LLMs / language models", r"\b(llms?|large language models?|language models?)\b"),
    ("Agents", r"\b(agents?|agentic)\b"),
    ("Diffusion models", r"\bdiffusion\b"),
    ("Foundation models", r"\bfoundation(?:al)? models?\b"),
    ("Graph neural networks", r"\b(graph neural networks?|gnns?|graphsage|graph (?:transformer|ode|network)s?|message passing)\b"),
    ("Physics-informed / grounded", r"\b(physics[- ]informed|physics[- ]grounded|pinns?)\b"),
    ("Reinforcement learning", r"\b(reinforcement learning|rl)\b"),
    ("Uncertainty & conformal", r"\b(uncertainty|conformal|calibrat\w*)\b"),
    ("Time series & forecasting", r"\b(forecast\w*|time[- ]series)\b"),
]
EVAL_THEMES = [
    ("\"Benchmark\" in the title", r"\bbenchmark", "title"),
    ("Benchmark is a focus", r"\bbenchmark", "focus"),
    ("Open datasets are a focus", r"\bdatasets?\b", "focus"),
    ("Out-of-distribution / structural shift", r"\b(out[- ]of[- ]distribution|ood|distribution(?:al)? shifts?|structural (?:grid )?shifts?)\b", "focus"),
    ("Physical feasibility / constraint violation", r"\b(feasib\w*|constraint[- ]violations?)\b", "focus"),
]


def as_paper(w: dict) -> Paper:
    return Paper(id=0, uid="", title=w["title"], authors=[], topic=None, decision=None, event_type=None,
                 session=None, room_name=None, poster_position=None, starttime=None, endtime=None,
                 virtualsite_url=None, project_url=None, openreview_url=w["forum_id"], abstract=w["abstract"])


def matches(rx: re.Pattern, p: Paper, mode: str) -> bool:
    return bool(rx.search(p.title)) if mode == "title" else analyze.focus_match(rx, p)


def main() -> None:
    raw = json.loads((HERE / "data" / "accepted-papers.json").read_text(encoding="utf-8"))
    labels = json.loads((HERE / "data" / "workshop-labels.json").read_text(encoding="utf-8"))
    assert {w["forum_id"] for w in raw} == set(labels["papers"]), "labels file does not cover exactly the accepted papers"
    ws = [as_paper(w) for w in raw]
    all_papers = ProgramClient(year=2026, cache_dir=PROGRAM_DIR / "data").load_papers()
    main_papers = [p for p in all_papers if p.site == SITE]  # the comparison covers the Sydney site only
    n_ws, n_main = len(ws), len(main_papers)

    # --- A) problem areas (hand-coded) --------------------------------
    areas = []
    pl = labels["papers"]
    for key, name in labels["areas"].items():
        members = [w for w in raw if pl[w["forum_id"]]["area"] == key]
        moved_out = sum(1 for w in members if "area_alt" in pl[w["forum_id"]])
        moved_in = sum(1 for w in raw if pl[w["forum_id"]].get("area_alt") == key)
        areas.append({"key": key, "label": name, "count": len(members), "pct": round(100 * len(members) / n_ws, 1),
                      "count_min": len(members) - moved_out, "count_max": len(members) + moved_in,
                      "examples": labels["area_examples"][key]})
    areas.sort(key=lambda a: -a["count"])
    data_src = {"simulated": 0, "mixed": 0, "real": 0}
    for v in pl.values():
        data_src[{"synthetic / simulated": "simulated", "both": "mixed", "real": "real"}[v["data_source"]]] += 1
    real_only_areas = sorted({labels["areas"][v["area"]] for v in pl.values() if v["data_source"] == "real"})
    profile = {"data": data_src, "real_only_areas": real_only_areas,
               "second_area": sum(1 for v in pl.values() if v.get("secondary_area")),
               "n_borderline": sum(1 for v in pl.values() if "area_alt" in v)}

    # --- B) workshop vs main: ML themes + CFP evaluation themes -------
    # The "Physics-informed / grounded" keyword rule alone undercounts the main conference:
    # many papers say "physics-guided", "physically informed", "Hamiltonian neural network", etc.
    # instead of the literal phrase. tools/data/main-track-physics-informed.json is a hand-reviewed
    # count (read every candidate from a much broader keyword net) that replaces the regex count
    # for this one theme; see that file's _about for the full methodology and exclusions.
    physics_reviewed = json.loads((HERE / "data" / "main-track-physics-informed.json").read_text(encoding="utf-8"))
    physics_main_count = 0
    for frag in physics_reviewed["title_contains"]:
        hit = [p for p in main_papers if frag in p.title]
        assert len(hit) == 1, f"{frag!r} matches {len(hit)} main-conference Sydney papers"
        physics_main_count += 1

    # The narrow rule undercounts the workshop's own papers the same way: tools/data/workshop-physics-informed.json
    # hand-reviews all 31 abstracts against the same broadened net and replaces the regex count; see its _about.
    physics_ws_reviewed = json.loads((HERE / "data" / "workshop-physics-informed.json").read_text(encoding="utf-8"))
    physics_ws_count = 0
    for frag in physics_ws_reviewed["title_contains"]:
        hit = [w for w in raw if frag in w["title"]]
        assert len(hit) == 1, f"{frag!r} matches {len(hit)} workshop papers"
        physics_ws_count += 1

    # Same undercount problem for "Graph neural networks": the keyword rule misses "GCN", "GAT",
    # "graph learning/embedding", etc. tools/data/main-track-gnn.json hand-reviews the EXTRA papers
    # a broader net finds beyond the keyword rule (see its _about); add its count to the regex count.
    gnn_reviewed = json.loads((HERE / "data" / "main-track-gnn.json").read_text(encoding="utf-8"))
    gnn_extra_count = 0
    for frag in gnn_reviewed["title_contains"]:
        hit = [p for p in main_papers if frag in p.title]
        assert len(hit) == 1, f"{frag!r} matches {len(hit)} main-conference Sydney papers"
        gnn_extra_count += 1

    specs = [(n, re.compile(p, re.I), "focus", "theme") for n, p in ML_THEMES] + \
            [(n, re.compile(p, re.I), mode, "eval") for n, p, mode in EVAL_THEMES]

    def loose(rx: re.Pattern, p: Paper, mode: str) -> bool:
        # any single mention; the strict rule undercounts short 4-page workshop abstracts
        return bool(rx.search(p.title)) if mode == "title" else bool(rx.search(p.title) or rx.search(p.abstract))

    rows = []
    for name, rx, mode, group in specs:
        k = sum(1 for p in ws if matches(rx, p, mode))
        m = sum(1 for p in main_papers if matches(rx, p, mode))
        kl = sum(1 for p in ws if loose(rx, p, mode))
        ml = sum(1 for p in main_papers if loose(rx, p, mode))
        if name == "Physics-informed / grounded":
            k = kl = physics_ws_count
            m = ml = physics_main_count
        elif name == "Graph neural networks":
            m = ml = m + gnn_extra_count
        _, pv = fisher_exact([[k, n_ws - k], [m, n_main - m]])
        _, pvl = fisher_exact([[kl, n_ws - kl], [ml, n_main - ml]])
        lo, hi = analyze.wilson_interval(k, n_ws)
        rows.append({"group": group, "label": name, "ws_count": k, "ws_pct": round(100 * k / n_ws, 1),
                     "ws_ci_lo": round(100 * lo, 1), "ws_ci_hi": round(100 * hi, 1),
                     "main_count": m, "main_pct": round(100 * m / n_main, 1), "p": float(pv),
                     "ws_pct_loose": round(100 * kl / n_ws, 1), "main_pct_loose": round(100 * ml / n_main, 1),
                     "p_loose": float(pvl),
                     "direction": "more" if k / n_ws > m / n_main else "less",
                     "direction_loose": "more" if kl / n_ws > ml / n_main else "less"})
    for r, q, ql in zip(rows, analyze.benjamini_hochberg([r["p"] for r in rows]),
                        analyze.benjamini_hochberg([r["p_loose"] for r in rows])):
        r["q"], r["q_loose"] = round(float(q), 4), round(float(ql), 4)
        r["sig"], r["sig_loose"] = bool(q < ALPHA), bool(ql < ALPHA)
        # "robust" = significant under both the strict and the loose matching rule, in the same direction
        r["robust"] = r["sig"] and r["sig_loose"] and r["direction"] == r["direction_loose"]
        r["p"], r["p_loose"] = round(r["p"], 4), round(r["p_loose"], 4)
    themes = sorted([r for r in rows if r["group"] == "theme"],
                    key=lambda r: (not r["robust"], not (r["sig"] or r["sig_loose"]), -r["ws_pct"]))
    evaluation = [r for r in rows if r["group"] == "eval"]

    # --- C) benchmarks (hand-coded, checked against the full text) -----
    bench = [w for w in raw if labels["papers"][w["forum_id"]]["introduces_benchmark"]]
    bench.sort(key=lambda w: labels["papers"][w["forum_id"]]["benchmark_role"] != "primary")
    n_primary = sum(1 for w in bench if labels["papers"][w["forum_id"]]["benchmark_role"] == "primary")
    n_eval_artifact = sum(1 for v in labels["papers"].values() if v.get("evaluation_artifact"))
    n_new_data = sum(1 for v in labels["papers"].values() if v.get("releases_new_data"))
    keyword_hits = {r["label"]: r["ws_count"] for r in evaluation}

    # --- C2) the CFP domain checklist, as answered by the authors (hand-coded) -----
    coding = json.loads((HERE / "data" / "checklist-coding.json").read_text(encoding="utf-8"))
    assert set(coding["papers"]) == {w["forum_id"] for w in raw}, "checklist coding does not cover exactly the accepted papers"
    item_labels = {"feasibility": "Physics feasibility (full AC, violation statistics)",
                   "ood": "Out-of-distribution evaluation",
                   "failure": "Failure modes reported",
                   "system": "System-level effect",
                   "data_code": "Code and data release"}
    grid = {pid: dict(zip(coding["items"], rec["codes"].split())) for pid, rec in coding["papers"].items()}
    items = []
    for key in coding["items"]:
        counts = {c: sum(1 for g in grid.values() if g[key] == c) for c in ("Y", "P", "N", "NA", "M")}
        items.append({"key": key, "label": item_labels[key], **counts, "applicable": n_ws - counts["NA"] - counts["M"]})
    clear = sum(1 for g in grid.values() if all(c in ("Y", "NA") for c in g.values()))
    checklist = {"n_papers": n_ws, "n_missing": sum(1 for g in grid.values() if set(g.values()) == {"M"}),
                 "n_all_clear": clear, "items": items}

    # --- D) power & energy in the main conference (hand-reviewed) ----
    reviewed = json.loads((HERE / "data" / "main-track-power-energy.json").read_text(encoding="utf-8"))
    pe_all = []
    for frag in reviewed["title_contains"]:
        hit = [p for p in all_papers if frag in p.title]
        assert len(hit) == 1, f"{frag!r} matches {len(hit)} main-conference papers"
        pe_all.append(hit[0])
    pe = [p for p in pe_all if p.site == SITE]  # the hand review covered all sites; count the Sydney ones
    print(f"power & energy hand-reviewed: {len(pe_all)} papers over all sites, {len(pe)} in {SITE}")
    n_pe_eval = sum(1 for p in pe if p.track == "Evaluations_and_Datasets_Track")
    n_eval_track = sum(1 for p in main_papers if p.track == "Evaluations_and_Datasets_Track")
    _, p_pe_eval = fisher_exact([[n_pe_eval, len(pe) - n_pe_eval], [n_eval_track - n_pe_eval, n_main - len(pe) - (n_eval_track - n_pe_eval)]])
    p_pe_eval = float(p_pe_eval)

    # --- E) same metric for other application domains (hand-reviewed, see domain-comparison.json) ----
    dom_json = json.loads((HERE / "data" / "domain-comparison.json").read_text(encoding="utf-8"))
    dom_file = dom_json["domains"]
    n_rev = dom_json["n_papers_reviewed"]  # the Sydney paper count the review ran on (the live program has since shifted slightly)
    ids_main = {str(p.id) for p in main_papers}
    for dom_name, dom_lists in dom_file.items():
        missing = [x["id"] for k in ("core", "borderline") for x in dom_lists[k] if x["id"] not in ids_main]
        assert not missing, f"{dom_name}: ids not among the {SITE} papers: {missing[:3]}"
    assert len(dom_file["power"]["core"]) == len(pe), "power core list must match the main_power_energy count"
    pct_of_main = lambda k: round(100 * k / n_rev, 2)
    tr_core = dom_file["transport"]["core"]
    n_ad = sum(1 for x in tr_core if x.get("sub") == "ad")
    domain_rows = [
        ("Power & energy", "power", len(dom_file["power"]["core"])),
        ("Environment & conservation", "environment", len(dom_file["environment"]["core"])),
        ("Transport (other than driving)", "transport_other", len(tr_core) - n_ad),
        ("Autonomous driving", "transport_ad", n_ad),
        ("Healthcare & medicine", "health", len(dom_file["health"]["core"])),
    ]
    domains = {
        "rows": [{"label": lab, "key": key, "count": c, "pct": pct_of_main(c)} for lab, key, c in domain_rows],
        "with_borderline": {k: pct_of_main(len(v["core"]) + len(v["borderline"])) for k, v in dom_file.items()},
        "n_reviewed": n_rev,
    }
    print("domain comparison (core % of {}): ".format(n_rev) + ", ".join(f"{r['label']}={r['count']} ({r['pct']}%)" for r in domains["rows"]))

    community = json.loads((HERE / "data" / "community-stats.json").read_text(encoding="utf-8"))
    assert community["accepted"]["unique_authors"] and n_ws == 31, "community stats were pulled for 31 accepted papers"
    n_valid = community["valid_submissions"]
    community_out = {
        "valid_submissions": n_valid, "accepted": n_ws, "reviewers": community["reviewers"], "reviews": community["reviews"],
        "acceptance_pct": f"{round(100 * n_ws / n_valid)}%",
        "countries": community["valid"]["countries"], "countries_accepted": community["accepted"]["countries"],
        "authors": community["valid"]["unique_authors"], "authors_accepted": community["accepted"]["unique_authors"],
        "industry_pct": f"{round(100 * community['valid']['submissions_with_industry_or_utility'] / n_valid)}%",
        "industry_pct_accepted": f"{round(100 * community['accepted']['submissions_with_industry_or_utility'] / n_ws)}%",
    }

    data = {
        "meta": {"n_workshop": n_ws, "n_orals": sum(1 for w in raw if w["presentation"] == "Oral"),
                 "n_main": n_main, "alpha": ALPHA},
        "community": community_out,
        "areas": areas,
        "profile": profile,
        "themes": themes,
        "evaluation": evaluation,
        "benchmarks": {"hand_count": len(bench), "hand_pct": round(100 * len(bench) / n_ws, 1),
                       "primary": n_primary, "contribution": len(bench) - n_primary,
                       "evaluation_artifacts": n_eval_artifact, "releases_new_data": n_new_data,
                       "new_data_all_in_benchmarks": all(v["introduces_benchmark"] for v in labels["papers"].values() if v.get("releases_new_data")),
                       "titles": [labels["papers"][w["forum_id"]]["short"] for w in bench], "keyword_rows": keyword_hits},
        "checklist": checklist,
        "domains": domains,
        "main_power_energy": {"count": len(pe), "pct": round(100 * len(pe) / n_main, 2),
                              "one_in": int(round(n_main / len(pe), -2)), "in_eval_track": n_pe_eval,
                              "eval_track_names": [p.title.split(":")[0].replace("The ", "") for p in pe if p.track == "Evaluations_and_Datasets_Track"],
                              "eval_track_share_main": round(100 * n_eval_track / n_main, 1),
                              "p_eval_track": round(p_pe_eval, 3), "titles": [p.title for p in pe]},
    }
    OUT.write_text("window.WORKSHOP_DATA = " + json.dumps(data, indent=2, ensure_ascii=False) + ";\n", encoding="utf-8")
    print(f"Wrote {OUT}")
    print(f"workshop={n_ws} main={n_main} | areas: " + ", ".join(f"{a['label']}={a['count']}" for a in areas))
    print(f"hand-coded benchmark papers: {len(bench)} ({n_primary} primary) | evaluation artifacts: {n_eval_artifact} | release new data: {n_new_data} | main power&energy: {len(pe)} ({data['main_power_energy']['pct']}%), "
          f"{n_pe_eval} in the Evaluations & Datasets track (p={p_pe_eval:.3f})")
    print(f"checklist: {checklist['n_missing']} paper(s) without one; {clear} of {n_ws} address all five items (yes or justified N/A)")
    for it in items:
        print(f"  {it['label']:52s} Y={it['Y']:2d} P={it['P']:2d} N={it['N']:2d} NA={it['NA']:2d} M={it['M']}")
    for r in themes + evaluation:
        flag = "ROBUST" if r["robust"] else ("one-rule" if (r["sig"] or r["sig_loose"]) else "        ")
        print(f"  {flag:8s} {r['label']:44s} ws {r['ws_count']:2d}/{n_ws} = {r['ws_pct']:4.1f}%  main {r['main_pct']:4.1f}%  q={r['q']}  (loose: ws {r['ws_pct_loose']}% main {r['main_pct_loose']}% q={r['q_loose']})")


if __name__ == "__main__":
    main()
