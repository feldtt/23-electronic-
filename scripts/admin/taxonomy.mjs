// Saved categories / sub-categories (content/taxonomy.json), so new ones are reusable before any product uses them.
import { readFileSync, writeFileSync } from "node:fs";
import { fail } from "./http.mjs";
import { taxonomyFile } from "./paths.mjs";
import { groupList, listProducts, rewriteProducts, slugify } from "./products.mjs";

export const BUILTIN_CATS = ["ac", "kulkas", "mesin-cuci", "tv", "freezer", "elektronik-rumah"];
const writeTaxonomy = (t) => writeFileSync(taxonomyFile, JSON.stringify(t, null, 2) + "\n");

export function readTaxonomy() {
  try { const t = JSON.parse(readFileSync(taxonomyFile, "utf8")); return { categories: t.categories ?? [], groups: t.groups ?? [] }; }
  catch { return { categories: [], groups: [] }; }
}
export function addTaxonomy(type, name) {
  name = String(name ?? "").trim().slice(0, 80);
  if (!name) throw fail(400, "Name is required");
  const t = readTaxonomy();
  if (type === "category") {
    const v = slugify(name);
    if (!v) throw fail(400, "Invalid category name");
    if (!t.categories.some((c) => c.v === v)) t.categories.push({ v, l: name });
  } else if (type === "group") {
    if (!t.groups.some((g) => g.toLowerCase() === name.toLowerCase())) t.groups.push(name);
  } else throw fail(400, "Invalid type");
  writeTaxonomy(t);
  return t;
}
export function renameTaxonomy(type, from, to) {
  to = String(to ?? "").trim().slice(0, 80);
  if (!to) throw fail(400, "New name is required");
  const t = readTaxonomy();
  if (type === "category") {
    if (slugify(from) !== from) throw fail(400, "Invalid category");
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
  } else throw fail(400, "Invalid type");
  writeTaxonomy(t);
  return t;
}
export function deleteTaxonomy(type, name) {
  const t = readTaxonomy();
  if (type === "category") {
    if (BUILTIN_CATS.includes(name)) throw fail(400, "Built-in categories have a website page and cannot be deleted");
    const used = listProducts().filter((p) => p.category === name).length;
    if (used) throw fail(400, `Still used by ${used} products. Move or delete those products first.`);
    t.categories = t.categories.filter((c) => c.v !== name);
  } else if (type === "group") {
    const same = (a) => a.toLowerCase() === String(name).toLowerCase();
    rewriteProducts((p) => {
      const g = groupList(p);
      return g.some(same) ? { ...p, group: g.filter((x) => !same(x)) } : null;
    });
    t.groups = t.groups.filter((x) => !same(x));
  } else throw fail(400, "Invalid type");
  writeTaxonomy(t);
  return t;
}
