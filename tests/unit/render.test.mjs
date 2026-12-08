// Product rendering (scripts/render-products.mjs) with small made-up catalogues.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { buildEntities, buildSearchIndex, loadProducts, renderCategory, renderDetailPages } from "../../scripts/render-products.mjs";

const base = { category: "ac", group: ["Inverter"], series: "", variant: "", model: "", photo: "", photos: [], alt: "", description: "", specs: [], wa_message: "", order: 1, stock: null, price: 0, featured: false, published: true };
const P = (id, extra) => ({ ...base, id, title: id, ...extra });

// Writes products into a temp folder laid out like the repo and loads them the way the importer does.
function catalogue(list) {
  const root = mkdtempSync(path.join(tmpdir(), "t23-render-"));
  mkdirSync(path.join(root, "content", "products"), { recursive: true });
  mkdirSync(path.join(root, "mockup", "toko-23", "assets", "uploads"), { recursive: true });
  writeFileSync(path.join(root, "mockup", "toko-23", "assets", "uploads", "a.png"), "x");
  for (const { id, ...p } of list) writeFileSync(path.join(root, "content", "products", `${id}.json`), JSON.stringify(p));
  try { return loadProducts(root); } finally { rmSync(root, { recursive: true, force: true }); }
}

test("products with the same series and a variant become one entity; a lone one stays separate", () => {
  const products = catalogue([
    P("ac-x-05", { series: "X Series", variant: "1/2 PK", price: 3000000 }),
    P("ac-x-10", { series: "X Series", variant: "1 PK", price: 4000000 }),
    P("ac-y-05", { series: "Y Series", variant: "1/2 PK" }),
    P("ac-z", {}),
  ]);
  const ents = buildEntities(products);
  const series = ents.find((e) => e.series === "X Series");
  assert.equal(series.id, "x-series");
  assert.deepEqual(series.members.map((m) => m.id), ["ac-x-05", "ac-x-10"]);
  assert.ok(ents.some((e) => e.id === "ac-y-05"), "a series of one is not grouped");
  assert.equal(ents.length, 3);
});

test("hidden products and reserved ids are left out", () => {
  const ents = buildEntities(catalogue([P("ac-a", { published: false }), P("index", {}), P("ac-b", {})]));
  assert.deepEqual(ents.map((e) => e.id), ["ac-b"]);
});

test("a missing photo file falls back to no photo instead of a broken image", () => {
  const [p] = catalogue([P("ac-a", { photos: ["/assets/uploads/missing.png"] })]);
  assert.deepEqual(p.photos, []);
  const [q] = catalogue([P("ac-b", { photos: ["/assets/uploads/a.png"] })]);
  assert.deepEqual(q.photos, ["/assets/uploads/a.png"]);
});

test("product text is escaped in cards, detail pages and JSON-LD", () => {
  const evil = '<img src=x onerror=alert(1)>"{x}';
  const products = catalogue([P("ac-evil", { title: evil, model: evil, description: `${evil}\n</script><script>alert(2)</script>`, specs: [{ label: evil, value: evil }] })]);
  const listing = renderCategory(products, "ac");
  assert.ok(!listing.includes("<img src=x"), "card title escaped");
  const page = renderDetailPages(products).find((d) => d.id === "ac-evil").html;
  assert.ok(!page.includes("<img src=x"), "detail page escaped");
  assert.ok(!page.includes("<script>alert(2)"), "description cannot open a script");
  for (const [, body] of page.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)) {
    assert.ok(!body.includes("<"), "JSON-LD has no raw <");
    JSON.parse(body);
  }
  assert.ok(!/\{x\}/.test(page.replace(/<script[\s\S]*?<\/script>/g, "")), "braces escaped outside scripts (Astro would read them as code)");
});

test("price, sold-out and 'ask for price' texts", () => {
  const products = catalogue([P("ac-p", { price: 3450000, stock: 2 }), P("ac-q", { price: 0, stock: 0 })]);
  const pages = Object.fromEntries(renderDetailPages(products).map((d) => [d.id, d.html]));
  assert.match(pages["ac-p"], /Rp 3\.450\.000/);
  assert.match(pages["ac-q"], /Stok habis/);
  assert.match(pages["ac-q"], /Hubungi kami untuk harga|Cek harga via WA/);
});

test("discount: struck-through normal price, the lower price everywhere, and the cost never in the output", () => {
  const products = catalogue([
    P("ac-d", { cost: 3456789, price: 4056789, discount: 300000 }),
    P("ac-s-05", { series: "S", variant: "1/2 PK", cost: 2987654, price: 3587654, discount: 200000 }),
    P("ac-s-10", { series: "S", variant: "1 PK", cost: 3987654, price: 4587654 }),
  ]);
  const listing = renderCategory(products, "ac");
  const pages = renderDetailPages(products);
  const index = JSON.stringify(buildSearchIndex(products));
  const all = [listing, index, ...pages.map((d) => d.html)].join("\n");
  for (const cost of ["3456789", "3.456.789", "2987654", "2.987.654", "3987654", "3.987.654"]) assert.ok(!all.includes(cost), `cost ${cost} leaked`);
  assert.ok(products.every((p) => !("cost" in p)), "cost dropped when loading");
  // single product: card + page show old price struck and the price after discount
  assert.match(listing, /<s class="price-old">Rp 4\.056\.789<\/s>/);
  assert.match(listing, /Rp 3\.756\.789/);
  assert.match(listing, /Hemat Rp 300\.000/);
  const page = pages.find((d) => d.id === "ac-d").html;
  assert.match(page, /<s class="pd-price-old">Rp 4\.056\.789<\/s>/);
  assert.match(page, /Rp 3\.756\.789/);
  assert.match(page, /"price":"3756789"/, "JSON-LD offer uses the price after discount");
  // series: range from the discounted prices, the discounted chip carries its old price
  assert.match(listing, /Rp 3\.387\.654 - 4\.587\.654/);
  assert.match(listing, /data-price="Rp 3\.387\.654" data-old="Rp 3\.587\.654"/);
  assert.match(listing, /data-price="Rp 4\.587\.654" data-old=""/);
  assert.match(index, /Rp 3\.387\.654/);
  // search panel "Produk pilihan": the single product carries its normal price, a series does not
  const idx = buildSearchIndex(products);
  assert.equal(idx.find((x) => x.u === "/produk/ac-d.html").o, "Rp 4.056.789");
  assert.equal(idx.find((x) => x.s).o, undefined);
});

test("search index marks featured products for the search panel", () => {
  const idx = buildSearchIndex(catalogue([P("ac-f", { featured: true }), P("ac-g")]));
  assert.equal(idx.find((x) => x.u === "/produk/ac-f.html").f, 1);
  assert.equal(idx.find((x) => x.u === "/produk/ac-g.html").f, undefined);
});

test("series members get redirect pages to the series page", () => {
  const products = catalogue([P("ac-x-05", { series: "X", variant: "1/2 PK" }), P("ac-x-10", { series: "X", variant: "1 PK" })]);
  const pages = Object.fromEntries(renderDetailPages(products).map((d) => [d.id, d.html]));
  assert.ok(pages.x, "series page");
  assert.match(pages["ac-x-05"], /location\.replace\("x\.html#ac-x-05"\)/);
});

test("kulkas cards carry their litre band for the litre filter", () => {
  const products = catalogue([P("kulkas-a", { category: "kulkas", group: ["Kulkas 1 Pintu"], specs: [{ label: "Kapasitas", value: "145 Liter" }] })]);
  const html = renderCategory(products, "kulkas");
  assert.match(html, /data-lt="&lt; 200 L"/);
  assert.match(html, /Kapasitas \(Liter\)/);
});

test("a product with several sub-categories is listed once, under its first one; the others stay filter options", () => {
  const products = catalogue([
    P("kulkas-inv", { category: "kulkas", group: ["Kulkas 2 Pintu", "Inverter"] }),
    P("kulkas-sbs", { category: "kulkas", group: ["Side by Side", "Kulkas 2 Pintu"] }),
  ]);
  const html = renderCategory(products, "kulkas");
  assert.equal(html.match(/data-id="kulkas-inv"/g)?.length, 1, "inverter fridge shown once");
  assert.equal(html.match(/data-id="kulkas-sbs"/g)?.length, 1, "side by side fridge shown once");
  const heads = [...html.matchAll(/<h2[^>]*>([^<]*)<\/h2>/g)].map((m) => m[1]);
  assert.deepEqual(heads, ["Kulkas 2 Pintu", "Side by Side"]);
  assert.match(html, /Inverter \(1\)/, "Inverter is still a filter option");
});

test("search index keeps the normal price of discounted products, also per size of a series", () => {
  const products = catalogue([
    P("ac-y-05", { series: "Y", variant: "1/2 PK", price: 4000000, discount: 300000 }),
    P("ac-y-10", { series: "Y", variant: "1 PK", price: 5000000 }),
    P("ac-z", { price: 3000000, discount: 200000 }),
  ]);
  const idx = buildSearchIndex(products);
  const y = idx.find((x) => x.u === "/produk/y.html");
  assert.deepEqual(y.s.map((m) => [m.p, m.o]), [["Rp 3.700.000", "Rp 4.000.000"], ["Rp 5.000.000", ""]]);
  const z = idx.find((x) => x.u === "/produk/ac-z.html");
  assert.equal(z.o, "Rp 3.000.000");
  assert.equal(z.p, "Rp 2.800.000");
});

test("search index lists every entity with url, category and groups", () => {
  const products = catalogue([P("ac-a", { model: "M1" }), P("kulkas-b", { category: "kulkas", group: ["Kulkas 1 Pintu"] })]);
  const idx = buildSearchIndex(products);
  assert.equal(idx.length, 2);
  const k = idx.find((x) => x.c === "kulkas");
  assert.equal(k.u, "/produk/kulkas-b.html");
  assert.deepEqual(k.g, ["Kulkas 1 Pintu"]);
});

test("every category listing gets the filter, also a category added later", () => {
  const products = catalogue([P("kipas-a", { category: "kipas", group: ["Kipas Berdiri"] }), P("kipas-b", { category: "kipas", group: ["Kipas Dinding"] })]);
  const html = renderCategory(products, "kipas");
  assert.match(html, /id="flt"/);
  assert.match(html, /<div class="flt-t">Tipe<\/div>/);
  assert.match(html, /Kipas Berdiri \(1\)/);
  assert.match(html, /Lihat <span id="fltN">2<\/span> produk/);
});

test("brands block: at most 5, most products first, only brands in the catalogue, links to the search", async () => {
  const { renderBrands, topBrands, BRANDS_MAX } = await import("../../scripts/render/category.mjs");
  const mk = (brand, n, category = "ac") => Array.from({ length: n }, (_, i) => P(`${category}-${brand.toLowerCase()}-${i}`, { category, title: `AC ${brand} ${i} PK` }));
  const products = catalogue([...mk("Daikin", 4), ...mk("LG", 3), ...mk("AQUA", 2), ...mk("Gree", 2), ...mk("Sharp", 1), ...mk("Midea", 1), ...Array.from({ length: 5 }, (_, i) => P(`tv-x-${i}`, { category: "tv", title: `<b>X</b> TV ${i}` }))]);
  const all = topBrands(products);
  assert.equal(all.length, BRANDS_MAX);
  assert.equal(BRANDS_MAX, 5);
  assert.deepEqual(topBrands(products, "ac").map((b) => b.name), ["Daikin", "LG", "AQUA", "Gree", "Midea"], "most products first, ties by name, original spelling");
  const li = renderBrands(products, "all", "li");
  assert.ok(li.includes("&lt;b&gt;X&lt;/b&gt;") && !li.includes("<b>"), "brand text escaped");
  const chips = renderBrands(products, "ac", "chip");
  assert.match(chips, /<a href="\.\.\/cari\.html\?q=ac%20Daikin" class="brand-chip">Daikin<\/a>/);
  assert.equal((chips.match(/brand-chip/g) || []).length, 5);
});

test("the real home page and category pages list only brands from the catalogue", async () => {
  const { topBrands } = await import("../../scripts/render/category.mjs");
  const products = loadProducts(path.resolve("."));
  for (const c of ["all", "ac", "kulkas", "freezer", "mesin-cuci"]) {
    const list = topBrands(products, c);
    assert.ok(list.length > 0 && list.length <= 5, `${c}: ${list.length} brands`);
    for (const b of list) assert.ok(products.some((p) => (c === "all" || p.category === c) && p.title.toLowerCase().includes(b.name.toLowerCase())), `${b.name} is in the catalogue`);
  }
});
