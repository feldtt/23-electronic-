// Categories page: rename / delete categories and sub-categories.
import { $, CATS, allCats, api, catLabel, checkServer, esc, groupsOf, offlineBanner, products, setTax, tax, toast, view } from "./core.js";
import { setPending } from "./main.js";
import { bulk, reloadAll, selected } from "./products.js";

// =====================================================================
// CATEGORIES (rename / delete categories and sub-categories)
// =====================================================================
export async function renderTaxonomy() {
  view.innerHTML = `<div class="empty">Loading…</div>`;
  try { await reloadAll(); } catch { view.innerHTML = offlineBanner(); checkServer(); return; }
  checkServer();
  const BUILTIN = CATS.map((c) => c.v);
  const cats = allCats().map((c) => ({ key: c.v, label: c.l, n: products.filter((p) => p.category === c.v).length, builtin: BUILTIN.includes(c.v) }));
  const names = [...new Set([...products.flatMap(groupsOf), ...tax.groups])].sort((a, b) => a.localeCompare(b));
  const grps = names.map((g) => ({ key: g, label: g, n: products.filter((p) => groupsOf(p).some((x) => x.toLowerCase() === g.toLowerCase())).length }));
  const note = 'color:var(--muted);font-size:12.5px';
  const card = (type, title, items, hint) => `
    <div class="card" data-card="${type}"><div class="card-h"><h2>${title}</h2><span class="sub">${items.length} total</span></div>
      <div class="card-b" style="display:flex;gap:6px"><input type="text" class="tx-new" placeholder="New ${type === 'category' ? 'category' : 'sub-category'} name" style="flex:1"><button class="btn btn-primary btn-sm tx-add">+ Add</button></div>
      <div class="card-b tx-bulk" style="display:flex;gap:6px;align-items:center;flex-wrap:wrap;padding-top:0">
        <label style="display:flex;gap:6px;align-items:center"><input type="checkbox" class="tx-all"> Select all</label>
        <span class="tx-count" style="${note}"></span>
        ${type === 'group' ? '<button class="btn btn-ghost btn-sm tx-merge" disabled>Merge selected…</button>' : ''}
        <button class="btn btn-danger btn-sm tx-del" disabled>Delete selected</button>
      </div>
      ${items.length ? `<div class="tbl-wrap"><table><thead><tr><th style="width:30px"></th><th>Name</th><th>Products</th><th></th></tr></thead><tbody>${items.map((c) => `
        <tr data-key="${esc(c.key)}" data-n="${c.n}" data-builtin="${c.builtin ? 1 : 0}"><td><input type="checkbox" class="tx-sel"></td>
        <td class="tx-name"><b>${esc(c.label)}</b>${c.builtin ? ' <span class="pill">built-in</span>' : ''}${type === 'category' ? `<div style="${note}">${esc(c.key)}</div>` : ''}</td><td>${c.n}</td>
        <td class="tx-act"><div class="row-act"><button class="btn btn-ghost btn-sm rn">Rename</button>${c.builtin ? '' : '<button class="btn btn-danger btn-sm rm">Delete</button>'}</div></td></tr>`).join('')}</tbody></table></div>` : '<div class="empty">Nothing yet</div>'}
      <div class="card-b" style="${note}">${hint}</div>
    </div>`;
  view.innerHTML = `<section class="grid2">
    ${card('category', 'Categories', cats, 'Built-in categories have a website page, so they can only be renamed. A category can only be deleted when it has no products.')}
    ${card('group', 'Sub-categories', grps, 'Renaming applies to all products. If the name matches another sub-category, the two are merged. Deleting only removes the sub-category from products; the products stay.')}
  </section>`;

  const done = (msg) => { setPending(true); toast(msg); renderTaxonomy(); };
  const call = async (method, body) => { setTax(await api('/taxonomy', { method, body: JSON.stringify(body) })); };
  const labelOf = (type, key) => (type === 'category' ? catLabel(key) : key);

  view.querySelectorAll('[data-card]').forEach((cardEl) => {
    const type = cardEl.dataset.card;
    const rows = () => [...cardEl.querySelectorAll('tbody tr')];
    const selected = () => rows().filter((r) => r.querySelector('.tx-sel').checked);

    const inp = cardEl.querySelector('.tx-new');
    const add = async () => {
      const v = inp.value.trim(); if (!v) return;
      try { await call('POST', { type, name: v }); done('Added'); } catch (err) { toast(err.message, true); }
    };
    cardEl.querySelector('.tx-add').onclick = add;
    inp.onkeydown = (e) => { if (e.key === 'Enter') add(); };

    const delBtn = cardEl.querySelector('.tx-del'), mergeBtn = cardEl.querySelector('.tx-merge'), all = cardEl.querySelector('.tx-all');
    const sync = () => {
      const sel = selected();
      cardEl.querySelector('.tx-count').textContent = sel.length ? `${sel.length} selected` : '';
      delBtn.disabled = !sel.length;
      if (mergeBtn) mergeBtn.disabled = sel.length < 2;
      all.checked = !!sel.length && sel.length === rows().length;
    };
    rows().forEach((r) => { r.querySelector('.tx-sel').onchange = sync; });
    all.onchange = () => { rows().forEach((r) => { r.querySelector('.tx-sel').checked = all.checked; }); sync(); };

    // Bulk delete with an inline two-click confirm (no confirm() dialog)
    const doBulkDelete = async () => {
      const sel = selected(); let ok = 0; const fail = [];
      for (const r of sel) {
        if (type === 'category' && r.dataset.builtin === '1') { fail.push(`${labelOf(type, r.dataset.key)} (built-in)`); continue; }
        try { await call('DELETE', { type, name: r.dataset.key }); ok++; } catch (err) { fail.push(`${labelOf(type, r.dataset.key)}: ${err.message}`); }
      }
      setPending(true);
      toast(fail.length ? `Deleted ${ok}. Skipped: ${fail.join('; ')}` : `Deleted ${ok}`, !!fail.length);
      renderTaxonomy();
    };
    let armed = null;
    delBtn.onclick = () => {
      if (armed) { clearTimeout(armed); armed = null; return doBulkDelete(); }
      delBtn.textContent = 'Click again to confirm';
      armed = setTimeout(() => { armed = null; delBtn.textContent = 'Delete selected'; }, 4000);
    };

    if (mergeBtn) mergeBtn.onclick = () => {
      const sel = selected().map((r) => r.dataset.key);
      const bar = cardEl.querySelector('.tx-bulk');
      bar.innerHTML = `<span style="${note}">Merge ${sel.length} into:</span><input type="text" class="tx-mt" value="${esc(sel[0])}" style="flex:1;min-width:140px"><button class="btn btn-primary btn-sm tx-mgo">Merge</button><button class="btn btn-ghost btn-sm tx-mx">Cancel</button>`;
      const t = bar.querySelector('.tx-mt'); t.focus(); t.select();
      bar.querySelector('.tx-mx').onclick = () => renderTaxonomy();
      const go = async () => {
        const to = t.value.trim(); if (!to) return;
        try { for (const k of sel) if (k !== to) await call('PUT', { type, from: k, to }); done('Merged'); } catch (err) { toast(err.message, true); }
      };
      bar.querySelector('.tx-mgo').onclick = go;
      t.onkeydown = (e) => { if (e.key === 'Enter') go(); if (e.key === 'Escape') renderTaxonomy(); };
    };

    // Per-row rename / delete, inline (prompt()/confirm() are blocked in embedded browsers)
    rows().forEach((tr) => {
      const { key, n } = tr.dataset, label = labelOf(type, key);
      const nameTd = tr.querySelector('.tx-name'), actTd = tr.querySelector('.tx-act');
      const nameHtml = nameTd.innerHTML, actHtml = actTd.innerHTML;
      const bind = () => {
        tr.querySelector('.rn').onclick = () => {
          nameTd.innerHTML = `<input type="text" value="${esc(label)}" style="width:100%">`;
          actTd.innerHTML = '<div class="row-act"><button class="btn btn-primary btn-sm sv">Save</button><button class="btn btn-ghost btn-sm cx">Cancel</button></div>';
          const t = nameTd.querySelector('input'); t.focus(); t.select();
          const cancel = () => { nameTd.innerHTML = nameHtml; actTd.innerHTML = actHtml; bind(); };
          const save = async () => {
            const to = t.value.trim(); if (!to || to === label) return cancel();
            try { await call('PUT', { type, from: key, to }); done('Renamed'); } catch (err) { toast(err.message, true); }
          };
          actTd.querySelector('.sv').onclick = save; actTd.querySelector('.cx').onclick = cancel;
          t.onkeydown = (e) => { if (e.key === 'Enter') save(); if (e.key === 'Escape') cancel(); };
        };
        const rm = tr.querySelector('.rm');
        if (rm) rm.onclick = () => {
          const msg = type === 'group' && +n ? `Remove from ${n} products?` : 'Delete?';
          actTd.innerHTML = `<div class="row-act"><span style="${note}">${msg}</span><button class="btn btn-danger btn-sm yes">Yes</button><button class="btn btn-ghost btn-sm no">No</button></div>`;
          actTd.querySelector('.no').onclick = () => { actTd.innerHTML = actHtml; bind(); };
          actTd.querySelector('.yes').onclick = async () => {
            try { await call('DELETE', { type, name: key }); done('Deleted'); } catch (err) { toast(err.message, true); actTd.innerHTML = actHtml; bind(); }
          };
        };
      };
      bind();
    });
    sync();
  });
}
