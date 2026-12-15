/*
 * normal-enhance.js — the visual layer for Normal mode.
 *
 * Runs after the main inline script has rendered the portfolio (it calls
 * window.__trvkcEnhance()). Everything here is progressive enhancement:
 * with no JavaScript or no WebGL, the page still works. Motion always runs,
 * even when the OS "reduce motion" setting is on (the owner's choice).
 *
 *  - WebGL "ink field" behind the hero, painted with a Spectral.js
 *    (Kubelka-Munk) gradient between the four category colours
 *  - Light / dark Flexoki theme with a Morphicons sun <-> moon toggle
 *  - Featured cards with 3D tilt, live-site screenshots or generated art
 *  - Category filters, a cursor-trailing preview of every tool
 *  - Marquee, scramble-in wordmark, count-up stats, scroll reveals
 */
(function () {
  'use strict';

  /* Each tool's showcase image comes from its "image" field (editable in the
     hidden editor). Tools without one, or whose image fails to load, get
     generated cover art instead. */
  function imageOf(item) {
    return item && typeof item.image === 'string' ? item.image.trim() : '';
  }
  /* Sites that refuse to be shown inside another page (or need a login).
     Their cards fall back to the image, then to generated art. */
  var NO_FRAME = /(^|\.)(myfxbook|instagram|facebook|x|twitter|tradingview|youtube|google|linkedin|tiktok)\.com$/i;
  // Phones run out of memory with several full sites open at once, so they
  // render one live page at a time, at a smaller width.
  var SMALL_DEVICE = !!(window.matchMedia && window.matchMedia('(max-width: 760px), (pointer: coarse)').matches);
  var LIVE_W = SMALL_DEVICE ? 1024 : 1440; // width the live page is rendered at before shrinking
  function liveSrc(item) {
    if (!item || (item.showcase || 'live') !== 'live') return '';
    try {
      var u = new URL(item.previewUrl || item.url, location.href);
      if (u.protocol !== 'https:' && u.protocol !== 'http:') return '';
      if (NO_FRAME.test(u.hostname)) return '';
      if (u.origin === location.origin && u.pathname.replace(/index\.html$/, '') === location.pathname.replace(/index\.html$/, '')) return '';
      return u.href;
    } catch (e) { return ''; }
  }
  function stillImageOf(item) {
    return item && item.showcase !== 'art' ? imageOf(item) : '';
  }
  function hasShowcase(item) {
    return !!(liveSrc(item) || stillImageOf(item));
  }
  var CATS = ['bitcoin', 'gold', 'options', 'utilities'];
  var CAT_LABEL = { bitcoin: 'Bitcoin', gold: 'Gold', options: 'Options', utilities: 'Utilities' };
  var ARROW_UP_RIGHT = 'M7 17 17 7M7 7h10v10';
  var ARROW_RIGHT = 'M5 12h14M12 5l7 7-7 7';
  var SUN = 'M12 8a4 4 0 1 0 0 8a4 4 0 1 0 0-8M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41';
  var MOON = 'M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z';

  window.__trvkcEnhance = function init() {
    var doc = document;
    var root = doc.documentElement;
    var ac = new AbortController();
    var on = function (target, type, fn, opts) {
      if (!target) return;
      var o = opts || {};
      o.signal = ac.signal;
      target.addEventListener(type, fn, o);
    };
    var $ = function (sel, ctx) { return (ctx || doc).querySelector(sel); };
    var $$ = function (sel, ctx) { return Array.prototype.slice.call((ctx || doc).querySelectorAll(sel)); };
    var timers = [];
    var rafs = { hero: 0, peek: 0, scroll: 0, scramble: 0, count: 0 };
    var observers = [];
    var morphs = [];
    var M = window.Morphicons && window.Morphicons.createMorph ? window.Morphicons : null;
    var mqFine = window.matchMedia('(hover: hover) and (pointer: fine)');
    // Animation is forced on: the OS "reduce motion" setting is ignored.
    var reduce = false;

    if (!reduce) root.classList.add('js-motion');

    function cssVar(name) { return getComputedStyle(root).getPropertyValue(name).trim(); }
    function data() { return window.__trvkcNormalData || { tools: [], creative: [] }; }
    function catOf(item) { return window.__trvkcCategoryOf ? window.__trvkcCategoryOf(item) : 'utilities'; }
    function hostPath(url) {
      try { var u = new URL(url); return (u.host + u.pathname).replace(/\/$/, ''); } catch (e) { return url; }
    }
    function hash(str) {
      var h = 2166136261;
      for (var i = 0; i < str.length; i += 1) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
      return h >>> 0;
    }
    function rng(seed) {
      var s = seed || 1;
      return function () { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; return ((s >>> 0) % 100000) / 100000; };
    }
    function el(tag, cls, text) {
      var n = doc.createElement(tag);
      if (cls) n.className = cls;
      if (text !== undefined) n.textContent = text;
      return n;
    }
    function svgIcon(d) {
      var ns = 'http://www.w3.org/2000/svg';
      var svg = doc.createElementNS(ns, 'svg');
      svg.setAttribute('viewBox', '0 0 24 24');
      svg.setAttribute('aria-hidden', 'true');
      var p = doc.createElementNS(ns, 'path');
      p.setAttribute('d', d);
      p.setAttribute('class', 'morph-arrow');
      svg.append(p);
      return svg;
    }

    /* ── Spectral.js: paint-mixed tints for row hovers ───────────── */
    function applyTints() {
      var S = window.spectral;
      if (!S) return;
      var dark = root.getAttribute('data-theme') === 'dark';
      var paper = new S.Color(cssVar('--paper'));
      CATS.forEach(function (c) {
        var pigment = new S.Color(cssVar('--c-' + c));
        var tint = S.mix([paper, dark ? 0.8 : 0.86], [pigment, dark ? 0.2 : 0.14]).toString();
        root.style.setProperty('--t-' + c, tint);
      });
    }

    /* ── Theme ──────────────────────────────────────────────────── */
    var themeBtn = $('#themeBtn');
    var themeIcon = $('#themeIcon');
    var themeMorph = null;
    function currentTheme() { return root.getAttribute('data-theme') === 'dark' ? 'dark' : 'light'; }
    function syncThemeButton(animate) {
      var dark = currentTheme() === 'dark';
      if (themeBtn) themeBtn.setAttribute('aria-label', dark ? 'Switch to light theme' : 'Switch to dark theme');
      var icon = dark ? SUN : MOON;
      if (themeMorph) { if (animate) themeMorph.morphTo(icon, 'bouncy'); else themeMorph.set(icon); }
      else if (themeIcon) themeIcon.setAttribute('d', icon);
    }
    if (M && themeIcon) {
      try { themeMorph = M.createMorph(themeIcon, currentTheme() === 'dark' ? SUN : MOON, { reducedMotion: 'never' }); morphs.push(themeMorph); }
      catch (e) { themeMorph = null; }
    }
    syncThemeButton(false);
    applyTints();
    on(themeBtn, 'click', function () {
      var next = currentTheme() === 'dark' ? 'light' : 'dark';
      root.setAttribute('data-theme', next);
      try { localStorage.setItem('trvkc-theme', next); } catch (e) { /* private mode */ }
      syncThemeButton(true);
      applyTints();
      hero.recolor();
      redrawArt();
    });

    /* ── Bangkok clock ──────────────────────────────────────────── */
    var clockEl = $('#topClock');
    var fmt = null;
    try { fmt = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Bangkok', hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false }); } catch (e) { fmt = null; }
    function tickClock() { if (clockEl && fmt) clockEl.textContent = fmt.format(new Date()); }
    tickClock();
    timers.push(setInterval(tickClock, 1000));

    /* ── Scramble-in wordmark ───────────────────────────────────── */
    var GLYPHS = '▖▘▝▗▚▞░▒▓<>/\\_=+*#01';
    function scramble(node, finalText, duration) {
      if (!node || reduce) return;
      var start = performance.now();
      var len = finalText.length;
      cancelAnimationFrame(rafs.scramble);
      (function frame(now) {
        var t = Math.min(1, (now - start) / duration);
        var out = '';
        for (var i = 0; i < len; i += 1) {
          var settle = (i + 1) / (len + 1);
          out += t >= settle ? finalText[i] : GLYPHS[(Math.random() * GLYPHS.length) | 0];
        }
        node.textContent = out;
        if (t < 1) rafs.scramble = requestAnimationFrame(frame);
        else node.textContent = finalText;
      })(start);
    }
    var handleText = $('#handleText');
    var handle = handleText ? handleText.parentElement : null;
    if (handle) handle.setAttribute('aria-label', 'trvkc');
    if (handleText) handleText.setAttribute('aria-hidden', 'true');
    scramble(handleText, 'trvkc', 1100);
    on(handle, 'pointerenter', function () { scramble(handleText, 'trvkc', 600); });

    /* ── Count-up stats ─────────────────────────────────────────── */
    function countUp(node, target) {
      if (!node) return;
      if (reduce || !target) { node.textContent = String(target); return; }
      var start = performance.now();
      (function frame(now) {
        var t = Math.min(1, (now - start) / 1200);
        var eased = 1 - Math.pow(1 - t, 4);
        node.textContent = String(Math.round(target * eased)).padStart(2, '0');
        if (t < 1) requestAnimationFrame(frame);
      })(start);
    }

    /* ── Generated cover art (tools without a screenshot) ───────── */
    var artCanvases = [];
    function drawArt(canvas) {
      var item = canvas.__item;
      var ctx = canvas.getContext('2d');
      if (!ctx || !item) return;
      var w = canvas.width, h = canvas.height;
      var cat = catOf(item);
      var col = cssVar('--c-' + cat);
      var rand = rng(hash(item.id || item.title || 'x'));
      ctx.fillStyle = cssVar('--paper-2'); ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = cssVar('--rule'); ctx.lineWidth = 1;
      for (var gx = 0; gx <= w; gx += 24) { ctx.beginPath(); ctx.moveTo(gx + .5, 0); ctx.lineTo(gx + .5, h); ctx.stroke(); }
      for (var gy = 0; gy <= h; gy += 24) { ctx.beginPath(); ctx.moveTo(0, gy + .5); ctx.lineTo(w, gy + .5); ctx.stroke(); }
      // candles
      var n = 26, bw = w / n, price = h * 0.55, pts = [];
      for (var i = 0; i < n; i += 1) {
        var open = price;
        price += (rand() - 0.47) * h * 0.09;
        price = Math.max(h * 0.18, Math.min(h * 0.78, price));
        var hi = Math.min(open, price) - rand() * h * 0.05;
        var lo = Math.max(open, price) + rand() * h * 0.05;
        var x = i * bw + bw / 2;
        pts.push([x, price]);
        ctx.strokeStyle = cssVar('--rule-strong'); ctx.beginPath(); ctx.moveTo(x, hi); ctx.lineTo(x, lo); ctx.stroke();
        ctx.fillStyle = price < open ? col : cssVar('--rule-strong');
        ctx.fillRect(x - bw * 0.28, Math.min(open, price), bw * 0.56, Math.max(2, Math.abs(open - price)));
      }
      // smoothed line + area
      var grad = ctx.createLinearGradient(0, 0, 0, h);
      grad.addColorStop(0, col + '55'); grad.addColorStop(1, col + '00');
      ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]);
      for (var j = 1; j < pts.length; j += 1) ctx.lineTo(pts[j][0], pts[j][1] - 14);
      ctx.strokeStyle = col; ctx.lineWidth = 2.5; ctx.stroke();
      ctx.lineTo(w, h); ctx.lineTo(0, h); ctx.closePath(); ctx.fillStyle = grad; ctx.fill();
      // label
      ctx.fillStyle = cssVar('--ink');
      ctx.font = '22px "Departure Mono", monospace';
      ctx.fillText(String(item.title || '').toUpperCase().slice(0, 30), 18, h - 22);
      ctx.fillStyle = col;
      ctx.font = '11px "Departure Mono", monospace';
      ctx.fillText('● ' + CAT_LABEL[cat].toUpperCase() + ' · ' + hostPath(item.url).slice(0, 40), 18, 30);
    }
    function redrawArt() {
      artCanvases = artCanvases.filter(function (c) { return c.isConnected; });
      artCanvases.forEach(drawArt);
    }
    /* ── Live showcase: the real page, shrunk, not clickable ──────── */
    var liveBoxes = [];
    var liveIO = 'IntersectionObserver' in window ? new IntersectionObserver(function (entries) {
      if (!SMALL_DEVICE) {
        entries.forEach(function (en) { setLiveActive(en.target, en.isIntersecting); });
        return;
      }
      // Small device: keep only the showcase that is most on screen running.
      entries.forEach(function (en) { en.target.__ratio = en.isIntersecting ? en.intersectionRatio : 0; });
      var best = null;
      liveBoxes.forEach(function (b) { if ((b.__ratio || 0) > 0.15 && (!best || b.__ratio > best.__ratio)) best = b; });
      liveBoxes.forEach(function (b) { setLiveActive(b, b === best); });
    }, SMALL_DEVICE ? { threshold: [0, 0.15, 0.3, 0.5, 0.7, 0.9, 1] } : { rootMargin: '200px 0px' }) : null;
    var liveRO = 'ResizeObserver' in window ? new ResizeObserver(function (entries) {
      entries.forEach(function (en) { fitLive(en.target); });
    }) : null;
    if (liveIO) observers.push(liveIO);
    if (liveRO) observers.push(liveRO);
    function fitLive(box) {
      var fr = box.__frame;
      var w = box.clientWidth, h = box.clientHeight;
      if (!fr || !w || !h) return;
      var k = w / LIVE_W;
      fr.style.width = LIVE_W + 'px';
      fr.style.height = Math.ceil(h / k) + 'px';
      fr.style.transform = 'scale(' + k + ')';
    }
    function setLiveActive(box, active) {
      var fr = box.__frame;
      if (!fr) return;
      if (active) {
        clearTimeout(box.__unload); box.__unload = 0;
        if (!fr.getAttribute('src')) {
          box.classList.remove('ready');
          fr.setAttribute('src', fr.__src);
        }
      } else if (fr.getAttribute('src') && !box.__unload) {
        // Off screen for a while: unload so the tool stops using CPU and data.
        box.__unload = setTimeout(function () {
          box.__unload = 0;
          fr.removeAttribute('src');
          box.classList.remove('ready');
        }, SMALL_DEVICE ? 900 : 20000);
        timers.push(box.__unload);
      }
    }
    function liveFrame(item, src) {
      var box = el('div', 'live-shot');
      box.append(artFor(item));
      var fr = el('iframe');
      fr.__src = src;
      fr.title = '';
      fr.tabIndex = -1;
      fr.setAttribute('aria-hidden', 'true');
      fr.setAttribute('scrolling', 'no');
      fr.setAttribute('referrerpolicy', 'no-referrer');
      // No popups, no navigating this page, no dialogs: only the tool itself runs.
      fr.setAttribute('sandbox', 'allow-scripts allow-same-origin');
      fr.addEventListener('load', function () {
        if (!fr.getAttribute('src')) return;
        setTimeout(function () { if (fr.getAttribute('src')) box.classList.add('ready'); }, 700);
      });
      box.__frame = fr;
      box.append(fr, el('span', 'live-badge', 'LIVE'));
      liveBoxes.push(box);
      if (liveRO) liveRO.observe(box);
      if (liveIO) liveIO.observe(box);
      else fr.setAttribute('src', src);
      requestAnimationFrame(function () { fitLive(box); });
      return box;
    }
    function dropLive(node) {
      if (!node || !node.__frame) return;
      clearTimeout(node.__unload);
      if (liveIO) liveIO.unobserve(node);
      if (liveRO) liveRO.unobserve(node);
      node.__frame.removeAttribute('src');
      liveBoxes = liveBoxes.filter(function (b) { return b !== node; });
    }

    function mediaFor(item) {
      var live = liveSrc(item);
      if (live) return liveFrame(item, live);
      var src = stillImageOf(item);
      if (src) {
        var img = el('img');
        img.addEventListener('error', function () {
          img.__failed = true;
          if (img.parentNode) img.replaceWith(artFor(item));
        }, { once: true });
        img.src = src;
        img.alt = '';
        img.loading = 'lazy';
        img.decoding = 'async';
        img.width = 960; img.height = 600;
        return img;
      }
      return artFor(item);
    }
    function artFor(item) {
      var c = el('canvas', 'gen-art');
      c.width = 960; c.height = 600;
      c.__item = item;
      c.setAttribute('aria-hidden', 'true');
      artCanvases.push(c);
      drawArt(c);
      return c;
    }
    if (doc.fonts && doc.fonts.ready) doc.fonts.ready.then(function () { if (!ac.signal.aborted) redrawArt(); });

    /* ── Morphing arrows ────────────────────────────────────────── */
    var morphByPath = new WeakMap();
    function arrowMorph(path) {
      if (!M || !path) return null;
      var m = morphByPath.get(path);
      if (!m) {
        try { m = M.createMorph(path, ARROW_UP_RIGHT, { reducedMotion: 'never' }); } catch (e) { return null; }
        morphByPath.set(path, m);
        morphs.push(m);
      }
      return m;
    }
    function bindArrowHover(container, selector) {
      on(container, 'pointerover', function (e) {
        var host = e.target.closest(selector);
        if (!host || host.contains(e.relatedTarget)) return;
        var m = arrowMorph($('.morph-arrow', host));
        if (m) m.morphTo(ARROW_RIGHT, 'snappy');
      });
      on(container, 'pointerout', function (e) {
        var host = e.target.closest(selector);
        if (!host || host.contains(e.relatedTarget)) return;
        var m = arrowMorph($('.morph-arrow', host));
        if (m) m.morphTo(ARROW_UP_RIGHT, 'smooth');
      });
    }

    /* ── Scroll reveal ──────────────────────────────────────────── */
    var revealIO = null;
    if (!reduce && 'IntersectionObserver' in window) {
      revealIO = new IntersectionObserver(function (entries) {
        entries.forEach(function (entry) {
          if (!entry.isIntersecting) return;
          var t = entry.target;
          t.classList.add('in');
          revealIO.unobserve(t);
          // Hand transforms/transitions back to the element's own hover styles.
          setTimeout(function () { t.classList.remove('reveal', 'in'); t.style.removeProperty('--i'); }, 1300 + (parseFloat(t.style.getPropertyValue('--i')) || 0) * 60);
        });
      }, { rootMargin: '0px 0px -8% 0px', threshold: 0.08 });
      observers.push(revealIO);
    }
    function reveal(node, i) {
      if (!revealIO || !node) return;
      node.classList.add('reveal');
      if (i) node.style.setProperty('--i', String(i));
      revealIO.observe(node);
    }
    $$('.reveal').forEach(function (n) { if (revealIO) revealIO.observe(n); else n.classList.remove('reveal'); });

    /* ── Featured ───────────────────────────────────────────────── */
    var featuredSection = $('#featured');
    var featuredList = $('#featured-list');
    /* Projects ticked "Featured" in the editor come first, in list order
       (up to 3). Any empty slots are filled automatically: one per category,
       preferring live tools that have a showcase image. */
    function pickFeatured(tools) {
      var picks = tools.filter(function (t) { return t.featured === true; }).slice(0, 3);
      var pool = tools.filter(function (t) {
        return picks.indexOf(t) < 0 && !/mobile/i.test(t.title) && !/maint/i.test(t.title + ' ' + t.status);
      });
      var cats = ['bitcoin', 'options', 'utilities', 'gold'];
      [true, false].forEach(function (newCategoryOnly) {
        cats.forEach(function (cat) {
          if (picks.length >= 3) return;
          if (newCategoryOnly && picks.some(function (p) { return catOf(p) === cat; })) return;
          var inCat = pool.filter(function (t) { return catOf(t) === cat && picks.indexOf(t) < 0; });
          var best = inCat.filter(function (t) { return hasShowcase(t) && String(t.status).toUpperCase() === 'LIVE'; })[0]
            || inCat.filter(function (t) { return hasShowcase(t); })[0]
            || inCat[0];
          if (best) picks.push(best);
        });
      });
      return picks;
    }
    function makeFeature(item, number) {
      var cat = catOf(item);
      var a = el('a', 'feature');
      a.href = item.url; a.target = '_blank'; a.rel = 'noopener';
      a.style.setProperty('--cat', 'var(--c-' + cat + ')');
      var shot = el('div', 'feature-shot');
      var bar = el('div', 'browser-bar');
      bar.append(el('i'), el('i'), el('i'), el('span', '', hostPath(item.url)));
      shot.append(bar, mediaFor(item));
      var body = el('div', 'feature-body');
      var meta = el('div', 'feature-meta');
      meta.append(el('span', 'chip', '● ' + CAT_LABEL[cat]), el('span', '', 'No. ' + String(number).padStart(2, '0')));
      var go = el('span', 'feature-go');
      go.setAttribute('aria-hidden', 'true');
      go.append(svgIcon(ARROW_UP_RIGHT));
      body.append(meta, el('h3', 'feature-title', item.title), el('p', 'feature-desc', item.description), go);
      a.append(shot, body, el('span', 'sr-only', ' (opens in a new tab)'));
      return a;
    }
    function renderFeatured(tools) {
      if (!featuredSection || !featuredList) return;
      var picks = pickFeatured(tools);
      if (picks.length < 2) { featuredSection.hidden = true; return; }
      featuredSection.hidden = false;
      $$('.live-shot', featuredList).forEach(dropLive);
      featuredList.replaceChildren.apply(featuredList, picks.map(function (t, i) {
        var node = makeFeature(t, tools.indexOf(t) + 1);
        reveal(node, i + 1);
        return node;
      }));
      var numbers = [['#indexNum', '02'], ['#creativeNum', '03']];
      numbers.forEach(function (p) { var n = $(p[0]); if (n) n.textContent = p[1]; });
    }
    if (featuredList) {
      bindArrowHover(featuredList, '.feature');
      on(featuredList, 'pointermove', function (e) {
        var card = e.target.closest('.feature');
        if (!card) return;
        var r = card.getBoundingClientRect();
        var x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
        card.style.setProperty('--gx', (x * 100).toFixed(1) + '%');
        card.style.setProperty('--gy', (y * 100).toFixed(1) + '%');
        if (reduce || !mqFine.matches) return;
        card.style.setProperty('--ry', ((x - 0.5) * 9).toFixed(2) + 'deg');
        card.style.setProperty('--rx', ((0.5 - y) * 7).toFixed(2) + 'deg');
      });
      on(featuredList, 'pointerout', function (e) {
        var card = e.target.closest('.feature');
        if (!card || card.contains(e.relatedTarget)) return;
        card.style.setProperty('--rx', '0deg');
        card.style.setProperty('--ry', '0deg');
      });
    }

    /* ── Filters ────────────────────────────────────────────────── */
    var filters = $('#filters');
    var toolsList = $('#tools-list');
    var activeFilter = 'all';
    var countLabel = null;
    function applyFilter() {
      if (!toolsList) return;
      var cards = $$('a.card', toolsList);
      var shown = 0;
      cards.forEach(function (c) {
        var hide = activeFilter !== 'all' && c.getAttribute('data-category') !== activeFilter;
        c.hidden = hide;
        if (!hide) shown += 1;
      });
      $$('.chip-btn', filters).forEach(function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-filter') === activeFilter)); });
      if (countLabel) countLabel.textContent = 'Showing ' + String(shown).padStart(2, '0') + ' / ' + String(cards.length).padStart(2, '0');
    }
    function renderFilters(tools) {
      if (!filters) return;
      var counts = {};
      tools.forEach(function (t) { var c = catOf(t); counts[c] = (counts[c] || 0) + 1; });
      var present = CATS.filter(function (c) { return counts[c]; });
      if (present.indexOf(activeFilter) < 0) activeFilter = 'all';
      var nodes = [];
      filters.setAttribute('role', 'toolbar');
      filters.setAttribute('aria-label', 'Filter tools by category');
      [['all', 'All', tools.length]].concat(present.map(function (c) { return [c, CAT_LABEL[c], counts[c]]; })).forEach(function (f) {
        var b = el('button', 'chip-btn');
        b.type = 'button';
        b.setAttribute('data-filter', f[0]);
        if (f[0] !== 'all') b.style.setProperty('--cat', 'var(--c-' + f[0] + ')');
        b.append(doc.createTextNode(f[1] + ' '));
        b.append(el('sup', '', String(f[2]).padStart(2, '0')));
        nodes.push(b);
      });
      countLabel = el('span', 'filter-count');
      countLabel.setAttribute('aria-live', 'polite');
      nodes.push(countLabel);
      filters.replaceChildren.apply(filters, nodes);
      var domains = $('#heroDomains');
      if (domains) countUp(domains, present.length);
      applyFilter();
    }
    on(filters, 'click', function (e) {
      var b = e.target.closest('.chip-btn');
      if (!b) return;
      activeFilter = b.getAttribute('data-filter');
      applyFilter();
    });

    /* ── Cursor-trailing preview ────────────────────────────────── */
    var peek = $('#peek');
    var peekMedia = $('#peekMedia');
    var peekUrl = $('#peekUrl');
    var mediaCache = {};
    var peekOrder = [];
    var peekState = { on: false, x: -999, y: -999, tx: -999, ty: -999, vx: 0, rot: 0, id: null };
    function itemById(id) {
      var tools = data().tools || [];
      for (var i = 0; i < tools.length; i += 1) if (tools[i].id === id) return tools[i];
      return null;
    }
    function peekLoop() {
      var s = peekState;
      var dx = s.tx - s.x, dy = s.ty - s.y;
      s.x += dx * 0.18; s.y += dy * 0.18;
      s.rot += (Math.max(-9, Math.min(9, dx * 0.06)) - s.rot) * 0.12;
      if (peek) peek.style.transform = 'translate3d(' + s.x.toFixed(1) + 'px,' + s.y.toFixed(1) + 'px,0) rotate(' + s.rot.toFixed(2) + 'deg)';
      if (s.on || Math.abs(dx) + Math.abs(dy) > 0.5) rafs.peek = requestAnimationFrame(peekLoop);
      else rafs.peek = 0;
    }
    function peekTarget(e) {
      var w = 380, h = 264;
      var x = e.clientX + 28, y = e.clientY - h / 2;
      if (x + w > window.innerWidth - 12) x = e.clientX - w - 28;
      y = Math.max(56, Math.min(window.innerHeight - h - 12, y));
      peekState.tx = x; peekState.ty = y;
    }
    function showPeek(card, e) {
      if (!peek || !mqFine.matches) return;
      var id = card.getAttribute('data-id');
      var item = itemById(id);
      if (!item) return;
      if (peekState.id !== id) {
        peekState.id = id;
        var key = [id, item.showcase, liveSrc(item), stillImageOf(item)].join('|');
        var node = mediaCache[key];
        if (!node || node.__failed) {
          node = mediaCache[key] = mediaFor(item);
          peekMedia.append(node);
        }
        // Keep recent previews loaded (hidden) so hovering back is instant;
        // only the last few stay, to limit how many live pages run at once.
        peekOrder = peekOrder.filter(function (k) { return k !== key; });
        peekOrder.push(key);
        while (peekOrder.length > 4) {
          var oldKey = peekOrder.shift();
          var oldNode = mediaCache[oldKey];
          delete mediaCache[oldKey];
          if (oldNode) { dropLive(oldNode); oldNode.remove(); }
        }
        Array.prototype.forEach.call(peekMedia.children, function (c) { c.classList.toggle('peek-off', c !== node); });
        peekUrl.textContent = hostPath(item.url);
      }
      peekTarget(e);
      if (!peekState.on) { peekState.x = peekState.tx; peekState.y = peekState.ty + 16; }
      peekState.on = true;
      peek.classList.add('on');
      if (!rafs.peek) rafs.peek = requestAnimationFrame(peekLoop);
    }
    function hidePeek() {
      peekState.on = false;
      if (peek) peek.classList.remove('on');
    }
    if (toolsList) {
      bindArrowHover(toolsList, 'a.card');
      on(toolsList, 'pointermove', function (e) {
        var card = e.target.closest('a.card');
        if (card) showPeek(card, e); else hidePeek();
      });
      on(toolsList, 'pointerleave', hidePeek);
      on(window, 'scroll', hidePeek, { passive: true });
    }

    /* ── Marquee ────────────────────────────────────────────────── */
    function renderMarquee(tools) {
      var track = $('#marqueeTrack');
      if (!track || !tools.length) return;
      var group = el('div', 'marquee-group');
      group.style.display = 'inline-flex';
      tools.forEach(function (t) {
        var item = el('span', 'marquee-item');
        var star = el('i', '', '✦');
        star.style.setProperty('--mc', 'var(--c-' + catOf(t) + ')');
        item.append(star, doc.createTextNode(String(t.title).toUpperCase()));
        group.append(item);
      });
      var copies = Math.max(2, Math.ceil(2400 / Math.max(1, tools.length * 260)) * 2);
      var nodes = [];
      for (var i = 0; i < copies; i += 1) nodes.push(group.cloneNode(true));
      track.replaceChildren.apply(track, nodes);
      track.style.animationDuration = (tools.length * 4.5 * copies / 2) + 's';
    }

    /* ── Rows: reveal + stats after every render ───────────────── */
    function decorateRows() {
      if (!toolsList) return;
      $$('a.card', toolsList).forEach(function (c, i) {
        if (!c.getAttribute('data-id')) return; // static no-JS fallback
        if (!c.__revealed) { c.__revealed = true; reveal(c, i % 6); }
      });
      $$('.creative-card').forEach(function (c, i) { if (!c.__revealed) { c.__revealed = true; reveal(c, i + 1); } });
    }
    function renderAll() {
      var d = data();
      var tools = d.tools || [];
      renderFeatured(tools);
      renderFilters(tools);
      renderMarquee(tools);
      decorateRows();
      Object.keys(mediaCache).forEach(function (k) { dropLive(mediaCache[k]); });
      mediaCache = {};
      peekOrder = [];
      if (peekMedia) peekMedia.replaceChildren();
      peekState.id = null;
    }
    on(window, 'trvkc:normal-rendered', renderAll);
    renderAll();
    countUp($('#heroCount'), (data().tools || []).length);

    /* ── Creative timecode ─────────────────────────────────────── */
    var tcStart = performance.now();
    function tickTimecode() {
      var tc = $$('.timecode');
      if (!tc.length) return;
      var f = Math.floor((performance.now() - tcStart) / (1000 / 24));
      var pad = function (n) { return String(n).padStart(2, '0'); };
      var s = Math.floor(f / 24);
      var txt = pad(Math.floor(s / 3600)) + ':' + pad(Math.floor(s / 60) % 60) + ':' + pad(s % 60) + ':' + pad(f % 24);
      tc.forEach(function (n) { n.textContent = txt; });
    }
    if (!reduce) timers.push(setInterval(tickTimecode, 125));

    /* ── Magnetic buttons ──────────────────────────────────────── */
    $$('.magnetic').forEach(function (b) {
      on(b, 'pointermove', function (e) {
        if (reduce || !mqFine.matches) return;
        var r = b.getBoundingClientRect();
        b.style.setProperty('--mx', ((e.clientX - r.left - r.width / 2) * 0.22).toFixed(1) + 'px');
        b.style.setProperty('--my', ((e.clientY - r.top - r.height / 2) * 0.35).toFixed(1) + 'px');
      });
      on(b, 'pointerleave', function () { b.style.setProperty('--mx', '0px'); b.style.setProperty('--my', '0px'); });
    });

    /* ── Scroll progress ───────────────────────────────────────── */
    var progress = $('#scrollProgress');
    function updateProgress() {
      rafs.scroll = 0;
      if (!progress) return;
      var max = root.scrollHeight - window.innerHeight;
      progress.style.transform = 'scaleX(' + (max > 0 ? Math.min(1, window.scrollY / max) : 0).toFixed(4) + ')';
    }
    on(window, 'scroll', function () { if (!rafs.scroll) rafs.scroll = requestAnimationFrame(updateProgress); }, { passive: true });
    updateProgress();

    /* ── Hero: WebGL ink field ─────────────────────────────────── */
    var hero = createHeroField($('#heroCanvas'), {
      reduce: reduce,
      cssVar: cssVar,
      on: on,
      rafs: rafs,
      observers: observers
    });

    /* ── Teardown before Fun mode replaces the document ────────── */
    var previousDispose = window.__trvkcDispose;
    window.__trvkcDispose = function () {
      ac.abort();
      timers.forEach(clearInterval);
      Object.keys(rafs).forEach(function (k) { cancelAnimationFrame(rafs[k]); });
      observers.forEach(function (o) { o.disconnect(); });
      morphs.forEach(function (m) { try { m.destroy(); } catch (e) { /* already gone */ } });
      hero.destroy();
      root.classList.remove('js-motion');
      root.style.removeProperty('--t-bitcoin');
      root.style.removeProperty('--t-gold');
      root.style.removeProperty('--t-options');
      root.style.removeProperty('--t-utilities');
      window.__trvkcDispose = previousDispose;
      if (typeof previousDispose === 'function') previousDispose();
    };
  };

  /* ════════════════════════════════════════════════════════════════
     WebGL dot field. A grid of ink dots that breathes with value noise,
     swells and parts around the pointer, and picks up colour from a
     gradient texture mixed like real paint with Spectral.js.
  ════════════════════════════════════════════════════════════════ */
  function createHeroField(canvas, opts) {
    var noop = { recolor: function () {}, destroy: function () {} };
    if (!canvas) return noop;
    var gl = null;
    try { gl = canvas.getContext('webgl', { antialias: false, alpha: false, premultipliedAlpha: false, powerPreference: 'low-power' }); } catch (e) { gl = null; }
    if (!gl) return noop;

    var VS = 'attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}';
    var FS = [
      'precision mediump float;',
      'uniform vec2 uRes;uniform float uTime;uniform vec2 uMouse;uniform float uDpr;uniform float uActive;',
      'uniform vec3 uInk;uniform vec3 uPaper;uniform sampler2D uGrad;',
      'float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}',
      'float noise(vec2 p){vec2 i=floor(p),f=fract(p);vec2 u=f*f*(3.-2.*f);',
      ' return mix(mix(hash(i),hash(i+vec2(1.,0.)),u.x),mix(hash(i+vec2(0.,1.)),hash(i+vec2(1.,1.)),u.x),u.y);}',
      'void main(){',
      ' float cell=22.*uDpr;',
      ' vec2 frag=gl_FragCoord.xy;',
      ' vec2 id=floor(frag/cell);',
      ' vec2 c=(id+.5)*cell;',
      ' vec2 uv=c/uRes;',
      ' float n=noise(id*.085+vec2(uTime*.06,uTime*.045));',
      ' float n2=noise(id*.021-vec2(uTime*.018,0.));',
      ' vec2 m=uMouse*uRes;',
      ' float d=distance(c,m)/(240.*uDpr);',
      ' float halo=exp(-d*d*1.6)*uActive;',
      ' float mask=mix(.25,1.,smoothstep(.1,.75,uv.x))*mix(.55,1.,smoothstep(0.,.6,uv.y));',
      ' vec2 dir=normalize(c-m+.0001);',
      ' vec2 cc=c+dir*halo*cell*.08;',
      ' float r=cell*min(.4,.05+.2*n*n*mask+.24*halo);',
      ' float dist=length(frag-cc);',
      ' float a=1.-smoothstep(r-1.2*uDpr,r,dist);',
      ' vec3 acc=texture2D(uGrad,vec2(fract(uv.x*.9+n2*.7+uTime*.01),.5)).rgb;',
      ' float paint=clamp(halo*1.5+n*n*n*mask*1.1,0.,1.);',
      ' vec3 col=mix(uInk,acc,paint);',
      ' float alpha=a*clamp(.16+.5*halo+.42*mask*n,0.,1.);',
      ' gl_FragColor=vec4(mix(uPaper,col,alpha),1.);',
      '}'
    ].join('\n');

    function compile(type, src) {
      var s = gl.createShader(type);
      gl.shaderSource(s, src);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) { gl.deleteShader(s); return null; }
      return s;
    }
    var vs = compile(gl.VERTEX_SHADER, VS), fs = compile(gl.FRAGMENT_SHADER, FS);
    if (!vs || !fs) return noop;
    var prog = gl.createProgram();
    gl.attachShader(prog, vs); gl.attachShader(prog, fs); gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return noop;
    gl.useProgram(prog);

    var buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    var loc = gl.getAttribLocation(prog, 'p');
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);

    var U = {};
    ['uRes', 'uTime', 'uMouse', 'uDpr', 'uActive', 'uInk', 'uPaper', 'uGrad'].forEach(function (n) { U[n] = gl.getUniformLocation(prog, n); });

    var tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.uniform1i(U.uGrad, 0);

    function hexToRgb(hex) {
      var h = String(hex).replace('#', '').trim();
      if (h.length === 3) h = h.split('').map(function (c) { return c + c; }).join('');
      var v = parseInt(h, 16);
      return [(v >> 16 & 255) / 255, (v >> 8 & 255) / 255, (v & 255) / 255];
    }
    function recolor() {
      var cssVar = opts.cssVar;
      var stops = ['--c-bitcoin', '--c-gold', '--c-utilities', '--c-options', '--c-bitcoin'].map(cssVar);
      var S = window.spectral;
      var colors = [];
      for (var i = 0; i < stops.length - 1; i += 1) {
        if (S) {
          var seg = S.palette(new S.Color(stops[i]), new S.Color(stops[i + 1]), 9);
          seg.slice(0, 8).forEach(function (c) { colors.push(hexToRgb(c.toString())); });
        } else {
          colors.push(hexToRgb(stops[i]));
        }
      }
      var px = new Uint8Array(colors.length * 4);
      colors.forEach(function (c, i) { px[i * 4] = c[0] * 255; px[i * 4 + 1] = c[1] * 255; px[i * 4 + 2] = c[2] * 255; px[i * 4 + 3] = 255; });
      gl.bindTexture(gl.TEXTURE_2D, tex);
      // Width may be non-power-of-two: CLAMP + LINEAR + no mipmaps keeps WebGL1 happy.
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, colors.length, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, px);
      var ink = hexToRgb(cssVar('--ink-dim'));
      var paper = hexToRgb(cssVar('--paper'));
      gl.uniform3f(U.uInk, ink[0], ink[1], ink[2]);
      gl.uniform3f(U.uPaper, paper[0], paper[1], paper[2]);
      if (!running) draw(performance.now());
    }

    var dpr = 1, w = 0, h = 0;
    function resize() {
      dpr = Math.min(window.devicePixelRatio || 1, 1.75);
      var r = canvas.getBoundingClientRect();
      w = Math.max(1, Math.round(r.width * dpr));
      h = Math.max(1, Math.round(r.height * dpr));
      if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
      gl.viewport(0, 0, w, h);
      if (!running) draw(performance.now());
    }

    var t0 = performance.now();
    var mouse = { x: 0.72, y: 0.55, tx: 0.72, ty: 0.55, active: 0, tactive: 1, last: 0 };
    function draw(now) {
      var t = opts.reduce ? 12 : (now - t0) / 1000;
      if (!opts.reduce && now - mouse.last > 2600) {
        // Idle: a ghost cursor drifts on a slow Lissajous path.
        mouse.tx = 0.62 + 0.26 * Math.sin(t * 0.23);
        mouse.ty = 0.5 + 0.3 * Math.sin(t * 0.31 + 1.3);
      }
      mouse.x += (mouse.tx - mouse.x) * 0.08;
      mouse.y += (mouse.ty - mouse.y) * 0.08;
      mouse.active += (mouse.tactive - mouse.active) * 0.06;
      gl.uniform2f(U.uRes, w, h);
      gl.uniform1f(U.uTime, t);
      gl.uniform2f(U.uMouse, mouse.x, mouse.y);
      gl.uniform1f(U.uDpr, dpr);
      gl.uniform1f(U.uActive, opts.reduce ? 0.6 : mouse.active);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }

    var running = false, visible = true;
    function loop(now) {
      draw(now);
      opts.rafs.hero = running ? requestAnimationFrame(loop) : 0;
    }
    function setRunning(next) {
      next = next && !opts.reduce && visible && !document.hidden;
      if (next === running) return;
      running = next;
      if (running) opts.rafs.hero = requestAnimationFrame(loop);
      else cancelAnimationFrame(opts.rafs.hero);
    }

    opts.on(window, 'resize', resize, { passive: true });
    opts.on(window, 'pointermove', function (e) {
      var r = canvas.getBoundingClientRect();
      if (e.clientY > r.bottom || e.clientY < r.top) return;
      mouse.tx = (e.clientX - r.left) / r.width;
      mouse.ty = 1 - (e.clientY - r.top) / r.height;
      mouse.last = performance.now();
    }, { passive: true });
    opts.on(document, 'visibilitychange', function () { setRunning(true); });
    if ('IntersectionObserver' in window) {
      var io = new IntersectionObserver(function (entries) {
        visible = entries[0].isIntersecting;
        setRunning(true);
      });
      io.observe(canvas);
      opts.observers.push(io);
    }

    resize();
    recolor();
    draw(performance.now());
    canvas.classList.add('ready');
    setRunning(true);

    return {
      recolor: recolor,
      destroy: function () {
        running = false;
        cancelAnimationFrame(opts.rafs.hero);
        var lose = gl.getExtension('WEBGL_lose_context');
        if (lose) lose.loseContext();
      }
    };
  }
})();
