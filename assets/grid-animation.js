/*
 * GridAnimation – animated overlay for the AI4PowerGrids banner.
 *
 * Draws on a <canvas> positioned over an element whose background is banner.png
 * rendered with `background-size: cover`. All geometry comes from GRID_DATA
 * (image-pixel coordinates, see tools/extract_grid_data.py), so effects line up
 * with the artwork:
 *   - power-line half: glows travel along the actual transmission wires
 *   - network half: pulses hop between nodes over visible links, turning pink
 *     towards the analytics charts
 *   - chart lines: sweeps along the cyan wave and the two pink lines
 *   - every bright node blinks softly
 *
 * Usage:
 *   const anim = new GridAnimation(heroEl, { focusX: 0.5, focusY: 0.5, speed: 0.5, pan: 180 });
 *   anim.start(); anim.stop();
 */
(function () {
  'use strict';

  const DATA = window.GRID_DATA;
  const COLORS = {
    node: [140, 220, 255],
    wire: [150, 235, 255],
    pulse: [120, 230, 255],
    pink: [255, 120, 215],
    cyan: [110, 240, 255],
    purple: [205, 140, 255],
  };
  const ANALYTICS_X = [1380, 1700]; // network pulses fade from cyan to pink across this range
  const HANDOFF_X = 850;            // wire glows ending past here continue into the network

  function makeGlowSprite(rgb, size) {
    const c = document.createElement('canvas');
    c.width = c.height = size;
    const g = c.getContext('2d');
    const r = size / 2;
    const grad = g.createRadialGradient(r, r, 0, r, r, r);
    grad.addColorStop(0, 'rgba(255,255,255,1)');
    grad.addColorStop(0.12, `rgba(${rgb},0.95)`);
    grad.addColorStop(0.35, `rgba(${rgb},0.35)`);
    grad.addColorStop(1, `rgba(${rgb},0)`);
    g.fillStyle = grad;
    g.fillRect(0, 0, size, size);
    return c;
  }

  function smooth(points, passes) {
    let p = points.map((q) => q.slice());
    for (let k = 0; k < passes; k++) {
      p = p.map((q, i) => {
        if (i === 0 || i === p.length - 1) return q;
        return [(p[i - 1][0] + q[0] + p[i + 1][0]) / 3, (p[i - 1][1] + q[1] + p[i + 1][1]) / 3];
      });
    }
    return p;
  }

  function buildPolyline(points, passes = 3) {
    const pts = smooth(points, passes);
    const cum = [0];
    for (let i = 1; i < pts.length; i++) {
      cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
    }
    return { pts, cum, length: cum[cum.length - 1] };
  }

  function pointAt(poly, d) {
    const { pts, cum } = poly;
    d = Math.max(0, Math.min(poly.length, d));
    let lo = 1, hi = cum.length - 1;
    while (lo < hi) { const m = (lo + hi) >> 1; if (cum[m] < d) lo = m + 1; else hi = m; }
    const i = lo;
    const t = (d - cum[i - 1]) / (cum[i] - cum[i - 1] || 1);
    return [pts[i - 1][0] + (pts[i][0] - pts[i - 1][0]) * t, pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * t];
  }

  const lerp = (a, b, t) => a.map((v, i) => Math.round(v + (b[i] - v) * t));
  const rand = (a, b) => a + Math.random() * (b - a);

  class GridAnimation {
    constructor(host, opts = {}) {
      if (!DATA) throw new Error('GRID_DATA not loaded');
      this.host = host;
      this.focusX = opts.focusX ?? 0.5;
      this.focusY = opts.focusY ?? 0.5;
      this.intensity = opts.intensity ?? 1;
      this.speed = opts.speed ?? 0.5;
      // Slow horizontal pan across the banner: seconds per full left→right→left sweep (0 = off).
      // Driven by the page clock, so every instance on a page shows the same view at the same moment.
      this.pan = opts.pan ?? 0;
      this.panAmp = opts.panAmplitude ?? 0.42;
      this.time = 0;
      this.reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

      this.canvas = document.createElement('canvas');
      this.canvas.className = 'grid-anim';
      this.canvas.setAttribute('aria-hidden', 'true');
      host.appendChild(this.canvas);
      this.ctx = this.canvas.getContext('2d');

      // Blinking nodes
      const maxS = Math.max(...DATA.nodes.map((n) => n[2]));
      this.nodes = DATA.nodes.map(([x, y, s]) => ({
        x, y,
        s: s / maxS,
        phase: Math.random() * Math.PI * 2,
        freq: 0.25 + Math.random() * 0.9,
        flash: 0,
      }));
      const nodeAt = new Map(this.nodes.map((n) => [n.x + ',' + n.y, n]));

      // Power-line half
      this.wires = DATA.wires.map((w) => buildPolyline(w, 2));
      this.wireWeights = this.wires.map((w) => w.length);
      this.wireComets = Array.from({ length: opts.wirePulses ?? 8 }, () => this.spawnWireComet(true));

      // Network half
      this.net = DATA.net.nodes.map(([x, y]) => ({ x, y, blink: nodeAt.get(x + ',' + y) }));
      this.adj = this.net.map(() => []);
      DATA.net.edges.forEach(([a, b]) => { this.adj[a].push(b); this.adj[b].push(a); });
      this.netPulses = Array.from({ length: opts.pulses ?? 12 }, () => this.spawnNetPulse(null, true));

      // Chart curves
      this.curves = DATA.curves.map((c) => buildPolyline(c));
      this.curveColors = [COLORS.cyan, COLORS.purple, COLORS.pink];
      this.curveState = this.curves.map((c, i) => ({ d: -i * 450, speed: 240 + i * 40 }));

      this.sprites = {};
      for (const k of ['node', 'wire', 'cyan', 'purple', 'pink']) this.sprites[k] = makeGlowSprite(COLORS[k].join(','), 64);
      this.pinkSprite = this.sprites.pink;

      this.running = false;
      this.last = 0;
      this.loop = this.loop.bind(this);
      this.resize = this.resize.bind(this);
      this.ro = new ResizeObserver(this.resize);
      this.ro.observe(host);
      this.resize();
    }

    spawnWireComet(randomProgress) {
      const total = this.wireWeights.reduce((a, b) => a + b, 0);
      let r = Math.random() * total, w = 0;
      while (r > this.wireWeights[w] && w < this.wires.length - 1) r -= this.wireWeights[w++];
      const len = this.wires[w].length;
      return {
        w,
        d: randomProgress ? rand(-len * 0.5, len) : rand(-400, -50),
        speed: rand(260, 420),
        tail: rand(140, 240),
      };
    }

    spawnNetPulse(from, randomProgress) {
      if (from == null) from = Math.floor(Math.random() * this.net.length);
      const nbrs = this.adj[from];
      const to = nbrs.length ? nbrs[Math.floor(Math.random() * nbrs.length)] : from;
      return { from, to, t: randomProgress ? Math.random() : 0, speed: rand(200, 420), hops: 3 + Math.floor(Math.random() * 8) };
    }

    nearestNet(x, y) {
      let best = 0, bd = Infinity;
      this.net.forEach((n, i) => { const d = (n.x - x) ** 2 + (n.y - y) ** 2; if (d < bd) { bd = d; best = i; } });
      return best;
    }

    resize() {
      const rect = this.host.getBoundingClientRect();
      // Host may be CSS-transformed (scaled slide stage); use layout size × on-screen scale.
      const cssW = this.host.clientWidth || rect.width;
      const cssH = this.host.clientHeight || rect.height;
      const screenScale = cssW ? rect.width / cssW : 1;
      const dpr = Math.min(2, (window.devicePixelRatio || 1) * screenScale);
      this.canvas.width = Math.max(1, Math.round(cssW * dpr));
      this.canvas.height = Math.max(1, Math.round(cssH * dpr));
      this.canvas.style.width = cssW + 'px';
      this.canvas.style.height = cssH + 'px';
      this.view = { cssW, cssH, dpr };
      this.updateOffsets();
      if (!this.running) this.draw(this.time);
    }

    // Replicate background-size: cover + background-position: focusX focusY.
    updateOffsets() {
      const { cssW, cssH, dpr } = this.view;
      const s = Math.max(cssW / DATA.w, cssH / DATA.h);
      this.scale = s * dpr;
      this.ox = (cssW - DATA.w * s) * this.focusX * dpr;
      this.oy = (cssH - DATA.h * s) * this.focusY * dpr;
    }

    // Move the visible part of the banner (0–1, like background-position %), e.g. for a slow pan.
    setFocus(fx, fy = this.focusY) {
      this.focusX = fx;
      this.focusY = fy;
      this.host.style.backgroundPosition = `${fx * 100}% ${fy * 100}%`;
      this.updateOffsets();
    }

    map(x, y) { return [this.ox + x * this.scale, this.oy + y * this.scale]; }

    start() {
      if (this.running) return;
      this.running = true;
      this.last = performance.now();
      if (this.reduced) { this.draw(0); return; }
      requestAnimationFrame(this.loop);
    }

    stop() { this.running = false; }

    destroy() { this.stop(); this.ro.disconnect(); this.canvas.remove(); }

    loop(now) {
      if (!this.running) return;
      const dt = Math.min(0.05, (now - this.last) / 1000) * this.speed;
      this.last = now;
      this.time += dt;
      if (this.pan) this.setFocus(0.5 - this.panAmp * Math.cos(((now / 1000) / this.pan) * Math.PI * 2));
      this.update(dt);
      this.draw(this.time);
      requestAnimationFrame(this.loop);
    }

    update(dt) {
      for (const n of this.nodes) n.flash = Math.max(0, n.flash - dt * 1.6);

      // Glows along the wires; those reaching the network carry on as network pulses.
      this.wireComets.forEach((c, i) => {
        c.d += c.speed * dt;
        const wire = this.wires[c.w];
        if (c.d - c.tail > wire.length) {
          const end = wire.pts[wire.pts.length - 1];
          if (end[0] >= HANDOFF_X && this.netPulses.length < 24) {
            this.netPulses.push(this.spawnNetPulse(this.nearestNet(end[0], end[1]), false));
          }
          this.wireComets[i] = this.spawnWireComet(false);
        }
      });

      const base = 12;
      for (let i = this.netPulses.length - 1; i >= 0; i--) {
        const p = this.netPulses[i];
        const a = this.net[p.from], b = this.net[p.to];
        const len = Math.hypot(b.x - a.x, b.y - a.y) || 1;
        p.t += (p.speed * dt) / len;
        if (p.t < 1) continue;
        if (b.blink) b.blink.flash = Math.min(1, b.blink.flash + 0.8);
        p.hops--;
        const options = this.adj[p.to].filter((j) => j !== p.from);
        if (p.hops <= 0 || !options.length) {
          // Keep a steady base population; extra hand-off pulses just expire.
          if (this.netPulses.length > base) this.netPulses.splice(i, 1);
          else this.netPulses[i] = this.spawnNetPulse(null, false);
          continue;
        }
        p.from = p.to;
        p.to = options[Math.floor(Math.random() * options.length)];
        p.t = 0;
      }

      this.curveState.forEach((c, i) => {
        c.d += c.speed * dt;
        if (c.d > this.curves[i].length + 400) c.d = -300 - Math.random() * 500;
      });
    }

    drawSprite(sprite, x, y, size, alpha) {
      if (alpha <= 0.01) return;
      const ctx = this.ctx;
      ctx.globalAlpha = Math.min(1, alpha);
      ctx.drawImage(sprite, x - size / 2, y - size / 2, size, size);
    }

    // A glowing head travelling along a polyline with a fading tail.
    drawComet(poly, d, tail, rgb, width, sprite, headSize, alpha) {
      const ctx = this.ctx;
      const k = this.scale;
      const steps = 28;
      ctx.strokeStyle = `rgb(${rgb})`;
      for (let s = 0; s < steps; s++) {
        const d0 = d - tail + (tail * s) / steps;
        const d1 = d - tail + (tail * (s + 1)) / steps;
        if (d1 < 0 || d0 > poly.length) continue;
        const [x0, y0] = this.map(...pointAt(poly, d0));
        const [x1, y1] = this.map(...pointAt(poly, d1));
        const f = (s + 1) / steps;
        ctx.globalAlpha = f * f * 0.9 * alpha;
        ctx.lineWidth = Math.max(1, (0.8 + width * f) * k);
        ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
      }
      if (d >= 0 && d <= poly.length) {
        const [hx, hy] = this.map(...pointAt(poly, d));
        this.drawSprite(sprite, hx, hy, headSize * k, alpha);
      }
    }

    draw(t) {
      const ctx = this.ctx;
      const k = this.scale;
      const I = this.intensity;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
      ctx.globalCompositeOperation = 'lighter';
      ctx.lineCap = 'round';

      // 1. Blinking nodes
      for (const n of this.nodes) {
        const [x, y] = this.map(n.x, n.y);
        const blink = Math.pow(Math.max(0, Math.sin(t * n.freq * Math.PI * 2 + n.phase)), 6);
        const a = (0.12 + 0.75 * blink * (0.4 + 0.6 * n.s) + n.flash) * I;
        const size = (14 + 26 * n.s + 30 * n.flash) * k;
        this.drawSprite(this.sprites.node, x, y, size, a);
      }

      // 2. Glows travelling along the transmission wires
      for (const c of this.wireComets) {
        this.drawComet(this.wires[c.w], c.d, c.tail, COLORS.wire, 2.2, this.sprites.wire, 30, 0.95 * I);
      }

      // 3. Network pulses, turning pink towards the analytics side
      for (const p of this.netPulses) {
        const a = this.net[p.from], b = this.net[p.to];
        const hx = a.x + (b.x - a.x) * p.t, hy = a.y + (b.y - a.y) * p.t;
        const tailT = Math.max(0, p.t - 0.45);
        const tx = a.x + (b.x - a.x) * tailT, ty = a.y + (b.y - a.y) * tailT;
        const pinkness = Math.min(1, Math.max(0, (hx - ANALYTICS_X[0]) / (ANALYTICS_X[1] - ANALYTICS_X[0])));
        const rgb = lerp(COLORS.pulse, COLORS.pink, pinkness);
        const [X1, Y1] = this.map(tx, ty);
        const [X2, Y2] = this.map(hx, hy);
        const grad = ctx.createLinearGradient(X1, Y1, X2, Y2);
        grad.addColorStop(0, `rgba(${rgb},0)`);
        grad.addColorStop(1, `rgba(${rgb},0.9)`);
        ctx.globalAlpha = I;
        ctx.strokeStyle = grad;
        ctx.lineWidth = Math.max(1, 2.2 * k);
        ctx.beginPath(); ctx.moveTo(X1, Y1); ctx.lineTo(X2, Y2); ctx.stroke();
        this.drawSprite(this.sprites.node, X2, Y2, 22 * k, 0.9 * I * (1 - pinkness));
        this.drawSprite(this.pinkSprite, X2, Y2, 24 * k, 0.9 * I * pinkness);
      }

      // 4. Sweeps along the chart lines, with a beacon at each end point
      this.curves.forEach((poly, i) => {
        const c = this.curveState[i];
        const rgb = this.curveColors[i];
        const sprite = [this.sprites.cyan, this.sprites.purple, this.sprites.pink][i];
        this.drawComet(poly, c.d, 260, rgb, 2.6, sprite, 46, I);
        const end = poly.pts[poly.pts.length - 1];
        const [ex, ey] = this.map(end[0], end[1]);
        const arrive = Math.max(0, 1 - Math.abs(c.d - poly.length) / 220);
        const breathe = 0.35 + 0.25 * Math.sin(t * 2.2 + i);
        this.drawSprite(sprite, ex, ey, (30 + 50 * arrive) * k, (breathe + arrive) * I);
      });

      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';
    }
  }

  window.GridAnimation = GridAnimation;
})();
