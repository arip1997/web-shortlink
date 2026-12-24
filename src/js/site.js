import { $, $$, api, toast, copy, toggleTheme, busy, esc } from './common.js';
import qrcode from '/vendor/qrcode.mjs';
import { qrSvg } from '/js/qrcore.mjs';

// Menu ponsel & tema
const burger = $('.burger'), mnav = $('#mnav');
burger?.addEventListener('click', () => { const o = mnav.classList.toggle('open'); burger.setAttribute('aria-expanded', o); burger.textContent = o ? '✕' : '☰'; document.body.style.overflow = o ? 'hidden' : ''; });
$$('[data-theme-toggle]').forEach((b) => b.addEventListener('click', toggleTheme));

// Status masuk
let me = null;
api('me').then((d) => {
  me = d.user;
  if (me) { $$('[data-guest]').forEach((e) => (e.hidden = true)); $$('[data-member]').forEach((e) => (e.hidden = false)); }
  if (me && /^\/(masuk|daftar)$/.test(location.pathname)) location.replace(next());
}).catch(() => {});
function next() { const n = new URLSearchParams(location.search).get('next') || '/app'; return /^\/(?![\/\\])/.test(n) ? n : '/app'; }

// Pemendek di beranda
const form = $('#quick');
if (form) {
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = form.querySelector('button'); const input = form.querySelector('input');
    const out = $('#quick-result'); const msg = $('#quick-msg');
    msg.innerHTML = '';
    busy(btn, true, 'Memendekkan…');
    try {
      const d = await api('shorten', { method: 'POST', body: { url: input.value } });
      const l = d.link;
      out.querySelector('.short').textContent = d.short.replace(/^https?:\/\//, '');
      out.querySelector('.short').href = d.short;
      out.querySelector('.orig').textContent = l.url;
      out.querySelector('.qr').innerHTML = qrSvg(qrcode, d.short + '?qr=1', { size: 200 }).svg;
      out.dataset.short = d.short;
      out.classList.add('show');
      if (l.level === 'waspada') msg.innerHTML = `<div class="alert warn"><b>Tautan dibuat dengan halaman pratinjau wajib.</b><ul>${l.reasons.map((r) => `<li>${esc(r)}</li>`).join('')}</ul></div>`;
      else if (!me) msg.innerHTML = `<p class="small mut" style="margin:10px 0 0">Tautan tanpa akun berlaku 30 hari. <a href="/daftar">Daftar gratis</a> untuk akhiran khusus, analitik dan tautan permanen.</p>`;
      input.value = '';
    } catch (err) {
      msg.innerHTML = `<div class="alert bad">${esc(err.message)}</div>`;
    } finally { busy(btn, false); }
  });
  $('#quick-copy')?.addEventListener('click', () => copy($('#quick-result').dataset.short));
  $('#quick-qr')?.addEventListener('click', () => {
    const s = $('#quick-result').dataset.short; const svg = qrSvg(qrcode, s + '?qr=1', { size: 1024 }).svg;
    const img = new Image(); img.onload = () => { const c = document.createElement('canvas'); c.width = 1024; c.height = 1024; const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, 1024, 1024); x.drawImage(img, 0, 0, 1024, 1024); const a = document.createElement('a'); a.download = 'qr-' + s.split('/').pop() + '.png'; a.href = c.toDataURL('image/png'); a.click(); };
    img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
  });
}

// Pemeriksa tautan (tambahkan +)
const chk = $('#checker');
if (chk) chk.addEventListener('submit', async (e) => {
  e.preventDefault();
  const v = chk.querySelector('input').value.trim(); const out = $('#checker-out');
  let slug = v; try { const u = new URL(v.includes('://') ? v : 'https://' + v); if (u.host === location.host) slug = u.pathname.slice(1); } catch {}
  slug = slug.replace(/^\/+|\+$/g, '');
  if (!slug) return;
  out.innerHTML = '<p class="mut">Memeriksa…</p>';
  try {
    const d = await api('resolve?s=' + encodeURIComponent(slug));
    out.innerHTML = d.protected ? '<div class="alert info"><b>Tautan ini dilindungi kata sandi.</b> Tujuannya baru terlihat setelah kata sandi dimasukkan.</div>' : `<div class="alert ${d.level === 'waspada' ? 'warn' : 'ok'}"><b>Tujuan:</b> <span class="mono" style="word-break:break-all">${esc(d.url)}</span>${d.title ? `<br><b>Judul:</b> ${esc(d.title)}` : ''}${d.reasons?.length ? `<ul>${d.reasons.map((r) => `<li>${esc(r)}</li>`).join('')}</ul>` : '<br>Lolos pemeriksaan keamanan otomatis.'}</div>`;
  } catch (err) { out.innerHTML = `<div class="alert bad">${esc(err.message)}</div>`; }
});

// Formulir laporan
const rep = $('#report');
if (rep) {
  const t = new URLSearchParams(location.search).get('t'); if (t) rep.target.value = t;
  rep.addEventListener('submit', async (e) => {
    e.preventDefault(); const btn = rep.querySelector('button[type=submit]'); busy(btn, true, 'Mengirim…');
    try {
      await api('report', { method: 'POST', body: Object.fromEntries(new FormData(rep)) });
      rep.innerHTML = '<div class="alert ok"><b>Terima kasih, laporan sudah kami terima.</b> Tim kami akan meninjau tautan ini dan menonaktifkannya bila melanggar kebijakan.</div>';
    } catch (err) { toast(err.message, 4000); } finally { busy(btn, false); }
  });
}

// Masuk & daftar
for (const id of ['login', 'register']) {
  const f = $('#' + id); if (!f) continue;
  const pw = f.querySelector('[data-pwtoggle]');
  pw?.addEventListener('click', () => { const i = f.querySelector('input[name=password]'); i.type = i.type === 'password' ? 'text' : 'password'; pw.textContent = i.type === 'password' ? 'Tampilkan' : 'Sembunyikan'; });
  f.addEventListener('submit', async (e) => {
    e.preventDefault(); const btn = f.querySelector('button[type=submit]'); const err = f.querySelector('.err'); err.innerHTML = '';
    const data = Object.fromEntries(new FormData(f));
    if (id === 'register' && data.password !== data.password2) { err.innerHTML = '<div class="alert bad">Konfirmasi kata sandi tidak sama.</div>'; return; }
    busy(btn, true, id === 'login' ? 'Masuk…' : 'Membuat akun…');
    try { await api('auth/' + id, { method: 'POST', body: data }); location.replace(next()); }
    catch (x) { err.innerHTML = `<div class="alert bad">${esc(x.message)}</div>`; busy(btn, false); }
  });
}

// Bookmarklet / tautan langsung: /?url=...
const pre = new URLSearchParams(location.search).get('url');
if (form && pre) { form.querySelector('input').value = pre; }

if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('/sw.js').catch(() => {});
document.querySelectorAll('[data-host]').forEach((e) => (e.textContent = location.host));
