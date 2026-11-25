"""Merge the full-text read of the 31 PDFs into tools/data/workshop-labels.json.

Each paper was read end to end by an independent reader who had not seen the abstract-based labels
(one JSON per paper, kept outside the repo in ../../ai4powergrids-papers/fullread). This script copies
three fields per paper into the labels file:

  secondary_area  second problem area the paper also touches (or null)
  data_source     "real" | "synthetic / simulated" | "both"   (as stated in the paper)
  area_alt        the full-text reader's primary area, only where it differs from `area`
                  (borderline papers; the slides show the resulting count range)

`area`, the benchmark flags and the checklist codes stay as coded in the labels / checklist files.

    python tools/import_fullread.py
"""
import glob
import json
import os
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
READ_DIR = HERE.parent.parent / "ai4powergrids-papers" / "fullread"


def main() -> None:
    labels_path = HERE / "data" / "workshop-labels.json"
    labels = json.loads(labels_path.read_text(encoding="utf-8"))
    files = sorted(glob.glob(str(READ_DIR / "*.json")))
    if len(files) != len(labels["papers"]):
        sys.exit(f"expected {len(labels['papers'])} full-read files in {READ_DIR}, found {len(files)}")
    for f in files:
        r = json.loads(Path(f).read_text(encoding="utf-8"))
        p = labels["papers"][os.path.basename(f)[:-5]]
        p["secondary_area"] = r.get("secondary_area")
        p["data_source"] = r["data_source"]
        if r["area"] != p["area"]:
            p["area_alt"] = r["area"]
        else:
            p.pop("area_alt", None)
    labels_path.write_text(json.dumps(labels, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    alt = [k for k, v in labels["papers"].items() if "area_alt" in v]
    print(f"merged {len(files)} papers; borderline area (reader differs): {alt}")


if __name__ == "__main__":
    main()
