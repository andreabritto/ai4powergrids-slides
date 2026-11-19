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
| `#welcome` | Welcome | before 08:30 |
| `#opening` | Opening remarks (7 slides) | 08:30 |
| `#break-1` | Break & poster setup | 10:00 |
| `#posters-1` | Poster session 1 | 11:15 |
| `#lunch` | Informal network lunch, with the menu | 12:00 |
| `#panel` | Panel | 13:00 |
| `#posters-2` | Coffee & poster session 2 | 15:00 |
| `#closing` | Closing remarks (5 slides) | 16:45 |

During talks the projector shows the speaker's laptop. The break slides show a "back at" time and the next two sessions; their text is plain HTML in `index.html`.

## Edit

- Each `<section class="slide">` in `index.html` is one slide. Copy one to add a new slide.
- Placeholders are marked `TODO` (best paper, takeaways, sponsor, panel moderator).
- `class="fragment"` reveals an element on the next key press.
- Hero slides (`slide--hero`) show the animated banner and accept:
  - `data-focus-x` / `data-focus-y` (0–100): which part of the banner to show
  - `data-intensity`: animation strength (e.g. `0.6` subtle, `1.3` strong)
  - `data-speed`: animation speed (default `0.5`; `1` is twice as fast)
  - `data-pan`: the background slowly pans across the whole banner, in sync across slides; value = seconds per sweep (default `180`, `0` = fixed view at `data-focus-x`)

## QR codes

`assets/qr/website.svg` and `assets/qr/openreview.svg` are static files, so they work offline.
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
