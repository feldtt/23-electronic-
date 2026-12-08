// Jasa pasang AC prices (content/pasang-ac.json, owner 2026-12-08) and where they show up.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { expandProductMarkers, loadProducts, renderDetailPages } from "../../scripts/render-products.mjs";
import { loadPasang, pasangFor, renderPasangTable } from "../../scripts/render/pasang.mjs";
import { repoRoot } from "../helpers/admin-server.mjs";

const cfg = loadPasang(repoRoot);
const at = (pk, inverter) => { const r = pasangFor(cfg, pk, inverter); return r && [r.price, r.perMeter, r.pipe]; };

test("owner's install prices: package with 3 m pipe, extra per meter, by PK band and standard/inverter; 3 PK asks the admin", () => {
  assert.equal(cfg.included_m, 3);
  assert.deepEqual(at(0.5, false), [500000, 150000, "0,4 mm"]);
  assert.deepEqual(at(0.75, false), [500000, 150000, "0,4 mm"]);
  assert.deepEqual(at(1, false), [500000, 150000, "0,4 mm"]);
  assert.deepEqual(at(1, true), [550000, 175000, "0,4 mm"]);
  assert.deepEqual(at(1.5, false), [850000, 175000, "0,6 mm Artic"]);
  assert.deepEqual(at(2, true), [900000, 200000, "0,6 mm Artic"]);
  assert.deepEqual(at(2.5, true), [900000, 200000, "0,6 mm Artic"]);
  assert.equal(at(3, false), null);
  assert.equal(at(99, true), null);
});

test("price table lists every package and per-meter price, and 3 PK as Hubungi kami", () => {
  const html = renderPasangTable(cfg);
  for (const s of ["Rp 500.000", "Rp 550.000", "Rp 850.000", "Rp 900.000", "Rp 150.000", "Rp 175.000", "Rp 200.000", "3 PK", "Hubungi kami", "0,4 mm", "0,6 mm Artic", "3 m"]) assert.ok(html.includes(s), s);
  assert.equal(expandProductMarkers("<!--PASANG:table-->", [], cfg), html);
  const json = JSON.parse(expandProductMarkers("<!--PASANG:json-->", [], cfg));
  assert.equal(json.bands[0].price.inverter, 550000);
});

function catalogue(list) {
  const root = mkdtempSync(path.join(tmpdir(), "t23-pasang-"));
  mkdirSync(path.join(root, "content", "products"), { recursive: true });
  mkdirSync(path.join(root, "mockup", "toko-23", "assets", "uploads"), { recursive: true });
  const base = { category: "ac", group: ["Inverter"], series: "", variant: "", model: "", photo: "", photos: [], alt: "", description: "", specs: [], wa_message: "", order: 1, stock: null, price: 0, featured: false, published: true };
  for (const { id, ...p } of list) writeFileSync(path.join(root, "content", "products", `${id}.json`), JSON.stringify({ ...base, title: id, ...p }));
  try { return loadProducts(root); } finally { rmSync(root, { recursive: true, force: true }); }
}

test("AC product page shows the install price for its size and type; series sizes carry their own; other categories have no install box", () => {
  const products = catalogue([
    { id: "ac-a-10", title: "AC Alpha 1 PK Inverter", variant: "1 PK" },
    { id: "ac-b-05", title: "AC Beta 1/2 PK Standard", series: "B", variant: "1/2 PK" },
    { id: "ac-b-20", title: "AC Beta 2 PK Standard", series: "B", variant: "2 PK" },
    { id: "ac-c-30", title: "AC Gamma 3 PK Standard", variant: "3 PK" },
    { id: "kulkas-d", title: "Kulkas Delta 1 Pintu 100L", category: "kulkas", group: ["Kulkas 1 Pintu"] },
  ]);
  const pages = Object.fromEntries(renderDetailPages(products, cfg).map((x) => [x.id, x.html]));
  assert.match(pages["ac-a-10"], /id="pdInstallPrice"[^>]*>\+ Rp 550\.000</);
  assert.match(pages["ac-a-10"], /Rp 175\.000\/meter/);
  const series = pages[Object.keys(pages).find((k) => pages[k].includes('id="pdData"'))];
  const data = JSON.parse(series.match(/<script type="application\/json" id="pdData">([^<]*)<\/script>/)[1]);
  assert.deepEqual(Object.values(data).map((v) => v.install.price), ["+ Rp 500.000", "+ Rp 850.000"]);
  assert.match(pages["ac-c-30"], /id="pdInstallPrice"[^>]*><|dikonfirmasi admin/);
  assert.doesNotMatch(pages["ac-c-30"], /pdInstallPrice"[^>]*>\+ Rp/);
  assert.doesNotMatch(pages["kulkas-d"], /id="pdInstall/);
});
