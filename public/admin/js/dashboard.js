// Dashboard page: traffic, WhatsApp clicks, top pages and products.
import { $, api, checkServer, esc, nf, offlineBanner, view } from "./core.js";

// =====================================================================
// DASHBOARD
// =====================================================================
let days = 7;

function delta(cur, prev, suffix = '') {
  if (!prev && !cur) return `<span class="d flat">–</span>`;
  if (!prev) return `<span class="d up">▲ new</span>`;
  const p = ((cur - prev) / prev) * 100;
  const cls = p > 0.5 ? 'up' : p < -0.5 ? 'down' : 'flat';
  const arrow = p > 0.5 ? '▲' : p < -0.5 ? '▼' : '■';
  return `<span class="d ${cls}">${arrow} ${Math.abs(p).toFixed(0)}%${suffix}</span>`;
}
const pct = (x) => (x * 100).toFixed(1) + '%';
const niceMax = (m) => { if (m <= 5) return 5; const p = 10 ** Math.floor(Math.log10(m)); return Math.ceil(m / p) * p; };
const shortDate = (k) => { const [, m, d] = k.split('-'); return `${+d}/${+m}`; };
const dayName = (k) => new Date(k + 'T00:00').toLocaleDateString('en-US', { weekday: 'short', day: 'numeric', month: 'short' });

function lineChart(series) {
  const W = 760, H = 250, L = 38, R = 12, T = 12, B = 28;
  const iw = W - L - R, ih = H - T - B;
  const max = niceMax(Math.max(1, ...series.map((s) => Math.max(s.visitors, s.waClicks))));
  const x = (i) => L + (series.length === 1 ? iw / 2 : (i / (series.length - 1)) * iw);
  const y = (v) => T + ih - (v / max) * ih;
  const path = (k) => series.map((s, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(s[k]).toFixed(1)}`).join('');
  const area = (k) => `${path(k)}L${x(series.length - 1)},${T + ih}L${x(0)},${T + ih}Z`;
  let grid = '';
  for (let i = 0; i <= 4; i++) {
    const v = (max / 4) * i, yy = y(v);
    grid += `<line x1="${L}" x2="${W - R}" y1="${yy}" y2="${yy}" stroke="#eef0f3"/><text x="${L - 8}" y="${yy + 4}" text-anchor="end" font-size="11" fill="#8a92a0">${Math.round(v)}</text>`;
  }
  const step = Math.ceil(series.length / 8);
  const labels = series.map((s, i) => (i % step === 0 || i === series.length - 1) ? `<text x="${x(i)}" y="${H - 8}" text-anchor="middle" font-size="11" fill="#8a92a0">${shortDate(s.date)}</text>` : '').join('');
  const dots = series.length <= 31 ? series.map((s, i) => `<circle cx="${x(i)}" cy="${y(s.visitors)}" r="3" fill="#0f69ab"/><circle cx="${x(i)}" cy="${y(s.waClicks)}" r="3" fill="#25d366"/>`).join('') : '';
  return `<div class="chart" id="lc"><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Chart of visitors and WhatsApp clicks per day">
    ${grid}${labels}
    <path d="${area('visitors')}" fill="#0f69ab" opacity=".08"/>
    <path d="${path('visitors')}" fill="none" stroke="#0f69ab" stroke-width="2.2" stroke-linejoin="round"/>
    <path d="${path('waClicks')}" fill="none" stroke="#25d366" stroke-width="2.2" stroke-linejoin="round"/>
    ${dots}<line id="lcx" y1="${T}" y2="${T + ih}" stroke="#c5cdd9" opacity="0"/>
  </svg></div>`;
}
function wireChart(series) {
  const box = $('#lc'); if (!box) return;
  const svg = box.querySelector('svg'), vline = $('#lcx');
  const tip = document.createElement('div'); tip.className = 'tip'; tip.hidden = true; box.appendChild(tip);
  svg.addEventListener('mousemove', (e) => {
    const r = svg.getBoundingClientRect(), W = 760, L = 38, R = 12;
    const px = ((e.clientX - r.left) / r.width) * W;
    const i = Math.max(0, Math.min(series.length - 1, Math.round(((px - L) / (W - L - R)) * (series.length - 1))));
    const s = series[i];
    const cx = L + (series.length === 1 ? (W - L - R) / 2 : (i / (series.length - 1)) * (W - L - R));
    vline.setAttribute('x1', cx); vline.setAttribute('x2', cx); vline.setAttribute('opacity', 1);
    tip.hidden = false;
    tip.style.left = `${(cx / W) * r.width}px`; tip.style.top = `${(e.clientY - r.top)}px`;
    tip.innerHTML = `<b>${dayName(s.date)}</b>Visitors: ${s.visitors}<br>WhatsApp clicks: ${s.waClicks}<br>Page views: ${s.pageviews}`;
  });
  svg.addEventListener('mouseleave', () => { tip.hidden = true; vline.setAttribute('opacity', 0); });
}

function hourChart(hours) {
  const W = 520, H = 170, L = 6, B = 22, T = 8, bw = (W - L) / 24;
  const max = Math.max(1, ...hours.map((h) => h.pageviews));
  const bars = hours.map((h, i) => {
    const bh = (h.pageviews / max) * (H - B - T), wh = (h.waClicks / max) * (H - B - T);
    const xx = L + i * bw;
    return `<g><title>${String(i).padStart(2, '0')}:00 — ${h.pageviews} views, ${h.waClicks} WA clicks</title>
      <rect x="${xx + 2}" y="${H - B - bh}" width="${bw - 4}" height="${Math.max(bh, h.pageviews ? 2 : 0)}" rx="3" fill="#c8def0"/>
      <rect x="${xx + 2}" y="${H - B - wh}" width="${bw - 4}" height="${Math.max(wh, h.waClicks ? 2 : 0)}" rx="3" fill="#25d366"/>
      ${i % 3 === 0 ? `<text x="${xx + bw / 2}" y="${H - 6}" text-anchor="middle" font-size="10.5" fill="#8a92a0">${String(i).padStart(2, '0')}</text>` : ''}</g>`;
  }).join('');
  return `<svg viewBox="0 0 ${W} ${H}" style="width:100%;height:auto" role="img" aria-label="Activity per hour">${bars}</svg>`;
}

function rankList(items, { valueKey, nameKey, subFn, green }) {
  if (!items.length) return `<div class="empty">No data yet</div>`;
  const max = Math.max(...items.map((i) => i[valueKey]));
  return `<ol class="rank ${green ? 'g' : ''}">${items.map((it, i) => `<li>
    <span class="n">${i + 1}</span>
    <span class="nm" title="${esc(it[nameKey])}">${esc(it[nameKey])}${subFn ? `<small>${subFn(it)}</small>` : ''}</span>
    <span class="vl">${nf.format(it[valueKey])}</span>
    <span class="meter"><b style="width:${(it[valueKey] / max) * 100}%"></b></span></li>`).join('')}</ol>`;
}
const pageName = (p) => p === '/' || p === '/index.html' ? 'Home' : p.replace(/^\//, '').replace(/\.html$/, '').replace(/\/index$/, '') || p;
const ago = (t) => {
  const s = Math.max(1, Math.round((Date.now() - t) / 1000));
  if (s < 60) return `${s} s ago`; if (s < 3600) return `${Math.round(s / 60)} min ago`;
  if (s < 86400) return `${Math.round(s / 3600)} h ago`; return `${Math.round(s / 86400)} d ago`;
};

export async function renderDashboard() {
  view.innerHTML = `<div class="empty">Loading…</div>`;
  let s;
  try { s = await api(`/stats?days=${days}`); } catch (e) { view.innerHTML = offlineBanner(); checkServer(); return; }
  checkServer();
  const c = s.current, p = s.previous;
  const totalDev = s.devices.mobile + s.devices.desktop || 1;
  const mPct = Math.round((s.devices.mobile / totalDev) * 100);
  view.innerHTML = `
    <div class="bar">
      <p>Last ${days} days, compared with the previous ${days} days.</p>
      <div class="seg">${[7, 30, 90].map((d) => `<button data-d="${d}" class="${d === days ? 'on' : ''}">${d} days</button>`).join('')}</div>
    </div>
    ${s.totalEventsEver === 0 ? `<div class="banner"><b>No data yet.</b> Open the website at <a href="/index.html" target="_blank">localhost:4321</a>, click a WhatsApp button, then reload this dashboard. Make sure <span class="code">npm.cmd run admin</span> is running.</div>` : ''}
    <section class="kpis">
      <div class="card kpi wa"><div class="k">WhatsApp button clicks</div><div class="v">${nf.format(c.waClicks)}</div><div>${delta(c.waClicks, p.waClicks)}<span class="foot">from ${nf.format(c.waVisitors)} people</span></div></div>
      <div class="card kpi"><div class="k">Unique visitors</div><div class="v">${nf.format(c.visitors)}</div><div>${delta(c.visitors, p.visitors)}<span class="foot">vs previous period</span></div></div>
      <div class="card kpi"><div class="k">Page views</div><div class="v">${nf.format(c.pageviews)}</div><div>${delta(c.pageviews, p.pageviews)}<span class="foot">${c.visitors ? (c.pageviews / c.visitors).toFixed(1) : '0'} per visitor</span></div></div>
      <div class="card kpi"><div class="k">WhatsApp conversion</div><div class="v">${pct(c.conversion)}</div><div>${delta(c.conversion, p.conversion)}<span class="foot">visitors who chatted</span></div></div>
    </section>
    <section class="grid2">
      <div class="card"><div class="card-h"><h2>Daily trend</h2><div class="legend"><span><i style="background:#0f69ab"></i>Visitors</span><span><i style="background:#25d366"></i>WhatsApp clicks</span></div></div><div class="card-b">${lineChart(s.series)}</div></div>
      <div class="card"><div class="card-h"><h2>Devices</h2></div><div class="card-b">
        <div class="split" title="Mobile ${mPct}%"><b style="width:${mPct}%"></b><i style="width:${100 - mPct}%;background:#c8def0"></i></div>
        <div style="display:flex;justify-content:space-between"><span><span class="pill b">Mobile</span> ${nf.format(s.devices.mobile)}</span><span><span class="pill">Desktop</span> ${nf.format(s.devices.desktop)}</span></div>
        <h2 style="font-size:15px;margin:22px 0 4px">Activity per hour</h2>
        <div class="legend" style="margin:0 0 4px"><span><i style="background:#c8def0"></i>Views</span><span><i style="background:#25d366"></i>WA clicks</span></div>
        ${hourChart(s.hours)}
      </div></div>
    </section>
    <section class="grid3">
      <div class="card"><div class="card-h"><h2>Most clicked products</h2><span class="sub">the "Tanya stok" button</span></div><div class="card-b">${rankList(s.topProducts, { valueKey: 'clicks', nameKey: 'name', green: true })}</div></div>
      <div class="card"><div class="card-h"><h2>Top pages</h2></div><div class="card-b">${rankList(s.topPages.map((x) => ({ ...x, nm: pageName(x.path) })), { valueKey: 'views', nameKey: 'nm', subFn: (x) => `${x.waClicks} WA clicks` })}</div></div>
      <div class="card"><div class="card-h"><h2>Traffic sources</h2></div><div class="card-b">${rankList(s.referrers, { valueKey: 'visits', nameKey: 'name' })}</div></div>
      <div class="card"><div class="card-h"><h2>WhatsApp buttons clicked</h2></div><div class="card-b">${rankList(s.topButtons, { valueKey: 'clicks', nameKey: 'name', green: true })}</div></div>
      <div class="card"><div class="card-h"><h2>Top searches</h2><span class="sub">typed in the website search; 3+ visitors = shown as "Pencarian populer"</span></div><div class="card-b">${rankList(s.topSearches || [], { valueKey: 'searches', nameKey: 'name' })}</div></div>
    </section>
    <section class="card"><div class="card-h"><h2>Recent WhatsApp clicks</h2><span class="sub">also: ${c.callClicks} call clicks · ${c.mapsClicks} map clicks</span></div>
      <div class="tbl-wrap">${s.recentWa.length ? `<table><thead><tr><th>Time</th><th>Page</th><th>Button / product</th><th>Device</th></tr></thead><tbody>${s.recentWa.map((r) => `<tr><td>${ago(r.t)}</td><td>${esc(pageName(r.path))}</td><td>${esc(r.product || r.label)}</td><td><span class="pill ${r.dev === 'mobile' ? 'b' : ''}">${r.dev === 'mobile' ? 'Mobile' : 'Desktop'}</span></td></tr>`).join('')}</tbody></table>` : `<div class="empty">No WhatsApp clicks yet</div>`}</div>
    </section>`;
  view.querySelectorAll('.seg button').forEach((b) => (b.onclick = () => { days = +b.dataset.d; renderDashboard(); }));
  wireChart(s.series);
}
