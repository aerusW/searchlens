# SearchLens

[![Test](https://github.com/aerusW/searchlens/actions/workflows/test.yml/badge.svg)](https://github.com/aerusW/searchlens/actions/workflows/test.yml)

> A Firefox extension that puts trusted sources first in your search results, skips AI answers, hides ads, products and images, and filters by file type, domain, language and site.

<p align="center">
  <img src="assets/panel.png" alt="SearchLens popup: switches for trusted sources, AI Overview, sponsored, products and images, then domain, file type, language and site filters" width="300">
</p>

---

## Installation

Download the signed `.xpi` from the [releases page](https://github.com/aerusW/searchlens/releases), then open `about:addons` → gear icon → **Install Add-on From File**. It works in Firefox 140 or later and its forks (Zen, LibreWolf, Waterfox).

SearchLens now includes Wikipedia First. If you have that add-on installed, remove it.

**Development (temporary)**

`about:debugging` → **This Firefox** → **Load Temporary Add-on** → select `manifest.json`.

---

## Filters

<p align="center">
  <img src="assets/overview.svg" alt="Results page: AI answer, ads, images and products can be hidden; Wikipedia and trusted sources move above other results" width="700">
</p>

### Page filters — apply instantly

| Toggle | What it does |
|---|---|
| **Trusted sources first** | Moves Wikipedia, then the other sites in `content/sources.js`, to the top and marks them with a blue or green bar (Google and DuckDuckGo) |
| **Skip AI Overview** | Opens Google's "Web" results (`udm=14`), which have no AI Overview, from the next search. On DuckDuckGo, hides Search Assist |
| **Hide sponsored** | Hides ad blocks (`#tads`, `#tadsb` on Google) |
| **Hide products** | Hides the product carousel (`product-viewer-group`, Google only) |
| **Show images** | Turn it off to hide the image results strip |
| **Domain** | Shows only results from your selected TLDs — add custom entries with the `+` input |

### Search filters — click Apply to search

These modify the Google or DuckDuckGo query and reload the page.

| Filter | How it works |
|---|---|
| **File type** | Adds `filetype:pdf` (or any combo) to the query |
| **Language** | Adds `lr=lang_XX` to the URL. DuckDuckGo has no language filter, so it sets the region (`kl=it-it`), which favours local results |
| **Site** | Appends `site:example.com` to the query |

---

## How it works

The content script runs on every matching search page. On load it reads settings from `browser.storage.local` and applies DOM-based filters by toggling a `display: none` class. A `MutationObserver` re-applies filters whenever the page injects content dynamically.

Search filters (language, site, filetype) skip the DOM entirely — they rewrite the search URL directly and let the engine do the filtering server-side.

---

## Supported engines

Trusted sources, the AI filter and the search filters (language, site, filetype) work on Google and DuckDuckGo.

| Engine | Trusted first | AI answer | Sponsored | Images | Products | Domain | Search filters |
|---|---|---|---|---|---|---|---|
| Google | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| DuckDuckGo | ✓ | ✓ | ✓ | ✓ | — | ✓ | ✓ |
| Bing | — | — | ✓ | ✓ | — | ✓ | — |
| Brave Search | — | — | ✓ | — | — | ✓ | — |
| Yahoo | — | — | ✓ | — | — | ✓ | — |

---

## Development

No build step — plain JS, HTML, CSS.

```bash
git clone https://github.com/aerusW/searchlens
cd searchlens
npm ci          # test tools only, nothing here ships in the add-on
npm test        # filters against sample Google and DuckDuckGo pages
npm run lint    # Mozilla's add-on linter
npm run build   # unsigned zip in web-ext-artifacts/
```

The same checks run on GitHub for every push to `main` and every pull request. To start them by hand: **Actions** → **Test** → **Run workflow**. Each run keeps the unsigned build for 14 days.

Branches follow the [Praxisum-Facta git guidelines](https://github.com/GitAlexein/Praxisum-Facta/blob/alpha-development/GIT_GUIDELINES.md): all work on `feature/`, `fix/`, `style/`, `refactor/`, or `docs/` branches off `main`, merged via PR.
