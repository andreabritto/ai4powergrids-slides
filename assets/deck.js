/*
 * Minimal slide engine.
 *   → / Space / PageDown / click : next step (fragment) or slide
 *   ← / PageUp / Backspace       : previous
 *   Home / End                   : first / last slide
 *   F                            : toggle fullscreen
 *   B or .                       : black screen
 *   H                            : hide/show progress bar + hints
 * URL hash deep-links to a slide by number (#5) or by id (#lunch, #posters-1, ...).
 */
(function () {
  'use strict';

  const deck = document.querySelector('.deck');
  const slides = Array.from(deck.querySelectorAll('.slide'));
  const progress = document.querySelector('.progress');
  let index = 0;
  const animations = new Map();

  function fit() {
    const s = Math.min(window.innerWidth / 1920, window.innerHeight / 1080);
    deck.style.setProperty('--deck-scale', s);
  }

  function fragments(slide) { return Array.from(slide.querySelectorAll('.fragment')); }

  function heroAnimation(slide) {
    const bg = slide.querySelector('.hero-bg');
    if (!bg || !window.GridAnimation) return null;
    if (!animations.has(slide)) {
      const fx = parseFloat(slide.dataset.focusX ?? '50') / 100;
      const fy = parseFloat(slide.dataset.focusY ?? '50') / 100;
      bg.style.setProperty('--focus-x', fx * 100 + '%');
      bg.style.setProperty('--focus-y', fy * 100 + '%');
      animations.set(slide, new GridAnimation(bg, {
        focusX: fx,
        focusY: fy,
        intensity: parseFloat(slide.dataset.intensity ?? '1'),
        speed: parseFloat(slide.dataset.speed ?? '0.5'),
        pan: parseFloat(slide.dataset.pan ?? '180'),
      }));
    }
    return animations.get(slide);
  }

  // Count-up animation for the "at a glance" stat grid: each number eases from 0 to
  // its real value whenever its slide becomes active. The target is cached on first
  // run (as text), so it survives re-entering the slide and skips non-numeric values.
  function animateCount(el) {
    if (!el.dataset.countTarget) el.dataset.countTarget = el.textContent.trim();
    const target = el.dataset.countTarget;
    const m = target.match(/^([\d,]+)(.*)$/);
    if (!m) return;
    const end = parseInt(m[1].replace(/,/g, ''), 10);
    const suffix = m[2];
    const duration = 800;
    const start = performance.now();
    (function frame(now) {
      const t = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      el.textContent = Math.round(end * eased).toLocaleString('en-US') + suffix;
      if (t < 1) requestAnimationFrame(frame); else el.textContent = target;
    })(start);
  }

  function show(i, { revealAll = false } = {}) {
    index = Math.max(0, Math.min(slides.length - 1, i));
    slides.forEach((s, j) => {
      const active = j === index;
      s.classList.toggle('is-active', active);
      s.setAttribute('aria-hidden', String(!active));
      const anim = s.querySelector('.hero-bg') ? heroAnimation(s) : null;
      if (anim) active ? anim.start() : anim.stop();
    });
    slides[index].querySelectorAll('.stats .stat__value, .stats [data-wd]').forEach(animateCount);
    fragments(slides[index]).forEach((f) => f.classList.toggle('is-visible', revealAll));
    // Progress, like the slide numbers, is measured within the current part of the deck.
    const group = Array.from((slides[index].closest('.part') || deck).querySelectorAll('.slide'));
    progress.style.width = ((group.indexOf(slides[index]) + 1) / group.length) * 100 + '%';
    document.body.classList.toggle('on-hold', slides[index].classList.contains('slide--hold'));
    const tag = '#' + (slides[index].id || index + 1);
    if (location.hash !== tag) history.replaceState(null, '', tag);
  }

  function next() {
    const hidden = fragments(slides[index]).filter((f) => !f.classList.contains('is-visible'));
    if (hidden.length) { hidden[0].classList.add('is-visible'); return; }
    if (index < slides.length - 1) show(index + 1);
  }

  function prev() {
    const visible = fragments(slides[index]).filter((f) => f.classList.contains('is-visible'));
    if (visible.length) { visible[visible.length - 1].classList.remove('is-visible'); return; }
    if (index > 0) show(index - 1, { revealAll: true });
  }

  document.addEventListener('keydown', (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    switch (e.key) {
      case 'ArrowRight': case 'ArrowDown': case ' ': case 'PageDown': case 'Enter':
        e.preventDefault(); next(); break;
      case 'ArrowLeft': case 'ArrowUp': case 'PageUp': case 'Backspace':
        e.preventDefault(); prev(); break;
      case 'Home': show(0); break;
      case 'End': show(slides.length - 1); break;
      case 'f': case 'F':
        if (document.fullscreenElement) document.exitFullscreen();
        else document.documentElement.requestFullscreen?.();
        break;
      case 'b': case 'B': case '.':
        document.body.classList.toggle('blackout'); break;
      case 'h': case 'H':
        document.body.classList.toggle('chrome-hidden'); break;
    }
  });
  document.addEventListener('click', (e) => {
    if (e.target.closest('a')) return;
    e.clientX < window.innerWidth / 3 ? prev() : next();
  });

  // Slide numbers count within each part of the deck (opening, panel, closing).
  slides.forEach((s) => {
    const n = s.querySelector('.slide__num');
    if (!n) return;
    const group = Array.from((s.closest('.part') || deck).querySelectorAll('.slide'));
    n.textContent = `${group.indexOf(s) + 1} / ${group.length}`;
  });

  // Hide hints after a few seconds.
  setTimeout(() => document.body.classList.add('hint-gone'), 4000);

  // Live clock (Sydney time) shown on break/holding slides.
  const clockValue = document.querySelector('.hold-clock__value');
  if (clockValue) {
    const clockFormat = new Intl.DateTimeFormat('en-AU', {
      timeZone: 'Australia/Sydney',
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
    });
    // e.g. "3:47 pm" -> "3:47pm", to match the deck's compact 12-hour style elsewhere.
    const tickClock = () => { clockValue.textContent = clockFormat.format(new Date()).replace(/\s/g, '').toLowerCase(); };
    tickClock();
    setInterval(tickClock, 1000);
  }

  // Bottom-bar rotator: cross-fades between panes (e.g. "Coming up" and a sponsor
  // callout) every few seconds. Independent per .hold-rotator, so adding more panes
  // or rotators elsewhere just works.
  document.querySelectorAll('.hold-rotator').forEach((rotator) => {
    const panes = Array.from(rotator.querySelectorAll('.hold-rotator__pane'));
    if (panes.length < 2) return;
    let active = panes.findIndex((p) => p.classList.contains('is-visible'));
    if (active < 0) active = 0;
    setInterval(() => {
      panes[active].classList.remove('is-visible');
      active = (active + 1) % panes.length;
      panes[active].classList.add('is-visible');
    }, 7000);
  });

  window.addEventListener('resize', fit);
  function fromHash() {
    const h = decodeURIComponent(location.hash.slice(1));
    const byId = slides.findIndex((s) => s.id && s.id === h);
    return byId >= 0 ? byId : (parseInt(h, 10) - 1 || 0);
  }
  window.addEventListener('hashchange', () => show(fromHash()));
  // Print: reveal all fragments.
  window.addEventListener('beforeprint', () => document.querySelectorAll('.fragment').forEach((f) => f.classList.add('is-visible')));

  fit();
  show(fromHash());
})();
