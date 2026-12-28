const DEFAULTS = {
  hideSponsored:  true,
  showImages:     true,
  hideProducts:   false,
  trustedFirst:   true,
  skipAiOverview: true,
  filetypes:      [],
  language:       '',
  domains:        [],
  siteFilter:     '',
};

// ── Sponsored selectors ─────────────────────────────────────────────────────
const SPONSORED_SELECTORS = {
  google: [
    '#tads',
    '#tadsb',
    '[data-text-ad]',
    '.commercial-unit-desktop-top',
    '.commercial-unit-desktop-rhs',
    'div[id^="tvcap"]',
  ],
  // DDG 2024+ uses article[data-testid] with a promoted badge
  duckduckgo: [
    '[data-testid="result-sponsored"]',
    'article[data-area="promoted"]',
    '.result--ad',
  ],
  bing:  ['.b_ad', '#b_results > li.b_ad'],
  brave: ['[data-type="ad"]', '.search-result-ads'],
  yahoo: ['[data-test-locator="sponsored"]'],
};

// ── Image-block selectors ───────────────────────────────────────────────────
const IMAGE_SELECTORS = {
  google:     ['.Lv2Cle'],
  duckduckgo: ['.zci--images', '.tile--img'],
  bing:       ['#vm-web', '.b_imageCaptionCell'],
};

// ── Always-hidden UI clutter (not toggle-dependent) ─────────────────────────
const ALWAYS_HIDDEN = {
  google: ['#slim_appbar'],
};

// ── State ───────────────────────────────────────────────────────────────────
let settings = { ...DEFAULTS };
let engine   = null;

function detectEngine() {
  const h = location.hostname;
  if (h.startsWith('www.google.'))  return 'google';
  if (h === 'duckduckgo.com')       return 'duckduckgo';
  if (h === 'www.bing.com')         return 'bing';
  if (h === 'search.brave.com')     return 'brave';
  if (h === 'search.yahoo.com')     return 'yahoo';
  return null;
}

// ── Result element helpers ──────────────────────────────────────────────────
function getResultElements() {
  switch (engine) {
    case 'google':
      return googleResults().map(r => r.a.closest('.g') || r.block);
    case 'duckduckgo':
      return document.querySelectorAll(
        'article[data-testid="result"]:not([data-area="promoted"])'
      );
    case 'bing':
      return document.querySelectorAll('#b_results > li.b_algo');
    case 'brave':
      return document.querySelectorAll('[data-type="web"]');
    case 'yahoo':
      return document.querySelectorAll('.algo');
    default:
      return [];
  }
}

// Resolves Google's /url?q= redirects so we get the real destination hostname.
function resolveGoogleRedirect(href) {
  try {
    const u = new URL(href);
    if (u.hostname.includes('google.') && u.pathname === '/url') {
      const dest = u.searchParams.get('q') || u.searchParams.get('url');
      if (dest) return new URL(dest);
    }
    return u;
  } catch {
    return null;
  }
}

function getResultURL(el) {
  const a = el.querySelector('a[href]:has(h3)') || el.querySelector('a[href]');
  if (!a) return null;
  return engine === 'google' ? resolveGoogleRedirect(a.href) : (() => {
    try { return new URL(a.href); } catch { return null; }
  })();
}

// ── Google result blocks ────────────────────────────────────────────────────
// The block to move: nearest known result wrapper, else the child of #rso.
function resultBlock(a, rso) {
  const known = a.closest(".MjjYud, .g");
  if (known && known !== rso && rso.contains(known)) {
    // A .g nested in .MjjYud: move the outer one.
    return known.closest(".MjjYud") || known;
  }
  let el = a;
  while (el && el.parentElement !== rso) el = el.parentElement;
  return el;
}

// Organic results only: a link that carries the title (h3).
function googleResults() {
  const rso = document.getElementById('rso');
  if (!rso) return [];
  const found = new Map(); // block -> result
  for (const h3 of rso.querySelectorAll('a h3')) {
    const a = h3.closest('a');
    const url = resolveGoogleRedirect(a.href);
    if (!url || url.hostname.endsWith('google.com')) continue;
    const block = resultBlock(a, rso);
    if (block && !found.has(block)) found.set(block, { block, a, url });
  }
  return [...found.values()];
}

// ── Trusted sources first (list in sources.js, Google only) ─────────────────
const MARK = 'data-sl-trusted';

function tierOf(hostname) {
  const host = hostname.toLowerCase();
  for (const { tier, domains } of TRUSTED_SOURCES) {
    for (const d of domains) {
      if (d.startsWith(".") ? host.endsWith(d) : host === d || host.endsWith("." + d)) {
        return tier;
      }
    }
  }
  return null;
}

function applyTrusted() {
  if (engine !== 'google') return;
  if (!settings.trustedFirst) {
    // Google's own order comes back on the next page load.
    document.querySelectorAll(`[${MARK}]`).forEach(el => el.removeAttribute(MARK));
    return;
  }
  // Reorder within each parent so wrappers and layout stay intact.
  const byParent = new Map();
  googleResults().forEach(({ block, url }, index) => {
    const tier = tierOf(url.hostname);
    if (tier === null) return;
    block.setAttribute(MARK, tier === 1 ? 'wiki' : 'trusted');
    const parent = block.parentElement;
    if (!byParent.has(parent)) byParent.set(parent, []);
    byParent.get(parent).push({ block, tier, index });
  });
  for (const [parent, items] of byParent) {
    items.sort((x, y) => x.tier - y.tier || x.index - y.index);
    const wanted = items.map(i => i.block);
    if (wanted.every((b, i) => parent.children[i] === b)) continue; // in place
    for (let i = wanted.length - 1; i >= 0; i--) parent.prepend(wanted[i]);
  }
}

// ── AI Overview ─────────────────────────────────────────────────────────────
// Heading text of the AI Overview in several languages (straight or curly ').
const AI_HEADING = new RegExp(
  "^(ai overviews?|overview dell.ai|panoramica (ai|creata con l.ia)|" +
    "übersicht mit ki|aperçu (ia|généré par l.ia)|resumen (de|creado por) ia|" +
    "visão geral (criada por|de) ia|ai-overzicht|přehled od ai|ai-översikt)$",
  "i"
);
const STOP_AT = new Set(["rso", "center_col", "rcnt", "search", "main"]);
const hasOrganic = (el) => !!el.querySelector("a h3");

function removeAiOverview() {
  if (engine !== 'google' || !settings.skipAiOverview) return;
  const root = document.getElementById("rcnt") || document.getElementById("center_col");
  if (!root) return;
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const hits = [];
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    const t = n.nodeValue.trim();
    if (t.length < 40 && AI_HEADING.test(t)) hits.push(n.parentElement);
  }
  for (const start of hits) {
    if (!start.isConnected) continue;
    // Climb as far as possible without swallowing a container that also
    // holds normal results, and never past the results column.
    let el = start;
    while (
      el.parentElement &&
      !STOP_AT.has(el.parentElement.id) &&
      el.parentElement !== document.body &&
      !hasOrganic(el.parentElement)
    ) {
      el = el.parentElement;
    }
    if (!STOP_AT.has(el.id) && !hasOrganic(el)) el.remove();
  }
}

// ── Filter: sponsored ───────────────────────────────────────────────────────
function applySponsored() {
  const sels = SPONSORED_SELECTORS[engine];
  if (!sels) return;
  for (const sel of sels) {
    try {
      document.querySelectorAll(sel).forEach(el =>
        el.classList.toggle('searchlens-hidden', settings.hideSponsored));
    } catch { /* invalid selector on this engine */ }
  }
}

// ── Product selectors ───────────────────────────────────────────────────────
const PRODUCT_SELECTORS = {
  google: ['product-viewer-group'],
};

// ── Filter: images ──────────────────────────────────────────────────────────
function applyImages() {
  const sels = IMAGE_SELECTORS[engine];
  if (!sels) return;
  for (const sel of sels) {
    try {
      document.querySelectorAll(sel).forEach(el =>
        el.classList.toggle('searchlens-hidden', !settings.showImages));
    } catch { /* invalid selector */ }
  }
}


// ── Filter: products ────────────────────────────────────────────────────────
function applyProducts() {
  const sels = PRODUCT_SELECTORS[engine];
  if (!sels) return;
  for (const sel of sels) {
    try {
      document.querySelectorAll(sel).forEach(el =>
        el.classList.toggle('searchlens-hidden', settings.hideProducts));
    } catch { /* invalid selector */ }
  }
}

// ── Filter: domains ─────────────────────────────────────────────────────────
function applyDomains() {
  const results = getResultElements();
  results.forEach(el => {
    if (!settings.domains.length) {
      if (el.dataset.slDomain) {
        el.classList.remove('searchlens-hidden');
        delete el.dataset.slDomain;
      }
      return;
    }
    const url = getResultURL(el);
    if (!url) return;
    const host = url.hostname;
    // domains are stored as ".com" so we check hostname ends with that string
    const hit  = settings.domains.some(d => host.endsWith(d));
    el.classList.toggle('searchlens-hidden', !hit);
    if (!hit) el.dataset.slDomain = '1';
    else delete el.dataset.slDomain;
  });
}

// ── Google URL: search filters + "Web" results ──────────────────────────────
// On page load filters are only added, so a site:, filetype: or language typed
// or picked by hand survives. Pressing Apply also removes the cleared ones.
function applyURLParams(removeCleared) {
  if (engine !== 'google') return;
  const url = new URL(location.href);
  const p   = url.searchParams;

  // Language
  if (settings.language) p.set('lr', 'lang_' + settings.language);
  else if (removeCleared) p.delete('lr');

  const before = p.get('q') || '';
  let q = before;

  // Site
  const site = settings.siteFilter;
  const hasSite = (q.match(/(?:^|\s)site:\S+/gi) || [])
    .some(t => t.trim().slice(5).toLowerCase() === site.toLowerCase());
  if (site ? !hasSite : removeCleared) q = q.replace(/(^|\s+)site:\S+/gi, '').trim();
  if (site && !hasSite) q = `${q} site:${site}`.trim();

  // File types: filetype:pdf, or (filetype:pdf OR filetype:doc)
  const types = settings.filetypes.map(f => `filetype:${f}`);
  const inQuery = (q.match(/filetype:[a-z0-9]+/gi) || []).map(t => t.toLowerCase());
  const same = types.length === inQuery.length && types.every(t => inQuery.includes(t));
  if (types.length ? !same : removeCleared) {
    q = q.replace(/\s*\(filetype:[^)]+\)|\s*filetype:\S+/gi, '').trim();
    if (types.length) q += ' ' + (types.length === 1 ? types[0] : `(${types.join(' OR ')})`);
    q = q.trim();
  }
  if (q !== before) p.set('q', q);

  // Google's "Web" results (udm=14) have no AI Overview. Other tabs (Images,
  // News...) carry udm or tbm and are left alone.
  if (settings.skipAiOverview && !p.has('udm') && !p.has('tbm')) p.set('udm', '14');

  if (url.href !== new URL(location.href).href) location.replace(url.href);
}

// ── Main apply ──────────────────────────────────────────────────────────────
function applyAlwaysHidden() {
  const sels = ALWAYS_HIDDEN[engine];
  if (!sels) return;
  for (const sel of sels) {
    try {
      document.querySelectorAll(sel).forEach(el =>
        el.classList.add('searchlens-hidden'));
    } catch { /* invalid selector */ }
  }
}

function applyDOM() {
  applyAlwaysHidden();
  applySponsored();
  applyImages();
  applyProducts();
  applyDomains();
  removeAiOverview();
  applyTrusted();
}

// ── Observer (at most one pass per frame) ───────────────────────────────────
let pending = false;
function observe() {
  new MutationObserver(() => {
    if (pending) return;
    pending = true;
    requestAnimationFrame(() => {
      pending = false;
      applyDOM();
    });
  }).observe(document.documentElement, { childList: true, subtree: true });
}

// ── Init (document_start, so redirects happen before anything is drawn) ─────
async function init() {
  engine = detectEngine();
  if (!engine) return;

  browser.storage.onChanged.addListener((changes) => {
    for (const [k, { newValue }] of Object.entries(changes)) {
      if (k in DEFAULTS) settings[k] = newValue ?? DEFAULTS[k];
    }
    if ('_apply' in changes) applyURLParams(true);
    applyDOM();
  });

  settings = await browser.storage.local.get(DEFAULTS);
  applyURLParams(false);
  applyDOM();
  observe();
}

init();
