// Series page: group products into one card / page with variant buttons.
import { $, allCats, api, catLabel, checkServer, esc, offlineBanner, products, toast, view } from "./core.js";
import { setPending } from "./main.js";
import { filtered, q, reloadAll, selected } from "./products.js";

// =====================================================================
// SERIES (products with the same series name become ONE card / ONE page with PK buttons)
// =====================================================================
const pkNum = (v) => {
  const m = String(v || '').replace(',', '.').match(/(\d+)\s*\/\s*(\d+)|(\d+(?:\.\d+)?)/);
  if (!m) return 99;
  return m[3] ? parseFloat(m[3]) : Number(m[1]) / Number(m[2]);
};
const specValue = (p, label) => ((Array.isArray(p.specs) ? p.specs : []).find((s) => s.label === label) || {}).value || '';
export const guessVariant = (p) => p.variant || (specValue(p, 'Daya PK') ? `${String(specValue(p, 'Daya PK')).replace(/\s*PK$/i, '')} PK` : '');
// PUT merges with the saved product, so only the changed fields are sent.
const patchProduct = async (p, patch) => {
  const saved = await api(`/products/${encodeURIComponent(p.id)}`, { method: 'PUT', body: JSON.stringify(patch) });
  Object.assign(p, saved);
};

export async function renderSeries() {
  view.innerHTML = `<div class="empty">Loading…</div>`;
  try { await reloadAll(); } catch { view.innerHTML = offlineBanner(); checkServer(); return; }
  checkServer();
  const note = 'color:var(--muted);font-size:12.5px';
  const bySeries = new Map();
  for (const p of products) {
    const s = String(p.series || '').trim();
    if (!s) continue;
    const k = `${p.category}|${s}`;
    if (!bySeries.has(k)) bySeries.set(k, { name: s, category: p.category, members: [] });
    bySeries.get(k).members.push(p);
  }
  const list = [...bySeries.values()].sort((a, b) => a.name.localeCompare(b.name));
  list.forEach((s) => s.members.sort((a, b) => pkNum(a.variant) - pkNum(b.variant)));
  const alone = products.filter((p) => !String(p.series || '').trim()).length;

  view.innerHTML = `<section>
    <div class="card"><div class="card-h"><h2>Series</h2><span class="sub">${list.length} total · ${alone} products not in a series</span></div>
      <div class="card-b" style="display:flex;gap:10px;align-items:center;flex-wrap:wrap">
        <button class="btn btn-primary btn-sm" id="sNew">+ New series</button>
        <span style="${note}">Products in the same series become ONE card and ONE page with PK buttons (needs 2 or more).</span>
      </div>
      <div id="sEditor"></div>
      ${list.length ? `<div class="tbl-wrap"><table><thead><tr><th>Series</th><th>Category</th><th>Choices</th><th></th></tr></thead><tbody>${list.map((s, i) => `
        <tr data-i="${i}"><td class="s-name"><b>${esc(s.members[0].title)}</b><div style="${note}">Series name: ${esc(s.name)}</div></td>
        <td><span class="pill b">${esc(catLabel(s.category))}</span></td>
        <td>${s.members.map((m) => `<span class="pill">${esc(m.variant || '?')}</span>`).join(' ')}${s.members.length < 2 ? ` <span class="pill o">needs 2+</span>` : ''}<div style="${note}">${s.members.length} products</div></td>
        <td class="s-act"><div class="row-act"><button class="btn btn-ghost btn-sm s-edit">Edit</button><button class="btn btn-danger btn-sm s-del">Delete</button></div></td></tr>`).join('')}</tbody></table></div>` : '<div class="empty">No series yet. Click “+ New series”.</div>'}
      <div class="card-b" style="${note}">Deleting a series only un-groups it: the products stay and each shows as its own card again.</div>
    </div></section>`;

  const done = (msg) => { setPending(true); toast(msg); renderSeries(); };

  // ----- editor (new / edit) -----
  const openEditor = (s) => {
    const isNew = !s;
    const editing = s ? { ...s, members: [...s.members] } : { name: '', category: 'ac', members: [] };
    const memberIds = new Set(editing.members.map((m) => m.id));
    const ed = $('#sEditor');
    const catOpts = allCats().map((c) => `<option value="${esc(c.v)}"${c.v === editing.category ? ' selected' : ''}>${esc(c.l)}</option>`).join('');
    ed.innerHTML = `<div class="card-b" style="border-top:1px solid var(--line,#e2e8f0);display:grid;gap:12px">
      <b>${isNew ? 'New series' : `Edit series: ${esc(s.name)}`}</b>
      <div style="display:grid;grid-template-columns:2fr 1fr;gap:10px">
        <div class="fld"><label for="sn">Series name (internal)</label><input type="text" id="sn" value="${esc(editing.name)}" placeholder="e.g. Daikin Alpha Inverter FTKH"><small>Only used to group the products, customers never see it. Change the customer-facing title in the field below.</small></div>
        <div class="fld"><label for="sc">Category</label><select id="sc">${catOpts}</select></div>
      </div>
      <div class="fld"><label for="st">Title shown to customers (optional)</label><input type="text" id="st" value="${esc(editing.members[0]?.title || '')}" placeholder="e.g. DAIKIN AC SPLIT ALPHA INVERTER"><small>Applied to every product in this series, so the card and page show one title. Leave empty to keep each product's own title.</small></div>
      <div class="fld"><label for="sq">Choose products</label><input type="text" id="sq" placeholder="Search by title or model…"></div>
      <div id="sList" style="max-height:340px;overflow:auto;border:1px solid var(--line,#e2e8f0);border-radius:10px"></div>
      <div style="display:flex;gap:8px;align-items:center"><button class="btn btn-primary btn-sm" id="sSave">Save series</button><button class="btn btn-ghost btn-sm" id="sCancel">Cancel</button><span id="sMsg" style="${note}"></span></div>
    </div>`;
    const rowsFor = () => {
      const cat = $('#sc').value, q = $('#sq').value.trim().toLowerCase();
      return products
        .filter((p) => p.category === cat)
        .filter((p) => !q || `${p.title} ${p.model || ''} ${p.variant || ''} ${p.series || ''}`.toLowerCase().includes(q))
        .sort((a, b) => (memberIds.has(b.id) - memberIds.has(a.id)) || String(a.title).localeCompare(String(b.title)) || pkNum(guessVariant(a)) - pkNum(guessVariant(b)));
    };
    const variants = {}; // id -> typed label (kept when the list is re-filtered)
    const draw = () => {
      const rows = rowsFor();
      $('#sList').innerHTML = rows.length ? `<table><tbody>${rows.map((p) => {
        const on = memberIds.has(p.id);
        const other = p.series && p.series !== (s && s.name) ? `<span class="pill o" title="Moves it out of that series">now in: ${esc(p.series)}</span>` : '';
        const val = variants[p.id] ?? guessVariant(p);
        return `<tr data-id="${esc(p.id)}"><td style="width:30px"><input type="checkbox" class="sp-on"${on ? ' checked' : ''}></td>
          <td><b>${esc(p.title)}</b><div style="${note}">${esc(p.model || p.id)} ${other}</div></td>
          <td style="width:120px"><input type="text" class="sp-var" value="${esc(val)}" placeholder="e.g. 1/2 PK" aria-label="Choice label"></td></tr>`;
      }).join('')}</tbody></table>` : '<div class="empty">No products in this category.</div>';
      $('#sList').querySelectorAll('tr').forEach((tr) => {
        const id = tr.dataset.id;
        tr.querySelector('.sp-on').onchange = (e) => { if (e.target.checked) memberIds.add(id); else memberIds.delete(id); count(); };
        tr.querySelector('.sp-var').oninput = (e) => { variants[id] = e.target.value; };
      });
      count();
    };
    const count = () => { $('#sMsg').textContent = `${memberIds.size} selected${memberIds.size === 1 ? ' (a series needs 2 or more to be shown as one card)' : ''}`; };
    $('#sq').oninput = draw; $('#sc').onchange = () => { memberIds.clear(); draw(); };
    $('#sCancel').onclick = () => { ed.innerHTML = ''; };
    $('#sSave').onclick = async () => {
      const name = $('#sn').value.trim();
      if (!name) return toast('Series name is required', true);
      if (!memberIds.size) return toast('Select at least one product', true);
      const title = $('#st').value.trim();
      const picked = products.filter((p) => memberIds.has(p.id));
      const missing = picked.filter((p) => !String(variants[p.id] ?? guessVariant(p)).trim());
      if (missing.length) return toast(`Choice label needed for: ${missing.map((p) => p.model || p.title).join(', ')}`, true);
      const btn = $('#sSave'); btn.disabled = true;
      try {
        for (const p of picked) {
          const patch = { series: name, variant: String(variants[p.id] ?? guessVariant(p)).trim() };
          if (title) patch.title = title;
          await patchProduct(p, patch);
        }
        // products that were in this series but got unticked leave it
        for (const m of editing.members.filter((m) => !memberIds.has(m.id))) await patchProduct(products.find((p) => p.id === m.id) || m, { series: '' });
        done('Series saved');
      } catch (err) { toast(err.message, true); btn.disabled = false; }
    };
    draw();
    ed.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  };
  $('#sNew').onclick = () => openEditor(null);

  view.querySelectorAll('tbody tr[data-i]').forEach((tr) => {
    const s = list[+tr.dataset.i];
    const act = tr.querySelector('.s-act'), actHtml = act.innerHTML;
    const bind = () => {
      tr.querySelector('.s-edit').onclick = () => openEditor(s);
      tr.querySelector('.s-del').onclick = () => {
        act.innerHTML = `<div class="row-act"><span style="${note}">Un-group ${s.members.length} products?</span><button class="btn btn-danger btn-sm yes">Yes</button><button class="btn btn-ghost btn-sm no">No</button></div>`;
        act.querySelector('.no').onclick = () => { act.innerHTML = actHtml; bind(); };
        act.querySelector('.yes').onclick = async () => {
          try { for (const m of s.members) await patchProduct(m, { series: '' }); done('Series deleted'); } catch (err) { toast(err.message, true); act.innerHTML = actHtml; bind(); }
        };
      };
    };
    bind();
  });
}
