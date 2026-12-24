// API JSON Ringkas.
import { currentUser, register, login, issueSession, clearSession, publicUser, changePassword, claimAdmin, createApiKey, revokeApiKey, cacheUser, getUserById } from '../lib/auth.js';
import { createLink, createMany, editLink, deleteLink, getLink, ownerIndex, forOwner, summary, savePage, deletePage, listPages, getPage, fileReport, listReports, setReport, deleteAccountData, applyUtm } from '../lib/links.js';
import { checkDestination, probeDestination, resetBlocklistCache } from '../lib/safety.js';
import { getStats, compact } from '../lib/analytics.js';
import { readJSON, putJSON, update, listAll, storeKind, STORE_MISSING_MSG } from '../lib/store.js';
import { json, readBody, bad, HttpError, originOf, clientIp, rateLimit, checkSlug, slugKey, verifyPassword, dayKey, clamp, safeEqual } from '../lib/util.js';

const selfHosts = (req) => [String(req.headers['x-forwarded-host'] || req.headers.host || '').split(':')[0], process.env.VERCEL_URL, process.env.VERCEL_PROJECT_PRODUCTION_URL, ...(process.env.EXTRA_HOSTS || '').split(',')].filter(Boolean);

function need(user) { if (!user) bad('Silakan masuk terlebih dahulu.', 401); return user; }
function needAdmin(user) { need(user); if (user.role !== 'admin') bad('Khusus admin.', 403); return user; }

function sumMaps(target, src) { for (const [k, v] of Object.entries(src || {})) target[k] = (target[k] || 0) + v; }
function linkView(link, st) {
  const s = st?.links?.[link.key];
  return { ...link, clicks: s?.total || 0, qrScans: s?.qr || 0 };
}
function aggregate(st, keys, days) {
  const out = { total: 0, qr: 0, days: {}, ctry: {}, city: {}, dev: {}, br: {}, os: {}, ref: {}, hrs: Array(24).fill(0), top: [], recent: [] };
  const since = days ? dayKey(Date.now() - (days - 1) * 86400e3) : '0000';
  for (const k of keys) {
    const L = st.links?.[k]; if (!L) continue;
    let inRange = 0;
    for (const [d, n] of Object.entries(L.days || {})) if (d >= since) { out.days[d] = (out.days[d] || 0) + n; inRange += n; }
    out.total += inRange; out.qr += L.qr || 0;
    sumMaps(out.ctry, L.ctry); sumMaps(out.city, L.city); sumMaps(out.dev, L.dev); sumMaps(out.br, L.br); sumMaps(out.os, L.os); sumMaps(out.ref, L.ref);
    (L.hrs || []).forEach((n, i) => { out.hrs[i] += n; });
    out.top.push({ key: k, clicks: inRange, all: L.total });
    for (const r of L.recent || []) out.recent.push({ ...r, key: k });
  }
  out.top.sort((a, b) => b.clicks - a.clicks); out.top = out.top.slice(0, 10);
  out.recent.sort((a, b) => b.t - a.t); out.recent = out.recent.slice(0, 30);
  return out;
}

function csvCell(v) { const s = String(v ?? ''); return /[",\r\n;]/.test(s) || /^[=+\-@\t]/.test(s) ? `"${s.replace(/^([=+\-@\t])/, "'$1").replace(/"/g, '""')}"` : s; }

async function route(req, res, path, user) {
  const m = req.method;
  const ctx = { selfHosts: selfHosts(req) };
  const origin = originOf(req);
  const seg = path.split('/').filter(Boolean);
  const body = ['POST', 'PUT', 'PATCH', 'DELETE'].includes(m) ? await readBody(req) : {};
  const q = new URL(req.url, 'http://x').searchParams;

  // ---------- Umum ----------
  if (path === 'health') return { ok: storeKind !== 'missing', store: storeKind, sessionSecret: !!process.env.SESSION_SECRET, adminCode: !!process.env.ADMIN_SETUP_CODE, ...(storeKind === 'missing' ? { hint: STORE_MISSING_MSG } : {}), time: Date.now() };
  if (path === 'me' || path === 'auth/me') return { user: publicUser(user), origin };
  if (path === 'check-url' && m === 'POST') {
    if (!rateLimit('chk:' + clientIp(req), 60, 60e3)) bad('Terlalu banyak permintaan.', 429);
    const r = await checkDestination(body.url, ctx);
    return r.ok ? { ok: true, url: r.url, level: r.level, reasons: r.reasons } : { ok: false, error: r.error };
  }
  if (path === 'shorten' && m === 'POST') {
    if (!user) {
      if (!rateLimit('anon:' + clientIp(req), 10, 3600e3)) bad('Batas tautan tanpa akun tercapai (10 per jam). Daftar gratis untuk membuat lebih banyak.', 429);
    } else if (!rateLimit('mk:' + user.id, 120, 60e3)) bad('Terlalu cepat. Tunggu sebentar.', 429);
    const link = await createLink(user, { url: body.url, title: body.title }, ctx);
    return { link: forOwner(link), short: `${origin}/${link.slug}` };
  }
  if (path === 'slug-available') {
    const s = String(q.get('s') || '').trim(); const err = checkSlug(s);
    if (err) return { available: false, error: err };
    return { available: !(await getLink(s, { fresh: true })) };
  }
  if (path === 'report' && m === 'POST') {
    if (!rateLimit('rep:' + clientIp(req), 10, 3600e3)) bad('Terlalu banyak laporan dari jaringan ini.', 429);
    const id = await fileReport(body, clientIp(req));
    return { ok: true, id };
  }
  if (path === 'resolve' ) {
    // info publik singkat untuk halaman pratinjau di aplikasi
    const s = String(q.get('s') || ''); const l = s && (await getLink(s));
    if (!l || l.disabled) bad('Tautan tidak ditemukan.', 404);
    // Tautan berkata sandi: tujuan dan judulnya hanya untuk yang tahu kata sandinya.
    if (l.passHash) return { slug: l.slug, url: null, title: null, level: l.level, reasons: [], createdAt: l.createdAt, protected: true };
    return { slug: l.slug, url: applyUtm(l.url, l.utm), title: l.title, level: l.level, reasons: l.reasons, createdAt: l.createdAt, protected: false };
  }
  if (seg[0] === 'cron' && seg[1] === 'compact') {
    const cs = process.env.CRON_SECRET;
    if (cs && !safeEqual(String(req.headers.authorization || ''), `Bearer ${cs}`)) bad('Tidak diizinkan.', 401);
    if (!cs && !rateLimit('cron', 4, 60e3)) bad('Terlalu banyak permintaan.', 429);
    return await compact({ force: true });
  }

  // ---------- Akun ----------
  if (path === 'auth/register' && m === 'POST') {
    const u = await register(req, body); issueSession(res, req, u); return { user: publicUser(u) };
  }
  if (path === 'auth/login' && m === 'POST') {
    const u = await login(req, body); issueSession(res, req, u); return { user: publicUser(u) };
  }
  if (path === 'auth/logout' && m === 'POST') { clearSession(res, req); return { ok: true }; }
  if (path === 'auth/password' && m === 'POST') {
    need(user); if (!rateLimit('gs:' + user.id, 10, 900e3)) bad('Terlalu banyak percobaan. Tunggu 15 menit lalu coba lagi.', 429);
    const u = await changePassword(user, { current: body.current, next: body.next }); issueSession(res, req, u); return { ok: true };
  }
  if (path === 'auth/profile' && m === 'PATCH') {
    need(user);
    const u = await update(`users/${user.id}.json`, (d) => { if (body.name !== undefined) d.name = clamp(body.name, 60).trim() || d.name; if (body.prefs && typeof body.prefs === 'object') d.prefs = { ...(d.prefs || {}), ...Object.fromEntries(Object.entries(body.prefs).slice(0, 20).map(([k, v]) => [clamp(k, 30), typeof v === 'string' ? clamp(v, 100) : !!v])) }; return d; });
    cacheUser(u); return { user: publicUser(u) };
  }
  if (path === 'auth/claim-admin' && m === 'POST') { need(user); if (!rateLimit('adm:' + user.id, 8, 900e3) || !rateLimit('adm:' + clientIp(req), 20, 900e3)) bad('Terlalu banyak percobaan. Tunggu 15 menit lalu coba lagi.', 429); const u = await claimAdmin(user, body.code); return { user: publicUser(u) }; }
  if (path === 'auth/logout-all' && m === 'POST') {
    need(user); const u = await update(`users/${user.id}.json`, (d) => { d.sv = (d.sv || 0) + 1; return d; }); cacheUser(u); issueSession(res, req, u); return { ok: true };
  }
  if (path === 'auth/delete-account' && m === 'POST') {
    need(user); const fresh = await getUserById(user.id, { fresh: true });
    if (!verifyPassword(body.password || '', fresh.passHash)) bad('Kata sandi salah.', 401);
    await deleteAccountData(fresh); clearSession(res, req); return { ok: true };
  }
  if (seg[0] === 'keys') {
    need(user);
    if (m === 'POST' && seg.length === 1) return await createApiKey(user, body.name);
    if (m === 'DELETE' && seg[1]) { await revokeApiKey(user, seg[1]); return { ok: true }; }
  }

  // ---------- Tautan ----------
  if (seg[0] === 'links') {
    need(user);
    if (seg.length === 1 && m === 'GET') {
      const [idx, st] = await Promise.all([ownerIndex(user.id), getStats(user.id)]);
      const links = Object.values(idx.links).map((l) => linkView(l, st)).sort((a, b) => b.createdAt - a.createdAt);
      return { links, origin };
    }
    if (seg.length === 1 && m === 'POST') {
      if (!rateLimit('mk:' + user.id, 120, 60e3)) bad('Terlalu cepat. Tunggu sebentar.', 429);
      const link = await createLink(user, body, ctx); return { link: forOwner(link), short: `${origin}/${link.slug}` };
    }
    if (seg[1] === 'bulk' && m === 'POST') {
      const items = Array.isArray(body.items) ? body.items.slice(0, 100) : [];
      if (!items.length) bad('Tidak ada alamat untuk diproses.');
      const made = await createMany(user, items.map((it) => ({ url: it?.url, title: it?.title, slug: it?.slug, tags: it?.tags ?? body.tags, campaign: it?.campaign ?? body.campaign, utm: body.utm })), ctx);
      return { results: made.map(({ link: l, error }, i) => (l ? { ok: true, input: items[i].url, slug: l.slug, short: `${origin}/${l.slug}`, level: l.level } : { ok: false, input: items[i]?.url, error })) };
    }
    if (seg[1] === 'export.csv' && m === 'GET') {
      const [idx, st] = await Promise.all([ownerIndex(user.id), getStats(user.id)]);
      const rows = [['tautan_pendek', 'tujuan', 'judul', 'label', 'kampanye', 'klik', 'pindai_qr', 'dibuat', 'kedaluwarsa', 'diarsipkan']];
      for (const l of Object.values(idx.links)) { const v = linkView(l, st); rows.push([`${origin}/${l.slug}`, l.url, l.title, (l.tags || []).join(' '), l.campaign || '', v.clicks, v.qrScans, new Date(l.createdAt).toISOString(), l.expiresAt ? new Date(l.expiresAt).toISOString() : '', l.archived ? 'ya' : 'tidak']); }
      const csv = '﻿' + rows.map((r) => r.map(csvCell).join(',')).join('\r\n');
      res.statusCode = 200; res.setHeader('Content-Type', 'text/csv; charset=utf-8'); res.setHeader('Content-Disposition', 'attachment; filename="tautan-ringkas.csv"'); res.setHeader('Cache-Control', 'no-store');
      res.end(csv); return undefined;
    }
    const key = slugKey(seg[1] || '');
    if (seg.length === 2 && m === 'GET') {
      const l = await getLink(key, { fresh: true });
      if (!l || (l.owner !== user.id && user.role !== 'admin')) bad('Tautan tidak ditemukan.', 404);
      const st = await getStats(l.owner);
      const days = Math.max(1, Math.min(400, Number(q.get('days')) || 30));
      return { link: { ...forOwner(l), ...linkView(l, st) }, stats: aggregate(st, [l.key], days), short: `${origin}/${l.slug}`, origin };
    }
    if (seg.length === 2 && m === 'PATCH') { const l = await editLink(user, key, body, ctx); return { link: forOwner(l), short: `${origin}/${l.slug}` }; }
    if (seg.length === 2 && m === 'DELETE') { await deleteLink(user, key); return { ok: true }; }
    if (seg[2] === 'probe' && m === 'POST') {
      const l = await getLink(key, { fresh: true });
      if (!l || (l.owner !== user.id && user.role !== 'admin')) bad('Tautan tidak ditemukan.', 404);
      if (!rateLimit('probe:' + user.id, 20, 60e3)) bad('Terlalu banyak pemeriksaan.', 429);
      return await probeDestination(l.url);
    }
  }

  // ---------- Statistik gabungan ----------
  if (path === 'stats') {
    need(user);
    const [idx, st] = await Promise.all([ownerIndex(user.id), getStats(user.id)]);
    const days = Math.max(1, Math.min(400, Number(q.get('days')) || 30));
    let keys = Object.keys(idx.links);
    const tag = q.get('tag'), camp = q.get('campaign');
    if (tag) keys = keys.filter((k) => (idx.links[k].tags || []).includes(tag));
    if (camp) keys = keys.filter((k) => idx.links[k].campaign === camp);
    const agg = aggregate(st, keys, days);
    agg.top = agg.top.map((t) => ({ ...t, slug: idx.links[t.key]?.slug, title: idx.links[t.key]?.title, url: idx.links[t.key]?.url }));
    agg.recent = agg.recent.map((r) => ({ ...r, slug: idx.links[r.key]?.slug }));
    const pages = {}; for (const h of idx.pages || []) pages[h] = st.pages?.[h] || { views: 0, clicks: {} };
    const campaigns = {};
    for (const l of Object.values(idx.links)) if (l.campaign) { const c = (campaigns[l.campaign] ||= { name: l.campaign, links: 0, clicks: 0 }); c.links++; c.clicks += st.links?.[l.key]?.total || 0; }
    return { ...agg, linkCount: keys.length, pages, campaigns: Object.values(campaigns).sort((a, b) => b.clicks - a.clicks), days };
  }

  // ---------- Halaman bio ----------
  if (seg[0] === 'pages') {
    need(user);
    if (seg.length === 1 && m === 'GET') {
      const [pages, st] = await Promise.all([listPages(user.id), getStats(user.id)]);
      return { pages: pages.map((p) => ({ ...p, stats: st.pages?.[p.handle] || { views: 0, clicks: {} } })), origin };
    }
    if (seg.length === 1 && m === 'POST') return { page: await savePage(user, body.handle, body, ctx, { create: true }) };
    const h = seg[1];
    if (m === 'GET') { const p = await getPage(h); if (!p || (p.owner !== user.id && user.role !== 'admin')) bad('Halaman tidak ditemukan.', 404); return { page: p }; }
    if (m === 'PUT') return { page: await savePage(user, h, body, ctx) };
    if (m === 'DELETE') { await deletePage(user, h); return { ok: true }; }
  }

  // ---------- Admin ----------
  if (seg[0] === 'admin') {
    needAdmin(user);
    if (seg[1] === 'overview') {
      const [users, links, pages, reports] = await Promise.all([readJSON('idx/users.json', { fresh: true }), listAll('links/', 20000), listAll('pages/', 5000), listReports()]);
      return { users: users?.users?.length || 0, links: links.length, pages: pages.length, reportsOpen: reports.filter((r) => r.status === 'baru').length, store: storeKind };
    }
    if (seg[1] === 'users' && !seg[2]) {
      const idx = (await readJSON('idx/users.json', { fresh: true })) || { users: [] };
      const users = await Promise.all(idx.users.slice(-300).map(async (x) => { const u = await getUserById(x.id, { fresh: true }); return u && { id: u.id, email: u.email, name: u.name, role: u.role, disabled: !!u.disabled, createdAt: u.createdAt }; }));
      return { users: users.filter(Boolean).reverse() };
    }
    if (seg[1] === 'users' && seg[2] && m === 'PATCH') {
      if (seg[2] === user.id) bad('Tidak bisa mengubah akun sendiri di sini.');
      const u = await update(`users/${seg[2]}.json`, (d) => { if (body.disabled !== undefined) { d.disabled = !!body.disabled; d.sv = (d.sv || 0) + 1; } if (body.role === 'admin' || body.role === 'user') d.role = body.role; return d; });
      if (!u) bad('Pengguna tidak ditemukan.', 404); cacheUser(u); return { ok: true };
    }
    if (seg[1] === 'links' && !seg[2]) {
      const qs = String(q.get('q') || '').toLowerCase();
      const items = await listAll('links/', 20000);
      let keys = items.map((i) => i.pathname.slice(6, -5));
      if (qs) keys = keys.filter((k) => k.includes(qs));
      const take = keys.slice(-60).reverse();
      const links = (await Promise.all(take.map((k) => getLink(k, { fresh: true })))).filter(Boolean)
        .filter((l) => !qs || l.key.includes(qs) || l.url.toLowerCase().includes(qs)).map(summary);
      return { links, total: keys.length };
    }
    if (seg[1] === 'links' && seg[2] && m === 'PATCH') { const l = await editLink(user, seg[2], { disabled: body.disabled ? { reason: body.reason || 'Dinonaktifkan admin' } : null }, ctx); return { link: summary(l) }; }
    if (seg[1] === 'links' && seg[2] && m === 'DELETE') { await deleteLink(user, seg[2]); return { ok: true }; }
    if (seg[1] === 'reports' && !seg[2]) return { reports: await listReports() };
    if (seg[1] === 'reports' && seg[2] && m === 'PATCH') { await setReport(seg[2], body.status === 'selesai' ? 'selesai' : body.status === 'ditolak' ? 'ditolak' : 'baru'); return { ok: true }; }
    if (seg[1] === 'blocklist') {
      if (m === 'GET') return (await readJSON('config/blocklist.json', { fresh: true })) || { domains: [] };
      if (m === 'PUT') {
        const domains = [...new Set((Array.isArray(body.domains) ? body.domains : String(body.domains || '').split(/[\s,]+/)).map((d) => String(d).trim().toLowerCase().replace(/^https?:\/\//, '').replace(/\/.*$/, '')).filter((d) => /^[a-z0-9.-]+\.[a-z]{2,}$/.test(d)))].slice(0, 2000);
        await putJSON('config/blocklist.json', { domains, updatedAt: Date.now() }); resetBlocklistCache(); return { domains };
      }
    }
  }

  // ---------- API publik v1 (kunci API) ----------
  if (seg[0] === 'v1') {
    if (!user) bad('Kunci API tidak valid. Kirim header Authorization: Bearer rk_...', 401);
    if (!rateLimit('v1:' + user.id, 300, 60e3)) bad('Batas 300 permintaan per menit.', 429);
    if (seg[1] === 'shorten' && m === 'POST') { const l = await createLink(user, body, ctx); return { slug: l.slug, short_url: `${origin}/${l.slug}`, url: l.url, level: l.level, created_at: new Date(l.createdAt).toISOString() }; }
    if (seg[1] === 'links' && !seg[2] && m === 'GET') {
      const [idx, st] = await Promise.all([ownerIndex(user.id), getStats(user.id, { compactFirst: false })]);
      return { links: Object.values(idx.links).map((l) => ({ slug: l.slug, short_url: `${origin}/${l.slug}`, url: l.url, title: l.title, tags: l.tags, clicks: st.links?.[l.key]?.total || 0, created_at: new Date(l.createdAt).toISOString() })) };
    }
    if (seg[1] === 'links' && seg[2]) {
      const l = await getLink(seg[2], { fresh: true });
      if (!l || l.owner !== user.id) bad('Tautan tidak ditemukan.', 404);
      if (m === 'DELETE') { await deleteLink(user, l.key); return { ok: true }; }
      if (m === 'PATCH') { const n = await editLink(user, l.key, body, ctx); return { slug: n.slug, url: n.url }; }
      if (seg[3] === 'stats') { const st = await getStats(user.id); const a = aggregate(st, [l.key], Number(q.get('days')) || 30); return { clicks: a.total, qr_scans: a.qr, by_day: a.days, countries: a.ctry, devices: a.dev, browsers: a.br, os: a.os, referrers: a.ref }; }
      return { slug: l.slug, short_url: `${origin}/${l.slug}`, url: l.url, title: l.title, tags: l.tags, created_at: new Date(l.createdAt).toISOString() };
    }
  }
  bad('Alamat API tidak ditemukan.', 404);
}

export default async function handler(req, res) {
  let url; try { url = new URL(req.url, 'http://x'); } catch { return json(res, 400, { error: 'Alamat tidak valid.' }); }
  let path = url.searchParams.get('path') || url.pathname.replace(/^\/api\/?/, '').replace(/^app\/?/, '');
  path = path.replace(/^\/+|\/+$/g, '');
  const isV1 = path.startsWith('v1/');
  if (isV1) {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Headers', 'Authorization, Content-Type');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PATCH, DELETE, OPTIONS');
    if (req.method === 'OPTIONS') { res.statusCode = 204; return res.end(); }
  }
  res.setHeader('X-Content-Type-Options', 'nosniff');
  try {
    // Lindungi dari CSRF: permintaan pengubah dari peramban wajib membawa header khusus.
    const mutating = !['GET', 'HEAD', 'OPTIONS'].includes(req.method);
    const hasBearer = String(req.headers.authorization || '').startsWith('Bearer ');
    if (mutating && !hasBearer && req.headers['x-rk'] !== '1' && !path.startsWith('cron/')) bad('Permintaan ditolak.', 403);
    const user = await currentUser(req);
    if (isV1 && !user?.viaApiKey) bad('Kunci API tidak valid. Kirim header Authorization: Bearer rk_...', 401);
    const out = await route(req, res, path, user);
    if (out !== undefined && !res.writableEnded) json(res, 200, out);
  } catch (e) {
    if (e instanceof HttpError || e.status) return json(res, e.status || 400, { error: e.message, ...(e.extra || {}) });
    console.error(e);
    return json(res, 500, { error: e.message && /sibuk/.test(e.message) ? e.message : 'Terjadi kesalahan di server. Coba lagi.' });
  }
}
