import { readJSON, putJSON, update, del, listAll, getJSON } from './store.js';
import { checkDestination } from './safety.js';
import { randomSlug, checkSlug, slugKey, bad, hashPassword, clamp, randId, sha256 } from './util.js';
import { removeLinkStats, renameLinkStats } from './analytics.js';

const linkCache = new Map();
export async function getLink(key, { fresh = false } = {}) {
  key = slugKey(key);
  const c = linkCache.get(key);
  if (!fresh && c && Date.now() - c.at < 20_000) return c.link;
  const l = await readJSON(`links/${key}.json`, { fresh });
  linkCache.set(key, { at: Date.now(), link: l });
  if (linkCache.size > 5000) linkCache.clear();
  return l;
}
const remember = (l) => linkCache.set(l.key, { at: Date.now(), link: l });
const forget = (k) => linkCache.delete(k);

export function applyUtm(url, utm) {
  if (!utm) return url;
  const u = new URL(url);
  for (const k of ['source', 'medium', 'campaign', 'term', 'content']) if (utm[k]) u.searchParams.set('utm_' + k, String(utm[k]));
  return u.toString();
}
export function summary(l) {
  if (!l) return null;
  const { passHash, qr, ...rest } = l;
  return { ...rest, hasPassword: !!passHash, qr: qr ? { ...qr, logo: qr.logo ? true : undefined } : undefined };
}
export function forOwner(l) { const { passHash, ...rest } = l; return { ...rest, hasPassword: !!passHash }; }

function cleanTags(t) {
  const arr = Array.isArray(t) ? t : String(t || '').split(',');
  return [...new Set(arr.map((x) => String(x).trim().toLowerCase().replace(/\s+/g, '-').slice(0, 30)).filter(Boolean))].slice(0, 10);
}
function cleanUtm(u) {
  if (!u || typeof u !== 'object') return null;
  const o = {}; for (const k of ['source', 'medium', 'campaign', 'term', 'content']) if (u[k]) o[k] = clamp(String(u[k]).trim(), 100);
  return Object.keys(o).length ? o : null;
}
function cleanQr(q) {
  if (!q || typeof q !== 'object') return undefined;
  const o = {};
  for (const k of ['fg', 'bg', 'fg2', 'eye']) if (/^#[0-9a-f]{6}$/i.test(q[k] || '')) o[k] = q[k];
  for (const k of ['dots', 'corners', 'frame', 'ec', 'grad']) if (typeof q[k] === 'string') o[k] = q[k].slice(0, 20);
  if (typeof q.frameText === 'string') o.frameText = q.frameText.slice(0, 30);
  if (typeof q.logo === 'string' && /^data:image\/(png|jpeg|webp|svg\+xml);base64,/.test(q.logo) && q.logo.length < 120_000) o.logo = q.logo;
  if (typeof q.logoSize === 'number') o.logoSize = Math.max(0.1, Math.min(0.3, q.logoSize));
  return o;
}

async function cleanRoutes(r, ctx) {
  if (!r || typeof r !== 'object') return null;
  const out = {};
  for (const k of ['ios', 'android', 'desktop']) {
    if (r[k]) { const c = await checkDestination(r[k], ctx); if (!c.ok) bad(`Rute ${k}: ${c.error}`); out[k] = c.url; }
  }
  if (Array.isArray(r.geo)) {
    out.geo = [];
    for (const g of r.geo.slice(0, 20)) {
      if (!g || !/^[A-Za-z]{2}$/.test(g.c || '') || !g.url) continue;
      const c = await checkDestination(g.url, ctx); if (!c.ok) bad(`Rute negara ${g.c}: ${c.error}`);
      out.geo.push({ c: g.c.toUpperCase(), url: c.url });
    }
    if (!out.geo.length) delete out.geo;
  }
  return Object.keys(out).length ? out : null;
}

function parseTime(v) {
  if (v === null || v === '' || v === undefined) return null;
  const t = typeof v === 'number' ? v : Date.parse(v);
  if (!Number.isFinite(t)) bad('Tanggal kedaluwarsa tidak valid.');
  return t;
}

async function idxUpdate(owner, fn) {
  if (!owner || owner === 'anon') return;
  await update(`idx/${owner}.json`, fn, { init: () => ({ links: {}, pages: [] }) });
}
export async function ownerIndex(owner) { return (await readJSON(`idx/${owner}.json`, { fresh: true })) || { links: {}, pages: [] }; }

export async function createLink(user, input, ctx, { batch = false } = {}) {
  const owner = user ? user.id : 'anon';
  const dest = await checkDestination(input.url, ctx);
  if (!dest.ok) bad(dest.error);
  if (user && !batch) { const idx = await ownerIndex(owner); if (Object.keys(idx.links).length >= 5000) bad('Batas 5.000 tautan per akun tercapai.'); }
  const now = Date.now();
  const base = {
    url: dest.url, owner, title: clamp(input.title, 140).trim(), notes: clamp(input.notes, 500), tags: cleanTags(input.tags),
    campaign: clamp(input.campaign, 60).trim() || null, utm: cleanUtm(input.utm), createdAt: now, updatedAt: now,
    expiresAt: user ? parseTime(input.expiresAt) : now + 30 * 86400e3, expiredUrl: null, maxClicks: user && input.maxClicks ? Math.max(1, Math.min(1e7, parseInt(input.maxClicks, 10) || 0)) || null : null,
    used: 0, passHash: user && input.password ? hashPassword(String(input.password).slice(0, 100)) : null,
    preview: !!input.preview || dest.level === 'waspada', level: dest.level, reasons: dest.reasons, disabled: null, archived: false,
    routes: user ? await cleanRoutes(input.routes, ctx) : null, qr: cleanQr(input.qr), favorite: false, anon: !user,
  };
  if (user && input.expiredUrl) { const c = await checkDestination(input.expiredUrl, ctx); if (!c.ok) bad('Tujuan setelah kedaluwarsa: ' + c.error); base.expiredUrl = c.url; }
  let slug = String(input.slug || '').trim();
  if (slug) {
    if (!user) bad('Masuk dulu untuk memakai akhiran khusus.');
    const err = checkSlug(slug); if (err) bad(err);
    const link = { ...base, slug, key: slugKey(slug) };
    try { await putJSON(`links/${link.key}.json`, link, { create: true }); }
    catch (e) { if (e.code === 'CONFLICT') bad(`Akhiran "${slug}" sudah dipakai. Coba yang lain.`, 409); throw e; }
    remember(link); if (!batch) await idxUpdate(owner, (d) => { d.links[link.key] = summary(link); return d; });
    return link;
  }
  for (let i = 0; i < 8; i++) {
    slug = randomSlug(i < 4 ? 6 : 7);
    const link = { ...base, slug, key: slugKey(slug) };
    try { await putJSON(`links/${link.key}.json`, link, { create: true }); }
    catch (e) { if (e.code === 'CONFLICT') continue; throw e; }
    remember(link); if (!batch) await idxUpdate(owner, (d) => { d.links[link.key] = summary(link); return d; });
    return link;
  }
  bad('Gagal membuat akhiran unik, coba lagi.', 500);
}

// Buat banyak tautan: 6 sekaligus, dan daftar pemilik ditulis sekali per 24 tautan. Satu per satu memakan puluhan detik
// pada 100 alamat dan melewati batas waktu server, sehingga sebagian tautan jadi tanpa muncul di daftar.
export async function createMany(user, inputs, ctx) {
  const out = new Array(inputs.length);
  let sisa = 5000 - Object.keys((await ownerIndex(user.id)).links).length;
  for (let a = 0; a < inputs.length; a += 24) {
    const potong = inputs.slice(a, a + 24); let next = 0;
    const kerja = async () => {
      while (next < potong.length) {
        const i = next++;
        if (sisa <= 0) { out[a + i] = { error: 'Batas 5.000 tautan per akun tercapai.' }; continue; }
        sisa--;
        try { out[a + i] = { link: await createLink(user, potong[i], ctx, { batch: true }) }; }
        catch (e) { sisa++; out[a + i] = { error: e.status ? e.message : 'Gagal dibuat. Coba lagi.' }; if (!e.status) console.error(e); }
      }
    };
    await Promise.all(Array.from({ length: Math.min(6, potong.length) }, kerja));
    const jadi = out.slice(a, a + 24).filter((x) => x?.link);
    if (jadi.length) await idxUpdate(user.id, (d) => { for (const { link } of jadi) d.links[link.key] = summary(link); return d; });
  }
  return out;
}

export async function editLink(user, key, input, ctx) {
  key = slugKey(key);
  const cur = await getLink(key, { fresh: true });
  if (!cur || (cur.owner !== user.id && user.role !== 'admin')) bad('Tautan tidak ditemukan.', 404);
  const patch = {};
  if (input.url !== undefined && input.url !== cur.url) { const d = await checkDestination(input.url, ctx); if (!d.ok) bad(d.error); patch.url = d.url; patch.level = d.level; patch.reasons = d.reasons; if (d.level === 'waspada') patch.preview = true; }
  if (input.title !== undefined) patch.title = clamp(input.title, 140).trim();
  if (input.notes !== undefined) patch.notes = clamp(input.notes, 500);
  if (input.tags !== undefined) patch.tags = cleanTags(input.tags);
  if (input.campaign !== undefined) patch.campaign = clamp(input.campaign, 60).trim() || null;
  if (input.utm !== undefined) patch.utm = cleanUtm(input.utm);
  if (input.expiresAt !== undefined) patch.expiresAt = parseTime(input.expiresAt);
  if (input.expiredUrl !== undefined) { if (input.expiredUrl) { const c = await checkDestination(input.expiredUrl, ctx); if (!c.ok) bad('Tujuan setelah kedaluwarsa: ' + c.error); patch.expiredUrl = c.url; } else patch.expiredUrl = null; }
  if (input.maxClicks !== undefined) patch.maxClicks = input.maxClicks ? Math.max(1, parseInt(input.maxClicks, 10) || 1) : null;
  if (input.resetUsed) patch.used = 0;
  if (input.password !== undefined) patch.passHash = input.password ? hashPassword(String(input.password).slice(0, 100)) : null;
  if (input.preview !== undefined) patch.preview = !!input.preview || (patch.level || cur.level) === 'waspada';
  if (input.archived !== undefined) patch.archived = !!input.archived;
  if (input.favorite !== undefined) patch.favorite = !!input.favorite;
  if (input.routes !== undefined) patch.routes = await cleanRoutes(input.routes, ctx);
  if (input.qr !== undefined) patch.qr = cleanQr(input.qr);
  if (user.role === 'admin' && input.disabled !== undefined) patch.disabled = input.disabled ? { reason: clamp(input.disabled.reason || input.disabled, 200), at: Date.now() } : null;

  let target = cur;
  const newSlug = input.slug !== undefined ? String(input.slug).trim() : null;
  if (newSlug && slugKey(newSlug) !== key) {
    const err = checkSlug(newSlug); if (err) bad(err);
    const moved = { ...cur, ...patch, slug: newSlug, key: slugKey(newSlug), updatedAt: Date.now() };
    try { await putJSON(`links/${moved.key}.json`, moved, { create: true }); }
    catch (e) { if (e.code === 'CONFLICT') bad(`Akhiran "${newSlug}" sudah dipakai.`, 409); throw e; }
    await del(`links/${key}.json`); forget(key); remember(moved);
    await idxUpdate(cur.owner, (d) => { delete d.links[key]; d.links[moved.key] = summary(moved); return d; });
    await renameLinkStats(cur.owner, key, moved.key);
    return moved;
  }
  if (newSlug && newSlug !== cur.slug) patch.slug = newSlug; // ubah huruf besar/kecil saja
  const next = await update(`links/${key}.json`, (d) => ({ ...d, ...patch, updatedAt: Date.now() }));
  remember(next);
  await idxUpdate(cur.owner, (d) => { d.links[key] = summary(next); return d; });
  return next;
}

export async function deleteLink(user, key) {
  key = slugKey(key);
  const cur = await getLink(key, { fresh: true });
  if (!cur || (cur.owner !== user.id && user.role !== 'admin')) bad('Tautan tidak ditemukan.', 404);
  await del(`links/${key}.json`); forget(key);
  await idxUpdate(cur.owner, (d) => { delete d.links[key]; return d; });
  await removeLinkStats(cur.owner, key);
}

export async function bumpUsed(key) {
  const n = await update(`links/${key}.json`, (d) => { d.used = (d.used || 0) + 1; return d; }).catch(() => null);
  if (n) remember(n);
  return n;
}

// ---------- Halaman bio ----------
const HANDLE_RE = /^[a-z0-9](?:[a-z0-9._-]{1,28}[a-z0-9])$/;
export async function getPage(handle) { return readJSON(`pages/${String(handle).toLowerCase()}.json`); }
async function cleanPage(input, ctx) {
  const out = {
    title: clamp(input.title, 80).trim() || 'Halaman saya', bio: clamp(input.bio, 400),
    theme: { preset: clamp(input.theme?.preset || 'samudra', 20), bg: /^#[0-9a-f]{6}$/i.test(input.theme?.bg || '') ? input.theme.bg : null, accent: /^#[0-9a-f]{6}$/i.test(input.theme?.accent || '') ? input.theme.accent : null, button: clamp(input.theme?.button || 'rounded', 10) },
    avatar: typeof input.avatar === 'string' && /^data:image\/(png|jpeg|webp);base64,/.test(input.avatar) && input.avatar.length < 200_000 ? input.avatar : null,
    links: [], socials: {},
  };
  for (const l of (Array.isArray(input.links) ? input.links : []).slice(0, 40)) {
    if (!l || !l.url) continue;
    const c = await checkDestination(l.url, ctx);
    if (!c.ok) bad(`Tombol "${clamp(l.label, 40)}": ${c.error}`);
    out.links.push({ label: clamp(l.label, 80).trim() || c.host, url: c.url, hidden: !!l.hidden, highlight: !!l.highlight });
  }
  const S = input.socials || {};
  for (const k of ['instagram', 'tiktok', 'youtube', 'facebook', 'x', 'whatsapp', 'telegram', 'email', 'website', 'linkedin']) if (S[k]) out.socials[k] = clamp(String(S[k]).trim(), 200);
  return out;
}
export async function savePage(user, handle, input, ctx, { create = false } = {}) {
  handle = String(handle || '').trim().toLowerCase();
  if (!HANDLE_RE.test(handle)) bad('Nama halaman 3 sampai 30 karakter: huruf kecil, angka, titik, garis bawah atau tanda hubung.');
  const data = await cleanPage(input, ctx);
  if (create) {
    const idx = await ownerIndex(user.id); if ((idx.pages || []).length >= 20) bad('Maksimal 20 halaman per akun.');
    const page = { handle, owner: user.id, ...data, createdAt: Date.now(), updatedAt: Date.now(), disabled: null };
    try { await putJSON(`pages/${handle}.json`, page, { create: true }); }
    catch (e) { if (e.code === 'CONFLICT') bad(`Nama halaman "${handle}" sudah dipakai.`, 409); throw e; }
    await idxUpdate(user.id, (d) => { d.pages = [...new Set([...(d.pages || []), handle])]; return d; });
    return page;
  }
  const cur = await readJSON(`pages/${handle}.json`, { fresh: true });
  if (!cur || (cur.owner !== user.id && user.role !== 'admin')) bad('Halaman tidak ditemukan.', 404);
  return update(`pages/${handle}.json`, (d) => ({ ...d, ...data, updatedAt: Date.now() }));
}
export async function deletePage(user, handle) {
  handle = String(handle).toLowerCase();
  const cur = await readJSON(`pages/${handle}.json`, { fresh: true });
  if (!cur || (cur.owner !== user.id && user.role !== 'admin')) bad('Halaman tidak ditemukan.', 404);
  await del(`pages/${handle}.json`);
  await idxUpdate(cur.owner, (d) => { d.pages = (d.pages || []).filter((h) => h !== handle); return d; });
}
export async function listPages(owner) {
  const idx = await ownerIndex(owner);
  const pages = await Promise.all((idx.pages || []).map((h) => readJSON(`pages/${h}.json`, { fresh: true })));
  return pages.filter(Boolean);
}

// ---------- Laporan penyalahgunaan ----------
export async function fileReport({ target, reason, details, contact }, ip) {
  const t = String(target || '').trim();
  if (!t) bad('Isi tautan yang ingin dilaporkan.');
  const reasons = ['phishing', 'malware', 'penipuan', 'spam', 'konten-ilegal', 'lainnya'];
  const r = reasons.includes(reason) ? reason : 'lainnya';
  const id = `${Date.now()}-${randId(6)}`;
  await putJSON(`reports/${id}.json`, { id, target: clamp(t, 300), reason: r, details: clamp(details, 1000), contact: clamp(contact, 120), at: Date.now(), ip: sha256(ip).slice(0, 16), status: 'baru' }, { create: true });
  return id;
}
export async function listReports() {
  const items = (await listAll('reports/', 500)).slice(-200);
  const out = await Promise.all(items.map((i) => readJSON(i.pathname, { fresh: true })));
  return out.filter(Boolean).sort((a, b) => b.at - a.at);
}
export async function setReport(id, status) {
  if (!/^[0-9]+-[A-Za-z0-9]+$/.test(id)) bad('Laporan tidak valid.');
  return update(`reports/${id}.json`, (d) => { d.status = status; d.doneAt = Date.now(); return d; });
}

export async function deleteAccountData(user) {
  const idx = await ownerIndex(user.id);
  await del(Object.keys(idx.links).map((k) => `links/${k}.json`));
  await del((idx.pages || []).map((h) => `pages/${h}.json`));
  await del((user.apiKeys || []).map((k) => `apikeys/${k.hash}.json`));
  await del([`idx/${user.id}.json`, `st/${user.id}.json`, `users/${user.id}.json`, `emails/${sha256(user.email)}.json`]);
  for (const k of Object.keys(idx.links)) forget(k);
  await update('idx/users.json', (d) => { d.users = d.users.filter((u) => u.id !== user.id); return d; }).catch(() => {});
}
