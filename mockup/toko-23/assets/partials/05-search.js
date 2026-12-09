  // Header search box and the search used by cari.html and the PK calculator.
  // Search bar: typing prefills WA message + tracks submit
  const hsInput = document.getElementById('hsInput');
  const hsBtn = document.getElementById('hsBtn');
  if (hsInput && hsBtn) {
    // Phones get the short hint (the search bar is a full-width pill there).
    const phoneMq = window.matchMedia('(max-width: 900px)');
    const hint = () => { hsInput.placeholder = phoneMq.matches ? 'Cari produk di 23 Electronic' : 'Cari produk: AC, Kulkas, Mesin Cuci...'; };
    hint();
    phoneMq.addEventListener('change', hint);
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
    const CATS = [['air conditioner', 'ac'], ['mesin cuci', 'mesin-cuci'], ['lemari es', 'kulkas'], ['televisi', 'tv'], ['chest freezer', 'freezer'], ['freezer box', 'freezer'], ['box freezer', 'freezer'], ['kulkas', 'kulkas'], ['freezer', 'freezer'], ['washer', 'mesin-cuci'], ['ac', 'ac'], ['tv', 'tv'], ['elektronik rumah', 'elektronik-rumah']];
    const CAT_LABEL = { ac: 'AC', kulkas: 'Kulkas', 'mesin-cuci': 'Mesin Cuci', tv: 'TV', freezer: 'Freezer', 'elektronik-rumah': 'Elektronik Rumah' };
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

    // Same card as the category pages (scripts/render/cards.mjs), discount included: struck-through normal
    // price (o) above the price and a red badge ("Hemat Rp X", or "Ada diskon" on a series).
    const card = (x, pk) => {
      const chips = (x.s || []).map((m) => {
        // Sold out (so): still shown, grey and not a link, like the category cards.
        if (m.so) return { hit: false, html: `<span class="cv-chip off" aria-disabled="true" title="${esc(m.v)}: stok habis">${esc(m.l || m.v)}</span>` };
        const hit = pk != null && Math.abs((pkNum(m.v) ?? -1) - pk) < 0.01;
        return { hit, html: `<a class="cv-chip${hit ? ' on' : ''}" href="${esc(`${x.u}#${m.id}`)}" title="Lihat ${esc(m.v)}" data-model="${esc(m.mo || '')}" data-photo="${esc(m.ph || '')}" data-price="${esc(m.p || 'Cek harga via WA')}" data-old="${esc(m.o || '')}">${esc(m.l || m.v)}</a>` };
      });
      const hit = (x.s || []).find((m) => !m.so && pk != null && Math.abs((pkNum(m.v) ?? -1) - pk) < 0.01);
      const price = hit ? hit.p : x.p;
      const old = x.s ? (hit ? hit.o : '') : x.o;
      const anyOff = x.s ? x.s.some((m) => m.o) : !!x.o;
      const num = (s) => Number(String(s || '').replace(/\D/g, '')) || 0;
      const save = !x.s && x.o ? num(x.o) - num(x.p) : 0;
      const badge = x.s ? (anyOff ? '<span class="card-badge red">Ada diskon</span>' : '') : save > 0 ? `<span class="card-badge red">Hemat Rp ${String(save).replace(/\B(?=(\d{3})+(?!\d))/g, '.')}</span>` : '';
      const model = x.s ? ((hit || x.s.find((m) => !m.so) || x.s[0]).mo || '') : (x.m || '');
      const id = x.u.split('/').pop().replace(/\.html$/, '');
      return `<div class="card" data-id="${esc(id)}"><a class="card-img${x.i ? ' has-photo' : ''}" href="${esc(hit ? `${x.u}#${hit.id}` : x.u)}" tabindex="-1" aria-hidden="true">${badge}${x.i ? `<img src="${esc(x.i)}" alt="" loading="lazy">` : ''}</a><div class="card-body"><h3><a class="card-title" href="${esc(hit ? `${x.u}#${hit.id}` : x.u)}">${esc(x.t)}</a></h3>${model ? `<div class="card-model"><span>${esc(model)}</span></div>` : ''}${chips.length ? `<div class="card-variants">${chips.map((c) => c.html).join('')}</div>` : ''}${anyOff ? `<s class="price-old"${old ? '' : ' hidden'}>${esc(old || '')}</s>` : ''}<div class="price">${esc(price || 'Cek harga via WA')}</div></div></div>`;
    };
    window.__searchCard = card;

    const waSearch = (q) => window.__waUrl('Halo 23 Electronic, saya cari ' + q + '. Ada stok? Boleh dibantu infonya (merek dan harga).');
    const searchUrl = () => `${base}cari.html?q=${encodeURIComponent(hsInput.value.trim())}`;

    // Empty search box focused: "Pencarian populer" (real searches from search-popular.json, built from the
    // analytics; the categories while there is no data yet) and "Produk pilihan" photo cards (featured products,
    // topped up with one product per category).
    let popular = [];
    let popularLoad = null;
    const loadPopular = () => popularLoad || (popularLoad = fetch('/assets/search-popular.json').then((r) => (r.ok ? r.json() : [])).then((d) => { popular = Array.isArray(d) ? d : []; }).catch(() => {}));
    const digits = (s) => Number(String(s || '').replace(/\D/g, '')) || 0;
    const fmtRp = (n) => 'Rp ' + String(n).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
    const pickCard = (x) => {
      const model = x.s ? (x.s[0].mo || '') : (x.m || '');
      const from = x.s && x.p && x.p.includes(' - ');
      const price = !x.p ? 'Cek harga via WA' : from ? x.p.split(' - ')[0] : x.p;
      const save = x.o ? digits(x.o) - digits(x.p) : 0;
      return `<a class="hs-pick" href="${esc(x.u)}"><span class="hs-pick-img"><img src="${esc(x.i)}" alt="" loading="lazy">${save > 0 ? `<span class="hs-pick-badge">Hemat ${esc(fmtRp(save))}</span>` : ''}</span><span class="hs-pick-t">${esc(x.t)}</span>${model ? `<span class="hs-pick-m">${esc(model)}</span>` : ''}<span class="hs-pick-p">${from ? '<small>Mulai dari</small>' : ''}${esc(price)}</span>${save > 0 ? `<s class="hs-pick-o">${esc(x.o)}</s>` : ''}</a>`;
    };
    const suggest = () => {
      const chips = popular.slice(0, 8).map((q) => [q, `${base}cari.html?q=${encodeURIComponent(q)}`]);
      if (chips.length < 5) CAT_COLS.forEach(([t, u]) => { if (!chips.some(([c]) => c.toLowerCase().includes(t.split(' ')[0].toLowerCase()))) chips.push([t, u]); });
      const all = index || [];
      const picks = all.filter((x) => x.f && x.i).slice(0, 8);
      for (const c of CAT_KEYS) {
        if (picks.length >= 6) break;
        const x = all.find((y) => y.c === c && y.i && y.p && !picks.includes(y));
        if (x) picks.push(x);
      }
      if (picks.length % 2) picks.pop(); // full rows in the 2-column phone grid
      box.innerHTML = `<div class="hs-sugg-h"><span>Pencarian populer</span><button type="button" class="hs-close" aria-label="Tutup pencarian">&times;</button></div><div class="hs-chips">${chips.map(([t, u]) => `<a class="hs-chip" href="${esc(u)}">${esc(t)}</a>`).join('')}</div>${picks.length ? `<div class="hs-sugg-h"><span>Produk pilihan</span></div><div class="hs-picks">${picks.map(pickCard).join('')}</div>` : ''}`;
      box.classList.add('hs-sugg');
      const header = hsInput.closest('.header');
      if (header) box.style.setProperty('--hs-top', `${Math.round(header.getBoundingClientRect().bottom)}px`);
      box.hidden = false;
      document.documentElement.classList.add('hs-open');
      if (phoneMq.matches) overlay.open('search', () => { hide(); hsInput.blur(); }); // phone back gesture closes it
    };
    const hide = () => { box.hidden = true; document.documentElement.classList.remove('hs-open'); overlay.closed('search'); };
    box.addEventListener('click', (e) => {
      if (e.target.closest('.hs-close')) { hide(); hsInput.blur(); return; }
      // Typed searches are counted (dashboard "Top searches" and, with enough visitors, "Pencarian populer").
      const q = hsInput.value.trim();
      if (q && e.target.closest('a')) beacon('search', { label: q.slice(0, 80) });
    });

    const render = () => {
      const q = hsInput.value.trim();
      active = -1;
      if (!q) { items = []; res = null; if (document.activeElement === hsInput) suggest(); else hide(); return; }
      box.classList.remove('hs-sugg');
      document.documentElement.classList.remove('hs-open');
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
      beacon('search', { label: hsInput.value.trim().slice(0, 80) });
      if (items[active]) location.href = items[active].u;
      else if (res && res.exact.length === 1) location.href = res.exact[0].u;
      else if (res && (res.exact.length || res.near.length)) location.href = searchUrl();
      else window.open(hsBtn.href, '_blank');
    };
    const load = () => Promise.all([window.__searchLoad(), loadPopular()]);
    hsInput.addEventListener('input', () => { load().then(render); });
    hsInput.addEventListener('focus', () => { load().then(render); });
    // Already focused (e.g. the panel was closed with X): a tap opens it again.
    hsInput.addEventListener('click', () => { if (box.hidden) load().then(render); });
    hsInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') { e.preventDefault(); window.__searchLoad().then(() => { render(); go(); }); }
      else if (e.key === 'ArrowDown' && items.length) { e.preventDefault(); active = (active + 1) % items.length; mark(); }
      else if (e.key === 'ArrowUp' && items.length) { e.preventDefault(); active = (active - 1 + items.length) % items.length; mark(); }
      else if (e.key === 'Escape') { hide(); }
    });
    hsBtn.addEventListener('click', (e) => { e.preventDefault(); window.__searchLoad().then(() => { render(); go(); }); });
    document.addEventListener('click', (e) => { if (!wrap.contains(e.target)) hide(); });
  }
