// Dasbor Ringkas: penentu rute berbasis hash.
import { $, api, esc, toast, toggleTheme, kunjungan } from './common.js';
import { state, setView, navActive } from './app-core.js';
import { homeView, linksView, linkFormView, linkDetailView } from './app-links.js';
import { qrPage } from './app-qr.js';
import { pagesView, pageEditView } from './app-pages.js';
import { bulkView, analyticsView, campaignsView, settingsView, adminView } from './app-more.js';

const side = $('#side'), scrim = $('#scrim'), menu = $('#menu');
const setMenu = (open) => { side.classList.toggle('open', open); scrim.classList.toggle('show', open); menu.setAttribute('aria-expanded', String(open)); };
menu.onclick = () => setMenu(!side.classList.contains('open'));
scrim.onclick = () => setMenu(false);
document.querySelectorAll('[data-theme-toggle]').forEach((b) => b.addEventListener('click', toggleTheme));
$('#logout').onclick = async () => { try { await api('auth/logout', { method: 'POST' }); } catch {} location.href = '/'; };
$('#gsearch').onsubmit = (e) => { e.preventDefault(); location.hash = '#/links?f=semua&q=' + encodeURIComponent($('#gq').value.trim()); };

async function route() {
  kunjungan.ke++;
  setMenu(false);
  const h = location.hash.replace(/^#/, '') || '/';
  const [p, qs] = h.split('?'); const params = new URLSearchParams(qs || '');
  const seg = p.split('/').filter(Boolean).map((x) => { try { return decodeURIComponent(x); } catch { return x; } });
  const r = seg[0] || 'home';
  navActive({ link: 'links', new: 'links', edit: 'links', page: 'pages' }[r] || r);
  try {
    switch (r) {
      case 'home': await homeView(); break;
      case 'links': await linksView(params); break;
      case 'new': await linkFormView(null, params); break;
      case 'edit': await linkFormView(seg[1], params); break;
      case 'link': await linkDetailView(seg[1], params); break;
      case 'qr': qrPage(); break;
      case 'pages': await pagesView(); break;
      case 'page': await pageEditView(seg[1] || 'new'); break;
      case 'bulk': bulkView(); break;
      case 'analytics': await analyticsView(params); break;
      case 'campaigns': await campaignsView(); break;
      case 'settings': settingsView(); break;
      case 'admin': await adminView(params); break;
      default: setView('<div class="card empty"><div class="ic">🔍</div>Halaman dasbor tidak ditemukan.<br><a class="btn pri" href="#/" style="margin-top:12px">Ke beranda</a></div>', 'Tidak ditemukan');
    }
  } catch (e) {
    if (e.status === 401) { location.href = '/masuk?next=' + encodeURIComponent('/app' + location.hash); return; }
    setView(`<div class="card empty"><div class="ic">⚠️</div>${esc(e.message)}<br><button class="btn" id="retry" style="margin-top:12px">Coba lagi</button></div>`, 'Galat');
    $('#retry')?.addEventListener('click', route);
  }
  const v = $('#view'); if (document.activeElement === document.body || side.contains(document.activeElement)) v.focus({ preventScroll: true });
  window.scrollTo(0, 0);
}

(async function init() {
  try {
    const d = await api('me');
    if (!d.user) { location.replace('/masuk?next=' + encodeURIComponent('/app' + location.hash)); return; }
    state.me = d.user; state.origin = d.origin || location.origin;
    $('#me-name').textContent = d.user.name; $('#me-email').textContent = d.user.email;
    $('#nav-admin').hidden = d.user.role !== 'admin';
  } catch (e) { setView(`<div class="card empty"><div class="ic">📡</div>${esc(e.message)}<br><a class="btn" href="/app" style="margin-top:12px">Muat ulang</a></div>`); return; }
  window.addEventListener('hashchange', route);
  route();
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {});
})();
window.addEventListener('unhandledrejection', (e) => { toast(e.reason?.message || 'Terjadi kesalahan.'); });
