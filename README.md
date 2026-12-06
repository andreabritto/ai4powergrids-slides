# AI4PowerGrids – workshop deck

A self-contained HTML slide deck (1920×1080, 16:9) styled like
[ai4powergrids.github.io](https://ai4powergrids.github.io/), with an animated version of the hero banner.

## Present

Open `index.html` in Chrome or Edge. No server or build step is needed.
It works offline except for the Inter web font, which falls back to a system font.

| Key | Action |
| --- | --- |
| → / Space / PageDown / click | next step or slide (works with presentation clickers) |
| ← / PageUp | previous |
| Home / End | first / last slide |
| F | fullscreen |
| B or . | black screen |
| H | hide progress bar |

## One deck for the whole day

`index.html` follows the day in order. Press → to move on as the day goes:

| Jump to | Slides | When |
| --- | --- | --- |
| `#welcome` | Welcome | before 08:15 |
| `#opening` | Opening remarks (7 slides), Andrea Britto Mattos Lima | 08:15 |
| `#break-1` | Coffee break & poster setup | 09:00 |
| `#posters-1` | Poster session 1 | 10:45 |
| `#lunch` | Informal network lunch, with the menu | 12:00 |
| `#panel` | Panel, moderated by Christopher Yeh | 13:00 |
| `#posters-2` | Coffee & poster session 2 | 15:00 |

The workshop ends at 16:45. Poster session 1 ends at 11:30, followed by Hendrik Hamann's talk until lunch at 12:00.

During talks the projector shows the speaker's laptop. The break slides show a "back at" time and the next two sessions; their text is plain HTML in `index.html`.

Closing remarks (16:30, Rabab Haider) are a separate deck in a **private** repo,
[`ai4powergrids-closing-remarks`](https://github.com/andreabritto/ai4powergrids-closing-remarks),
because it contains the Best Paper Award slide, which must stay secret until the
live reveal. This repo is public (needed for GitHub Pages) and intentionally stops
after poster session 2.

## Edit

- Each `<section class="slide">` in `index.html` is one slide. Copy one to add a new slide.
- Placeholders are marked `TODO` (best paper, takeaways, sponsor, panel moderator).
- `class="fragment"` reveals an element on the next key press.
- Hero slides (`slide--hero`) show the animated banner and accept:
  - `data-focus-x` / `data-focus-y` (0–100): which part of the banner to show
  - `data-intensity`: animation strength (e.g. `0.6` subtle, `1.3` strong)
  - `data-speed`: animation speed (default `0.5`; `1` is twice as fast)
  - `data-pan`: the background slowly pans across the whole banner, in sync across slides; value = seconds per sweep (default `180`, `0` = fixed view at `data-focus-x`)

## Data-driven slides (opening remarks)

Three slides after "At a glance" compare the accepted papers with the NeurIPS 2026 main conference:
what the papers are about, workshop vs. main-conference themes, and checklist compliance.
A fourth slide on benchmarks / datasets / evaluation was removed from the deck as too stats-heavy; `build_workshop_data.py` still computes its numbers (`benchmarks`, `evaluation` in `workshop-data.js`) and `assets/analysis.js` renders it again if a section with the `we-*` ids is added back.
Every number and finding sentence is generated from `assets/workshop-data.js`; nothing is typed by hand.

```
python tools/build_workshop_data.py     # regenerates assets/workshop-data.js
```

| File | What it is |
| --- | --- |
| `tools/data/accepted-papers.json` | The 31 accepted papers (title, abstract, keywords, oral/poster) exported from OpenReview. Public fields only. |
| `tools/data/workshop-labels.json` | **Hand-coded** problem area per paper and whether it introduces a benchmark. Judgment calls: edit and re-run to change any number. |
| `tools/data/main-track-power-energy.json` | Hand-reviewed list of main-conference papers (all three sites) that are primarily about power & energy (13; 5 of them are presented in Sydney, which is what the slide counts). |
| `tools/data/domain-comparison.json` | Hand-reviewed Sydney papers per application domain (healthcare, transport, environment, power), split into `core` (domain is the main motivation AND main evaluation setting) and `borderline`; transport core is tagged `ad` or `other`. Same rubric for all four, applied after keyword nets plus a looser recall test. Feeds the comparison bars on the "nearly invisible" slide; the build checks every id exists. Counts are a lower bound (papers matching no keyword were never read; verdicts use title and abstract only). |
| `tools/data/main-track-physics-informed.json` | Hand-reviewed list of Sydney main-conference papers whose core method embeds physics (49 papers, 0.8% of 6,005). Overrides the keyword rule for the "Physics-informed / grounded" theme only: the literal phrase undercounts papers that say "physics-guided", "physically informed", "Hamiltonian neural network", etc. instead; see the file's `_about` for the full review and exclusions. Re-check after refreshing the main-conference dataset. |
| `tools/data/main-track-gnn.json` | Hand-reviewed list of EXTRA Sydney main-conference "Graph neural networks" papers the keyword rule misses ("GCN", "GAT", "graph learning/embedding" phrasing). Its count is *added* to the regex count (73 -> 94, 1.6% of 6,005); see the file's `_about`. |
| `tools/data/workshop-physics-informed.json` | Hand-reviewed list of our own 31 papers whose core method embeds physics, using the same bar as the main-track review. Overrides the keyword rule's workshop-side count for "Physics-informed / grounded" (4 -> 9 papers, 12.9% -> 29.0%): several papers solve/embed power-flow physics (AC-OPF, DC/PTDF constraints, energy conservation) without using the literal phrase. See the file's `_about` for the full review and exclusions. |
| `tools/data/community-stats.json` | Aggregate-only numbers for the "at a glance" slide (valid submissions, countries, reviewers, industry/utility share), pulled by hand from the OpenReview program-chair view on 2026-11-23. Not regenerated by a script (needs a chair login); the file's `_about` explains the definitions. |
| `assets/analysis.css`, `assets/analysis.js` | Rendering for the three slides. |

The script reads the main-conference dataset from the sibling `neurips-2026-program` project (~6,005 papers
presented at the Sydney site, deduplicated, three peer-reviewed tracks; the Atlanta and Paris papers are excluded;
the exact count drifts slightly as the live NeurIPS feed updates, see the printed `main=` count when rebuilding).

How to read the comparison:
- A paper counts for a keyword theme if the keyword is in its title or appears at least twice in its abstract, the same rule for both corpora.
- Only 31 workshop papers, so only large gaps are detectable. Shares are compared with Fisher's exact test, Benjamini-Hochberg corrected.
- The strict rule undercounts short 4-page abstracts, so each theme is also tested with a loose rule (any single mention).
  A filled dot means significant under both rules, an open dot under one.
- Robust: physics-informed methods, time series / forecasting and physical feasibility are more common in the workshop.
  Out-of-distribution / structural shift, graph neural networks and LLMs are suggestive only.
- "Benchmark" share is not distinctly higher than in the main conference (12.9% vs 12.0% by keyword). By hand (title, abstract and full text), 8 of 31 papers introduce a benchmark (6 as the primary contribution); that count is not comparable to the keyword rows.
- Counting power & energy papers in the main conference needed hand review: keyword matching alone gave many false hits.

Full-text checks and the checklist slide:
- All 31 PDFs were read end to end by a second, blind reader (per-paper JSON in `../ai4powergrids-papers/fullread`, outside this repo). Against the abstract-based labels it agreed on all 31 benchmark flags and on 29 of 31 primary areas; the two disagreements (a Volt/Var DER-control paper framed as OPF imitation, and an OPF-based Shapley allocation paper) are kept as borderline (the builder exposes them as a count range in `workshop-data.js`; slide 5 shows my labels). `python tools/import_fullread.py` merges its secondary area, data source (simulated / mixed / real) and borderline flags into `workshop-labels.json`.
- The 31 PDFs were read (kept outside this repo) to validate the abstract-based labels; two benchmark papers had been undercounted from abstracts alone.
- `tools/data/checklist-coding.json` holds hand-coded answers (Y / P / N / NA / M) to the five domain-checklist items of the call for papers. They are the authors' self-reports. All 31 papers include a checklist (FP-QF only in its submitted PDF, not the camera-ready), so no paper is coded M now.
- `python tools/check_checklist_evidence.py` is a consistency screen: for feasibility, OOD and failure-mode items, a "yes" must be backed by matching evidence in the paper body (the checklist section itself is excluded). Code/data release promises cannot be screened.

## QR codes

`assets/qr/website.svg`, `assets/qr/openreview.svg` and `assets/qr/primer.svg` are static files, so they work offline.
To change a link, regenerate the file (`pip install segno`):

```
python -c "import segno; segno.make('https://ai4powergrids.github.io/', error='m').save('assets/qr/website.svg', scale=10, border=2, dark='#0a1225')"
```

## Export to PDF

Press Ctrl+P → *Save as PDF*, with **Background graphics** on and margins set to *None*.
This gives one slide per page with all fragments shown. The animation is not included in the PDF.

## Animation

`assets/grid-animation.js` draws on a canvas over the banner:

- softly blinking nodes
- power-line side: glows travel along the actual transmission wires, then carry on into the network
- network side: pulses hop along visible links and turn pink near the analytics charts
- light sweeps along the cyan wave and the two pink chart lines

The nodes, wire paths, network links and curves in `assets/grid-data.js` were detected from `banner.png`, so the effects line up with the artwork.
If the banner changes, regenerate that file with `python tools/extract_grid_data.py`.
The animation honours `prefers-reduced-motion`.
It can also be reused on the website hero:
include the two scripts and call `new GridAnimation(document.querySelector('.hero__image')).start()`.
