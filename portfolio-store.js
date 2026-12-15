(function () {
  'use strict';

  const STORAGE_KEY = 'trvkc.portfolio.cloud-cache.v2';
  const LEGACY_STORAGE_KEY = 'trvkc.portfolio.draft.v1';
  const SCHEMA_VERSION = 1;
  const ACCENTS = ['volt', 'cyan', 'magenta', 'amber'];
  /* Screenshots bundled in assets/previews/, matched by the tool's link.
     Data saved before a field existed has no key for it, so these defaults
     apply; once the editor saves a tool, its own values win. */
  const BUNDLED_PREVIEWS = {
    '0xtrvkc.github.io/btc-monitoring-dashboard/': 'btc-monitoring-dashboard',
    '0xtrvkc.github.io/btc-options-sandbox/': 'btc-options-sandbox',
    'jarn-neow.vercel.app/': 'jarn-neow',
    '0xtrvkc.github.io/dynamic-btc-analytics-dashboard/': 'btc-mvrv-analytics',
    '0xtrvkc.github.io/dynamic-btc-analytics-dashboard_mobile/': 'btc-mvrv-analytics-mobile',
    '0xtrvkc.github.io/dynamic-btc-dxy-analytics-dashboard/': 'btc-dxy-analytics',
    '0xtrvkc.github.io/btc-daily-short-call-premium-income-checklist/': 'btc-0dte-signal',
    '0xtrvkc.github.io/btcloananalyzer/': 'btc-loan-analyzer',
    '0xtrvkc.github.io/gold-og-gc-intraday-oi-sd-visualizer/': 'gold-sd-visualizer',
    '0xtrvkc.github.io/pvd-vs-investment/': 'pvd-vs-investment',
    '0xtrvkc.github.io/btcemacrossbacktest/': 'btc-ema-cross-backtest',
    '0xtrvkc.github.io/prop_challenge_simulator/': 'prop-challenge-sim'
  };
  /* Pages that show a project better than its main link does, used by
     the live showcase when the editor hasn't set a preview link. */
  const DEFAULT_PREVIEW_LINKS = {
    'jarn-neow.vercel.app/': 'https://jarn-neow.vercel.app/landing.html'
  };
  const SHOWCASE_MODES = ['live', 'image', 'art'];
  const DEFAULT_FEATURED = [
    '0xtrvkc.github.io/btc-monitoring-dashboard/',
    '0xtrvkc.github.io/btc-options-sandbox/',
    'jarn-neow.vercel.app/'
  ];

  function linkKey(value) {
    try {
      const parsed = new URL(String(value || ''), window.location.href);
      let path = parsed.pathname.toLowerCase();
      if (!path.endsWith('/')) path += '/';
      return parsed.host.toLowerCase() + path;
    } catch (_) { return ''; }
  }

  function clone(value) {
    return JSON.parse(JSON.stringify(value));
  }

  function text(value, fallback, maxLength) {
    const cleaned = String(value == null ? '' : value).trim().slice(0, maxLength);
    return cleaned || fallback;
  }

  function id(value, fallback) {
    const cleaned = String(value == null ? '' : value)
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9_-]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 80);
    return cleaned || fallback;
  }

  function url(value, fallback) {
    const candidate = text(value, fallback, 1000);
    if (candidate === '#') return '#';
    try {
      const parsed = new URL(candidate, window.location.href);
      if (parsed.protocol === 'http:' || parsed.protocol === 'https:') return parsed.href;
    } catch (_) {}
    return fallback;
  }

  /* Image: a site-relative path (assets/previews/x.webp) or an http(s) URL. */
  function image(value) {
    const candidate = String(value == null ? '' : value).trim().slice(0, 1000);
    if (!candidate) return '';
    if (/^https?:\/\//i.test(candidate)) {
      try {
        const parsed = new URL(candidate);
        if (parsed.protocol === 'http:' || parsed.protocol === 'https:') return parsed.href;
      } catch (_) {}
      return '';
    }
    const relative = candidate.replace(/^\.?\//, '');
    if (/^[A-Za-z0-9._~%+\-]+(\/[A-Za-z0-9._~%+\-]+)*$/.test(relative) && !/(^|\/)\.\.(\/|$)/.test(relative)) return relative;
    return '';
  }

  function defaultImage(link) {
    const file = BUNDLED_PREVIEWS[linkKey(link)];
    return file ? 'assets/previews/' + file + '.webp' : '';
  }

  /* Optional http(s) link to show in the live showcase instead of url. */
  function previewLink(value) {
    const candidate = String(value == null ? '' : value).trim().slice(0, 1000);
    if (!candidate) return '';
    try {
      const parsed = new URL(candidate);
      if (parsed.protocol === 'http:' || parsed.protocol === 'https:') return parsed.href;
    } catch (_) {}
    return '';
  }

  function has(obj, key) {
    return Object.prototype.hasOwnProperty.call(obj, key);
  }

  function tags(value) {
    const source = Array.isArray(value) ? value : String(value || '').split(',');
    return source
      .map(function (tag) { return text(tag, '', 40).toUpperCase(); })
      .filter(Boolean)
      .slice(0, 8);
  }

  function accentAt(index) {
    return ACCENTS[Math.floor(index / 2) % ACCENTS.length];
  }

  function uniqueId(candidate, prefix, used, index) {
    let next = id(candidate, prefix + '-' + (index + 1));
    let suffix = 2;
    const base = next;
    while (used.has(next)) next = base + '-' + suffix++;
    used.add(next);
    return next;
  }

  function normalize(input) {
    const source = input && typeof input === 'object' ? input : {};
    const used = new Set();

    const tools = (Array.isArray(source.tools) ? source.tools : []).slice(0, 100).map(function (item, index) {
      const safe = item && typeof item === 'object' ? item : {};
      const link = url(safe.url, '#');
      return {
        id: uniqueId(safe.id, 'tool', used, index),
        title: text(safe.title, 'Untitled project', 120),
        description: text(safe.description, 'No description yet', 320),
        url: link,
        tags: tags(safe.tags),
        filename: text(safe.filename, 'project_' + (index + 1) + '.run', 100),
        status: text(safe.status, 'LIVE', 30).toUpperCase(),
        action: text(safe.action, './launch', 30),
        showcase: SHOWCASE_MODES.indexOf(safe.showcase) >= 0 ? safe.showcase : 'live',
        previewUrl: has(safe, 'previewUrl') ? previewLink(safe.previewUrl) : (DEFAULT_PREVIEW_LINKS[linkKey(link)] || ''),
        image: has(safe, 'image') ? image(safe.image) : defaultImage(link),
        featured: has(safe, 'featured') ? safe.featured === true : DEFAULT_FEATURED.indexOf(linkKey(link)) >= 0,
        accent: accentAt(index)
      };
    });

    const creative = (Array.isArray(source.creative) ? source.creative : []).slice(0, 50).map(function (item, index) {
      const safe = item && typeof item === 'object' ? item : {};
      return {
        id: uniqueId(safe.id, 'creative', used, index),
        title: text(safe.title, 'Untitled work', 120),
        subtitle: text(safe.subtitle, 'Details coming soon', 160),
        platform: text(safe.platform, '', 80),
        url: url(safe.url, '#'),
        label: text(safe.label, 'CREATIVE', 60).toUpperCase(),
        icon: text(safe.icon, '✦', 16),
        accent: accentAt(index)
      };
    });

    return { schemaVersion: SCHEMA_VERSION, tools: tools, creative: creative };
  }

  function defaults() {
    return normalize(window.TRVKC_PORTFOLIO_DEFAULTS || { tools: [], creative: [] });
  }

  function get() {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (raw) return normalize(JSON.parse(raw));
      const legacy = window.localStorage.getItem(LEGACY_STORAGE_KEY);
      if (legacy) return normalize(JSON.parse(legacy));
    } catch (_) {}
    return defaults();
  }

  function save(value) {
    const clean = normalize(value);
    let persisted = false;
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(clean));
      persisted = true;
    } catch (_) {}
    return { data: clone(clean), persisted: persisted };
  }

  function reset() {
    let persisted = false;
    try {
      window.localStorage.removeItem(STORAGE_KEY);
      window.localStorage.removeItem(LEGACY_STORAGE_KEY);
      persisted = true;
    } catch (_) {}
    return { data: defaults(), persisted: persisted };
  }

  function hasDraft() {
    try {
      return window.localStorage.getItem(STORAGE_KEY) !== null ||
        window.localStorage.getItem(LEGACY_STORAGE_KEY) !== null;
    }
    catch (_) { return false; }
  }

  function publishSource(value) {
    const json = JSON.stringify(normalize(value), null, 2).replace(/</g, '\\u003c');
    return [
      '/* Published portfolio content. Generated by the hidden on-page editor. */',
      'window.TRVKC_PORTFOLIO_DEFAULTS = ' + json + ';',
      ''
    ].join('\n');
  }

  window.TRVKCPortfolio = Object.freeze({
    accents: ACCENTS.slice(),
    clone: clone,
    defaults: defaults,
    get: get,
    hasDraft: hasDraft,
    normalize: normalize,
    normalizeImage: image,
    normalizePreviewLink: previewLink,
    publishSource: publishSource,
    reset: reset,
    save: save,
    storageKey: STORAGE_KEY,
    legacyStorageKey: LEGACY_STORAGE_KEY
  });
})();
