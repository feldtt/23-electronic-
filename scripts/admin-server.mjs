// Local admin + analytics server for 23 Electronic. No dependencies.
//   node scripts/admin-server.mjs        (port 8082, override with ADMIN_PORT)
//
// Public (any device on the LAN, used by the website tracker):
//   POST /api/track              records a pageview / click event
// Admin login (loopback only, needs header "X-Admin: 1"; see scripts/admin-auth.mjs):
//   POST /api/login {username, password}  sets an HttpOnly session cookie
//   POST /api/logout             GET /api/session
// Admin (loopback only, "X-Admin: 1" and a logged-in session):
//   GET  /api/stats?days=7       aggregated traffic + WhatsApp numbers
//   GET/POST /api/products       list / create
//   PUT/DELETE /api/products/:id update / delete
//   POST /api/upload?name=x.jpg  raw image body -> uploads folder
//   POST /api/rebuild            runs scripts/import-mockup.mjs
import http from "node:http";
import { spawn } from "node:child_process";
import {
  appendFileSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync,
} from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createAuth } from "./admin-auth.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const PORT = Number(process.env.ADMIN_PORT) || 8082;
const productsDir = path.join(root, "content", "products");
const analyticsDir = path.join(root, "content", "analytics");
const taxonomyFile = path.join(root, "content", "taxonomy.json");
const eventsFile = path.join(analyticsDir, "events.jsonl");
const uploadDirs = [
  path.join(root, "mockup", "toko-23", "assets", "uploads"),
  path.join(root, "public", "assets", "uploads"),
];
mkdirSync(analyticsDir, { recursive: true });
mkdirSync(productsDir, { recursive: true });
const auth = createAuth(root);

const CATEGORIES = ["ac", "kulkas", "mesin-cuci", "tv", "freezer"];
const FIELD_ORDER = ["category", "group", "series", "variant", "title", "model", "photo", "photos", "alt", "description", "specs", "wa_message", "order", "stock", "price", "featured", "published"];
const EVENT_TYPES = new Set(["pageview", "click_whatsapp", "click_call", "click_maps"]);

// ---------- helpers ----------
const isLoopback = (addr = "") => ["127.0.0.1", "::1", "::ffff:127.0.0.1"].includes(addr);
const slugify = (s) => String(s).toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60);
const json = (res, code, body) => {
  res.writeHead(code, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" });
  res.end(JSON.stringify(body));
};
// Over the limit: stop keeping data and answer 413 (the rest of the upload is read and dropped).
const readBody = (req, limit) => new Promise((resolve, reject) => {
  const chunks = []; let size = 0; let over = false;
  req.on("data", (c) => {
    if (over) return;
    size += c.length;
    if (size > limit) { over = true; chunks.length = 0; reject(Object.assign(new Error("Payload too large"), { code: 413 })); return; }
    chunks.push(c);
  });
  req.on("end", () => resolve(Buffer.concat(chunks)));
  req.on("error", reject);
});

// The admin UI runs on this computer (http://localhost:4321/admin/). Only those origins may
// call the admin API from a browser, with cookies.
function localOrigin(origin) {
  try {
    const u = new URL(origin);
    return (u.protocol === "http:" || u.protocol === "https:") && ["localhost", "127.0.0.1", "[::1]"].includes(u.hostname);
  } catch { return false; }
}
function corsFor(req, res, isTrack) {
  const origin = req.headers.origin;
  if (isTrack) {
    res.setHeader("Access-Control-Allow-Origin", "*");
  } else if (origin && localOrigin(origin)) {
    res.setHeader("Access-Control-Allow-Origin", origin);
    res.setHeader("Access-Control-Allow-Credentials", "true");
    res.setHeader("Vary", "Origin");
  }
  res.setHeader("Access-Control-Allow-Methods", "GET,POST,PUT,DELETE,OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type, X-Admin");
}

// ---------- products ----------
function readProduct(file) {
  const id = file.replace(/\.json$/, "");
  return { id, ...JSON.parse(readFileSync(path.join(productsDir, file), "utf8")) };
}
function listProducts() {
  return readdirSync(productsDir).filter((f) => f.endsWith(".json")).flatMap((f) => {
    try { return [readProduct(f)]; } catch { return []; }
  });
}
// Price in whole Rupiah; 0 = not set (card shows "Cek harga via WA"). Accepts "Rp 1.500.000" style text.
function parsePrice(v) {
  if (typeof v === "number") return Number.isFinite(v) ? Math.max(0, Math.round(v)) : 0;
  const digits = String(v ?? "").replace(/[^\d]/g, "");
  return digits ? Math.min(Number(digits), 9_999_999_999) : 0;
}
// Stock: empty / null = not tracked (website shows nothing); 0 = sold out; n = available.
function parseStock(v) {
  if (v === null || v === undefined || String(v).trim() === "") return null;
  const n = Number(v);
  return Number.isFinite(n) ? Math.max(0, Math.trunc(n)) : null;
}
const PHOTO_RE = /^\/assets\/uploads\/[\w.\-]+$/;
// Spec table rows: [{ label, value }]. Accepts that array, or text with one "Label: value" per line.
function cleanSpecs(v) {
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
function cleanProduct(input) {
  // `photos` is the list (first = main photo); `photo` is kept equal to the first entry.
  const photos = [...new Set((Array.isArray(input.photos) ? input.photos : input.photo ? [input.photo] : []).map((x) => String(x).trim()).filter(Boolean))];
  const p = {
    category: String(input.category ?? ""),
    group: [...new Set([].concat(input.group ?? []).map((g) => String(g).trim()).filter(Boolean))],
    series: String(input.series ?? "").trim().slice(0, 120),
    variant: String(input.variant ?? "").trim().slice(0, 40),
    title: String(input.title ?? "").trim(),
    model: String(input.model ?? "").trim().slice(0, 80),
    photo: photos[0] ?? "",
    photos,
    alt: String(input.alt ?? "").trim(),
    description: String(input.description ?? "").trim(),
    specs: cleanSpecs(input.specs),
    wa_message: String(input.wa_message ?? "").trim(),
    order: Number.isFinite(Number(input.order)) ? Math.trunc(Number(input.order)) : 1000,
    stock: parseStock(input.stock),
    price: parsePrice(input.price),
    featured: input.featured === true,
    published: input.published !== false,
  };
  p.category = slugify(p.category);
  if (!p.category) throw Object.assign(new Error("Invalid category"), { code: 400 });
  if (!p.title) throw Object.assign(new Error("Product name is required"), { code: 400 });
  if (p.photos.some((x) => !PHOTO_RE.test(x))) throw Object.assign(new Error("Invalid photo path"), { code: 400 });
  return Object.fromEntries(FIELD_ORDER.map((k) => [k, p[k]]));
}
// Saved categories / sub-categories so new ones are reusable before any product uses them.
function readTaxonomy() {
  try { const t = JSON.parse(readFileSync(taxonomyFile, "utf8")); return { categories: t.categories ?? [], groups: t.groups ?? [] }; }
  catch { return { categories: [], groups: [] }; }
}
function addTaxonomy(type, name) {
  name = String(name ?? "").trim().slice(0, 80);
  if (!name) throw Object.assign(new Error("Name is required"), { code: 400 });
  const t = readTaxonomy();
  if (type === "category") {
    const v = slugify(name);
    if (!v) throw Object.assign(new Error("Invalid category name"), { code: 400 });
    if (!t.categories.some((c) => c.v === v)) t.categories.push({ v, l: name });
  } else if (type === "group") {
    if (!t.groups.some((g) => g.toLowerCase() === name.toLowerCase())) t.groups.push(name);
  } else throw Object.assign(new Error("Invalid type"), { code: 400 });
  writeFileSync(taxonomyFile, JSON.stringify(t, null, 2) + "\n");
  return t;
}
const BUILTIN_CATS = ["ac", "kulkas", "mesin-cuci", "tv", "freezer"];
const groupList = (p) => [].concat(p.group ?? []).map((x) => String(x).trim()).filter(Boolean);
const writeTaxonomy = (t) => writeFileSync(taxonomyFile, JSON.stringify(t, null, 2) + "\n");
// Apply fn to every product file; fn returns the changed product or null to leave it alone.
function rewriteProducts(fn) {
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
function renameTaxonomy(type, from, to) {
  to = String(to ?? "").trim().slice(0, 80);
  if (!to) throw Object.assign(new Error("New name is required"), { code: 400 });
  const t = readTaxonomy();
  if (type === "category") {
    const c = t.categories.find((x) => x.v === from);
    if (c) c.l = to; else t.categories.push({ v: from, l: to });
  } else if (type === "group") {
    const same = (a) => a.toLowerCase() === String(from).toLowerCase();
    rewriteProducts((p) => {
      const g = groupList(p);
      if (!g.some(same)) return null;
      return { ...p, group: [...new Set(g.map((x) => (same(x) ? to : x)))] };
    });
    t.groups = [...new Set(t.groups.map((x) => (same(x) ? to : x)))];
    if (!t.groups.includes(to)) t.groups.push(to);
  } else throw Object.assign(new Error("Invalid type"), { code: 400 });
  writeTaxonomy(t);
  return t;
}
function deleteTaxonomy(type, name) {
  const t = readTaxonomy();
  if (type === "category") {
    if (BUILTIN_CATS.includes(name)) throw Object.assign(new Error("Built-in categories have a website page and cannot be deleted"), { code: 400 });
    const used = listProducts().filter((p) => p.category === name).length;
    if (used) throw Object.assign(new Error(`Still used by ${used} products. Move or delete those products first.`), { code: 400 });
    t.categories = t.categories.filter((c) => c.v !== name);
  } else if (type === "group") {
    const same = (a) => a.toLowerCase() === String(name).toLowerCase();
    rewriteProducts((p) => {
      const g = groupList(p);
      return g.some(same) ? { ...p, group: g.filter((x) => !same(x)) } : null;
    });
    t.groups = t.groups.filter((x) => !same(x));
  } else throw Object.assign(new Error("Invalid type"), { code: 400 });
  writeTaxonomy(t);
  return t;
}
function bulkProducts({ ids, action, value }) {
  if (!Array.isArray(ids) || !ids.length) throw Object.assign(new Error("Select products first"), { code: 400 });
  let n = 0;
  for (const id of ids) {
    if (!safeId(id)) continue;
    const file = path.join(productsDir, `${id}.json`);
    if (!existsSync(file)) continue;
    if (action === "delete") { rmSync(file); n++; continue; }
    const { id: _id, ...p } = readProduct(`${id}.json`);
    if (action === "publish") p.published = true;
    else if (action === "hide") p.published = false;
    else if (action === "category") p.category = value;
    else if (action === "stock") p.stock = value;
    else if (action === "price") p.price = value;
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
    else throw Object.assign(new Error("Unknown action"), { code: 400 });
    writeProduct(id, cleanProduct(p)); n++;
  }
  return { ok: true, changed: n };
}
// ---------- bulk import (rows parsed from Excel/CSV in the browser) ----------
const IMPORT_COLS = {
  title: ["title", "name", "product", "product name", "model", "nama", "nama produk"],
  category: ["category", "kategori"],
  group: ["sub-category", "subcategory", "sub category", "sub-categories", "subcategories", "group", "type", "jenis", "sub-kategori"],
  description: ["description", "desc", "deskripsi"],
  specs: ["specs", "specifications", "spesifikasi", "spec"],
  stock: ["stock", "qty", "quantity", "stok"],
  price: ["price", "harga", "price (rp)", "harga (rp)"],
  photo: ["photo", "photos", "image", "picture", "foto", "gambar"],
  alt: ["alt", "alt text", "photo alt text"],
  wa_message: ["wa_message", "whatsapp message", "wa message", "message", "pesan whatsapp"],
  published: ["published", "visible", "show", "tampil"],
  featured: ["featured", "unggulan", "produk unggulan"],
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
function importProducts({ rows, mode, dryRun }) {
  if (!Array.isArray(rows) || !rows.length) throw Object.assign(new Error("No rows to import"), { code: 400 });
  if (rows.length > 1000) throw Object.assign(new Error("Maximum 1000 rows per import"), { code: 400 });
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
      if (r.featured !== "") next.featured = ["yes", "y", "true", "1", "ya"].includes(r.featured.toLowerCase());
      if (r.published !== "") next.published = !["no", "n", "false", "0", "hidden", "hide", "tidak"].includes(r.published.toLowerCase());
      else if (!match) next.published = true;
      const clean = cleanProduct(next);
      if (!dryRun) {
        let id = matchId;
        if (!id) {
          const b = `${clean.category}-${slugify(title) || "product"}`;
          id = b;
          for (let n = 2; existsSync(path.join(productsDir, `${id}.json`)); n++) id = `${b}-${n}`;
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
const writeProduct = (id, p) => writeFileSync(path.join(productsDir, `${id}.json`), JSON.stringify(p, null, 2) + "\n");
const safeId = (id) => /^[a-z0-9][a-z0-9\-_.]*$/i.test(id) && !id.includes("..");

// ---------- analytics ----------
function loadEvents() {
  if (!existsSync(eventsFile)) return [];
  return readFileSync(eventsFile, "utf8").split("\n").flatMap((l) => {
    if (!l) return [];
    try { return [JSON.parse(l)]; } catch { return []; }
  });
}
const dayKey = (t) => {
  const d = new Date(t);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};
function summarize(events) {
  const views = events.filter((e) => e.type === "pageview");
  const wa = events.filter((e) => e.type === "click_whatsapp");
  const visitors = new Set(events.map((e) => e.vid)).size;
  const waVisitors = new Set(wa.map((e) => e.vid)).size;
  return {
    pageviews: views.length,
    visitors,
    waClicks: wa.length,
    waVisitors,
    callClicks: events.filter((e) => e.type === "click_call").length,
    mapsClicks: events.filter((e) => e.type === "click_maps").length,
    conversion: visitors ? waVisitors / visitors : 0,
  };
}
function topBy(list, keyFn, n = 8) {
  const m = new Map();
  for (const e of list) { const k = keyFn(e); if (k) m.set(k, (m.get(k) || 0) + 1); }
  return [...m.entries()].sort((a, b) => b[1] - a[1]).slice(0, n);
}
function stats(days) {
  const all = loadEvents();
  const now = Date.now();
  const start = new Date(); start.setHours(0, 0, 0, 0); start.setDate(start.getDate() - (days - 1));
  const from = start.getTime();
  const prevFrom = from - days * 86400000;
  const cur = all.filter((e) => e.t >= from);
  const prev = all.filter((e) => e.t >= prevFrom && e.t < from);

  const series = [];
  for (let i = 0; i < days; i++) {
    const d = new Date(from); d.setDate(d.getDate() + i);
    const key = dayKey(d.getTime());
    const day = cur.filter((e) => dayKey(e.t) === key);
    const s = summarize(day);
    series.push({ date: key, pageviews: s.pageviews, visitors: s.visitors, waClicks: s.waClicks });
  }
  const views = cur.filter((e) => e.type === "pageview");
  const waEv = cur.filter((e) => e.type === "click_whatsapp");
  const hours = Array.from({ length: 24 }, () => ({ pageviews: 0, waClicks: 0 }));
  for (const e of views) hours[new Date(e.t).getHours()].pageviews++;
  for (const e of waEv) hours[new Date(e.t).getHours()].waClicks++;

  const waByPath = new Map();
  for (const e of waEv) waByPath.set(e.path, (waByPath.get(e.path) || 0) + 1);

  return {
    days,
    generatedAt: now,
    totalEventsEver: all.length,
    current: summarize(cur),
    previous: summarize(prev),
    series,
    hours,
    topPages: topBy(views, (e) => e.path, 8).map(([p, n]) => ({ path: p, views: n, waClicks: waByPath.get(p) || 0 })),
    topProducts: topBy(waEv.filter((e) => e.product), (e) => e.product, 8).map(([name, n]) => ({ name, clicks: n })),
    topButtons: topBy(waEv, (e) => e.label || "(tanpa label)", 6).map(([name, n]) => ({ name, clicks: n })),
    referrers: topBy(views, (e) => e.ref || "Direct", 6).map(([name, n]) => ({ name, visits: n })),
    devices: {
      mobile: views.filter((e) => e.dev === "mobile").length,
      desktop: views.filter((e) => e.dev !== "mobile").length,
    },
    recentWa: waEv.slice(-12).reverse().map((e) => ({ t: e.t, path: e.path, label: e.label || "", product: e.product || "", dev: e.dev })),
  };
}

// ---------- rebuild ----------
let rebuilding = false;
function rebuild() {
  return new Promise((resolve) => {
    if (rebuilding) return resolve({ ok: false, output: "Sedang berjalan, tunggu sebentar." });
    rebuilding = true;
    const child = spawn(process.execPath, [path.join(root, "scripts", "import-mockup.mjs")], { cwd: root });
    let out = "";
    child.stdout.on("data", (d) => (out += d));
    child.stderr.on("data", (d) => (out += d));
    child.on("close", (code) => { rebuilding = false; resolve({ ok: code === 0, output: out.trim() }); });
    child.on("error", (e) => { rebuilding = false; resolve({ ok: false, output: String(e) }); });
  });
}

// ---------- router ----------
const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, "http://x");
  const route = url.pathname;
  const isTrack = route === "/api/track";
  corsFor(req, res, isTrack);
  if (req.method === "OPTIONS") { res.writeHead(204); return res.end(); }

  try {
    if (isTrack && req.method === "POST") {
      const raw = (await readBody(req, 4096)).toString("utf8");
      const e = JSON.parse(raw);
      const ua = String(req.headers["user-agent"] || "");
      if (/bot|crawl|spider|headless|lighthouse/i.test(ua) || !EVENT_TYPES.has(e.type)) { res.writeHead(204); return res.end(); }
      const clip = (v, n) => String(v ?? "").slice(0, n);
      const rec = {
        t: Date.now(), type: e.type, vid: clip(e.vid, 40) || "anon",
        path: clip(e.path, 200), page: clip(e.page, 40), ref: clip(e.ref, 120),
        label: clip(e.label, 80), product: clip(e.product, 120),
        dev: /Mobi|Android|iPhone/i.test(ua) ? "mobile" : "desktop",
      };
      appendFileSync(eventsFile, JSON.stringify(rec) + "\n");
      res.writeHead(204); return res.end();
    }

    if (!route.startsWith("/api/")) return json(res, 404, { error: "Not found" });

    // Everything below is admin-only: this computer, the custom header (a plain form or link on
    // another site cannot send it), and, when a browser sends an Origin, a local one.
    if (!isLoopback(req.socket.remoteAddress) || req.headers["x-admin"] !== "1" || (req.headers.origin && !localOrigin(req.headers.origin))) {
      return json(res, 403, { error: "Only accessible from this computer" });
    }

    if (route === "/api/login" && req.method === "POST") {
      let body = null;
      try { body = JSON.parse((await readBody(req, 2048)).toString("utf8")); } catch (e) { if (e.code === 413) throw e; }
      const r = await auth.login(body, res);
      return json(res, r.code, r.body);
    }
    if (route === "/api/logout" && req.method === "POST") { auth.logout(req, res); return json(res, 200, { ok: true }); }
    const who = auth.session(req);
    if (route === "/api/session" && req.method === "GET") {
      if (who) return json(res, 200, { ok: true, user: who.user });
      return json(res, 401, auth.hasPassword() ? { error: "Login required", login: true } : { error: "No admin password yet. In the project folder run: npm run admin:password", setup: true, login: true });
    }
    if (!who) return json(res, 401, { error: "Login required", login: true });

    if (route === "/api/stats" && req.method === "GET") {
      const days = Math.min(90, Math.max(1, Number(url.searchParams.get("days")) || 7));
      return json(res, 200, stats(days));
    }
    if (route === "/api/taxonomy" && req.method === "GET") return json(res, 200, readTaxonomy());
    if (route === "/api/taxonomy" && req.method === "POST") {
      const b = JSON.parse((await readBody(req, 4096)).toString("utf8"));
      return json(res, 200, addTaxonomy(b.type, b.name));
    }
    if (route === "/api/taxonomy" && req.method === "PUT") {
      const b = JSON.parse((await readBody(req, 4096)).toString("utf8"));
      return json(res, 200, renameTaxonomy(b.type, b.from, b.to));
    }
    if (route === "/api/taxonomy" && req.method === "DELETE") {
      const b = JSON.parse((await readBody(req, 4096)).toString("utf8"));
      return json(res, 200, deleteTaxonomy(b.type, b.name));
    }
    if (route === "/api/products/import" && req.method === "POST") {
      return json(res, 200, importProducts(JSON.parse((await readBody(req, 4 * 1024 * 1024)).toString("utf8"))));
    }
    if (route === "/api/products/bulk" && req.method === "POST") {
      return json(res, 200, bulkProducts(JSON.parse((await readBody(req, 65536)).toString("utf8"))));
    }
    if (route === "/api/products" && req.method === "GET") return json(res, 200, listProducts());
    if (route === "/api/products" && req.method === "POST") {
      const p = cleanProduct(JSON.parse((await readBody(req, 65536)).toString("utf8")));
      const base = `${p.category}-${slugify(p.title) || "produk"}`;
      let id = base, n = 2;
      while (existsSync(path.join(productsDir, `${id}.json`))) id = `${base}-${n++}`;
      writeProduct(id, p);
      return json(res, 201, { id, ...p });
    }
    const m = route.match(/^\/api\/products\/([^/]+)$/);
    if (m) {
      const id = decodeURIComponent(m[1]);
      const file = path.join(productsDir, `${id}.json`);
      if (!safeId(id) || !existsSync(file)) return json(res, 404, { error: "Product not found" });
      if (req.method === "PUT") {
        const body = JSON.parse((await readBody(req, 65536)).toString("utf8"));
        const merged = { ...readProduct(`${id}.json`), ...body };
        if (body.photo !== undefined && body.photos === undefined) delete merged.photos;
        const p = cleanProduct(merged);
        writeProduct(id, p);
        return json(res, 200, { id, ...p });
      }
      if (req.method === "DELETE") { rmSync(file); return json(res, 200, { ok: true }); }
    }
    if (route === "/api/upload" && req.method === "POST") {
      const orig = path.basename(url.searchParams.get("name") || "foto.jpg");
      const ext = path.extname(orig).toLowerCase();
      if (![".jpg", ".jpeg", ".png", ".webp"].includes(ext)) return json(res, 400, { error: "Format must be JPG, PNG, or WebP" });
      const body = await readBody(req, 8 * 1024 * 1024);
      if (!body.length) return json(res, 400, { error: "File is empty" });
      const base = slugify(path.basename(orig, ext)) || "foto";
      let name = `${base}${ext}`, n = 2;
      while (uploadDirs.some((d) => existsSync(path.join(d, name)))) name = `${base}-${n++}${ext}`;
      for (const d of uploadDirs) { mkdirSync(d, { recursive: true }); writeFileSync(path.join(d, name), body); }
      return json(res, 201, { path: `/assets/uploads/${name}` });
    }
    if (route === "/api/rebuild" && req.method === "POST") return json(res, 200, await rebuild());

    return json(res, 404, { error: "Not found" });
  } catch (err) {
    const code = err.code === 413 ? 413 : err.code === 400 ? 400 : err instanceof SyntaxError ? 400 : 500;
    return json(res, code, { error: err.message });
  }
});

server.listen(PORT, "0.0.0.0", () => {
  console.log(`Admin + analytics server: http://localhost:${PORT}  (admin UI: http://localhost:4321/admin/index.html)`);
});
