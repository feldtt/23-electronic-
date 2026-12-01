// Renders content/products/*.json into HTML:
//   - product cards that replace the <!--PRODUCTS:<category>--> markers in produk/*.html
//   - the featured cards that replace <!--FEATURED-->...<!--/FEATURED--> on the home page
//   - one detail page per product (produk/<id>.html), see renderDetailPage()
// A product's URL is its file name (content/products/<id>.json), which never changes
// when the display name is edited, so shared links keep working.
//
// Series: products that share the same `series` text (and have a `variant` label such as
// "1/2 PK") are shown as ONE card and ONE page (produk/<series-slug>.html) with a PK
// picker. Each product's own URL produk/<id>.html redirects to that page with the
// variant preselected (#<id>). A series with fewer than 2 shown products is not grouped.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";

const SITE_URL = (process.env.SITE_URL || "http://localhost:4321").replace(/\/$/, "");

const DEFAULT_GROUP = {
  ac: "Unit AC yang Tersedia",
  kulkas: "Kulkas",
  "mesin-cuci": "Mesin Cuci yang Tersedia",
  tv: "Televisi yang Tersedia",
};

// Built-in categories that have their own listing page in produk/.
const CATEGORY_PAGES = {
  ac: { label: "AC", page: "ac.html" },
  kulkas: { label: "Kulkas", page: "kulkas.html" },
  "mesin-cuci": { label: "Mesin Cuci", page: "mesin-cuci.html" },
  tv: { label: "TV & Elektronik", page: "tv-dan-elektronik-rumah.html" },
};
// File names in produk/ that a product id must never take over.
const RESERVED_IDS = new Set(["index", ...Object.values(CATEGORY_PAGES).map((c) => c.page.replace(/\.html$/, ""))]);

const FRIDGE_ICON = '<svg width="46" height="52" viewBox="0 0 46 52" fill="none" stroke="#9aa4b0" stroke-width="2" aria-hidden="true"><rect x="10" y="3" width="26" height="46" rx="3"/><line x1="10" y1="21" x2="36" y2="21"/><line x1="15" y1="9" x2="15" y2="15"/><line x1="15" y1="26" x2="15" y2="35"/></svg>';

// Escapes for HTML text/attributes. Braces are escaped too: Astro would otherwise read
// "{...}" inside a page body as a JS expression.
const esc = (s) =>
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
      const stock = raw.stock === null || raw.stock === undefined || raw.stock === "" ? null : Number(raw.stock);
      return {
        file: f,
        ...raw,
        id,
        photos,
        specs,
        stock: Number.isFinite(stock) ? stock : null,
        categoryLabel: CATEGORY_PAGES[raw.category]?.label || cat?.l || raw.category,
      };
    });
}

// "Rp 3.450.000" when a price is set, otherwise null.
function formatPrice(price) {
  const n = Math.round(Number(price));
  if (!Number.isFinite(n) || n <= 0) return null;
  return `Rp ${String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ".")}`;
}

const groupsOf = (p) => [].concat(p.group ?? []).map((x) => String(x).trim()).filter(Boolean);
const byOrder = (a, b) => (a.order ?? 1000) - (b.order ?? 1000) || String(a.title).localeCompare(String(b.title));
const isShown = (p) => p.published !== false && !RESERVED_IDS.has(p.id);
// stock null = never filled in (shows nothing); 0 = sold out; >0 = available.
const soldOut = (p) => p.stock === 0;
const fullName = (p) => [p.title, p.variant, p.model].map((x) => String(x ?? "").trim()).filter(Boolean).join(" ");
const defaultMessage = (p) => p.wa_message?.trim() || `Halo 23 Electronic, mau tanya stok & harga ${fullName(p)}.`;

function requireTitle(p) {
  const title = String(p.title ?? "").trim();
  if (!title) throw new Error(`content/products/${p.file} has no title`);
  return title;
}

// ---------- series ----------

const slugify = (s) => String(s).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
// "1/2 PK" -> 0.5, "1,5 PK" -> 1.5, "3/4" -> 0.75, unknown -> 99 (sorted last).
function pkValue(v) {
  const m = String(v ?? "").replace(",", ".").match(/(\d+)\s*\/\s*(\d+)|(\d+(?:\.\d+)?)/);
  if (!m) return 99;
  return m[3] ? parseFloat(m[3]) : Number(m[1]) / Number(m[2]);
}
const byPk = (a, b) => pkValue(a.variant) - pkValue(b.variant) || byOrder(a, b);
const unionGroups = (members) => [...new Set(members.flatMap(groupsOf))];

// One entry per card/page: a series (>= 2 shown members) or a single product.
// { id: page slug, series: name|null, members: [product], lead: product, category, groups, order }
export function buildEntities(products) {
  const shown = products.filter(isShown);
  const taken = new Set([...products.map((p) => p.id), ...RESERVED_IDS]);
  const bySeries = new Map();
  for (const p of shown) {
    const s = String(p.series ?? "").trim();
    if (!s || !String(p.variant ?? "").trim()) continue;
    const key = `${p.category}|${s}`;
    if (!bySeries.has(key)) bySeries.set(key, []);
    bySeries.get(key).push(p);
  }
  const grouped = new Set();
  const entities = [];
  const slugs = new Set();
  for (const members of bySeries.values()) {
    if (members.length < 2) continue;
    members.sort(byPk);
    const name = String(members[0].series).trim();
    let slug = slugify(name) || "seri";
    if (taken.has(slug) || slugs.has(slug)) slug = `seri-${slug}`;
    slugs.add(slug);
    members.forEach((m) => grouped.add(m.id));
    entities.push({
      id: slug, series: name, members, lead: members[0], category: members[0].category,
      groups: unionGroups(members), order: Math.min(...members.map((m) => m.order ?? 1000)),
      featured: members.some((m) => m.featured === true),
    });
  }
  for (const p of shown) {
    if (grouped.has(p.id)) continue;
    entities.push({ id: p.id, series: null, members: [p], lead: p, category: p.category, groups: groupsOf(p), order: p.order ?? 1000, featured: p.featured === true });
  }
  return entities;
}

// A washer series that spans several capacities (LG Twin Tub 12 / 14 / 17 kg) shows the range: "LG 12 - 17 Kg Twin Tube".
function entityTitle(e) {
  const t = requireTitle(e.lead);
  if (e.category !== "mesin-cuci" || !e.series) return t;
  const kgs = e.members.map((m) => parseFloat(kgLabel(m).replace(",", "."))).filter((n) => n > 0);
  const lo = Math.min(...kgs), hi = Math.max(...kgs);
  if (!kgs.length || lo === hi) return t;
  const fmt = (n) => String(n).replace(".", ",");
  return t.replace(/\d+(?:,\d+)?\s*Kg/i, `${fmt(lo)} - ${fmt(hi)} Kg`);
}
const entityByOrder = (a, b) => a.order - b.order || entityTitle(a).localeCompare(entityTitle(b));
const allSoldOut = (e) => e.members.every(soldOut);
const minPrice = (e) => {
  const prices = e.members.map((m) => Math.round(Number(m.price))).filter((n) => Number.isFinite(n) && n > 0);
  return prices.length ? Math.min(...prices) : null;
};
const maxPrice = (e) => {
  const prices = e.members.map((m) => Math.round(Number(m.price))).filter((n) => Number.isFinite(n) && n > 0);
  return prices.length ? Math.max(...prices) : null;
};

const brandOf = (t) => { const b = String(t).trim().split(/\s+/)[0].toLowerCase(); return b === "mitsubishi" ? "mhi" : b; };
// Washer capacity ("8 kg") from variant, model, title or the spec table.
function kgLabel(m) {
  const src = [m.variant, m.model, m.title, ...(m.specs || []).filter((x) => /kapasitas/i.test(x.label)).map((x) => x.value)];
  for (const t of src) {
    const r = String(t ?? "").match(/(\d+(?:[.,]\d+)?)\s*kg/i);
    if (r) return `${r[1].replace(".", ",")} kg`;
  }
  return "";
}
const kgValue = (l) => parseFloat(String(l).replace(",", ".")) || 99;

// TV filters: screen size ("43") from the Ukuran Layar spec or the "43\"" group, resolution bucket from the Resolusi spec.
const specOf = (m, re) => ((m.specs || []).find((x) => re.test(String(x.label).trim())) || {}).value ?? "";
const isSizeGroup = (g) => /^\d+\s*(?:"|”|″|inci|inch)$/i.test(String(g).trim());
function tvSize(m) {
  const r = String(specOf(m, /^ukuran layar$/i)).match(/(\d+)/) || (groupsOf(m).find(isSizeGroup) || "").match(/(\d+)/);
  return r ? r[1] : "";
}
function tvRes(m) {
  const v = String(specOf(m, /^resolusi$/i)).toLowerCase();
  if (!v) return "";
  if (/4k|uhd|3840/.test(v)) return "4K UHD";
  if (/full\s*hd|1920/.test(v)) return "Full HD";
  if (/hd/.test(v) || /1366/.test(v)) return "HD";
  return "";
}

function pkLabel(m) {
  const raw = String(m.variant || "").trim() || (String(m.title).match(/(\d+(?:[.,]\d+)?(?:\s*\/\s*\d+)?)\s*PK/i) || [])[1];
  const n = pkValue(raw);
  if (n === 99) return "";
  return n === 0.5 ? "1/2 PK" : n === 0.75 ? "3/4 PK" : `${String(n).replace(".", ",")} PK`;
}

// Long model codes that only differ at the end (AQR-DTM285CBP-ME / -PE / -BE) -> short labels (ME / PE / BE).
// Returns null when the variants share no code prefix (PK sizes etc.).
// Variants that differ by capacity in litres (G2HD-198 / 217 / 267): chip shows "198 L" when the number matches the member's Kapasitas spec.
function literNumber(m) {
  const s = (m.specs || []).find((x) => /^kapasitas( total)?$/i.test(String(x.label).trim()));
  const r = s && String(s.value).match(/(\d+)/);
  return r ? r[1] : null;
}
function shortLabels(members) {
  const base = baseShortLabels(members);
  if (base && base.every((l, i) => /^\d{2,3}$/.test(l) && l === literNumber(members[i]))) return base.map((l) => `${l} L`);
  return base;
}
const isLiterLabels = (labels) => !!labels && labels.every((l) => /^\d+ L$/.test(l));

function baseShortLabels(members) {
  const v = members.map((m) => String(m.variant).trim());
  if (v.length < 2) return null;
  // 1) last dash segment as a short letter code (colour/finish): SJ-236MG-GB / SJ-236MN-HS -> GB / HS
  const last = v.map((x) => (x.includes("-") ? x.slice(x.lastIndexOf("-") + 1) : ""));
  if (last.every((x) => /^[A-Za-z]{2,4}$/.test(x)) && new Set(last.map((x) => x.toUpperCase())).size === last.length) return last;
  // 2) otherwise whatever follows the shared code prefix, if short
  let i = 0;
  while (i < v[0].length && v.every((x) => x[i] !== undefined && x[i].toLowerCase() === v[0][i].toLowerCase())) i++;
  const cut = v[0].slice(0, i).lastIndexOf("-") + 1;
  if (cut < 3) return null;
  const out = v.map((x) => x.slice(cut));
  return out.every((x) => x && x.length <= 5) && new Set(out).size === out.length ? out : null;
}
const COLLAPSE_AT = 4;

// `prefix` is the path from the page to produk/, '' on produk/*.html and 'produk/' on the home page.
function card(e, prefix = "") {
  const p = e.lead;
  const isSeries = !!e.series;
  const title = entityTitle(e);
  const href = `${prefix}${e.id}.html`;
  const photo = p.photos[0];
  const badge = allSoldOut(e) ? '<span class="card-badge gray">Stok habis</span>' : "";
  const img = photo
    ? `<a class="card-img has-photo" href="${esc(href)}" tabindex="-1" aria-hidden="true">${badge}<img src="${esc(photo)}" alt="${esc(p.alt || title)}" loading="lazy"></a>`
    : `<a class="card-img" href="${esc(href)}" tabindex="-1" aria-hidden="true">${badge}${FRIDGE_ICON}</a>`;
  let priceText;
  let meta;
  let metaHtml = null;
  let msg;
  if (isSeries) {
    const lowest = minPrice(e);
    const highest = maxPrice(e);
    // One price when all variants cost the same, otherwise the range. Hovering a chip shows that variant's price.
    priceText = !lowest ? "Cek harga via WA" : lowest === highest ? formatPrice(lowest) : `${formatPrice(lowest)} - ${formatPrice(highest).replace(/^Rp /, "")}`;
    const modelOf = (m) => String(m.model ?? "").trim();
    const leadModel = modelOf(e.members[0]);
    // Model (type) line first, PK chips below it. Hovering a chip swaps the model, price shows that PK too.
    const short = shortLabels(e.members);
    metaHtml = `${leadModel ? `<div class="card-model"><span>${esc(leadModel)}</span></div>` : ""}<div class="card-variants">${e.members.map((m, mi) => `<a class="cv-chip" href="${esc(`${href}#${m.id}`)}" title="Lihat ${esc(String(m.variant).trim())}" data-model="${esc(modelOf(m))}" data-photo="${esc(m.photos[0] ?? "")}" data-price="${esc(formatPrice(m.price) ?? "Cek harga via WA")}">${esc(short ? short[mi] : String(m.variant).trim())}</a>`).join("")}</div>`;
    msg = `Halo 23 Electronic, mau tanya stok & harga ${title}.`;
  } else {
    priceText = formatPrice(p.price) ?? "Cek harga via WA";
    const model = String(p.model ?? "").trim();
    const pk = String(p.variant ?? "").trim();
    metaHtml = model || pk ? `${model ? `<div class="card-model"><span>${esc(model)}</span></div>` : ""}${pk ? `<div class="card-variants"><span class="cv-chip">${esc(pk)}</span></div>` : ""}` : null;
    meta = p.description;
    msg = defaultMessage(p);
  }
  const brand = brandOf(p.title);
  const pks = [...new Set(e.members.map((m) => pkLabel(m)).filter(Boolean))];
  const kgs = [...new Set(e.members.map((m) => kgLabel(m)).filter(Boolean))];
  const tipeGroups = e.category === "tv" ? e.groups.filter((g) => !isSizeGroup(g)) : e.groups;
  const sizes = [...new Set(e.members.map(tvSize).filter(Boolean))];
  const ress = [...new Set(e.members.map(tvRes).filter(Boolean))];
  return `<div class="card" data-id="${esc(e.id)}" data-uk="${esc(sizes.join("|"))}" data-res="${esc(ress.join("|"))}" data-brand="${esc(brand)}" data-tipe="${esc(tipeGroups.join("|"))}" data-pk="${esc(pks.join("|"))}" data-kg="${esc(kgs.join("|"))}">
              ${img}
              <div class="card-body">
                <h3><a class="card-title" href="${esc(href)}">${esc(title)}</a></h3>
                ${metaHtml ?? `<div class="card-meta">${esc(meta)}</div>`}
                <div class="price${/\d/.test(priceText) ? "" : " is-ask"}">${esc(priceText)}</div>
                <div class="card-loc"><svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12 2C8.13 2 5 5.13 5 9c0 5.25 7 13 7 13s7-7.75 7-13c0-3.87-3.13-7-7-7zm0 9.5a2.5 2.5 0 1 1 0-5 2.5 2.5 0 0 1 0 5z"/></svg>Ciputat</div>
                <a class="card-wa wa-link" href="https://wa.me/628111523239" data-msg="${esc(msg)}" aria-label="Tanya stok ${esc(title)} di WhatsApp"><svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="${WA_PATH}"/></svg>Tanya stok</a>
              </div>
            </div>`;
}
const WA_PATH = "M17.5 14.4c-.3-.1-1.7-.8-2-.9-.3-.1-.5-.1-.7.1l-1 1.1c-.2.2-.4.2-.6.1-.9-.4-1.7-.9-2.5-1.6-.7-.6-1.2-1.4-1.6-2.2-.2-.3 0-.5.1-.6l.4-.5c.1-.2.2-.3.3-.5 0-.2 0-.3-.1-.5l-1-2.2c-.2-.5-.4-.5-.7-.5h-.5c-.2 0-.5.2-.7.4-.9.9-1.4 2.1-1.4 3.3.1 1.5.7 3 1.6 4.2 1.7 2.4 3.9 4.2 6.5 5.2.7.3 1.3.5 2 .6.7.1 1.3.1 2 0 .8-.1 1.6-.7 2.1-1.4.3-.4.4-.9.5-1.4v-.6c0-.1-.2-.2-.5-.3zM12 0C5.4 0 0 5.4 0 12c0 2.1.6 4.1 1.6 5.9L0 24l6.3-1.6c1.7.9 3.7 1.4 5.7 1.4 6.6 0 12-5.4 12-12S18.6 0 12 0z";

// Flat list for the header search (public/assets/search-index.json). u = page path, k = extra search text.
export function buildSearchIndex(products) {
  return buildEntities(products).sort(entityByOrder).map((e) => {
    const lo = minPrice(e);
    const hi = maxPrice(e);
    return {
      t: entityTitle(e),
      u: `/produk/${e.id}.html`,
      m: e.series ? "" : String(e.lead.model ?? "").trim(),
      c: e.category,
      g: e.groups,
      i: e.lead.photos[0] ?? "",
      // PK sizes (0.5, 0.75, 1, 1.5 ...) so "ac 1 pk" can match on size instead of substrings.
      v: [...new Set(e.members.map((m) => {
        const raw = String(m.variant || "").trim() || (String(m.title).match(/(\d+(?:[.,]\d+)?(?:\s*\/\s*\d+)?)\s*PK/i) || [])[1];
        const n = pkValue(raw);
        return n === 99 ? null : n;
      }).filter((n) => n !== null))],
      s: e.series ? e.members.map((m, mi) => ({ v: String(m.variant).trim(), l: (shortLabels(e.members) || [])[mi] || "", p: formatPrice(m.price) ?? "", id: m.id, mo: String(m.model ?? "").trim(), ph: m.photos[0] ?? "" })) : undefined,
      p: !lo ? "" : lo === hi ? formatPrice(lo) : `${formatPrice(lo)} - ${formatPrice(hi).replace(/^Rp /, "")}`,
      k: [...new Set(e.members.flatMap((m) => [m.title, m.model, m.variant, m.id.replace(/-/g, " ")]))].filter(Boolean).join(" "),
    };
  });
}

export function renderCategory(products, category) {
  const tv = category === "tv";
  const wash = category === "mesin-cuci";
  // Smallest first, one section per size (type is covered by the filter): TV by screen inch, washers by capacity.
  const kgOf = (e) => Math.min(...e.members.map((m) => kgValue(kgLabel(m))));
  const sizeOf = (e) => (wash ? kgOf(e) : Number(tvSize(e.lead)) || 999);
  const sized = tv || wash;
  const items = buildEntities(products).filter((e) => e.category === category).sort(sized ? (x, y) => sizeOf(x) - sizeOf(y) || entityByOrder(x, y) : entityByOrder);

  // Groups keep the order in which their first product appears.
  const groups = new Map();
  for (const e of items) {
    // `group` may be a string (old files) or an array (multiple sub-categories).
    for (const g of sized ? [sizeOf(e) >= 99 ? "Lainnya" : wash ? `${String(sizeOf(e)).replace(".", ",")} kg` : `${sizeOf(e)} Inch`] : e.groups.length ? e.groups : [DEFAULT_GROUP[category] || "Produk"]) {
      if (!groups.has(g)) groups.set(g, []);
      groups.get(g).push(e);
    }
  }
  if (groups.size === 0) {
    return `<p style="color:var(--muted);">Daftar produk sedang diperbarui. Hubungi admin via WhatsApp untuk stok terbaru.</p>`;
  }

  let first = true;
  let out = "";
  for (const [name, list] of groups) {
    const style = first ? "margin-bottom:16px;" : "margin-top:40px;margin-bottom:16px;";
    out += `<h2 style="${style}">${esc(name)}</h2>\n          <div class="grid-3">\n            ${list.map((e) => card(e)).join("\n            ")}\n          </div>\n          `;
    first = false;
  }
  return ["ac", "mesin-cuci", "kulkas", "tv"].includes(category) ? wrapFilters(out, items, category) : out;
}

function filterBlock(key, title, opts) {
  return `<div class="flt-group"><div class="flt-t">${title}</div>${opts.map(([v, l]) => `<label class="flt-o"><input type="checkbox" data-k="${key}" value="${esc(v)}"> <span>${esc(l)}</span></label>`).join("")}</div>`;
}

function wrapFilters(body, items, category = "ac") {
  const wash = category === "mesin-cuci";
  const cnt = (fn) => { const m = new Map(); for (const e of items) for (const v of new Set(fn(e))) m.set(v, (m.get(v) || 0) + 1); return m; };
  const brands = cnt((e) => [brandOf(e.lead.title)]);
  const tipes = cnt((e) => (category === "tv" ? e.groups.filter((g) => !isSizeGroup(g)) : e.groups));
  const brandName = (b) => (b.length <= 3 ? b.toUpperCase() : b[0].toUpperCase() + b.slice(1));
  const sorted = (m, f) => [...m.keys()].sort(f);
  let blocks = filterBlock("brand", "Merek", sorted(brands).map((b) => [b, `${brandName(b)} (${brands.get(b)})`]));
  const tipeTitle = { ac: "Tipe AC", "mesin-cuci": "Tipe Mesin Cuci", kulkas: "Tipe Kulkas", tv: "Jenis TV" }[category];
  blocks += filterBlock("tipe", tipeTitle, sorted(tipes).map((t) => [t, `${t} (${tipes.get(t)})`]));
  if (category === "ac" || wash) {
    const pks = cnt((e) => e.members.map(wash ? kgLabel : pkLabel).filter(Boolean));
    const pkSort = wash ? (a, b) => kgValue(a) - kgValue(b) : (a, b) => pkValue(a) - pkValue(b);
    blocks += filterBlock(wash ? "kg" : "pk", wash ? "Kapasitas" : "Daya (PK)", sorted(pks, pkSort).map((p) => [p, `${p} (${pks.get(p)})`]));
  }
  if (category === "tv") {
    const uk = cnt((e) => e.members.map(tvSize).filter(Boolean));
    const res = cnt((e) => e.members.map(tvRes).filter(Boolean));
    const resOrder = ["HD", "Full HD", "4K UHD"];
    blocks += filterBlock("uk", "Ukuran Layar", sorted(uk, (a, b) => a - b).map((u) => [u, `${u} inci (${uk.get(u)})`]));
    blocks += filterBlock("res", "Resolusi", sorted(res, (a, b) => resOrder.indexOf(a) - resOrder.indexOf(b)).map((r) => [r, `${r} (${res.get(r)})`]));
  }
  const noun = { ac: "AC", "mesin-cuci": "mesin cuci", kulkas: "kulkas", tv: "TV" }[category];
  return `<div class="flt-layout">
          <aside class="flt" id="flt">
            <div class="flt-head"><strong>Filter</strong><button type="button" class="flt-reset" id="fltReset">Reset</button></div>
            ${blocks}
          </aside>
          <div class="flt-main">
            <button type="button" class="flt-toggle" id="fltToggle">Filter</button>
            <div id="fltCount" class="flt-count"></div>
            ${body}
            <p id="fltEmpty" class="flt-empty" hidden>Tidak ada ${noun} yang cocok. Coba kurangi filter atau tanya admin via WhatsApp.</p>
          </div>
        </div>
        <script>
        (function () {
          var root = document.getElementById('flt'); if (!root) return;
          var cards = [].slice.call(document.querySelectorAll('.flt-main .card'));
          var boxes = [].slice.call(root.querySelectorAll('input'));
          function apply() {
            var sel = {};
            boxes.forEach(function (b) { sel[b.dataset.k] = sel[b.dataset.k] || []; if (b.checked) sel[b.dataset.k].push(b.value); });
            var shown = 0, seen = {};
            cards.forEach(function (c) {
              var ok = Object.keys(sel).every(function (k) {
                if (!sel[k].length) return true;
                var have = (c.dataset[k] || '').split('|');
                return sel[k].some(function (v) { return have.indexOf(v) > -1; });
              });
              c.style.display = ok ? '' : 'none';
              if (ok && !seen[c.dataset.id]) { seen[c.dataset.id] = 1; shown++; }
            });
            document.querySelectorAll('.flt-main .grid-3').forEach(function (g) {
              var any = [].some.call(g.children, function (c) { return c.style.display !== 'none'; });
              g.style.display = any ? '' : 'none';
              if (g.previousElementSibling) g.previousElementSibling.style.display = any ? '' : 'none';
            });
            document.getElementById('fltEmpty').hidden = shown > 0;
            var active = boxes.some(function (b) { return b.checked; });
            document.getElementById('fltCount').textContent = active ? shown + ' produk ditemukan' : '';
          }
          // The result list gets shorter than the page was, so the browser would clamp the scroll and the
          // sticky filter panel would jump. Keep the panel where it is: bring the top of the layout to the
          // sticky offset, so the results start next to the panel.
          var layout = root.closest('.flt-layout');
          function update() {
            apply();
            var top = layout.getBoundingClientRect().top;
            if (top < 90) window.scrollTo(0, window.scrollY + top - 90);
          }
          boxes.forEach(function (b) { b.addEventListener('change', update); });
          document.getElementById('fltReset').addEventListener('click', function () { boxes.forEach(function (b) { b.checked = false; }); update(); });
          document.getElementById('fltToggle').addEventListener('click', function () { root.classList.toggle('open'); });
        })();
        </script>`;
}


// Home page: products ticked "Featured" in the admin. With none ticked, the hand-written
// cards between the markers stay as they are.
const FEATURED_MAX = 10;
export function renderFeatured(products) {
  // AC first, then kulkas, mesin cuci, TV; within a category the usual order.
  const catRank = (e) => { const i = ["ac", "kulkas", "mesin-cuci", "tv"].indexOf(e.category); return i < 0 ? 99 : i; };
  const items = buildEntities(products).filter((e) => e.featured).sort((a, b) => catRank(a) - catRank(b) || entityByOrder(a, b)).slice(0, FEATURED_MAX);
  return items.length ? items.map((e) => card(e, "produk/")).join("\n          ") : null;
}

export function expandProductMarkers(html, products) {
  return html
    .replace(/<!--PRODUCTS:([a-z-]+)-->/g, (_, category) => renderCategory(products, category))
    .replace(/<!--FEATURED-->([\s\S]*?)<!--\/FEATURED-->/g, (_, fallback) => renderFeatured(products) ?? fallback);
}

// Up to 4 other entities that share at least one sub-category, sold-out ones left out.
function relatedEntities(e, entities) {
  const mine = new Set(e.groups.map((g) => g.toLowerCase()));
  if (!mine.size) return [];
  return entities
    .filter((x) => x.id !== e.id && x.category === e.category && !allSoldOut(x))
    .map((x) => ({ x, shared: x.groups.filter((g) => mine.has(g.toLowerCase())).length }))
    .filter((r) => r.shared > 0)
    .sort((a, b) => b.shared - a.shared || entityByOrder(a.x, b.x))
    .slice(0, 4)
    .map((r) => r.x);
}

// The parts of a detail page that change when another variant is picked.
function view(p, isSeries = false) {
  const title = requireTitle(p);
  const model = String(p.model ?? "").trim();
  const sub = isSeries ? model : [model, String(p.variant ?? "").trim()].filter(Boolean).join(" · ");
  const price = formatPrice(p.price);
  // Excel/admin imports leave runs of \r before each \n; collapse them so the text keeps one line break per line.
  const description = String(p.description ?? "").replace(/\r+\n?/g, "\n").replace(/\n{3,}/g, "\n\n").trim();

  const gallery = p.photos.length
    ? `<div class="pd-main"><img id="pdMain" src="${esc(p.photos[0])}" alt="${esc(p.alt || title)}"></div>
          ${p.photos.length > 1 ? `<div class="pd-thumbs">${p.photos.map((src, i) => `<button type="button" class="pd-thumb${i === 0 ? " on" : ""}" data-src="${esc(src)}" aria-label="Foto ${i + 1}"><img src="${esc(src)}" alt="" loading="lazy"></button>`).join("")}</div>` : ""}`
    : `<div class="pd-main pd-noimg">${FRIDGE_ICON}</div>`;

  const priceBlock = price
    ? `<div class="pd-price">${price}</div>
          <p class="pd-note">Harga dapat berubah, konfirmasi via WhatsApp.</p>`
    : `<div class="pd-price pd-price-cta">Hubungi kami untuk harga</div>`;
  const stockBlock = soldOut(p)
    ? `<div class="pd-stock out">Stok habis</div>
          <p class="pd-note">Tanya inden atau produk pengganti lewat WhatsApp.</p>`
    : p.stock > 0
      ? `<div class="pd-stock">Tersedia</div>`
      : "";
  const specs = p.specs.length ? `
      <div class="pd-section">
        <h2>Spesifikasi ${esc(title)}${model ? ` ${esc(model)}` : ""}</h2>
        <table class="spec-table"><tbody>
          ${p.specs.map((x) => `<tr><th scope="row">${esc(x.label)}</th><td>${esc(x.value)}</td></tr>`).join("\n          ")}
        </tbody></table>
      </div>
` : "";
  const desc = description ? `
      <div class="pd-section">
        <h2>Deskripsi Produk</h2>
        <div class="pd-desc">${esc(description)}</div>
      </div>
` : "";
  return {
    id: p.id, title, model, sub, price, description, gallery,
    priceHtml: `${priceBlock}\n          ${stockBlock}`,
    specs, desc, msg: defaultMessage(p),
  };
}

function renderDetailPage(e, entities) {
  const isSeries = !!e.series;
  const p = e.lead;
  const v = view(p, isSeries);
  const title = v.title;
  const crumbTitle = v.title;
  const href = `${e.id}.html`;
  const cat = CATEGORY_PAGES[p.category];
  const groups = e.groups;
  const metaDesc = (v.description.replace(/\s+/g, " ").slice(0, 150) || `Tanya stok dan harga ${crumbTitle} di 23 Electronic, Ciputat.`);
  const related = relatedEntities(e, entities);
  const absolute = (src) => `${SITE_URL}${src.startsWith("/") ? "" : "/"}${src}`;

  const ld = {
    "@context": "https://schema.org",
    "@type": "Product",
    name: title,
    ...(v.model ? { mpn: v.model } : {}),
    ...(v.description ? { description: v.description } : {}),
    ...(p.photos.length ? { image: p.photos.map(absolute) } : {}),
    category: p.categoryLabel,
    ...(v.price
      ? { offers: { "@type": "Offer", priceCurrency: "IDR", price: String(Math.round(Number(p.price))), availability: soldOut(p) ? "https://schema.org/OutOfStock" : "https://schema.org/InStock" } }
      : {}),
  };
  const ldJson = JSON.stringify(ld).replace(/</g, "\\u003c");

  const crumbCat = cat ? `<a href="${cat.page}">${esc(p.categoryLabel)}</a>` : `<span>${esc(p.categoryLabel)}</span>`;

  const pdShort = isSeries ? shortLabels(e.members) : null;
  const vLabel = isLiterLabels(pdShort) ? "Pilih Literan" : e.members.every((m) => /^\d+([.,]\d+)?\s*kg$/i.test(String(m.variant).trim())) ? "Pilih Kapasitas" : pdShort ? "Pilih model" : e.members.every((m) => /pk/i.test(String(m.variant))) ? "Pilih PK" : "Pilih varian";
  const variantBlock = isSeries ? `
          <div class="pd-variants" role="group" aria-label="${vLabel}">
            <span class="pd-vlabel">${vLabel}</span>
            ${e.members.map((m, i) => `<button type="button" class="pd-vbtn${i === 0 ? " on" : ""}" data-id="${esc(m.id)}" title="${esc(String(m.variant).trim())}">${esc(pdShort ? pdShort[i] : String(m.variant).trim())}</button>`).join("\n            ")}
          </div>` : "";

  const data = isSeries
    ? JSON.stringify(Object.fromEntries(e.members.map((m) => {
        const mv = view(m, true);
        return [m.id, { variant: String(m.variant).trim(), title: mv.title, sub: mv.sub, gallery: mv.gallery, price: mv.priceHtml, specs: mv.specs, desc: mv.desc, msg: mv.msg }];
      }))).replace(/</g, "\\u003c")
    : "";
  const seriesScript = isSeries ? `
  <script type="application/json" id="pdData">${data}</script>
  <script>
    (function () {
      var D = JSON.parse(document.getElementById('pdData').textContent);
      function pick(id, fromClick) {
        var v = D[id];
        if (!v) return;
        document.getElementById('pdGallery').innerHTML = v.gallery;
        document.getElementById('pdTitle').textContent = v.title;
        document.getElementById('pdSub').textContent = v.sub;
        document.getElementById('pdPrice').innerHTML = v.price;
        document.getElementById('pdSpecs').innerHTML = v.specs;
        document.getElementById('pdDesc').innerHTML = v.desc;
        var wa = document.getElementById('pdWa');
        wa.dataset.msg = v.msg;
        wa.dataset.product = v.title;
        if (window.__waUrl) wa.href = window.__waUrl(v.msg);
        document.title = v.title + ' — 23 Electronic';
        document.querySelectorAll('.pd-vbtn').forEach(function (b) { b.classList.toggle('on', b.dataset.id === id); });
        if (fromClick && history.replaceState) history.replaceState(null, '', '#' + id);
      }
      document.querySelectorAll('.pd-vbtn').forEach(function (b) {
        b.addEventListener('click', function () { pick(b.dataset.id, true); });
      });
      var h = decodeURIComponent(location.hash.slice(1));
      if (h && D[h]) pick(h, false);
    })();
  </script>` : "";

  return `<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${esc(title)} — 23 Electronic</title>
  <meta name="description" content="${esc(metaDesc)}">
  <meta property="og:type" content="product">
  <meta property="og:title" content="${esc(title)} — 23 Electronic">
  <meta property="og:description" content="${esc(metaDesc)}">
  <meta property="og:url" content="${esc(`${SITE_URL}/produk/${href}`)}">${p.photos.length ? `\n  <meta property="og:image" content="${esc(absolute(p.photos[0]))}">` : ""}
  <link rel="stylesheet" href="../assets/styles.css">
  <script type="application/ld+json">${ldJson}</script>
</head>
<body>
  <div id="topbar"></div>
  <div id="header"></div>
  <div id="subnav"></div>

  <div class="crumbs">
    <div class="container">
      <a href="../index.html">Beranda</a><span class="sep">›</span>
      <a href="index.html">Produk</a><span class="sep">›</span>
      ${crumbCat}<span class="sep">›</span>
      <strong>${esc(crumbTitle)}</strong>
    </div>
  </div>

  <section class="section">
    <div class="container">
      <div class="pd">
        <div class="pd-gallery" id="pdGallery">
          ${v.gallery}
        </div>
        <div class="pd-info">
          ${groups.length ? `<div class="pd-tags">${groups.map((g) => `<span class="tag">${esc(g)}</span>`).join(" ")}</div>` : ""}
          <h1 id="pdTitle">${esc(title)}</h1>
          <p class="pd-model" id="pdSub">${esc(v.sub)}</p>${variantBlock}
          <div id="pdPrice">
          ${v.priceHtml}
          </div>
          <a href="#" id="pdWa" class="btn btn-wa pd-wa wa-link" data-msg="${esc(v.msg)}" data-product="${esc(title)}">${p.category === "ac" ? "Pesan Unit Only via WhatsApp" : "Chat WhatsApp"}</a>
          <p class="pd-note">Stok dan harga final dikonfirmasi admin via WhatsApp.</p>
          <ul class="pd-trust">
            <li>Garansi resmi pabrik</li>
            <li>Bisa diantar hari yang sama (area Ciputat, tergantung pesanan)</li>
            <li>Cicilan DP 0% via Indodana, Kredivo, Akulaku, AEON, YES Credit</li>
            <li>Toko fisik di Jl. Dewi Sartika, buka setiap hari 08.00–21.00</li>
          </ul>${p.category === "ac" ? `
          <div class="pd-install">
            <div class="pd-install-h"><b>Jasa Pasang AC</b><span class="pd-install-price">Hubungi kami untuk harga</span></div>
            <ul>
              <li>Jasa pasang</li>
              <li>Vakum</li>
              <li>Pipa + kabel + selang 3m</li>
              <li>Bracket outdoor</li>
            </ul>
            <a href="../pasang-ac.html" id="pdInstallBuy" class="btn btn-primary pd-install-buy">Beli dengan Jasa Pasang</a>
            <a href="../pasang-ac.html?mode=satuan" class="pd-install-wa">Atau beli jasa satuan ›</a>
            <script>
              (function () {
                var b = document.getElementById('pdInstallBuy');
                b.addEventListener('click', function () {
                  var t = document.getElementById('pdTitle'), s = document.getElementById('pdSub'), pk = document.querySelector('.pd-vbtn.on');
                  var u = '../pasang-ac.html?produk=' + encodeURIComponent((t ? t.textContent : '') + (s && s.textContent ? ' ' + s.textContent : ''));
                  if (pk) u += '&pk=' + encodeURIComponent(pk.textContent.trim());
                  b.href = u;
                });
              })();
            </script>
          </div>` : ""}
        </div>
      </div>
      <div id="pdSpecs">${v.specs}</div>
      <div id="pdDesc">${v.desc}</div>
${related.length ? `
      <div class="pd-section">
        <h2>Produk Serupa</h2>
        <div class="grid-4">
          ${related.map((x) => card(x)).join("\n          ")}
        </div>
      </div>
` : ""}    </div>
  </section>

  <div id="cta"></div>
  <div id="footer"></div>

  <script>window.__page = { active: 'produk', basePath: '../' };</script>
  <script src="../assets/partials.js"></script>
  <script>
    document.getElementById('pdGallery').addEventListener('click', function (ev) {
      var b = ev.target.closest('.pd-thumb');
      if (!b) return;
      document.getElementById('pdMain').src = b.dataset.src;
      document.querySelectorAll('.pd-thumb').forEach(function (x) { x.classList.toggle('on', x === b); });
    });
  </script>${seriesScript}
</body>
</html>
`;
}

// Page that sends an old per-product URL to its series page with the variant preselected.
function renderRedirectPage(p, seriesId) {
  const title = requireTitle(p);
  const to = `${seriesId}.html#${p.id}`;
  return `<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${esc(title)} — 23 Electronic</title>
  <meta name="robots" content="noindex">
  <meta http-equiv="refresh" content="0;url=${esc(to)}">
  <link rel="canonical" href="${esc(`${SITE_URL}/produk/${seriesId}.html`)}">
</head>
<body>
  <p>Membuka <a href="${esc(to)}">${esc(title)}</a>...</p>
  <script>location.replace(${JSON.stringify(to).replace(/</g, "\\u003c")});</script>
</body>
</html>
`;
}

// [{ id, html }]: one page per single product and per series, plus a redirect page
// for every product that belongs to a series.
export function renderDetailPages(products) {
  const entities = buildEntities(products);
  const pages = [];
  for (const e of entities) {
    pages.push({ id: e.id, html: renderDetailPage(e, entities) });
    if (e.series) for (const m of e.members) pages.push({ id: m.id, html: renderRedirectPage(m, e.id) });
  }
  return pages;
}
