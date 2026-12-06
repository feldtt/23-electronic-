// Shared header / footer / sticky WA for 23 Electronic. GENERATED from mockup/toko-23/assets/partials/*.js
// Each page sets: window.__page = { active: 'home'|'produk'|'jasa'|'tentang'|'kontak'|'faq'|'review', basePath: '' or '../' }

(function () {
  // Settings (WhatsApp number, links), the active-page helpers, and the all-categories panel.
  const page = window.__page || { active: '', basePath: '' };
  const base = page.basePath || '';
  const waNumber = '628111523239'; // real — owner WhatsApp
  const sourcePage = page.active || 'unknown';
  const waMsg = encodeURIComponent(`Halo 23 Electronic, saya mau tanya stok/harga/service. [src:${sourcePage}]`);
  const waLink = `https://wa.me/${waNumber}?text=${waMsg}`;
  const mapsLink = 'https://share.google/0QVk0UbpNqSYhuXnu';
  const telLink = 'tel:+628111523239';

  // On a category page (AC, Kulkas, ...) highlight that category, not "Semua Produk"
  const catMatch = location.pathname.match(/\/produk\/(ac|kulkas|freezer|mesin-cuci|tv-dan-elektronik-rumah)(\.html)?\/?$/);
  const cat = catMatch ? catMatch[1] : '';
  const isActive = (k) => (k === 'produk' && cat) ? '' : (page.active === k ? ' active' : '');
  const isCat = (c) => cat === c ? ' class="active"' : '';

  // ===== Top utility bar =====
  // Retired 2026-12: address, hours and phone now sit in the header (header-info + phone button);
  // Kontak, FAQ and Garansi are in the sub-nav and footer. Pages still have an empty #topbar slot.
  const topbar = '';
  const phoneIcon = '<svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M20 15.5c-1.25 0-2.45-.2-3.57-.57a1.02 1.02 0 0 0-1.02.24l-2.2 2.2a15.07 15.07 0 0 1-6.59-6.59l2.2-2.2a1 1 0 0 0 .25-1A11.36 11.36 0 0 1 8.5 4a1 1 0 0 0-1-1H4a1 1 0 0 0-1 1c0 9.39 7.61 17 17 17a1 1 0 0 0 1-1v-3.5a1 1 0 0 0-1-1z"/></svg>';
  const pinIcon = '<svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 2C8.13 2 5 5.13 5 9c0 5.25 7 13 7 13s7-7.75 7-13c0-3.87-3.13-7-7-7zm0 9.5a2.5 2.5 0 1 1 0-5 2.5 2.5 0 0 1 0 5z"/></svg>';

  // ===== All-categories panel (grid icon left of the search box, desktop) =====
  // Everything that left the sub-nav lives here, so the bar itself only shows the main categories.
  const q = (query, g) => `${base}cari.html?q=${encodeURIComponent(query)}${g ? `&g=${encodeURIComponent(g)}` : ''}`;
  const CAT_COLS = [
    ['AC', `${base}produk/ac.html`, [['AC Standard', q('ac', 'Standard')], ['AC Inverter', q('ac', 'Inverter')], ['Kalkulator PK', `${base}kalkulator-pk.html`]]],
    ['Kulkas', `${base}produk/kulkas.html`, [['Kulkas 1 Pintu', q('kulkas', 'Kulkas 1 Pintu')], ['Kulkas 2 Pintu', q('kulkas', 'Kulkas 2 Pintu')], ['Showcase', q('kulkas showcase')]]],
    ['Freezer', `${base}produk/freezer.html`, [['Chest Freezer 1 Pintu', q('freezer', 'Chest Freezer 1 Pintu')], ['Chest Freezer 2 Pintu', q('freezer', 'Chest Freezer 2 Pintu')]]],
    ['Mesin Cuci', `${base}produk/mesin-cuci.html`, [['1 Tabung (Top Loading)', q('mesin cuci', 'Top Loading')], ['2 Tabung (Twin Tube)', q('mesin cuci', 'Twin Tube')]]],
    ['TV & Elektronik', `${base}produk/tv-dan-elektronik-rumah.html`, [['Smart TV', q('tv', 'Smart TV')], ['Google TV', q('tv', 'Google TV')], ['Digital TV', q('tv', 'Digital TV')]]],
  ];
  const ico = (d) => `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
  const MORE = [
    ['Semua Produk', `${base}produk/index.html`, ico('<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>')],
    ['Jasa Service', `${base}jasa-service/index.html`, ico('<path d="M14.7 6.3a4 4 0 0 0-5.4 5.4L3 18l3 3 6.3-6.3a4 4 0 0 0 5.4-5.4l-2.5 2.5-2.4-.6-.6-2.4z"/>')],
    ['Area Layanan', `${base}area-layanan/index.html`, ico('<path d="M12 21s-7-6.2-7-11a7 7 0 0 1 14 0c0 4.8-7 11-7 11z"/><circle cx="12" cy="10" r="2.5"/>')],
    ['Promo', `${base}promo/index.html`, ico('<path d="M20.6 13.4 13.4 20.6a2 2 0 0 1-2.8 0L3 13V3h10l7.6 7.6a2 2 0 0 1 0 2.8z"/><circle cx="7.5" cy="7.5" r="1.5"/>')],
    ['Review', `${base}review-dan-testimoni.html`, ico('<path d="m12 3 2.8 5.7 6.2.9-4.5 4.4 1 6.2L12 17.3 6.5 20.2l1-6.2L3 9.6l6.2-.9z"/>')],
    ['Tentang Toko', `${base}tentang-toko-23.html`, ico('<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/>')],
    ['FAQ', `${base}faq.html`, ico('<circle cx="12" cy="12" r="9"/><path d="M9.5 9a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .9-1 1.6V14M12 17h.01"/>')],
    ['Lokasi Toko', `${base}kontak-lokasi.html`, ico('<path d="M3 9.5 12 4l9 5.5V20H3z"/><path d="M9 20v-6h6v6"/>')],
  ];
  const catPanel = `
          <div class="hcat" id="hcat">
            <button type="button" class="hcat-btn" id="hcatBtn" aria-label="Semua kategori" aria-haspopup="true" aria-expanded="false" aria-controls="hcatPanel" title="Semua kategori">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><rect x="3" y="3" width="8" height="8" rx="2.2"/><rect x="13" y="3" width="8" height="8" rx="2.2" opacity=".55"/><rect x="3" y="13" width="8" height="8" rx="2.2"/><rect x="13" y="13" width="8" height="8" rx="2.2"/></svg>
            </button>
            <div class="hcat-panel" id="hcatPanel">
              <div class="hcat-h">Kategori produk</div>
              <div class="hcat-cols">${CAT_COLS.map(([t, u, subs]) => `<div><a class="hcat-t" href="${u}">${t.replace('&', '&amp;')}</a>${subs.map(([l, h]) => `<a href="${h}">${l}</a>`).join('')}</div>`).join('')}</div>
              <div class="hcat-h">Lainnya</div>
              <div class="hcat-more">${MORE.map(([l, h, i]) => `<a href="${h}">${i}<span>${l}</span></a>`).join('')}</div>
            </div>
          </div>`;

  // HTML-escape catalogue text before it goes into innerHTML.
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  // The search index (public/assets/search-index.json), fetched once and shared by the search box and the menus.
  let indexPromise = null;
  const loadIndex = () => indexPromise || (indexPromise = fetch('/assets/search-index.json').then((r) => r.json()).catch(() => []));

  // Header, sub-nav, CTA strip, footer and sticky WhatsApp markup, injected into the page slots.
  // ===== Main header =====
  const header = `
    <header class="header">
      <div class="container header-inner">
        <a href="${base}index.html" class="logo" aria-label="23 Electronic">
          <img src="/assets/uploads/logo-23-electronic.png" alt="23 Electronic" class="logo-img" width="180" height="56" />
        </a>
        ${catPanel}
        <div class="header-search">
          <input class="hs-input" type="text" placeholder="Cari produk: AC, Kulkas, Mesin Cuci..." aria-label="Cari produk" id="hsInput" />
          <a class="hs-btn" href="${waLink}" target="_blank" rel="noopener" id="hsBtn">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><path d="M15.5 14h-.79l-.28-.27a6.5 6.5 0 1 0-.7.7l.27.28v.79l5 4.99L20.49 19l-4.99-5zm-6 0A4.5 4.5 0 1 1 14 9.5 4.5 4.5 0 0 1 9.5 14z"/></svg>
            Cari
          </a>
        </div>
        <div class="header-actions">
          <a href="${base}kontak-lokasi.html" class="header-info">
            <strong>Buka 08.00–21.00</strong>
            <span>${pinIcon}Jl. Dewi Sartika, Ciputat</span>
          </a>
          <a href="${telLink}" class="header-call" aria-label="Telepon toko 0811-1523-239" title="0811-1523-239">${phoneIcon}</a>
          <a href="${waLink}" class="nav-cta" target="_blank" rel="noopener">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><path d="M17.5 14.4c-.3-.1-1.7-.8-2-.9-.3-.1-.5-.1-.7.1l-1 1.1c-.2.2-.4.2-.6.1-.9-.4-1.7-.9-2.5-1.6-.7-.6-1.2-1.4-1.6-2.2-.2-.3 0-.5.1-.6l.4-.5c.1-.2.2-.3.3-.5 0-.2 0-.3-.1-.5l-1-2.2c-.2-.5-.4-.5-.7-.5h-.5c-.2 0-.5.2-.7.4-.9.9-1.4 2.1-1.4 3.3.1 1.5.7 3 1.6 4.2 1.7 2.4 3.9 4.2 6.5 5.2.7.3 1.3.5 2 .6.7.1 1.3.1 2 0 .8-.1 1.6-.7 2.1-1.4.3-.4.4-.9.5-1.4v-.6c0-.1-.2-.2-.5-.3zM12 0C5.4 0 0 5.4 0 12c0 2.1.6 4.1 1.6 5.9L0 24l6.3-1.6c1.7.9 3.7 1.4 5.7 1.4 6.6 0 12-5.4 12-12S18.6 0 12 0z"/></svg>
            <span class="nav-cta-text">Chat Admin</span>
          </a>
          <button class="menu-toggle" aria-label="Menu" onclick="document.getElementById('mainSubnav').classList.toggle('open')">☰</button>
        </div>
      </div>
    </header>
  `;

  // ===== Sub-nav with categories =====
  const subnav = `
    <nav class="subnav" id="mainSubnav">
      <div class="container">
        <a href="${base}index.html" class="${isActive('home')}">Beranda</a>
        <a href="${base}produk/index.html" class="${isActive('produk')}">Semua Produk</a>
        <div class="nav-dd" id="ddAc"><a href="${base}produk/ac.html"${isCat('ac')}>AC <span class="dd-caret">&#9662;</span></a><div class="dd-panel" id="ddAcPanel"></div></div>
        <div class="nav-dd" id="ddKulkas"><a href="${base}produk/kulkas.html"${isCat('kulkas')}>Kulkas <span class="dd-caret">&#9662;</span></a><div class="dd-panel" id="ddKulkasPanel"></div></div>
        <a href="${base}produk/freezer.html"${isCat('freezer')}>Freezer</a>
        <a href="${base}produk/mesin-cuci.html"${isCat('mesin-cuci')}>Mesin Cuci</a>
        <a href="${base}produk/tv-dan-elektronik-rumah.html"${isCat('tv-dan-elektronik-rumah')}>TV &amp; Elektronik</a>
        <a href="${base}jasa-service/index.html" class="${isActive('jasa')}">Jasa Service</a>
        <a href="${base}area-layanan/index.html" class="${isActive('area')}">Area Layanan</a>
        <a href="${base}promo/index.html" class="${isActive('promo')}">Promo</a>
        <a href="${base}review-dan-testimoni.html" class="${isActive('review')}">Review</a>
        <a href="${base}tentang-toko-23.html" class="${isActive('tentang')}">Tentang</a>
        <a href="${base}kontak-lokasi.html" class="subnav-cta ${isActive('kontak')}">${pinIcon} Lokasi Toko</a>
      </div>
    </nav>
  `;

  // ===== CTA strip =====
  const cta = `
    <section class="cta-strip">
      <div class="container">
        <h2>Tanya Stok, Harga, atau Booking Service Sekarang</h2>
        <p>Admin balas via WhatsApp untuk produk &amp; jasa. Datang langsung juga boleh — buka 08.00–21.00.</p>
        <div style="display:flex;gap:10px;justify-content:center;flex-wrap:wrap;">
          <a href="${waLink}" class="btn btn-wa" target="_blank" rel="noopener">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><path d="M17.5 14.4c-.3-.1-1.7-.8-2-.9-.3-.1-.5-.1-.7.1l-1 1.1c-.2.2-.4.2-.6.1-.9-.4-1.7-.9-2.5-1.6-.7-.6-1.2-1.4-1.6-2.2-.2-.3 0-.5.1-.6l.4-.5c.1-.2.2-.3.3-.5 0-.2 0-.3-.1-.5l-1-2.2c-.2-.5-.4-.5-.7-.5h-.5c-.2 0-.5.2-.7.4-.9.9-1.4 2.1-1.4 3.3.1 1.5.7 3 1.6 4.2 1.7 2.4 3.9 4.2 6.5 5.2.7.3 1.3.5 2 .6.7.1 1.3.1 2 0 .8-.1 1.6-.7 2.1-1.4.3-.4.4-.9.5-1.4v-.6c0-.1-.2-.2-.5-.3zM12 0C5.4 0 0 5.4 0 12c0 2.1.6 4.1 1.6 5.9L0 24l6.3-1.6c1.7.9 3.7 1.4 5.7 1.4 6.6 0 12-5.4 12-12S18.6 0 12 0z"/></svg>
            Chat WhatsApp Sekarang
          </a>
          <a href="${mapsLink}" class="btn btn-secondary" target="_blank" rel="noopener">Buka Lokasi di Google Maps</a>
        </div>
      </div>
    </section>
  `;

  // ===== Footer =====
  const footer = `
    <footer class="footer">
      <div class="container">
        <div class="footer-grid">
          <div>
            <a href="${base}index.html" class="footer-logo" aria-label="23 Electronic"><img src="/assets/uploads/logo-23-electronic.png" alt="23 Electronic" width="120" height="44"></a>
            <a href="${mapsLink}" target="_blank" rel="noopener" class="footer-map">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 2C8.13 2 5 5.13 5 9c0 5.25 7 13 7 13s7-7.75 7-13c0-3.87-3.13-7-7-7zm0 9.5a2.5 2.5 0 1 1 0-5 2.5 2.5 0 0 1 0 5z"/></svg>
              Lihat lokasi di Google Maps
            </a>
            <p style="color:rgba(255,255,255,0.7);font-size:13px;max-width:340px;line-height:1.55;margin-bottom:14px;">
              Toko elektronik lokal di Jl. Dewi Sartika, Ciputat. Tanya stok, harga, dan kebutuhan pemasangan AC via WhatsApp — atau datang langsung ke toko.
            </p>
            <div style="font-size:12px;color:rgba(255,255,255,0.85);font-weight:600;margin-bottom:6px;">Pembayaran Diterima</div>
            <div class="pay-row">
              <span class="pay-chip">Tunai</span>
              <span class="pay-chip">Transfer</span>
              <span class="pay-chip">QRIS *</span>
              <span class="pay-chip">Cicilan DP 0%</span>
              <span class="pay-chip">Debit *</span>
            </div>
            <div style="font-size:11px;color:rgba(255,255,255,0.5);margin-top:6px;">* konfirmasi ke admin</div>
          </div>
          <div>
            <h5>Produk</h5>
            <ul>
              <li><a href="${base}produk/ac.html">AC</a></li>
              <li><a href="${base}produk/kulkas.html">Kulkas</a></li>
              <li><a href="${base}produk/freezer.html">Freezer</a></li>
              <li><a href="${base}produk/mesin-cuci.html">Mesin Cuci</a></li>
              <li><a href="${base}produk/tv-dan-elektronik-rumah.html">TV &amp; Elektronik</a></li>
              <li><a href="${base}produk/index.html">Semua Produk</a></li>
            </ul>
          </div>
          <div>
            <h5>Jasa Service</h5>
            <ul>
              <li><a href="${base}jasa-service/service-ac-ciputat.html">Service AC</a></li>
              <li><a href="${base}jasa-service/cuci-ac-ciputat.html">Cuci AC</a></li>
              <li><a href="${base}jasa-service/pasang-ac-ciputat.html">Pasang AC</a></li>
              <li><a href="${base}jasa-service/isi-freon-ac-ciputat.html">Isi Freon AC</a></li>
              <li><a href="${base}jasa-service/bongkar-pasang-ac-ciputat.html">Bongkar Pasang AC</a></li>
              <li><a href="${base}jasa-service/service-kulkas-ciputat.html">Service Kulkas</a></li>
              <li><a href="${base}jasa-service/service-mesin-cuci-ciputat.html">Service Mesin Cuci</a></li>
              <li><a href="${base}jasa-service/index.html">Semua Layanan</a></li>
            </ul>
          </div>
          <div>
            <h5>Informasi</h5>
            <ul>
              <li><a href="${base}tentang-toko-23.html">Tentang Toko</a></li>
              <li><a href="${base}kontak-lokasi.html">Kontak &amp; Lokasi</a></li>
              <li><a href="${base}area-layanan/index.html">Area Layanan</a></li>
              <li><a href="${base}promo/index.html">Promo</a></li>
              <li><a href="${base}review-dan-testimoni.html">Review Pelanggan</a></li>
              <li><a href="${base}faq.html">FAQ / Bantuan</a></li>
              <li><a href="${base}kebijakan-garansi.html">Kebijakan Garansi</a></li>
              <li><a href="${base}syarat-layanan.html">Syarat Layanan</a></li>
            </ul>
          </div>
        </div>
        <div class="footer-bottom">
          <div>© 2026 23 Electronic Ciputat. Semua hak dilindungi.</div>
          <div>
            <a href="${base}kebijakan-garansi.html">Kebijakan Garansi</a> ·
            <a href="${base}syarat-layanan.html">Syarat Layanan</a>
          </div>
        </div>
      </div>
    </footer>
  `;

  // ===== Sticky WhatsApp =====
  const sticky = `
    <a href="${waLink}" class="wa-sticky" target="_blank" rel="noopener" aria-label="Chat WhatsApp">
      <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M17.5 14.4c-.3-.1-1.7-.8-2-.9-.3-.1-.5-.1-.7.1l-1 1.1c-.2.2-.4.2-.6.1-.9-.4-1.7-.9-2.5-1.6-.7-.6-1.2-1.4-1.6-2.2-.2-.3 0-.5.1-.6l.4-.5c.1-.2.2-.3.3-.5 0-.2 0-.3-.1-.5l-1-2.2c-.2-.5-.4-.5-.7-.5h-.5c-.2 0-.5.2-.7.4-.9.9-1.4 2.1-1.4 3.3.1 1.5.7 3 1.6 4.2 1.7 2.4 3.9 4.2 6.5 5.2.7.3 1.3.5 2 .6.7.1 1.3.1 2 0 .8-.1 1.6-.7 2.1-1.4.3-.4.4-.9.5-1.4v-.6c0-.1-.2-.2-.5-.3zM12 0C5.4 0 0 5.4 0 12c0 2.1.6 4.1 1.6 5.9L0 24l6.3-1.6c1.7.9 3.7 1.4 5.7 1.4 6.6 0 12-5.4 12-12S18.6 0 12 0z"/></svg>
      Chat Admin
    </a>
  `;

  // Inject
  const slot = (id, html) => {
    const el = document.getElementById(id);
    if (el) el.innerHTML = html;
  };
  slot('topbar', topbar);
  slot('header', header);
  slot('subnav', subnav);
  slot('cta', cta);
  slot('footer', footer);

  // Product card PK chips, per-button WhatsApp messages, sticky button.
  // Product cards of a series: hovering (or focusing) a PK chip shows that variant's price on the card.
  window.__wireChips = (root = document) => root.querySelectorAll('.cv-chip[data-price]').forEach((chip) => {
    if (chip.dataset.wired) return;
    chip.dataset.wired = '1';
    const priceEl = chip.closest('.card-body')?.querySelector('.price');
    if (!priceEl) return;
    const base = priceEl.textContent;
    const modelEl = chip.closest('.card-body')?.querySelector('.card-model span');
    const baseModel = modelEl ? modelEl.textContent : '';
    const imgEl = chip.closest('.card')?.querySelector('.card-img img');
    const basePhoto = imgEl ? imgEl.getAttribute('src') : '';
    // Preload the variant photo and swap only once it is decoded, so the card never goes blank (flicker).
    let pre = null;
    if (imgEl && chip.dataset.photo) { pre = new Image(); pre.src = chip.dataset.photo; }
    const setPhoto = (src) => {
      if (!imgEl || !src || imgEl.getAttribute('src') === src) return;
      const next = src === chip.dataset.photo && pre ? pre : new Image();
      if (next !== pre) next.src = src;
      const tok = imgEl._tok = (imgEl._tok || 0) + 1;
      const apply = () => { if (imgEl._tok !== tok) return; imgEl.removeAttribute('loading'); imgEl.src = src; };
      (next.decode ? next.decode() : Promise.resolve()).then(apply, apply);
    };
    const show = () => { setPhoto(chip.dataset.photo); priceEl.textContent = chip.dataset.price; if (modelEl && chip.dataset.model) modelEl.textContent = chip.dataset.model; };
    const reset = () => { setPhoto(basePhoto); priceEl.textContent = base; if (modelEl) modelEl.textContent = baseModel; };
    chip.addEventListener('mouseenter', show);
    chip.addEventListener('focus', show);
    chip.addEventListener('mouseleave', reset);
    chip.addEventListener('blur', reset);
    // Touch screens have no hover: first tap on a chip previews it (photo, price, model), second tap opens the page.
    chip.addEventListener('click', (ev) => {
      if (!window.matchMedia('(hover: none)').matches || chip.dataset.preview === '1') return;
      ev.preventDefault();
      chip.closest('.card-variants')?.querySelectorAll('.cv-chip').forEach((c) => { c.dataset.preview = ''; c.classList.remove('on'); });
      chip.dataset.preview = '1'; chip.classList.add('on'); show();
    });
  });
  window.__wireChips();

  // Per-button WhatsApp messages (product cards, product pages): <a class="wa-link" data-msg="...">
  window.__waUrl = (msg) => `https://wa.me/${waNumber}?text=${encodeURIComponent(msg || 'Halo 23 Electronic')}`;
  document.querySelectorAll('.wa-link').forEach((a) => {
    a.href = window.__waUrl(a.dataset.msg);
    a.target = '_blank';
    a.rel = 'noopener';
  });

  // Sticky
  const stick = document.createElement('div');
  stick.innerHTML = sticky.trim();
  document.body.appendChild(stick.firstElementChild);

  // Site-wide JSON-LD and first-party analytics (pageviews and WhatsApp/call/maps clicks).
  // =====================================================================
  // Site-wide JSON-LD: LocalBusiness on every page (canonical entity)
  // =====================================================================
  const ld = {
    "@context": "https://schema.org",
    "@type": "ElectronicsStore",
    "name": "23 Electronic",
    "alternateName": ["23 Electronic Ciputat"],
    "image": location.origin + (base || '/') + "assets/og-fasad.jpg",
    "telephone": "+62-811-1523-239",
    "address": {
      "@type": "PostalAddress",
      "streetAddress": "Jl. Dewi Sartika, Cipayung / Ciputat",
      "addressLocality": "Ciputat",
      "addressRegion": "Tangerang Selatan",
      "addressCountry": "ID"
    },
    "openingHoursSpecification": [{
      "@type": "OpeningHoursSpecification",
      "dayOfWeek": ["Monday","Tuesday","Wednesday","Thursday","Friday","Saturday","Sunday"],
      "opens": "08:00",
      "closes": "21:00"
    }],
    "areaServed": [
      "Ciputat","Ciputat Timur","Cipayung","Pamulang","Pondok Cabe",
      "Serua","Sawah Baru","Sawah Lama","Rempoa","Rengas"
    ],
    "url": location.href,
    "sameAs": []
  };
  const ldScript = document.createElement('script');
  ldScript.type = 'application/ld+json';
  ldScript.textContent = JSON.stringify(ld);
  document.head.appendChild(ldScript);

  // =====================================================================
  // GA4-compatible event tracking stubs.
  // Adds data-event attributes — when GA4 is wired up, gtag() will be called.
  // Until then, events log to console for QA.
  // =====================================================================
  // First-party analytics: posts to the local admin server (scripts/admin-server.mjs).
  // sendBeacon with a string body is a "simple" request, so there is no CORS preflight
  // and a stopped server just fails silently.
  const ANALYTICS_URL = /^https?:$/.test(location.protocol) ? `${location.protocol}//${location.hostname}:8082/api/track` : '';
  const visitorId = (() => {
    try {
      let v = localStorage.getItem('a23vid');
      if (!v) { v = Math.random().toString(36).slice(2) + Date.now().toString(36); localStorage.setItem('a23vid', v); }
      return v;
    } catch (e) { return 'anon'; }
  })();
  const refHost = (() => {
    try { const h = new URL(document.referrer).hostname; return h && h !== location.hostname ? h.replace(/^www\./, '') : ''; } catch (e) { return ''; }
  })();
  const beacon = (type, extra = {}) => {
    if (!ANALYTICS_URL || !navigator.sendBeacon) return;
    try {
      navigator.sendBeacon(ANALYTICS_URL, JSON.stringify({ type, vid: visitorId, path: location.pathname, page: sourcePage, ref: refHost, ...extra }));
    } catch (e) { /* ignore */ }
  };

  const track = (name, params = {}) => {
    params.source_page = sourcePage;
    if (typeof window.gtag === 'function') {
      window.gtag('event', name, params);
    } else if (window.dataLayer) {
      window.dataLayer.push({ event: name, ...params });
    } else {
      // dev / pre-GA4 fallback
      console.debug('[evt]', name, params);
    }
  };

  // Auto-bind to anchors based on href patterns
  document.addEventListener('click', (e) => {
    const a = e.target.closest('a');
    if (!a) return;
    const href = a.getAttribute('href') || '';
    if (href.includes('wa.me') || href.includes('whatsapp')) {
      track('click_whatsapp', { link_text: a.textContent.trim().slice(0, 60) });
      const card = a.closest('.card');
      beacon('click_whatsapp', { label: a.textContent.trim().replace(/\s+/g, ' ').slice(0, 60), product: a.dataset.product || (card ? (card.querySelector('h3')?.textContent.trim() || '') : '') });
    } else if (href.startsWith('tel:')) {
      track('click_call', { phone: href.replace('tel:', '') });
      beacon('click_call');
    } else if (href.includes('maps.google.com') || href.includes('goo.gl/maps')) {
      track('click_maps');
      beacon('click_maps');
    } else if (href.includes('tokopedia') || href.includes('shopee') || href.includes('blibli')) {
      track('click_marketplace', { dest: new URL(href, location.href).hostname });
    }
  });

  // Page view event with intent classification
  const intent =
    sourcePage === 'jasa' ? 'view_service_page' :
    sourcePage === 'produk' ? 'view_product_category' :
    'view_page';
  track(intent, { page: location.pathname });
  beacon('pageview');

  // Header search box and the search used by cari.html and the PK calculator.
  // Search bar: typing prefills WA message + tracks submit
  const hsInput = document.getElementById('hsInput');
  const hsBtn = document.getElementById('hsBtn');
  if (hsInput && hsBtn) {
    const update = () => {
      const q = hsInput.value.trim();
      const msg = q
        ? `Halo 23 Electronic, saya mau tanya tentang: ${q}`
        : 'Halo 23 Electronic, saya mau tanya stok/harga.';
      hsBtn.href = `https://wa.me/${waNumber}?text=${encodeURIComponent(msg)}`;
    };
    hsInput.addEventListener('input', update);

    // ---- Product search (also used by cari.html) ----
    // Understands general queries: category words (ac, kulkas...), PK size ("1 pk", "setengah pk"),
    // a few synonyms ("standar", "hemat"), and falls back to the closest products.
    const wrap = hsInput.closest('.header-search');
    const box = document.createElement('div');
    box.className = 'hs-results';
    box.hidden = true;
    wrap.appendChild(box);
    let index = null;
    let loading = null;
    let res = null;
    let items = [];
    let active = -1;
    const norm = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9/ ]+/g, ' ').replace(/\s+/g, ' ').trim();
    const CATS = [['air conditioner', 'ac'], ['mesin cuci', 'mesin-cuci'], ['lemari es', 'kulkas'], ['televisi', 'tv'], ['chest freezer', 'freezer'], ['freezer box', 'freezer'], ['box freezer', 'freezer'], ['kulkas', 'kulkas'], ['freezer', 'freezer'], ['washer', 'mesin-cuci'], ['ac', 'ac'], ['tv', 'tv']];
    const CAT_LABEL = { ac: 'AC', kulkas: 'Kulkas', 'mesin-cuci': 'Mesin Cuci', tv: 'TV', freezer: 'Freezer' };
    const pkNum = (raw) => {
      const m = String(raw).replace(',', '.').match(/(\d+)\s*\/\s*(\d+)|(\d+(?:\.\d+)?)/);
      if (!m) return null;
      return m[3] ? parseFloat(m[3]) : Number(m[1]) / Number(m[2]);
    };
    const pkText = (n) => (n === 0.5 ? '1/2' : n === 0.75 ? '3/4' : String(n).replace('.', ','));
    window.__searchLoad = () => loading || (loading = loadIndex().then((d) => { index = d.map((x) => ({ ...x, h: norm(`${x.t} ${x.k} ${x.c}`) })); }));
    window.__search = (q, g) => {
      // Washer type synonyms: "2 tabung / dua tabung / twin tub / double tub" -> twin tube, "1 tabung / buka atas / top load" -> top loading.
      let washer = false;
      let s = String(q || '').toLowerCase()
        .replace(/\b(?:2|dua)\s*tabung\b|\btabung\s*(?:2|dua|ganda|kembar)\b|\btwin\s*-?\s*tub(?:e|ung)?\b|\btwintub(?:e)?\b|\bdouble\s*tub(?:e)?\b|\b(?:2|dua)\s*tub\b/g, () => { washer = true; return ' twin tube '; })
        .replace(/\b(?:1|satu)\s*tabung\b|\btabung\s*(?:1|satu|tunggal)\b|\btop\s*-?\s*load(?:ing|er)?\b|\bbuka(?:an)?\s*atas\b/g, () => { washer = true; return ' top loading '; })
        .replace(/satu setengah/g, '1.5').replace(/tiga perempat/g, '3/4').replace(/setengah/g, '1/2')
        .replace(/\bsatu\b/g, '1').replace(/\bdua\b/g, '2').replace(/\btiga\b/g, '3');
      let pk = null;
      s = s.replace(/(\d+(?:[.,]\d+)?(?:\s*\/\s*\d+)?)\s*pk\b/, (_, n) => { pk = pkNum(n); return ' '; });
      s = ` ${norm(s)} `;
      let cat = washer ? 'mesin-cuci' : null;
      for (const [word, c] of CATS) {
        if (s.includes(` ${word} `)) { cat = cat || c; s = s.replace(` ${word} `, ' '); }
      }
      s = s.replace(/ standar /g, ' standard ');
      const tokens = norm(s).split(' ').filter((t) => t && t !== 'pk');
      const label = [cat && !String(g || '').toLowerCase().startsWith(CAT_LABEL[cat].toLowerCase()) ? CAT_LABEL[cat] : '', g || '', pk !== null ? `${pkText(pk)} PK` : '', ...tokens].filter(Boolean).join(' ') || String(q || '').trim();
      const out = { exact: [], near: [], label, cat, pk, tokens };
      if (!cat && pk === null && !tokens.length) return out;
      const pool = (index || []).filter((x) => (!cat || x.c === cat) && (!g || (x.g || []).includes(g)));
      const dist = (x) => (pk === null ? 0 : !x.v.length ? 99 : Math.min(...x.v.map((v) => Math.abs(v - pk))));
      const scored = pool.map((x) => ({ x, n: tokens.filter((t) => x.h.includes(t)).length, d: dist(x) }));
      out.exact = scored.filter((r) => r.d < 0.01 && r.n === tokens.length).map((r) => r.x);
      if (!out.exact.length) {
        out.near = scored
          .filter((r) => r.n > 0 || (!tokens.length && pk !== null))
          .sort((a, b) => (b.n - a.n) || (a.d - b.d))
          .map((r) => r.x);
      }
      return out;
    };

    const card = (x, pk) => {
      const chips = (x.s || []).map((m) => {
        const hit = pk != null && Math.abs((pkNum(m.v) ?? -1) - pk) < 0.01;
        return { hit, html: `<a class="cv-chip${hit ? ' on' : ''}" href="${esc(`${x.u}#${m.id}`)}" title="Lihat ${esc(m.v)}" data-model="${esc(m.mo || '')}" data-photo="${esc(m.ph || '')}" data-price="${esc(m.p || 'Cek harga via WA')}">${esc(m.l || m.v)}</a>` };
      });
      const hit = (x.s || []).find((m) => pk != null && Math.abs((pkNum(m.v) ?? -1) - pk) < 0.01);
      const price = hit ? hit.p : x.p;
      const model = x.s ? ((hit || x.s[0]).mo || '') : (x.m || '');
      return `<div class="card"><a class="card-img${x.i ? ' has-photo' : ''}" href="${esc(hit ? `${x.u}#${hit.id}` : x.u)}" tabindex="-1" aria-hidden="true">${x.i ? `<img src="${esc(x.i)}" alt="" loading="lazy">` : ''}</a><div class="card-body"><h3><a class="card-title" href="${esc(hit ? `${x.u}#${hit.id}` : x.u)}">${esc(x.t)}</a></h3>${model ? `<div class="card-model"><span>${esc(model)}</span></div>` : ''}${chips.length ? `<div class="card-variants">${chips.map((c) => c.html).join('')}</div>` : ''}<div class="price">${esc(price || 'Cek harga via WA')}</div></div></div>`;
    };
    window.__searchCard = card;

    const waSearch = (q) => window.__waUrl('Halo 23 Electronic, saya cari ' + q + '. Ada stok? Boleh dibantu infonya (merek dan harga).');
    const searchUrl = () => `${base}cari.html?q=${encodeURIComponent(hsInput.value.trim())}`;
    const render = () => {
      const q = hsInput.value.trim();
      active = -1;
      if (!q) { box.hidden = true; items = []; res = null; return; }
      res = window.__search(q);
      const list = res.exact.length ? res.exact : res.near;
      items = list.slice(0, 5);
      let html = '';
      if (list.length) {
        html += `<a class="hs-all" href="${esc(searchUrl())}">Lihat semua ${esc(res.label)} <b>(${list.length})</b> &rsaquo;</a>`;
        if (!res.exact.length) html += '<div class="hs-note">Tidak ada yang persis <b>' + esc(res.label) + '</b>. Mungkin ini yang kamu cari:</div>';
        html += items.map((x) => `<a class="hs-item" href="${esc(x.u)}">${x.i ? `<img src="${esc(x.i)}" alt="">` : '<span class="hs-noimg"></span>'}<span class="hs-t">${esc(x.t)}${x.m ? `<small>${esc(x.m)}</small>` : ''}</span><span class="hs-p">${esc(x.p || 'Cek harga via WA')}</span></a>`).join('');
        if (!res.exact.length) html += '<a class="hs-wa-row" href="' + esc(waSearch(q)) + '" target="_blank" rel="noopener">Minta dicarikan via WA &rsaquo;</a>';
      } else {
        html = `<div class="hs-empty"><strong>Belum ada di daftar, tapi mungkin kami punya stoknya.</strong><span>Tanya admin untuk <em>${esc(q)}</em>, dibalas cepat.</span><a class="hs-wa" href="${esc(waSearch(q))}" target="_blank" rel="noopener">Tanya stok via WhatsApp</a></div>`;
      }
      box.innerHTML = html;
      box.hidden = false;
    };
    const mark = () => box.querySelectorAll('.hs-item').forEach((el, i) => el.classList.toggle('on', i === active));
    const go = () => {
      if (!hsInput.value.trim()) return;
      if (items[active]) location.href = items[active].u;
      else if (res && res.exact.length === 1) location.href = res.exact[0].u;
      else if (res && (res.exact.length || res.near.length)) location.href = searchUrl();
      else window.open(hsBtn.href, '_blank');
    };
    hsInput.addEventListener('input', () => { window.__searchLoad().then(render); });
    hsInput.addEventListener('focus', () => { window.__searchLoad().then(render); });
    hsInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') { e.preventDefault(); window.__searchLoad().then(() => { render(); go(); }); }
      else if (e.key === 'ArrowDown' && items.length) { e.preventDefault(); active = (active + 1) % items.length; mark(); }
      else if (e.key === 'ArrowUp' && items.length) { e.preventDefault(); active = (active - 1 + items.length) % items.length; mark(); }
      else if (e.key === 'Escape') { box.hidden = true; }
    });
    hsBtn.addEventListener('click', (e) => { e.preventDefault(); window.__searchLoad().then(() => { render(); go(); }); });
    document.addEventListener('click', (e) => { if (!wrap.contains(e.target)) box.hidden = true; });
  }

  // AC and Kulkas dropdown menus (built from the search index) and hover intent for all nav menus.
  // AC mega menu: AC Split > Standard / Inverter > PK sizes. Built from the search index,
  // so it only lists what the catalog really has. Links go to cari.html (filtered results).
  (function () {
    const panel = document.getElementById('ddAcPanel');
    if (!panel) return;
    const pkText = (n) => (n === 0.5 ? '1/2' : n === 0.75 ? '3/4' : String(n).replace('.', ','));
    const url = (q, g) => `${base}cari.html?q=${encodeURIComponent(q)}${g ? `&g=${encodeURIComponent(g)}` : ''}`;
    const ORDER = ['Standard', 'Inverter'];
    loadIndex().then((all) => {
      const ac = all.filter((x) => x.c === 'ac');
      if (!ac.length) return;
      const groups = [...new Set(ac.flatMap((x) => x.g || []))].filter((g) => !/\bPK$/i.test(g)).sort((a, b) => (ORDER.indexOf(a) + 1 || 99) - (ORDER.indexOf(b) + 1 || 99));
      const groupHtml = groups.map((g) => {
        const inG = ac.filter((x) => (x.g || []).includes(g));
        const pks = [...new Set(inG.flatMap((x) => x.v))].sort((a, b) => a - b);
        const pkHtml = pks.map((n) => `<li><a href="${url(`ac ${pkText(n)} pk`, g)}">${pkText(n)} PK <small>${inG.filter((x) => x.v.includes(n)).length}</small></a></li>`).join('');
        return `<li class="dd-has"><a href="${url('ac', g)}">${esc(g)} <small>${inG.length}</small></a><ul class="dd-sub"><li><a href="${url('ac', g)}"><b>Semua ${esc(g)}</b></a></li>${pkHtml}</ul></li>`;
      }).join('');
      panel.innerHTML = `<ul class="dd-l1"><li class="dd-has"><a href="${url('ac')}">AC Split <small>${ac.length}</small></a><ul class="dd-sub"><li><a href="${url('ac')}"><b>Semua AC Split</b></a></li>${groupHtml}</ul></li><li><a href="${base}kalkulator-pk.html">Kalkulator PK</a></li><li><a href="${base}produk/ac.html">Halaman AC (dengan paket pasang)</a></li></ul>`;
      document.getElementById('ddAc').classList.add('ready');
    }).catch(() => {});
  })();

  // Kulkas menu: Kulkas 1 Pintu / Kulkas 2 Pintu > merek, Showcase > 1/2/3 pintu. Same source and look as the AC menu.
  (function () {
    const panel = document.getElementById('ddKulkasPanel');
    if (!panel) return;
    const url = (q, g) => `${base}cari.html?q=${encodeURIComponent(q)}${g ? `&g=${encodeURIComponent(g)}` : ''}`;
    loadIndex().then((all) => {
      const kul = all.filter((x) => x.c === 'kulkas');
      if (!kul.length) return;
      const inG = (g) => kul.filter((x) => (x.g || []).includes(g));
      const brands = (list) => {
        const m = new Map();
        // brand = first word after the type word ("Kulkas Sharp 2 Pintu 205L" -> Sharp)
        for (const x of list) { const b = String(x.t).replace(/^(kulkas|showcase|freezer)\s+/i, '').split(' ')[0]; const k = b.toLowerCase(); m.set(k, { name: (m.get(k) || {}).name || b, n: ((m.get(k) || {}).n || 0) + 1 }); }
        return [...m.values()].sort((a, b) => a.name.localeCompare(b.name));
      };
      const row = (href, label, n) => `<li><a href="${href}">${esc(label)} <small>${n}</small></a></li>`;
      let html = '';
      for (const g of ['Kulkas 1 Pintu', 'Kulkas 2 Pintu']) {
        const list = inG(g);
        if (!list.length) continue;
        html += `<li class="dd-has"><a href="${url('kulkas', g)}">${g} <small>${list.length}</small></a><ul class="dd-sub"><li><a href="${url('kulkas', g)}"><b>Semua ${g}</b></a></li>${brands(list).map((b) => row(url(`kulkas ${b.name}`, g), b.name, b.n)).join('')}</ul></li>`;
      }
      const sc = kul.filter((x) => (x.g || []).some((v) => /^Showcase/i.test(v)));
      if (sc.length) {
        const scG = [...new Set(sc.flatMap((x) => x.g.filter((v) => /^Showcase/i.test(v))))].sort();
        html += `<li class="dd-has"><a href="${url('kulkas showcase')}">Showcase <small>${sc.length}</small></a><ul class="dd-sub"><li><a href="${url('kulkas showcase')}"><b>Semua Showcase</b></a></li>${scG.map((g) => row(url('kulkas', g), g, inG(g).length)).join('')}</ul></li>`;
      }
      panel.innerHTML = `<ul class="dd-l1">${html}<li><a href="${base}produk/kulkas.html">Halaman Kulkas</a></li></ul>`;
      document.getElementById('ddKulkas').classList.add('ready');
    }).catch(() => {});
  })();

  // Hover intent for the nav menus: a menu stays open for a moment after the pointer leaves, so moving
  // from "AC" down into the panel, or diagonally into a sub-menu, does not close it. A sibling item only
  // takes over after a short pause, so crossing it on the way to an open sub-menu does not switch menus.
  (function () {
    const CLOSE_MS = 350, SWITCH_MS = 180;
    const attach = (el, siblings) => {
      let closeT = 0, openT = 0;
      const open = () => {
        clearTimeout(closeT);
        siblings().forEach((x) => { if (x !== el) { x.classList.remove('open'); } });
        el.classList.add('open');
      };
      el.addEventListener('mouseenter', () => {
        clearTimeout(closeT);
        clearTimeout(openT);
        const other = siblings().some((x) => x !== el && x.classList.contains('open'));
        if (other) openT = setTimeout(open, SWITCH_MS); else open();
      });
      el.addEventListener('mouseleave', () => {
        clearTimeout(openT);
        closeT = setTimeout(() => el.classList.remove('open'), CLOSE_MS);
      });
    };
    const tops = () => [...document.querySelectorAll('.subnav .nav-dd')];
    tops().forEach((dd) => attach(dd, tops));
    const hcat = document.getElementById('hcat'), hbtn = document.getElementById('hcatBtn');
    if (hcat) {
      attach(hcat, () => [hcat]);
      const sync = () => hbtn.setAttribute('aria-expanded', hcat.classList.contains('open') ? 'true' : 'false');
      new MutationObserver(sync).observe(hcat, { attributes: true, attributeFilter: ['class'] });
      hbtn.addEventListener('click', () => hcat.classList.toggle('open'));
      document.addEventListener('click', (e) => { if (!hcat.contains(e.target)) hcat.classList.remove('open'); });
    }
    // Sub-menus are filled in later (after the search index loads), so bind them on first hover.
    document.querySelectorAll('.subnav .dd-panel').forEach((panel) => {
      panel.addEventListener('mouseover', (e) => {
        const li = e.target.closest('.dd-has');
        if (!li || li.__dd) return;
        li.__dd = true;
        const sibs = () => [...li.parentElement.children].filter((x) => x.classList.contains('dd-has'));
        attach(li, sibs);
        li.dispatchEvent(new Event('mouseenter'));
      });
    });
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape') document.querySelectorAll('.subnav .open, #hcat.open').forEach((x) => x.classList.remove('open')); });
  })();

  // Values other page scripts read.
  // Expose
  window.__waLink = waLink;
  window.__mapsLink = mapsLink;
  window.__telLink = telLink;
})();
