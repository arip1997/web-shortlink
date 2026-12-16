// Pemeriksaan keamanan alamat tujuan.
import net from 'node:net';
import { readJSON } from './store.js';

const SHORTENERS = ['bit.ly', 'bitly.com', 'tinyurl.com', 't.co', 'goo.gl', 'is.gd', 'ow.ly', 'buff.ly', 'cutt.ly', 's.id', 'rebrand.ly',
  'shorturl.at', 'rb.gy', 'tiny.cc', 'bl.ink', 't.ly', 'v.gd', 'shorte.st', 'adf.ly', 'ouo.io', 'ouo.press', 'linktr.ee/redirect', 'qrco.de',
  'short.io', 'lnk.bio', 'tr.ee', 'tiny.one', 'urlz.fr', 'clck.ru', 'u.to', 'x.gd', 'shrtco.de', 'gg.gg', 'linkin.bio', 'bitly.ws', 'cli.re'];
const BUILTIN_BLOCK = ['testsafebrowsing.appspot.com', 'malware.testing.google.test', 'phishing.example', 'eicar.org'];
const RISKY_TLDS = ['zip', 'mov', 'top', 'click', 'tk', 'ml', 'ga', 'cf', 'gq', 'work', 'rest', 'country', 'kim', 'loan', 'download', 'xin', 'cam', 'quest'];
const RISKY_EXT = /\.(apk|exe|scr|bat|cmd|msi|jar|vbs|ps1|dmg|pkg|xapk|apks)(?:$|[?#])/i;
const BRANDS = {
  paypal: ['paypal.com'], bca: ['bca.co.id', 'klikbca.com'], bri: ['bri.co.id'], bni: ['bni.co.id'], mandiri: ['bankmandiri.co.id'],
  bsi: ['bankbsi.co.id'], dana: ['dana.id'], ovo: ['ovo.id'], gopay: ['gopay.co.id', 'gojek.com'], shopee: ['shopee.co.id', 'shopee.com'],
  tokopedia: ['tokopedia.com'], google: ['google.com', 'google.co.id', 'youtube.com', 'goo.gle', 'gmail.com'], microsoft: ['microsoft.com', 'live.com', 'office.com', 'microsoftonline.com', 'sharepoint.com', 'outlook.com'],
  apple: ['apple.com', 'icloud.com'], facebook: ['facebook.com', 'fb.com', 'meta.com'], instagram: ['instagram.com'], whatsapp: ['whatsapp.com', 'wa.me'],
  telegram: ['telegram.org', 't.me'], netflix: ['netflix.com'], dapodik: ['kemdikbud.go.id', 'kemendikdasmen.go.id'], pajak: ['pajak.go.id'], bpjs: ['bpjs-kesehatan.go.id', 'bpjsketenagakerjaan.go.id'],
};
const LURE = /(login|log-in|signin|sign-in|verif|secure|account|akun|update|konfirmasi|confirm|unlock|suspend|blokir|hadiah|bonus|klaim|claim|reward|wallet|password|sandi|otp)/i;

function isPrivateIp(host) {
  const h = host.replace(/^\[|\]$/g, '');
  const v = net.isIP(h);
  if (v === 4) {
    const [a, b] = h.split('.').map(Number);
    return a === 10 || a === 127 || a === 0 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127) || a >= 224;
  }
  if (v === 6) { const x = h.toLowerCase(); return x === '::1' || x === '::' || x.startsWith('fc') || x.startsWith('fd') || x.startsWith('fe8') || x.startsWith('fe9') || x.startsWith('fea') || x.startsWith('feb') || x.startsWith('::ffff:'); }
  return false;
}
const hostMatches = (host, domain) => host === domain || host.endsWith('.' + domain);

let blockCache = { at: 0, list: [] };
async function adminBlocklist() {
  if (Date.now() - blockCache.at < 60_000) return blockCache.list;
  try { const d = await readJSON('config/blocklist.json'); blockCache = { at: Date.now(), list: Array.isArray(d?.domains) ? d.domains : [] }; }
  catch { blockCache = { at: Date.now(), list: blockCache.list }; }
  return blockCache.list;
}
export function resetBlocklistCache() { blockCache.at = 0; }

export function normalizeUrl(raw) {
  let s = String(raw ?? '').trim();
  if (!s) return { error: 'Alamat tujuan wajib diisi.' };
  if (s.length > 2048) return { error: 'Alamat terlalu panjang (maksimal 2048 karakter).' };
  if (/^[a-z][a-z0-9+.-]*:/i.test(s) && !/^https?:\/\//i.test(s)) {
    if (!/^[a-z0-9.-]+:\d+/i.test(s)) return { error: 'Hanya alamat web http:// atau https:// yang diizinkan.' };
  }
  if (!/^https?:\/\//i.test(s)) s = 'https://' + s.replace(/^\/+/, '');
  let u; try { u = new URL(s); } catch { return { error: 'Alamat web tidak valid. Contoh: https://contoh.sch.id/halaman' }; }
  if (!['http:', 'https:'].includes(u.protocol)) return { error: 'Hanya alamat web http:// atau https:// yang diizinkan.' };
  if (!u.hostname || (!u.hostname.includes('.') && !net.isIP(u.hostname.replace(/^\[|\]$/g, '')))) return { error: 'Nama domain tidak valid.' };
  return { url: u.toString(), u };
}

// Hasil: { ok, url, level: 'aman'|'waspada', reasons:[] } atau { ok:false, error }
export async function checkDestination(raw, { selfHosts = [] } = {}) {
  const n = normalizeUrl(raw);
  if (n.error) return { ok: false, error: n.error };
  const u = n.u; const host = u.hostname.toLowerCase().replace(/\.$/, '');
  const reasons = [];
  if (u.username || u.password) return { ok: false, error: 'Alamat yang memuat nama pengguna atau tanda @ sebelum domain sering dipakai untuk menipu, jadi tidak diizinkan.' };
  if (host === 'localhost' || host.endsWith('.localhost') || host.endsWith('.local') || host.endsWith('.internal') || isPrivateIp(host)) return { ok: false, error: 'Alamat jaringan lokal atau privat tidak bisa dipendekkan.' };
  if (selfHosts.some((h) => h && hostMatches(host, h.toLowerCase()))) return { ok: false, error: 'Tautan tidak boleh mengarah ke layanan ini sendiri.' };
  const full = host + u.pathname;
  if (SHORTENERS.some((d) => d.includes('/') ? full.startsWith(d) : hostMatches(host, d))) return { ok: false, error: 'Tautan pendek dari layanan lain menyembunyikan tujuan aslinya. Tempel alamat tujuan aslinya.' };
  const blocked = [...BUILTIN_BLOCK, ...(await adminBlocklist())];
  if (blocked.some((d) => hostMatches(host, String(d).toLowerCase()))) return { ok: false, error: 'Domain tujuan masuk daftar blokir karena dilaporkan berbahaya.' };
  const sb = await safeBrowsing(u.toString());
  if (sb) return { ok: false, error: 'Alamat ini terdeteksi berbahaya (phishing/malware) oleh Google Safe Browsing.' };

  if (net.isIP(host.replace(/^\[|\]$/g, ''))) reasons.push('Tujuan memakai alamat IP, bukan nama domain.');
  if (host.split('.').some((l) => l.startsWith('xn--'))) reasons.push('Nama domain memakai huruf khusus yang bisa meniru domain lain.');
  const tld = host.split('.').pop();
  if (RISKY_TLDS.includes(tld)) reasons.push(`Akhiran domain .${tld} sering dipakai untuk penipuan.`);
  if (RISKY_EXT.test(u.pathname)) reasons.push('Tautan langsung mengunduh file aplikasi (misalnya .apk atau .exe).');
  if (u.protocol === 'http:') reasons.push('Tujuan tidak memakai HTTPS (koneksi tidak terenkripsi).');
  for (const [brand, domains] of Object.entries(BRANDS)) {
    const re = new RegExp(`(^|[^a-z])${brand}([^a-z]|$)`, 'i');
    if (re.test(host) && !domains.some((d) => hostMatches(host, d)) && LURE.test(host + u.pathname)) {
      reasons.push(`Domain memakai nama "${brand}" tetapi bukan situs resminya.`); break;
    }
  }
  if (host.split('.').length > 5) reasons.push('Nama domain memiliki terlalu banyak subdomain.');
  return { ok: true, url: u.toString(), host, level: reasons.length ? 'waspada' : 'aman', reasons };
}

async function safeBrowsing(url) {
  const key = process.env.SAFE_BROWSING_KEY; if (!key) return false;
  try {
    const r = await fetch(`https://safebrowsing.googleapis.com/v4/threatMatches:find?key=${encodeURIComponent(key)}`, {
      method: 'POST', headers: { 'content-type': 'application/json' }, signal: AbortSignal.timeout(2500),
      body: JSON.stringify({ client: { clientId: 'ringkas', clientVersion: '1.0' }, threatInfo: {
        threatTypes: ['MALWARE', 'SOCIAL_ENGINEERING', 'UNWANTED_SOFTWARE', 'POTENTIALLY_HARMFUL_APPLICATION'],
        platformTypes: ['ANY_PLATFORM'], threatEntryTypes: ['URL'], threatEntries: [{ url }] } }),
    });
    if (!r.ok) return false; const d = await r.json(); return !!(d.matches && d.matches.length);
  } catch { return false; }
}

// Cek apakah tujuan bisa dibuka (tanpa mengikuti ke jaringan privat).
export async function probeDestination(url) {
  let cur = url; const hops = [];
  for (let i = 0; i < 5; i++) {
    const n = normalizeUrl(cur); if (n.error) return { ok: false, error: n.error, hops };
    if (isPrivateIp(n.u.hostname) || n.u.hostname === 'localhost') return { ok: false, error: 'Dialihkan ke jaringan privat.', hops };
    let r;
    try { r = await fetch(n.u, { method: 'GET', redirect: 'manual', signal: AbortSignal.timeout(6000), headers: { 'user-agent': 'RingkasLinkChecker/1.0' } }); }
    catch (e) { return { ok: false, error: 'Situs tujuan tidak merespons.', hops }; }
    hops.push({ url: n.u.toString(), status: r.status });
    try { r.body?.cancel(); } catch {}
    if (r.status >= 300 && r.status < 400 && r.headers.get('location')) { cur = new URL(r.headers.get('location'), n.u).toString(); continue; }
    return { ok: r.status < 400, status: r.status, final: n.u.toString(), hops };
  }
  return { ok: false, error: 'Terlalu banyak pengalihan.', hops };
}
