// Seller Center entry point (loaded by index.html): hash router, "Publish to website", start-up.
import { $, api, checkServer, products, showLogin, toast } from "./core.js";
import { renderDashboard } from "./dashboard.js";
import { renderProducts } from "./products.js";
import { renderTaxonomy } from "./taxonomy.js";
import { renderSeries } from "./series.js";

// ---------- router ----------
const routes = { dashboard: renderDashboard, produk: renderProducts, kategori: renderTaxonomy, seri: renderSeries };
const titles = { dashboard: 'Dashboard', produk: 'Products', kategori: 'Categories' };
function route() {
  const name = (location.hash.match(/^#\/(\w+)/) || [])[1];
  const r = routes[name] ? name : 'dashboard';
  document.querySelectorAll('.nav a').forEach((a) => a.classList.toggle('on', a.dataset.route === r));
  $('#pageTitle').textContent = titles[r];
  $('#side').classList.remove('open');
  routes[r]();
}
window.addEventListener('hashchange', route);
$('#burger').onclick = () => $('#side').classList.toggle('open');

let pending = false;
export const setPending = (v) => { pending = v; $('#rebuildBtn').textContent = v ? 'Publish to website •' : 'Publish to website'; };
$('#rebuildBtn').onclick = async (e) => {
  const b = e.currentTarget; b.disabled = true; b.textContent = 'Working…';
  try {
    const r = await api('/rebuild', { method: 'POST' });
    if (r.ok) { setPending(false); toast('Website updated. Reload the shop page to see the changes.'); }
    else toast('Failed: ' + (r.output || 'unknown').slice(0, 200), true);
  } catch (err) { toast(err.message, true); }
  b.disabled = false; setPending(pending);
};

// Start: ask the server who is logged in. Not logged in -> the login screen, nothing else loads.
api('/session').then(() => {
  $('#logoutBtn').hidden = false;
  checkServer().then((ok) => { if (ok) api('/products').then((r) => ($('#navCount').textContent = r.length)).catch(() => {}); });
  route();
}).catch((err) => {
  if (err.status === 401) return; // showLogin() already ran inside api()
  checkServer(); route(); // server offline: the pages show how to start it
});
