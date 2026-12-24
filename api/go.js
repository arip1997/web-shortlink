// Pengalihan tautan pendek, pratinjau, kata sandi, QR dan halaman bio.
import { waitUntil } from '@vercel/functions';
import qrcode from 'qrcode-generator';
import { qrSvg } from '../lib/qrcore.mjs';
import { getLink, applyUtm, bumpUsed, getPage } from '../lib/links.js';
import { recordEvent, eventFromReq, parseUA } from '../lib/analytics.js';
import { previewPage, passwordPage, messagePage, bioPage } from '../lib/render.js';
import { send, readBody, verifyPassword, hmac, parseCookies, setCookie, safeEqual, originOf, slugKey, SLUG_RE, rateLimit, clientIp, esc } from '../lib/util.js';

const SEC = {
  'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'strict-origin-when-cross-origin', 'X-Frame-Options': 'DENY',
  'Strict-Transport-Security': 'max-age=63072000; includeSubDomains', 'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
};
const html = (res, status, body, extra = {}) => send(res, status, body, { ...SEC, 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', ...extra });
const track = (p) => { try { waitUntil(p); } catch {} };

function notFound(res) {
  return html(res, 404, messagePage({ title: 'Tautan tidak ditemukan', text: 'Tautan pendek ini tidak ada, sudah dihapus atau salah ketik. Periksa lagi huruf besar/kecil dan tanda hubungnya.' }));
}

function pickDest(link, req) {
  const r = link.routes;
  if (r) {
    const country = String(req.headers['x-vercel-ip-country'] || '').toUpperCase();
    const g = (r.geo || []).find((x) => x.c === country);
    if (g) return g.url;
    const ua = String(req.headers['user-agent'] || '');
    if (r.ios && /iPhone|iPad|iPod/i.test(ua)) return r.ios;
    if (r.android && /Android/i.test(ua)) return r.android;
    if (r.desktop && parseUA(ua).device === 'Desktop') return r.desktop;
  }
  return link.url;
}
function withQuery(dest, reqUrl, link) {
  let d = applyUtm(dest, link.utm);
  const inc = new URL(reqUrl, 'http://x').searchParams;
  const pass = [...inc.entries()].filter(([k]) => !['s', 'qr', 'page', 'b', 'mode'].includes(k));
  if (pass.length) { const u = new URL(d); for (const [k, v] of pass) if (!u.searchParams.has(k)) u.searchParams.set(k, v); d = u.toString(); }
  return d;
}

export default async function handler(req, res) {
  try {
    let url; try { url = new URL(req.url, 'http://x'); } catch { return notFound(res); }
    const q = url.searchParams;
    const origin = originOf(req);
    // Path asli didahulukan, supaya ?page=... atau ?s=... milik pengunjung tidak mengubah tautan yang dibuka.
    const parts = url.pathname.split('/').filter(Boolean);
    if (parts[0] === 'p' && parts[1]) { q.delete('s'); q.set('page', parts[1]); if (parts[2] !== undefined) q.set('b', parts[2]); else q.delete('b'); }
    else if (parts[0] && parts[0] !== 'api') { q.delete('page'); q.set('s', parts[0]); if (parts[1] === 'qr') q.set('mode', 'qr'); }
    else if (q.get('s') && q.get('page')) q.delete('page');

    // ---- Halaman bio ----
    if (q.get('page')) {
      const handle = q.get('page').toLowerCase();
      const page = /^[a-z0-9._-]{3,30}$/.test(handle) ? await getPage(handle) : null;
      if (!page || page.disabled) return html(res, 404, messagePage({ title: 'Halaman tidak ditemukan', text: 'Halaman ini tidak ada atau sudah dinonaktifkan.' }));
      if (q.get('b') !== null) {
        const i = Number(q.get('b')); const l = page.links?.[i];
        if (!l || l.hidden) return html(res, 404, messagePage({ title: 'Tombol tidak ditemukan', text: 'Tombol ini sudah dihapus dari halaman.' }));
        if (req.method === 'GET') track(recordEvent({ ...eventFromReq(req, { k: 'pagebtn', h: handle, i, o: page.owner }) }));
        return send(res, 302, null, { ...SEC, Location: l.url, 'Cache-Control': 'no-store' });
      }
      if (req.method === 'GET') track(recordEvent(eventFromReq(req, { k: 'page', h: handle, o: page.owner })));
      return html(res, 200, bioPage(page), { 'Content-Security-Policy': "default-src 'none'; img-src data: https:; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'" });
    }

    let raw = q.get('s') || '';
    try { raw = decodeURIComponent(raw); } catch {}
    let plus = false;
    if (raw.endsWith('+') || raw.endsWith(' ')) { plus = true; raw = raw.slice(0, -1); }
    if (!SLUG_RE.test(raw)) return notFound(res);
    const link = await getLink(raw);
    if (!link) return notFound(res);
    const short = `${new URL(origin).host}/${link.slug}`;

    // ---- QR code ----
    if (q.get('mode') === 'qr') {
      if (link.disabled) return notFound(res);
      const style = { ...(link.qr || {}) };
      if (q.get('plain') === '1') { for (const k of Object.keys(style)) delete style[k]; }
      const { svg } = qrSvg(qrcode, `${origin}/${link.slug}?qr=1`, { ...style, size: Math.min(2048, Math.max(128, Number(q.get('size')) || 512)) });
      const headers = { ...SEC, 'Content-Type': 'image/svg+xml; charset=utf-8', 'Cache-Control': 'public, max-age=300', 'Content-Security-Policy': "default-src 'none'; img-src data:; style-src 'unsafe-inline'" };
      if (q.get('download') === '1') headers['Content-Disposition'] = `attachment; filename="qr-${link.slug}.svg"`;
      return send(res, 200, svg, headers);
    }

    if (link.disabled) return html(res, 410, messagePage({ title: 'Tautan dinonaktifkan', text: 'Tautan ini dinonaktifkan karena melanggar kebijakan penggunaan atau dilaporkan berbahaya. Demi keamanan Anda, kami tidak meneruskannya.' }));
    const expired = (link.expiresAt && Date.now() > link.expiresAt) || (link.maxClicks && (link.used || 0) >= link.maxClicks);
    if (expired) {
      if (link.expiredUrl) return send(res, 302, null, { ...SEC, Location: link.expiredUrl, 'Cache-Control': 'no-store' });
      return html(res, 410, messagePage({ title: 'Tautan sudah kedaluwarsa', text: 'Masa berlaku tautan ini sudah habis atau batas jumlah kliknya sudah tercapai. Hubungi orang yang membagikannya untuk tautan baru.' }));
    }

    const dest = withQuery(pickDest(link, req), req.url, link);

    // ---- Kata sandi ----
    if (link.passHash) {
      const ck = 'rk_pw_' + link.key;
      const okCookie = parseCookies(req)[ck];
      let unlocked = okCookie && safeEqual(okCookie, hmac('pw:' + link.key + ':' + link.passHash));
      if (!unlocked && req.method === 'POST') {
        if (!rateLimit('pw:' + clientIp(req) + link.key, 10, 600e3)) return html(res, 429, passwordPage({ link, short, error: 'Terlalu banyak percobaan. Tunggu 10 menit.' }));
        const body = await readBody(req, 4000).catch(() => ({}));
        if (verifyPassword(body.password || '', link.passHash)) {
          setCookie(res, req, ck, hmac('pw:' + link.key + ':' + link.passHash), { maxAge: 3600, path: '/' });
          unlocked = true;
        } else return html(res, 401, passwordPage({ link, short, error: 'Kata sandi salah.' }));
      }
      if (!unlocked) return html(res, 200, passwordPage({ link, short }));
    }

    // ---- Pratinjau ----
    const forced = link.level === 'waspada';
    if (plus || link.preview || forced) {
      if (!plus && req.method === 'GET') track(recordEvent(eventFromReq(req, { s: link.key, o: link.owner, q: q.get('qr') === '1' ? 1 : 0 })));
      return html(res, 200, previewPage({ link, dest, origin, reasons: link.reasons || [], forced, short }));
    }

    if (req.method === 'GET' || req.method === 'POST') {
      const ev = eventFromReq(req, { s: link.key, o: link.owner, q: q.get('qr') === '1' ? 1 : 0 });
      track(recordEvent(ev));
      if (link.maxClicks && !ev.bot) track(bumpUsed(link.key));
    }
    if (req.method === 'POST') return send(res, 303, null, { ...SEC, Location: dest, 'Cache-Control': 'no-store' });
    return send(res, 302, `<a href="${esc(dest)}">Lanjutkan</a>`, { ...SEC, Location: dest, 'Cache-Control': 'private, no-store, max-age=0', 'Content-Type': 'text/html; charset=utf-8', 'X-Robots-Tag': 'noindex' });
  } catch (e) {
    console.error(e);
    if (e?.code === 'STORE_MISSING') return html(res, 503, messagePage({ title: 'Situs belum selesai disiapkan', text: 'Penyimpanan data situs ini belum tersambung, jadi tautan belum bisa dibuka. Coba lagi nanti.' }));
    return html(res, 500, messagePage({ title: 'Terjadi gangguan', text: 'Maaf, server sedang mengalami gangguan. Coba muat ulang halaman dalam beberapa saat.' }));
  }
}
