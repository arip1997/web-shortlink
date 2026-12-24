// Uji tampilan dengan peramban sungguhan: isi terlihat, tidak melebar, isian bergaya, dan tidak ada galat skrip.
// Pasang sekali: npm i --no-save playwright && npx playwright install chromium
// Jalankan saat server hidup: BASE=http://localhost:3456 node test/tampilan.test.mjs
import { createRequire } from 'node:module';
let chromium;
try { ({ chromium } = createRequire(import.meta.url)('playwright')); } catch { console.log('Dilewati: Playwright belum dipasang.'); process.exit(0); }
const BASE = process.env.BASE || 'http://localhost:3456';
const UKURAN = [[320, 640], [390, 844], [768, 1024], [1366, 800]];
const HALAMAN = ['/', '/fitur', '/harga', '/keamanan', '/laporkan', '/faq', '/pengembang', '/tentang', '/privasi', '/ketentuan', '/masuk', '/daftar', '/offline', '/tidak-ada-xyz'];
const DASBOR = ['#/', '#/new', '#/links', '#/qr', '#/pages', '#/page/new', '#/analytics', '#/campaigns', '#/bulk', '#/settings', '#/tidak-ada', '#/link/%E0%A4%A'];
const temuan = new Set(); let diperiksa = 0; let di = '';
const lapor = (t) => temuan.add(`${di}: ${t}`);

async function periksa(p) {
  diperiksa++;
  const r = await p.evaluate(() => {
    const w = document.documentElement.clientWidth, h = innerHeight; const lihat = (e) => e.offsetParent && getComputedStyle(e).visibility === 'visible';
    const isi = document.querySelector('.main #view') || document.querySelector('main'); const b = isi?.getBoundingClientRect();
    const polos = [...document.querySelectorAll('input,select,textarea')].filter((e) => lihat(e) && !['checkbox', 'radio', 'range', 'file', 'color', 'hidden'].includes(e.type) && (e.getBoundingClientRect().height < 38 || parseFloat(getComputedStyle(e).fontSize) < 16));
    const luar = [...document.querySelectorAll('button,a.btn,input,select,textarea')].filter((e) => { const x = e.getBoundingClientRect(); return lihat(e) && x.width && x.right > w + 1 && !e.closest('.tabs,.tablewrap'); });
    const nama = [...document.querySelectorAll('button,a,input,select,textarea')].filter((e) => lihat(e) && !e.innerText?.trim() && !e.getAttribute('aria-label') && !e.title && !e.placeholder && !e.labels?.length);
    return { lebar: document.documentElement.scrollWidth - w, atas: b ? Math.round(b.top) : null, h, lebarIsi: b ? b.width / w : 0, kosong: !isi?.innerText.trim(), polos: polos.map((e) => e.id || e.name), luar: luar.map((e) => e.innerText || e.id), nama: nama.map((e) => e.outerHTML.slice(0, 80)) };
  });
  if (r.lebar > 1) lapor(`melebar ${r.lebar}px`);
  if (r.kosong) lapor('isi kosong');
  if (r.atas === null || r.atas > r.h * 0.5) lapor(`isi di luar layar (mulai ${r.atas}px)`);
  if (di.startsWith('/app') && r.lebarIsi < 0.6) lapor(`isi terhimpit (${Math.round(r.lebarIsi * 100)}% lebar layar)`);
  if (r.polos.length) lapor(`isian tanpa gaya: ${r.polos.join(', ')}`);
  if (r.luar.length) lapor(`keluar layar: ${r.luar.slice(0, 3).join(', ')}`);
  if (r.nama.length) lapor(`tanpa nama: ${r.nama.slice(0, 2).join(' ')}`);
}
const pasang = (p) => {
  p.on('pageerror', (e) => lapor('skrip: ' + e.message));
  p.on('console', (m) => { if (m.type() === 'error' && !/40[134]/.test(m.text())) lapor('konsol: ' + m.text().slice(0, 160)); });
  p.on('response', (r) => { if (r.status() >= 500) lapor(`server ${r.status()} ${r.url()}`); });
};

const br = await chromium.launch(); let sesi;
{ // akun uji
  const c = await br.newContext({ locale: 'id-ID' }); const p = await c.newPage(); di = 'daftar'; pasang(p);
  await p.goto(BASE + '/daftar', { waitUntil: 'networkidle' });
  for (const [k, v] of Object.entries({ name: 'Uji Tampilan', email: `tampil-${Date.now()}@contoh.test`, password: 'Sandi-Uji-9182x', password2: 'Sandi-Uji-9182x' })) await p.fill(`[name=${k}]`, v);
  await p.click('form button[type=submit]'); await p.waitForURL(/\/app/); sesi = await c.storageState(); await c.close();
}
for (const [width, height] of UKURAN) for (const colorScheme of ['light', 'dark']) {
  const c = await br.newContext({ viewport: { width, height }, colorScheme, locale: 'id-ID' }); const p = await c.newPage(); pasang(p);
  for (const h of HALAMAN) { di = `${h} ${width}px ${colorScheme}`; await p.goto(BASE + h, { waitUntil: 'networkidle' }); await periksa(p); }
  await c.close();
}
for (const [width, height] of UKURAN) {
  const c = await br.newContext({ viewport: { width, height }, locale: 'id-ID', storageState: sesi }); const p = await c.newPage(); pasang(p);
  await p.goto(BASE + '/app', { waitUntil: 'networkidle' });
  for (const h of DASBOR) { di = `/app${h} ${width}px`; await p.evaluate((x) => { location.hash = x; }, h); await p.waitForTimeout(500); await periksa(p); }
  if (width < 960) { di = `laci menu ${width}px`; await p.click('#menu'); await p.waitForTimeout(300); if (!(await p.isVisible('#side a.it'))) lapor('laci tidak terbuka'); await p.mouse.click(width - 8, height / 2); await p.waitForTimeout(300); if (await p.isVisible('#side a.it')) lapor('laci tidak tertutup'); }
  await c.close();
}
{ // alur: buat tautan, QR Wi-Fi dengan kata sandi berkarakter khusus
  const c = await br.newContext({ viewport: { width: 1366, height: 800 }, locale: 'id-ID', storageState: sesi }); const p = await c.newPage(); pasang(p); di = 'alur';
  await p.goto(BASE + '/app#/new?url=' + encodeURIComponent('https://example.com/alur'), { waitUntil: 'networkidle' });
  await p.click('#view form button[type=submit], #view form .btn.pri'); await p.waitForFunction(() => /#\/link\//.test(location.hash), null, { timeout: 8000 }).catch(() => lapor('tautan tidak jadi dibuat'));
  await p.goto(BASE + '/app#/qr', { waitUntil: 'networkidle' }); await p.click('[data-t=wifi]'); await p.fill('#q-ssid', 'Lab;1'); await p.fill('#q-pass', 'a\\b;c'); await p.waitForTimeout(200);
  if (!(await p.$('#qs-prev svg'))) lapor('pratinjau QR Wi-Fi tidak muncul');
  di = 'pindah menu saat jaringan lambat';
  await p.route('**/api/stats*', async (r) => { await new Promise((x) => setTimeout(x, 1500)); await r.continue(); });
  await p.evaluate(() => { location.hash = '#/analytics'; }); await p.waitForTimeout(200);
  await p.evaluate(() => { location.hash = '#/settings'; }); await p.waitForTimeout(2500);
  if (!/^Pengaturan/.test(await p.innerText('#view'))) lapor('halaman lama menimpa halaman yang sedang dibuka');
  await c.close();
}
await br.close();
console.log(temuan.size ? 'TEMUAN:\n' + [...temuan].join('\n') : 'SEMUA BERSIH', `\n${diperiksa} tampilan diperiksa`);
process.exit(temuan.size ? 1 : 0);
