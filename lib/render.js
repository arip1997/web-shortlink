import { esc, APP_NAME } from './util.js';

const LOGO = `<svg viewBox="0 0 32 32" width="28" height="28" aria-hidden="true"><rect width="32" height="32" rx="9" fill="#0f766e"/><path d="M10 21.5 21.5 10M13 10h8.5v8.5" stroke="#fff" stroke-width="3" fill="none" stroke-linecap="round" stroke-linejoin="round"/><circle cx="10" cy="21.5" r="2.2" fill="#5eead4"/></svg>`;
export const logoSvg = LOGO;

const CSS = `:root{--bg:#f4f7f6;--card:#fff;--ink:#0b1f33;--mut:#4b5b6b;--line:#dfe7e5;--pri:#0f766e;--pri2:#115e59;--warn:#b45309;--warnbg:#fff7ed;--bad:#b91c1c;--badbg:#fef2f2;--ok:#047857;--okbg:#ecfdf5}
@media (prefers-color-scheme:dark){:root{--bg:#0b1414;--card:#111d1d;--ink:#e6f1ef;--mut:#9fb3b0;--line:#233332;--warnbg:#2a1d0c;--badbg:#2b1111;--okbg:#0c2a20}}
*{box-sizing:border-box}html,body{margin:0}body{font-family:system-ui,-apple-system,"Segoe UI",Roboto,"Helvetica Neue",Arial,sans-serif;background:var(--bg);color:var(--ink);min-height:100vh;display:flex;flex-direction:column;align-items:center;padding:24px 16px;line-height:1.55}
a{color:var(--pri)}.brand{display:flex;align-items:center;gap:8px;font-weight:800;font-size:18px;color:var(--ink);text-decoration:none;margin-bottom:20px}
.card{background:var(--card);border:1px solid var(--line);border-radius:18px;max-width:560px;width:100%;padding:28px;box-shadow:0 10px 30px rgba(10,40,40,.06)}
h1{font-size:22px;margin:0 0 8px;line-height:1.3}p{margin:8px 0;color:var(--mut)}.dest{word-break:break-all;background:var(--bg);border:1px solid var(--line);border-radius:12px;padding:12px 14px;font-family:ui-monospace,Menlo,Consolas,monospace;font-size:14px;color:var(--ink);margin:12px 0}
.host{font-size:18px;font-weight:700;color:var(--ink);word-break:break-all}.btns{display:flex;flex-wrap:wrap;gap:10px;margin-top:18px}
.btn{display:inline-flex;align-items:center;justify-content:center;gap:6px;border-radius:12px;padding:12px 18px;font-weight:700;font-size:15px;text-decoration:none;border:1px solid var(--line);background:var(--card);color:var(--ink);cursor:pointer;min-height:46px}
.btn.pri{background:var(--pri);border-color:var(--pri);color:#fff}.btn.pri:hover{background:var(--pri2)}.btn:focus-visible{outline:3px solid #5eead4;outline-offset:2px}
.note{border-radius:12px;padding:12px 14px;margin:12px 0;font-size:14px}.note.warn{background:var(--warnbg);color:var(--warn);border:1px solid #fed7aa}.note.ok{background:var(--okbg);color:var(--ok);border:1px solid #a7f3d0}.note.bad{background:var(--badbg);color:var(--bad);border:1px solid #fecaca}
.note ul{margin:6px 0 0;padding-left:18px}input{width:100%;padding:12px 14px;border-radius:12px;border:1px solid var(--line);background:var(--card);color:var(--ink);font-size:16px;margin-top:6px}
label{font-weight:600;font-size:14px}footer{margin-top:22px;font-size:13px;color:var(--mut);text-align:center}footer a{color:var(--mut)}.small{font-size:13px}
.meta{display:flex;gap:16px;flex-wrap:wrap;font-size:13px;color:var(--mut)}`;

export function shell({ title, body, noindex = true, extraHead = '' }) {
  return `<!doctype html><html lang="id"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)} · ${APP_NAME}</title>${noindex ? '<meta name="robots" content="noindex">' : ''}<meta name="referrer" content="strict-origin-when-cross-origin">
<link rel="icon" href="/favicon.svg" type="image/svg+xml"><meta name="theme-color" content="#0f766e"><style>${CSS}</style>${extraHead}</head>
<body><a class="brand" href="/">${LOGO}<span>${APP_NAME}</span></a>${body}
<footer>Tautan pendek aman dari ${APP_NAME} · <a href="/laporkan">Laporkan penyalahgunaan</a> · <a href="/keamanan">Keamanan</a></footer></body></html>`;
}

export function previewPage({ link, dest, origin, reasons = [], forced, short }) {
  const u = new URL(dest);
  const warn = reasons.length
    ? `<div class="note warn"><b>Mohon berhati-hati.</b> Sistem kami menemukan tanda yang perlu Anda perhatikan:<ul>${reasons.map((r) => `<li>${esc(r)}</li>`).join('')}</ul></div>`
    : `<div class="note ok">Tujuan ini sudah melewati pemeriksaan keamanan otomatis ${APP_NAME}. Tetap pastikan alamatnya sesuai harapan Anda.</div>`;
  const body = `<main class="card"><h1>${forced ? 'Periksa tujuan sebelum membuka' : 'Pratinjau tautan'}</h1>
<p>Tautan <b>${esc(short)}</b> akan membawa Anda ke:</p>
<div class="host">${esc(u.hostname)}</div><div class="dest">${esc(dest)}</div>
${link.title ? `<p><b>Judul:</b> ${esc(link.title)}</p>` : ''}
${warn}
<div class="meta"><span>Dibuat ${esc(new Date(link.createdAt).toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' }))}</span><span>${u.protocol === 'https:' ? 'Koneksi HTTPS' : 'Tanpa HTTPS'}</span></div>
<div class="btns"><a class="btn pri" href="${esc(dest)}" rel="noopener noreferrer nofollow">Lanjutkan ke ${esc(u.hostname)}</a><a class="btn" href="/">Batal</a></div>
<p class="small" style="margin-top:16px">Merasa tautan ini mencurigakan? <a href="/laporkan?t=${encodeURIComponent(origin + '/' + link.slug)}">Laporkan</a>.</p></main>`;
  return shell({ title: 'Pratinjau tautan', body });
}

export function passwordPage({ link, error, short }) {
  const body = `<main class="card"><h1>Tautan ini dilindungi kata sandi</h1><p>Pemilik tautan <b>${esc(short)}</b> meminta kata sandi sebelum Anda melanjutkan.</p>
${error ? `<div class="note bad">${esc(error)}</div>` : ''}
<form method="post" action="/${esc(link.slug)}"><label for="pw">Kata sandi</label><input id="pw" name="password" type="password" autocomplete="current-password" required autofocus>
<div class="btns"><button class="btn pri" type="submit">Buka tautan</button></div></form></main>`;
  return shell({ title: 'Kata sandi diperlukan', body });
}

export function messagePage({ title, text, kind = 'info', status }) {
  const body = `<main class="card"><h1>${esc(title)}</h1><p>${text}</p><div class="btns"><a class="btn pri" href="/">Buat tautan pendek sendiri</a><a class="btn" href="/laporkan">Laporkan masalah</a></div></main>`;
  return shell({ title, body });
}

const THEMES = {
  samudra: { bg: 'linear-gradient(160deg,#0f766e,#0e7490 55%,#1e3a8a)', ink: '#fff', btn: 'rgba(255,255,255,.95)', btnInk: '#0b1f33' },
  malam: { bg: 'linear-gradient(160deg,#0b1020,#1f2937)', ink: '#f8fafc', btn: '#1e293b', btnInk: '#f8fafc' },
  senja: { bg: 'linear-gradient(160deg,#f97316,#db2777)', ink: '#fff', btn: 'rgba(255,255,255,.95)', btnInk: '#3b0a1e' },
  hutan: { bg: 'linear-gradient(160deg,#14532d,#3f6212)', ink: '#f7fee7', btn: '#f7fee7', btnInk: '#14532d' },
  kertas: { bg: '#f5f5f4', ink: '#1c1917', btn: '#ffffff', btnInk: '#1c1917' },
  ungu: { bg: 'linear-gradient(160deg,#4c1d95,#7c3aed)', ink: '#fff', btn: 'rgba(255,255,255,.95)', btnInk: '#2e1065' },
};
const SOCIAL = {
  instagram: ['Instagram', (v) => `https://instagram.com/${v.replace(/^@/, '')}`], tiktok: ['TikTok', (v) => `https://www.tiktok.com/@${v.replace(/^@/, '')}`],
  youtube: ['YouTube', (v) => (/^https?:/.test(v) ? v : `https://youtube.com/@${v.replace(/^@/, '')}`)], facebook: ['Facebook', (v) => (/^https?:/.test(v) ? v : `https://facebook.com/${v}`)],
  x: ['X', (v) => `https://x.com/${v.replace(/^@/, '')}`], whatsapp: ['WhatsApp', (v) => `https://wa.me/${v.replace(/\D/g, '').replace(/^0/, '62')}`],
  telegram: ['Telegram', (v) => `https://t.me/${v.replace(/^@/, '')}`], linkedin: ['LinkedIn', (v) => (/^https?:/.test(v) ? v : `https://linkedin.com/in/${v}`)],
  email: ['Email', (v) => `mailto:${v}`], website: ['Situs web', (v) => (/^https?:/.test(v) ? v : `https://${v}`)],
};
export function bioPage(p) {
  const t = THEMES[p.theme?.preset] || THEMES.samudra;
  const bg = p.theme?.bg || t.bg, accent = p.theme?.accent;
  const radius = p.theme?.button === 'square' ? '8px' : p.theme?.button === 'pill' ? '999px' : '16px';
  const initials = esc((p.title || '?').trim().split(/\s+/).map((w) => w[0]).slice(0, 2).join('').toUpperCase());
  const links = (p.links || []).map((l, i) => ({ ...l, i })).filter((l) => !l.hidden)
    .map((l) => `<a class="lk${l.highlight ? ' hl' : ''}" href="/p/${esc(p.handle)}/${l.i}" rel="noopener nofollow">${esc(l.label)}</a>`).join('');
  const socials = Object.entries(p.socials || {}).filter(([k, v]) => SOCIAL[k] && v)
    .map(([k, v]) => { let href; try { href = SOCIAL[k][1](v); } catch { return ''; } if (!/^(https?:|mailto:)/.test(href)) return ''; return `<a class="so" href="${esc(href)}" rel="noopener nofollow me">${esc(SOCIAL[k][0])}</a>`; }).join('');
  const html = `<!doctype html><html lang="id"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(p.title)}</title><meta name="description" content="${esc((p.bio || '').slice(0, 160))}"><meta property="og:title" content="${esc(p.title)}"><meta property="og:description" content="${esc((p.bio || '').slice(0, 160))}">
<link rel="icon" href="/favicon.svg"><style>*{box-sizing:border-box}body{margin:0;min-height:100vh;font-family:system-ui,-apple-system,"Segoe UI",Roboto,Arial,sans-serif;background:${bg};background-attachment:fixed;color:${t.ink};display:flex;justify-content:center;padding:40px 16px}
main{width:100%;max-width:560px;text-align:center}.av{width:104px;height:104px;border-radius:50%;object-fit:cover;border:4px solid rgba(255,255,255,.7);background:rgba(255,255,255,.2);display:inline-flex;align-items:center;justify-content:center;font-size:36px;font-weight:800}
h1{font-size:24px;margin:14px 0 6px}p.bio{margin:0 auto 22px;max-width:460px;opacity:.92;white-space:pre-line;line-height:1.55}
.lk{display:block;padding:16px 18px;margin:12px 0;border-radius:${radius};background:${t.btn};color:${accent || t.btnInk};font-weight:700;text-decoration:none;box-shadow:0 6px 18px rgba(0,0,0,.12);transition:transform .15s}
.lk:hover{transform:translateY(-2px)}.lk.hl{outline:3px solid ${accent || '#fde047'};outline-offset:2px}.so{display:inline-block;margin:6px;padding:8px 14px;border-radius:999px;border:1px solid currentColor;color:${t.ink};text-decoration:none;font-size:14px;opacity:.9}
footer{margin-top:28px;font-size:12px;opacity:.75}footer a{color:inherit}</style></head><body><main>
${p.avatar ? `<img class="av" src="${esc(p.avatar)}" alt="">` : `<div class="av">${initials}</div>`}
<h1>${esc(p.title)}</h1>${p.bio ? `<p class="bio">${esc(p.bio)}</p>` : ''}
${links || '<p>Belum ada tautan.</p>'}<div style="margin-top:16px">${socials}</div>
<footer>Dibuat dengan <a href="/">${APP_NAME}</a> · <a href="/laporkan?t=${encodeURIComponent('/p/' + p.handle)}">Laporkan</a></footer></main></body></html>`;
  return html;
}
