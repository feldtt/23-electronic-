// Seller Center core: API calls, login screen, toasts, shared state, and the category / sub-category form fields.

const API = `http://${location.hostname}:8082/api`;
export const $ = (s, el = document) => el.querySelector(s);
export const view = $('#view');
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const nf = new Intl.NumberFormat('en-US');
// Pricing rule; the server enforces it (PRICING in scripts/admin/products.mjs), keep the two equal.
export const PRICING = { markup: 600000, maxDiscount: 300000 };

export const CATS = [
  { v: 'ac', l: 'AC' }, { v: 'kulkas', l: 'Fridge' },
  { v: 'mesin-cuci', l: 'Washing Machine' }, { v: 'tv', l: 'TV & Audio' },
  { v: 'freezer', l: 'Freezer' }, { v: 'elektronik-rumah', l: 'Elektronik Rumah' },
];
export const catLabel = (v) => tax.categories.find((c) => c.v === v)?.l || CATS.find((c) => c.v === v)?.l || String(v).replace(/-/g, ' ').replace(/\b\w/g, (m) => m.toUpperCase());
const slug = (s) => String(s).toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
// Built-in categories plus any already used by products
export let tax = { categories: [], groups: [] };
export let products = [];
// Imported bindings are read-only in other modules: they change these through the setters.
export const setTax = (v) => { tax = v; };
export const setProducts = (v) => { products = v; };
export const allCats = () => {
  const out = CATS.map((c) => ({ v: c.v, l: catLabel(c.v) }));
  for (const c of tax.categories) if (!out.some((k) => k.v === c.v)) out.push(c);
  for (const v of new Set(products.map((x) => x.category))) if (v && !out.some((k) => k.v === v)) out.push({ v, l: catLabel(v) });
  return out;
};
const saveTax = (type, name) => api('/taxonomy', { method: 'POST', body: JSON.stringify({ type, name }) }).then((t) => { tax = t; }).catch((e) => toast(e.message, true));
export const groupsOf = (p) => [].concat(p.group ?? []).map((x) => String(x).trim()).filter(Boolean);
const btnCss = 'flex:none;width:38px;padding:0;font-size:20px;line-height:1';
// Category: dropdown plus a "+" button that swaps to an inline input in the same row
export const catFieldHtml = (cur) => {
  const opts = allCats(); const known = opts.some((o) => o.v === cur);
  return `<div style="display:flex;gap:6px"><select id="f_cat" style="flex:1">${opts.map((o) => `<option value="${esc(o.v)}" ${o.v === cur ? 'selected' : ''}>${esc(o.l)}</option>`).join('')}${cur && !known ? `<option value="${esc(cur)}" selected>${esc(catLabel(cur))}</option>` : ''}</select><input type="text" id="f_cat_new" placeholder="New category name" hidden style="flex:1"><button type="button" class="btn btn-ghost" id="f_cat_add" style="${btnCss}" title="Add new category">+</button></div>`;
};
export const wireCat = (root) => {
  const sel = root.querySelector('#f_cat'), inp = root.querySelector('#f_cat_new'), btn = root.querySelector('#f_cat_add');
  const commit = () => {
    const name = inp.value.trim(), v = slug(name);
    if (v) {
      if (![...sel.options].some((o) => o.value === v)) { sel.add(new Option(name, v)); saveTax('category', name); }
      sel.value = v;
    }
    inp.value = ''; inp.hidden = true; sel.hidden = false; btn.textContent = '+';
  };
  btn.onclick = () => {
    if (inp.hidden) { inp.hidden = false; sel.hidden = true; btn.textContent = '✓'; inp.focus(); } else commit();
  };
  inp.onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); commit(); } };
  return () => { if (!inp.hidden) commit(); return sel.value; };
};
// Sub-categories: chip box with an input and a "+" button; several allowed
// Custom pick list. Stays open after a pick; each item toggles on/off, so a wrong click is undone with one more click.
const suggest = (inp, host, items, isOn, toggle) => {
  host.classList.add('sug-host');
  const box = document.createElement('div'); box.className = 'sug'; box.hidden = true; host.appendChild(box);
  const show = () => {
    const k = inp.value.trim().toLowerCase();
    const m = items().filter((g) => g.toLowerCase().includes(k));
    box.innerHTML = m.map((g) => `<button type="button" class="${isOn(g) ? 'on' : ''}" data-v="${esc(g)}"><span class="ck">${isOn(g) ? '✓' : ''}</span>${esc(g)}</button>`).join('');
    box.hidden = !m.length;
  };
  inp.addEventListener('focus', show); inp.addEventListener('click', show); inp.addEventListener('input', show);
  host.addEventListener('mousedown', (e) => { if (!e.target.closest('.sug') && e.target !== inp && !e.target.closest('button')) { e.preventDefault(); inp.focus(); show(); } });
  inp.addEventListener('blur', () => { box.hidden = true; });
  box.addEventListener('mousedown', (e) => { const b = e.target.closest('button'); if (!b) return; e.preventDefault(); toggle(b.dataset.v); show(); inp.focus(); });
  return show;
};
export const groupFieldHtml = () => `<div id="f_group_box" style="display:flex;flex-wrap:wrap;gap:6px;align-items:center;border:1px solid var(--line,#ccc);border-radius:8px;padding:6px"><span id="f_group_chips" style="display:contents"></span><input type="text" id="f_group_in" placeholder="Type or pick a sub-category" style="flex:1;min-width:140px;border:0;outline:0;background:transparent"><button type="button" class="btn btn-ghost btn-sm" id="f_group_add" title="Pick from existing sub-categories (or type a new one)">+</button></div>`;
export const wireGroups = (root, initial, all) => {
  let list = [...initial];
  const chips = root.querySelector('#f_group_chips'), inp = root.querySelector('#f_group_in');
  const has = (g) => list.some((x) => x.toLowerCase() === g.toLowerCase());
  let refresh = () => {};
  const toggle = (g) => { if (has(g)) list = list.filter((x) => x.toLowerCase() !== g.toLowerCase()); else list.push(g); draw(); };
  refresh = suggest(inp, root.querySelector('#f_group_box'), () => [...new Set([...all, ...list])], has, toggle);
  const draw = () => {
    chips.innerHTML = list.map((g, i) => `<span class="pill b" style="display:inline-flex;gap:6px;align-items:center">${esc(g)}<button type="button" data-i="${i}" aria-label="Remove" style="border:0;background:none;cursor:pointer;font-size:15px;line-height:1;color:inherit">×</button></span>`).join('');
    chips.querySelectorAll('button').forEach((b) => (b.onclick = () => { list.splice(+b.dataset.i, 1); draw(); if (!inp.parentNode.querySelector('.sug').hidden) refresh(); }));
  };
  const add = () => { const v = inp.value.trim(); if (v && !list.some((x) => x.toLowerCase() === v.toLowerCase())) { list.push(v); saveTax('group', v); } inp.value = ''; draw(); };
  // "+" opens the list of existing sub-categories (from the Categories page); typing a brand-new name and pressing "+" creates it
  const plus = root.querySelector('#f_group_add');
  plus.onmousedown = (e) => e.preventDefault();
  plus.onclick = () => {
    const v = inp.value.trim();
    if (v && !all.some((x) => x.toLowerCase() === v.toLowerCase())) { add(); inp.focus(); }
    else { inp.focus(); refresh(); }
  };
  inp.onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); add(); } };
  draw();
  return () => { add(); return list; };
};


// ---------- custom dropdowns: every <select> gets the same look as the sub-category pick list ----------
function enhanceSelect(sel) {
  if (sel._ui || sel.multiple) return;
  const ui = document.createElement('div'); ui.className = 'dd sug-host';
  const btn = document.createElement('button'); btn.type = 'button'; btn.className = 'dd-btn';
  const box = document.createElement('div'); box.className = 'sug'; box.hidden = true;
  ui.append(btn, box); sel.after(ui); sel.style.display = 'none'; sel._ui = ui;
  const sync = () => { const o = sel.options[sel.selectedIndex]; btn.textContent = o ? o.textContent : ''; btn.classList.toggle('ph', !!o && o.value === ''); };
  const close = () => { box.hidden = true; };
  const open = () => {
    box.innerHTML = [...sel.options].map((o, i) => `<button type="button" data-i="${i}" class="${i === sel.selectedIndex ? 'on' : ''}"><span class="ck">${i === sel.selectedIndex ? '✓' : ''}</span>${esc(o.textContent)}</button>`).join('');
    box.hidden = false;
  };
  btn.onclick = () => { if (box.hidden) open(); else close(); };
  box.addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    sel.selectedIndex = +b.dataset.i; sync(); close();
    sel.dispatchEvent(new Event('change', { bubbles: true }));
  });
  document.addEventListener('mousedown', (e) => { if (!ui.contains(e.target)) close(); });
  ui.addEventListener('keydown', (e) => { if (e.key === 'Escape') close(); });
  const proto = HTMLSelectElement.prototype;
  for (const k of ['value', 'selectedIndex']) {
    const d = Object.getOwnPropertyDescriptor(proto, k);
    Object.defineProperty(sel, k, { configurable: true, get() { return d.get.call(this); }, set(v) { d.set.call(this, v); sync(); } });
  }
  const hd = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'hidden');
  Object.defineProperty(sel, 'hidden', { configurable: true, get() { return hd.get.call(this); }, set(v) { hd.set.call(this, v); ui.hidden = !!v; } });
  sel._sync = sync; sync();
}
const enhanceAll = () => document.querySelectorAll('select').forEach(enhanceSelect);
new MutationObserver(enhanceAll).observe(document.body, { childList: true, subtree: true });
enhanceAll();

// ---------- api ----------
// credentials: 'include' sends the HttpOnly session cookie set by /api/login.
export async function api(path, opt = {}) {
  const res = await fetch(API + path, {
    ...opt,
    credentials: 'include',
    headers: { 'X-Admin': '1', ...(opt.body && !(opt.body instanceof Blob) ? { 'Content-Type': 'application/json' } : {}), ...opt.headers },
  });
  const data = await res.json().catch(() => ({}));
  if (res.status === 401 && data.login && path !== '/login') showLogin(data.setup ? data.error : '');
  if (!res.ok) throw Object.assign(new Error(data.error || `Error ${res.status}`), { status: res.status, data });
  return data;
}

// ---------- login ----------
// Everything typed here is sent as JSON text and only shown back with textContent.
export function showLogin(msg) {
  const box = $('#login');
  if (box.hidden) { box.hidden = false; $('#lgPass').value = ''; setTimeout(() => $('#lgUser').focus(), 0); }
  loginError(msg);
}
function loginError(msg) {
  const el = $('#lgErr');
  el.textContent = msg || '';
  el.hidden = !msg;
}
$('#loginForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const username = $('#lgUser').value.trim();
  const password = $('#lgPass').value;
  if (!username || !password) return loginError('Enter your username and password.');
  const btn = $('#lgBtn'); btn.disabled = true; loginError('');
  try {
    await api('/login', { method: 'POST', body: JSON.stringify({ username, password }) });
    location.reload();
  } catch (err) {
    $('#lgPass').value = '';
    if (err.status === 429) loginError(`Too many failed attempts. Try again in ${Math.ceil((err.data.retryAfter || 900) / 60)} minutes.`);
    else if (err.status === 401 || err.status === 503) loginError(err.message);
    else loginError('Could not reach the admin server. Is "npm run admin" running?');
    btn.disabled = false; $('#lgPass').focus();
  }
});
$('#logoutBtn').addEventListener('click', async () => {
  try { await api('/logout', { method: 'POST' }); } catch { /* ignore */ }
  location.reload();
});
// Hide the logo if the file is missing (replaces an inline onerror, which the CSP blocks).
document.querySelectorAll('.brand-logo').forEach((img) => {
  const hide = () => { img.style.display = 'none'; };
  if (img.complete && !img.naturalWidth) hide(); else img.addEventListener('error', hide);
});

export function toast(msg, err) {
  const t = document.createElement('div');
  t.className = 'toast' + (err ? ' err' : '');
  t.textContent = msg;
  $('#toasts').appendChild(t);
  setTimeout(() => t.remove(), err ? 5000 : 2600);
}

export async function checkServer() {
  const el = $('#srv');
  try {
    await api('/products');
    el.className = 'srv ok'; el.lastElementChild.textContent = 'Server online';
    return true;
  } catch (err) {
    if (err.status === 401) { el.className = 'srv ok'; el.lastElementChild.textContent = 'Server online'; return false; }
    el.className = 'srv bad'; el.lastElementChild.textContent = 'Server offline';
    return false;
  }
}
export const offlineBanner = () => `<div class="banner"><b>The admin server is not running.</b> Open a new terminal in the project folder and run <span class="code">npm.cmd run admin</span>, then reload this page.</div>`;
