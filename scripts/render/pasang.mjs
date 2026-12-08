// Jasa pasang AC prices (owner, 2026-12-08) from content/pasang-ac.json. One source for the price tables
// (<!--PASANG:table-->), the Jasa Pasang AC calculator (<!--PASANG:json-->) and the install box on AC product pages.
// Sizes outside every band (3 PK) have no fixed price: "Hubungi kami".
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { esc, formatPrice, pkValue } from "./common.mjs";

export function loadPasang(repoRoot) {
  const file = path.join(repoRoot, "content", "pasang-ac.json");
  return existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : null;
}

export const isInverter = (title) => /inverter/i.test(String(title ?? ""));

// pk: number (0.5, 1, 1.5 ...). null when there is no fixed price for that size.
export function pasangFor(cfg, pk, inverter) {
  const band = cfg?.bands.find((b) => pk >= b.min_pk && pk <= b.max_pk);
  if (!band) return null;
  const k = inverter ? "inverter" : "standard";
  return { band, price: band.price[k], perMeter: band.per_meter[k], pipe: band.pipe, included: cfg.included_m };
}

// Size of an AC product: its variant ("1 PK"), else the "<n> PK" in its title.
export const pkOf = (p) => pkValue(String(p.variant ?? "").trim() || (String(p.title).match(/(\d+(?:[.,]\d+)?(?:\s*\/\s*\d+)?)\s*PK/i) || [])[1]);

// The "Termasuk jasa pasang" box on an AC product page: price label + what the package holds.
export function installInfo(p, cfg) {
  const inv = isInverter(p.title);
  const r = pasangFor(cfg, pkOf(p), inv);
  const m = cfg?.included_m ?? 3;
  if (!r) return { price: "", note: `Jasa pasang, vakum, pipa + kabel + selang ${m} m, bracket outdoor. Biaya dikonfirmasi admin.` };
  return {
    price: `+ ${formatPrice(r.price)}`,
    note: `Paket ${r.band.label} ${inv ? "Inverter" : "Standard"}: jasa pasang, vakum, pipa ${r.pipe} + kabel + selang ${m} m, bracket outdoor, duct tape. Lebih dari ${m} m: ${formatPrice(r.perMeter)}/meter.`,
  };
}

export function renderPasangTable(cfg) {
  if (!cfg) return "";
  const m = cfg.included_m;
  const rows = cfg.bands.flatMap((b) => [
    `<tr><td>Paket pasang ${esc(b.label)}<br><small>Pipa ${esc(b.pipe)}, ${m} m</small></td><td class="price-cell">${formatPrice(b.price.standard)}</td><td class="price-cell">${formatPrice(b.price.inverter)}</td></tr>`,
    `<tr><td>Tambahan pipa per meter (${esc(b.label)})<br><small>Mulai meter ke-${m + 1}</small></td><td class="price-cell">${formatPrice(b.per_meter.standard)}</td><td class="price-cell">${formatPrice(b.per_meter.inverter)}</td></tr>`,
  ]);
  rows.push(`<tr><td>AC 3 PK</td><td class="price-cell" colspan="2">Hubungi kami</td></tr>`);
  return `<table class="price-table pasang-table">
            <thead><tr><th>Jasa pasang AC</th><th>AC Standard</th><th>AC Inverter</th></tr></thead>
            <tbody>
              ${rows.join("\n              ")}
            </tbody>
          </table>
          <p class="pasang-inc">Paket termasuk: ${cfg.includes.map((s) => esc(s.charAt(0).toLowerCase() + s.slice(1))).join(", ")}.</p>`;
}

// For the calculator page, inside <script type="application/json">.
export const pasangJson = (cfg) => JSON.stringify(cfg ?? null).replace(/</g, "\\u003c");
