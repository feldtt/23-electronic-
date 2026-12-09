// Shared by the product renderers: site constants, HTML escaping, loading content/products, small product helpers.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";

export const SITE_URL = (process.env.SITE_URL || "http://localhost:4321").replace(/\/$/, "");

export const DEFAULT_GROUP = {
  ac: "Unit AC yang Tersedia",
  kulkas: "Kulkas",
  "mesin-cuci": "Mesin Cuci yang Tersedia",
  tv: "Televisi yang Tersedia",
  freezer: "Freezer",
  "elektronik-rumah": "Elektronik Rumah",
};

// Built-in categories that have their own listing page in produk/.
export const CATEGORY_PAGES = {
  ac: { label: "AC", page: "ac.html" },
  kulkas: { label: "Kulkas", page: "kulkas.html" },
  "mesin-cuci": { label: "Mesin Cuci", page: "mesin-cuci.html" },
  tv: { label: "TV & Audio", page: "tv-dan-audio.html" },
  freezer: { label: "Freezer", page: "freezer.html" },
  "elektronik-rumah": { label: "Elektronik Rumah", page: "elektronik-rumah.html" },
};
// File names in produk/ that a product id must never take over.
// tv-dan-elektronik-rumah = the old TV page, now a redirect to tv-dan-audio.html.
export const RESERVED_IDS = new Set(["index", "tv-dan-elektronik-rumah", ...Object.values(CATEGORY_PAGES).map((c) => c.page.replace(/\.html$/, ""))]);

export const FRIDGE_ICON = '<svg width="46" height="52" viewBox="0 0 46 52" fill="none" stroke="#9aa4b0" stroke-width="2" aria-hidden="true"><rect x="10" y="3" width="26" height="46" rx="3"/><line x1="10" y1="21" x2="36" y2="21"/><line x1="15" y1="9" x2="15" y2="15"/><line x1="15" y1="26" x2="15" y2="35"/></svg>';
const DISPENSER_ICON = '<svg width="46" height="52" viewBox="0 0 46 52" fill="none" stroke="#9aa4b0" stroke-width="2" stroke-linejoin="round" aria-hidden="true"><path d="M17 3h12l-2 9h-8z"/><rect x="12" y="15" width="22" height="34" rx="3"/><line x1="18" y1="22" x2="21" y2="22"/><line x1="25" y1="22" x2="28" y2="22"/><line x1="17" y1="41" x2="29" y2="41"/></svg>';
// Placeholder shown on cards and detail pages until the product has a photo.
export const noPhotoIcon = (category) => (category === "elektronik-rumah" ? DISPENSER_ICON : FRIDGE_ICON);

// Escapes for HTML text/attributes. Braces are escaped too: Astro would otherwise read
// "{...}" inside a page body as a JS expression.
export const esc = (s) =>
  String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/\{/g, "&#123;")
    .replace(/\}/g, "&#125;");

export function loadProducts(repoRoot) {
  const dir = path.join(repoRoot, "content", "products");
  if (!existsSync(dir)) return [];
  const uploadsRoot = path.join(repoRoot, "mockup", "toko-23");
  let taxonomy = { categories: [] };
  try { taxonomy = JSON.parse(readFileSync(path.join(repoRoot, "content", "taxonomy.json"), "utf8")); } catch { /* optional */ }

  return readdirSync(dir)
    .filter((f) => f.endsWith(".json"))
    .map((f) => {
      let raw;
      try {
        raw = JSON.parse(readFileSync(path.join(dir, f), "utf8"));
      } catch (err) {
        throw new Error(`content/products/${f} is not valid JSON: ${err.message}`);
      }
      const id = f.replace(/\.json$/, "");
      // `photos` is the list; `photo` (older files) is the same as the first entry.
      const listed = Array.isArray(raw.photos) ? raw.photos : raw.photo ? [raw.photo] : [];
      const photos = listed.map((x) => String(x).trim()).filter(Boolean).filter((src) => {
        if (existsSync(path.join(uploadsRoot, src))) return true;
        console.warn(`[products] ${id}: photo ${src} not found, showing placeholder`);
        return false;
      });
      const specs = (Array.isArray(raw.specs) ? raw.specs : [])
        .map((x) => ({ label: String(x?.label ?? "").trim(), value: String(x?.value ?? "").trim() }))
        .filter((x) => x.label && x.value);
      const cat = taxonomy.categories?.find((c) => c.v === raw.category);
      // Pricing: the cost (modal) is admin-only and never reaches a page; a discount turns the price into the
      // price after discount, with the normal price kept as listPrice for the struck-through text.
      const { cost: _cost, ...pub } = raw;
      const normal = Math.round(Number(raw.price)) || 0;
      const discount = Math.round(Number(raw.discount)) || 0;
      const off = discount > 0 && discount < normal ? discount : 0;
      const stock = raw.stock === null || raw.stock === undefined || raw.stock === "" ? null : Number(raw.stock);
      return {
        file: f,
        ...pub,
        id,
        price: normal - off,
        listPrice: off ? normal : 0,
        discount: off,
        photos,
        specs,
        stock: Number.isFinite(stock) ? stock : null,
        categoryLabel: CATEGORY_PAGES[raw.category]?.label || cat?.l || raw.category,
      };
    });
}

// "Rp 3.450.000" when a price is set, otherwise null.
export function formatPrice(price) {
  const n = Math.round(Number(price));
  if (!Number.isFinite(n) || n <= 0) return null;
  return `Rp ${String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ".")}`;
}

export const groupsOf = (p) => [].concat(p.group ?? []).map((x) => String(x).trim()).filter(Boolean);
const byOrder = (a, b) => (a.order ?? 1000) - (b.order ?? 1000) || String(a.title).localeCompare(String(b.title));
export const isShown = (p) => p.published !== false && !RESERVED_IDS.has(p.id);
// stock null = never filled in (shows nothing); 0 = sold out; >0 = available.
export const soldOut = (p) => p.stock === 0;
// Title + variant + model for WhatsApp texts; a part the title already says ("AC Daikin 1 PK Inverter" + "1 PK") is not repeated.
const fullName = (p) => {
  const [title, ...rest] = [p.title, p.variant, p.model].map((x) => String(x ?? "").trim());
  return [...new Set([title, ...rest.filter((x) => !` ${title} `.toLowerCase().includes(` ${x.toLowerCase()} `))].filter(Boolean))].join(" ");
};
// Ready to order: has a price, in stock (or stock not tracked) and not marked "Cek gudang dulu" (check_first).
// The button then says "Order" and the WhatsApp text is an order with the price; otherwise the visitor asks.
export const orderable = (p) => p.price > 0 && p.check_first !== true && !soldOut(p);
export const askMessage = (p) => `Halo 23 Electronic, mau tanya stok & harga ${fullName(p)}.`;
export const orderMessage = (p) => `Halo 23 Electronic, saya mau order ${fullName(p)}, harga ${formatPrice(p.price)}.`;
export const defaultMessage = (p) => p.wa_message?.trim() || (orderable(p) ? orderMessage(p) : askMessage(p));
// Card button text.
export const cardCta = (p) => (orderable(p) ? "Order" : soldOut(p) ? "Tanya stok" : "Tanya stok & harga");

export function requireTitle(p) {
  const title = String(p.title ?? "").trim();
  if (!title) throw new Error(`content/products/${p.file} has no title`);
  return title;
}

// ---------- series ----------

export const slugify = (s) => String(s).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
// "1/2 PK" -> 0.5, "1,5 PK" -> 1.5, "3/4" -> 0.75, unknown -> 99 (sorted last).
export function pkValue(v) {
  const m = String(v ?? "").replace(",", ".").match(/(\d+)\s*\/\s*(\d+)|(\d+(?:\.\d+)?)/);
  if (!m) return 99;
  return m[3] ? parseFloat(m[3]) : Number(m[1]) / Number(m[2]);
}
export const byPk = (a, b) => pkValue(a.variant) - pkValue(b.variant) || byOrder(a, b);
export const unionGroups = (members) => [...new Set(members.flatMap(groupsOf))];
