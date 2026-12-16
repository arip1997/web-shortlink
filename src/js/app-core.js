// Inti dasbor: status bersama, dialog, grafik.
import { $, $$, esc, fmt } from './common.js';
export const state = { me: null, origin: location.origin, links: null, linksAt: 0 };
export const view = () => $('#view');
export function setView(html, title) { const v = view(); v.innerHTML = html; if (title) document.title = `${title} · Ringkas`; return v; }
export const shortUrl = (slug) => `${state.origin}/${slug}`;
export const hostOf = (u) => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return ''; } };
export const initial = (l) => esc((l.title || hostOf(l.url) || '?').trim().charAt(0).toUpperCase());

export function modal(html, { wide = false, onClose } = {}) {
  const prev = document.activeElement;
  const m = document.createElement('div'); m.className = 'modal'; m.setAttribute('role', 'dialog'); m.setAttribute('aria-modal', 'true');
  m.innerHTML = `<div class="box" style="${wide ? 'max-width:900px' : ''}"><div style="display:flex;justify-content:flex-end;margin:-10px -10px 0 0"><button class="btn ghost icon" data-close aria-label="Tutup">✕</button></div>${html}</div>`;
  document.body.appendChild(m); document.body.style.overflow = 'hidden';
  const close = () => { m.remove(); if (!document.querySelector('.modal')) document.body.style.overflow = ''; document.removeEventListener('keydown', onKey); onClose?.(); prev?.focus?.(); };
  const onKey = (e) => { if (e.key === 'Escape') close(); };
  document.addEventListener('keydown', onKey);
  m.addEventListener('click', (e) => { if (e.target === m || e.target.closest('[data-close]')) close(); });
  setTimeout(() => (m.querySelector('input,select,textarea,button:not([data-close])') || m.querySelector('button'))?.focus(), 30);
  return { el: m, close };
}
export function confirmBox(text, { ok = 'Ya, lanjutkan', danger = true, input } = {}) {
  return new Promise((resolve) => {
    let done = false;
    const { el, close } = modal(`<h2 style="margin-top:0;font-size:1.3rem">Konfirmasi</h2><p>${text}</p>${input ? `<div class="field"><label for="cf-in">${esc(input.label)}</label><input id="cf-in" type="${input.type || 'text'}" autocomplete="off"></div>` : ''}
      <div class="row" style="justify-content:flex-end"><button class="btn" data-close style="flex:0 1 auto">Batal</button><button class="btn ${danger ? 'danger' : 'pri'}" id="cf-ok" style="flex:0 1 auto">${esc(ok)}</button></div>`, { onClose: () => { if (!done) resolve(false); } });
    el.querySelector('#cf-ok').onclick = () => { done = true; const v = input ? el.querySelector('#cf-in').value : true; close(); resolve(v); };
  });
}

// ---------- Grafik SVG ----------
export function dayRange(n) { const out = []; const now = new Date(Date.now() + 7 * 3600e3); for (let i = n - 1; i >= 0; i--) { const d = new Date(now.getTime() - i * 86400e3); out.push(d.toISOString().slice(0, 10)); } return out; }
export function lineChart(daysMap, n = 30) {
  const keys = dayRange(n); const vals = keys.map((k) => daysMap?.[k] || 0); const max = Math.max(1, ...vals);
  const W = 600, H = 200, P = 28; const step = (W - P * 2) / Math.max(1, keys.length - 1);
  const pts = vals.map((v, i) => [P + i * step, H - P - ((H - P * 2) * v) / max]);
  const line = pts.map((p, i) => `${i ? 'L' : 'M'}${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join(' ');
  const area = `${line} L${pts.at(-1)[0].toFixed(1)} ${H - P} L${P} ${H - P} Z`;
  const lab = (k) => { const d = new Date(k + 'T00:00:00'); return d.toLocaleDateString('id-ID', { day: 'numeric', month: 'short' }); };
  const ticks = [0, Math.floor((keys.length - 1) / 2), keys.length - 1].map((i) => `<text x="${pts[i][0]}" y="${H - 6}" text-anchor="${i === 0 ? 'start' : i === keys.length - 1 ? 'end' : 'middle'}" font-size="11" fill="currentColor" opacity=".6">${lab(keys[i])}</text>`).join('');
  const dots = pts.map((p, i) => `<circle cx="${p[0].toFixed(1)}" cy="${p[1].toFixed(1)}" r="${n <= 31 ? 3 : 0}" fill="var(--pri)"><title>${lab(keys[i])}: ${fmt(vals[i])} klik</title></circle><rect x="${(p[0] - step / 2).toFixed(1)}" y="0" width="${Math.max(2, step).toFixed(1)}" height="${H}" fill="transparent"><title>${lab(keys[i])}: ${fmt(vals[i])} klik</title></rect>`).join('');
  return `<svg class="chart" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="Grafik klik ${n} hari terakhir, puncak ${fmt(max)} klik per hari">
<line x1="${P}" y1="${P}" x2="${W - P}" y2="${P}" stroke="currentColor" opacity=".08"/><line x1="${P}" y1="${H / 2}" x2="${W - P}" y2="${H / 2}" stroke="currentColor" opacity=".08"/><line x1="${P}" y1="${H - P}" x2="${W - P}" y2="${H - P}" stroke="currentColor" opacity=".15"/>
<text x="${P}" y="${P - 8}" font-size="11" fill="currentColor" opacity=".6">${fmt(max)}</text>
<path d="${area}" fill="var(--pri)" opacity=".12"/><path d="${line}" fill="none" stroke="var(--pri)" stroke-width="2.5" vector-effect="non-scaling-stroke" stroke-linejoin="round"/>${dots}${ticks}</svg>`;
}
const CN = (() => { try { return new Intl.DisplayNames(['id'], { type: 'region' }); } catch { return null; } })();
export const countryName = (c) => { if (!c || c === '??') return 'Tidak diketahui'; try { return CN?.of(c) || c; } catch { return c; } };
const flag = (c) => (/^[A-Z]{2}$/.test(c || '') ? String.fromCodePoint(...[...c].map((x) => 127397 + x.charCodeAt(0))) + ' ' : '');
export function bars(map, { limit = 8, label = (k) => k, empty = 'Belum ada data.' } = {}) {
  const ents = Object.entries(map || {}).sort((a, b) => b[1] - a[1]); const total = ents.reduce((s, [, v]) => s + v, 0);
  if (!ents.length) return `<p class="mut small">${empty}</p>`;
  return `<div class="bars">${ents.slice(0, limit).map(([k, v]) => `<div class="b"><span class="lbl2" title="${esc(label(k))}">${esc(label(k))}</span><b>${fmt(v)} <span class="mut tiny">${Math.round((v * 100) / total)}%</span></b><div class="track"><div class="fill" style="width:${Math.max(2, (v * 100) / ents[0][1])}%"></div></div></div>`).join('')}</div>`;
}
export const countryBars = (map) => bars(map, { label: (k) => flag(k) + countryName(k) });
export function heat(hrs) {
  const max = Math.max(1, ...(hrs || [0]));
  return `<div class="heat" role="img" aria-label="Sebaran klik per jam">${(hrs || Array(24).fill(0)).map((v, i) => `<div style="opacity:${(0.08 + (0.92 * v) / max).toFixed(2)}" title="Pukul ${String(i).padStart(2, '0')}.00: ${fmt(v)} klik"></div>`).join('')}</div><div class="row tiny mut" style="justify-content:space-between;margin-top:4px"><span style="flex:0">00</span><span style="flex:0">06</span><span style="flex:0">12</span><span style="flex:0">18</span><span style="flex:0">23</span></div>`;
}
export function statBlocks(s, n) {
  return `<div class="card" style="margin-bottom:16px"><div class="row" style="justify-content:space-between;align-items:center"><h3 style="margin:0;flex:1 1 auto">Klik per hari</h3><span class="mut small" style="flex:0 1 auto">${fmt(s.total)} klik · ${n} hari</span></div>${lineChart(s.days, n)}</div>
<div class="grid2"><div class="card"><h3>Negara</h3>${countryBars(s.ctry)}</div><div class="card"><h3>Kota</h3>${bars(s.city)}</div>
<div class="card"><h3>Perangkat</h3>${bars(s.dev)}</div><div class="card"><h3>Sumber rujukan</h3>${bars(s.ref)}</div>
<div class="card"><h3>Peramban</h3>${bars(s.br)}</div><div class="card"><h3>Sistem operasi</h3>${bars(s.os)}</div></div>
<div class="card" style="margin-top:16px"><h3>Jam paling ramai (WIB)</h3>${heat(s.hrs)}</div>`;
}
export function recentTable(rows, withSlug) {
  if (!rows?.length) return '<p class="mut small">Belum ada klik. Klik muncul beberapa detik setelah tautan dibuka.</p>';
  return `<div class="tablewrap"><table class="t"><thead><tr><th>Waktu</th>${withSlug ? '<th>Tautan</th>' : ''}<th>Lokasi</th><th>Perangkat</th><th>Sumber</th></tr></thead><tbody>${rows.map((r) => `<tr><td>${new Date(r.t).toLocaleString('id-ID', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</td>${withSlug ? `<td class="mono">/${esc(r.slug || r.key)}</td>` : ''}<td>${flag(r.c)}${esc([r.ci, countryName(r.c)].filter(Boolean).join(', '))}</td><td>${esc([r.d, r.os, r.b].filter(Boolean).join(' · '))}</td><td>${r.r === 'Pindai QR' ? '<span class="badge pri">Pindai QR</span>' : esc(r.r || 'Langsung')}</td></tr>`).join('')}</tbody></table></div>`;
}
export function levelBadge(level) {
  return level === 'waspada' ? '<span class="badge warn" title="Pengunjung melihat halaman pratinjau dahulu">⚠ Waspada</span>' : '<span class="badge ok" title="Lolos pemeriksaan keamanan">✓ Aman</span>';
}
export function navActive(r) { $$('.side a.it').forEach((a) => a.classList.toggle('on', a.dataset.r === r)); }
