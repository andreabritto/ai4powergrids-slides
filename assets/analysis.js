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
  const list = (xs) => (xs.length <= 1 ? xs.join('') : xs.slice(0, -1).join(', ') + ' and ' + xs[xs.length - 1]);

  function cmpRows(el, rows) {
    const max = Math.max(...rows.map((r) => Math.max(r.ws_pct, r.main_pct)), 1);
    el.innerHTML = rows.map((r) => `
      <div class="cmp-row">
        <div class="cmp-label">${esc(r.label)}</div>
        <div class="cmp-bars">
          <div class="cmp-bar cmp-bar--ws"><i style="width:${(r.ws_pct / max) * 100}%"></i></div>
          <div class="cmp-bar cmp-bar--main"><i style="width:${(r.main_pct / max) * 100}%"></i></div>
        </div>
        <div class="cmp-vals"><span class="ws">${f1(r.ws_pct)}%</span><span class="vs">vs</span><span class="main">${f1(r.main_pct)}%</span><span class="mark">${mark(r)}</span></div>
      </div>`).join('');
  }

  // ---- Slide: problem areas -------------------------------------------
  const areaEl = $('wa-areas');
  if (areaEl) {
    const max = Math.max(...D.areas.map((a) => a.count_max));
    areaEl.innerHTML = D.areas.map((a) => `
      <div class="area-row">
        <div class="area-row__label">${esc(a.label)}<span class="area-row__ex">${esc(a.examples)}</span></div>
        <div class="cmp-bar cmp-bar--ws" style="height:22px"><i style="width:${(a.count / max) * 100}%"></i></div>
        <div class="area-row__num">${a.count}<span>${Math.round(a.pct)}%</span></div>
      </div>`).join('');
    const pr = D.profile;
    $('wa-data').innerHTML = [['y', 'simulated', 'simulated / synthetic only'], ['p', 'mixed', 'real + simulated'], ['n', 'real', 'real only']]
      .map(([cls, k, name]) => `<div class="stk-seg stk-seg--${cls}" style="flex:${pr.data[k]}"><span>${pr.data[k]}&nbsp;&middot;&nbsp;${name}</span></div>`).join('');
    $('wa-note').textContent = `${pr.second_area} of ${n} papers also touch a second area, so these are primary areas only.`;
  }

  // ---- Slide: how our papers differ from the main conference ----------
  const cardsEl = $('wc-cards');
  if (cardsEl) {
    const pe = D.main_power_energy;
    $('wc-finding').innerHTML = `Only <strong>${pe.count} of ${fmt(D.meta.n_main)}</strong> papers presented in Sydney (${pe.pct}%) are primarily about power &amp; energy systems.`;
    const pick = [['Physics-informed / grounded', 'Physics-informed'], ['Time series & forecasting', 'Time series & forecasting'],
                  ['Graph neural networks', 'Graph neural networks'], ['LLMs / language models', 'LLMs']];
    const strongest = (r) => (r.robust ? 'robust' : 'suggestive');
    cardsEl.innerHTML = pick.map(([label, name]) => {
      const r = D.themes.find((t) => t.label === label);
      if (!r) return '';
      const dir = r.direction === 'less' ? 'fewer' : 'more';
      return `
      <div class="wc-card">
        <div class="wc-card__tag wc-card__tag--${r.robust ? 'robust' : 'sugg'}">${strongest(r)} &middot; ${dir}</div>
        <div class="wc-card__name">${esc(name)}</div>
        <div class="wc-card__big">${f1(r.ws_pct)}%<span> of our papers</span></div>
        <div class="wc-card__vs">vs <strong>${f1(r.main_pct)}%</strong> of main-track papers</div>
        <div class="wc-card__small">${r.ws_count} of ${n} papers &middot; any mention: ${f1(r.ws_pct_loose)}% vs ${f1(r.main_pct_loose)}%</div>
      </div>`;
    }).join('');
  }

  const backupEl = $('wb-themes');
  if (backupEl) cmpRows(backupEl, D.themes);

  // ---- Slide: benchmarks & evaluation -----------------------------------
  const evalEl = $('we-rows');
  if (evalEl) {
    cmpRows(evalEl, D.evaluation);
    const b = D.benchmarks;
    $('we-bench-head').innerHTML = `${b.hand_count} of ${n} papers (${Math.round(b.hand_pct)}%) introduce a new benchmark<span class="an-card__sub"> &middot; ${b.primary} primary, ${b.contribution} secondary &middot; hand-read, not comparable to the keyword rows</span>`;
    $('we-bench-list').innerHTML = b.titles.map((t) => `<li>${esc(t)}</li>`).join('');
    const pe = D.main_power_energy;
    $('we-main').innerHTML = `<strong>${pe.in_eval_track} of the ${pe.count}</strong> main-conference power &amp; energy papers (${Math.round(100 * pe.in_eval_track / pe.count)}%) are in the Evaluations &amp; Datasets track, versus ${Math.round(pe.eval_track_share_main)}% of all papers: ${esc(pe.eval_track_names.join(', '))}. Small numbers, so suggestive.`;
    const ds = D.evaluation.find((r) => r.label.startsWith('Open datasets'));
    const fe = D.evaluation.find((r) => r.label.startsWith('Physical feasibility'));
    $('we-finding').innerHTML = `Feasibility and structural shift are where the workshop differs most from the main conference (feasibility ${f1(fe.ws_pct)}% vs ${f1(fe.main_pct)}%). On datasets: <strong>${ds.ws_count} of ${n} abstracts focus on one</strong>, but ${b.releases_new_data} papers release newly built data${b.new_data_all_in_benchmarks ? ', all packaged inside benchmark papers' : ''}.`;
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
  }
})();
