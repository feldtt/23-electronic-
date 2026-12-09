// Groups products into entities: one per card or page (a series of variants, or a single product).
import { RESERVED_IDS, byPk, groupsOf, isShown, requireTitle, slugify, soldOut, unionGroups } from "./common.mjs";
import { kgLabel } from "./labels.mjs";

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
      // Lead = first size in stock: the card and the page open on it. Sold-out sizes stay as greyed-out chips.
      id: slug, series: name, members, lead: members.find((m) => !soldOut(m)) || members[0], category: members[0].category,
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
export function entityTitle(e) {
  const t = requireTitle(e.lead);
  if (!e.series) return t;
  // Series card title: a size range when the members differ (fridges in litres, washers in kg).
  if (e.category === "kulkas") {
    const ls = e.members.map((m) => Number((String(m.title).match(/(\d+)L$/) || [])[1])).filter((n) => n > 0);
    const lo = Math.min(...ls), hi = Math.max(...ls);
    return ls.length && lo !== hi ? t.replace(/\d+L$/, `${lo} - ${hi}L`) : t;
  }
  // AC: members are sorted by PK, so "AC Daikin 1/2 PK Inverter" becomes "AC Daikin 1/2 - 2,5 PK Inverter".
  if (e.category === "ac") {
    const pk = (m) => String(m.variant ?? "").trim().replace(/\s*PK$/i, "");
    const lo = pk(e.members[0]), hi = pk(e.members[e.members.length - 1]);
    return lo && hi && lo !== hi ? t.replace(new RegExp(`(^| )${lo.replace(/[/]/g, "\\/")} PK `), `$1${lo} - ${hi} PK `) : t;
  }
  if (e.category !== "mesin-cuci") return t;
  const kgs = e.members.map((m) => parseFloat(kgLabel(m).replace(",", "."))).filter((n) => n > 0);
  const lo = Math.min(...kgs), hi = Math.max(...kgs);
  if (!kgs.length || lo === hi) return t;
  const fmt = (n) => String(n).replace(".", ",");
  return t.replace(/\d+(?:,\d+)?\s*Kg/i, `${fmt(lo)} - ${fmt(hi)} Kg`);
}
export const entityByOrder = (a, b) => a.order - b.order || entityTitle(a).localeCompare(entityTitle(b));
export const allSoldOut = (e) => e.members.every(soldOut);
// Price range of the sizes in stock (all sizes when every one is sold out).
const pricesOf = (e) => {
  const inStock = e.members.filter((m) => !soldOut(m));
  return (inStock.length ? inStock : e.members).map((m) => Math.round(Number(m.price))).filter((n) => Number.isFinite(n) && n > 0);
};
export const minPrice = (e) => { const p = pricesOf(e); return p.length ? Math.min(...p) : null; };
export const maxPrice = (e) => { const p = pricesOf(e); return p.length ? Math.max(...p) : null; };

// Brand = first word of the title, skipping a leading type word ("Kulkas Sharp 2 Pintu 205L" -> "sharp").
// "Dispenser Sharp Galon Bawah" -> "sharp" too.
export const TYPE_PREFIX = /^(kulkas|showcase|freezer|ac|tv|mesin cuci|dispenser|air cooler|air purifier|kompor gas|kompor|speaker|soundbar)\s+/i;
export const brandOf = (t) => { const b = String(t).trim().replace(TYPE_PREFIX, "").split(/\s+/)[0].toLowerCase(); return b === "mitsubishi" ? "mhi" : b; };
