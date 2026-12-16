// Menyusun halaman statis ke folder public/.
import fs from 'node:fs';
import path from 'node:path';
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const out = path.join(root, 'public');
fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(out, { recursive: true });
const cp = (from, to) => { fs.mkdirSync(path.dirname(path.join(out, to)), { recursive: true }); fs.copyFileSync(path.join(root, from), path.join(out, to)); };
const VER = String(Date.now()).slice(-8);

export const LOGO = `<svg viewBox="0 0 32 32" width="30" height="30" aria-hidden="true"><rect width="32" height="32" rx="9" fill="#0f766e"/><path d="M10 21.5 21.5 10M13 10h8.5v8.5" stroke="#fff" stroke-width="3" fill="none" stroke-linecap="round" stroke-linejoin="round"/><circle cx="10" cy="21.5" r="2.2" fill="#5eead4"/></svg>`;
const NAV = [['/fitur', 'Fitur'], ['/harga', 'Paket'], ['/keamanan', 'Keamanan'], ['/pengembang', 'API'], ['/faq', 'FAQ']];

function layout({ title, desc, body, active, bare, scripts = [] }) {
  const nav = NAV.map(([h, t]) => `<a href="${h}"${active === h ? ' aria-current="page"' : ''}>${t}</a>`).join('');
  const header = `<header class="nav"><div class="wrap"><a class="logo" href="/">${LOGO}<span>Ringkas</span></a><nav class="nav-links" aria-label="Utama">${nav}</nav>
<div class="nav-cta" data-guest><button class="theme-tg" data-theme-toggle aria-label="Ganti tema gelap/terang"><svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/></svg></button><a class="btn ghost" href="/masuk">Masuk</a><a class="btn pri" href="/daftar">Daftar gratis</a></div>
<div class="nav-cta" data-member hidden><button class="theme-tg" data-theme-toggle aria-label="Ganti tema gelap/terang"><svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/></svg></button><a class="btn pri" href="/app">Buka dasbor</a></div>
<button class="burger" aria-label="Buka menu" aria-expanded="false" aria-controls="mnav">☰</button></div></header>
<nav class="mnav" id="mnav" aria-label="Menu ponsel">${nav}<a href="/laporkan">Laporkan penyalahgunaan</a><a class="btn" href="/masuk" data-guest>Masuk</a><a class="btn pri" href="/daftar" data-guest>Daftar gratis</a><a class="btn pri" href="/app" data-member hidden>Buka dasbor</a><button class="btn block" data-theme-toggle style="margin-top:10px">Ganti tema gelap/terang</button></nav>`;
  const footer = `<footer class="site"><div class="wrap"><div class="cols"><div><a class="logo" href="/">${LOGO}<span>Ringkas</span></a><p class="mut small" style="margin-top:10px;max-width:340px">Pemendek tautan, QR code dan halaman bio yang aman, transparan dan gratis. Dibuat di Indonesia.</p></div>
<div><h4>Produk</h4><a href="/fitur">Pemendek tautan</a><a href="/fitur#qr">QR code</a><a href="/fitur#bio">Halaman bio</a><a href="/fitur#analitik">Analitik</a><a href="/harga">Paket</a></div>
<div><h4>Sumber</h4><a href="/pengembang">Dokumentasi API</a><a href="/faq">Pertanyaan umum</a><a href="/keamanan">Pusat keamanan</a><a href="/tentang">Tentang</a></div>
<div><h4>Hukum</h4><a href="/ketentuan">Ketentuan layanan</a><a href="/privasi">Kebijakan privasi</a><a href="/ketentuan#penggunaan">Kebijakan penggunaan</a><a href="/laporkan">Laporkan penyalahgunaan</a></div></div>
<p class="tiny mut" style="margin-top:28px">© ${new Date().getFullYear()} Ringkas. Semua tautan diperiksa otomatis. Tambahkan tanda + di akhir tautan pendek untuk melihat tujuannya sebelum membuka.</p></div></footer>`;
  return `<!doctype html><html lang="id" data-theme="light"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>${title}</title><meta name="description" content="${desc}"><meta property="og:title" content="${title}"><meta property="og:description" content="${desc}"><meta property="og:type" content="website">
<meta name="theme-color" content="#0f766e"><link rel="icon" href="/favicon.svg" type="image/svg+xml"><link rel="manifest" href="/manifest.webmanifest"><link rel="apple-touch-icon" href="/icon-192.png">
<script src="/js/theme.js?v=${VER}"></script><link rel="stylesheet" href="/css/site.css?v=${VER}"></head>
<body><a class="skip" href="#isi">Lewati ke isi</a>${bare ? '' : header}<main id="isi">${body}</main>${bare ? '' : footer}
<div class="toast" role="status" aria-live="polite"></div><script type="module" src="/js/site.js?v=${VER}"></script>${scripts.map((s) => `<script type="module" src="${s}?v=${VER}"></script>`).join('')}</body></html>`;
}

for (const f of fs.readdirSync(path.join(root, 'src/pages'))) {
  if (!f.endsWith('.html')) continue;
  const src = fs.readFileSync(path.join(root, 'src/pages', f), 'utf8');
  const m = src.match(/^<!--(\{[\s\S]*?\})-->\n?/);
  const meta = m ? JSON.parse(m[1]) : {};
  const body = m ? src.slice(m[0].length) : src;
  const html = meta.raw ? body.replaceAll('{{VER}}', VER).replaceAll('{{LOGO}}', LOGO) : layout({ ...meta, body: body.replaceAll('{{LOGO}}', LOGO) });
  fs.writeFileSync(path.join(out, f), html);
}
cp('src/css/site.css', 'css/site.css');
const verImports = (code) => code.replace(/(from\s+'|import\(')((?:\.\/|\/js\/|\/vendor\/)[^'?]+\.m?js)'/g, `$1$2?v=${VER}'`);
fs.mkdirSync(path.join(out, 'js'), { recursive: true });
for (const f of fs.readdirSync(path.join(root, 'src/js'))) fs.writeFileSync(path.join(out, 'js', f), verImports(fs.readFileSync(path.join(root, 'src/js', f), 'utf8')));
cp('lib/qrcore.mjs', 'js/qrcore.mjs');
cp('node_modules/qrcode-generator/dist/qrcode.mjs', 'vendor/qrcode.mjs');
for (const f of fs.readdirSync(path.join(root, 'src/static'))) cp(`src/static/${f}`, f);
fs.writeFileSync(path.join(out, 'sw.js'), fs.readFileSync(path.join(root, 'src/sw.js'), 'utf8').replace('__VER__', VER));
console.log('Build selesai:', fs.readdirSync(out).join(', '));
