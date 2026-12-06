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
export function entityTitle(e) {
  const t = requireTitle(e.lead);
  if (e.category !== "mesin-cuci" || !e.series) return t;
  const kgs = e.members.map((m) => parseFloat(kgLabel(m).replace(",", "."))).filter((n) => n > 0);
  const lo = Math.min(...kgs), hi = Math.max(...kgs);
  if (!kgs.length || lo === hi) return t;
  const fmt = (n) => String(n).replace(".", ",");
  return t.replace(/\d+(?:,\d+)?\s*Kg/i, `${fmt(lo)} - ${fmt(hi)} Kg`);
}
export const entityByOrder = (a, b) => a.order - b.order || entityTitle(a).localeCompare(entityTitle(b));
export const allSoldOut = (e) => e.members.every(soldOut);
export const minPrice = (e) => {
  const prices = e.members.map((m) => Math.round(Number(m.price))).filter((n) => Number.isFinite(n) && n > 0);
  return prices.length ? Math.min(...prices) : null;
};
export const maxPrice = (e) => {
  const prices = e.members.map((m) => Math.round(Number(m.price))).filter((n) => Number.isFinite(n) && n > 0);
  return prices.length ? Math.max(...prices) : null;
};

export const brandOf = (t) => { const b = String(t).trim().split(/\s+/)[0].toLowerCase(); return b === "mitsubishi" ? "mhi" : b; };
