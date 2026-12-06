/* Renders the workshop analysis slides from window.WORKSHOP_DATA (see tools/build_workshop_data.py).
   Every number and every finding sentence on those slides is generated here, not typed by hand. */
(function () {
  'use strict';
  const D = window.WORKSHOP_DATA;
  if (!D) return;

  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const f1 = (x) => Number(x).toFixed(1);
  const fmt = (n) => Number(n).toLocaleString('en-US');
  const $ = (id) => document.getElementById(id);
  const n = D.meta.n_workshop;

  // generic text binding: <span data-wd="meta.n_workshop">
  document.querySelectorAll('[data-wd]').forEach((el) => {
    const v = el.dataset.wd.split('.').reduce((o, k) => (o == null ? o : o[k]), D);
    if (v != null) el.textContent = typeof v === 'number' ? fmt(v) : String(v);
  });

  // ● = significant under both matching rules, ○ = under exactly one
  const mark = (r) => (r.robust ? '\u25CF' : (r.sig || r.sig_loose) ? '\u25CB' : '');

  function cmpRows(el, rows) {
    // Bar width = the percentage itself (0-100%), same absolute scale as the areas
    // slide, not indexed to the largest value here. Otherwise a bar like 9.7% can
    // visually read as "about a third" just because something else here is 29%.
    el.innerHTML = rows.map((r) => `
      <div class="cmp-row">
        <div class="cmp-label">${esc(r.label)}</div>
        <div class="cmp-bars">
          <div class="cmp-bar cmp-bar--ws"><i style="width:${r.ws_pct}%"></i></div>
          <div class="cmp-bar cmp-bar--main"><i style="width:${r.main_pct}%"></i></div>
        </div>
        <div class="cmp-vals"><span class="ws">${f1(r.ws_pct)}%</span><span class="vs">vs</span><span class="main">${f1(r.main_pct)}%</span><span class="mark">${mark(r)}</span></div>
      </div>`).join('');
  }

  // ---- Slide: problem areas -------------------------------------------
  const areaEl = $('wa-areas');
  if (areaEl) {
    // Bar width = share of all 31 papers (same number as the adjacent % label),
    // not scaled against the largest category, so the bar and the label agree.
    areaEl.innerHTML = D.areas.map((a) => `
      <div class="area-row">
        <div class="area-row__label">${esc(a.label)}<span class="area-row__ex">${esc(a.examples)}</span></div>
        <div class="cmp-bar cmp-bar--ws" style="height:22px"><i style="width:${a.pct}%"></i></div>
        <div class="area-row__num">${a.count}<span>${Math.round(a.pct)}%</span></div>
      </div>`).join('');
    const pr = D.profile;
    $('wa-data').innerHTML = [['y', 'simulated', 'simulated / synthetic only'], ['p', 'mixed', 'real + simulated'], ['n', 'real', 'real only']]
      .map(([cls, k, name]) => `<div class="stk-seg stk-seg--${cls}" style="flex:${pr.data[k]}"><span>${pr.data[k]}&nbsp;&middot;&nbsp;${name}</span></div>`).join('');
    $('wa-note').textContent = `${pr.second_area} of ${n} papers also touch a second area, so these are primary areas only.`;
    // Headline = the finding, not the topic: D.areas is already sorted largest-first.
    const topArea = D.areas[0];
    $('wa-title').textContent = `${topArea.label} is our biggest focus: ${Math.round(topArea.pct)}% of papers`;
  }

  // ---- Slide: how rare power & energy papers are at NeurIPS (early hook) ----
  const pctEl = $('wc-pct');
  if (pctEl) {
    const pe = D.main_power_energy;
    pctEl.innerHTML = `${pe.pct}<span>%</span>`;
    $('wc-pct-label').innerHTML = `of all <strong>${fmt(D.meta.n_main)}</strong> NeurIPS 2026 papers in Sydney are primarily about power &amp; energy systems: just <strong>${fmt(pe.count)}</strong>, about <strong>1 in ${fmt(pe.one_in)}</strong>.`;
  }

  // Same metric for other application domains. Bars share one 0-3% scale (not 0-100%),
  // otherwise the power bar would be invisible, which is the point but also unreadable.
  const domEl = $('wc-domains');
  if (domEl) {
    const dm = D.domains;
    const scale = Math.ceil(Math.max(...dm.rows.map((r) => r.pct)));
    const base = dm.rows.find((r) => r.key === 'power').count;
    domEl.innerHTML = dm.rows.map((r) => `
      <div class="dom-row${r.key === 'power' ? ' dom-row--power' : ''}">
        <div class="dom-row__label">${esc(r.label)}</div>
        <div class="cmp-bar cmp-bar--ws"><i style="width:${Math.max(1.2, 100 * r.pct / scale)}%"></i></div>
        <div class="dom-row__pct">${r.pct.toFixed(r.pct < 1 ? 2 : 1)}%</div>
        <div class="dom-row__x">${r.key === 'power' ? '' : Math.round(r.count / base) + '\u00D7'}</div>
      </div>`).join('');
    const wb = dm.with_borderline;
    $('wc-domains-note').innerHTML = `Share of all ${fmt(dm.n_reviewed)} Sydney papers where the field is the main motivation <em>and</em> the main evaluation setting. Same rule and same keyword-then-read-each-paper process for every field; borderline cases excluded (counting them: power ${wb.power}%, environment ${wb.environment}%, transport ${wb.transport}%, healthcare ${wb.health}%).`;
  }

  // ---- Slide: how our papers differ from the main conference ----------
  // Themes bar chart, reusing the same ws%-vs-main% bars as the rest of the deck
  // so there's one normalization rule everywhere, not a separate "Nx" stat.
  const themesEl = $('wc-themes-rows');
  if (themesEl) {
    const themeLabels = ['Physics-informed / grounded', 'Time series & forecasting', 'Graph neural networks', 'LLMs / language models'];
    const themeRows = themeLabels.map((l) => D.themes.find((t) => t.label === l)).filter(Boolean);
    cmpRows(themesEl, themeRows);
    $('wc-note').innerHTML = `Keyword in the title, or at least twice in the abstract, same rule for both. With 2&ndash;4 workshop papers per topic, read direction, not precision.`;
    // Headline = the finding: lead with the strongest, most robust theme (physics-informed).
    const r = D.themes.find((t) => t.label === 'Physics-informed / grounded');
    const ratio = r.main_pct > 0 ? Math.round(r.ws_pct / r.main_pct) : null;
    $('wc-title').textContent = ratio
      ? `We're ${ratio}x more physics-minded than the main track (${f1(r.ws_pct)}% vs ${f1(r.main_pct)}%)`
      : 'How our papers differ from the main track';
  }


  // ---- Slide: how the papers did on the CFP domain checklist ------------
  const ckEl = $('wk-rows');
  if (ckEl) {
    const cl = D.checklist;
    const seg = (cls, k) => (k ? `<div class="stk-seg stk-seg--${cls}" style="flex:${k}"><span>${k}</span></div>` : '');
    ckEl.innerHTML = cl.items.map((it) => `
      <div class="stk-row">
        <div class="cmp-label">${esc(it.label)}</div>
        <div class="stk">${seg('y', it.Y)}${seg('p', it.P)}${seg('n', it.N)}${seg('na', it.NA)}${seg('m', it.M)}</div>
      </div>`).join('');
    $('wk-title').textContent = `Only ${cl.n_all_clear} of ${n} papers clear every item on our own checklist`;
  }
})();
