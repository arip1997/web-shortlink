// Utilitas bersama untuk situs dan dasbor.
export const $ = (s, el = document) => el.querySelector(s);
export const $$ = (s, el = document) => [...el.querySelectorAll(s)];
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
// Nomor kunjungan halaman dasbor. Data yang baru tiba setelah pengguna pindah halaman dibuang, supaya halaman lama
// tidak menimpa halaman yang sedang dibuka saat jaringan lambat.
export const kunjungan = { ke: 0 };
const usang = (method, path, n) => method === 'GET' && path !== 'me' && n !== kunjungan.ke;
export async function api(path, { method = 'GET', body, raw } = {}) {
  const opt = { method, headers: { 'x-rk': '1' }, credentials: 'same-origin' };
  if (body !== undefined) { opt.headers['content-type'] = 'application/json'; opt.body = JSON.stringify(body); }
  const n = kunjungan.ke; const buang = () => new Promise(() => {});
  let r;
  try { r = await fetch('/api/' + path, opt); } catch { if (usang(method, path, n)) return buang(); throw new Error('Tidak ada koneksi internet. Periksa jaringan lalu coba lagi.'); }
  if (raw) return r;
  let d = null; try { d = await r.json(); } catch {}
  if (usang(method, path, n)) return buang();
  if (!r.ok) { const e = new Error(d?.error || `Gagal (${r.status}).`); e.status = r.status; throw e; }
  return d;
}
let tt;
export function toast(msg, ms = 2600) {
  const t = document.querySelector('.toast'); if (!t) return;
  t.textContent = msg; t.classList.add('show'); clearTimeout(tt); tt = setTimeout(() => t.classList.remove('show'), ms);
}
export async function copy(text) {
  try { await navigator.clipboard.writeText(text); }
  catch { const ta = document.createElement('textarea'); ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0'; document.body.appendChild(ta); ta.select(); try { document.execCommand('copy'); } catch {} ta.remove(); }
  toast('Disalin ke papan klip');
}
export function setTheme(t) { document.documentElement.setAttribute('data-theme', t); try { localStorage.setItem('rk-theme', t); } catch {} }
export function toggleTheme() { setTheme(document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark'); }
export function busy(btn, on, label) {
  if (!btn) return;
  if (on) { btn.dataset.label = btn.innerHTML; btn.disabled = true; btn.innerHTML = `<span class="spin" aria-hidden="true"></span> ${label || 'Memproses…'}`; }
  else { btn.disabled = false; if (btn.dataset.label) btn.innerHTML = btn.dataset.label; }
}
export const fmt = (n) => new Intl.NumberFormat('id-ID').format(n || 0);
export const fmtDate = (t, opts = { day: 'numeric', month: 'short', year: 'numeric' }) => (t ? new Date(t).toLocaleDateString('id-ID', opts) : '–');
export const fmtTime = (t) => (t ? new Date(t).toLocaleString('id-ID', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '–');
export function share(url, title = 'Tautan') {
  if (navigator.share) return navigator.share({ title, url }).catch(() => {});
  copy(url);
}
