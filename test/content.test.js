const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { JSDOM } = require('jsdom');

const root = path.join(__dirname, '..');
const read = (file) => fs.readFileSync(path.join(root, file), 'utf8');
const manifest = JSON.parse(read('manifest.json'));

// Runs the content scripts on a sample page. URL rewriting is tested through
// buildSearchURL(), so the skipAiOverview redirect is off unless asked for.
async function open(url, body = '', settings = {}) {
  const dom = new JSDOM(`<body>${body}</body>`, { url, runScripts: 'outside-only', pretendToBeVisual: true });
  const ctx = dom.getInternalVMContext();
  let onChanged;
  dom.window.browser = {
    storage: {
      onChanged: { addListener: (fn) => { onChanged = fn; } },
      local: { get: async (defaults) => ({ ...defaults, ...settings }) },
    },
  };
  // Navigation does not exist in jsdom: init() must not try it here.
  const source = read('content/content.js').replace('if (next) location.replace(next);', '');
  vm.runInContext(read('content/sources.js'), ctx);
  vm.runInContext(source, ctx);
  await new Promise((done) => setImmediate(done));
  return {
    doc: dom.window.document,
    rewritten: (removeCleared = false) => {
      const next = vm.runInContext(`buildSearchURL(${removeCleared})`, ctx);
      return next && new URL(next);
    },
    change: (values) => onChanged(
      Object.fromEntries(Object.entries(values).map(([k, newValue]) => [k, { newValue }]))),
    close: () => dom.window.close(),
  };
}

const hidden = (el) => el.classList.contains('searchlens-hidden');

// ── DuckDuckGo ──────────────────────────────────────────────────────────────
const DDG = 'https://duckduckgo.com/';
const ddgResult = (id, href) => `
  <li data-layout="organic" id="${id}"><article data-testid="result">
    <a href="/?q=x+site%3Aexample.com">Search this site</a>
    <h2><a data-testid="result-title-a" href="${href}">${id}</a></h2>
  </article></li>`;
const ddgPage = `<ol class="react-results--main">
  <li id="assist"><div data-react-module-id="wikinlp">Answer</div></li>
  <li data-layout="ad" id="ad"></li>
  ${ddgResult('blog', 'https://blog.example.com/')}
  ${ddgResult('gov', 'https://www.energy.gov/')}
  ${ddgResult('wiki', 'https://en.wikipedia.org/wiki/X')}
  <li data-layout="images" id="images"></li>
</ol>`;

test('DuckDuckGo: trusted results get their tier, without moving nodes', async () => {
  const p = await open(DDG + '?q=x', ddgPage);
  const tier = (id) => p.doc.getElementById(id).getAttribute('data-sl-tier');
  assert.deepEqual([tier('wiki'), tier('gov'), tier('blog')], ['1', '3', null]);
  assert.deepEqual([...p.doc.querySelectorAll('li')].map((li) => li.id),
    ['assist', 'ad', 'blog', 'gov', 'wiki', 'images']);
  p.change({ trustedFirst: false });
  assert.equal(p.doc.querySelectorAll('[data-sl-tier], [data-sl-trusted]').length, 0);
  p.close();
});

test('DuckDuckGo: every tier has an order in the stylesheet', async () => {
  const css = read('content/content.css');
  for (const [, tier] of read('content/sources.js').matchAll(/tier: (\d+)/g)) {
    assert.match(css, new RegExp(`\\[data-sl-tier="${tier}"\\] \\{ order: -`));
  }
});

test('DuckDuckGo: Search Assist, ads and images follow their switches', async () => {
  const p = await open(DDG + '?q=x', ddgPage);
  const el = (id) => p.doc.getElementById(id);
  assert.deepEqual([hidden(el('assist')), hidden(el('ad')), hidden(el('images'))], [true, true, false]);
  p.change({ skipAiOverview: false, hideSponsored: false, showImages: false });
  assert.deepEqual([hidden(el('assist')), hidden(el('ad')), hidden(el('images'))], [false, false, true]);
  p.close();
});

test('DuckDuckGo: Search Assist stays when opened on purpose', async () => {
  const p = await open(DDG + '?q=x&assist=true', ddgPage);
  assert.equal(hidden(p.doc.getElementById('assist')), false);
  p.close();
});

test('DuckDuckGo: domain filter reads the result, not the "this site" link', async () => {
  const p = await open(DDG + '?q=x', ddgPage, { domains: ['.org'] });
  const article = (id) => p.doc.querySelector(`#${id} article`);
  assert.deepEqual([hidden(article('wiki')), hidden(article('blog'))], [false, true]);
  p.change({ domains: [] });
  assert.equal(hidden(article('blog')), false);
  p.close();
});

test('DuckDuckGo: search filters go in the address', async () => {
  const p = await open(DDG + '?q=solar%20power', '',
    { siteFilter: 'wikipedia.org', language: 'it', filetypes: ['pdf', 'doc'] });
  const url = p.rewritten();
  assert.equal(url.searchParams.get('q'), 'solar power site:wikipedia.org (filetype:pdf OR filetype:doc)');
  assert.equal(url.searchParams.get('kl'), 'it-it');
  assert.equal(url.searchParams.has('udm'), false);
  p.close();
  const again = await open(url.href, '',
    { siteFilter: 'wikipedia.org', language: 'it', filetypes: ['pdf', 'doc'] });
  assert.equal(again.rewritten(), null, 'must not redirect in a loop');
  again.close();
});

test('DuckDuckGo: home page, settings, chat and maps are left alone', async () => {
  for (const page of ['', 'settings?q=x', '?q=x&ia=chat', '?q=x&ia=maps']) {
    const p = await open(DDG + page, '', { siteFilter: 'example.com', language: 'it' });
    assert.equal(p.rewritten(), null, page);
    p.close();
  }
});

test('DuckDuckGo: every language in the popup has a region', async () => {
  const p = await open(DDG + '?q=x');
  p.close();
  const select = read('popup/popup.html').split('id="language"')[1].split('</select>')[0];
  const source = read('content/content.js').split('DDG_REGIONS = {')[1].split('};')[0];
  for (const [, code] of select.matchAll(/value="(\w+)"/g)) assert.match(source, new RegExp(`\\b${code}: '`));
});

// ── Google ──────────────────────────────────────────────────────────────────
const GOOGLE = 'https://www.google.com/search';
const googleResult = (id, href) =>
  `<div class="MjjYud" id="${id}"><div class="g"><a href="${href}"><h3>${id}</h3></a></div></div>`;
const googlePage = `<div id="rcnt"><div id="center_col">
  <div id="tads"></div><div id="ai"><div><h2>AI Overview</h2></div></div>
  <div id="rso">
    ${googleResult('blog', 'https://blog.example.com/')}
    ${googleResult('gov', 'https://www.energy.gov/')}
    ${googleResult('wiki', 'https://www.google.com/url?q=https://en.wikipedia.org/wiki/X')}
  </div></div></div>`;

test('Google: trusted first, AI Overview removed, ads hidden', async () => {
  const p = await open(GOOGLE + '?q=x&udm=14', googlePage);
  assert.deepEqual([...p.doc.getElementById('rso').children].map((el) => el.id), ['wiki', 'gov', 'blog']);
  assert.equal(p.doc.getElementById('ai'), null);
  assert.equal(hidden(p.doc.getElementById('tads')), true);
  p.close();
});

test('Google: "Web" results by default, other tabs untouched', async () => {
  let p = await open(GOOGLE + '?q=x');
  assert.equal(p.rewritten().searchParams.get('udm'), '14');
  p.close();
  p = await open(GOOGLE + '?q=x&tbm=isch');
  assert.equal(p.rewritten(), null);
  p.close();
});

test('Google: filters typed by hand survive, Apply clears them', async () => {
  const p = await open(GOOGLE + '?q=x+site%3Aa.com+filetype%3Apdf&lr=lang_fr&udm=14');
  assert.equal(p.rewritten(false), null);
  const cleared = p.rewritten(true).searchParams;
  assert.deepEqual([cleared.get('q'), cleared.get('lr')], ['x', null]);
  p.close();
});

// ── Package ─────────────────────────────────────────────────────────────────
test('manifest: every file it names exists', () => {
  const [script] = manifest.content_scripts;
  const files = [...script.js, ...script.css, manifest.browser_action.default_popup, ...Object.values(manifest.icons)];
  for (const file of files) assert.ok(fs.existsSync(path.join(root, file)), file);
});
