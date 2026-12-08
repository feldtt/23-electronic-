// Category listing pages (sections + filter sidebar) and the home "Produk Unggulan" cards.
import { DEFAULT_GROUP, esc, pkValue } from "./common.mjs";
import { TYPE_PREFIX, brandOf, buildEntities, entityByOrder } from "./entities.mjs";
import { LITER_BANDS, isSizeGroup, kgLabel, kgValue, literBand, literOf, pkLabel, tvRes, tvSize } from "./labels.mjs";
import { card } from "./cards.mjs";
import { pasangJson, renderPasangTable } from "./pasang.mjs";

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
    // `group` may be a string (old files) or an array (multiple sub-categories). A product is listed once, under
    // its FIRST sub-category; the others (e.g. "Inverter") only feed the filter and search, so it never shows twice.
    for (const g of sized ? [sizeOf(e) >= 99 ? (tv && e.groups.find((g) => !isSizeGroup(g))) || "Lainnya" : wash ? `${String(sizeOf(e)).replace(".", ",")} kg` : `${sizeOf(e)} Inch`] : [e.groups[0] || DEFAULT_GROUP[category] || "Produk"]) {
      if (!groups.has(g)) groups.set(g, []);
      groups.get(g).push(e);
    }
  }
  if (groups.size === 0) {
    return `<p style="color:var(--muted);">Daftar produk sedang diperbarui. Hubungi admin via WhatsApp untuk stok terbaru.</p>`;
  }

  let first = true;
  let shown = 0; // the first 3 cards are above the fold: their photos load first
  let out = "";
  for (const [name, list] of groups) {
    const style = first ? "margin-bottom:16px;" : "margin-top:40px;margin-bottom:16px;";
    out += `<h2 style="${style}">${esc(name)}</h2>\n          <div class="grid-3">\n            ${list.map((e) => card(e, "", shown++ < 3)).join("\n            ")}\n          </div>\n          `;
    first = false;
  }
  // Every listing gets the filter (also categories added later): a sidebar on wide screens, a bottom sheet on phones.
  return wrapFilters(out, items, category);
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
  const tipeTitle = { ac: "Tipe AC", "mesin-cuci": "Tipe Mesin Cuci", kulkas: "Tipe Kulkas", tv: "Jenis", freezer: "Tipe Freezer", "elektronik-rumah": "Jenis Produk" }[category] || "Tipe";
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
  const noun = { ac: "AC", "mesin-cuci": "mesin cuci", kulkas: "kulkas", tv: "TV atau audio", freezer: "freezer" }[category] || "produk";
  return `<div class="flt-layout">
          <div class="flt-bg" id="fltBg" hidden></div>
          <aside class="flt" id="flt" aria-labelledby="fltTitle">
            <div class="flt-head"><strong id="fltTitle">Filter</strong><button type="button" class="flt-reset" id="fltReset">Reset</button><button type="button" class="flt-x" id="fltX" aria-label="Tutup filter">&times;</button></div>
            <div class="flt-body">${blocks}</div>
            <div class="flt-foot"><button type="button" class="flt-reset2" id="fltReset2">Reset</button><button type="button" class="flt-apply" id="fltApply">Lihat <span id="fltN">${items.length}</span> produk</button></div>
          </aside>
          <div class="flt-main">
            <div class="flt-bar" id="fltBar">
            <button type="button" class="flt-toggle" id="fltToggle" aria-controls="flt" aria-expanded="false"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M4 6h16M7 12h10M10 18h4"/></svg>Filter<b id="fltBadge" hidden></b></button>
            <div class="flt-active" id="fltActive"></div>
            </div>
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
            var on = boxes.filter(function (b) { return b.checked; }).length;
            document.getElementById('fltCount').textContent = on ? shown + ' produk ditemukan' : '';
            document.getElementById('fltN').textContent = shown;
            var badge = document.getElementById('fltBadge');
            badge.hidden = !on; badge.textContent = on;
            // Active filters as chips next to the Filter button (× removes one); with any filter on, the bar
            // sticks to the top on phones (under the header while it shows).
            var act = document.getElementById('fltActive');
            act.textContent = '';
            boxes.forEach(function (b) {
              if (!b.checked) return;
              var chip = document.createElement('button');
              chip.type = 'button';
              chip.className = 'flt-chip';
              var name = (b.nextElementSibling ? b.nextElementSibling.textContent : b.value).replace(/\\s*\\(\\d+\\)\\s*$/, '');
              chip.textContent = name;
              chip.setAttribute('aria-label', 'Hapus filter ' + name);
              chip.addEventListener('click', function () { b.checked = false; update(); });
              act.appendChild(chip);
            });
            document.getElementById('fltBar').classList.toggle('on', on > 0);
          }
          // The result list gets shorter than the page was, so the browser would clamp the scroll and the
          // sticky filter panel would jump. Keep the panel where it is: bring the top of the layout to the
          // sticky offset, so the results start next to the panel.
          var layout = root.closest('.flt-layout');
          // Phones: the filter is a sheet that slides up from the bottom; the list behind updates live
          // and "Lihat N produk" closes it and goes to the top of the results.
          var sheetMq = window.matchMedia('(max-width: 720px)');
          var bg = document.getElementById('fltBg'), toggle = document.getElementById('fltToggle');
          function setOpen(on) {
            root.classList.toggle('open', on);
            bg.hidden = !on;
            toggle.setAttribute('aria-expanded', on ? 'true' : 'false');
            document.documentElement.classList.toggle('flt-lock', on);
            if (on) { root.setAttribute('role', 'dialog'); root.setAttribute('aria-modal', 'true'); document.getElementById('fltX').focus({ preventScroll: true }); }
            else { root.removeAttribute('role'); root.removeAttribute('aria-modal'); }
            // the phone back gesture closes the sheet (history entry from partials.js)
            var ov = window.__overlay;
            if (ov) { if (on) ov.open('flt', function () { setOpen(false); }); else ov.closed('flt'); }
          }
          function toResults() {
            // phones: scrolling up brings the sticky header back, so leave room for it
            var hdr = document.getElementById('header');
            var off = sheetMq.matches && hdr ? hdr.offsetHeight + 8 : 90;
            var top = layout.getBoundingClientRect().top;
            if (top < off) window.scrollTo(0, window.scrollY + top - off);
          }
          function update() {
            apply();
            if (!root.classList.contains('open')) toResults();
          }
          function reset() { boxes.forEach(function (b) { b.checked = false; }); update(); }
          boxes.forEach(function (b) { b.addEventListener('change', update); });
          document.getElementById('fltReset').addEventListener('click', reset);
          document.getElementById('fltReset2').addEventListener('click', reset);
          toggle.addEventListener('click', function () { setOpen(!root.classList.contains('open')); });
          document.getElementById('fltX').addEventListener('click', function () { setOpen(false); toggle.focus(); });
          bg.addEventListener('click', function () { setOpen(false); });
          document.getElementById('fltApply').addEventListener('click', function () { setOpen(false); toResults(); });
          document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && root.classList.contains('open')) { setOpen(false); toggle.focus(); } });
          sheetMq.addEventListener('change', function () { if (!sheetMq.matches) setOpen(false); });
          window.addEventListener('pageshow', function () { setOpen(false); });
          apply();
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

// "Merek yang biasa tersedia": the brands with the most products (all categories, or one), from the catalogue,
// so the list only names brands the shop really lists. Each links to the search for that brand.
export const BRANDS_MAX = 5;
const SEARCH_WORD = { ac: "ac", kulkas: "kulkas", freezer: "freezer", "mesin-cuci": "mesin cuci", tv: "tv", "elektronik-rumah": "elektronik rumah" };
export function topBrands(products, category = "all") {
  const m = new Map(); // key -> { n, names: Map(spelling -> count) }
  for (const p of products) {
    if (category !== "all" && p.category !== category) continue;
    const key = brandOf(p.title);
    if (!key) continue;
    const word = String(p.title).trim().replace(TYPE_PREFIX, "").split(/\s+/)[0];
    const b = m.get(key) || { n: 0, names: new Map() };
    b.n++;
    if (word.toLowerCase() === key) b.names.set(word, (b.names.get(word) || 0) + 1);
    m.set(key, b);
  }
  return [...m].sort((a, b) => b[1].n - a[1].n || a[0].localeCompare(b[0])).slice(0, BRANDS_MAX).map(([key, b]) => {
    const name = [...b.names].sort((x, y) => y[1] - x[1])[0]?.[0] || key.toUpperCase();
    return { key, name, count: b.n };
  });
}
export function renderBrands(products, category, tag) {
  const root = category === "all" ? "" : "../";
  return topBrands(products, category).map(({ name }) => {
    const q = category === "all" ? name : `${SEARCH_WORD[category] || category} ${name}`;
    const a = `<a href="${root}cari.html?q=${encodeURIComponent(q)}"${tag === "chip" ? ' class="brand-chip"' : ""}>${esc(name)}</a>`;
    return tag === "li" ? `<li>${a}</li>` : a;
  }).join("");
}

// pasang = content/pasang-ac.json (loadPasang), for the install price markers.
export function expandProductMarkers(html, products, pasang = null) {
  return html
    .replace(/<!--PASANG:table-->/g, () => renderPasangTable(pasang))
    .replace(/<!--PASANG:json-->/g, () => pasangJson(pasang))
    .replace(/<!--BRANDS:([a-z-]+):(li|chip)-->/g, (_, category, tag) => renderBrands(products, category, tag))
    .replace(/<!--PRODUCTS:([a-z-]+)-->/g, (_, category) => renderCategory(products, category))
    .replace(/<!--FEATURED-->([\s\S]*?)<!--\/FEATURED-->/g, (_, fallback) => renderFeatured(products) ?? fallback);
}
