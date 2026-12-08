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
  const catMatch = location.pathname.match(/\/produk\/(ac|kulkas|freezer|mesin-cuci|tv-dan-audio|elektronik-rumah)(\.html)?\/?$/);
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
    ['TV & Audio', `${base}produk/tv-dan-audio.html`, [['Smart TV', q('tv', 'Smart TV')], ['Google TV', q('tv', 'Google TV')], ['Digital TV', q('tv', 'Digital TV')]]],
    ['Elektronik Rumah', `${base}produk/elektronik-rumah.html`, [['Dispenser Galon Bawah', q('dispenser', 'Dispenser Galon Bawah')], ['Dispenser Duo Galon', q('dispenser', 'Dispenser Duo Galon')], ['Air Cooler', q('air cooler', 'Air Cooler')], ['Air Purifier', q('air purifier', 'Air Purifier')], ['Kompor Gas', q('kompor', 'Kompor Gas')]]], // add a Speaker link to TV & Audio once speakers exist (the e2e test opens every link)
  ];
  // Category codes (same order as CAT_COLS) and the colour icons of the phone category sheet rail.
  const CAT_KEYS = ['ac', 'kulkas', 'freezer', 'mesin-cuci', 'tv', 'elektronik-rumah'];
  const bigIco = (d) => `<svg class="msr-ic" width="38" height="38" viewBox="0 0 40 40" fill="none" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
  const CAT_ICONS = {
    ac: bigIco('<rect x="4" y="9" width="32" height="13" rx="3.5" fill="#e3effa" stroke="#1d5fa8"/><path d="M8 18h24" stroke="#1d5fa8"/><circle cx="31" cy="13.5" r="1.3" fill="#d63d1e" stroke="none"/><path d="M13 27c-1 2 1 3 0 5M20 27c-1 2 1 3 0 5M27 27c-1 2 1 3 0 5" stroke="#5aa7e6"/>'),
    kulkas: bigIco('<rect x="11" y="4" width="18" height="32" rx="3" fill="#e3effa" stroke="#1d5fa8"/><path d="M11 15h18" stroke="#1d5fa8"/><path d="M15 8v4M15 19v6" stroke="#1d5fa8"/><circle cx="25" cy="8.5" r="1.3" fill="#d63d1e" stroke="none"/>'),
    freezer: bigIco('<rect x="4" y="15" width="32" height="18" rx="3" fill="#e3effa" stroke="#1d5fa8"/><path d="M4 20h32" stroke="#1d5fa8"/><path d="M16 17.5h8" stroke="#1d5fa8"/><path d="M20 5v7M17 6.5l6 4M23 6.5l-6 4" stroke="#5aa7e6"/>'),
    'mesin-cuci': bigIco('<rect x="7" y="4" width="26" height="32" rx="3.5" fill="#e3effa" stroke="#1d5fa8"/><path d="M7 11h26" stroke="#1d5fa8"/><circle cx="20" cy="23" r="7.5" fill="#fff" stroke="#1d5fa8"/><path d="M15.5 24.5c2-1.5 3.5 1.5 5.5 0s3-1 3.5-.5" stroke="#5aa7e6"/><circle cx="12" cy="7.5" r="1.3" fill="#d63d1e" stroke="none"/>'),
    tv: bigIco('<rect x="3" y="7" width="34" height="22" rx="3" fill="#e3effa" stroke="#1d5fa8"/><rect x="7" y="11" width="26" height="14" rx="1.5" fill="#fff" stroke="#5aa7e6"/><path d="M14 34h12M20 29v5" stroke="#1d5fa8"/>'),
    'elektronik-rumah': bigIco('<rect x="12" y="14" width="16" height="22" rx="3" fill="#e3effa" stroke="#1d5fa8"/><path d="M15 3.5h10l-1.5 7h-7z" fill="#cfe6fa" stroke="#5aa7e6"/><path d="M17 10.5h6v3.5h-6z" stroke="#1d5fa8"/><path d="M16.5 20h3M20.5 20h3" stroke="#1d5fa8"/><circle cx="18" cy="20" r="1.2" fill="#5aa7e6" stroke="none"/><circle cx="22" cy="20" r="1.2" fill="#d63d1e" stroke="none"/><path d="M16 30h8" stroke="#1d5fa8"/>'),
    more: bigIco('<rect x="6" y="6" width="12" height="12" rx="3" fill="#e3effa" stroke="#1d5fa8"/><rect x="22" y="6" width="12" height="12" rx="3" fill="#fde7e1" stroke="#d63d1e"/><rect x="6" y="22" width="12" height="12" rx="3" fill="#fde7e1" stroke="#d63d1e"/><rect x="22" y="22" width="12" height="12" rx="3" fill="#e3effa" stroke="#1d5fa8"/>'),
  };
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

  // Phone overlays (search panel, Kategori sheet, filter sheet) get a history entry, so the phone's back
  // gesture closes the overlay instead of leaving the page. open(id, close) when it opens, closed(id) when the
  // page closes it itself (removes the entry again). One entry at most; the scroll position is left alone.
  const overlay = (() => {
    let cur = null;
    let backing = false;
    const back = () => { if (backing) return; backing = true; history.back(); };
    window.addEventListener('popstate', () => {
      backing = false;
      try { history.scrollRestoration = 'auto'; } catch (e) { /* ignore */ }
      if (cur && !(history.state && history.state.ov)) { const c = cur; cur = null; c.close(); }
    });
    // Back on a page left from inside an overlay lands on its (now dead) entry: step over it.
    window.addEventListener('pageshow', () => { if (!cur && history.state && history.state.ov) back(); });
    return {
      open(id, close) {
        if (cur) { cur = { id, close }; return; }
        try {
          history.scrollRestoration = 'manual'; // going back to the page entry must not move the page
          history.pushState({ ov: id }, '');
        } catch (e) { return; }
        cur = { id, close };
      },
      closed(id) {
        if (!cur || cur.id !== id) return;
        cur = null;
        if (history.state && history.state.ov) back();
      },
    };
  })();
  window.__overlay = overlay;
