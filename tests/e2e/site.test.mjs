// The built site (dist/) in a real headless browser: pages load without errors, nav menus, search,
// filters, product pages. Run `npm run build` first (npm run check does import + build + tests).
import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readdirSync } from "node:fs";
import path from "node:path";
import { browserPath, launch, sleep } from "../helpers/browser.mjs";
import { repoRoot } from "../helpers/admin-server.mjs";
import { serveDir } from "../helpers/static-server.mjs";

const dist = path.join(repoRoot, "dist");
const skip = !existsSync(path.join(dist, "index.html")) ? "dist/ missing: run npm run build" : !browserPath() ? "no Edge/Chrome found (set BROWSER)" : false;

let site, page;
before(async () => {
  if (skip) return;
  // TEST_SITE_URL=http://localhost:4321 runs the same checks against a running dev server instead of dist/.
  site = process.env.TEST_SITE_URL ? { url: process.env.TEST_SITE_URL.replace(/\/$/, ""), close: async () => {} } : await serveDir(dist);
  page = await launch();
  // Never send test traffic to a real admin/analytics server on :8082.
  await page.send("Network.enable");
  await page.send("Network.setBlockedURLs", { urls: ["*:8082/*"] });
});
after(async () => { await page?.close(); await site?.close(); });

const open = async (p, width = 1280) => { page.errors.length = 0; await page.size(width); await page.goto(site.url + p); };

test("every non-product page and every category page loads without script errors", { skip }, async () => {
  const pages = [];
  const walk = (d, rel = "") => {
    for (const e of readdirSync(d, { withFileTypes: true })) {
      if (e.isDirectory() && !["admin", "assets", "_astro"].includes(e.name)) walk(path.join(d, e.name), `${rel}${e.name}/`);
      else if (e.name.endsWith(".html") && (rel !== "produk/" || ["index.html", "ac.html", "kulkas.html", "freezer.html", "mesin-cuci.html", "tv-dan-elektronik-rumah.html"].includes(e.name))) pages.push(`/${rel}${e.name}`);
    }
  };
  walk(dist);
  assert.ok(pages.length > 20, `found ${pages.length} pages`);
  const bad = [];
  for (const p of pages) {
    await open(p);
    const ok = await page.eval("!!document.querySelector('.site-header, header') && !!document.getElementById('hsInput')");
    if (!ok) bad.push(`${p}: header missing`);
    if (page.errors.length) bad.push(`${p}: ${page.errors.join(" | ")}`);
  }
  assert.deepEqual(bad, []);
});

test("a sample of product pages: price, WhatsApp button, no errors", { skip }, async () => {
  const files = readdirSync(path.join(dist, "produk")).filter((f) => /^(ac|kulkas|freezer|mesin-cuci|tv|showcase)-/.test(f));
  const sample = files.filter((_, i) => i % Math.ceil(files.length / 12) === 0);
  for (const f of sample) {
    await open(`/produk/${f}`);
    await page.waitFor("document.querySelector('#pdWa') || null", 4000); // series members redirect to the series page first
    const r = await page.eval("({ price: !!document.querySelector('#pdPrice .pd-price'), wa: document.getElementById('pdWa').href })");
    assert.ok(r.price, `${f}: price block`);
    assert.match(r.wa, /wa\.me\/628111523239/, `${f}: WhatsApp link`);
    assert.deepEqual(page.errors, [], f);
  }
});

test("series page: picking a variant updates the page and the URL", { skip }, async () => {
  await open("/produk/daikin-alpha-inverter-ftkh.html");
  const btns = await page.eval("[...document.querySelectorAll('.pd-vbtn')].map((b) => b.dataset.id)");
  assert.ok(btns.length >= 2);
  const before = await page.eval("document.getElementById('pdWa').dataset.msg");
  await page.eval(`document.querySelector('.pd-vbtn[data-id="${btns[1]}"]').click()`);
  await sleep(200);
  const r = await page.eval("({ hash: location.hash, on: document.querySelector('.pd-vbtn.on').dataset.id, msg: document.getElementById('pdWa').dataset.msg })");
  assert.equal(r.on, btns[1]);
  assert.equal(r.hash, `#${btns[1]}`);
  assert.notEqual(r.msg, before, "WhatsApp message follows the chosen variant");
});

test("desktop: no sub-nav bar; the category panel opens on hover, stays while moving in, closes after a delay", { skip }, async () => {
  await open("/produk/ac.html");
  assert.equal(await page.eval("getComputedStyle(document.getElementById('mainSubnav')).display"), "none");
  const b = await page.center("#hcatBtn");
  await page.mouse(b.x, b.y);
  await sleep(150);
  assert.ok(await page.eval("document.getElementById('hcat').classList.contains('open')"));
  const p = await page.eval("(() => { const r = document.getElementById('hcatPanel').getBoundingClientRect(); return { x: r.x + 60, y: r.y + 60 }; })()");
  await page.mouse(b.x, b.y + 30);
  await page.mouse(p.x, p.y);
  await sleep(500);
  assert.ok(await page.eval("document.getElementById('hcat').classList.contains('open')"), "still open inside the panel");
  await page.mouse(5, 700);
  await sleep(150);
  assert.ok(await page.eval("document.getElementById('hcat').classList.contains('open')"), "close is delayed");
  await sleep(500);
  assert.ok(!(await page.eval("document.getElementById('hcat').classList.contains('open')")), "closed after the delay");
});

test("category panel links all lead to results", { skip }, async () => {
  await open("/index.html");
  const links = await page.eval("[...document.querySelectorAll('#hcatPanel .hcat-cols a')].map((a) => a.getAttribute('href')).filter((h) => h.includes('cari.html'))");
  assert.ok(links.length >= 10);
  for (const href of links) {
    await page.goto(new URL(href, `${site.url}/index.html`).href);
    const n = await page.waitFor("document.querySelectorAll('#sOut .card').length || null", 5000).catch(() => 0);
    assert.ok(n > 0, `${href}: no results`);
  }
});

test("AC and Kulkas menus: sub-categories only, no PK sizes as sub-categories", { skip }, async () => {
  await open("/index.html");
  await page.waitFor("document.getElementById('ddAc').classList.contains('ready')");
  const ac = await page.eval("[...document.querySelectorAll('#ddAcPanel .dd-l1 > li.dd-has > .dd-sub > li.dd-has > a')].map((a) => a.firstChild.textContent.trim())");
  assert.ok(ac.length >= 2, JSON.stringify(ac));
  assert.ok(ac.every((g) => !/PK$/i.test(g)), JSON.stringify(ac));
  await page.waitFor("document.getElementById('ddKulkas').classList.contains('ready')");
  const kul = await page.eval("[...document.querySelectorAll('#ddKulkasPanel .dd-l1 > li.dd-has > a')].map((a) => a.firstChild.textContent.trim())");
  assert.deepEqual(kul.filter((x) => /Kulkas 1 Pintu|Showcase/.test(x)).length, 2, JSON.stringify(kul));
  const brands = await page.eval("[...document.querySelectorAll('#ddKulkasPanel .dd-sub a')].map((a) => a.firstChild.textContent.trim())");
  assert.ok(brands.includes("Sharp") && brands.includes("AQUA"), JSON.stringify(brands));
  assert.ok(!brands.includes("Kulkas") && !brands.includes("Showcase"), "brand list uses the brand, not the type word");
});

test("phone: grid button hidden, ☰ opens the full menu", { skip }, async () => {
  await open("/index.html", 390);
  assert.equal(await page.eval("getComputedStyle(document.getElementById('hcat')).display"), "none");
  assert.equal(await page.eval("getComputedStyle(document.getElementById('mainSubnav')).display"), "none");
  await page.eval("document.querySelector('.menu-toggle').click()");
  const links = await page.eval("[...document.querySelectorAll('#mainSubnav a')].filter((a) => a.offsetParent).map((a) => a.textContent.trim())");
  for (const want of ["Beranda", "Semua Produk", "Freezer", "Jasa Service", "Lokasi Toko"]) assert.ok(links.some((l) => l.includes(want)), `${want} in ${JSON.stringify(links)}`);
});

test("header search: suggestions, and the results page", { skip }, async () => {
  await open("/index.html");
  await page.eval("(() => { const i = document.getElementById('hsInput'); i.focus(); i.value = 'daikin'; i.dispatchEvent(new Event('input')); })()");
  const n = await page.waitFor("document.querySelectorAll('.hs-results .hs-item').length || null");
  assert.ok(n > 0);
  await page.eval("(() => { const i = document.getElementById('hsInput'); i.value = '<img src=x onerror=window.__x=1>'; i.dispatchEvent(new Event('input')); })()");
  await sleep(300);
  assert.equal(await page.eval("window.__x || 0"), 0, "typed HTML is not run");
  await page.goto(`${site.url}/cari.html?q=${encodeURIComponent("kulkas")}&g=${encodeURIComponent("Kulkas 1 Pintu")}`);
  const k = await page.waitFor("document.querySelectorAll('#sOut .card').length || null");
  assert.ok(k >= 6);
});

test("kulkas page: litre filter narrows the cards", { skip }, async () => {
  await open("/produk/kulkas.html");
  const all = await page.eval("[...document.querySelectorAll('.flt-main .card')].filter((c) => c.offsetParent).length");
  await page.eval("document.querySelector('#flt input[data-k=lt]').click()");
  await sleep(150);
  const some = await page.eval("[...document.querySelectorAll('.flt-main .card')].filter((c) => c.offsetParent).length");
  assert.ok(some > 0 && some < all, `${some} of ${all}`);
});
