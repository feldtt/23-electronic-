// Category listing pages (sections + filter sidebar) and the home "Produk Unggulan" cards.
import { DEFAULT_GROUP, esc, pkValue } from "./common.mjs";
import { brandOf, buildEntities, entityByOrder } from "./entities.mjs";
import { LITER_BANDS, isSizeGroup, kgLabel, kgValue, literBand, literOf, pkLabel, tvRes, tvSize } from "./labels.mjs";
import { card } from "./cards.mjs";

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
  return ["ac", "mesin-cuci", "kulkas", "tv", "freezer"].includes(category) ? wrapFilters(out, items, category) : out;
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
  const tipeTitle = { ac: "Tipe AC", "mesin-cuci": "Tipe Mesin Cuci", kulkas: "Tipe Kulkas", tv: "Jenis TV", freezer: "Tipe Freezer" }[category];
  blocks += filterBlock("tipe", tipeTitle, sorted(tipes).map((t) => [t, `${t} (${tipes.get(t)})`]));
  if (category === "ac" || wash) {
    const pks = cnt((e) => e.members.map(wash ? kgLabel : pkLabel).filter(Boolean));
    const pkSort = wash ? (a, b) => kgValue(a) - kgValue(b) : (a, b) => pkValue(a) - pkValue(b);
    blocks += filterBlock(wash ? "kg" : "pk", wash ? "Kapasitas" : "Daya (PK)", sorted(pks, pkSort).map((p) => [p, `${p} (${pks.get(p)})`]));
  }
  if (category === "kulkas" || category === "freezer") {
    const lt = cnt((e) => e.members.map((m) => literBand(literOf(m))).filter(Boolean));
    const order = LITER_BANDS.map((b) => b[2]);
    blocks += filterBlock("lt", "Kapasitas (Liter)", sorted(lt, (a, b) => order.indexOf(a) - order.indexOf(b)).map((v) => [v, `${v} (${lt.get(v)})`]));
  }
  if (category === "tv") {
    const uk = cnt((e) => e.members.map(tvSize).filter(Boolean));
    const res = cnt((e) => e.members.map(tvRes).filter(Boolean));
    const resOrder = ["HD", "Full HD", "4K UHD"];
    blocks += filterBlock("uk", "Ukuran Layar", sorted(uk, (a, b) => a - b).map((u) => [u, `${u} inci (${uk.get(u)})`]));
    blocks += filterBlock("res", "Resolusi", sorted(res, (a, b) => resOrder.indexOf(a) - resOrder.indexOf(b)).map((r) => [r, `${r} (${res.get(r)})`]));
  }
  const noun = { ac: "AC", "mesin-cuci": "mesin cuci", kulkas: "kulkas", tv: "TV", freezer: "freezer" }[category];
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
  const catRank = (e) => { const i = ["ac", "kulkas", "mesin-cuci", "tv", "freezer"].indexOf(e.category); return i < 0 ? 99 : i; };
  const items = buildEntities(products).filter((e) => e.featured).sort((a, b) => catRank(a) - catRank(b) || entityByOrder(a, b)).slice(0, FEATURED_MAX);
  return items.length ? items.map((e) => card(e, "produk/")).join("\n          ") : null;
}

export function expandProductMarkers(html, products) {
  return html
    .replace(/<!--PRODUCTS:([a-z-]+)-->/g, (_, category) => renderCategory(products, category))
    .replace(/<!--FEATURED-->([\s\S]*?)<!--\/FEATURED-->/g, (_, fallback) => renderFeatured(products) ?? fallback);
}
