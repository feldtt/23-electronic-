  // Header, sub-nav, CTA strip, footer and sticky WhatsApp markup, injected into the page slots.
  // ===== Main header =====
  const header = `
    <header class="header">
      <div class="container header-inner">
        ${page.active === 'home' ? '' : '<button type="button" class="hback" id="hback" aria-label="Kembali"><svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg></button>'}
        <a href="${base}index.html" class="logo" aria-label="23 Electronic">
          <img src="/assets/uploads/logo-23-electronic.webp" alt="23 Electronic" class="logo-img" width="180" height="56" />
        </a>
        ${catPanel}
        <div class="header-search">
          <svg class="hs-ico" width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M15.5 14h-.79l-.28-.27a6.5 6.5 0 1 0-.7.7l.27.28v.79l5 4.99L20.49 19l-4.99-5zm-6 0A4.5 4.5 0 1 1 14 9.5 4.5 4.5 0 0 1 9.5 14z"/></svg>
          <input class="hs-input" type="text" enterkeyhint="search" placeholder="Cari produk: AC, Kulkas, Mesin Cuci..." aria-label="Cari produk" id="hsInput" />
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
        <a href="${base}produk/tv-dan-audio.html"${isCat('tv-dan-audio')}>TV &amp; Audio</a>
        <a href="${base}produk/elektronik-rumah.html"${isCat('elektronik-rumah')}>Elektronik Rumah</a>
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
  // Last thing a visitor sees after scrolling past everything: on service pages a booking nudge, everywhere
  // else a "didn't find it?" catch for people who scrolled without seeing their product.
  const ctaService = page.active === 'jasa';
  const ctaMsg = ctaService
    ? `Halo 23 Electronic, saya mau booking service AC. Keluhan: [..]. Jumlah unit: [..]. Lokasi: [..]. [src:${sourcePage}]`
    : `Halo 23 Electronic, saya cari [nama / merek / tipe barang] tapi belum ketemu di website. Bisa dibantu cek stok dan harganya? [src:${sourcePage}]`;
  const ctaCopy = ctaService
    ? { h: 'Mau Booking Service AC?', p: 'Ceritakan keluhan AC, jumlah unit, dan lokasi Anda. Admin bantu atur jadwal teknisi dan jelaskan biayanya di awal, tanpa biaya kejutan.', btn: 'Booking via WhatsApp' }
    : { h: 'Belum Menemukan Barang yang Dicari?', p: 'Tidak semua stok sempat kami pajang di website. Kirim nama, merek, atau tipe barangnya, admin bantu cek stok dan harga terbaiknya. Datang langsung juga boleh, buka 08.00–21.00.', btn: 'Tanya Admin via WhatsApp' };
  const cta = `
    <section class="cta-strip">
      <div class="container">
        <h2>${ctaCopy.h}</h2>
        <p>${ctaCopy.p}</p>
        <div style="display:flex;gap:10px;justify-content:center;flex-wrap:wrap;">
          <a href="https://wa.me/${waNumber}?text=${encodeURIComponent(ctaMsg)}" class="btn btn-wa" target="_blank" rel="noopener">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><path d="M17.5 14.4c-.3-.1-1.7-.8-2-.9-.3-.1-.5-.1-.7.1l-1 1.1c-.2.2-.4.2-.6.1-.9-.4-1.7-.9-2.5-1.6-.7-.6-1.2-1.4-1.6-2.2-.2-.3 0-.5.1-.6l.4-.5c.1-.2.2-.3.3-.5 0-.2 0-.3-.1-.5l-1-2.2c-.2-.5-.4-.5-.7-.5h-.5c-.2 0-.5.2-.7.4-.9.9-1.4 2.1-1.4 3.3.1 1.5.7 3 1.6 4.2 1.7 2.4 3.9 4.2 6.5 5.2.7.3 1.3.5 2 .6.7.1 1.3.1 2 0 .8-.1 1.6-.7 2.1-1.4.3-.4.4-.9.5-1.4v-.6c0-.1-.2-.2-.5-.3zM12 0C5.4 0 0 5.4 0 12c0 2.1.6 4.1 1.6 5.9L0 24l6.3-1.6c1.7.9 3.7 1.4 5.7 1.4 6.6 0 12-5.4 12-12S18.6 0 12 0z"/></svg>
            ${ctaCopy.btn}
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
            <a href="${base}index.html" class="footer-logo" aria-label="23 Electronic"><img src="/assets/uploads/logo-23-electronic.webp" alt="23 Electronic" width="120" height="44"></a>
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
              <li><a href="${base}produk/tv-dan-audio.html">TV &amp; Audio</a></li>
              <li><a href="${base}produk/elektronik-rumah.html">Elektronik Rumah</a></li>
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

  // ===== Phone bottom bar (Beranda, Kategori) and the category sheet the Kategori tab opens =====
  // Replaces the old ☰ menu on phones; wired up in 06-menus.js. Product pages hide it (they have their own bar).
  const navIco = (d) => `<svg width="24" height="24" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">${d}</svg>`;
  const bottomNav = `
    <nav class="mnav" id="mnav" aria-label="Navigasi utama">
      <a href="${base}index.html" class="mnav-tab${page.active === 'home' ? ' on' : ''}"${page.active === 'home' ? ' aria-current="page"' : ''}>${navIco('<path d="M12 3.2 2.5 11h2.7v9.3h5.3v-6h3v6h5.3V11h2.7z"/>')}<span>Beranda</span></a>
      <button type="button" class="mnav-tab" id="mnavCat" aria-expanded="false" aria-controls="msheet">${navIco('<rect x="3" y="3" width="8" height="8" rx="2.2"/><rect x="13" y="3" width="8" height="8" rx="2.2" opacity=".55"/><rect x="3" y="13" width="8" height="8" rx="2.2"/><rect x="13" y="13" width="8" height="8" rx="2.2"/>')}<span>Kategori</span></button>
    </nav>
    <div class="msheet" id="msheet" role="dialog" aria-modal="true" aria-labelledby="msheetT">
      <div class="msheet-h"><b id="msheetT">Kategori</b><button type="button" class="msheet-x" id="msheetX" aria-label="Tutup kategori">×</button></div>
      <div class="msheet-b">
        <div class="msr" id="msr">${CAT_COLS.map(([t], i) => `<button type="button" class="msr-i${i ? '' : ' on'}" data-sec="ms-${CAT_KEYS[i]}">${CAT_ICONS[CAT_KEYS[i]]}<span>${t.replace('&', '&amp;')}</span></button>`).join('')}<button type="button" class="msr-i" data-sec="ms-more">${CAT_ICONS.more}<span>Lainnya</span></button></div>
        <div class="msp" id="msp">
          ${CAT_COLS.map(([t, u, subs], i) => `<section class="msp-sec" id="ms-${CAT_KEYS[i]}"><div class="msp-h"><h3>${t.replace('&', '&amp;')}</h3><a href="${u}">Lihat semua</a></div><div class="msp-tiles" data-cat="${CAT_KEYS[i]}">${subs.map(([l, h]) => `<a class="msp-tile" href="${h}"><span class="msp-img"></span><span>${l}</span></a>`).join('')}</div><div class="msp-extra" data-cat="${CAT_KEYS[i]}"></div></section>`).join('')}
          <section class="msp-sec" id="ms-more"><div class="msp-h"><h3>Lainnya</h3></div><div class="msp-more">${MORE.map(([l, h, ic]) => `<a href="${h}">${ic}<span>${l}</span></a>`).join('')}</div></section>
        </div>
      </div>
    </div>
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
