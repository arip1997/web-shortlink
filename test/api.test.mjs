// Uji ujung ke ujung untuk API dan pengalihan. BASE=http://localhost:3456 node test/api.test.mjs
const BASE = process.env.BASE || 'http://localhost:3456';
const ADMIN = process.env.ADMIN_SETUP_CODE || 'kode-admin-uji';
let cookie = ''; let pass = 0, fail = 0; const fails = [];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function req(path, { method = 'GET', body, headers = {}, raw = false, form, jar = true } = {}) {
  const h = { 'x-rk': '1', 'user-agent': 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Chrome/131 Mobile Safari/537.36', ...headers };
  if (jar && cookie) h.cookie = cookie;
  let b;
  if (form) { h['content-type'] = 'application/x-www-form-urlencoded'; b = new URLSearchParams(form).toString(); }
  else if (body !== undefined) { h['content-type'] = 'application/json'; b = JSON.stringify(body); }
  const r = await fetch(BASE + path, { method, headers: h, body: b, redirect: 'manual' });
  const sc = r.headers.getSetCookie?.() || [];
  if (jar) for (const c of sc) { const kv = c.split(';')[0]; const [k] = kv.split('='); cookie = cookie.split('; ').filter((x) => x && !x.startsWith(k + '=')).concat(/=$/.test(kv) || /Max-Age=0/i.test(c) ? [] : [kv]).join('; '); }
  if (raw) return r;
  let d = null; const t = await r.text(); try { d = JSON.parse(t); } catch { d = t; }
  return { s: r.status, d, h: r.headers };
}
function ok(name, cond, info) { if (cond) { pass++; console.log('  ✓', name); } else { fail++; fails.push(name); console.log('  ✗', name, info !== undefined ? JSON.stringify(info).slice(0, 300) : ''); } }
const uniq = Date.now().toString(36);
const email = `uji-${uniq}@contoh.test`;

console.log('Menguji', BASE);
let r = await req('/api/health'); ok('health', r.s === 200 && r.d.ok, r);
r = await req('/api/me'); ok('me tanpa sesi = null', r.s === 200 && r.d.user === null, r);
r = await req('/api/auth/register', { method: 'POST', body: { email, password: 'pendek', name: 'Uji' } }); ok('daftar: sandi pendek ditolak', r.s === 400, r);
r = await req('/api/auth/register', { method: 'POST', body: { email, password: 'rahasia-uji-123', name: 'Pengguna Uji', adminCode: ADMIN } }); ok('daftar berhasil + admin', r.s === 200 && r.d.user?.role === 'admin', r);
r = await req('/api/auth/register', { method: 'POST', body: { email, password: 'rahasia-uji-123' } }); ok('email ganda ditolak', r.s === 409 || r.s === 400, r);
r = await req('/api/me'); ok('me dengan sesi', r.d.user?.email === email, r);
r = await req('/api/links', { method: 'POST', body: { url: 'https://example.com' }, headers: { 'x-rk': '' } }); ok('CSRF: tanpa header ditolak', r.s === 403, r);

// keamanan tujuan
for (const [u, name] of [['http://localhost/admin', 'localhost'], ['http://192.168.1.1', 'IP privat'], ['https://bit.ly/abc', 'pemendek lain'], ['javascript:alert(1)', 'javascript:'], ['https://user:pw@example.com', 'userinfo'], ['ftp://example.com', 'ftp']]) {
  r = await req('/api/check-url', { method: 'POST', body: { url: u } }); ok('blokir ' + name, r.d.ok === false, r);
}
r = await req('/api/check-url', { method: 'POST', body: { url: 'example.com/halaman' } }); ok('tanpa skema jadi https', r.d.ok && r.d.url.startsWith('https://example.com'), r);
r = await req('/api/check-url', { method: 'POST', body: { url: 'https://contoh-unduh.xyz/aplikasi.apk' } }); ok('apk ditandai waspada', r.d.ok && r.d.level === 'waspada', r);

// buat tautan
const slug = 'uji-' + uniq;
r = await req('/api/links', { method: 'POST', body: { url: 'https://example.com/tujuan?a=1', slug, title: 'Tautan uji', tags: 'uji, sekolah', campaign: 'Kampanye Uji', utm: { source: 'wa', medium: 'grup' } } }); ok('buat tautan akhiran khusus', r.s === 200 && r.d.link.slug === slug, r);
r = await req('/api/links', { method: 'POST', body: { url: 'https://example.com', slug } }); ok('akhiran ganda 409', r.s === 409, r);
r = await req('/api/links', { method: 'POST', body: { url: 'https://example.com', slug: slug.toUpperCase() } }); ok('akhiran tidak peka huruf besar', r.s === 409, r);
r = await req('/api/links', { method: 'POST', body: { url: 'https://example.com', slug: 'api' } }); ok('akhiran cadangan ditolak', r.s === 400, r);
r = await req('/api/slug-available?s=' + slug); ok('cek ketersediaan', r.d.available === false, r);
r = await req('/api/links', { method: 'POST', body: { url: 'https://example.com/acak' } }); const rnd = r.d.link?.slug; ok('akhiran acak', /^[A-Za-z0-9]{6,7}$/.test(rnd || ''), r);

// pengalihan
r = await req('/' + slug, { jar: false }); const loc = r.h.get('location') || '';
ok('pengalihan 302', r.s === 302 && loc.startsWith('https://example.com/tujuan'), { s: r.s, loc });
ok('UTM ditambahkan', loc.includes('utm_source=wa') && loc.includes('utm_medium=grup'), loc);
r = await req('/' + slug + '?ref=uji', { jar: false }); ok('query diteruskan', (r.h.get('location') || '').includes('ref=uji'), r.h.get('location'));
r = await req('/' + slug.toUpperCase(), { jar: false }); ok('akhiran huruf besar tetap jalan', r.s === 302, r.s);
r = await req('/' + slug + '+', { jar: false }); ok('pratinjau dengan +', r.s === 200 && String(r.d).includes('example.com'), r.s);
r = await req('/' + slug + '%2B', { jar: false }); ok('pratinjau dengan %2B', r.s === 200, r.s);
r = await req('/' + slug + '?qr=1', { jar: false }); ok('klik lewat QR', r.s === 302, r.s);
r = await req('/' + slug, { jar: false, headers: { 'user-agent': 'WhatsApp/2.23.20.0' } }); ok('bot tetap dialihkan', r.s === 302, r.s);
r = await req('/tidak-ada-' + uniq, { jar: false }); ok('tautan tidak ada 404', r.s === 404, r.s);
r = await req('/' + slug + '/qr', { jar: false }); ok('gambar QR SVG', r.s === 200 && String(r.d).startsWith('<svg'), r.s);

// kata sandi
const ps = 'sandi-' + uniq;
await req('/api/links', { method: 'POST', body: { url: 'https://example.com/rahasia', slug: ps, password: 'buka123' } });
r = await req('/' + ps, { jar: false }); ok('form sandi tampil', r.s === 200 && String(r.d).includes('password'), r.s);
r = await req('/' + ps, { jar: false, method: 'POST', form: { password: 'salah' } }); ok('sandi salah 401', r.s === 401, r.s);
r = await req('/' + ps, { jar: false, method: 'POST', form: { password: 'buka123' } }); ok('sandi benar dialihkan', [302, 303].includes(r.s) && (r.h.get('location') || '').includes('rahasia'), { s: r.s, l: r.h.get('location') });

// batas klik & kedaluwarsa
const mc = 'batas-' + uniq;
await req('/api/links', { method: 'POST', body: { url: 'https://example.com/sekali', slug: mc, maxClicks: 1 } });
r = await req('/' + mc, { jar: false }); ok('klik pertama jalan', r.s === 302, r.s);
await sleep(400);
r = await req('/' + mc, { jar: false }); ok('klik kedua kedaluwarsa', r.s === 410, r.s);
const ex = 'lewat-' + uniq;
r = await req('/api/links', { method: 'POST', body: { url: 'https://example.com/a', slug: ex, expiresAt: Date.now() + 1500, expiredUrl: 'https://example.com/tutup' } }); ok('buat tautan kedaluwarsa', r.s === 200, r);
await sleep(1800);
r = await req('/' + ex, { jar: false }); ok('kedaluwarsa ke tujuan cadangan', r.s === 302 && (r.h.get('location') || '').includes('/tutup'), { s: r.s, l: r.h.get('location') });

// ubah & ganti akhiran
r = await req('/api/links/' + rnd, { method: 'PATCH', body: { url: 'https://example.org/baru', title: 'Diubah', favorite: true } }); ok('ubah tujuan', r.s === 200 && r.d.link.url.includes('example.org'), r);
r = await req('/' + rnd, { jar: false }); ok('tujuan baru dipakai', (r.h.get('location') || '').includes('example.org'), r.h.get('location'));
const rn = 'baru-' + uniq;
r = await req('/api/links/' + rnd, { method: 'PATCH', body: { slug: rn } }); ok('ganti akhiran', r.s === 200 && r.d.link.slug === rn, r);
r = await req('/' + rnd, { jar: false }); ok('akhiran lama 404', r.s === 404, r.s);
r = await req('/' + rn, { jar: false }); ok('akhiran baru jalan', r.s === 302, r.s);

// halaman bio
const h = 'bio' + uniq;
r = await req('/api/pages', { method: 'POST', body: { handle: h, title: 'Bio Uji', bio: 'Halo', links: [{ label: 'Situs', url: 'https://example.com/bio' }, { label: 'Buruk', url: 'https://example.com/x', hidden: true }], socials: { instagram: '@uji' } } }); ok('buat halaman bio', r.s === 200, r);
r = await req('/api/pages', { method: 'POST', body: { handle: 'jahat' + uniq, title: 'x', links: [{ label: 'x', url: 'http://127.0.0.1' }] } }); ok('tombol bio diperiksa', r.s === 400, r);
r = await req('/p/' + h, { jar: false }); ok('halaman bio tampil', r.s === 200 && String(r.d).includes('Bio Uji') && !String(r.d).includes('Buruk'), r.s);
r = await req(`/p/${h}/0`, { jar: false }); ok('tombol bio dialihkan', r.s === 302 && (r.h.get('location') || '').includes('/bio'), r.s);
r = await req(`/p/${h}/1`, { jar: false }); ok('tombol tersembunyi 404', r.s === 404, r.s);

// statistik (klik dicatat bertahap)
await sleep(3500);
r = await req('/api/stats?days=30'); ok('statistik gabungan', r.s === 200 && r.d.total >= 5, { total: r.d.total });
ok('pindai QR terhitung', r.d.qr >= 1, r.d.qr);
ok('perangkat ponsel tercatat', (r.d.dev?.Ponsel || 0) >= 1, r.d.dev);
ok('kampanye terdaftar', r.d.campaigns?.some((c) => c.name === 'Kampanye Uji'), r.d.campaigns);
ok('kunjungan halaman bio', (r.d.pages?.[h]?.views || 0) >= 1, r.d.pages);
r = await req('/api/links/' + slug + '?days=7'); ok('detail tautan + statistik', r.s === 200 && r.d.stats.total >= 3, r.d?.stats?.total);
r = await req('/api/links'); ok('daftar tautan', r.s === 200 && r.d.links.length >= 5 && r.d.links.find((l) => l.slug === slug)?.clicks >= 3, r.d?.links?.length);
r = await req('/api/links/export.csv', { raw: false }); ok('ekspor CSV', r.s === 200 && String(r.d).includes(slug), r.s);

// massal
r = await req('/api/links/bulk', { method: 'POST', body: { items: [{ url: 'https://example.com/1' }, { url: 'http://10.0.0.1' }, { url: 'example.net/2', title: 'Dua' }], tags: 'massal' } }); ok('buat massal', r.s === 200 && r.d.results.filter((x) => x.ok).length === 2 && r.d.results[1].ok === false, r);

// kunci API
r = await req('/api/keys', { method: 'POST', body: { name: 'Uji' } }); const key = r.d.key; ok('buat kunci API', /^rk_/.test(key || ''), r);
r = await req('/api/v1/shorten', { method: 'POST', jar: false, headers: { authorization: 'Bearer ' + key, 'x-rk': '' }, body: { url: 'https://example.com/api' } }); ok('API v1 shorten', r.s === 200 && r.d.short_url, r);
r = await req('/api/v1/links', { jar: false, headers: { authorization: 'Bearer ' + key } }); ok('API v1 daftar', r.s === 200 && r.d.links.length >= 6, r.s);
r = await req('/api/v1/links', { jar: false, headers: { authorization: 'Bearer rk_salah' } }); ok('API v1 kunci salah 401', r.s === 401, r.s);

// laporan & admin
r = await req('/api/report', { method: 'POST', body: { target: BASE + '/' + slug, reason: 'phishing', details: 'uji' } }); ok('kirim laporan', r.s === 200, r);
r = await req('/api/admin/overview'); ok('admin ringkasan', r.s === 200 && r.d.links >= 1, r);
r = await req('/api/admin/reports'); ok('admin laporan', r.d.reports?.length >= 1, r.s);
r = await req('/api/admin/blocklist', { method: 'PUT', body: { domains: 'diblokir-uji.com' } }); ok('simpan daftar blokir', r.d.domains?.includes('diblokir-uji.com'), r);
r = await req('/api/links', { method: 'POST', body: { url: 'https://sub.diblokir-uji.com/x' } }); ok('domain diblokir admin', r.s === 400, r);
await req('/api/admin/blocklist', { method: 'PUT', body: { domains: '' } });
r = await req('/api/admin/links/' + slug.toLowerCase(), { method: 'PATCH', body: { disabled: true, reason: 'uji' } }); ok('admin nonaktifkan', r.s === 200, r);
r = await req('/' + slug, { jar: false }); ok('tautan nonaktif 410', r.s === 410, r.s);
await req('/api/admin/links/' + slug.toLowerCase(), { method: 'PATCH', body: { disabled: false } });

// anonim
r = await req('/api/shorten', { method: 'POST', jar: false, body: { url: 'https://example.com/anon' } }); ok('pendekkan tanpa akun', r.s === 200 && r.d.short, r);
r = await req('/api/shorten', { method: 'POST', jar: false, body: { url: 'https://example.com/anon', slug: 'nggak-boleh' } }); ok('anonim tanpa akhiran khusus', r.s === 200 && r.d.link.slug !== 'nggak-boleh', r);
r = await req('/api/links', { jar: false }); ok('daftar tautan butuh masuk', r.s === 401, r.s);

// kebocoran, cookie rusak, parameter pengunjung, batas tebak, dan massal
r = await req('/api/links', { method: 'POST', body: { url: 'https://example.com/rahasia-sekali', password: 'kunci-uji', title: 'Judul rahasia' } }); const sPw = r.d.link?.slug;
r = await req('/api/resolve?s=' + sPw, { jar: false }); ok('info publik tautan berkata sandi tidak membuka tujuan', r.s === 200 && r.d.protected === true && !JSON.stringify(r.d).includes('rahasia'), r.d);
r = await req('/api/me', { jar: false, headers: { cookie: 'lain=%E0%A4%A; rk_s=%' } }); ok('cookie rusak tidak membuat galat server', r.s === 200, r.s);
r = await req('/' + sPw, { jar: false, headers: { cookie: 'lain=%' } }); ok('cookie rusak: tautan tetap terbuka', r.s === 200, r.s);
r = await req('/api/links', { method: 'POST', body: { url: 'https://example.com/param' } }); const sPar = r.d.link?.slug;
r = await req('/' + sPar + '?page=2&s=lain', { jar: false }); ok('parameter page/s dari pengunjung tidak mengganggu pengalihan', r.s === 302 && String(r.h.get('location')).startsWith('https://example.com/param'), [r.s, r.h.get('location')]);
r = await req('//', { jar: false }); ok('alamat aneh tidak membuat galat server', r.s < 500, r.s);
{ const it = Array.from({ length: 100 }, (_, i) => ({ url: 'https://example.com/banyak/' + i, slug: i === 41 || i === 42 ? 'kembar-' + uniq : '' }));
  r = await req('/api/links/bulk', { method: 'POST', body: { items: it, tags: 'seratus' } });
  ok('massal 100: urutan hasil tetap', r.s === 200 && r.d.results.length === 100 && r.d.results.every((x, i) => x.input === it[i].url), r.s);
  ok('massal 100: akhiran kembar hanya diterima sekali', r.d.results?.filter((x) => !x.ok).length === 1, r.d.results?.filter((x) => !x.ok));
  r = await req('/api/links'); ok('massal 100: semuanya masuk daftar', r.d.links?.filter((l) => (l.tags || []).includes('seratus')).length === 99, r.d.links?.length); }
{ let akhir; for (let i = 0; i < 12; i++) akhir = (await req('/api/auth/claim-admin', { method: 'POST', body: { code: 'tebak-' + i } })).s; ok('tebakan kode admin dibatasi', akhir === 429, akhir); }

// hapus & keluar
r = await req('/api/links/' + rn, { method: 'DELETE' }); ok('hapus tautan', r.s === 200, r);
r = await req('/' + rn, { jar: false }); ok('tautan terhapus 404', r.s === 404, r.s);
r = await req('/api/auth/login', { method: 'POST', body: { email, password: 'salah-sekali' }, jar: false }); ok('masuk sandi salah', r.s === 401, r.s);
r = await req('/api/auth/logout', { method: 'POST' }); r = await req('/api/me'); ok('keluar', r.d.user === null, r);
r = await req('/api/auth/login', { method: 'POST', body: { email: email.toUpperCase(), password: 'rahasia-uji-123' } }); ok('masuk lagi (email tidak peka huruf)', r.s === 200, r);
if (process.env.CLEANUP !== '0') { r = await req('/api/auth/delete-account', { method: 'POST', body: { password: 'rahasia-uji-123' } }); ok('hapus akun uji', r.s === 200, r); }

console.log(`\n${pass} lolos, ${fail} gagal`); if (fail) { console.log('Gagal:', fails.join(' | ')); process.exit(1); }
