// Pencatatan klik/pindaian dan ringkasan statistik.
import { putJSON, readJSON, getJSON, listAll, del, update, ConflictError } from './store.js';
import { randId, dayKey, hourOf } from './util.js';

const FLUSH_MS = Number(process.env.FLUSH_MS ?? 2500);

export function parseUA(ua = '') {
  const bot = /bot\b|bot\/|crawl|spider|slurp|facebookexternalhit|facebot|whatsapp\/|telegrambot|preview|curl\/|wget|python-|httpclient|headless|lighthouse|discord|skypeuripreview|slackbot|linkedinbot|embedly|vkshare|pinterest|monitor|uptime|scanner|validator|go-http|java\/|okhttp|axios|node-fetch|undici/i.test(ua) || !ua;
  let device = 'Desktop';
  if (/iPad|Tablet|PlayBook|Silk|(Android(?!.*Mobile))/i.test(ua)) device = 'Tablet';
  else if (/Mobi|iPhone|iPod|Android|Windows Phone|Opera Mini/i.test(ua)) device = 'Ponsel';
  let os = 'Lainnya';
  if (/Windows/i.test(ua)) os = 'Windows'; else if (/Android/i.test(ua)) os = 'Android';
  else if (/iPhone|iPad|iPod/i.test(ua)) os = 'iOS'; else if (/CrOS/i.test(ua)) os = 'ChromeOS';
  else if (/Mac OS X|Macintosh/i.test(ua)) os = 'macOS'; else if (/Linux/i.test(ua)) os = 'Linux';
  let browser = 'Lainnya';
  if (/Instagram/i.test(ua)) browser = 'Instagram'; else if (/FBAN|FBAV|FB_IAB/i.test(ua)) browser = 'Facebook';
  else if (/Line\//i.test(ua)) browser = 'LINE'; else if (/TikTok|musical_ly|BytedanceWebview/i.test(ua)) browser = 'TikTok';
  else if (/Edg(e|A|iOS)?\//i.test(ua)) browser = 'Edge'; else if (/OPR\/|Opera/i.test(ua)) browser = 'Opera';
  else if (/SamsungBrowser/i.test(ua)) browser = 'Samsung Internet'; else if (/UCBrowser/i.test(ua)) browser = 'UC Browser';
  else if (/Firefox|FxiOS/i.test(ua)) browser = 'Firefox'; else if (/Chrome|CriOS/i.test(ua)) browser = 'Chrome';
  else if (/Safari/i.test(ua)) browser = 'Safari';
  return { bot, device, os, browser };
}

export function refName(ref) {
  if (!ref) return 'Langsung';
  try {
    const u = new URL(ref);
    if (u.protocol === 'android-app:') return u.hostname;
    let h = u.hostname.replace(/^www\.|^m\.|^l\.|^lm\./, '');
    if (/(^|\.)facebook\.com$|fb\.me$/.test(h)) return 'facebook.com';
    if (/(^|\.)instagram\.com$/.test(h)) return 'instagram.com';
    if (/(^|\.)t\.co$|(^|\.)x\.com$|twitter\.com$/.test(h)) return 'x.com';
    if (/google\./.test(h)) return 'Google';
    return h || 'Langsung';
  } catch { return 'Lainnya'; }
}

export function eventFromReq(req, base) {
  const ua = String(req.headers['user-agent'] || '');
  const p = parseUA(ua);
  let city = req.headers['x-vercel-ip-city'] || '';
  try { city = decodeURIComponent(city); } catch {}
  return {
    ...base, t: Date.now(), bot: p.bot,
    c: String(req.headers['x-vercel-ip-country'] || 'XX').slice(0, 2).toUpperCase(),
    ci: String(city).slice(0, 60), d: p.device, b: p.browser, os: p.os,
    r: refName(String(req.headers.referer || req.headers.referrer || '')),
  };
}

// ---------- Penyangga per instans ----------
let buf = []; let pending = null;
export function recordEvent(ev) {
  if (ev.bot) return Promise.resolve();
  delete ev.bot; buf.push(ev);
  if (!pending) {
    pending = new Promise((r) => setTimeout(r, FLUSH_MS)).then(flush).catch((e) => console.error('flush', e)).finally(() => { pending = null; });
  }
  return pending;
}
export async function flush() {
  if (!buf.length) return;
  const batch = buf; buf = [];
  const name = `ev/${String(Date.now()).padStart(14, '0')}-${randId(8)}.json`;
  try { await putJSON(name, batch, { create: true }); }
  catch (e) { buf.unshift(...batch); throw e; }
}

// ---------- Pemadatan (gabung batch ke statistik per pemilik) ----------
const emptyLink = () => ({ total: 0, qr: 0, days: {}, ctry: {}, city: {}, dev: {}, br: {}, os: {}, ref: {}, hrs: Array(24).fill(0), recent: [] });
const emptyPage = () => ({ views: 0, days: {}, clicks: {}, ctry: {}, dev: {}, ref: {} });
const inc = (o, k, n = 1) => { if (k === undefined || k === null || k === '') k = 'Tidak diketahui'; o[k] = (o[k] || 0) + n; };
function capMap(o, max = 250) {
  const ks = Object.keys(o); if (ks.length <= max) return;
  ks.sort((a, b) => o[a] - o[b]); let extra = 0;
  for (const k of ks.slice(0, ks.length - max + 1)) { extra += o[k]; delete o[k]; }
  o['Lainnya'] = (o['Lainnya'] || 0) + extra;
}
function pruneDays(days) {
  const cutoff = dayKey(Date.now() - 400 * 86400e3);
  for (const k of Object.keys(days)) if (k < cutoff) delete days[k];
}
export function applyEvents(st, events, batchId) {
  st.links ||= {}; st.pages ||= {}; st.seen ||= [];
  if (batchId && st.seen.includes(batchId)) return st;
  for (const e of events) {
    if (e.k === 'page' || e.k === 'pagebtn') {
      const P = (st.pages[e.h] ||= emptyPage());
      if (e.k === 'page') { P.views++; inc(P.days, dayKey(e.t)); inc(P.ctry, e.c); inc(P.dev, e.d); inc(P.ref, e.r); }
      else inc(P.clicks, String(e.i));
      continue;
    }
    const L = (st.links[e.s] ||= emptyLink());
    L.total++; if (e.q) L.qr++;
    inc(L.days, dayKey(e.t)); inc(L.ctry, e.c); if (e.ci) inc(L.city, e.ci);
    inc(L.dev, e.d); inc(L.br, e.b); inc(L.os, e.os); inc(L.ref, e.q ? 'Pindai QR' : e.r);
    L.hrs[hourOf(e.t)]++;
    L.recent.unshift({ t: e.t, c: e.c, ci: e.ci, d: e.d, b: e.b, os: e.os, r: e.q ? 'Pindai QR' : e.r });
    L.recent.length = Math.min(L.recent.length, 40);
    pruneDays(L.days); capMap(L.city); capMap(L.ref);
  }
  if (batchId) { st.seen.push(batchId); if (st.seen.length > 400) st.seen = st.seen.slice(-400); }
  st.updatedAt = Date.now();
  return st;
}

let lastCompact = 0;
export async function compact({ force = false, maxBatches = 250 } = {}) {
  await flush().catch(() => {});
  if (!force && Date.now() - lastCompact < 15_000) return { skipped: true };
  lastCompact = Date.now();
  // kunci sederhana
  try { await putJSON('lock/compact.json', { at: Date.now() }, { create: true }); }
  catch (e) {
    if (!(e instanceof ConflictError)) throw e;
    const l = await readJSON('lock/compact.json', { fresh: true });
    if (l && Date.now() - l.at < 90_000) return { locked: true };
    await del('lock/compact.json');
    try { await putJSON('lock/compact.json', { at: Date.now() }, { create: true }); } catch { return { locked: true }; }
  }
  try {
    const items = (await listAll('ev/', maxBatches)).slice(0, maxBatches);
    if (!items.length) return { batches: 0 };
    const batches = [];
    for (let i = 0; i < items.length; i += 8) {
      const part = await Promise.all(items.slice(i, i + 8).map(async (it) => ({ path: it.pathname, events: (await readJSON(it.pathname, { fresh: true })) || [] })));
      batches.push(...part);
    }
    const byOwner = new Map();
    for (const b of batches) {
      const id = b.path.slice(3, -5);
      for (const e of b.events) {
        const o = e.o || 'anon';
        if (!byOwner.has(o)) byOwner.set(o, new Map());
        const m = byOwner.get(o); if (!m.has(id)) m.set(id, []); m.get(id).push(e);
      }
    }
    for (const [owner, m] of byOwner) {
      await update(`st/${owner}.json`, (st) => { for (const [id, evs] of m) applyEvents(st, evs, id); return st; }, { init: () => ({ links: {}, pages: {}, seen: [] }) });
    }
    await del(batches.map((b) => b.path));
    return { batches: batches.length };
  } finally { await del('lock/compact.json').catch(() => {}); }
}

export async function getStats(owner, { compactFirst = true } = {}) {
  if (compactFirst) { try { await compact(); } catch (e) { console.error('compact', e); } }
  return (await readJSON(`st/${owner}.json`, { fresh: true })) || { links: {}, pages: {} };
}
export async function removeLinkStats(owner, slug) {
  await update(`st/${owner}.json`, (st) => { if (!st.links?.[slug]) return undefined; delete st.links[slug]; return st; }).catch(() => {});
}
export async function renameLinkStats(owner, from, to) {
  await update(`st/${owner}.json`, (st) => { if (!st.links?.[from]) return undefined; st.links[to] = st.links[from]; delete st.links[from]; return st; }).catch(() => {});
}
