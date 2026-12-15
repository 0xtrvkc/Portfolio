/* Fun mode visual layer, loaded inside the Fun mode document after its main script.
 *
 *  1. Reveal     – the page dissolves in through animated noise (shader-reveal idea, SmoothUI, MIT).
 *  2. Neon sign  – the "trvkc" wordmark as glass neon tubes that buzz on, with one flickering
 *                  letter (Glassblown Neon, ThreeUI, MIT; T R V K C glyphs drawn for this site).
 *  3. Beat sync  – the Fun mode music emits 'trvkc:beat'; the sign, cards, aurora and footer pulse to it.
 *  4. Card deck  – on phones the project cards become a swipeable cover-flow deck.
 *  5. Footer     – a giant dot-matrix TRVKC that ripples under the cursor or finger
 *                  (Epilude footer technique, ThreeUI, MIT).
 *
 * Everything stops when Fun mode is left: clean-up is registered with the main script.
 */
(function () {
  'use strict';

  var alive = true;
  var events = typeof AbortController === 'function' ? new AbortController() : null;
  var frames = [], timers = [], observers = [], cleanups = [];
  var dpr = Math.min(window.devicePixelRatio || 1, 2);
  var coarse = false;
  try { coarse = window.matchMedia('(pointer: coarse)').matches; } catch (e) {}

  function on(target, type, fn, opts) {
    var o = opts || {};
    if (events) o.signal = events.signal;
    target.addEventListener(type, fn, o);
    if (!events) cleanups.push(function () { target.removeEventListener(type, fn, o); });
  }
  function raf(fn) {
    if (!alive) return 0;
    var id = requestAnimationFrame(function (t) { if (alive) fn(t); });
    frames.push(id);
    if (frames.length > 64) frames.splice(0, 32);
    return id;
  }
  function later(fn, ms) {
    if (!alive) return 0;
    var id = setTimeout(function () { if (alive) fn(); }, ms);
    timers.push(id);
    return id;
  }
  function paused() { return document.body.classList.contains('fx-paused'); }
  function mk(w, h) {
    var c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h));
    return c;
  }
  function dispose() {
    if (!alive) return;
    alive = false;
    if (events) events.abort();
    frames.forEach(cancelAnimationFrame);
    timers.forEach(clearTimeout);
    observers.forEach(function (o) { o.disconnect(); });
    cleanups.forEach(function (fn) { try { fn(); } catch (e) {} });
  }
  if (typeof window.__trvkcOnDispose === 'function') window.__trvkcOnDispose(dispose);
  on(window, 'pagehide', function (e) { if (!e.persisted) dispose(); });

  /* ─────────────────────────── 1. Reveal ─────────────────────────── */
  (function reveal() {
    var cv = document.getElementById('funReveal');
    if (!cv || !cv.getContext) return;
    var ctx = cv.getContext('2d');
    var W = window.innerWidth, H = window.innerHeight;
    var cell = coarse ? 11 : 13;
    var cols = Math.ceil(W / cell) + 1, rows = Math.ceil(H / cell) + 1;
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    cv.classList.add('running');

    // Two octaves of value noise plus a pull toward the centre, so the page opens from the middle.
    var seed = 7;
    function rnd() { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }
    function lattice(n) {
      var g = [];
      for (var y = 0; y <= Math.ceil(rows / n) + 1; y++) { var row = []; for (var x = 0; x <= Math.ceil(cols / n) + 1; x++) row.push(rnd()); g.push(row); }
      return function (x, y) {
        var gx = x / n, gy = y / n, x0 = Math.floor(gx), y0 = Math.floor(gy), fx = gx - x0, fy = gy - y0;
        fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy);
        var a = g[y0][x0], b = g[y0][x0 + 1], c = g[y0 + 1][x0], d = g[y0 + 1][x0 + 1];
        return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
      };
    }
    var big = lattice(7), small = lattice(2.5);
    var field = new Float32Array(cols * rows);
    var cx = cols / 2, cy = rows / 2, maxd = Math.hypot(cx, cy);
    for (var y = 0; y < rows; y++) for (var x = 0; x < cols; x++) {
      var n = big(x, y) * 0.62 + small(x, y) * 0.38;
      field[y * cols + x] = n * 0.55 + (Math.hypot(x - cx, (y - cy) * 1.15) / maxd) * 0.45;
    }
    var EDGE = ['#c6ff3d', '#33e6ff', '#ff3ec8'];
    var DUR = 1150, start = 0;
    function frame(now) {
      if (!start) start = now;
      var p = Math.min(1, (now - start) / DUR);
      var e = p < .5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2;
      var thr = -0.08 + e * 1.12;
      ctx.clearRect(0, 0, W, H);
      ctx.fillStyle = '#05060a';
      for (var i = 0; i < field.length; i++) {
        var v = field[i];
        if (v > thr + 0.05) ctx.fillRect((i % cols) * cell, ((i / cols) | 0) * cell, cell + 0.5, cell + 0.5);
      }
      for (var k = 0; k < field.length; k++) {
        var w = field[k] - thr;
        if (w > 0 && w <= 0.05) {
          ctx.fillStyle = EDGE[w < 0.017 ? 0 : w < 0.034 ? 1 : 2];
          var s = cell * (0.45 + w * 10);
          ctx.fillRect((k % cols) * cell + (cell - s) / 2, ((k / cols) | 0) * cell + (cell - s) / 2, s, s);
        }
      }
      if (p < 0.45) {
        ctx.globalAlpha = 1 - p / 0.45;
        ctx.fillStyle = '#c6ff3d';
        ctx.font = '600 13px "JetBrains Mono", monospace';
        ctx.textAlign = 'center';
        ctx.fillText('UPLINK ESTABLISHED · FUN.MODE', W / 2, H / 2);
        ctx.globalAlpha = 1;
      }
      if (p < 1) raf(frame); else cv.remove();
    }
    raf(frame);
  })();

  /* ─────────────────────────── 2. Neon sign ─────────────────────────── */
  var neon = (function neonSign() {
    var host = document.getElementById('wordmark');
    if (!host) return null;
    var cv = document.createElement('canvas');
    if (!cv.getContext) return null;
    var ctx = cv.getContext('2d');
    if (!ctx) return null;
    cv.className = 'neon-sign';
    cv.setAttribute('aria-hidden', 'true');
    host.appendChild(cv);
    host.classList.add('neon');
    host.setAttribute('role', 'img');
    host.setAttribute('aria-label', host.getAttribute('data-text') || 'trvkc');

    var P = Math.PI;
    var GLYPHS = {
      T: { w: 0.76, sub: [ { c: [['M', 0.03, 0.00], ['L', 0.73, 0.00]] }, { c: [['M', 0.38, 0.00], ['L', 0.38, 1.00]] } ] },
      R: { w: 0.74, sub: [
        { c: [['M', 0.09, 1.00], ['L', 0.09, 0.00], ['L', 0.28, 0.00], ['E', 0.28, 0.25, 0.34, 0.25, -0.50 * P, 0.50 * P, 0], ['L', 0.09, 0.50]] },
        { c: [['M', 0.34, 0.50], ['L', 0.68, 1.00]] } ] },
      V: { w: 0.86, sub: [ { c: [['M', 0.03, 0.00], ['R', 0.43, 1.00, 0.83, 0.00, 0.07], ['L', 0.83, 0.00]] } ] },
      K: { w: 0.74, sub: [ { c: [['M', 0.09, 0.00], ['L', 0.09, 1.00]] }, { c: [['M', 0.66, 0.00], ['R', 0.16, 0.52, 0.68, 1.00, 0.05], ['L', 0.68, 1.00]] } ] },
      C: { w: 0.84, sub: [ { c: [['M', 0.7998, 0.2061], ['E', 0.46, 0.50, 0.42, 0.50, -0.20 * P, -1.80 * P, 1]] } ] }
    };
    var WORD = 'TRVKC', GAP = 0.17, FLICK = 2;
    var ELECTRODES = [{ i: 0, p: [0.03, 0], a: -2.40 }, { i: 4, p: [0.7998, 0.7939], a: 0.90 }];

    function emit(x, sp, ox, oy, s) {
      for (var i = 0; i < sp.c.length; i++) {
        var c = sp.c[i], k = c[0];
        if (k === 'M') x.moveTo(ox + c[1] * s, oy + c[2] * s);
        else if (k === 'L') x.lineTo(ox + c[1] * s, oy + c[2] * s);
        else if (k === 'R') x.arcTo(ox + c[1] * s, oy + c[2] * s, ox + c[3] * s, oy + c[4] * s, c[5] * s);
        else if (k === 'E') x.ellipse(ox + c[1] * s, oy + c[2] * s, c[3] * s, c[4] * s, 0, c[5], c[6], !!c[7]);
      }
    }
    function trace(x, items) {
      x.beginPath();
      items.forEach(function (it) { it.g.sub.forEach(function (sp) { emit(x, sp, it.ox, it.oy, it.s); }); });
    }
    function endsOf(sp) {
      var a = sp.c[0], last = sp.c[sp.c.length - 1], b = null;
      if (last[0] === 'L' || last[0] === 'M') b = [last[1], last[2]];
      else if (last[0] === 'E') b = [last[1] + last[3] * Math.cos(last[6]), last[2] + last[4] * Math.sin(last[6])];
      return b ? [[a[1], a[2]], b] : [[a[1], a[2]]];
    }
    function scaled(items, k) { return items.map(function (it) { return { g: it.g, ox: it.ox * k, oy: it.oy * k, s: it.s * k }; }); }
    function pass(x, items, w, blur, col, alpha, additive) {
      x.save();
      x.lineCap = 'round'; x.lineJoin = 'round';
      if (blur > 0.25) { try { x.filter = 'blur(' + blur.toFixed(2) + 'px)'; } catch (e) {} }
      if (additive !== false) x.globalCompositeOperation = 'lighter';
      x.globalAlpha = alpha == null ? 1 : alpha;
      x.lineWidth = w; x.strokeStyle = col;
      trace(x, items); x.stroke();
      x.restore();
    }
    function glow(items, cap, tube, W, H) {
      var c = mk(W * 0.34, H * 0.34), x = c.getContext('2d'), it = scaled(items, 0.34), k = cap * 0.34;
      pass(x, it, k * 0.62, k * 0.30, 'rgba(255,22,118,1)', 0.115);
      pass(x, it, k * 0.42, k * 0.11, 'rgba(255,40,140,1)', 0.20);
      var b = mk(W * 0.5, H * 0.5), y = b.getContext('2d'), it2 = scaled(items, 0.5), t = tube * 0.5;
      pass(y, it2, t * 2.60, t * 1.75, 'rgba(255,40,146,1)', 0.30);
      pass(y, it2, t * 1.34, t * 0.58, 'rgba(255,100,188,1)', 0.48);
      return [c, b];
    }
    function core(x, items, tube) {
      pass(x, items, tube * 0.88, tube * 0.10, '#ff2a96', 1);
      pass(x, items, tube * 0.54, tube * 0.06, '#ff8ed2', 1);
      pass(x, items, tube * 0.24, tube * 0.035, '#fff4fb', 1);
    }
    function spec(items, tube, W, H) {
      var c = mk(W, H), x = c.getContext('2d');
      x.save(); x.translate(-tube * 0.02, -tube * 0.25);
      x.lineCap = 'round'; x.lineJoin = 'round'; x.lineWidth = tube * 0.17; x.strokeStyle = 'rgba(255,240,250,.52)';
      try { x.filter = 'blur(' + (tube * 0.11).toFixed(2) + 'px)'; } catch (e) {}
      trace(x, items); x.stroke(); x.restore();
      x.globalCompositeOperation = 'destination-in';
      x.lineCap = 'round'; x.lineJoin = 'round'; x.lineWidth = tube * 0.66; x.strokeStyle = '#fff';
      trace(x, items); x.stroke();
      return c;
    }
    function tips(x, items, tube) {
      items.forEach(function (it) {
        it.g.sub.forEach(function (sp) {
          endsOf(sp).forEach(function (e) {
            var px = it.ox + e[0] * it.s, py = it.oy + e[1] * it.s;
            x.beginPath(); x.arc(px, py, tube * 0.47, 0, P * 2); x.fillStyle = '#33101f'; x.fill();
            x.lineWidth = 1; x.strokeStyle = 'rgba(255,150,205,.20)'; x.stroke();
            x.beginPath(); x.arc(px - tube * 0.06, py - tube * 0.10, tube * 0.20, 0, P * 2); x.fillStyle = 'rgba(255,205,235,.14)'; x.fill();
          });
        });
      });
    }
    function electrodes(x, list, tube) {
      list.forEach(function (e) {
        var sx = e.x + Math.cos(e.a) * tube * 1.55, sy = e.y + Math.sin(e.a) * tube * 1.55;
        x.beginPath(); x.moveTo(e.x, e.y); x.lineTo(sx, sy); x.lineCap = 'round'; x.lineWidth = tube * 0.46; x.strokeStyle = '#120a10'; x.stroke();
        x.beginPath(); x.arc(sx, sy, tube * 0.40, 0, P * 2); x.fillStyle = '#0b0509'; x.fill();
        x.beginPath(); x.arc(e.x, e.y, tube * 0.80, 0, P * 2); x.fillStyle = '#180a12'; x.fill();
        x.lineWidth = 1.4; x.strokeStyle = 'rgba(214,120,164,.30)'; x.stroke();
        var g = x.createRadialGradient(e.x, e.y, 0, e.x, e.y, tube * 1.25);
        g.addColorStop(0, 'rgba(255,226,244,.95)'); g.addColorStop(0.24, 'rgba(255,90,180,.62)'); g.addColorStop(1, 'rgba(255,50,150,0)');
        x.globalCompositeOperation = 'lighter';
        x.beginPath(); x.arc(e.x, e.y, tube * 1.25, 0, P * 2); x.fillStyle = g; x.fill();
        x.globalCompositeOperation = 'source-over';
      });
    }

    var W = 0, H = 0, OFF = null, LIT = null, FL = null;
    function bake() {
      var sum = 0, glyphs = WORD.split('').map(function (ch) { sum += GLYPHS[ch].w; return GLYPHS[ch]; });
      var blockW = sum + GAP * (glyphs.length - 1);
      var cap = Math.min(W * 0.8 / blockW, H * 0.52), tube = cap * 0.105;
      var pen = (W - blockW * cap) / 2, top = (H - cap) / 2;
      var items = [], elec = [], flick = null;
      glyphs.forEach(function (g, i) {
        var it = { g: g, ox: pen, oy: top, s: cap };
        items.push(it);
        if (i === FLICK) flick = it;
        ELECTRODES.forEach(function (E) { if (E.i === i) elec.push({ x: pen + E.p[0] * cap, y: top + E.p[1] * cap, a: E.a }); });
        pen += g.w * cap + GAP * cap;
      });
      var steady = items.filter(function (it) { return it !== flick; });
      // OFF: the unlit glass, tips and electrodes. LIT: glow and cores of the steady letters. FL: the flickering letter.
      OFF = mk(W, H);
      var o = OFF.getContext('2d');
      pass(o, items, tube, 0, '#3d162a', 1, false);
      pass(o, items, tube * 0.70, 0, '#280c1a', 1, false);
      o.globalCompositeOperation = 'lighter'; o.drawImage(spec(items, tube, W, H), 0, 0); o.globalCompositeOperation = 'source-over';
      tips(o, items, tube);
      electrodes(o, elec, tube);
      function litLayer(set) {
        var c = mk(W, H), x = c.getContext('2d'), gl = glow(set, cap, tube, W, H);
        x.globalCompositeOperation = 'lighter';
        x.drawImage(gl[0], 0, 0, W, H); x.drawImage(gl[1], 0, 0, W, H);
        x.globalCompositeOperation = 'source-over';
        core(x, set, tube);
        return c;
      }
      LIT = litLayer(steady);
      FL = litLayer([flick]);
    }

    // Light level: ignition stutter at start, then rare flickers on one letter, plus beat boosts.
    var lit = 0, ignitedAt = 0, boost = 0, flickLevel = 1, nextFlick = 0, flickSeq = null, last = 0, lastDrawn = '';
    function ignitionLevel(t) {
      if (!ignitedAt) return 0;
      var u = (t - ignitedAt) / 1000;
      if (u > 1.3) return 1;
      var steps = [[0.00, 0.0], [0.06, 0.7], [0.10, 0.05], [0.22, 0.9], [0.27, 0.2], [0.42, 0.55], [0.50, 0.15], [0.70, 1.0], [0.78, 0.6], [0.88, 1.0]];
      var v = 0;
      for (var i = 0; i < steps.length; i++) if (u >= steps[i][0]) v = steps[i][1];
      return v;
    }
    function draw(t) {
      lit = ignitionLevel(t);
      if (lit >= 1 && !paused()) {
        if (!nextFlick) nextFlick = t + 4000 + Math.random() * 5000;
        if (!flickSeq && t > nextFlick) {
          flickSeq = { t0: t, steps: [[0, 0.25], [70, 1], [140, 0.1], [260, 0.8], [330, 0.3], [520, 1]] };
        }
        if (flickSeq) {
          var u = t - flickSeq.t0; flickLevel = 1;
          for (var i = 0; i < flickSeq.steps.length; i++) if (u >= flickSeq.steps[i][0]) flickLevel = flickSeq.steps[i][1];
          if (u > 600) { flickSeq = null; flickLevel = 1; nextFlick = t + 5000 + Math.random() * 8000; }
        }
      }
      boost *= 0.88;
      if (boost < 0.01) boost = 0;
      var key = lit.toFixed(2) + '|' + flickLevel.toFixed(2) + '|' + boost.toFixed(2);
      if (key === lastDrawn) return;
      lastDrawn = key;
      ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
      ctx.clearRect(0, 0, W, H);
      ctx.drawImage(OFF, 0, 0);
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = Math.min(1, lit); ctx.drawImage(LIT, 0, 0);
      ctx.globalAlpha = Math.min(1, lit * flickLevel); ctx.drawImage(FL, 0, 0);
      if (boost > 0) {
        ctx.globalAlpha = boost * 0.55 * lit; ctx.drawImage(LIT, 0, 0);
        ctx.globalAlpha = boost * 0.55 * lit * flickLevel; ctx.drawImage(FL, 0, 0);
      }
      ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
    }
    var running = false, visible = true;
    function loop(t) {
      running = false;
      if (!visible || document.hidden) return;
      draw(t);
      var busy = !ignitedAt || lit < 1 || flickSeq || boost > 0 || !paused();
      if (busy) { running = true; raf(loop); }
    }
    function kick() { if (!running && alive) { running = true; raf(loop); } }
    function resize() {
      var r = host.getBoundingClientRect();
      var w = Math.round(r.width * dpr), h = Math.round(r.height * dpr);
      if (!w || !h || (w === W && h === H)) return;
      W = w; H = h; cv.width = W; cv.height = H;
      bake(); lastDrawn = ''; draw(performance.now());
    }
    resize();
    if ('ResizeObserver' in window) {
      var ro = new ResizeObserver(function () { resize(); kick(); });
      ro.observe(host); observers.push(ro);
    } else on(window, 'resize', function () { resize(); kick(); }, { passive: true });
    if ('IntersectionObserver' in window) {
      var io = new IntersectionObserver(function (es) { visible = es[0].isIntersecting; if (visible) kick(); });
      io.observe(host); observers.push(io);
    }
    on(document, 'visibilitychange', kick);
    function ignite() { if (!ignitedAt) { ignitedAt = performance.now(); kick(); } }
    on(window, 'trvkc:wordmark-ignite', ignite);
    later(ignite, 2600);
    kick();
    return {
      beat: function (strong) { if (ignitedAt && lit >= 1) { boost = Math.max(boost, strong ? 1 : 0.55); kick(); } },
      tap: function () { flickSeq = { t0: performance.now(), steps: [[0, 0.1], [60, 1], [120, 0.2], [200, 1]] }; kick(); }
    };
  })();
  if (neon) on(document.getElementById('wordmark'), 'click', function () { neon.tap(); });

  /* ─────────────────────────── 4. Phone card deck ─────────────────────────── */
  var deck = (function cardDeck() {
    var list = document.getElementById('tools-list');
    if (!list) return null;
    var mq = window.matchMedia('(max-width: 640px)');
    var meter = null, ticking = false, active = false, mo = null;
    function cards() { return Array.prototype.filter.call(list.children, function (c) { return c.classList.contains('card'); }); }
    function update() {
      ticking = false;
      if (!active) return;
      var lr = list.getBoundingClientRect(), mid = lr.left + lr.width / 2, best = 0, bestD = Infinity;
      cards().forEach(function (c, i) {
        var r = c.getBoundingClientRect();
        var d = ((r.left + r.width / 2) - mid) / Math.max(1, r.width);
        var k = Math.max(-1, Math.min(1, d));
        c.style.setProperty('--deck', k.toFixed(3));
        c.style.setProperty('--deck-o', (1 - Math.min(0.5, Math.abs(k) * 0.5)).toFixed(3));
        if (Math.abs(d) < bestD) { bestD = Math.abs(d); best = i; }
      });
      if (meter) {
        var dots = meter.querySelectorAll('i');
        for (var i = 0; i < dots.length; i++) dots[i].classList.toggle('on', i === best);
        meter.lastChild.textContent = String(best + 1).padStart(2, '0') + ' / ' + String(dots.length).padStart(2, '0');
      }
    }
    function queue() { if (!ticking) { ticking = true; raf(update); } }
    function buildMeter() {
      if (!meter) { meter = document.createElement('div'); meter.className = 'deck-meter'; meter.setAttribute('aria-hidden', 'true'); }
      meter.textContent = '';
      cards().forEach(function () { meter.appendChild(document.createElement('i')); });
      meter.appendChild(document.createElement('span'));
      if (meter.previousSibling !== list) list.after(meter);
    }
    function apply() {
      active = mq.matches;
      list.classList.toggle('deck', active);
      if (active) { buildMeter(); queue(); }
      else {
        if (meter) meter.remove();
        cards().forEach(function (c) { c.style.removeProperty('--deck'); c.style.removeProperty('--deck-o'); });
      }
    }
    on(list, 'scroll', queue, { passive: true });
    on(window, 'resize', queue, { passive: true });
    if (mq.addEventListener) on(mq, 'change', apply); else if (mq.addListener) { mq.addListener(apply); cleanups.push(function () { mq.removeListener(apply); }); }
    if ('MutationObserver' in window) {
      mo = new MutationObserver(function () { if (active) { buildMeter(); queue(); } });
      mo.observe(list, { childList: true }); observers.push(mo);
    }
    apply();
    return { refresh: queue };
  })();

  /* ─────────────────────────── 5. Dot-matrix footer ─────────────────────────── */
  var footer = (function dotFooter() {
    var host = document.getElementById('dotFooter');
    if (!host) return null;
    var cv = host.querySelector('canvas'), ctx = cv && cv.getContext ? cv.getContext('2d') : null;
    if (!ctx) return null;
    var TAU = Math.PI * 2, W = 0, H = 0, dots = [], ripples = [], hover = null, beat = 0, visible = false, running = false;
    var COLORS = [[198, 255, 61], [51, 230, 255], [255, 62, 200]];
    function build() {
      var r = host.getBoundingClientRect();
      W = r.width; H = r.height;
      if (!W || !H) return;
      cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      var gap = W < 500 ? 5 : W < 900 ? 6 : 7;
      var m = mk(Math.ceil(W), Math.ceil(H)), mx = m.getContext('2d');
      var fs = 100;
      mx.font = '800 ' + fs + 'px "Bricolage Grotesque", "Arial Black", sans-serif';
      var tw = mx.measureText('TRVKC').width;
      fs = Math.min(fs * (W * 0.96) / tw, H * 1.25);
      mx.font = '800 ' + fs + 'px "Bricolage Grotesque", "Arial Black", sans-serif';
      mx.textAlign = 'center'; mx.textBaseline = 'middle'; mx.fillStyle = '#fff';
      mx.fillText('TRVKC', W / 2, H / 2 + fs * 0.04);
      var data = mx.getImageData(0, 0, m.width, m.height).data;
      dots = [];
      var seed = 1337;
      function rnd() { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; }
      for (var y = gap / 2; y < H; y += gap) for (var x = gap / 2; x < W; x += gap) {
        var a = data[((Math.round(y) * m.width) + Math.round(x)) * 4 + 3] / 255;
        if (a < 0.2) { if (rnd() < 0.05) dots.push({ x: x, y: y, m: 0.12, s: 1, o: rnd(), sq: false }); continue; }
        var big = rnd() < 0.07;
        dots.push({ x: x, y: y, m: a, s: big ? 2.6 + rnd() * 1.2 : 1.3 + rnd() * 1.3, o: rnd(), sq: rnd() < 0.3 });
      }
    }
    function frame(now) {
      running = false;
      if (!visible || document.hidden) return;
      var t = now / 1000, still = paused();
      ctx.clearRect(0, 0, W, H);
      beat *= 0.9;
      ripples = ripples.filter(function (r) { return now - r.t < 1600; });
      for (var i = 0; i < dots.length; i++) {
        var d = dots[i];
        // Slow diagonal snowfall shimmer through the letters.
        var o = d.x / W * 4 + d.y / H * 1.5 - t * 0.35 + d.o * 0.6;
        var f = o - Math.floor(o), shimmer = still ? 0.4 : (f < 0.38 ? 1 - f / 0.38 : 0);
        var heat = 0;
        if (hover) { var hd = Math.hypot(d.x - hover.x, d.y - hover.y); heat = Math.exp(-(hd * hd) / 3600); }
        for (var k = 0; k < ripples.length; k++) {
          var rp = ripples[k], rr = (now - rp.t) * 0.42, rd = Math.hypot(d.x - rp.x, d.y - rp.y) - rr;
          heat += Math.exp(-(rd * rd) / 500) * (1 - (now - rp.t) / 1600);
        }
        heat = Math.min(1.4, heat);
        var alpha = d.m * (0.3 + 0.5 * Math.pow(shimmer, 1.6) + 0.25 * beat) + heat * 0.8;
        if (alpha < 0.02) continue;
        var c = COLORS[Math.min(2, Math.floor((heat * 1.6 + d.o * 0.4) * 1.5))];
        var mix = Math.min(1, heat * 1.4 + beat * 0.2);
        var rC = Math.round(234 + (c[0] - 234) * mix), gC = Math.round(242 + (c[1] - 242) * mix), bC = Math.round(255 + (c[2] - 255) * mix);
        ctx.fillStyle = 'rgba(' + rC + ',' + gC + ',' + bC + ',' + Math.min(1, alpha).toFixed(3) + ')';
        var s = d.s * (1 + heat * 1.3 + beat * 0.25);
        if (d.sq) ctx.fillRect(d.x - s / 2, d.y - s / 2, s, s);
        else { ctx.beginPath(); ctx.arc(d.x, d.y, s / 2, 0, TAU); ctx.fill(); }
      }
      if (!still || hover || ripples.length || beat > 0.02) { running = true; raf(frame); }
    }
    function kick() { if (!running && alive && visible) { running = true; raf(frame); } }
    function local(e) { var r = cv.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; }
    var lastRipple = 0;
    on(host, 'pointermove', function (e) {
      hover = local(e);
      var now = performance.now();
      if (now - lastRipple > 140) { lastRipple = now; ripples.push({ x: hover.x, y: hover.y, t: now }); if (ripples.length > 8) ripples.shift(); }
      kick();
    }, { passive: true });
    on(host, 'pointerleave', function () { hover = null; kick(); }, { passive: true });
    on(host, 'pointerdown', function (e) { var p = local(e); ripples.push({ x: p.x, y: p.y, t: performance.now() }); kick(); }, { passive: true });
    if ('IntersectionObserver' in window) {
      var io = new IntersectionObserver(function (es) { visible = es[0].isIntersecting; kick(); }, { rootMargin: '80px' });
      io.observe(host); observers.push(io);
    } else visible = true;
    if ('ResizeObserver' in window) {
      var lw = 0, ro = new ResizeObserver(function () { var w = host.clientWidth; if (w !== lw) { lw = w; build(); kick(); } });
      ro.observe(host); observers.push(ro);
    }
    build();
    if (document.fonts && document.fonts.load) {
      document.fonts.load('800 100px "Bricolage Grotesque"').then(function () { if (alive) { build(); kick(); } }, function () {});
    }
    on(document, 'visibilitychange', kick);
    return { beat: function (strong) { beat = Math.max(beat, strong ? 1 : 0.5); kick(); } };
  })();

  /* ─────────────────────────── 3. Beat sync ─────────────────────────── */
  (function beatSync() {
    var aurora = document.querySelector('.aurora');
    var ring = document.querySelector('.badge-ring');
    var avatar = document.querySelector('.profile-emoji .fe3d');
    var inView = new Set();
    if ('IntersectionObserver' in window) {
      var io = new IntersectionObserver(function (es) {
        es.forEach(function (e) { if (e.isIntersecting) inView.add(e.target); else inView.delete(e.target); });
      });
      var watch = function () {
        io.disconnect(); inView.clear();
        document.querySelectorAll('#tools-list .card').forEach(function (c) { io.observe(c); });
      };
      watch(); observers.push(io);
      var list = document.getElementById('tools-list');
      if (list && 'MutationObserver' in window) {
        var mo = new MutationObserver(watch); mo.observe(list, { childList: true }); observers.push(mo);
      }
    }
    function pulse(el, frames, ms) { if (el && el.animate) { try { el.animate(frames, { duration: ms, easing: 'cubic-bezier(.2,.8,.2,1)' }); } catch (e) {} } }
    on(window, 'trvkc:beat', function (e) {
      var d = e.detail || {}, strong = !!d.strong;
      if (neon) neon.beat(strong);
      if (footer) footer.beat(strong);
      if (paused() || document.hidden) return;
      if (strong) pulse(aurora, [{ filter: 'brightness(1.5) saturate(1.3)' }, { filter: 'brightness(1)' }], 420);
      pulse(ring, [{ scale: strong ? '1.14' : '1.07' }, { scale: '1' }], 300);
      pulse(avatar, [{ scale: strong ? '1.12' : '1.06' }, { scale: '1' }], 260);
      inView.forEach(function (card) {
        var foil = card.querySelector('.holo');
        pulse(foil, [{ opacity: strong ? 0.55 : 0.36 }, { opacity: getComputedStyle(foil).opacity }], strong ? 420 : 300);
      });
    });
  })();

  window.__trvkcFunEnhance = { neon: neon, deck: deck, footer: footer, dispose: dispose };
})();
