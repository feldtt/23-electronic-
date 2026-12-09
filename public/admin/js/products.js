// Products page: table, search, tabs, bulk actions, inline cost edit.
import { $, PRICING, allCats, api, catLabel, checkServer, esc, groupsOf, offlineBanner, products, setProducts, setTax, tax, toast, view } from "./core.js";
import { setPending } from "./main.js";
import { openImport, photosOf } from "./import.js";
import { openDrawer } from "./drawer.js";

// =====================================================================
// PRODUCTS
// =====================================================================
export let tab = 'all';
export let q = '';
let sort = 'order';
let issueFilter = '';
export const selected = new Set();

export async function reloadAll() { setProducts(await api('/products')); setTax(await api('/taxonomy')); $('#navCount').textContent = products.length; }

export async function renderProducts() {
  view.innerHTML = `<div class="empty">Loading…</div>`;
  try { await reloadAll(); } catch { view.innerHTML = offlineBanner(); checkServer(); return; }
  checkServer();
  selected.clear();
  drawList(true);
}

export const fmtNum = (n) => Number(n).toLocaleString('id-ID');
// The cost (modal) box uses commas, as the owner asked: 2,750,000.
export const fmtCost = (n) => Number(n).toLocaleString('en-US');
// Formats a cost box with commas while typing, keeping the caret after the same digit.
export function commaInput(inp) {
  inp.addEventListener('input', () => {
    const digitsBefore = inp.value.slice(0, inp.selectionStart ?? inp.value.length).replace(/\D/g, '').length;
    const n = parsePriceInput(inp.value);
    inp.value = n ? fmtCost(n) : '';
    let pos = 0;
    for (let seen = 0; pos < inp.value.length && seen < digitsBefore; pos++) if (/\d/.test(inp.value[pos])) seen++;
    if (document.activeElement === inp) inp.setSelectionRange(pos, pos);
  });
}
// Under the stock box in the table.
const stockNote = (s) => (s == null ? 'Not tracked' : s === 0 ? 'Out of stock' : 'In stock');
// Under the cost box in the table: what the website shows.
const priceNote = (p) => !(p.price > 0) ? 'No price'
  : `Sells Rp ${fmtNum(p.price - (p.discount || 0))}${p.discount > 0 ? ` <s>Rp ${fmtNum(p.price)}</s>` : ''}${p.cost > 0 ? '' : ' (no cost)'}`;
export const parsePriceInput = (v) => { const d = String(v ?? '').replace(/[^\d]/g, ''); return d ? Number(d) : 0; };

// Data completeness: what a visitor would find missing on the product card
const issuesOf = (p) => {
  const i = [];
  if (!photosOf(p).length) i.push({ k: 'photo', l: 'No photo' });
  if (!String(p.description || '').trim()) i.push({ k: 'desc', l: 'No description' });
  if (!groupsOf(p).length) i.push({ k: 'group', l: 'No sub-category' });
  if (p.stock === 0) i.push({ k: 'stock', l: 'Out of stock' });
  return i;
};
const incomplete = (p) => issuesOf(p).some((x) => x.k !== 'stock');

export function filtered() {
  let list = products.filter((p) => (tab === 'all' || p.category === tab));
  if (issueFilter === 'any') list = list.filter(incomplete);
  else if (issueFilter) list = list.filter((p) => issuesOf(p).some((x) => x.k === issueFilter));
  if (q) { const k = q.toLowerCase(); list = list.filter((p) => `${p.title} ${p.model || ''} ${p.variant || ''} ${groupsOf(p).join(' ')} ${p.description}`.toLowerCase().includes(k)); }
  const cmp = {
    order: (a, b) => (a.order ?? 1000) - (b.order ?? 1000) || a.title.localeCompare(b.title),
    name: (a, b) => a.title.localeCompare(b.title),
    hidden: (a, b) => (a.published === b.published ? 0 : a.published ? 1 : -1) || a.title.localeCompare(b.title),
    stock: (a, b) => (a.stock ?? 1e9) - (b.stock ?? 1e9) || a.title.localeCompare(b.title),
  }[sort];
  return list.sort(cmp);
}

// Refresh tab counts and the "incomplete" banner in place (no full page redraw, so nothing flickers)
function updateCounts() {
  document.querySelectorAll('#tabs button').forEach((b) => {
    const n = products.filter((p) => b.dataset.t === 'all' || p.category === b.dataset.t).length;
    const sp = b.querySelector('span'); if (sp && sp.textContent !== String(n)) sp.textContent = n;
  });
  const n = products.filter(incomplete).length, ban = $('#view > .banner.warn');
  if (!n) { if (ban) ban.remove(); return; }
  const html = `<b>${n} products are incomplete</b> (missing photo, description, or sub-category). <a href="#" id="showInc">Show</a>`;
  if (ban) { if (ban.innerHTML !== html) { ban.innerHTML = html; } } else return;
  const inc = $('#showInc'); if (inc) inc.onclick = (e) => { e.preventDefault(); issueFilter = 'any'; $('#issue').value = 'any'; drawList(false); };
}
export const seriesNames = () => [...new Set(products.map((p) => String(p.series || '').trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b));
export async function bulk(action, value, okMsg) {
  const ids = [...selected];
  try {
    const r = await api('/products/bulk', { method: 'POST', body: JSON.stringify({ ids, action, value }) });
    await reloadAll();
    if (action === 'delete') selected.clear(); else for (const id of [...selected]) if (!products.some((p) => p.id === id)) selected.delete(id);
    setPending(true); updateCounts(); drawList(false);
    const noLabel = action === 'series' ? products.filter((p) => selected.has(p.id) && !String(p.variant || '').trim()).length : 0;
    if (noLabel) toast(`${okMsg}. ${noLabel} product(s) have no choice label (e.g. 1/2 PK): open Edit to set it, otherwise they are not grouped.`, true);
    else toast(okMsg || `${r.changed} products updated`);
  } catch (err) { toast(err.message, true); }
}

function drawBulk() {
  const el = $('#bulk');
  if (!selected.size) { el.hidden = true; return; }
  const groups = [...new Set([...products.flatMap(groupsOf), ...tax.groups])].sort();
  const selGroups = [...new Set(products.filter((p) => selected.has(p.id)).flatMap(groupsOf))].sort();
  // The bar is built once and then only updated in place, so it never flickers
  const setOpts = (sel, head, opts) => {
    const cur = [...sel.options].map((o) => o.value).join(''), next = ['', ...opts.map((o) => o[0])].join('');
    if (cur !== next) { sel.innerHTML = `<option value="">${head}</option>` + opts.map(([v, l]) => `<option value="${esc(v)}">${esc(l)}</option>`).join(''); }
    sel.value = ''; if (sel._sync) sel._sync();
  };
  if (el.dataset.built) {
    el.hidden = false;
    $('#bk_count').textContent = `${selected.size} selected`;
    setOpts($('#bk_add'), 'Add sub-category…', groups.map((g) => [g, g]));
    setOpts($('#bk_rm'), 'Remove sub-category…', [...(selGroups.length ? [['__all__', 'All sub-categories']] : []), ...selGroups.map((g) => [g, g])]);
    setOpts($('#bk_cat'), 'Move to category…', allCats().map((c) => [c.v, c.l]));
    setOpts($('#bk_series'), 'Add to series…', [['__new__', '+ New series…'], ...seriesNames().map((n) => [n, n]), ['__none__', '— Remove from series']]);
    return;
  }
  el.dataset.built = '1';
  el.hidden = false;
  el.innerHTML = `<b id="bk_count">${selected.size} selected</b>
    <button class="btn btn-ghost btn-sm" data-a="publish">Show</button>
    <button class="btn btn-ghost btn-sm" data-a="hide">Hide</button>
    <button class="btn btn-ghost btn-sm" data-a="ready" title="Website button: Order">Ready to order</button>
    <button class="btn btn-ghost btn-sm" data-a="checkFirst" title="Website button: Tanya stok & harga">Cek gudang</button>
    <select id="bk_cat"><option value="">Move to category…</option>${allCats().map((c) => `<option value="${esc(c.v)}">${esc(c.l)}</option>`).join('')}</select>
    <span class="inl"><input type="number" id="bk_stock" min="0" placeholder="Stock"><button class="btn btn-ghost btn-sm" data-a="stock">Set</button></span>
    <span class="inl"><span class="prw"><input type="text" inputmode="numeric" id="bk_disc" placeholder="Discount"></span><button class="btn btn-ghost btn-sm" data-a="discount">Set</button></span>
    <select id="bk_add"><option value="">Add sub-category…</option>${groups.map((g) => `<option value="${esc(g)}">${esc(g)}</option>`).join('')}</select>
    <select id="bk_rm"><option value="">Remove sub-category…</option>${selGroups.length ? `<option value="__all__">All sub-categories</option>` : ''}${selGroups.map((g) => `<option value="${esc(g)}">${esc(g)}</option>`).join('')}</select>
    <select id="bk_series"><option value="">Add to series…</option><option value="__new__">+ New series…</option>${seriesNames().map((n) => `<option value="${esc(n)}">${esc(n)}</option>`).join('')}<option value="__none__">— Remove from series</option></select>
    <span class="inl" id="bk_snew" hidden><input type="text" id="bk_sname" placeholder="New series name"><button class="btn btn-primary btn-sm" id="bk_sgo">Add</button></span>
    <button class="btn btn-danger btn-sm" data-a="delete">Delete</button>
    <button class="btn btn-ghost btn-sm" data-a="clear">Cancel</button>`;
  $('#bk_series').onchange = (e) => {
    const v = e.target.value; if (!v) return;
    e.target.value = '';
    if (v === '__none__') return bulk('clearSeries', null, 'Removed from series');
    if (v === '__new__') { $('#bk_snew').hidden = false; $('#bk_sname').focus(); return; }
    bulk('series', v, `Added to series "${v}"`);
  };
  const addNewSeries = () => {
    const n = $('#bk_sname').value.trim(); if (!n) return toast('Enter a series name', true);
    $('#bk_sname').value = ''; $('#bk_snew').hidden = true;
    bulk('series', n, `Added to series "${n}"`);
  };
  $('#bk_sgo').onclick = addNewSeries;
  $('#bk_sname').onkeydown = (e) => { if (e.key === 'Enter') addNewSeries(); if (e.key === 'Escape') { $('#bk_snew').hidden = true; } };
  $('#bk_add').onchange = (e) => { const v = e.target.value; if (v) bulk('addGroup', v, `Sub-category "${v}" added`); };
  $('#bk_rm').onchange = (e) => {
    const v = e.target.value; if (!v) return;
    if (v === '__all__') bulk('clearGroup', null, 'Sub-categories cleared');
    else bulk('removeGroup', v, `Sub-category "${v}" removed`);
  };
  let armed = false;
  el.onclick = (e) => {
    const b = e.target.closest('button[data-a]'); if (!b) return;
    const a = b.dataset.a;
    if (a === 'publish') bulk('publish', null, 'Product shown');
    else if (a === 'hide') bulk('hide', null, 'Product hidden');
    else if (a === 'ready') bulk('checkFirst', false, 'Ready to order: button says Order');
    else if (a === 'checkFirst') bulk('checkFirst', true, 'Cek gudang: button says Tanya stok & harga');
    else if (a === 'clear') { selected.clear(); drawList(false); }
    else if (a === 'stock') { const v = $('#bk_stock').value; if (v === '') return toast('Enter a stock number', true); bulk('stock', Number(v), 'Stock updated'); }
    else if (a === 'discount') {
      const v = $('#bk_disc').value; if (v.trim() === '') return toast('Enter a discount (0 removes it)', true);
      if (parsePriceInput(v) > PRICING.maxDiscount) return toast(`Discount can be at most Rp ${fmtNum(PRICING.maxDiscount)}`, true);
      bulk('discount', parsePriceInput(v), 'Discount updated');
    }
    else if (a === 'delete') {
      if (!armed) { armed = true; b.textContent = 'Click again to delete'; setTimeout(() => { armed = false; b.textContent = 'Delete'; }, 3500); return; }
      bulk('delete', null, 'Product deleted');
    }
  };
  $('#bk_cat').onchange = (e) => { if (e.target.value) bulk('category', e.target.value, 'Category moved'); };
}

export function drawList(full) {
  if (full) {
    const count = (v) => products.filter((p) => v === 'all' || p.category === v).length;
    const nIncomplete = products.filter(incomplete).length;
    view.innerHTML = `
      ${nIncomplete ? `<div class="banner warn"><b>${nIncomplete} products are incomplete</b> (missing photo, description, or sub-category). <a href="#" id="showInc">Show</a></div>` : ''}
      <div class="card">
        <div class="tabs" id="tabs">${[{ v: 'all', l: 'All' }, ...allCats()].map((c) => `<button data-t="${esc(c.v)}" class="${c.v === tab ? 'on' : ''}">${esc(c.l)}<span>${count(c.v)}</span></button>`).join('')}</div>
        <div class="tools">
          <label class="search"><svg viewBox="0 0 24 24"><path d="M10 2a8 8 0 105.3 14l5.4 5.4 1.4-1.4-5.4-5.4A8 8 0 0010 2zm0 2a6 6 0 110 12 6 6 0 010-12z"/></svg><input id="q" type="search" placeholder="Search name, type, or description" value="${esc(q)}"></label>
          <select id="sort"><option value="order">Display order</option><option value="name">Name A–Z</option><option value="stock">Lowest stock</option><option value="hidden">Hidden first</option></select>
          <select id="issue"><option value="">All completeness</option><option value="any">Needs completing</option><option value="photo">No photo</option><option value="desc">No description</option><option value="group">No sub-category</option><option value="stock">Out of stock</option></select>
          <button class="btn btn-ghost" id="impBtn">Import / Export</button>
          <button class="btn" id="addBtn">+ Add product</button>
        </div>
        <div class="bulkbar" id="bulk" hidden></div>
        <div class="tbl-wrap" id="tbl"></div>
        <div class="pager" id="pager"></div>
      </div>`;
    $('#sort').value = sort; $('#issue').value = issueFilter;
    $('#tabs').onclick = (e) => { const b = e.target.closest('button'); if (!b) return; tab = b.dataset.t; selected.clear(); drawList(true); };
    $('#q').oninput = (e) => { q = e.target.value; drawList(false); };
    $('#sort').onchange = (e) => { sort = e.target.value; drawList(false); };
    $('#issue').onchange = (e) => { issueFilter = e.target.value; drawList(false); };
    $('#addBtn').onclick = () => openDrawer(null);
    $('#impBtn').onclick = openImport;
    const inc = $('#showInc'); if (inc) inc.onclick = (e) => { e.preventDefault(); issueFilter = 'any'; $('#issue').value = 'any'; drawList(false); };
  }
  const list = filtered();
  $('#pager').textContent = `Showing ${list.length} of ${products.length} products`;
  const allOn = list.length && list.every((p) => selected.has(p.id));
  $('#tbl').innerHTML = list.length ? `<table><thead><tr><th style="width:34px"><input type="checkbox" id="selAll" ${allOn ? 'checked' : ''} aria-label="Select all"></th><th>Product</th><th>Category / type</th><th>Stock</th><th>Cost (Rp)</th><th title="On = stock or price not sure: the website button says Tanya stok & harga instead of Order">Cek gudang</th><th>Visible</th><th></th></tr></thead><tbody>${list.map((p) => {
    const iss = issuesOf(p).filter((x) => x.k !== 'stock');
    return `
    <tr data-id="${esc(p.id)}" class="${selected.has(p.id) ? 'sel' : ''}">
      <td><input type="checkbox" class="pick" ${selected.has(p.id) ? 'checked' : ''} aria-label="Select"></td>
      <td><div class="prod"><div class="thumb" style="${photosOf(p)[0] ? `background-image:url('${esc(photosOf(p)[0])}')` : ''}">${photosOf(p)[0] ? '' : 'No photo'}</div><div><b>${esc(p.title)}</b><small>${esc([p.model, p.variant].filter(Boolean).join(' · ') || p.description)}</small>${iss.length ? `<div class="issues">${iss.map((x) => `<span class="pill o">${x.l}</span>`).join('')}</div>` : ''}</div></div></td>
      <td><span class="pill b">${esc(catLabel(p.category))}</span><div style="color:var(--muted);font-size:12px;margin-top:4px">${esc(groupsOf(p).join(', ') || '—')}</div></td>
      <td><span class="stw"><button type="button" class="stb" data-d="-1" aria-label="Stock minus one">−</button><input type="text" inputmode="numeric" class="st" value="${p.stock == null ? '' : p.stock}" placeholder="–" aria-label="Stock"><button type="button" class="stb" data-d="1" aria-label="Stock plus one">+</button></span><small class="psub ssub${p.stock === 0 ? ' out' : ''}">${stockNote(p.stock)}</small></td>
      <td><span class="prw"><input type="text" inputmode="numeric" class="pr" value="${p.cost > 0 ? fmtCost(p.cost) : ''}" placeholder="Not set" aria-label="Cost in Rupiah"></span><small class="psub">${priceNote(p)}</small></td>
      <td><label class="sw" title="Cek gudang dulu: website button says Tanya stok &amp; harga instead of Order"><input type="checkbox" class="ck" ${p.check_first ? 'checked' : ''} aria-label="Cek gudang dulu"><span></span></label></td>
      <td><label class="sw"><input type="checkbox" class="tg" ${p.published !== false ? 'checked' : ''}><span></span></label></td>
      <td><div class="row-act"><button class="btn btn-ghost btn-sm dup" title="Make a copy of this product">Duplicate</button><button class="btn btn-ghost btn-sm ed">Edit</button></div></td>
    </tr>`; }).join('')}</tbody></table>` : `<div class="empty">No matching products.</div>`;
  drawBulk();
  const sa = $('#selAll');
  if (sa) sa.onchange = () => { list.forEach((p) => (sa.checked ? selected.add(p.id) : selected.delete(p.id))); drawList(false); };
  $('#tbl').querySelectorAll('tr[data-id]').forEach((tr) => {
    const id = tr.dataset.id;
    tr.querySelector('.pick').onchange = (e) => { e.target.checked ? selected.add(id) : selected.delete(id); tr.classList.toggle('sel', e.target.checked); drawBulk(); const s2 = $('#selAll'); if (s2) s2.checked = list.every((p) => selected.has(p.id)); };
    tr.querySelector('.ed').onclick = () => openDrawer(products.find((p) => p.id === id));
    tr.querySelector('.dup').onclick = () => {
      const src = products.find((p) => p.id === id);
      openDrawer(null, { ...src, title: `${src.title} (copy)`, published: false });
    };
    const pr = tr.querySelector('.pr');
    pr.onfocus = () => pr.select();
    const shown = (c) => (c > 0 ? fmtCost(c) : '');
    commaInput(pr);
    pr.onkeydown = (e) => { if (e.key === 'Enter') pr.blur(); else if (e.key === 'Escape') { pr.value = shown(products.find((p) => p.id === id).cost); pr.blur(); } };
    pr.onchange = async () => {
      const cur = products.find((p) => p.id === id), cost = parsePriceInput(pr.value);
      if (cost === (cur.cost || 0)) { pr.value = shown(cost); return; }
      pr.disabled = true;
      try {
        // Clearing the cost also clears the price (and a discount, which needs a price).
        const body = cost > 0 ? { cost } : { cost: 0, price: 0, discount: 0 };
        const saved = await api(`/products/${encodeURIComponent(id)}`, { method: 'PUT', body: JSON.stringify(body) });
        Object.assign(cur, saved);
        pr.value = shown(saved.cost);
        tr.querySelector('.psub').innerHTML = priceNote(saved);
        setPending(true); toast(saved.cost > 0 ? `Cost Rp ${fmtNum(saved.cost)}: sells for Rp ${fmtNum(saved.price)}` : 'Cost and price cleared');
      } catch (err) { pr.value = shown(cur.cost); toast(err.message, true); }
      pr.disabled = false;
    };
    // Stock: type a number, or − / + for one unit; empty = not tracked (the website shows nothing).
    const st = tr.querySelector('.st'), ssub = tr.querySelector('.ssub');
    const stShown = (s) => (s == null ? '' : String(s));
    const saveStock = async (stock) => {
      const cur = products.find((p) => p.id === id);
      if (stock === (cur.stock ?? null)) { st.value = stShown(stock); return; }
      tr.querySelectorAll('.st, .stb').forEach((x) => { x.disabled = true; });
      try {
        const saved = await api(`/products/${encodeURIComponent(id)}`, { method: 'PUT', body: JSON.stringify({ stock }) });
        Object.assign(cur, saved);
        st.value = stShown(saved.stock);
        ssub.textContent = stockNote(saved.stock); ssub.classList.toggle('out', saved.stock === 0);
        setPending(true); toast(saved.stock == null ? 'Stock not tracked' : saved.stock === 0 ? 'Out of stock' : `Stock ${saved.stock}`);
      } catch (err) { st.value = stShown(cur.stock); toast(err.message, true); }
      tr.querySelectorAll('.st, .stb').forEach((x) => { x.disabled = false; });
    };
    st.onfocus = () => st.select();
    st.oninput = () => { st.value = st.value.replace(/\D/g, ''); };
    st.onkeydown = (e) => { if (e.key === 'Enter') st.blur(); else if (e.key === 'Escape') { st.value = stShown(products.find((p) => p.id === id).stock); st.blur(); } };
    st.onchange = () => saveStock(st.value.trim() === '' ? null : Number(st.value));
    tr.querySelectorAll('.stb').forEach((b) => {
      b.onclick = () => {
        const cur = products.find((p) => p.id === id).stock;
        saveStock(Math.max(0, (cur ?? 0) + Number(b.dataset.d)));
      };
    });
    // "Cek gudang dulu" straight from the table: on = the website asks (Tanya stok & harga), off = Order.
    tr.querySelector('.ck').onchange = async (e) => {
      const on = e.target.checked;
      try {
        const saved = await api(`/products/${encodeURIComponent(id)}`, { method: 'PUT', body: JSON.stringify({ check_first: on }) });
        Object.assign(products.find((p) => p.id === id), saved);
        setPending(true); toast(on ? 'Cek gudang: button says Tanya stok & harga' : 'Ready: button says Order');
      } catch (err) { e.target.checked = !on; toast(err.message, true); }
    };
    tr.querySelector('.tg').onchange = async (e) => {
      const on = e.target.checked;
      try {
        const saved = await api(`/products/${encodeURIComponent(id)}`, { method: 'PUT', body: JSON.stringify({ published: on }) });
        Object.assign(products.find((p) => p.id === id), saved);
        setPending(true); toast(on ? 'Product shown' : 'Product hidden');
      } catch (err) { e.target.checked = !on; toast(err.message, true); }
    };
  });
}
