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

  // Phone back button (every page except Beranda): back in the history when the visitor came from this site,
  // otherwise up one level (the last breadcrumb link, else Beranda), so it never leaves the site.
  (function () {
    const btn = document.getElementById('hback');
    if (!btn) return;
    btn.addEventListener('click', () => {
      let fromHere = false;
      try { fromHere = !!document.referrer && new URL(document.referrer).origin === location.origin; } catch (e) { /* ignore */ }
      if (fromHere && history.length > 1) { history.back(); return; }
      const crumbs = [...document.querySelectorAll('.crumbs a, .pd-crumbs a')];
      location.href = crumbs.length ? crumbs[crumbs.length - 1].href : `${base}index.html`;
    });
  })();

  // Phone header: stays at the top, slides away while scrolling down and comes back as soon as the visitor
  // scrolls up. --hdr-off = how much of the top it covers right now (sticky bars below it use it).
  (function () {
    const slot = document.getElementById('header');
    if (!slot) return;
    const mq = window.matchMedia('(max-width: 900px)');
    const root = document.documentElement;
    let lastY = window.scrollY, hidden = false, ticking = false;
    const setOff = () => root.style.setProperty('--hdr-off', hidden ? '0px' : `${slot.offsetHeight}px`);
    const setHidden = (h) => { if (h === hidden) return; hidden = h; slot.classList.toggle('hdr-hide', h); setOff(); };
    // Never hide while something in or from the header is open (search panel, sheets).
    const busy = () => /(hs-open|msheet-lock|flt-lock)/.test(root.className) || document.activeElement === document.getElementById('hsInput');
    const onScroll = () => {
      ticking = false;
      const y = Math.max(0, window.scrollY);
      if (!mq.matches || busy() || y < slot.offsetHeight) { setHidden(false); lastY = y; return; }
      if (Math.abs(y - lastY) < 8) return; // ignore jitter
      setHidden(y > lastY);
      lastY = y;
    };
    window.addEventListener('scroll', () => { if (!ticking) { ticking = true; requestAnimationFrame(onScroll); } }, { passive: true });
    mq.addEventListener('change', onScroll);
    setOff();
  })();

  // Phone bottom bar: Kategori opens the category sheet (X, Escape or the tab again close it).
  (function () {
    const holder = document.createElement('div');
    holder.innerHTML = bottomNav.trim();
    document.body.append(...holder.children);
    const tab = document.getElementById('mnavCat'), sheet = document.getElementById('msheet');
    const set = (on) => {
      sheet.classList.toggle('open', on);
      tab.setAttribute('aria-expanded', on ? 'true' : 'false');
      tab.classList.toggle('on', on);
      document.documentElement.classList.toggle('msheet-lock', on); // page behind does not scroll
      if (on) document.getElementById('msheetX').focus({ preventScroll: true });
      if (on) overlay.open('cat', () => set(false)); else overlay.closed('cat'); // phone back gesture closes it
    };
    tab.addEventListener('click', () => { const on = !sheet.classList.contains('open'); set(on); if (on) fill(); });

    // Rail (left) scrolls the pane (right) to a category; scrolling the pane marks the category in the rail.
    const rail = document.getElementById('msr'), pane = document.getElementById('msp');
    const railItems = [...rail.querySelectorAll('.msr-i')];
    let jumping = 0;
    const mark = (id) => railItems.forEach((b) => {
      const on = b.dataset.sec === id;
      b.classList.toggle('on', on);
      if (on) { b.setAttribute('aria-current', 'true'); b.scrollIntoView({ block: 'nearest' }); } else b.removeAttribute('aria-current');
    });
    railItems.forEach((b) => b.addEventListener('click', () => {
      const sec = document.getElementById(b.dataset.sec);
      mark(b.dataset.sec);
      clearTimeout(jumping);
      jumping = setTimeout(() => { jumping = 0; }, 600); // the smooth scroll must not re-mark the rail on its way
      pane.scrollTo({ top: sec.offsetTop - pane.offsetTop - 8, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    }));
    pane.addEventListener('scroll', () => {
      if (jumping) return;
      const secs = [...pane.querySelectorAll('.msp-sec')];
      const atEnd = pane.scrollTop + pane.clientHeight >= pane.scrollHeight - 2;
      const cur = atEnd ? secs[secs.length - 1] : secs.filter((s) => s.offsetTop - pane.offsetTop - 40 <= pane.scrollTop).pop() || secs[0];
      mark(cur.id);
    }, { passive: true });

    // Once the search index is loaded: sub-category tiles get a product photo (only sub-categories that really
    // have products), plus size and brand chips. Until then the plain links from CAT_COLS stay.
    const WORD = { ac: 'ac', kulkas: 'kulkas', freezer: 'freezer', 'mesin-cuci': 'mesin cuci', tv: 'tv', 'elektronik-rumah': 'elektronik rumah' };
    const LABEL = { 'ac:Standard': 'AC Standard', 'ac:Inverter': 'AC Inverter', 'kulkas:Inverter': 'Kulkas Inverter', 'mesin-cuci:Top Loading': '1 Tabung (Top Loading)', 'mesin-cuci:Twin Tube': '2 Tabung (Twin Tube)', 'mesin-cuci:Inverter': 'Mesin Cuci Inverter' };
    const href = (query, g) => `${base}cari.html?q=${encodeURIComponent(query)}${g ? `&g=${encodeURIComponent(g)}` : ''}`;
    const pkText = (n) => (n === 0.5 ? '1/2' : n === 0.75 ? '3/4' : String(n).replace('.', ','));
    const brandOf = (x) => String(x.t).replace(/^(ac|kulkas|showcase|freezer|mesin cuci|tv|dispenser|air cooler|air purifier|kompor gas|kompor|speaker|soundbar)\s+/i, '').split(' ')[0];
    const tile = (label, link, photo) => `<a class="msp-tile" href="${esc(link)}"><span class="msp-img">${photo ? `<img src="${esc(photo)}" alt="" loading="lazy">` : ''}</span><span>${esc(label)}</span></a>`;
    const chips = (title, list) => (list.length ? `<div class="msp-ct">${title}</div><div class="msp-chips">${list.map(([l, h]) => `<a href="${esc(h)}">${esc(l)}</a>`).join('')}</div>` : '');
    let filled = null;
    const fill = () => filled || (filled = loadIndex().then((all) => {
      for (const c of CAT_KEYS) {
        const list = all.filter((x) => x.c === c);
        const tiles = pane.querySelector(`.msp-tiles[data-cat="${c}"]`), extra = pane.querySelector(`.msp-extra[data-cat="${c}"]`);
        if (!list.length || !tiles) continue;
        const count = new Map();
        list.forEach((x) => (x.g || []).forEach((g) => count.set(g, (count.get(g) || 0) + 1)));
        const sizeGroup = (g) => /\bPK$|"$/.test(g);
        const groups = [...count].filter(([g, n]) => !sizeGroup(g) && n >= 2).map(([g]) => g);
        const photo = (g) => { const inG = list.filter((x) => x.i && (x.g || []).includes(g)); return ((inG.find((x) => x.f) || inG[0]) || {}).i; };
        // no product photo yet in that sub-category: the category icon instead of an empty box
        let html = groups.map((g) => { const ph = photo(g); return ph ? tile(LABEL[`${c}:${g}`] || g, href(WORD[c], g), ph) : `<a class="msp-tile" href="${esc(href(WORD[c], g))}"><span class="msp-img msp-calc">${CAT_ICONS[c] || ''}</span><span>${esc(LABEL[`${c}:${g}`] || g)}</span></a>`; }).join('');
        if (c === 'ac') html += `<a class="msp-tile" href="${base}kalkulator-pk.html"><span class="msp-img msp-calc">${CAT_ICONS.ac}</span><span>Kalkulator PK</span></a>`;
        tiles.innerHTML = html;
        const sizes = c === 'ac'
          ? [...new Set(list.flatMap((x) => x.v))].sort((a, b) => a - b).map((n) => [`${pkText(n)} PK`, href(`ac ${pkText(n)} pk`)])
          : [...count.keys()].filter((g) => /"$/.test(g)).sort((a, b) => parseFloat(a) - parseFloat(b)).map((g) => [g.replace('"', ' inch'), href(WORD[c], g)]);
        const brands = new Map();
        list.forEach((x) => { const b = brandOf(x); const k = b.toLowerCase(); brands.set(k, { b: (brands.get(k) || {}).b || b, n: ((brands.get(k) || {}).n || 0) + 1 }); });
        const brandList = [...brands.values()].sort((a, b) => b.n - a.n || a.b.localeCompare(b.b)).map(({ b }) => [b, href(`${WORD[c]} ${b}`)]);
        extra.innerHTML = chips(c === 'ac' ? 'Ukuran PK' : 'Ukuran layar', sizes) + chips('Merek', brandList);
      }
    }).catch(() => {}));
    document.getElementById('msheetX').addEventListener('click', () => { set(false); tab.focus(); });
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && sheet.classList.contains('open')) { set(false); tab.focus(); } });
    // A link inside the sheet that stays on this page (or the back button returning here) leaves it closed.
    window.addEventListener('pageshow', () => set(false));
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
