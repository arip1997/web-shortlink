import crypto from 'node:crypto';

export const APP_NAME = 'Ringkas';
export const TZ_OFFSET_H = Number(process.env.TZ_OFFSET_HOURS || 7); // WIB

let devSecretWarned = false;
export function secret() {
  const s = process.env.SESSION_SECRET;
  if (s && s.length >= 16) return s;
  // Di server produksi, jangan pernah memakai kunci pengembangan yang tertulis di kode.
  const t = process.env.BLOB_READ_WRITE_TOKEN;
  if (process.env.VERCEL && t) return crypto.createHash('sha256').update('ringkas-session:' + t).digest('hex');
  if (!devSecretWarned) { devSecretWarned = true; console.warn('SESSION_SECRET belum diatur, memakai kunci pengembangan.'); }
  return 'dev-secret-only-for-local-testing-0000';
}

export const sha256 = (s) => crypto.createHash('sha256').update(String(s)).digest('hex');
export const hmac = (s) => crypto.createHmac('sha256', secret()).update(String(s)).digest('base64url');
export const randId = (n = 12) => crypto.randomBytes(n).toString('base64url').replace(/[-_]/g, '').slice(0, n);
export function safeEqual(a, b) {
  const x = Buffer.from(String(a)), y = Buffer.from(String(b));
  return x.length === y.length && crypto.timingSafeEqual(x, y);
}

// Kata sandi: scrypt
export function hashPassword(pw) {
  const salt = crypto.randomBytes(16).toString('base64url');
  const h = crypto.scryptSync(String(pw), salt, 32, { N: 16384, r: 8, p: 1 }).toString('base64url');
  return `s1$${salt}$${h}`;
}
export function verifyPassword(pw, stored) {
  if (!stored || typeof stored !== 'string') return false;
  const [v, salt, h] = stored.split('$');
  if (v !== 's1' || !salt || !h) return false;
  const c = crypto.scryptSync(String(pw), salt, 32, { N: 16384, r: 8, p: 1 }).toString('base64url');
  return safeEqual(c, h);
}

// Slug pendek acak, tanpa huruf yang mirip (0/O, 1/l/I)
const ALPH = 'abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export function randomSlug(len = 6) {
  const b = crypto.randomBytes(len); let s = '';
  for (let i = 0; i < len; i++) s += ALPH[b[i] % ALPH.length];
  return s;
}
export const RESERVED = new Set(('api app p admin masuk daftar keluar login register logout fitur harga faq bantuan tentang kontak ' +
  'keamanan laporkan privasi ketentuan kebijakan pengembang dokumentasi docs static assets js css img vendor favicon robots sitemap ' +
  'manifest sw index qr pratinjau preview tautan link links pages halaman analitik analytics settings pengaturan dashboard dasbor ' +
  'go r s u www mail status health cara-kerja solusi blog bookmarklet offline 404 500').split(' '));
export const SLUG_RE = /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,48}[A-Za-z0-9])?$/;
export function checkSlug(s) {
  if (!s) return 'Akhiran tautan wajib diisi.';
  if (!SLUG_RE.test(s)) return 'Akhiran hanya boleh huruf, angka dan tanda hubung (-), 1 sampai 50 karakter, tidak diawali/diakhiri tanda hubung.';
  if (RESERVED.has(s.toLowerCase())) return 'Akhiran itu dipakai oleh sistem. Pilih kata lain.';
  return null;
}
export const slugKey = (s) => String(s).toLowerCase();

export function dayKey(ts = Date.now()) {
  const d = new Date(ts + TZ_OFFSET_H * 3600e3); return d.toISOString().slice(0, 10);
}
export function hourOf(ts = Date.now()) { return new Date(ts + TZ_OFFSET_H * 3600e3).getUTCHours(); }

// ---------- HTTP helpers ----------
export async function readBody(req, limit = 1_200_000) {
  if (req.body !== undefined && req.body !== null && typeof req.body === 'object' && !Buffer.isBuffer(req.body)) return req.body;
  let raw = '';
  if (typeof req.body === 'string') raw = req.body;
  else if (Buffer.isBuffer(req.body)) raw = req.body.toString('utf8');
  else {
    raw = await new Promise((resolve, reject) => {
      let data = ''; let size = 0;
      req.on('data', (c) => { size += c.length; if (size > limit) { reject(Object.assign(new Error('Data terlalu besar.'), { status: 413 })); req.destroy(); } else data += c; });
      req.on('end', () => resolve(data)); req.on('error', reject);
    });
  }
  if (raw.length > limit) throw Object.assign(new Error('Data terlalu besar.'), { status: 413 });
  const ct = String(req.headers['content-type'] || '');
  if (ct.includes('application/x-www-form-urlencoded')) return Object.fromEntries(new URLSearchParams(raw));
  if (!raw) return {};
  try { return JSON.parse(raw); } catch { throw Object.assign(new Error('Format data tidak valid.'), { status: 400 }); }
}

// Cookie atau alamat yang rusak (misalnya "%" tanpa kode) dipakai apa adanya, bukan membuat galat 500.
export const safeDecode = (s) => { try { return decodeURIComponent(s); } catch { return s; } };

export function parseCookies(req) {
  const out = {}; const h = req.headers.cookie || '';
  for (const part of h.split(';')) { const i = part.indexOf('='); if (i > 0) out[part.slice(0, i).trim()] = safeDecode(part.slice(i + 1).trim()); }
  return out;
}
export function isSecure(req) {
  return String(req.headers['x-forwarded-proto'] || '').includes('https') || !!process.env.VERCEL;
}
export function setCookie(res, req, name, value, { maxAge, path = '/', httpOnly = true } = {}) {
  const parts = [`${name}=${encodeURIComponent(value)}`, `Path=${path}`, 'SameSite=Lax'];
  if (httpOnly) parts.push('HttpOnly');
  if (isSecure(req)) parts.push('Secure');
  if (maxAge !== undefined) parts.push(`Max-Age=${maxAge}`);
  const prev = res.getHeader('Set-Cookie');
  res.setHeader('Set-Cookie', [].concat(prev || [], parts.join('; ')));
}

export function send(res, status, body, headers = {}) {
  res.statusCode = status;
  for (const [k, v] of Object.entries(headers)) res.setHeader(k, v);
  if (body === undefined || body === null) return res.end();
  if (typeof body === 'string' || Buffer.isBuffer(body)) return res.end(body);
  if (!res.getHeader('Content-Type')) res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.end(JSON.stringify(body));
}
export const json = (res, status, obj) => send(res, status, obj, { 'Cache-Control': 'no-store' });
export class HttpError extends Error { constructor(status, msg, extra) { super(msg); this.status = status; this.extra = extra; } }
export const bad = (msg, status = 400, extra) => { throw new HttpError(status, msg, extra); };

export function clientIp(req) {
  const f = String(req.headers['x-forwarded-for'] || req.headers['x-real-ip'] || req.socket?.remoteAddress || '');
  return f.split(',')[0].trim() || '0.0.0.0';
}
export function originOf(req) {
  const host = req.headers['x-forwarded-host'] || req.headers.host || 'localhost';
  const proto = String(req.headers['x-forwarded-proto'] || (process.env.VERCEL ? 'https' : 'http')).split(',')[0];
  return `${proto}://${host}`;
}

// Pembatas laju sederhana di memori (per instans)
const buckets = new Map();
export function rateLimit(key, max, windowMs) {
  const now = Date.now();
  let b = buckets.get(key);
  if (!b || now > b.reset) { b = { n: 0, reset: now + windowMs }; buckets.set(key, b); }
  b.n++;
  if (buckets.size > 20000) for (const [k, v] of buckets) if (now > v.reset) buckets.delete(k);
  return b.n <= max;
}

export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const clamp = (s, n) => String(s ?? '').slice(0, n);
