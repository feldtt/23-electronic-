// Product editor drawer (create / edit / delete one product, photo upload).
import { $, PRICING, api, catFieldHtml, esc, groupFieldHtml, groupsOf, products, setProducts, tax, toast, wireCat, wireGroups } from "./core.js";
import { setPending } from "./main.js";
import { commaInput, drawList, fmtCost, fmtNum, parsePriceInput, seriesNames, tab } from "./products.js";
import { guessVariant } from "./series.js";
import { photosOf, specsText } from "./import.js";

// ---------- drawer ----------
export let drawer;
export let scrim;
export function ensureDrawer() {
  if (drawer) return;
  scrim = document.createElement('div'); scrim.className = 'scrim'; scrim.onclick = closeDrawer;
  drawer = document.createElement('aside'); drawer.className = 'drawer';
  document.body.append(scrim, drawer);
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeDrawer(); });
}
export function closeDrawer() { drawer?.classList.remove('on'); scrim?.classList.remove('on'); }

export function openDrawer(p, tpl) {
  ensureDrawer();
  const isNew = !p;
  const d = p ? { ...p } : tpl ? { ...tpl } : { category: tab !== 'all' ? tab : 'ac', group: '', series: '', variant: '', title: '', model: '', photo: '', photos: [], alt: '', description: '', specs: [], wa_message: '', order: 1000, stock: null, cost: 0, price: 0, discount: 0, check_first: false, featured: false, published: true };
  const groups = [...new Set([...products.flatMap(groupsOf), ...tax.groups])].sort();
  drawer.innerHTML = `
    <div class="drawer-h"><h2>${isNew ? (tpl ? 'Duplicate product' : 'Add product') : 'Edit product'}</h2><button id="dx" aria-label="Close">×</button></div>
    <form class="drawer-b" id="pf" autocomplete="off">
      <div class="fld photo">
        <div class="thumb" id="pth"></div>
        <div>
          <div class="drop" id="drop">Click or drag photos here<br><small>JPG, PNG, WebP · max 8 MB each · the first photo is the main one</small></div>
          <input type="file" id="file" accept="image/jpeg,image/png,image/webp" multiple hidden>
        </div>
      </div>
      <div class="pl" id="pl"></div>
      <div class="fld"><label for="f_title">Name / model *</label><input type="text" id="f_title" required value="${esc(d.title)}"></div>
      <div class="two">
        <div class="fld"><label for="f_cat">Category</label>${catFieldHtml(d.category)}</div>
        <div class="fld"><label for="f_stock">Stock</label><input type="number" id="f_stock" min="0" value="${d.stock ?? ''}" placeholder="Not tracked"><small>Empty = not shown on the website. 0 = "Stok habis".</small></div>
      </div>
      <div class="fld" style="display:flex;align-items:center;gap:12px"><label class="sw"><input type="checkbox" id="f_check" ${d.check_first ? 'checked' : ''}><span></span></label><b>Cek gudang dulu</b><small>Stock or price not sure yet: the website button says "Tanya stok &amp; harga" instead of "Order".</small></div>
      <div class="two">
        <div class="fld"><label for="f_cost">Cost / modal (Rp)</label><span class="prw"><input type="text" inputmode="numeric" id="f_cost" value="${d.cost > 0 ? fmtCost(d.cost) : ''}" placeholder="Not set"></span><small>Selling price = cost + Rp ${fmtNum(PRICING.markup)}. The cost is never shown on the website.</small></div>
        <div class="fld"><label for="f_disc">Discount (Rp)</label><span class="prw"><input type="text" inputmode="numeric" id="f_disc" value="${d.discount > 0 ? fmtNum(d.discount) : ''}" placeholder="None"></span><small>At most Rp ${fmtNum(PRICING.maxDiscount)}. Shown as a struck-through price.</small></div>
      </div>
      <div class="psum" id="psum"></div>
      <div class="fld"><label for="f_group">Type / sub-categories</label>${groupFieldHtml()}<small>The FIRST one is the section the product is listed under on the category page; extra ones (e.g. Inverter) only add filter options.</small></div>
      <div class="fld"><label for="f_model">Model / sub heading</label><input type="text" id="f_model" value="${esc(d.model)}" placeholder="e.g. FTKH15YV14"><small>Shown under the product title (the model code). Keep the model out of the title, e.g. title "AC Daikin 1/2 PK Inverter", model "FTKH15YV14".</small></div>
      <div class="fld"><label for="f_series">Series (optional)</label><select id="f_series"><option value="">— Not in a series —</option>${[...new Set([...seriesNames(), ...(d.series ? [d.series] : [])])].sort((a, b) => a.localeCompare(b)).map((n) => `<option value="${esc(n)}"${n === d.series ? ' selected' : ''}>${esc(n)}</option>`).join('')}<option value="__new__">+ New series…</option></select><input type="text" id="f_series_new" placeholder="New series name" hidden style="margin-top:8px"><small>Products in the same series are shown as ONE card and ONE page with choice buttons (needs 2 or more). Manage all series in the Series tab.</small></div>
      <div class="fld"><label for="f_variant">Choice label</label><input type="text" id="f_variant" value="${esc(d.variant)}" placeholder="e.g. 1/2 PK"><small>The button text for this product inside the series (e.g. 1/2 PK, 3/4 PK, 1 PK).</small></div>
      <div class="fld"><label for="f_desc">Short description</label><textarea id="f_desc">${esc(d.description)}</textarea><small>Example: AC split ½ PK · 350 W · R32</small></div>
      <div class="fld"><label for="f_specs">Specifications (table)</label><textarea id="f_specs" rows="8" placeholder="Daya Listrik (Watt): 344 Watt&#10;Dimensi (p x t x l): 70 x 25 x 19 cm">${esc(specsText(d))}</textarea><small>One per line as <b>Label: value</b>. Shown as a table on the product page.</small></div>
      <div class="fld"><label for="f_wa">Pre-filled WhatsApp message</label><textarea id="f_wa">${esc(d.wa_message)}</textarea><small>Empty = default message containing the product name.</small></div>
      <div class="fld"><label for="f_alt">Photo alt text</label><input type="text" id="f_alt" value="${esc(d.alt)}"></div>
      <div class="fld" style="display:flex;align-items:center;gap:12px"><label class="sw"><input type="checkbox" id="f_feat" ${d.featured ? 'checked' : ''}><span></span></label><b>Featured product</b><small>Shown in "Produk Unggulan" on the home page.</small></div>
      <div class="fld" style="display:flex;align-items:center;gap:12px"><label class="sw"><input type="checkbox" id="f_pub" ${d.published !== false ? 'checked' : ''}><span></span></label><b>Show on website</b></div>
      <div class="preview"><h4>Card preview</h4><div class="pc"><div class="thumb" id="pv_th"></div><div><b id="pv_t"></b><div style="color:var(--muted);font-size:12.5px" id="pv_d"></div><span class="wa" id="pv_wa">Tanya stok</span></div></div></div>
    </form>
    <div class="drawer-f">
      ${isNew ? '<span></span>' : '<button type="button" class="btn btn-danger" id="del">Delete</button>'}
      <button type="button" class="btn btn-ghost" id="cancel">Cancel</button>
      <button type="submit" class="btn" id="save" form="pf">Save</button>
    </div>`;
  requestAnimationFrame(() => { drawer.classList.add('on'); scrim.classList.add('on'); });

  const g = (id) => $(id, drawer);
  const getCat = wireCat(drawer), getGroup = wireGroups(drawer, groupsOf(d), groups);
  let photos = [...photosOf(d)];
  // Price summary under the cost/discount fields, updated while typing.
  const sum = () => {
    const cost = parsePriceInput(g('#f_cost').value), disc = parsePriceInput(g('#f_disc').value);
    // Without a cost an older typed price stays, unless the cost was just cleared (then the price goes too).
    const price = cost > 0 ? cost + PRICING.markup : d.cost > 0 ? 0 : d.price || 0;
    const el = g('#psum'); el.classList.remove('bad');
    if (disc > PRICING.maxDiscount) { el.classList.add('bad'); el.textContent = `Discount too high: at most Rp ${fmtNum(PRICING.maxDiscount)}.`; return; }
    if (!price) { el.classList.toggle('bad', disc > 0); el.textContent = disc > 0 ? 'Fill in the cost first: a discount needs a price.' : 'No price yet: the website shows "Cek harga via WA".'; return; }
    const pays = price - disc;
    el.innerHTML = cost > 0
      ? `Normal price <b>Rp ${fmtNum(price)}</b>${disc ? ` · customer pays <b>Rp ${fmtNum(pays)}</b>` : ''} · profit <b>Rp ${fmtNum(pays - cost)}</b>`
      : `Price <b>Rp ${fmtNum(price)}</b>${disc ? ` · customer pays <b>Rp ${fmtNum(pays)}</b>` : ''} (entered before the cost rule; fill in the cost to use it)`;
  };
  commaInput(g('#f_cost'));
  ['#f_cost', '#f_disc'].forEach((id) => g(id).addEventListener('input', sum));
  sum();
  const paint = () => {
    const photo = photos[0] || '';
    const bg = photo ? `url('${photo.replace(/'/g, '%27')}')` : 'none';
    for (const id of ['#pth', '#pv_th']) { const el = g(id); el.style.backgroundImage = bg; el.textContent = photo ? '' : 'No photo'; }
    g('#pv_t').textContent = g('#f_title').value || 'Product name';
    g('#pv_d').textContent = g('#f_desc').value || 'Short description';
    // Same rule as the website (orderable in scripts/render/common.mjs): price, in stock, not "Cek gudang dulu".
    const priced = parsePriceInput(g('#f_cost').value) > 0 || d.price > 0;
    g('#pv_wa').textContent = g('#f_stock').value === '0' ? 'Tanya stok' : g('#f_check').checked || !priced ? 'Tanya stok & harga' : 'Order';
    g('#pl').innerHTML = photos.map((src, i) => `<div class="pli${i === 0 ? ' main' : ''}" style="background-image:url('${src.replace(/'/g, '%27')}')"><button type="button" data-i="${i}" data-a="rm" title="Remove" aria-label="Remove photo">×</button>${i === 0 ? '<span>Main</span>' : `<button type="button" data-i="${i}" data-a="main" class="mk">Make main</button>`}</div>`).join('');
  };
  g('#pl').onclick = (e) => {
    const b = e.target.closest('button[data-i]'); if (!b) return;
    const i = Number(b.dataset.i);
    if (b.dataset.a === 'rm') photos.splice(i, 1);
    else photos.unshift(...photos.splice(i, 1));
    paint();
  };
  paint();
  ['#f_title', '#f_desc', '#f_cost', '#f_stock'].forEach((id) => g(id).addEventListener('input', paint));
  g('#f_check').addEventListener('change', paint);
  g('#dx').onclick = g('#cancel').onclick = closeDrawer;

  const drop = g('#drop'), file = g('#file');
  drop.onclick = () => file.click();
  ['dragenter', 'dragover'].forEach((ev) => drop.addEventListener(ev, (e) => { e.preventDefault(); drop.classList.add('over'); }));
  ['dragleave', 'drop'].forEach((ev) => drop.addEventListener(ev, (e) => { e.preventDefault(); drop.classList.remove('over'); }));
  drop.addEventListener('drop', (e) => upload([...e.dataTransfer.files]));
  file.onchange = () => { upload([...file.files]); file.value = ''; };
  async function upload(list) {
    if (!list.length) return;
    const idle = 'Click or drag photos here<br><small>JPG, PNG, WebP · max 8 MB each · the first photo is the main one</small>';
    let ok = 0;
    for (const f of list) {
      drop.textContent = `Uploading ${ok + 1} of ${list.length}…`;
      try {
        const r = await api(`/upload?name=${encodeURIComponent(f.name)}`, { method: 'POST', body: f });
        photos.push(r.path); ok++;
        if (!g('#f_alt').value) g('#f_alt').value = g('#f_title').value;
        paint();
      } catch (err) { toast(`${f.name}: ${err.message}`, true); }
    }
    drop.innerHTML = ok ? `${ok} photo${ok === 1 ? '' : 's'} added. Click to add more.` : idle;
  }

  const sSel = g('#f_series'), sNew = g('#f_series_new');
  sSel.onchange = () => {
    sNew.hidden = sSel.value !== '__new__';
    if (!sNew.hidden) sNew.focus();
    const vi = g('#f_variant');
    if (sSel.value && !vi.value.trim()) vi.value = guessVariant({ ...d, variant: '' });
  };
  g('#pf').onsubmit = async (e) => {
    e.preventDefault();
    const body = {
      category: getCat(), group: getGroup(), series: (g('#f_series').value === '__new__' ? g('#f_series_new').value.trim() : g('#f_series').value), variant: g('#f_variant').value, title: g('#f_title').value, model: g('#f_model').value, photos,
      alt: g('#f_alt').value, description: g('#f_desc').value, specs: g('#f_specs').value, wa_message: g('#f_wa').value,
      stock: g('#f_stock').value, cost: parsePriceInput(g('#f_cost').value), discount: parsePriceInput(g('#f_disc').value), check_first: g('#f_check').checked, featured: g('#f_feat').checked, published: g('#f_pub').checked,
    };
    if (d.cost > 0 && !body.cost) body.price = 0;
    if (!body.category) return toast('Category is required', true);
    if (g('#f_series').value === '__new__' && !body.series) return toast('Enter the new series name or pick another option', true);
    if (body.series && !String(body.variant).trim()) return toast('Choice label is needed for a product in a series (e.g. 1/2 PK)', true);
    const btn = g('#save'); btn.disabled = true;
    try {
      const saved = isNew
        ? await api('/products', { method: 'POST', body: JSON.stringify(body) })
        : await api(`/products/${encodeURIComponent(p.id)}`, { method: 'PUT', body: JSON.stringify(body) });
      if (isNew) products.push(saved); else Object.assign(p, saved);
      $('#navCount').textContent = products.length;
      setPending(true); closeDrawer(); drawList(true);
      toast("Saved. Click 'Publish to website' to show it in the shop.");
    } catch (err) { toast(err.message, true); }
    btn.disabled = false;
  };
  if (!isNew) {
    let armed = false;
    g('#del').onclick = async (e) => {
      if (!armed) { armed = true; e.target.textContent = 'Click again to delete'; setTimeout(() => { armed = false; e.target.textContent = 'Delete'; }, 3500); return; }
      try {
        await api(`/products/${encodeURIComponent(p.id)}`, { method: 'DELETE' });
        setProducts(products.filter((x) => x.id !== p.id));
        $('#navCount').textContent = products.length;
        setPending(true); closeDrawer(); drawList(true); toast('Product deleted');
      } catch (err) { toast(err.message, true); }
    };
  }
}
