# AI4PowerGrids closing remarks (private)

This is the closing-remarks part of the AI4PowerGrids @ NeurIPS 2026 workshop deck,
split out into its own **private** repo because it contains the Best Paper Award
slide, which must not be visible to anyone before the live reveal at the workshop.

The rest of the deck (opening remarks, holding/break pages, program, speakers,
panel) is public: https://github.com/andreabritto/ai4powergrids-slides

## Before presenting

Fill in the two `TODO` lines on the Best Paper Award slide in `index.html`
(`award__title` and `award__authors`), once the winner is decided. Keep this repo
private until after the award has been announced live.

## Viewing / presenting

Open `index.html` directly in a browser (no server or build step needed), or run
any static file server from this folder, e.g. `python -m http.server`.

- → / Space / click: next slide or reveal the next fragment
- ← : previous
- F : fullscreen
- Ctrl+P → *Save as PDF* (background graphics on, margins none) to export slides

This repo intentionally does not include the data-driven opening-remarks slides,
build tooling, or paper datasets from the main deck; it's just these five slides
plus the shared deck engine (`assets/deck.css`, `assets/deck.js`,
`assets/grid-animation.js`).
