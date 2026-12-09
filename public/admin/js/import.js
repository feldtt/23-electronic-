// Import / export products as Excel or CSV.
import { $, api, catLabel, esc, groupsOf, products, toast } from "./core.js";
import { setPending } from "./main.js";
import { drawList, reloadAll, selected } from "./products.js";
import { closeDrawer, drawer, ensureDrawer, scrim } from "./drawer.js";

// =====================================================================
// IMPORT / EXPORT (Excel or CSV)
// =====================================================================
const IMPORT_HEADERS = ['name', 'model', 'category', 'sub-category', 'series', 'variant', 'description', 'specs', 'stock', 'cost', 'price', 'discount', 'photo', 'alt', 'wa_message', 'cek gudang', 'featured', 'published'];
const SAMPLE_ROWS = [
  ['AC Daikin 1/2 PK Inverter', 'FTKH15YV14', 'AC', 'Available AC Units', 'Daikin Alpha Inverter FTKH', '1/2 PK', 'AC split ½ PK · 350 W · R32', 'Daya Listrik (Watt): 350 Watt\nTipe Refrigerant: R-32', 5, 2850000, '', 300000, 'daikin.jpg, daikin-2.jpg', 'Daikin STC15YV', '', 'yes', 'yes'],
  ['Sharp Kulkas 1 Pintu', 'SJ-N162', 'Fridge', 'Fridge 1 Door; Fridge 2 Doors', '', '', '1-door fridge, 162 L', '', 3, 1500000, '', '', '', '', '', 'no', 'yes'],
];
export const specsText = (p) => (Array.isArray(p.specs) ? p.specs : []).map((x) => `${x.label}: ${x.value}`).join('\n');
export const photosOf = (p) => (Array.isArray(p.photos) && p.photos.length ? p.photos : p.photo ? [p.photo] : []);
const PHOTO_HEADERS = ['photo', 'image', 'picture', 'foto', 'gambar'];

// Minimal CSV parser: quotes, BOM, and comma / semicolon / tab delimiters (Indonesian Excel saves CSV with ";")
function parseCsv(text) {
  text = text.replace(/^﻿/, '');
  if (/^sep=./i.test(text)) text = text.replace(/^[^\r\n]*\r?\n/, '');
  const first = text.split(/\r?\n/, 1)[0];
  const delim = [',', ';', '\t'].map((d) => [d, first.split(d).length]).sort((a, b) => b[1] - a[1])[0][0];
  const rows = []; let row = [], cell = '', inQ = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQ) {
      if (ch === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else inQ = false; } else cell += ch;
    } else if (ch === '"') inQ = true;
    else if (ch === delim) { row.push(cell); cell = ''; }
    else if (ch === '\n' || ch === '\r') { if (ch === '\r' && text[i + 1] === '\n') i++; row.push(cell); rows.push(row); row = []; cell = ''; }
    else cell += ch;
  }
  if (cell !== '' || row.length) { row.push(cell); rows.push(row); }
  return rows;
}
const gridToObjects = (grid) => {
  const [head, ...body] = grid.filter((r) => r.some((c) => String(c).trim() !== ''));
  if (!head) return [];
  return body.map((r) => Object.fromEntries(head.map((h, i) => [String(h).trim(), r[i] ?? ''])));
};
const csvCell = (v) => { v = String(v ?? ''); return /[",;\r\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v; };
const gridToCsv = (grid) => '﻿sep=,\r\n' + grid.map((r) => r.map(csvCell).join(',')).join('\r\n');
function saveBlob(name, parts, type) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob(parts, { type }));
  a.download = name; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
let xlsxP;
const loadXlsx = () => window.XLSX ? Promise.resolve(window.XLSX) : (xlsxP ||= new Promise((res, rej) => {
  const s = document.createElement('script');
  s.src = 'https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js';
  // Pinned hash: a changed file on the CDN will not run.
  s.integrity = 'sha512-r22gChDnGvBylk90+2e/ycr3RVrDi8DIOkIGNhJlKfuyQM4tIRAI062MaV8sfjQKYVGjOBaZBOA87z+IhZE9DA==';
  s.crossOrigin = 'anonymous';
  s.referrerPolicy = 'no-referrer';
  s.onload = () => res(window.XLSX);
  s.onerror = () => { xlsxP = null; rej(new Error('Could not load the Excel library (internet needed). Use the CSV version instead.')); };
  document.head.appendChild(s);
}));
async function saveGrid(grid, base, kind) {
  if (kind === 'csv') return saveBlob(`${base}.csv`, [gridToCsv(grid)], 'text/csv;charset=utf-8');
  const X = await loadXlsx();
  const ws = X.utils.aoa_to_sheet(grid);
  ws['!cols'] = grid[0].map((h, i) => ({ wch: Math.min(60, Math.max(String(h).length + 2, ...grid.slice(1, 40).map((r) => String(r[i] ?? '').length + 2))) }));
  const wb = X.utils.book_new(); X.utils.book_append_sheet(wb, ws, 'Products');
  X.writeFile(wb, `${base}.xlsx`);
}
async function readSheetFile(file) {
  if (/\.(csv|txt)$/i.test(file.name)) return gridToObjects(parseCsv(await file.text()));
  const X = await loadXlsx();
  const wb = X.read(await file.arrayBuffer(), { type: 'array' });
  return X.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { defval: '', raw: false });
}
const exportGrid = () => [IMPORT_HEADERS, ...products.map((p) => [
  p.title, p.model || '', catLabel(p.category), groupsOf(p).join('; '), p.series || '', p.variant || '', p.description || '', specsText(p), p.stock ?? '', p.cost > 0 ? p.cost : '', p.price > 0 ? p.price : '', p.discount > 0 ? p.discount : '',
  photosOf(p).map((x) => x.replace('/assets/uploads/', '')).join(', '), p.alt || '', p.wa_message || '', p.check_first ? 'yes' : 'no', p.featured ? 'yes' : 'no', p.published === false ? 'no' : 'yes',
])];

export function openImport() {
  ensureDrawer();
  let rows = [];
  const photoMap = {};
  drawer.innerHTML = `
    <div class="drawer-h"><h2>Import products</h2><button id="dx" aria-label="Close">×</button></div>
    <div class="drawer-b imp">
      <div class="fld"><label>1. Get the template</label>
        <div class="imp-row"><button type="button" class="btn btn-ghost btn-sm" id="tplX">Excel template (.xlsx)</button><button type="button" class="btn btn-ghost btn-sm" id="tplC">CSV template</button><button type="button" class="btn btn-ghost btn-sm" id="expX">Export current products (.xlsx)</button><button type="button" class="btn btn-ghost btn-sm" id="expC">Export (.csv)</button></div>
        <small>Columns: <b>name*</b> (without model and PK), model (sub heading, e.g. <b>FTKH15YV14</b>), <b>category*</b>, sub-category (separate several with <b>;</b>), series + variant (products with the same series name become one page with choice buttons, e.g. <b>1/2 PK</b>), description, specs (one <b>Label: value</b> per line inside the cell, shown as a table), stock, cost (modal in Rupiah, digits only; the price becomes cost + 600.000), price (only for products without a cost), discount (at most 300.000), photo (file name; several separated by <b>,</b>, the first is the main photo), alt, wa_message, cek gudang (yes/no: stock or price not sure, the website button says Tanya stok &amp; harga instead of Order), featured (yes/no, shows on the home page), published (yes/no). New categories and sub-categories are created automatically. Tip: export, edit in Excel, then import with "Update it".</small></div>
      <div class="fld"><label for="imp_photos">2. Photos (optional)</label><input type="file" id="imp_photos" accept="image/jpeg,image/png,image/webp" multiple><small id="imp_pstat">Select the image files named in the photo column. They are uploaded right away.</small></div>
      <div class="fld"><label for="imp_file">3. Spreadsheet file</label><input type="file" id="imp_file" accept=".xlsx,.xls,.csv,.txt"></div>
      <div class="fld"><label>If a product already exists (same name and category)</label>
        <label class="rad"><input type="radio" name="imp_mode" value="skip" checked> Skip it</label>
        <label class="rad"><input type="radio" name="imp_mode" value="update"> Update it (empty cells keep the current value)</label></div>
      <div id="imp_prev"></div>
    </div>
    <div class="drawer-f"><span></span><button type="button" class="btn btn-ghost" id="imp_cancel">Cancel</button><button type="button" class="btn" id="imp_go" disabled>Import</button></div>`;
  requestAnimationFrame(() => { drawer.classList.add('on'); scrim.classList.add('on'); });
  const g = (id) => $(id, drawer);
  const mode = () => drawer.querySelector('input[name=imp_mode]:checked').value;
  g('#dx').onclick = g('#imp_cancel').onclick = closeDrawer;
  const guard = (fn) => async () => { try { await fn(); } catch (err) { toast(err.message, true); } };
  g('#tplX').onclick = guard(() => saveGrid([IMPORT_HEADERS, ...SAMPLE_ROWS], 'product-import-template', 'xlsx'));
  g('#tplC').onclick = guard(() => saveGrid([IMPORT_HEADERS, ...SAMPLE_ROWS], 'product-import-template', 'csv'));
  g('#expX').onclick = guard(() => saveGrid(exportGrid(), 'products', 'xlsx'));
  g('#expC').onclick = guard(() => saveGrid(exportGrid(), 'products', 'csv'));

  const payload = () => rows.map((r) => {
    const o = { ...r };
    for (const k of Object.keys(o)) if (PHOTO_HEADERS.includes(k.trim().toLowerCase())) o[k] = String(o[k]).split(',').map((x) => x.trim()).filter(Boolean).map((x) => photoMap[x.toLowerCase()] || x).join(',');
    return o;
  });
  async function preview() {
    const box = g('#imp_prev'), go = g('#imp_go');
    go.disabled = true;
    if (!rows.length) { box.innerHTML = ''; return; }
    box.innerHTML = '<div class="empty">Checking…</div>';
    try {
      const r = await api('/products/import', { method: 'POST', body: JSON.stringify({ rows: payload(), mode: mode(), dryRun: true }) });
      const c = r.counts, pill = { created: 'g', updated: 'b', skipped: '', error: 'o' };
      box.innerHTML = `<p class="imp-sum"><b>${c.created}</b> new · <b>${c.updated}</b> updated · <b>${c.skipped}</b> skipped · <b>${c.error}</b> with errors</p>
        <div class="tbl-wrap imp-tbl"><table><thead><tr><th>Row</th><th>Name</th><th>Result</th><th>Note</th></tr></thead><tbody>${r.results.slice(0, 300).map((x) => `<tr><td>${x.row}</td><td>${esc(x.title)}</td><td><span class="pill ${pill[x.status]}">${x.status}</span></td><td>${esc(x.message)}</td></tr>`).join('')}</tbody></table></div>
        ${r.results.length > 300 ? `<small>Showing the first 300 of ${r.results.length} rows.</small>` : ''}`;
      go.disabled = c.created + c.updated === 0;
      go.textContent = `Import ${c.created + c.updated} product${c.created + c.updated === 1 ? '' : 's'}`;
    } catch (err) { box.innerHTML = ''; toast(err.message, true); }
  }
  drawer.querySelectorAll('input[name=imp_mode]').forEach((el) => (el.onchange = preview));
  g('#imp_file').onchange = guard(async () => {
    const f = g('#imp_file').files[0]; if (!f) return;
    g('#imp_prev').innerHTML = '<div class="empty">Reading file…</div>';
    rows = await readSheetFile(f);
    if (!rows.length) { g('#imp_prev').innerHTML = '<div class="empty">No rows found in this file.</div>'; return; }
    await preview();
  });
  g('#imp_photos').onchange = guard(async () => {
    const files = [...g('#imp_photos').files]; if (!files.length) return;
    const stat = g('#imp_pstat'); let ok = 0;
    for (const f of files) {
      stat.textContent = `Uploading ${ok + 1} of ${files.length}…`;
      try { const r = await api(`/upload?name=${encodeURIComponent(f.name)}`, { method: 'POST', body: f }); photoMap[f.name.trim().toLowerCase()] = r.path; ok++; }
      catch (err) { toast(`${f.name}: ${err.message}`, true); }
    }
    stat.textContent = `${ok} of ${files.length} photos uploaded.`;
    await preview();
  });
  g('#imp_go').onclick = async () => {
    const go = g('#imp_go'); go.disabled = true; go.textContent = 'Importing…';
    try {
      const r = await api('/products/import', { method: 'POST', body: JSON.stringify({ rows: payload(), mode: mode(), dryRun: false }) });
      await reloadAll(); selected.clear(); setPending(true); closeDrawer(); drawList(true);
      toast(`Imported: ${r.counts.created} new, ${r.counts.updated} updated, ${r.counts.skipped} skipped, ${r.counts.error} errors.`);
    } catch (err) { toast(err.message, true); go.disabled = false; go.textContent = 'Import'; }
  };
}
