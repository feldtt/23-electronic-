# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What this is

Client website for **23 Electronic** (repo/URL kept as `toko-23`): sells and services AC, kulkas, mesin cuci and TVs in Ciputat / Pamulang / Tangerang Selatan. Content is Indonesian. Static Astro site, run locally only. It is not published: the old toko-23.pages.dev deployment belonged to the original developer and is no longer used.

## Goal

The site helps people find home electronic appliances and converts them into buyers by contacting the shop on WhatsApp. There is no online checkout or cart, by design. When making design or content decisions, favor whatever moves a visitor toward a WhatsApp message (clear product info, visible WhatsApp CTAs, trust signals).

## Commands

```bash
npm install
npm run import:mockup   # regenerate src/pages + public/ from mockup/ (destructive, see below)
npm run dev             # astro dev on 0.0.0.0, http://localhost:4321
npm run build           # astro check && astro build -> dist/
npm run preview         # serve dist/
npm test                # all tests (~75 s); e2e tests use dist/, so build first
npm run test:fast       # unit + admin API tests only (no browser, ~10 s)
npm run check           # import:mockup + build + test: run before every commit
```

## Tests

`node:test`, no test dependencies. Browser tests drive a headless Edge/Chrome over the DevTools protocol (`tests/helpers/browser.mjs`; set `BROWSER=<path>` if it is not found) and skip when `dist/` or a browser is missing.

- `tests/unit/`: rendering + escaping (`render.test.mjs`), the real catalogue (`catalogue.test.mjs`: valid JSON, known category, photos exist, no PK sub-categories, no ``, no duplicates), login (`admin-auth.test.mjs`).
- `tests/integration/admin-api.test.mjs`: the admin server over HTTP against a temp copy of `content/` (`ADMIN_ROOT`), with a test password. Never touches the real `.admin/` or catalogue.
- `tests/e2e/`: `site.test.mjs` (every page loads without script errors, nav panel/menus, phone menu, search, filters, product/series pages) , `admin.test.mjs` (login, XSS attempts, every admin page) and `admin-actions.test.mjs` (every Seller Center button: add/edit/delete with photo upload, inline price, bulk, CSV import, series editor, Publish to website; publish builds into the temp copy via `T23_SITE_ROOT`). Requests to :8082 are blocked or rerouted to the test server, so no test traffic reaches the real analytics.
- When a bug is found, add a failing test first, then fix it.

## Architecture: the mockup is the source of truth

The site is authored as plain static HTML in `mockup/toko-23/`. `scripts/import-mockup.mjs` converts it into the Astro project:

- **`src/pages/` and everything copied into `public/` are generated.** The importer does `rmSync` on `src/pages` and rebuilds it, so any edit made directly in `src/pages` is lost on the next import. **Edit `mockup/toko-23/` and re-run `npm run import:mockup`.**
- Each `*.html` becomes a `.astro` file with the HTML kept verbatim, except that every `<script>` gets `is:inline` (Astro would otherwise parse `{`/`}` in JS and JSON-LD as expressions).
- Every non-HTML file in the mockup (CSS, JS, `assets/uploads/` images) is copied into `public/` at the same relative path. `screenshots/` and `.thumbnail` are design artifacts and are skipped. So `public/assets/styles.css` and the product photos are also generated copies; the originals live in `mockup/toko-23/assets/`. `public/assets/partials.js` is built by joining `mockup/toko-23/assets/partials/*.js` (see below).
- Folder index pages are nested as `src/pages/<folder>/index/index.astro` so that, with `build.format: "file"` in `astro.config.mjs`, they emit `/<folder>/index.html`. The mockup links use `.html` URLs (`produk/index.html`, `../faq.html`), and this layout keeps them working without rewriting links.

## Shared header / footer

There are no Astro layouts or components. The header, footer, menus, search, tracking and sticky WhatsApp button are injected client-side by `assets/partials.js`. Each page sets `window.__page = { active, basePath }` (`basePath` is `''` or `'../'`) so the script can highlight the nav and build relative links. **Edit the parts in `mockup/toko-23/assets/partials/`** (`01-config.js` WhatsApp number/links/category panel, `02-layout.js` header/footer markup, `03-cards.js`, `04-seo-tracking.js`, `05-search.js`, `06-menus.js`, `07-expose.js`); the importer joins them in file-name order inside one function, so they share variables (`base`, `esc`, `loadIndex`, ...). There is no `mockup/toko-23/assets/partials.js` any more.

## Content facts

- Status: local only, not deployed. The WhatsApp number in `partials/01-config.js` is real and live (`628111523239`); don't change it casually.
- Product catalog lives in `content/products/*.json`, one file per product (category, group, title, photo, description, wa_message, order, published). The category pages in `mockup/toko-23/produk/*.html` contain only a `<!--PRODUCTS:<category>-->` marker (`ac`, `kulkas`, `mesin-cuci`, `tv`, `freezer`); `scripts/render-products.mjs` (code in `scripts/render/`: `common`, `entities`, `labels`, `cards`, `category`, `detail`) expands it into cards during `import:mockup`. Photos are referenced as `/assets/uploads/...`. Currently (2026-12) 63 AC, 53 kulkas (incl. 6 one-door models in "Kulkas 1 Pintu" and 12 showcases in the groups "Showcase 1/2/3 Pintu"), 34 washers, 38 TVs, 19 freezers. Freezer (groups "Chest Freezer 1 Pintu" / "Chest Freezer 2 Pintu"; upright freezers later) is a nav/Produk category but not a home tile; its products use `order` by litres, so related products are the nearest sizes. Each published product also gets a detail page `produk/<id>.html` (id = the JSON file name, so renaming a product never changes its URL), generated by `renderDetailPages` in `render-products.mjs` (gallery, price, stock, plain description, WhatsApp button, up to 4 related products from the same sub-category). Fields: `photos` (list, first = main; `photo` mirrors it; Excel/import cell uses comma-separated names), `stock` (null = not tracked and shows nothing, 0 = "Stok habis"), `price` (0 = "Hubungi kami untuk harga"), `featured` (home "Produk Unggulan" cards, between `<!--FEATURED-->` markers; with none ticked the hand-written fallback cards stay). `produk/index.html` only has category cards. `specs` = list of {label, value} rows shown as a spec table on the detail page (Excel/import column `specs`: one "Label: value" per line in the cell; admin drawer has a textarea). AC specs were filled from selka.id (the owner's reference site); models selka.id does not list stay empty rather than guessed.

- Series: products with the same `series` text + a `variant` label (e.g. "1/2 PK") are merged (2+ needed) into ONE card and ONE page `produk/<series-slug>.html` with PK buttons (`buildEntities` in `render-products.mjs`; all variant data is embedded as JSON and swapped client-side). Each product's own `produk/<id>.html` becomes a redirect to `<series>.html#<id>`. Cards show "Mulai dari Rp X". Excel/admin columns `series`, `variant`.
- Kulkas 2-pintu models and Polytron 159/179 have no spec-sheet entry yet.
- Kulkas page: 6 real models shown as icon cards because there are no fridge photos yet (README mentions 12 models; only 6 are on the page). Store, technician and service-action photos are also placeholders.
- Spec research and the owner's spec sheet are in `docs/` (`state2-spec-research.md`, the PDFs).
- The address "Jl. Dewi Sartika, Ciputat" is an unverified placeholder.

## Admin panel (Seller Center) + analytics

Local-only. Run `npm run admin` (`scripts/admin-server.mjs` = router; the work is in `scripts/admin/`: `products`, `taxonomy`, `import`, `analytics`, `uploads`, `http`, `paths`; port 8082, `ADMIN_ROOT` = other data folder, no dependencies) alongside `npm run dev`, then open `/admin/index.html`. On Windows PowerShell use `npm.cmd` if scripts are blocked.

- UI: `public/admin/index.html` + `panel.css` + ES modules in `public/admin/js/` (`main.js` entry/router, `core.js` API/login/shared state with `setProducts`/`setTax`, `dashboard`, `products`, `taxonomy`, `series`, `import`, `drawer`; hand-written, not generated). Dashboard (traffic, WhatsApp clicks, top products/pages, referrers, hourly) and Produk (table, search, tabs, drawer editor, photo upload).
- Server API: product CRUD writes `content/products/*.json`; uploads go to both `mockup/toko-23/assets/uploads/` and `public/assets/uploads/`; "Terapkan ke website" calls `import-mockup.mjs`. Admin routes accept loopback only, header `X-Admin: 1`, a local `Host` (stops DNS rebinding) and `Origin`, and a logged-in session. Uploads must really be JPG/PNG/WebP (checked from the file bytes). Text fields are stored with `
` line breaks only.
- Login (`scripts/admin-auth.mjs`): one account, password stored only as a scrypt hash in `.admin/auth.json` (gitignored); set or change it with `npm run admin:password` (changing it logs out every session). Session = random token in an HttpOnly, SameSite=Strict cookie (`t23_admin`, Path=/api), kept in server memory (restart = logged out), 2 h idle / 12 h max. 5 failed logins in 15 min lock login for 15 min. `core.js` sends `credentials: 'include'` and shows the login screen on any 401. `public/admin/index.html` has a CSP: no inline scripts (no `onclick=`/`onerror=` attributes), only same-origin scripts (`/admin/js/*`) and the SRI-pinned SheetJS file; adding another script or API host means updating that meta tag.
- Tracking: `partials.js` sends `sendBeacon` events (pageview, click_whatsapp, click_call, click_maps; random visitor id in localStorage, no IP stored) to `http://<host>:8082/api/track`. Stored in `content/analytics/events.jsonl` (gitignored); the endpoint is open to the LAN, so it is capped at 60 events per device per minute and a 100 MB file, and dashboard text from it is always escaped. If the site is ever deployed, the endpoint in `partials/04-seo-tracking.js` must change.
- To change a product field, update `cleanProduct`/`FIELD_ORDER` in `scripts/admin/products.mjs`, the drawer in `public/admin/js/drawer.js`, `scripts/render/`, and `tests/unit/catalogue.test.mjs` if it needs a rule.
- Known: `npm audit` reports XSS advisories in Astro 5 (fixed only in Astro 7). They are in features this site does not use (`define:vars`, spread props, view transitions, JSX/MDX); upgrade Astro if the site is ever deployed.
- Old Decap editor kept at `/admin/decap.html` (`config.yml`, `decap.css`, needs `npx decap-server`).
