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
      else if (e.name.endsWith(".html") && (rel !== "produk/" || ["index.html", "ac.html", "kulkas.html", "freezer.html", "mesin-cuci.html", "tv-dan-audio.html", "elektronik-rumah.html"].includes(e.name))) pages.push(`/${rel}${e.name}`);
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

test("phone: search pill, bottom bar with Beranda + Kategori, Kategori opens the category sheet", { skip }, async () => {
  await open("/index.html", 390);
  const r = await page.eval(`(() => {
    const nav = document.getElementById('mnav'), wa = document.querySelector('.wa-sticky');
    return {
      grid: getComputedStyle(document.getElementById('hcat')).display,
      toggle: !!document.querySelector('.menu-toggle'),
      ph: document.getElementById('hsInput').placeholder,
      btn: getComputedStyle(document.getElementById('hsBtn')).display,
      tabs: [...nav.querySelectorAll('.mnav-tab')].map((t) => t.textContent.trim()),
      home: nav.querySelector('.mnav-tab.on')?.textContent.trim(),
      navBottom: nav.getBoundingClientRect().bottom, navTop: nav.getBoundingClientRect().top, vh: innerHeight,
      waBottom: wa.getBoundingClientRect().bottom,
    };
  })()`);
  assert.equal(r.grid, "none", "desktop category button hidden");
  assert.ok(!r.toggle, "no ☰ button");
  assert.equal(r.ph, "Cari produk di 23 Electronic");
  assert.equal(r.btn, "none", "no Cari button on phones");
  assert.deepEqual(r.tabs, ["Beranda", "Kategori"]);
  assert.equal(r.home, "Beranda", "Beranda marked on the home page");
  assert.ok(Math.abs(r.navBottom - r.vh) < 1, "bar sits at the bottom");
  assert.ok(r.waBottom <= r.navTop, "Chat Admin button stays above the bar");
  const hdr = await page.eval("({ call: getComputedStyle(document.querySelector('.header-call')).display, wa: getComputedStyle(document.querySelector('.header-actions .nav-cta')).display, sticky: getComputedStyle(document.querySelector('.wa-sticky')).backgroundColor, cta: getComputedStyle(document.querySelector('.btn-wa, .hero .btn')).backgroundColor })");
  assert.equal(hdr.call, "none", "no call button in the phone header");
  assert.equal(hdr.wa, "none", "no WhatsApp button in the phone header (the floating one covers it)");
  assert.equal(hdr.sticky, "rgb(21, 128, 61)", "floating WhatsApp button is green");
  assert.notEqual(hdr.cta, hdr.sticky, "other WhatsApp buttons stay orange");
  await page.eval("document.getElementById('mnavCat').click()");
  await sleep(300);
  const sheet = await page.eval(`(() => { const s = document.getElementById('msheet'); return { open: s.classList.contains('open'), vis: getComputedStyle(s).visibility, exp: document.getElementById('mnavCat').getAttribute('aria-expanded'), links: [...s.querySelectorAll('a')].map((a) => a.textContent.trim()) }; })()`);
  assert.ok(sheet.open && sheet.vis === "visible", "sheet open");
  assert.equal(sheet.exp, "true");
  // EC-style: category rail on the left, every category as a section on the right
  await page.waitFor("document.querySelectorAll('.msp-tile img').length >= 6 || null");
  // tile photos load lazily: only the ones near the top of the pane are expected to be loaded already
  const nearTop = "[...document.querySelectorAll('.msp-tile img')].filter((i) => i.getBoundingClientRect().top < innerHeight * 2)";
  await page.waitFor(`${nearTop}.every((i) => i.complete) || null`);
  const cat = await page.eval(`(() => ({
    rail: [...document.querySelectorAll('.msr-i')].map((b) => b.textContent.trim()),
    on: document.querySelector('.msr-i.on').textContent.trim(),
    heads: [...document.querySelectorAll('.msp-h h3')].map((h) => h.textContent.trim()),
    links: [...document.querySelectorAll('#msheet a')].map((a) => a.textContent.trim()),
    photos: ${nearTop}.map((i) => [i.naturalWidth, getComputedStyle(i).objectFit]),
    railW: document.getElementById('msr').getBoundingClientRect().width,
  }))()`);
  assert.deepEqual(cat.rail, ["AC", "Kulkas", "Freezer", "Mesin Cuci", "TV & Audio", "Elektronik Rumah", "Lainnya"]);
  assert.equal(cat.on, "AC");
  assert.deepEqual(cat.heads, ["AC", "Kulkas", "Freezer", "Mesin Cuci", "TV & Audio", "Elektronik Rumah", "Lainnya"]);
  assert.ok(cat.railW > 70 && cat.railW < 100, `rail ${cat.railW}px`);
  assert.ok(cat.photos.every(([w, fit]) => w > 0 && fit === "contain"), "sub-category tiles show whole product photos");
  for (const want of ["AC Standard", "AC Inverter", "Kalkulator PK", "1 PK", "Daikin", "Kulkas 2 Pintu", "Chest Freezer 1 Pintu", "2 Tabung (Twin Tube)", "Smart TV", "43 inch", "Dispenser Galon Bawah", "Air Purifier", "Kompor Gas", "Lihat semua", "Semua Produk", "Jasa Service", "Lokasi Toko"]) assert.ok(cat.links.includes(want), `${want} in ${JSON.stringify(cat.links)}`);
  assert.ok(!cat.links.includes("Inverter"), "groups get readable names");
  // tapping a rail item scrolls its section into view and marks it
  await page.eval("document.querySelector('.msr-i[data-sec=\"ms-freezer\"]').click()");
  await sleep(900);
  const jump = await page.eval("(() => { const p = document.getElementById('msp').getBoundingClientRect(), s = document.getElementById('ms-freezer').getBoundingClientRect(); return { d: s.top - p.top, on: document.querySelector('.msr-i.on').textContent.trim() }; })()");
  assert.ok(Math.abs(jump.d) < 20, `Freezer section at the top of the pane (${jump.d}px)`);
  assert.equal(jump.on, "Freezer");
  // scrolling the pane moves the mark
  await page.eval("(() => { const p = document.getElementById('msp'); p.scrollTop = p.scrollHeight; p.dispatchEvent(new Event('scroll')); })()");
  await sleep(200);
  assert.equal(await page.eval("document.querySelector('.msr-i.on').textContent.trim()"), "Lainnya");
  await page.eval("document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))");
  assert.equal(await page.eval("document.getElementById('msheet').classList.contains('open')"), false, "Escape closes it");
  // desktop: no bottom bar, the longer search hint
  await open("/index.html", 1280);
  assert.equal(await page.eval("getComputedStyle(document.getElementById('mnav')).display"), "none");
  assert.match(await page.eval("document.getElementById('hsInput').placeholder"), /AC, Kulkas/);
  // product pages on a phone keep their own bottom bar instead
  await open("/produk/ac-midea-msft-05crn8.html", 390);
  assert.equal(await page.eval("getComputedStyle(document.getElementById('mnav')).display"), "none");
  assert.deepEqual(page.errors, []);
});

test("empty search box: popular searches (categories without data) and Produk pilihan photo cards", { skip }, async () => {
  const panel = `(() => { const b = document.querySelector('.hs-results'), r = b.getBoundingClientRect(); return {
    shown: !b.hidden && b.classList.contains('hs-sugg'), top: r.top, bottom: r.bottom, vh: innerHeight,
    header: document.querySelector('.header').getBoundingClientRect().bottom,
    mnavTop: document.getElementById('mnav').getBoundingClientRect().top,
    chips: [...b.querySelectorAll('.hs-chip')].map((a) => a.textContent),
    picks: [...b.querySelectorAll('.hs-pick')].map((a) => ({ t: a.querySelector('.hs-pick-t').textContent, href: a.getAttribute('href'), img: a.querySelector('img').naturalWidth, fit: getComputedStyle(a.querySelector('img')).objectFit, w: a.getBoundingClientRect().width })),
    wa: getComputedStyle(document.querySelector('.wa-sticky')).display,
  }; })()`;
  await open("/index.html", 390);
  await page.eval("(() => { const i = document.getElementById('hsInput'); i.focus(); i.click(); })()");
  await page.waitFor("document.querySelectorAll('.hs-pick').length || null");
  await page.waitFor("[...document.querySelectorAll('.hs-pick img')].every((i) => i.complete) || null");
  let r = await page.eval(panel);
  assert.ok(r.shown, "panel opens on focus");
  const popular = await page.eval("fetch('/assets/search-popular.json').then((x) => x.json())");
  if (!popular.length) assert.deepEqual(r.chips, ["AC", "Kulkas", "Freezer", "Mesin Cuci", "TV & Audio", "Elektronik Rumah"], "no search data yet: the categories");
  else assert.deepEqual(r.chips.slice(0, popular.length), popular.slice(0, 8));
  assert.ok(r.picks.length >= 4 && r.picks.length % 2 === 0, `${r.picks.length} picks, full rows`);
  assert.ok(r.picks.every((p) => p.img > 0 && p.fit === "contain" && /^\/produk\/.+\.html$/.test(p.href)), "real photos, whole photo shown");
  assert.ok(r.picks.every((p) => p.w > 150), "2 big cards per row on a phone");
  assert.ok(Math.abs(r.top - r.header) < 2 && Math.abs(r.bottom - r.mnavTop) < 2, "fills the screen between header and bottom bar");
  assert.equal(r.wa, "none", "Chat Admin bubble hidden while the panel is open");
  // typing switches to results; clearing brings the panel back; X closes it
  await page.eval("(() => { const i = document.getElementById('hsInput'); i.value = 'daikin'; i.dispatchEvent(new Event('input')); })()");
  await page.waitFor("document.querySelectorAll('.hs-results .hs-item').length || null");
  assert.equal(await page.eval("document.querySelector('.hs-results').classList.contains('hs-sugg')"), false);
  // a typed search is counted when a result is opened
  await page.eval("window.__beacons = []; navigator.sendBeacon = (u, b) => { window.__beacons.push(JSON.parse(b)); return true; }; document.addEventListener('click', (e) => e.preventDefault(), { capture: true, once: true }); document.querySelector('.hs-results .hs-item').click()");
  assert.deepEqual(await page.eval("window.__beacons.map((b) => [b.type, b.label])"), [["search", "daikin"]]);
  await page.eval("(() => { const i = document.getElementById('hsInput'); i.focus(); i.value = ''; i.dispatchEvent(new Event('input')); })()");
  await page.waitFor("document.querySelector('.hs-results.hs-sugg:not([hidden])') ? 1 : null");
  await page.eval("document.querySelector('.hs-close').click()");
  assert.equal(await page.eval("document.querySelector('.hs-results').hidden"), true, "X closes it");
  assert.notEqual(await page.eval("getComputedStyle(document.querySelector('.wa-sticky')).display"), "none", "Chat Admin back");
  // desktop: a dropdown under the search box with 3 cards per row
  await open("/index.html", 1280);
  await page.eval("(() => { const i = document.getElementById('hsInput'); i.focus(); i.click(); })()");
  await page.waitFor("document.querySelectorAll('.hs-pick').length || null");
  r = await page.eval(panel);
  assert.ok(r.shown && r.bottom < r.vh, "dropdown fits the window");
  assert.equal(await page.eval("getComputedStyle(document.querySelector('.hs-picks')).gridTemplateColumns.split(' ').length"), 3);
  await page.eval("document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' })); document.getElementById('hsInput').dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))");
  assert.equal(await page.eval("document.querySelector('.hs-results').hidden"), true, "Escape closes it");
  assert.deepEqual(page.errors, []);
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

test("phone back button: not on Beranda; goes back inside the site, else up to the breadcrumb parent", { skip }, async () => {
  await open("/index.html", 390);
  assert.equal(await page.eval("!!document.getElementById('hback')"), false, "no back button on Beranda");
  await open("/produk/ac.html", 390);
  const b = await page.eval("(() => { const r = document.getElementById('hback').getBoundingClientRect(), l = document.querySelector('.logo').getBoundingClientRect(); return { w: r.width, left: r.right <= l.left, h: document.querySelector('.header').getBoundingClientRect().height }; })()");
  assert.ok(b.w >= 40 && b.left, "left of the logo, big enough to tap");
  assert.equal(b.h, 116, "header height unchanged");
  await page.eval("document.getElementById('hback').click()"); // opened directly: no history to go back to
  await page.waitFor("location.pathname === '/produk/index.html' || null");
  await open("/produk/kulkas.html", 390);
  await page.eval("document.querySelector('.flt-main a.card-title').click()");
  await page.waitFor("/^\\/produk\\/kulkas-.+\\.html$/.test(location.pathname) || null");
  await sleep(300);
  await page.eval("document.getElementById('hback').click()");
  await page.waitFor("location.pathname === '/produk/kulkas.html' || null");
  await open("/produk/ac.html", 1280);
  assert.equal(await page.eval("getComputedStyle(document.getElementById('hback')).display"), "none", "desktop has none");
  assert.deepEqual(page.errors, []);
});

test("phone header hides while scrolling down, comes back on scroll up; back gesture closes overlays first", { skip }, async () => {
  await open("/produk/ac.html", 390);
  const hdr = () => page.eval("Math.round(document.getElementById('header').getBoundingClientRect().bottom)");
  const scroll = async (y) => { await page.eval(`scrollTo(0, ${y})`); await sleep(400); };
  await scroll(800);
  assert.equal(await hdr(), 0, "hidden after scrolling down");
  await scroll(700);
  assert.equal(await hdr(), 116, "back after scrolling up");
  await scroll(1200);
  assert.equal(await hdr(), 0);
  // back gesture (history.back) closes the filter sheet, the Kategori sheet and the search panel, and stays on the page
  await scroll(600);
  const y = await page.eval("scrollY");
  const overlays = [
    ["document.getElementById('fltToggle').click()", "document.getElementById('flt').classList.contains('open')"],
    ["document.getElementById('mnavCat').click()", "document.getElementById('msheet').classList.contains('open')"],
    ["(() => { const i = document.getElementById('hsInput'); i.focus(); i.click(); })()", "!document.querySelector('.hs-results').hidden"],
  ];
  for (const [openIt, isOpen] of overlays) {
    await page.eval(openIt);
    await page.waitFor(`${isOpen} || null`);
    await page.eval("history.back()");
    await page.waitFor(`!(${isOpen}) || null`);
    assert.equal(await page.eval("location.pathname"), "/produk/ac.html", "still on the page");
    assert.equal(await page.eval("history.state && history.state.ov"), null, "no overlay entry left");
  }
  assert.equal(await page.eval("scrollY"), y, "page did not jump");
  // closing with the page's own buttons removes the entry too
  await page.eval("document.getElementById('fltToggle').click()");
  await page.eval("document.getElementById('fltX').click()");
  await page.waitFor("(history.state && history.state.ov) ? null : 1");
  assert.deepEqual(page.errors, []);
});

test("touch screen: tapping a size chip shows its price and keeps it; links and WhatsApp follow; second tap opens", { skip }, async () => {
  await page.send("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 5 });
  try {
    await open("/produk/ac.html", 390);
    const tapAt = async (x, y) => {
      await page.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y }] });
      await page.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
      await sleep(500);
    };
    const sel = "[...document.querySelectorAll('.card[data-id]')].find((c) => [...c.querySelectorAll('.cv-chip')].some((x) => x.dataset.price.startsWith('Rp')))";
    await page.eval(`(${sel}).id = 'tcard'; document.getElementById('tcard').scrollIntoView({ block: 'center', behavior: 'instant' })`);
    await sleep(300);
    const st = () => page.eval(`(() => { const c = document.getElementById('tcard'), h = c.querySelector('.cv-hint'); return {
      price: c.querySelector('.price').textContent, hint: h ? (h.hidden ? 'hidden' : h.textContent) : 'none', on: [...c.querySelectorAll('.cv-chip.on')].map((x) => x.textContent),
      title: c.querySelector('a.card-title').getAttribute('href'), wa: decodeURIComponent(c.querySelector('.wa-link').href.split('text=')[1] || ''), label: c.querySelector('.wa-link .cw-l').textContent, path: location.pathname }; })()`);
    const before = await st();
    assert.match(before.price, / - /, "a range before picking");
    assert.equal(before.hint, "Ketuk ukuran untuk harga", "tells touch users to tap a size");
    const chip = await page.eval("(() => { const x = [...document.querySelectorAll('#tcard .cv-chip')].find((x) => x.dataset.price.startsWith('Rp')), b = x.getBoundingClientRect(); return { x: b.x + b.width / 2, y: b.y + b.height / 2, label: x.textContent, price: x.dataset.price, href: x.href, ask: x.dataset.ask }; })()");
    await tapAt(chip.x, chip.y);
    let r = await st();
    assert.equal(r.path, "/produk/ac.html", "first tap stays on the page");
    assert.equal(r.price, chip.price);
    assert.deepEqual(r.on, [chip.label]);
    assert.equal(r.hint, "hidden");
    assert.equal(r.title, chip.href, "card opens the picked size");
    assert.match(r.wa, new RegExp(`ukuran ${chip.label.replace(/[/]/g, "\\/")}`), "WhatsApp message names the size");
    // The button follows the size: ready = Order (an order with the price), otherwise ask first.
    assert.equal(r.label, chip.ask === "1" ? "Tanya stok & harga" : "Order");
    if (chip.ask !== "1") assert.ok(r.wa.includes("saya mau order") && r.wa.endsWith(`harga ${chip.price}.`), r.wa);
    await tapAt(5, chip.y + 200); // tap the page margin
    assert.equal((await st()).price, chip.price, "tapping elsewhere keeps the picked price");
    await tapAt(chip.x, chip.y);
    await page.waitFor(`location.href === ${JSON.stringify(chip.href)} || null`);
    assert.deepEqual(page.errors, []);
  } finally {
    await page.send("Emulation.setTouchEmulationEnabled", { enabled: false });
  }
});

test("phone filter bar: sticks to the top while a filter is on, shows removable chips of the active filters", { skip }, async () => {
  await open("/produk/ac.html", 390);
  const bar = () => page.eval(`(() => { const b = document.getElementById('fltBar'); return { pos: getComputedStyle(b).position, top: Math.round(b.getBoundingClientRect().top),
    hdr: Math.round(document.getElementById('header').getBoundingClientRect().bottom), chips: [...document.querySelectorAll('.flt-chip')].map((c) => c.textContent), w: document.documentElement.scrollWidth }; })()`);
  assert.equal((await bar()).pos, "static", "not sticky without a filter");
  await page.eval("document.getElementById('fltToggle').click()");
  await page.eval("document.querySelector('#flt input[data-k=tipe][value=Standard]').click(); document.querySelectorAll('#flt input[data-k=pk]')[0].click(); document.querySelectorAll('#flt input[data-k=pk]')[2].click()");
  await page.eval("document.getElementById('fltApply').click()");
  await sleep(500);
  let r = await bar();
  assert.equal(r.pos, "sticky");
  assert.deepEqual(r.chips, ["Standard", "1/2 PK", "1 PK"], "active filters as chips, without the counts");
  assert.equal(r.w, 390, "a long chip row scrolls inside the bar, not the page");
  await page.eval("scrollTo(0, scrollY + 900)"); await sleep(500);
  r = await bar();
  assert.ok(r.hdr <= 0 && r.top === 0, `header hidden: bar at the very top (${r.top})`);
  await page.eval("scrollTo(0, scrollY - 200)"); await sleep(500);
  r = await bar();
  assert.ok(r.hdr === 116 && r.top === 116, `header back: bar right under it (${r.top})`);
  await page.eval("document.querySelector('.flt-chip').click()"); await sleep(200);
  r = await bar();
  assert.deepEqual(r.chips, ["1/2 PK", "1 PK"], "× removes that filter");
  assert.equal(await page.eval("document.querySelector('#flt input[data-k=tipe][value=Standard]').checked"), false);
  await page.eval("document.querySelectorAll('.flt-chip').forEach((c) => c.click())"); await sleep(100);
  await page.eval("document.querySelectorAll('.flt-chip').forEach((c) => c.click())"); await sleep(200);
  assert.equal((await bar()).pos, "static", "no filter: not sticky any more");
  await open("/produk/ac.html", 1280);
  await page.eval("document.querySelector('#flt input[data-k=pk]').click()");
  assert.equal(await page.eval("getComputedStyle(document.getElementById('fltActive')).display"), "none", "desktop keeps the sidebar only");
  assert.deepEqual(page.errors, []);
});

test("home: FAQ opens and closes with a smooth slide, 5 brands from the catalogue, no store description", { skip }, async () => {
  await open("/index.html", 1280);
  const home = await page.eval(`({ brands: [...document.querySelectorAll('.brand-row a')].map((a) => [a.textContent, a.getAttribute('href')]), store: document.querySelector('.store p') ? document.querySelector('.store p').textContent : '' })`);
  assert.equal(home.brands.length, 5);
  assert.ok(home.brands.every(([n, h]) => h === `cari.html?q=${encodeURIComponent(n)}`), "each brand opens its search");
  assert.equal(home.store, "", "no description under the store photo");
  await page.eval("document.querySelector('.faq-item').scrollIntoView({ block: 'center', behavior: 'instant' })");
  const h = () => page.eval("Math.round(document.querySelector('.faq-item').getBoundingClientRect().height)");
  const closed = await h();
  await page.eval("document.querySelector('.faq-item summary').click()");
  await sleep(60);
  const mid = await h();
  await sleep(500);
  const opened = await h();
  assert.ok(opened > closed + 20, `opens (${closed} -> ${opened})`);
  assert.ok(mid > closed && mid < opened, `in between while animating (${mid})`);
  assert.equal(await page.eval("document.querySelector('.faq-item').open"), true);
  await page.eval("document.querySelector('.faq-item summary').click()");
  await sleep(60);
  assert.equal(await page.eval("document.querySelector('.faq-item').open"), true, "stays open while sliding shut");
  await sleep(500);
  assert.equal(await h(), closed);
  assert.equal(await page.eval("document.querySelector('.faq-item').open"), false);
  // turning around mid-way ends open
  await page.eval("document.querySelector('.faq-item summary').click()"); await sleep(80);
  await page.eval("document.querySelector('.faq-item summary').click()"); await sleep(80);
  await page.eval("document.querySelector('.faq-item summary').click()"); await sleep(600);
  assert.equal(await h(), opened, "a click mid-animation turns it around");
  assert.deepEqual(page.errors, []);
});

test("phone filter: a sheet slides up from the bottom with chips, live count, Reset and Lihat N produk", { skip }, async () => {
  for (const cat of ["ac", "kulkas", "freezer", "mesin-cuci", "tv-dan-audio", "elektronik-rumah"]) {
    await open(`/produk/${cat}.html`, 390);
    const st = () => page.eval(`(() => { const f = document.getElementById('flt'), r = f.getBoundingClientRect(); return {
      open: f.classList.contains('open'), vis: getComputedStyle(f).visibility, top: r.top, bottom: r.bottom, h: r.height, vh: innerHeight,
      bg: !document.getElementById('fltBg').hidden, n: +document.getElementById('fltN').textContent,
      shown: new Set([...document.querySelectorAll('.flt-main .card')].filter((c) => c.style.display !== 'none').map((c) => c.dataset.id)).size,
      badge: document.getElementById('fltBadge').hidden ? '' : document.getElementById('fltBadge').textContent,
      chip: getComputedStyle(document.querySelector('#flt .flt-o span')).borderRadius,
      lock: getComputedStyle(document.documentElement).overflow,
    }; })()`);
    let r = await st();
    assert.equal(r.vis, "hidden", `${cat}: closed at first`);
    const all = r.n;
    await page.eval("document.getElementById('fltToggle').click()");
    await sleep(450);
    r = await st();
    assert.ok(r.open && r.vis === "visible" && r.bg, `${cat}: opens with a backdrop`);
    assert.ok(Math.abs(r.bottom - r.vh) < 1 && r.h <= r.vh * 0.87, `${cat}: sheet sits at the bottom (${r.top}-${r.bottom})`);
    assert.equal(r.chip, "10px", "options are chips");
    assert.equal(r.lock, "hidden", "page behind does not scroll");
    await page.eval("document.querySelector('#flt .flt-o span').click()"); // tapping the chip ticks it
    await sleep(150);
    r = await st();
    assert.ok(r.n > 0 && r.n < all && r.n === r.shown, `${cat}: live count ${r.n} of ${all}, ${r.shown} cards`);
    assert.equal(r.badge, "1");
    assert.ok(r.open, "stays open while choosing");
    await page.eval("document.getElementById('fltApply').click()");
    await sleep(450);
    r = await st();
    assert.ok(!r.open && !r.bg && r.vis === "hidden", `${cat}: Lihat N produk closes it`);
    assert.ok(await page.eval("document.querySelector('.flt-main').getBoundingClientRect().top < innerHeight"), "results in view");
    await page.eval("document.getElementById('fltToggle').click()");
    await sleep(100);
    await page.eval("document.getElementById('fltReset2').click()");
    r = await st();
    assert.equal(r.n, all, "Reset shows everything again");
    await page.eval("document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))");
    assert.equal((await st()).open, false, "Escape closes it");
    assert.deepEqual(page.errors, []);
  }
  // wide screens keep the sidebar
  await open("/produk/ac.html", 1280);
  assert.equal(await page.eval("getComputedStyle(document.getElementById('flt')).position"), "sticky");
  assert.equal(await page.eval("getComputedStyle(document.getElementById('fltToggle')).display"), "none");
});

test("loading skeletons: header keeps its height, photo frames stop shimmering once loaded, search shows skeleton cards", { skip }, async () => {
  for (const width of [1280, 390]) {
    await open("/produk/ac.html", width);
    // Empty #header (before partials.js fills it) is as tall as the real header, so the page does not jump.
    const h = await page.eval("(() => { const h = document.getElementById('header'); const kids = [...h.childNodes]; const real = h.offsetHeight; h.replaceChildren(); const empty = h.offsetHeight; h.append(...kids); return { real, empty }; })()");
    assert.equal(h.empty, h.real, `width ${width}`);
  }
  await page.eval("window.scrollTo(0, document.body.scrollHeight)");
  const left = await page.waitFor("(() => { const all = [...document.querySelectorAll('.card-img.has-photo')].slice(0, 6); return all.length && all.every((b) => b.classList.contains('ph-done')) ? all.length : null; })()", 8000);
  assert.ok(left > 0);
  assert.equal(await page.eval("getComputedStyle(document.querySelector('.card-img.has-photo img')).opacity"), "1");
  // Search page: skeleton cards are in the HTML and are replaced by results.
  const html = await (await fetch(`${site.url}/cari.html`)).text();
  assert.match(html, /class="card sk-card"/);
  await open(`/cari.html?q=${encodeURIComponent("ac 1 pk")}`);
  await page.waitFor("document.querySelectorAll('#sOut .card:not(.sk-card)').length || null", 5000);
  assert.equal(await page.eval("document.querySelectorAll('#sOut .sk-card').length"), 0);
  assert.equal(await page.eval("document.getElementById('sOut').hasAttribute('aria-busy')"), false);
  assert.deepEqual(page.errors, []);
});

test("first visit stays light: no variant photos before a card is touched, no Google Fonts", { skip }, async () => {
  const urls = [];
  page.on("Network.requestWillBeSent", (e) => urls.push(e.request.url));
  await page.send("Network.setCacheDisabled", { cacheDisabled: true });
  try {
    await open("/produk/ac.html", 390);
    await sleep(800);
    const r = await page.eval("({ shown: [...document.querySelectorAll('.card-img img')].map((i) => i.getAttribute('src')), variants: [...document.querySelectorAll('.cv-chip[data-photo]')].map((c) => c.dataset.photo) })");
    const early = urls.filter((u) => u.includes("/assets/uploads/")).map((u) => new URL(u).pathname);
    const notShown = r.variants.filter((v) => !r.shown.includes(v));
    assert.ok(notShown.length > 10, "page has variant photos");
    assert.deepEqual(early.filter((u) => notShown.includes(u)), [], "variant photos are not fetched up front");
    assert.deepEqual(urls.filter((u) => /fonts\.(googleapis|gstatic)\.com/.test(u)), [], "font is hosted with the site");
    assert.ok(urls.some((u) => u.endsWith("/assets/fonts/inter-latin.woff2")));
    assert.equal(await page.eval("document.fonts.check('600 16px Inter')"), true, "Inter is in use");
    // Hovering a series card fetches its variant photos (for the flicker-free swap).
    const card = await page.eval("(() => { const c = [...document.querySelectorAll('.card[data-id]')].find((x) => x.querySelectorAll('.cv-chip[data-photo]').length > 1); c.scrollIntoView({ block: 'center' }); return [...c.querySelectorAll('.cv-chip[data-photo]')].map((x) => x.dataset.photo); })()");
    await page.size(1280);
    const at = await page.eval("(() => { const c = [...document.querySelectorAll('.card[data-id]')].find((x) => x.querySelectorAll('.cv-chip[data-photo]').length > 1); c.scrollIntoView({ block: 'center' }); const r = c.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + 40 }; })()");
    await page.mouse(5, 5);
    await page.mouse(at.x, at.y);
    await sleep(500);
    const after = urls.map((u) => { try { return new URL(u).pathname; } catch { return u; } });
    assert.ok(card.every((p) => after.includes(p)), "hovered card preloads its variants");
  } finally {
    page.on("Network.requestWillBeSent", () => {});
    await page.send("Network.setCacheDisabled", { cacheDisabled: false });
  }
});

test("home hero: store photo fills the right half on desktop, phones get the small copy", { skip }, async () => {
  await open("/index.html", 1280);
  await page.waitFor("document.querySelector('.bm-photo').complete || null");
  const d = await page.eval("(() => { const b = document.querySelector('.banner-main').getBoundingClientRect(), p = document.querySelector('.bm-photo').getBoundingClientRect(); return { right: Math.round(b.right - p.right), top: Math.round(p.top - b.top), h: Math.round(p.height - b.height), src: document.querySelector('.bm-photo').currentSrc }; })()");
  assert.deepEqual([d.right, d.top, d.h], [0, 0, 0], "photo is the right column, full height");
  assert.match(d.src, /store-front-wide\.webp$/);
  await open("/index.html", 390);
  await page.waitFor("document.querySelector('.bm-photo').complete || null");
  assert.match(await page.eval("document.querySelector('.bm-photo').currentSrc"), /store-front-wide-640\.webp$/);
});

test("PK calculator: result follows the inputs live, other PK sizes, bill, shop ACs, WhatsApp text", { skip }, async () => {
  await open("/kalkulator-pk.html");
  const state = () => page.eval(`({
    pk: document.getElementById('sPk').textContent,
    status: document.getElementById('sStatus').className,
    msg: document.getElementById('ladderMsg').textContent,
    rec: document.querySelector('.pkc-rung.rec b').textContent,
    bill: document.querySelectorAll('#pkcBill .pkc-bcol').length,
    title: document.getElementById('rProdPk').textContent,
    wa: decodeURIComponent(document.getElementById('rWa').href),
    va: !document.getElementById('vaWarn').hidden,
  })`);
  const slide = (id, v) => page.eval(`(() => { const r = document.getElementById(${JSON.stringify(id)}); r.value = ${v}; r.dispatchEvent(new Event('input', { bubbles: true })); })()`);
  // Panasonic formula: 4 x 3 x 3 x 5 x 35 + 2 x 600 = 7.500 BTU/jam -> 1 PK
  let s = await state();
  assert.equal(s.pk, "1 PK");
  assert.equal(s.bill, 2, "standard and inverter bill");
  await page.waitFor("document.querySelectorAll('#rGrid .card').length > 0 || null", 8000);
  // 5 x 4 m -> 10.500 + 1.200 = 11.700 -> 1,5 PK; hot roof +20% of 10.500 -> 13.800 -> 2 PK
  await slide("rP", 5); await slide("rL", 4);
  assert.equal((await state()).pk, "1,5 PK");
  assert.equal(await page.eval("document.getElementById('nP').value"), "5", "number box follows the slider");
  await page.eval("document.querySelector('[data-key=roof] button[data-name=panas]').click()");
  s = await state();
  assert.equal(s.pk, "2 PK");
  assert.equal(s.rec, "2 PK");
  assert.match(s.wa, /atap panas.*Hasilnya 2 PK/);
  // Trying a smaller AC shows the shortfall, its shop ACs and a warning colour; the recommendation stays.
  await page.eval("document.querySelector('.pkc-rung[data-i=\"2\"]').click()");
  s = await state();
  assert.equal(s.pk, "2 PK");
  assert.match(s.status, /\blow\b/);
  assert.match(s.msg, /AC 1 PK kurang ±4\.080 BTU\/jam/);
  assert.match(s.wa, /tapi saya lihat 1 PK/);
  await page.waitFor("document.getElementById('rProdPk').textContent.includes('1 PK') || null", 8000);
  // 900 VA is too small for a 1 PK standard AC (±790 W)
  await page.eval("const v = document.getElementById('sVa'); v.value = '900'; v.dispatchEvent(new Event('change'))");
  assert.ok((await state()).va, "VA warning shown");
  // Changing the room goes back to the recommendation.
  await page.eval("document.querySelector('[data-key=sun] button[data-name=sore]').click()");
  s = await state();
  assert.match(s.status, /\bok\b/);
  assert.equal(s.pk, "2 PK", "afternoon sun adds 20% of 10.500: 15.900 BTU/jam is still 2 PK");
  assert.match(s.wa, /kena matahari sore/);
  assert.deepEqual(page.errors, []);
});

test("PK calculator: a room too big for one AC gets several units", { skip }, async () => {
  await open("/kalkulator-pk.html");
  const slide = (id, v) => page.eval(`(() => { const r = document.getElementById(${JSON.stringify(id)}); r.value = ${v}; r.dispatchEvent(new Event('input', { bubbles: true })); })()`);
  const state = () => page.eval(`({
    pk: document.getElementById('sPk').textContent,
    status: document.getElementById('sStatus').textContent,
    multi: !document.getElementById('pkcMulti').hidden,
    opts: [...document.querySelectorAll('#multiOpts b')].map((b) => b.textContent),
    units: document.querySelectorAll('#pkcPlan .pac').length,
    bill: document.getElementById('billPk').textContent,
    wa: decodeURIComponent(document.getElementById('rWa').href),
  })`);
  // Kantor 7 x 6 x 3: 7*6*3*6*35 + 2*600 = 27.660 -> one 3 PK, with 2-unit alternatives offered
  await page.eval("document.querySelector('[data-key=room] button[data-name^=Kantor]').click()");
  await slide("rP", 7); await slide("rL", 6);
  let s = await state();
  assert.equal(s.pk, "3 PK");
  assert.ok(s.multi, "alternatives offered above 2,5 PK");
  assert.deepEqual(s.opts, ["2 × 2 PK", "2 × 2,5 PK", "3 × 1,5 PK"]);
  // Restoran 10 x 8 x 3: 10*8*3*7*35 + 1.200 = 60.000 -> two 3 PK units (fewest units first)
  await page.eval("document.querySelector('[data-key=room] button[data-name^=Restoran]').click()");
  await slide("rP", 10); await slide("rL", 8);
  s = await state();
  assert.equal(s.pk, "2 × 3 PK");
  assert.equal(s.status, "2 unit AC");
  assert.equal(s.units, 2, "two AC units on the plan");
  assert.match(s.wa, /Hasilnya 2 unit AC 3 PK/);
  // Trying three 2,5 PK units
  await page.eval("[...document.querySelectorAll('#multiOpts button')].find((b) => b.textContent.startsWith('3 × 2,5')).click()");
  s = await state();
  assert.equal(s.pk, "2 × 3 PK", "the recommendation stays");
  assert.equal(s.status, "Dicoba: 3 × 2,5 PK");
  assert.equal(s.units, 3);
  assert.equal(s.bill, "3 AC 2,5 PK");
  assert.match(s.wa, /tapi saya lihat 3 unit AC 2,5 PK/);
  await page.waitFor("document.getElementById('rProdPk').textContent.includes('2,5 PK') || null", 8000);
  // Huge hall: more than 8 units of 3 PK -> survey
  await slide("rP", 15); await slide("rL", 15); await slide("rT", 6);
  s = await state();
  assert.equal(s.pk, "Perlu survey");
  assert.match(s.wa, /perlu survey/);
  assert.deepEqual(page.errors, []);
});

test("product page photo on a phone: whole photo (not cut off), as wide as the screen allows", { skip }, async () => {
  await open("/produk/ac-midea-msft-05crn8.html", 390);
  await page.waitFor("document.querySelector('.pd-main.ph-done') || null", 8000);
  const r = await page.eval(`(() => {
    const f = document.querySelector('.pd-main'), i = f.querySelector('img');
    const a = f.getBoundingClientRect(), b = i.getBoundingClientRect();
    // the drawn picture inside the img box (object-fit: contain)
    const s = Math.min(b.width / i.naturalWidth, b.height / i.naturalHeight);
    return { fw: a.width, fh: a.height, pw: i.naturalWidth * s, ph: i.naturalHeight * s };
  })()`);
  assert.ok(r.ph <= r.fh + 1 && r.pw <= r.fw + 1, `photo ${Math.round(r.pw)}x${Math.round(r.ph)} cut off by its ${Math.round(r.fw)}x${Math.round(r.fh)} frame`);
  assert.ok(r.pw >= r.fw - 4, `photo ${Math.round(r.pw)} px wide in a ${Math.round(r.fw)} px frame: should fill the width`);
});

test("bottom CTA: 'belum menemukan?' on product pages, service booking on service pages, WhatsApp text prefilled", { skip }, async () => {
  const cta = `(() => { const s = document.querySelector('.cta-strip'), a = s.querySelector('a.btn-wa'); return { h: s.querySelector('h2').textContent, btn: a.textContent.trim(), text: decodeURIComponent(new URL(a.href).searchParams.get('text') || '') }; })()`;
  await open("/produk/ac.html", 390);
  let r = await page.eval(cta);
  assert.match(r.h, /Belum Menemukan/);
  assert.match(r.text, /belum ketemu di website/);
  await open("/jasa-service/index.html", 390);
  r = await page.eval(cta);
  assert.match(r.h, /Service AC/);
  assert.match(r.text, /booking service AC/);
  assert.deepEqual(page.errors, []);
});

test("search result cards show a discount like the category page: struck-through normal price and a Hemat badge", { skip }, async (t) => {
  await open("/cari.html", 1280);
  const x = await page.eval("fetch('/assets/search-index.json').then((r) => r.json()).then((all) => all.find((x) => x.o && !x.s) || null)");
  if (!x) return t.skip("no discounted product in the catalogue right now");
  await open(`/cari.html?q=${encodeURIComponent(x.m || x.t)}`, 1280);
  await page.waitFor("document.querySelector('#sOut .card') || null");
  const r = await page.eval(`(() => { const c = [...document.querySelectorAll('#sOut .card')].find((c) => c.querySelector('.card-title').getAttribute('href') === ${JSON.stringify(x.u)}); if (!c) return null; const s = c.querySelector('s.price-old'); return { old: s && !s.hidden ? s.textContent : '', deco: s ? getComputedStyle(s).textDecorationLine : '', price: c.querySelector('.price').textContent, badge: (c.querySelector('.card-badge') || {}).textContent || '' }; })()`);
  assert.ok(r, "the discounted product is in the results");
  assert.equal(r.old, x.o);
  assert.match(r.deco, /line-through/);
  assert.equal(r.price, x.p);
  assert.match(r.badge, /^Hemat Rp /);
  assert.deepEqual(page.errors, []);
});

test("Jasa Pasang AC: package price by PK and standard/inverter, extra meters, 3 PK asks the admin, product page shows its install price", { skip }, async () => {
  await open("/pasang-ac.html?produk=" + encodeURIComponent("AC Contoh 1 PK Inverter"), 1280);
  const st = `(() => ({ total: document.getElementById('sumTotal').textContent, pk: document.getElementById('iPk').value, type: document.querySelector('#iType .on').dataset.v, lines: [...document.querySelectorAll('#sumList li')].map((l) => l.textContent), pipes: [...document.querySelectorAll('#iPipe .ins-pipe')].filter((b) => !b.hidden).map((b) => b.dataset.v), wa: decodeURIComponent(new URL(document.getElementById('insWa').href).searchParams.get('text') || '') }))()`;
  const plus = (n) => page.eval(`(() => { for (let i = 0; i < ${n}; i++) document.querySelector('#qLen button[data-d="1"]').click(); })()`);
  const setPk = (v) => page.eval(`(() => { const s = document.getElementById('iPk'); s.value = ${JSON.stringify(v)}; s.dispatchEvent(new Event('change', { bubbles: true })); })()`);
  // Coming from a product page: size and type are read from the AC's name.
  let r = await page.eval(st);
  assert.equal(r.pk, "1 PK");
  assert.equal(r.type, "Inverter");
  assert.equal(r.total, "Rp 550.000");
  await plus(2);
  r = await page.eval(st);
  assert.equal(r.total, "Rp 900.000", "550.000 + 2 m x 175.000");
  assert.match(r.wa, /Inverter/);
  assert.match(r.wa, /Rp 900\.000/);
  // 2 PK standard: 850.000 + 2 m x 175.000; the 0,6 mm pipe is already standard, so only the thicker one is offered.
  await setPk("2 PK");
  await page.eval(`document.querySelector('#iType [data-v="Standard"]').click()`);
  r = await page.eval(st);
  assert.equal(r.total, "Rp 1.200.000");
  assert.deepEqual(r.pipes, ["std", "0,76"]);
  // A thicker pipe has no fixed price: the estimate stays, marked as not complete.
  await page.eval(`document.querySelector('#iPipe [data-v="0,76"]').click()`);
  r = await page.eval(st);
  assert.equal(r.total, "Rp 1.200.000");
  assert.ok(r.lines.some((l) => /0,76 mm.*Hubungi kami/.test(l)), r.lines.join(" | "));
  assert.equal(await page.eval(`document.getElementById('sumPart').hidden`), false);
  await setPk("3 PK");
  r = await page.eval(st);
  assert.equal(r.total, "Dikonfirmasi admin");
  assert.deepEqual(page.errors, []);
  // Product page: the install box carries the price for that AC.
  // A 1/2-1 PK inverter AC; in a series, its page opens on that size (#id).
  const u = await page.eval(`fetch('/assets/search-index.json').then((r) => r.json()).then((all) => {
    const pk = (s) => { const m = String(s).replace(',', '.').match(/(\\d+)\\s*\\/\\s*(\\d+)|(\\d+(?:\\.\\d+)?)/); return m ? (m[3] ? parseFloat(m[3]) : m[1] / m[2]) : 99; };
    const x = all.find((x) => x.c === 'ac' && /Inverter$/.test(x.t) && x.v.some((n) => n <= 1));
    return x ? x.u + (x.s ? '#' + x.s.find((m) => pk(m.v) <= 1).id : '') : null;
  })`);
  assert.ok(u, "a 1/2-1 PK inverter AC in the catalogue");
  await open(u, 1280);
  assert.equal(await page.eval(`document.getElementById('pdInstallPrice').textContent`), "+ Rp 550.000");
  assert.match(await page.eval(`decodeURIComponent(new URL(document.getElementById('pdWa').href).searchParams.get('text'))`), /jasa pasang \(Rp 550\.000\)/);
  assert.deepEqual(page.errors, []);
});

test("search cards: a sold-out size stays as a grey chip that does nothing when clicked or hovered", { skip }, async () => {
  await open("/cari.html", 1280);
  await page.waitFor("window.__searchCard || null");
  const r = await page.eval(`(() => {
    const x = { t: 'Kulkas A', u: '/produk/a.html', m: '', c: 'kulkas', g: [], i: '', v: [], p: 'Rp 3.500.000', s: [
      { v: 'Merah', l: '', p: 'Rp 3.000.000', o: '', id: 'a-1', mo: 'A-RED', ph: '', so: 1 },
      { v: 'Biru', l: '', p: 'Rp 3.500.000', o: '', id: 'a-2', mo: 'A-BLUE', ph: '' } ] };
    const box = document.createElement('div'); box.className = 'grid-4'; box.innerHTML = window.__searchCard(x).html || window.__searchCard(x);
    document.body.appendChild(box); window.__wireChips(box);
    const off = box.querySelector('.cv-chip.off'), price = box.querySelector('.price');
    off.dispatchEvent(new MouseEvent('mouseenter')); off.click();
    const cs = getComputedStyle(off);
    return { tag: off.tagName, text: off.textContent, title: off.title, price: price.textContent, cursor: cs.cursor, other: box.querySelectorAll('a.cv-chip').length };
  })()`);
  assert.equal(r.tag, "SPAN");
  assert.equal(r.text, "Merah");
  assert.match(r.title, /stok habis/);
  assert.equal(r.price, "Rp 3.500.000", "hovering the sold-out chip does not swap the price");
  assert.equal(r.cursor, "not-allowed");
  assert.equal(r.other, 1);
  assert.deepEqual(page.errors, []);
});
