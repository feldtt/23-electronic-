// Checks the real product files in content/products/ for mistakes that break pages or filters.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { buildEntities, loadProducts, renderCategory } from "../../scripts/render-products.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const dir = path.join(root, "content", "products");
const files = readdirSync(dir).filter((f) => f.endsWith(".json"));
const raw = files.map((f) => ({ id: f.replace(/\.json$/, ""), text: readFileSync(path.join(dir, f), "utf8") }));
const BUILTIN = ["ac", "kulkas", "mesin-cuci", "tv", "freezer", "elektronik-rumah"];
// New categories whose page exists before the first products are added.
const MAY_BE_EMPTY = new Set(["elektronik-rumah"]);
const taxonomy = JSON.parse(readFileSync(path.join(root, "content", "taxonomy.json"), "utf8"));
const knownCats = new Set([...BUILTIN, ...taxonomy.categories.map((c) => c.v)]);

// Collects every problem first, so one run lists them all.
const check = (fn) => {
  const problems = [];
  for (const r of raw) {
    let p;
    try { p = JSON.parse(r.text); } catch (e) { problems.push(`${r.id}: not valid JSON (${e.message})`); continue; }
    for (const msg of fn(p, r)) problems.push(`${r.id}: ${msg}`);
  }
  assert.deepEqual(problems, []);
};

test("every product file is valid JSON with a title and a known category", () => check(function* (p) {
  if (!String(p.title ?? "").trim()) yield "no title";
  if (!knownCats.has(p.category)) yield `unknown category "${p.category}"`;
}));

test("file names are safe ids (they become the page URL)", () => check(function* (_, r) {
  if (!/^[a-z0-9][a-z0-9\-_.]*$/.test(r.id)) yield "file name has characters that do not belong in a URL";
}));

test("photos exist in mockup/toko-23/assets/uploads", () => check(function* (p) {
  for (const src of [].concat(p.photos ?? [], p.photo || [])) {
    if (!/^\/assets\/uploads\/[\w.\-]+$/.test(src)) yield `odd photo path ${src}`;
    else if (!existsSync(path.join(root, "mockup", "toko-23", src))) yield `missing photo ${src}`;
  }
  if (p.photos?.length && p.photo !== p.photos[0]) yield "photo is not the first of photos";
}));

test("price and stock are whole numbers (price 0 = ask, stock null = not tracked)", () => check(function* (p) {
  if (!Number.isInteger(p.price) || p.price < 0) yield `price ${p.price}`;
  if (p.stock !== null && p.stock !== undefined && (!Number.isInteger(p.stock) || p.stock < 0)) yield `stock ${p.stock}`;
}));

test("no PK size used as a sub-category (PK belongs in variant/specs)", () => check(function* (p) {
  for (const g of [].concat(p.group ?? [])) if (/\bPK$/i.test(String(g).trim())) yield `sub-category "${g}"`;
}));

test("line breaks are plain \\n (no stray \\r that piles up on every save)", () => check(function* (_, r) {
  if (r.text.includes("\\r")) yield "contains \\r";
}));

test("spec rows have a label and a value", () => check(function* (p) {
  for (const s of p.specs ?? []) if (!String(s.label ?? "").trim() || !String(s.value ?? "").trim()) yield `empty spec row ${JSON.stringify(s)}`;
}));

test("no two shown products share category + title + model", () => {
  const seen = new Map();
  const dups = [];
  for (const r of raw) {
    const p = JSON.parse(r.text);
    if (p.published === false) continue;
    const key = [p.category, p.title, p.model, p.variant].map((x) => String(x ?? "").trim().toLowerCase()).join("|");
    if (seen.has(key)) dups.push(`${seen.get(key)} = ${r.id}`); else seen.set(key, r.id);
  }
  assert.deepEqual(dups, []);
});

test("every series that is shown as one card has a variant label on each member", () => {
  const products = loadProducts(root);
  for (const e of buildEntities(products).filter((x) => x.series)) {
    for (const m of e.members) assert.ok(String(m.variant).trim(), `${m.id} in series "${e.series}" has no variant label`);
  }
});

test("each built-in category has products on the site", () => {
  const products = loadProducts(root).filter((p) => p.published !== false);
  for (const c of BUILTIN) if (!MAY_BE_EMPTY.has(c)) assert.ok(products.some((p) => p.category === c), `no products in ${c}`);
});

test('kulkas titles follow "Kulkas|Showcase <brand> <n> Pintu <gross>L" and match the sub-category', () => check(function* (p) {
  if (p.category !== "kulkas") return;
  const m = String(p.title).match(/^(Kulkas|Showcase) (\S+) (\d) Pintu (\d+)L$/);
  if (!m) { yield `title "${p.title}" is not "Kulkas <brand> <n> Pintu <liter>L"`; return; }
  const group = [].concat(p.group ?? []).find((g) => /\d Pintu$/.test(g)) || "";
  const want = `${m[1]} ${m[3]} Pintu`;
  if (group !== want) yield `title says "${want}" but sub-category is "${group}"`;
}));

test('AC titles follow "AC <brand> <PK> <Standard|Inverter>" and match the PK and sub-category', () => check(function* (p) {
  if (p.category !== "ac") return;
  const m = String(p.title).match(/^AC (\S+) (\d+(?:[,/]\d+)? PK) (Standard|Inverter)$/);
  if (!m) { yield `title "${p.title}" is not "AC <brand> <PK> <Standard|Inverter>"`; return; }
  if (m[2] !== String(p.variant ?? "").trim()) yield `title says ${m[2]} but variant is "${p.variant}"`;
  const type = [].concat(p.group ?? []).find((g) => ["Standard", "Inverter"].includes(g));
  if (type && type !== m[3]) yield `title says ${m[3]} but sub-category is ${type}`;
}));

test("pricing rule: price = cost + Rp 600.000, discount at most Rp 300.000 and only with a price", () => check(function* (p) {
  const cost = p.cost ?? 0, discount = p.discount ?? 0;
  if (!Number.isInteger(cost) || cost < 0) yield `cost ${cost}`;
  if (!Number.isInteger(discount) || discount < 0 || discount > 300000) yield `discount ${discount} (max 300000)`;
  if (cost > 0 && p.price !== cost + 600000) yield `price ${p.price} is not cost ${cost} + 600000`;
  if (discount > 0 && !(p.price > discount)) yield `discount ${discount} without a price above it`;
}));

test("product photos are WebP (run npm run photos:webp to convert PNG/JPG)", () => check(function* (p) {
  for (const src of [].concat(p.photos ?? [], p.photo || [])) if (!/\.webp$/.test(src)) yield `photo ${src} is not WebP`;
}));

test("no category page lists the same product twice (extra sub-categories are filter options only)", () => {
  const products = loadProducts(root);
  const problems = [];
  for (const c of knownCats) {
    const ids = [...renderCategory(products, c).matchAll(/class="card" data-id="([^"]+)"/g)].map((m) => m[1]);
    for (const id of new Set(ids.filter((x, i) => ids.indexOf(x) !== i))) problems.push(`${c}: ${id}`);
  }
  assert.deepEqual(problems, []);
});
