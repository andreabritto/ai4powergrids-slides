"""Cross-check the hand-coded checklist answers against the paper bodies.

For every checklist item coded Y, look for supporting evidence in the paper text OUTSIDE the checklist
itself (so a claim in the checklist cannot vouch for itself). A Y with no evidence terms is flagged for
manual review; this is a consistency screen, not proof.

Needs the extracted paper text: ../../ai4powergrids-papers/text/<forum_id>.txt (see README).
Run:  python tools/check_checklist_evidence.py
"""

import json
import re
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
TEXT = HERE.parent.parent / "ai4powergrids-papers" / "text"
sys.stdout.reconfigure(encoding="utf-8")

coding = json.loads((HERE / "data" / "checklist-coding.json").read_text(encoding="utf-8"))
papers = json.loads((HERE / "data" / "accepted-papers.json").read_text(encoding="utf-8"))
title = {p["forum_id"]: p["title"] for p in papers}

EVIDENCE = {
    # every pattern in a tuple must appear somewhere in the body (outside the checklist)
    "feasibility": (r"(ac[- ]?(?:power[- ]?flow|opf|network)|acpf|newton|opendss|pandapower|kcl|kirchhoff|power balance|mismatch|ipopt)", r"(violat|feasib|residual)"),
    "ood": (r"(unseen|held[- ]out|zero[- ]shot|out[- ]of[- ]distribution|\bood\b|extrapolat|n\s*[-−]\s*[12]\b|leave[- ]one|chronological|distribution shift|transfer|not seen in training)",),
    "failure": (r"(fail|worst[- ]case|p9[59]|tail|outlier|degrad|violation)",),
}
# data_code is not screened: release promises are stated in the checklist itself, which is excluded above,
# and a future release cannot be verified from the PDF.
KEYS = ["feasibility", "ood", "failure", "system", "data_code"]

flags = 0
for pid, rec in coding["papers"].items():
    raw = (TEXT / f"{pid}.txt").read_text(encoding="utf-8")
    m = re.search(r"(?im)^[^\n]{0,40}checklist[^\n]{0,40}$", raw)
    # remove ~6000 chars of checklist so it cannot vouch for itself
    body = raw if not m else raw[:m.start()] + raw[m.start() + 6000:]
    body = re.sub(r"\s+", " ", body)
    for key, code in zip(KEYS, rec["codes"].split()):
        if code != "Y" or key not in EVIDENCE:
            continue
        if not all(re.search(p, body, re.I) for p in EVIDENCE[key]):
            flags += 1
            print(f"REVIEW  {pid}  {key:11s} coded Y but no supporting evidence found in body | {title[pid][:60]}")
print(f"\n{flags} item(s) flagged for manual review")
