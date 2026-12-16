import { readJSON, putJSON, update } from './store.js';
import { hmac, safeEqual, parseCookies, setCookie, sha256, randId, hashPassword, verifyPassword, bad, rateLimit, clientIp } from './util.js';

const COOKIE = 'rk_s';
const DAYS = 30;
const userCache = new Map();

export async function getUserById(id, { fresh = false } = {}) {
  const c = userCache.get(id);
  if (!fresh && c && Date.now() - c.at < 10_000) return c.user;
  const u = await readJSON(`users/${id}.json`, { fresh });
  userCache.set(id, { at: Date.now(), user: u });
  return u;
}
export function cacheUser(u) { userCache.set(u.id, { at: Date.now(), user: u }); }

export function makeToken(user) {
  const exp = Date.now() + DAYS * 86400e3;
  const body = `${user.id}.${exp}.${user.sv || 0}`;
  return `${body}.${hmac(body)}`;
}
export function issueSession(res, req, user) {
  setCookie(res, req, COOKIE, makeToken(user), { maxAge: DAYS * 86400 });
}
export function clearSession(res, req) { setCookie(res, req, COOKIE, '', { maxAge: 0 }); }

export async function currentUser(req) {
  // Kunci API
  const auth = String(req.headers.authorization || '');
  if (auth.startsWith('Bearer ')) {
    const key = auth.slice(7).trim();
    if (!/^rk_[A-Za-z0-9]{20,60}$/.test(key)) return null;
    const ref = await readJSON(`apikeys/${sha256(key)}.json`);
    if (!ref) return null;
    const u = await getUserById(ref.userId);
    if (!u || u.disabled || !(u.apiKeys || []).some((k) => k.id === ref.keyId)) return null;
    return { ...u, viaApiKey: ref.keyId };
  }
  const tok = parseCookies(req)[COOKIE];
  if (!tok) return null;
  const parts = tok.split('.');
  if (parts.length !== 4) return null;
  const [id, exp, sv, sig] = parts;
  if (!safeEqual(sig, hmac(`${id}.${exp}.${sv}`))) return null;
  if (Number(exp) < Date.now()) return null;
  const u = await getUserById(id);
  if (!u || u.disabled || String(u.sv || 0) !== sv) return null;
  return u;
}

export function publicUser(u) {
  if (!u) return null;
  return { id: u.id, email: u.email, name: u.name, role: u.role || 'user', createdAt: u.createdAt, plan: 'Gratis',
    apiKeys: (u.apiKeys || []).map(({ id, name, createdAt, prefix }) => ({ id, name, createdAt, prefix })), prefs: u.prefs || {} };
}

const emailOk = (e) => /^[^\s@]{1,64}@[^\s@]{1,190}\.[^\s@]{2,}$/.test(e);
export async function register(req, { email, password, name, adminCode }) {
  email = String(email || '').trim().toLowerCase();
  if (!emailOk(email)) bad('Alamat email tidak valid.');
  if (String(password || '').length < 8) bad('Kata sandi minimal 8 karakter.');
  if (String(password).length > 200) bad('Kata sandi terlalu panjang.');
  if (!rateLimit('reg:' + clientIp(req), 8, 3600e3)) bad('Terlalu banyak pendaftaran dari jaringan ini. Coba lagi nanti.', 429);
  const id = 'u' + randId(14);
  const ekey = `emails/${sha256(email)}.json`;
  try { await putJSON(ekey, { id }, { create: true }); }
  catch (e) { if (e.code === 'CONFLICT') bad('Email ini sudah terdaftar. Silakan masuk.'); throw e; }
  const setup = process.env.ADMIN_SETUP_CODE;
  const role = setup && adminCode && safeEqual(String(adminCode).trim(), setup) ? 'admin' : 'user';
  const user = { id, email, name: String(name || email.split('@')[0]).trim().slice(0, 60), passHash: hashPassword(password), role, createdAt: Date.now(), sv: 0, apiKeys: [], prefs: {} };
  await putJSON(`users/${id}.json`, user, { create: true });
  await update('idx/users.json', (d) => { d.users.push({ id, email, createdAt: user.createdAt }); return d; }, { init: () => ({ users: [] }) });
  cacheUser(user);
  return user;
}

export async function login(req, { email, password }) {
  email = String(email || '').trim().toLowerCase();
  const ip = clientIp(req);
  if (!rateLimit('login:' + ip, 20, 900e3) || !rateLimit('login:' + email, 10, 900e3)) bad('Terlalu banyak percobaan masuk. Tunggu 15 menit lalu coba lagi.', 429);
  const ref = await readJSON(`emails/${sha256(email)}.json`, { fresh: true });
  const u = ref && (await getUserById(ref.id, { fresh: true }));
  if (!u || !verifyPassword(password, u.passHash)) bad('Email atau kata sandi salah.', 401);
  if (u.disabled) bad('Akun ini dinonaktifkan oleh admin.', 403);
  return u;
}

export async function claimAdmin(user, code) {
  const setup = process.env.ADMIN_SETUP_CODE;
  if (!setup || !code || !safeEqual(String(code).trim(), setup)) bad('Kode admin salah.', 403);
  const u = await update(`users/${user.id}.json`, (d) => { d.role = 'admin'; return d; });
  cacheUser(u); return u;
}

export async function changePassword(user, { current, next }) {
  const u = await getUserById(user.id, { fresh: true });
  if (!verifyPassword(current, u.passHash)) bad('Kata sandi saat ini salah.', 401);
  if (String(next || '').length < 8) bad('Kata sandi baru minimal 8 karakter.');
  const nu = await update(`users/${user.id}.json`, (d) => { d.passHash = hashPassword(next); d.sv = (d.sv || 0) + 1; return d; });
  cacheUser(nu); return nu;
}

export async function createApiKey(user, name) {
  if ((user.apiKeys || []).length >= 10) bad('Maksimal 10 kunci API.');
  const key = 'rk_' + randId(32);
  const keyId = randId(8);
  await putJSON(`apikeys/${sha256(key)}.json`, { userId: user.id, keyId }, { create: true });
  const nu = await update(`users/${user.id}.json`, (d) => { d.apiKeys ||= []; d.apiKeys.push({ id: keyId, name: String(name || 'Kunci API').slice(0, 40), createdAt: Date.now(), prefix: key.slice(0, 7), hash: sha256(key) }); return d; });
  cacheUser(nu);
  return { key, id: keyId };
}
export async function revokeApiKey(user, keyId) {
  const { del } = await import('./store.js');
  let hash;
  const nu = await update(`users/${user.id}.json`, (d) => { const k = (d.apiKeys || []).find((x) => x.id === keyId); if (!k) return undefined; hash = k.hash; d.apiKeys = d.apiKeys.filter((x) => x.id !== keyId); return d; });
  if (hash) await del(`apikeys/${hash}.json`);
  cacheUser(nu);
}
