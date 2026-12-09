// Bulk import: rows parsed from Excel/CSV in the browser become product files.
import { existsSync } from "node:fs";
import path from "node:path";
import { fail } from "./http.mjs";
import { uploadDirs } from "./paths.mjs";
import { PHOTO_RE, cleanProduct, cleanSpecs, listProducts, parsePrice, productFile, slugify, writeProduct } from "./products.mjs";
import { BUILTIN_CATS, addTaxonomy, readTaxonomy } from "./taxonomy.mjs";

const IMPORT_COLS = {
  title: ["title", "name", "product", "product name", "model", "nama", "nama produk"],
  category: ["category", "kategori"],
  group: ["sub-category", "subcategory", "sub category", "sub-categories", "subcategories", "group", "type", "jenis", "sub-kategori"],
  description: ["description", "desc", "deskripsi"],
  specs: ["specs", "specifications", "spesifikasi", "spec"],
  stock: ["stock", "qty", "quantity", "stok"],
  price: ["price", "harga", "price (rp)", "harga (rp)"],
  cost: ["cost", "modal", "harga modal", "cost (rp)", "modal (rp)"],
  discount: ["discount", "diskon", "discount (rp)", "diskon (rp)"],
  photo: ["photo", "photos", "image", "picture", "foto", "gambar"],
  alt: ["alt", "alt text", "photo alt text"],
  wa_message: ["wa_message", "whatsapp message", "wa message", "message", "pesan whatsapp"],
  published: ["published", "visible", "show", "tampil"],
  featured: ["featured", "unggulan", "produk unggulan"],
  check_first: ["check_first", "cek gudang", "cek gudang dulu", "check first"],
  series: ["series", "seri"],
  variant: ["variant", "varian", "pilihan", "pk", "option"],
  model: ["model", "kode model", "tipe model", "sku", "sub heading", "subheading"],
};
const CAT_ALIASES = {
  ac: "ac", kulkas: "kulkas", fridge: "kulkas", refrigerator: "kulkas",
  "mesin cuci": "mesin-cuci", "mesin-cuci": "mesin-cuci", "washing machine": "mesin-cuci", washer: "mesin-cuci",
  freezer: "freezer", "chest freezer": "freezer", "freezer box": "freezer",
  tv: "tv", television: "tv", "tv & electronics": "tv", "tv & elektronik": "tv", "tv and electronics": "tv",
};
function pickCols(raw) {
  const norm = {};
  for (const [k, v] of Object.entries(raw ?? {})) norm[String(k).trim().toLowerCase()] = v;
  const out = {};
  for (const [field, names] of Object.entries(IMPORT_COLS)) {
    const hit = names.find((n) => norm[n] !== undefined && String(norm[n]).trim() !== "");
    out[field] = hit ? String(norm[hit]).trim() : "";
  }
  return out;
}
function resolveCategory(text, tax, existing) {
  const key = text.trim().toLowerCase();
  if (CAT_ALIASES[key]) return { v: CAT_ALIASES[key] };
  const v = slugify(text);
  if (!v) throw new Error("Invalid category");
  if (BUILTIN_CATS.includes(v)) return { v };
  const known = tax.categories.find((c) => c.v === v || c.l.toLowerCase() === key);
  if (known) return { v: known.v };
  if (existing.some((p) => p.category === v)) return { v };
  return { v, l: text.trim(), isNew: true };
}
export function importProducts({ rows, mode, dryRun }) {
  if (!Array.isArray(rows) || !rows.length) throw fail(400, "No rows to import");
  if (rows.length > 1000) throw fail(400, "Maximum 1000 rows per import");
  const tax = readTaxonomy();
  const existing = listProducts();
  const results = [], newCats = new Map(), newGroups = new Set(), seen = new Set();
  rows.forEach((raw, i) => {
    const row = i + 2; // row 1 is the header in the spreadsheet
    const r = pickCols(raw);
    const title = r.title;
    try {
      if (!title) throw new Error("Missing name");
      if (!r.category) throw new Error("Missing category");
      const cat = resolveCategory(r.category, tax, existing);
      const key = `${cat.v}|${title.toLowerCase()}|${(r.model || r.variant).toLowerCase()}`;
      if (seen.has(key)) throw new Error("Duplicate of an earlier row in this file");
      seen.add(key);
      const warnings = [];
      let stock;
      if (r.stock !== "") {
        stock = Number(r.stock);
        if (!Number.isFinite(stock) || stock < 0) throw new Error("Stock must be a number");
      }
      // photo cell: one file name, or several separated by commas (first = main photo)
      const photos = [];
      for (let name of r.photo.split(",").map((x) => x.trim()).filter(Boolean)) {
        name = name.startsWith("/") ? name : `/assets/uploads/${name}`;
        // Photos are stored as WebP now, so an old sheet's "foto.png" means "foto.webp".
        const webp = name.replace(/\.(png|jpe?g)$/i, ".webp");
        if (webp !== name && !existsSync(path.join(uploadDirs[0], path.basename(name))) && existsSync(path.join(uploadDirs[0], path.basename(webp)))) name = webp;
        if (!PHOTO_RE.test(name) || !existsSync(path.join(uploadDirs[0], path.basename(name)))) warnings.push(`Photo "${name.replace("/assets/uploads/", "")}" not found`);
        else photos.push(name);
      }
      // Same title + different model/variant (e.g. SJ-236MG-GR vs SJ-236MG-GB) are separate products of one series.
      const variantKey = (r.model || r.variant).toLowerCase();
      const sameTitle = existing.filter((p) => p.category === cat.v && String(p.title).trim().toLowerCase() === title.toLowerCase());
      const match = !variantKey ? sameTitle[0]
        : sameTitle.find((p) => [p.model, p.variant].some((x) => String(x ?? "").trim().toLowerCase() === variantKey))
          ?? sameTitle.find((p) => !String(p.model ?? "").trim() && !String(p.variant ?? "").trim());
      if (match && mode !== "update") { results.push({ row, title, status: "skipped", message: "Already exists" }); return; }
      const { id: matchId, ...base } = match ?? {};
      const next = { ...base, category: cat.v, title };
      const groups = [...new Set(r.group.split(/[;|\n]/).map((g) => g.trim()).filter(Boolean))];
      if (groups.length) next.group = groups;
      if (r.series) next.series = r.series;
      if (r.variant) next.variant = r.variant;
      if (r.model) next.model = r.model;
      if (r.description) next.description = r.description;
      if (r.specs) next.specs = cleanSpecs(r.specs);
      if (r.alt) next.alt = r.alt;
      if (r.wa_message) next.wa_message = r.wa_message;
      if (photos.length) { next.photos = photos; delete next.photo; }
      if (stock !== undefined) next.stock = stock;
      if (r.price !== "") next.price = parsePrice(r.price);
      if (r.cost !== "") next.cost = parsePrice(r.cost);
      if (r.discount !== "") next.discount = parsePrice(r.discount);
      if (r.check_first !== undefined && r.check_first !== "") next.check_first = ["yes", "y", "true", "1", "ya"].includes(r.check_first.toLowerCase());
      if (r.featured !== "") next.featured = ["yes", "y", "true", "1", "ya"].includes(r.featured.toLowerCase());
      if (r.published !== "") next.published = !["no", "n", "false", "0", "hidden", "hide", "tidak"].includes(r.published.toLowerCase());
      else if (!match) next.published = true;
      const clean = cleanProduct(next);
      if (!dryRun) {
        let id = matchId;
        if (!id) {
          const b = `${clean.category}-${slugify(title) || "product"}`;
          id = b;
          for (let n = 2; existsSync(productFile(id)); n++) id = `${b}-${n}`;
        }
        writeProduct(id, clean);
      }
      if (cat.isNew) newCats.set(cat.v, cat.l);
      clean.group.forEach((g) => newGroups.add(g));
      results.push({ row, title, status: match ? "updated" : "created", message: warnings.join("; ") });
    } catch (err) {
      results.push({ row, title, status: "error", message: err.message });
    }
  });
  if (!dryRun) {
    for (const [, l] of newCats) addTaxonomy("category", l);
    for (const g of newGroups) addTaxonomy("group", g);
  }
  const counts = { created: 0, updated: 0, skipped: 0, error: 0 };
  for (const r of results) counts[r.status]++;
  return { ok: true, dryRun: !!dryRun, counts, results };
}
