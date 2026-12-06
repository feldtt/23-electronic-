// Short labels read from a product's title/specs: PK, kg, litres, TV size and resolution, variant chips.
import { groupsOf, pkValue } from "./common.mjs";

// Washer capacity ("8 kg") from variant, model, title or the spec table.
export function kgLabel(m) {
  const src = [m.variant, m.model, m.title, ...(m.specs || []).filter((x) => /kapasitas/i.test(x.label)).map((x) => x.value)];
  for (const t of src) {
    const r = String(t ?? "").match(/(\d+(?:[.,]\d+)?)\s*kg/i);
    if (r) return `${r[1].replace(".", ",")} kg`;
  }
  return "";
}
export const kgValue = (l) => parseFloat(String(l).replace(",", ".")) || 99;

// Kulkas / showcase / freezer: total litres from the first "Kapasitas ..." spec row that is about the whole unit
// ("Kapasitas", "Kapasitas Total", "Kapasitas (Gross / Netto)"; not freezer/chiller/beku/simpan rows).
// "1.050 Liter" -> 1050, "202 / 187 Liter" -> 202 (gross), "Bruto 222 L / Netto 205 L" -> 222.
export function literOf(m) {
  const row = (m.specs || []).find((x) => /^kapasitas/i.test(x.label) && !/freezer|kulkas|chiller|beku|simpan/i.test(x.label) && /\d\s*(?:l\b|liter)/i.test(x.value));
  const n = row && String(row.value).match(/(\d{1,3}(?:\.\d{3})+|\d+)/);
  return n ? Number(n[1].replace(/\./g, "")) : null;
}
export const LITER_BANDS = [[0, 199, "< 200 L"], [200, 399, "200 - 399 L"], [400, 599, "400 - 599 L"], [600, 899, "600 - 899 L"], [900, Infinity, "900 L ke atas"]];
export const literBand = (n) => (n == null ? "" : (LITER_BANDS.find(([lo, hi]) => n >= lo && n <= hi) || [])[2] || "");

// TV filters: screen size ("43") from the Ukuran Layar spec or the "43\"" group, resolution bucket from the Resolusi spec.
const specOf = (m, re) => ((m.specs || []).find((x) => re.test(String(x.label).trim())) || {}).value ?? "";
export const isSizeGroup = (g) => /^\d+\s*(?:"|”|″|inci|inch)$/i.test(String(g).trim());
export function tvSize(m) {
  const r = String(specOf(m, /^ukuran layar$/i)).match(/(\d+)/) || (groupsOf(m).find(isSizeGroup) || "").match(/(\d+)/);
  return r ? r[1] : "";
}
export function tvRes(m) {
  const v = String(specOf(m, /^resolusi$/i)).toLowerCase();
  if (!v) return "";
  if (/4k|uhd|3840/.test(v)) return "4K UHD";
  if (/full\s*hd|1920/.test(v)) return "Full HD";
  if (/hd/.test(v) || /1366/.test(v)) return "HD";
  return "";
}

export function pkLabel(m) {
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
export function shortLabels(members) {
  const base = baseShortLabels(members);
  if (base && base.every((l, i) => /^\d{2,3}$/.test(l) && l === literNumber(members[i]))) return base.map((l) => `${l} L`);
  return base;
}
export const isLiterLabels = (labels) => !!labels && labels.every((l) => /^\d+ L$/.test(l));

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
