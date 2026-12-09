// Product files (content/products/<id>.json): read, validate, write, bulk edits.
import { existsSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fail } from "./http.mjs";
import { productsDir } from "./paths.mjs";

export const FIELD_ORDER = ["category", "group", "series", "variant", "title", "model", "photo", "photos", "alt", "description", "specs", "wa_message", "order", "stock", "cost", "price", "discount", "check_first", "featured", "published"];
export const slugify = (s) => String(s).toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60);
export const groupList = (p) => [].concat(p.group ?? []).map((x) => String(x).trim()).filter(Boolean);
export const safeId = (id) => typeof id === "string" && /^[a-z0-9][a-z0-9\-_.]*$/i.test(id) && !id.includes("..");
// Line breaks are stored as "\n" only (Windows/Excel "\r\n" or a stray "\r" piled up on every save).
export const lines = (v) => String(v ?? "").replace(/\r+\n?/g, "\n").trim();
export const productFile = (id) => path.join(productsDir, `${id}.json`);
export const writeProduct = (id, p) => writeFileSync(productFile(id), JSON.stringify(p, null, 2) + "\n");

export function readProduct(file) {
  const id = file.replace(/\.json$/, "");
  return { id, ...JSON.parse(readFileSync(path.join(productsDir, file), "utf8")) };
}
export function listProducts() {
  return readdirSync(productsDir).filter((f) => f.endsWith(".json")).flatMap((f) => {
    try { return [readProduct(f)]; } catch { return []; }
  });
}
// Price in whole Rupiah; 0 = not set (card shows "Cek harga via WA"). Accepts "Rp 1.500.000" style text.
export function parsePrice(v) {
  if (typeof v === "number") return Number.isFinite(v) ? Math.max(0, Math.round(v)) : 0;
  const digits = String(v ?? "").replace(/[^\d]/g, "");
  return digits ? Math.min(Number(digits), 9_999_999_999) : 0;
}
// Stock: empty / null = not tracked (website shows nothing); 0 = sold out; n = available.
export function parseStock(v) {
  if (v === null || v === undefined || String(v).trim() === "") return null;
  const n = Number(v);
  return Number.isFinite(n) ? Math.max(0, Math.trunc(n)) : null;
}
// Pricing rule (owner, 2026-12): selling price = cost + Rp 600.000 profit; a discount may bring the profit down
// to Rp 300.000 at the least, so at most Rp 300.000 off. The cost stays in the product file and admin only
// (scripts/render/common.mjs drops it before anything is rendered).
export const PRICING = { markup: 600_000, maxDiscount: 300_000 };
const rp = (n) => `Rp ${String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ".")}`;
export function checkDiscount(discount, price) {
  if (discount > PRICING.maxDiscount) throw fail(400, `Discount can be at most ${rp(PRICING.maxDiscount)} (profit stays at least ${rp(PRICING.markup - PRICING.maxDiscount)})`);
  if (discount > 0 && !(price > discount)) throw fail(400, "A discount needs a price: fill in the cost first");
}
export const PHOTO_RE = /^\/assets\/uploads\/[\w.\-]+$/;
// Spec table rows: [{ label, value }]. Accepts that array, or text with one "Label: value" per line.
export function cleanSpecs(v) {
  const list = Array.isArray(v)
    ? v
    : typeof v === "string"
      ? v.split(/\r?\n/).map((line) => { const i = line.indexOf(":"); return i > 0 ? { label: line.slice(0, i), value: line.slice(i + 1) } : null; })
      : [];
  return list
    .filter(Boolean)
    .map((x) => ({ label: String(x.label ?? "").trim().slice(0, 80), value: String(x.value ?? "").trim().slice(0, 200) }))
    .filter((x) => x.label && x.value)
    .slice(0, 60);
}
export function cleanProduct(input) {
  // `photos` is the list (first = main photo); `photo` is kept equal to the first entry.
  const photos = [...new Set((Array.isArray(input.photos) ? input.photos : input.photo ? [input.photo] : []).map((x) => String(x).trim()).filter(Boolean))];
  const p = {
    category: String(input.category ?? ""),
    group: [...new Set([].concat(input.group ?? []).map((g) => String(g).trim().slice(0, 80)).filter(Boolean))].slice(0, 20),
    series: String(input.series ?? "").trim().slice(0, 120),
    variant: String(input.variant ?? "").trim().slice(0, 40),
    title: String(input.title ?? "").trim().slice(0, 200),
    model: String(input.model ?? "").trim().slice(0, 80),
    photo: photos[0] ?? "",
    photos,
    alt: String(input.alt ?? "").trim(),
    description: lines(input.description),
    specs: cleanSpecs(input.specs),
    wa_message: lines(input.wa_message),
    order: Number.isFinite(Number(input.order)) ? Math.trunc(Number(input.order)) : 1000,
    stock: parseStock(input.stock),
    cost: parsePrice(input.cost),
    price: parsePrice(input.price),
    discount: parsePrice(input.discount),
    // "Cek gudang dulu": stock/price not sure, so the website asks (Tanya stok & harga) instead of Order.
    check_first: input.check_first === true,
    featured: input.featured === true,
    published: input.published !== false,
  };
  // With a cost the price always follows it; without one (older products) the typed price stays.
  if (p.cost > 0) p.price = p.cost + PRICING.markup;
  checkDiscount(p.discount, p.price);
  p.category = slugify(p.category);
  if (!p.category) throw fail(400, "Invalid category");
  if (!p.title) throw fail(400, "Product name is required");
  if (p.photos.some((x) => !PHOTO_RE.test(x))) throw fail(400, "Invalid photo path");
  return Object.fromEntries(FIELD_ORDER.map((k) => [k, p[k]]));
}

// Apply fn to every product file; fn returns the changed product or null to leave it alone.
export function rewriteProducts(fn) {
  let n = 0;
  for (const f of readdirSync(productsDir).filter((x) => x.endsWith(".json"))) {
    let p; try { p = readProduct(f); } catch { continue; }
    const { id, ...rest } = p;
    const next = fn(rest);
    if (!next) continue;
    writeProduct(id, cleanProduct(next)); n++;
  }
  return n;
}
export function bulkProducts({ ids, action, value }) {
  if (!Array.isArray(ids) || !ids.length) throw fail(400, "Select products first");
  if (action === "discount") checkDiscount(parsePrice(value), Infinity);
  let n = 0, skipped = 0;
  for (const id of ids) {
    if (!safeId(id)) continue;
    const file = productFile(id);
    if (!existsSync(file)) continue;
    if (action === "delete") { rmSync(file); n++; continue; }
    const { id: _id, ...p } = readProduct(`${id}.json`);
    if (action === "publish") p.published = true;
    else if (action === "hide") p.published = false;
    else if (action === "category") p.category = value;
    else if (action === "stock") p.stock = value;
    else if (action === "checkFirst") p.check_first = value === true;
    else if (action === "price") p.price = value;
    else if (action === "discount") {
      // Products without a price yet are left alone (a discount needs a price).
      if (parsePrice(value) > 0 && !(cleanProduct(p).price > parsePrice(value))) { skipped++; continue; }
      p.discount = parsePrice(value);
    }
    else if (action === "addGroup") p.group = [...new Set([...groupList(p), String(value).trim()])];
    else if (action === "clearGroup") p.group = [];
    else if (action === "series") {
      p.series = String(value ?? "").trim().slice(0, 120);
      // The choice button needs a label: take the PK from the spec table when none is set yet.
      if (p.series && !String(p.variant ?? "").trim()) {
        const pk = (Array.isArray(p.specs) ? p.specs : []).find((s) => s.label === "Daya PK")?.value;
        if (pk) p.variant = `${String(pk).replace(/\s*PK$/i, "")} PK`;
      }
    }
    else if (action === "clearSeries") p.series = "";
    else if (action === "removeGroup") p.group = groupList(p).filter((x) => x.toLowerCase() !== String(value).toLowerCase());
    else throw fail(400, "Unknown action");
    writeProduct(id, cleanProduct(p)); n++;
  }
  return { ok: true, changed: n, skipped };
}
