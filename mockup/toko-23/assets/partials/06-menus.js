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
