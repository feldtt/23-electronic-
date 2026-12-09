// One detail page per product or series (produk/<id>.html), plus redirect pages for series members.
import { CATEGORY_PAGES, SITE_URL, noPhotoIcon, defaultMessage, esc, formatPrice, orderable, requireTitle, soldOut } from "./common.mjs";
import { allSoldOut, buildEntities, entityByOrder } from "./entities.mjs";
import { isLiterLabels, shortLabels } from "./labels.mjs";
import { WA_PATH, card } from "./cards.mjs";
import { installInfo } from "./pasang.mjs";

// Up to 4 other entities that share at least one sub-category, sold-out ones left out.
function relatedEntities(e, entities) {
  const mine = new Set(e.groups.map((g) => g.toLowerCase()));
  if (!mine.size) return [];
  return entities
    .filter((x) => x.id !== e.id && x.category === e.category && !allSoldOut(x))
    .map((x) => ({ x, shared: x.groups.filter((g) => mine.has(g.toLowerCase())).length }))
    .filter((r) => r.shared > 0)
    // Freezers are ordered by litres, so the nearest neighbours are the nearest sizes.
    .sort((a, b) => b.shared - a.shared || (e.category === "freezer" ? Math.abs(a.x.order - e.order) - Math.abs(b.x.order - e.order) : 0) || entityByOrder(a.x, b.x))
    .slice(0, 4)
    .map((r) => r.x);
}

// The parts of a detail page that change when another variant is picked.
// pasang = content/pasang-ac.json: AC pages show the install price for that size and type.
function view(p, isSeries = false, pasang = null) {
  const title = requireTitle(p);
  const model = String(p.model ?? "").trim();
  const sub = isSeries ? model : [model, String(p.variant ?? "").trim()].filter(Boolean).join(" · ");
  const price = formatPrice(p.price);
  // Excel/admin imports leave runs of \r before each \n; collapse them so the text keeps one line break per line.
  const description = String(p.description ?? "").replace(/\r+\n?/g, "\n").replace(/\n{3,}/g, "\n\n").trim();

  const gallery = p.photos.length
    ? `<div class="pd-main"><img id="pdMain" fetchpriority="high" src="${esc(p.photos[0])}" alt="${esc(p.alt || title)}"></div>
          ${p.photos.length > 1 ? `<div class="pd-thumbs">${p.photos.map((src, i) => `<button type="button" class="pd-thumb${i === 0 ? " on" : ""}" data-src="${esc(src)}" aria-label="Foto ${i + 1}"><img src="${esc(src)}" alt="" loading="lazy"></button>`).join("")}</div>` : ""}`
    : `<div class="pd-main pd-noimg">${noPhotoIcon(p.category)}</div>`;

  // No price yet: same wording as the cards, set as plain text (not link-styled).
  const priceBlock = price && p.listPrice
    ? `<div class="pd-price"><s class="pd-price-old">${formatPrice(p.listPrice)}</s> ${price} <span class="pd-save">Hemat ${formatPrice(p.discount)}</span></div>`
    : price
    ? `<div class="pd-price">${price}</div>`
    : `<div class="pd-price pd-price-ask">Cek harga via WA</div>`;
  const warrantyRow = p.specs.find((x) => /garansi/i.test(String(x.label)));
  const warranty = warrantyRow ? String(warrantyRow.value).trim() : "";
  // Ready (price, in stock, not "Cek gudang dulu") = Order; otherwise the visitor asks first.
  const cta = orderable(p) ? "Order via WhatsApp" : "Tanya stok & harga via WhatsApp";
  const barCta = orderable(p) ? "Order" : "Tanya via WA";
  const stockBlock = soldOut(p)
    ? `<div class="pd-stock out">Stok habis</div>
          <p class="pd-note">Tanya inden atau produk pengganti lewat WhatsApp.</p>`
    : p.stock > 0
      ? `<div class="pd-stock">Tersedia</div>`
      : "";
  // Phones show the first SPEC_PREVIEW rows; the rest open with "Lihat semua spesifikasi".
  const SPEC_PREVIEW = 6;
  const specs = p.specs.length ? `
      <div class="pd-section pd-specs${p.specs.length > SPEC_PREVIEW ? " is-long" : ""}">
        <h2>Spesifikasi${model ? ` <span class="pd-h2-sub">${esc(model)}</span>` : ""}</h2>
        <table class="spec-table"><tbody>
          ${p.specs.map((x, i) => `<tr${i >= SPEC_PREVIEW ? ' class="spec-more"' : ""}><th scope="row">${esc(x.label)}</th><td>${esc(x.value)}</td></tr>`).join("\n          ")}
        </tbody></table>${p.specs.length > SPEC_PREVIEW ? `
        <button type="button" class="spec-toggle" aria-expanded="false">Lihat semua spesifikasi (${p.specs.length})</button>` : ""}
      </div>
` : "";
  // "- item" lines become a real list; other lines stay paragraphs.
  const descHtml = (() => {
    const out = []; let list = [];
    const flush = () => { if (list.length) { out.push(`<ul>${list.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>`); list = []; } };
    for (const raw of description.split("\n")) {
      const line = raw.trim();
      if (!line) { flush(); continue; }
      const m = line.match(/^[-•*]\s*(.+)$/);
      if (m) list.push(m[1]); else { flush(); out.push(`<p>${esc(line)}</p>`); }
    }
    flush();
    return out.join("");
  })();
  const desc = description ? `
      <div class="pd-section">
        <h2>Deskripsi Produk</h2>
        <div class="pd-desc">${descHtml}</div>
      </div>
` : "";
  return {
    id: p.id, title, model, sub, price, description, gallery,
    priceHtml: `${priceBlock}\n          ${stockBlock}`,
    specs, desc, msg: defaultMessage(p), warranty, cta, barCta,
    install: p.category === "ac" ? installInfo(p, pasang) : null,
  };
}

function renderDetailPage(e, entities, pasang) {
  const isSeries = !!e.series;
  const p = e.lead;
  const v = view(p, isSeries, pasang);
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
            ${e.members.map((m, i) => `<button type="button" class="pd-vbtn${m === p ? " on" : soldOut(m) ? " off" : ""}" data-id="${esc(m.id)}" data-label="${esc(pdShort ? pdShort[i] : String(m.variant).trim())}" aria-pressed="${m === p ? "true" : "false"}" title="${esc(String(m.variant).trim())}${soldOut(m) ? ": stok habis" : ""}"${soldOut(m) && m !== p ? " disabled" : ""}>${esc(pdShort ? pdShort[i] : String(m.variant).trim())}</button>`).join("\n            ")}
          </div>` : "";

  const data = isSeries
    ? JSON.stringify(Object.fromEntries(e.members.map((m) => {
        const mv = view(m, true, pasang);
        return [m.id, { variant: String(m.variant).trim(), title: mv.title, sub: mv.sub, gallery: mv.gallery, price: mv.priceHtml, priceText: mv.price || "Cek harga via WA", specs: mv.specs, desc: mv.desc, msg: mv.msg, warranty: mv.warranty, cta: mv.cta, barCta: mv.barCta, install: mv.install }];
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
        document.getElementById('pdWarranty').textContent = v.warranty ? 'Garansi ' + v.warranty : 'Garansi resmi pabrik';
        if (v.install) { document.getElementById('pdInstallPrice').textContent = v.install.price; document.getElementById('pdInstallNote').textContent = v.install.note; }
        var btn = document.querySelector('.pd-vbtn[data-id="' + id + '"]');
        window.__pd.set({ msg: v.msg, product: v.title, cta: v.cta, bar: v.barCta, price: v.priceText, variant: btn ? btn.dataset.label : '', install: v.install ? v.install.price : '' });
        document.title = v.title + (btn ? ' ' + btn.dataset.label : '') + ' — 23 Electronic';
        document.querySelectorAll('.pd-vbtn').forEach(function (b) { var on = b.dataset.id === id; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on ? 'true' : 'false'); });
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
          <div id="pdPrice" aria-live="polite">
          ${v.priceHtml}
          </div>${p.category === "ac" ? `
          <label class="pd-opt">
            <input type="checkbox" id="pdInstall" checked>
            <span><b>Termasuk jasa pasang <em class="pd-opt-price" id="pdInstallPrice">${esc(v.install.price)}</em></b><small id="pdInstallNote">${esc(v.install.note)}</small></span>
          </label>` : ""}
          <a href="#" id="pdWa" class="btn btn-wa pd-wa wa-link" data-msg="${esc(v.msg)}" data-product="${esc(title)}"><svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="${WA_PATH}"/></svg><span id="pdWaLabel">${esc(v.cta)}</span></a>
          <p class="pd-note">Harga dan stok final dikonfirmasi admin via WhatsApp.</p>${p.category === "ac" ? `
          <a href="../pasang-ac.html" id="pdInstallCalc" class="pd-install-link">Hitung jasa pasang &amp; bahan tambahan ›</a>` : ""}
          <ul class="pd-trust">
            <li id="pdWarranty">${v.warranty ? `Garansi ${esc(v.warranty)}` : "Garansi resmi pabrik"}</li>
            <li>Bisa diantar hari yang sama (area Ciputat, tergantung pesanan)</li>
            <li>Cicilan DP 0% (admin Rp 200.000 flat) via Indodana, Kredivo, Akulaku, AEON, YES Credit, Shopee PayLater</li>
          </ul>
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

  <!-- Phones: product-aware bar replaces the generic floating "Chat Admin" button -->
  <div class="pd-bar" id="pdBar">
    <div class="pd-bar-info">
      <b>${esc(title)}</b>
      <span><span id="pdBarVariant"${isSeries ? "" : " hidden"}>${esc(isSeries ? (pdShort ? pdShort[e.members.indexOf(p)] : String(p.variant).trim()) : "")}</span><span id="pdBarPrice">${esc(v.price || "Cek harga via WA")}</span></span>
    </div>
    <a href="#" id="pdBarWa" class="btn btn-wa wa-link" data-msg="${esc(v.msg)}" data-product="${esc(title)}"><svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="${WA_PATH}"/></svg><span id="pdBarLabel">${esc(v.barCta)}</span></a>
  </div>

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
    // One state for the WhatsApp message: the buy button and the phone bar always send the same text.
    (function () {
      document.body.classList.add('pd-page');
      var wa = document.getElementById('pdWa'), lbl = document.getElementById('pdWaLabel'), inst = document.getElementById('pdInstall');
      var bar = document.getElementById('pdBar'), barWa = document.getElementById('pdBarWa');
      var barV = document.getElementById('pdBarVariant'), barP = document.getElementById('pdBarPrice'), barL = document.getElementById('pdBarLabel');
      var ip = document.getElementById('pdInstallPrice');
      var S = { msg: wa.dataset.msg, product: wa.dataset.product, cta: lbl.textContent, bar: barL.textContent, price: barP.textContent, variant: barV.textContent, install: ip ? ip.textContent : '' };
      function message() {
        if (!inst) return S.msg;
        return S.msg.replace(/[.\\s]+$/, '') + (inst.checked ? ', sekalian dengan jasa pasang' + (S.install ? ' (' + S.install.replace(/^\\+\\s*/, '') + ')' : '') + '.' :', unit saja tanpa jasa pasang.');
      }
      function render() {
        var m = message(), u = window.__waUrl ? window.__waUrl(m) : wa.href;
        [wa, barWa].forEach(function (a) { a.href = u; a.dataset.msg = m; a.dataset.product = S.product; a.target = '_blank'; a.rel = 'noopener'; });
        lbl.textContent = S.cta; barL.textContent = S.bar; barP.textContent = S.price; barV.textContent = S.variant; barV.hidden = !S.variant;
      }
      window.__pd = { set: function (o) { for (var k in o) S[k] = o[k]; render(); } };
      if (inst) inst.addEventListener('change', render);
      render();
      // The bar appears only while the main buy button is off screen.
      if ('IntersectionObserver' in window) new IntersectionObserver(function (es) { bar.classList.toggle('show', !es[0].isIntersecting); }).observe(wa);
      else bar.classList.add('show');
      var calc = document.getElementById('pdInstallCalc');
      if (calc) calc.addEventListener('click', function () {
        var t = document.getElementById('pdTitle'), s = document.getElementById('pdSub'), pk = document.querySelector('.pd-vbtn.on');
        var u = '../pasang-ac.html?produk=' + encodeURIComponent((t ? t.textContent : '') + (s && s.textContent ? ' ' + s.textContent : ''));
        if (pk) u += '&pk=' + encodeURIComponent(pk.textContent.trim());
        calc.href = u;
      });
      // Specs re-render on variant change, so the toggle is delegated.
      document.addEventListener('click', function (ev) {
        var t = ev.target.closest('.spec-toggle');
        if (!t) return;
        var sec = t.closest('.pd-specs'), open = sec.classList.toggle('open');
        t.setAttribute('aria-expanded', open ? 'true' : 'false');
        t.textContent = open ? 'Sembunyikan spesifikasi' : 'Lihat semua spesifikasi (' + sec.querySelectorAll('tr').length + ')';
      });
    })();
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
export function renderDetailPages(products, pasang = null) {
  const entities = buildEntities(products);
  const pages = [];
  for (const e of entities) {
    pages.push({ id: e.id, html: renderDetailPage(e, entities, pasang) });
    if (e.series) for (const m of e.members) pages.push({ id: m.id, html: renderRedirectPage(m, e.id) });
  }
  return pages;
}
