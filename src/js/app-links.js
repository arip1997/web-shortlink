// Tampilan tautan: beranda, daftar, formulir dan detail.
import { $, $$, api, esc, toast, copy, busy, fmt, fmtDate, share } from './common.js';
import { state, setView, shortUrl, hostOf, initial, modal, confirmBox, lineChart, bars, countryBars, statBlocks, recentTable, levelBadge } from './app-core.js';
import { mountStudio, svgFor, downloadQr } from './app-qr.js';

export async function loadLinks(force) {
  if (!force && state.links && Date.now() - state.linksAt < 15000) return state.links;
  const d = await api('links'); state.origin = d.origin || state.origin; state.links = d.links; state.linksAt = Date.now(); return d.links;
}
export const invalidate = () => { state.links = null; };

function linkRow(l) {
  const s = shortUrl(l.slug);
  const exp = l.expiresAt && l.expiresAt < Date.now();
  const badges = [l.favorite ? '<span class="badge warn" title="Favorit">★</span>' : '', levelBadge(l.level), l.hasPassword ? '<span class="badge info">🔒 Sandi</span>' : '', l.preview ? '<span class="badge info">👁 Pratinjau</span>' : '', exp ? '<span class="badge bad">Kedaluwarsa</span>' : l.expiresAt ? `<span class="badge">⏱ s.d. ${fmtDate(l.expiresAt)}</span>` : '', l.disabled ? '<span class="badge bad">Dinonaktifkan</span>' : '', l.archived ? '<span class="badge">Diarsipkan</span>' : '', ...(l.tags || []).map((t) => `<span class="badge pri">#${esc(t)}</span>`)].join('');
  return `<div class="lrow" data-slug="${esc(l.slug)}"><div class="fav" aria-hidden="true">${initial(l)}</div>
<div style="min-width:0"><div class="t">${esc(l.title || hostOf(l.url))}</div><a class="s" href="#/link/${encodeURIComponent(l.slug)}">${esc(s.replace(/^https?:\/\//, ''))}</a><div class="u" title="${esc(l.url)}">↳ ${esc(l.url)}</div>
<div class="meta"><span class="small"><b>${fmt(l.clicks)}</b> klik${l.qrScans ? ` · ${fmt(l.qrScans)} pindai QR` : ''}</span><span class="tiny mut">${fmtDate(l.createdAt)}</span>${badges}</div></div>
<div class="acts"><button class="btn sm" data-a="copy" aria-label="Salin ${esc(s)}">Salin</button><button class="btn sm" data-a="qr">QR</button><button class="btn sm ghost" data-a="share" aria-label="Bagikan">Bagikan</button><a class="btn sm ghost" href="#/edit/${encodeURIComponent(l.slug)}">Ubah</a><button class="btn sm ghost icon" data-a="more" aria-label="Aksi lain">⋯</button></div></div>`;
}
export function bindRows(root, links, rerender) {
  root.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-a]'); if (!b) return;
    const slug = b.closest('[data-slug]').dataset.slug; const l = links.find((x) => x.slug === slug); if (!l) return;
    const s = shortUrl(slug);
    if (b.dataset.a === 'copy') copy(s);
    if (b.dataset.a === 'share') share(s, l.title || 'Tautan');
    if (b.dataset.a === 'qr') quickQr(l);
    if (b.dataset.a === 'more') moreMenu(l, rerender);
  });
}
export function quickQr(l) {
  const s = shortUrl(l.slug) + '?qr=1'; const o = { ...(l.qr || {}) }; if (o.logo === true) delete o.logo;
  const { el } = modal(`<h2 style="margin-top:0;font-size:1.3rem">QR code /${esc(l.slug)}</h2><div class="qrprev">${svgFor(s, o, 500).svg}</div><p class="tiny mut center">Pindaian lewat QR ini dihitung terpisah di statistik.</p>
<div class="row"><button class="btn pri" data-f="png">Unduh PNG</button><button class="btn" data-f="svg">SVG</button><a class="btn" href="#/link/${encodeURIComponent(l.slug)}?tab=qr" data-close>Atur gaya</a></div>`);
  $$('[data-f]', el).forEach((b) => b.onclick = () => downloadQr(s, o, b.dataset.f, `qr-${l.slug}`).catch((e) => toast(e.message)));
}
function moreMenu(l, rerender) {
  const { el, close } = modal(`<h2 style="margin-top:0;font-size:1.2rem">/${esc(l.slug)}</h2><div style="display:grid;gap:8px">
<a class="btn" href="#/link/${encodeURIComponent(l.slug)}" data-close>📊 Lihat statistik</a>
<button class="btn" data-m="fav">${l.favorite ? '☆ Hapus dari favorit' : '★ Jadikan favorit'}</button>
<button class="btn" data-m="arc">${l.archived ? '↩ Keluarkan dari arsip' : '🗄 Arsipkan'}</button>
<a class="btn" href="#/new?dup=${encodeURIComponent(l.slug)}" data-close>⧉ Duplikat</a>
<a class="btn" href="${esc(shortUrl(l.slug))}+" target="_blank" rel="noopener">👁 Buka halaman pratinjau</a>
<button class="btn danger" data-m="del">🗑 Hapus tautan</button></div>`);
  el.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-m]'); if (!b) return;
    try {
      if (b.dataset.m === 'fav') { await api('links/' + encodeURIComponent(l.slug), { method: 'PATCH', body: { favorite: !l.favorite } }); toast(l.favorite ? 'Dihapus dari favorit' : 'Ditambahkan ke favorit'); }
      if (b.dataset.m === 'arc') { await api('links/' + encodeURIComponent(l.slug), { method: 'PATCH', body: { archived: !l.archived } }); toast(l.archived ? 'Dikeluarkan dari arsip' : 'Diarsipkan. Tautan tetap berfungsi.'); }
      if (b.dataset.m === 'del') { close(); if (!(await confirmBox(`Hapus <b>/${esc(l.slug)}</b>? Tautan berhenti berfungsi dan statistiknya ikut terhapus. Tindakan ini tidak bisa dibatalkan.`, { ok: 'Hapus' }))) return; await api('links/' + encodeURIComponent(l.slug), { method: 'DELETE' }); toast('Tautan dihapus'); }
      close(); invalidate(); rerender();
    } catch (err) { toast(err.message); }
  });
}

// ---------- Beranda ----------
export async function homeView() {
  setView('<div class="empty"><span class="spin"></span></div>', 'Beranda');
  const [links, st] = await Promise.all([loadLinks(true), api('stats?days=30')]);
  const name = esc((state.me?.name || '').split(' ')[0]);
  const v = setView(`<div class="ph"><div><h1>Halo, ${name} 👋</h1><p class="mut" style="margin:4px 0 0">Ringkasan 30 hari terakhir.</p></div><a class="btn" href="#/analytics">Analitik lengkap</a></div>
<div class="kpis"><div class="kpi"><div class="l">Klik 30 hari</div><div class="v">${fmt(st.total)}</div></div><div class="kpi"><div class="l">Pindai QR (total)</div><div class="v">${fmt(st.qr)}</div></div><div class="kpi"><div class="l">Tautan aktif</div><div class="v">${fmt(links.filter((l) => !l.archived).length)}</div></div><div class="kpi"><div class="l">Halaman bio</div><div class="v">${fmt(Object.keys(st.pages || {}).length)}</div></div></div>
<div class="card" style="margin-bottom:16px"><h3 style="margin-top:0">Buat tautan cepat</h3><form id="hq" class="row" novalidate><input type="url" name="url" placeholder="Tempel alamat panjang di sini…" required aria-label="Alamat panjang" style="flex:3 1 260px"><button class="btn pri" style="flex:0 1 auto">Pendekkan</button></form><div id="hq-out"></div></div>
<div class="card" style="margin-bottom:16px"><h3 style="margin-top:0">Klik per hari</h3>${lineChart(st.days, 30)}</div>
<div class="grid2"><div class="card"><div class="row" style="justify-content:space-between;align-items:center"><h3 style="margin:0">Tautan teratas</h3><a class="small" href="#/links" style="flex:0 1 auto">Semua tautan →</a></div>${st.top.length && st.total ? bars(Object.fromEntries(st.top.filter((t) => t.clicks).map((t) => ['/' + t.slug, t.clicks]))) : '<p class="mut small">Belum ada klik dalam 30 hari terakhir.</p>'}</div>
<div class="card"><h3 style="margin-top:0">Negara</h3>${countryBars(st.ctry)}</div></div>
<div class="card" style="margin-top:16px"><h3 style="margin-top:0">Klik terbaru</h3>${recentTable(st.recent.slice(0, 10), true)}</div>
${links.length ? '' : `<div class="card" style="margin-top:16px"><h3 style="margin-top:0">Mulai dari sini</h3><ol class="small"><li>Buat tautan pertama dengan akhiran yang mudah dibaca, misalnya <span class="mono">/ppdb-2027</span>.</li><li>Unduh QR code-nya untuk poster atau undangan.</li><li>Buat <a href="#/pages">halaman bio</a> untuk semua tautan penting Anda.</li></ol></div>`}`, 'Beranda');
  $('#hq', v).onsubmit = async (e) => {
    e.preventDefault(); const f = e.target; const btn = f.querySelector('button'); const out = $('#hq-out', v);
    if (!f.url.value.trim()) return toast('Tempel alamat panjang terlebih dahulu.');
    busy(btn, true);
    try { const d = await api('links', { method: 'POST', body: { url: f.url.value } }); invalidate(); f.reset();
      out.innerHTML = `<div class="alert ok" style="display:flex;gap:10px;align-items:center;flex-wrap:wrap"><b class="mono" style="flex:1 1 200px;word-break:break-all">${esc(d.short)}</b><button class="btn sm" id="hq-c">Salin</button><a class="btn sm" href="#/link/${encodeURIComponent(d.link.slug)}">Detail & QR</a></div>${d.link.level === 'waspada' ? `<div class="alert warn">Tujuan ini ditandai waspada, jadi pengunjung akan melihat halaman pratinjau dahulu: ${esc((d.link.reasons || []).join(' '))}</div>` : ''}`;
      $('#hq-c', out).onclick = () => copy(d.short); copy(d.short);
    } catch (err) { out.innerHTML = `<div class="alert bad">${esc(err.message)}</div>`; }
    busy(btn, false);
  };
}

// ---------- Daftar tautan ----------
export async function linksView(params) {
  setView('<div class="empty"><span class="spin"></span></div>', 'Tautan');
  const links = await loadLinks(true);
  const tags = [...new Set(links.flatMap((l) => l.tags || []))].sort();
  const f = { q: params.get('q') || '', filter: params.get('f') || 'aktif', tag: params.get('tag') || '', sort: 'new' };
  const v = setView(`<div class="ph"><div><h1>Tautan</h1><p class="mut" style="margin:4px 0 0">${fmt(links.length)} tautan</p></div><div class="row" style="flex:0 1 auto;gap:8px"><a class="btn" href="#/bulk">Buat massal</a><a class="btn" href="/api/links/export.csv" download>Ekspor CSV</a><a class="btn pri" href="#/new">＋ Buat tautan</a></div></div>
<div class="card flat" style="padding:14px;margin-bottom:14px"><div class="row" style="align-items:center"><input type="search" id="lq" placeholder="Cari judul, akhiran, tujuan atau label…" value="${esc(f.q)}" aria-label="Cari tautan" style="flex:3 1 240px">
<select id="lf" aria-label="Saring" style="flex:1 1 150px"><option value="aktif">Aktif</option><option value="fav">Favorit</option><option value="arsip">Diarsipkan</option><option value="semua">Semua</option><option value="waspada">Ditandai waspada</option><option value="kedaluwarsa">Kedaluwarsa</option></select>
<select id="lt" aria-label="Label" style="flex:1 1 150px"><option value="">Semua label</option>${tags.map((t) => `<option value="${esc(t)}">#${esc(t)}</option>`).join('')}</select>
<select id="ls" aria-label="Urutkan" style="flex:1 1 150px"><option value="new">Terbaru</option><option value="old">Terlama</option><option value="clicks">Klik terbanyak</option><option value="az">Judul A–Z</option></select></div></div>
<div class="card flat" style="padding:0" id="list"></div>`, 'Tautan');
  $('#lf', v).value = f.filter; $('#lt', v).value = f.tag;
  const draw = () => {
    const q = f.q.toLowerCase(); const now = Date.now();
    let arr = links.filter((l) => {
      if (f.filter === 'aktif' && l.archived) return false;
      if (f.filter === 'fav' && !l.favorite) return false;
      if (f.filter === 'arsip' && !l.archived) return false;
      if (f.filter === 'waspada' && l.level !== 'waspada') return false;
      if (f.filter === 'kedaluwarsa' && !(l.expiresAt && l.expiresAt < now)) return false;
      if (f.tag && !(l.tags || []).includes(f.tag)) return false;
      if (q && ![l.slug, l.title, l.url, ...(l.tags || []), l.campaign].join(' ').toLowerCase().includes(q)) return false;
      return true;
    });
    arr.sort(f.sort === 'old' ? (a, b) => a.createdAt - b.createdAt : f.sort === 'clicks' ? (a, b) => b.clicks - a.clicks : f.sort === 'az' ? (a, b) => (a.title || a.slug).localeCompare(b.title || b.slug, 'id') : (a, b) => (b.favorite - a.favorite) || b.createdAt - a.createdAt);
    $('#list', v).innerHTML = arr.length ? arr.slice(0, 500).map(linkRow).join('') : `<div class="empty"><div class="ic">🔗</div>${links.length ? 'Tidak ada tautan yang cocok.' : 'Belum ada tautan.'}<br><a class="btn pri" href="#/new" style="margin-top:12px">Buat tautan pertama</a></div>`;
  };
  $('#lq', v).oninput = (e) => { f.q = e.target.value; draw(); };
  $('#lf', v).onchange = (e) => { f.filter = e.target.value; draw(); };
  $('#lt', v).onchange = (e) => { f.tag = e.target.value; draw(); };
  $('#ls', v).onchange = (e) => { f.sort = e.target.value; draw(); };
  bindRows($('#list', v), links, () => linksView(params));
  draw();
}

// ---------- Formulir tautan ----------
const toLocal = (t) => { if (!t) return ''; const d = new Date(t); const p = (n) => String(n).padStart(2, '0'); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`; };
export async function linkFormView(slug, params) {
  setView('<div class="empty"><span class="spin"></span></div>', slug ? 'Ubah tautan' : 'Buat tautan');
  let l = {};
  const dup = params.get('dup');
  if (slug || dup) { const d = await api('links/' + encodeURIComponent(slug || dup) + '?days=1'); l = d.link; if (dup) { l = { ...l, slug: '', title: (l.title || '') + ' (salinan)' }; } }
  const edit = !!slug; const host = state.origin.replace(/^https?:\/\//, '') + '/';
  const g = (l.routes?.geo || []).map((x) => `${x.c} ${x.url}`).join('\n');
  const v = setView(`<div class="ph"><div><a class="small" href="${edit ? `#/link/${encodeURIComponent(slug)}` : '#/links'}">← Kembali</a><h1>${edit ? 'Ubah tautan' : 'Buat tautan baru'}</h1></div></div>
<form id="lform" novalidate><div class="grid2" style="grid-template-columns:minmax(0,1.5fr) minmax(0,1fr);align-items:start"><div>
<div class="card" style="margin-bottom:16px"><h3 style="margin-top:0">Tujuan</h3>
<div class="field"><label for="f-url">Alamat tujuan (URL panjang)</label><input id="f-url" name="url" type="url" required placeholder="https://contoh.sch.id/formulir-pendaftaran" value="${esc(l.url || params.get('url') || '')}"><div id="f-check" class="hint">Alamat diperiksa otomatis untuk keamanan.</div></div>
<div class="field"><label for="f-title">Judul (opsional)</label><input id="f-title" name="title" type="text" maxlength="140" value="${esc(l.title || '')}" placeholder="Misalnya: Formulir PPDB 2027"></div>
<div class="field"><label for="f-slug">Akhiran tautan</label><div class="prefix"><span title="${esc(host)}">${esc(host)}</span><input id="f-slug" name="slug" type="text" maxlength="64" value="${esc(l.slug || '')}" placeholder="${edit ? '' : 'kosongkan untuk acak'}" autocapitalize="off" autocomplete="off" spellcheck="false"></div><div id="f-slugmsg" class="hint">Gunakan kata yang jelas, misalnya <span class="mono">ppdb-2027</span>. Huruf, angka, - dan _.${edit ? ' Mengganti akhiran membuat alamat lama berhenti berfungsi.' : ''}</div></div>
<div class="row"><div class="field"><label for="f-tags">Label</label><input id="f-tags" name="tags" type="text" value="${esc((l.tags || []).join(', '))}" placeholder="sekolah, pengumuman"><span class="hint">Pisahkan dengan koma.</span></div><div class="field"><label for="f-camp">Kampanye</label><input id="f-camp" name="campaign" type="text" maxlength="60" value="${esc(l.campaign || '')}" list="camps" placeholder="PPDB 2027"><datalist id="camps"></datalist></div></div>
<div class="field"><label for="f-notes">Catatan pribadi</label><textarea id="f-notes" name="notes" maxlength="500" style="min-height:70px">${esc(l.notes || '')}</textarea></div></div>
<div class="card" style="margin-bottom:16px"><h3 style="margin-top:0">Keamanan dan akses</h3>
<label class="check" style="margin-bottom:12px"><input type="checkbox" name="preview" ${l.preview ? 'checked' : ''}> Tampilkan halaman pratinjau tujuan sebelum dialihkan</label>
<div class="field"><label for="f-pass">Kata sandi${l.hasPassword ? ' (sudah diatur)' : ''}</label><input id="f-pass" name="password" type="text" autocomplete="off" maxlength="100" placeholder="${l.hasPassword ? 'Isi untuk mengganti, kosongkan agar tetap' : 'Opsional'}">${l.hasPassword ? '<label class="check" style="margin-top:6px"><input type="checkbox" name="nopass"> Hapus kata sandi</label>' : ''}</div>
<div class="row"><div class="field"><label for="f-exp">Kedaluwarsa pada</label><input id="f-exp" name="expiresAt" type="datetime-local" value="${toLocal(l.expiresAt)}"></div><div class="field"><label for="f-max">Batas jumlah klik</label><input id="f-max" name="maxClicks" type="number" min="1" value="${l.maxClicks || ''}" placeholder="Tanpa batas">${edit && l.maxClicks ? `<span class="hint">Terpakai ${fmt(l.used)} klik. <label class="check" style="display:inline-flex"><input type="checkbox" name="resetUsed"> Ulang hitungan</label></span>` : ''}</div></div>
<div class="field"><label for="f-expurl">Alihkan ke sini setelah kedaluwarsa (opsional)</label><input id="f-expurl" name="expiredUrl" type="url" value="${esc(l.expiredUrl || '')}" placeholder="https://contoh.sch.id/pendaftaran-ditutup"></div></div>
<div class="card" style="margin-bottom:16px"><details ${l.utm ? 'open' : ''}><summary style="cursor:pointer;font-weight:700">Parameter UTM (pelacakan kampanye)</summary><div style="margin-top:12px">
<div class="row"><div class="field"><label for="u-s">utm_source</label><input id="u-s" name="utm_source" value="${esc(l.utm?.source || '')}" placeholder="instagram"></div><div class="field"><label for="u-m">utm_medium</label><input id="u-m" name="utm_medium" value="${esc(l.utm?.medium || '')}" placeholder="bio"></div></div>
<div class="row"><div class="field"><label for="u-c">utm_campaign</label><input id="u-c" name="utm_campaign" value="${esc(l.utm?.campaign || '')}" placeholder="ppdb2027"></div><div class="field"><label for="u-t">utm_term</label><input id="u-t" name="utm_term" value="${esc(l.utm?.term || '')}"></div><div class="field"><label for="u-ct">utm_content</label><input id="u-ct" name="utm_content" value="${esc(l.utm?.content || '')}"></div></div>
<div class="hint">Tujuan akhir: <span class="mono" id="u-prev" style="word-break:break-all"></span></div></div></details></div>
<div class="card" style="margin-bottom:16px"><details ${l.routes ? 'open' : ''}><summary style="cursor:pointer;font-weight:700">Arahkan berbeda per perangkat atau negara</summary><div style="margin-top:12px">
<div class="field"><label for="r-ios">iPhone / iPad</label><input id="r-ios" name="r_ios" type="url" value="${esc(l.routes?.ios || '')}" placeholder="https://apps.apple.com/…"></div>
<div class="field"><label for="r-and">Android</label><input id="r-and" name="r_android" type="url" value="${esc(l.routes?.android || '')}" placeholder="https://play.google.com/…"></div>
<div class="field"><label for="r-desk">Komputer</label><input id="r-desk" name="r_desktop" type="url" value="${esc(l.routes?.desktop || '')}"></div>
<div class="field"><label for="r-geo">Per negara</label><textarea id="r-geo" name="r_geo" placeholder="MY https://contoh.my&#10;SG https://contoh.sg" style="min-height:70px">${esc(g)}</textarea><span class="hint">Satu baris per negara: kode 2 huruf, spasi, alamat.</span></div></div></details></div>
</div><div style="position:sticky;top:80px">
<div class="card"><h3 style="margin-top:0">Pratinjau</h3><div class="qrprev" id="f-qr" style="min-height:200px"></div><p class="mono small center" id="f-short" style="word-break:break-all;margin:10px 0 0"></p>
<div id="f-err"></div><button class="btn pri block lg" type="submit" style="margin-top:12px">${edit ? 'Simpan perubahan' : 'Buat tautan'}</button>${edit ? '' : '<p class="tiny mut center" style="margin-bottom:0">Gaya QR bisa diatur setelah tautan dibuat.</p>'}</div></div></div></form>`, edit ? 'Ubah tautan' : 'Buat tautan');
  const form = $('#lform', v);
  const camps = [...new Set((state.links || []).map((x) => x.campaign).filter(Boolean))]; $('#camps', v).innerHTML = camps.map((c) => `<option value="${esc(c)}">`).join('');
  const preview = () => {
    const s = form.slug.value.trim() || (edit ? slug : 'akhiran-acak');
    $('#f-short', v).textContent = host + s;
    try { $('#f-qr', v).innerHTML = svgFor(state.origin + '/' + s, l.qr || {}, 220).svg; } catch {}
    try { const u = new URL(form.url.value); for (const k of ['source', 'medium', 'campaign', 'term', 'content']) if (form['utm_' + k].value) u.searchParams.set('utm_' + k, form['utm_' + k].value); $('#u-prev', v).textContent = u.toString(); } catch { $('#u-prev', v).textContent = '–'; }
  };
  let st1, st2;
  form.slug.addEventListener('input', () => {
    preview(); clearTimeout(st1); const s = form.slug.value.trim(); const m = $('#f-slugmsg', v);
    if (!s || s === slug) { m.className = 'hint'; m.textContent = edit ? 'Akhiran saat ini.' : 'Kosongkan untuk akhiran acak.'; return; }
    m.className = 'hint'; m.textContent = 'Memeriksa…';
    st1 = setTimeout(async () => { try { const d = await api('slug-available?s=' + encodeURIComponent(s)); if (form.slug.value.trim() !== s) return; m.className = d.available ? 'hint ok-t' : 'hint bad-t'; m.textContent = d.available ? '✓ Tersedia' : (d.error || '✕ Sudah dipakai'); } catch {} }, 350);
  });
  form.url.addEventListener('input', () => {
    preview(); clearTimeout(st2); const u = form.url.value.trim(); const m = $('#f-check', v);
    if (!u) { m.className = 'hint'; m.textContent = 'Alamat diperiksa otomatis untuk keamanan.'; return; }
    st2 = setTimeout(async () => { try { const d = await api('check-url', { method: 'POST', body: { url: u } }); if (form.url.value.trim() !== u) return; if (!d.ok) { m.className = 'hint bad-t'; m.textContent = '✕ ' + d.error; } else if (d.level === 'waspada') { m.className = 'hint warn-t'; m.textContent = '⚠ Ditandai waspada, pengunjung akan melihat pratinjau dulu: ' + d.reasons.join(' '); } else { m.className = 'hint ok-t'; m.textContent = '✓ Lolos pemeriksaan keamanan.'; } } catch {} }, 500);
  });
  form.addEventListener('input', (e) => { if (/^utm_/.test(e.target.name)) preview(); });
  preview(); if (form.url.value) form.url.dispatchEvent(new Event('input'));
  form.onsubmit = async (e) => {
    e.preventDefault(); const btn = form.querySelector('[type=submit]'); const err = $('#f-err', v); err.innerHTML = '';
    if (!form.url.value.trim()) { err.innerHTML = '<div class="alert bad">Isi alamat tujuan.</div>'; form.url.focus(); return; }
    const geo = form.r_geo.value.split('\n').map((x) => x.trim()).filter(Boolean).map((x) => { const [c, ...u] = x.split(/\s+/); return { c, url: u.join('') }; });
    const body = { url: form.url.value.trim(), title: form.title.value, tags: form.tags.value, campaign: form.campaign.value, notes: form.notes.value, preview: form.preview.checked,
      expiresAt: form.expiresAt.value ? new Date(form.expiresAt.value).getTime() : null, maxClicks: form.maxClicks.value || null, expiredUrl: form.expiredUrl.value.trim() || null,
      utm: { source: form.utm_source.value, medium: form.utm_medium.value, campaign: form.utm_campaign.value, term: form.utm_term.value, content: form.utm_content.value },
      routes: { ios: form.r_ios.value.trim(), android: form.r_android.value.trim(), desktop: form.r_desktop.value.trim(), geo } };
    if (form.password.value) body.password = form.password.value; else if (form.nopass?.checked) body.password = ''; 
    if (form.resetUsed?.checked) body.resetUsed = true;
    const s = form.slug.value.trim(); if (!edit ? s : s && s !== slug) body.slug = s;
    if (!edit && dup && l.qr) body.qr = l.qr;
    if (body.expiresAt && body.expiresAt < Date.now()) { err.innerHTML = '<div class="alert bad">Waktu kedaluwarsa sudah lewat. Pilih waktu di masa depan.</div>'; return; }
    busy(btn, true);
    try {
      const d = edit ? await api('links/' + encodeURIComponent(slug), { method: 'PATCH', body }) : await api('links', { method: 'POST', body });
      invalidate(); toast(edit ? 'Perubahan disimpan' : 'Tautan dibuat dan disalin'); if (!edit) copy(d.short);
      location.hash = '#/link/' + encodeURIComponent(d.link.slug);
    } catch (e2) { err.innerHTML = `<div class="alert bad">${esc(e2.message)}</div>`; busy(btn, false); }
  };
}

// ---------- Detail tautan ----------
export async function linkDetailView(slug, params) {
  setView('<div class="empty"><span class="spin"></span></div>', 'Detail tautan');
  let days = Number(params.get('days')) || 30; let tab = params.get('tab') || 'stat';
  let d = await api(`links/${encodeURIComponent(slug)}?days=${days}`);
  const l = d.link; const s = d.short;
  const v = setView(`<div class="ph"><div style="min-width:0;flex:1 1 300px"><a class="small" href="#/links">← Semua tautan</a><h1 style="word-break:break-word">${esc(l.title || hostOf(l.url))}</h1>
<div class="row" style="align-items:center;gap:8px;margin-top:6px"><a class="mono" href="${esc(s)}" target="_blank" rel="noopener" style="font-weight:700;flex:0 1 auto;word-break:break-all">${esc(s.replace(/^https?:\/\//, ''))}</a><button class="btn sm" id="d-copy" style="flex:0 0 auto">Salin</button><button class="btn sm ghost" id="d-share" style="flex:0 0 auto">Bagikan</button></div>
<div class="u small mut" style="word-break:break-all;margin-top:6px">↳ <a href="${esc(l.url)}" target="_blank" rel="noopener noreferrer">${esc(l.url)}</a></div>
<div class="row" style="gap:6px;margin-top:8px;align-items:center">${levelBadge(l.level)}${l.hasPassword ? '<span class="badge info" style="flex:0">🔒 Sandi</span>' : ''}${l.preview ? '<span class="badge info" style="flex:0">👁 Pratinjau</span>' : ''}${l.disabled ? `<span class="badge bad" style="flex:0">Dinonaktifkan: ${esc(l.disabled.reason || '')}</span>` : ''}<span class="tiny mut" style="flex:0 1 auto">Dibuat ${fmtDate(l.createdAt)}${l.expiresAt ? ` · berlaku s.d. ${new Date(l.expiresAt).toLocaleString('id-ID')}` : ''}${l.maxClicks ? ` · ${fmt(l.used)}/${fmt(l.maxClicks)} klik` : ''}</span></div></div>
<div class="row" style="flex:0 1 auto;gap:8px"><a class="btn" href="#/edit/${encodeURIComponent(l.slug)}">Ubah</a><button class="btn ghost" id="d-more">⋯</button></div></div>
${l.reasons?.length ? `<div class="alert warn"><b>Ditandai waspada.</b> Pengunjung melihat halaman pratinjau dulu. Alasan: ${esc(l.reasons.join(' '))}</div>` : ''}
<div class="kpis"><div class="kpi"><div class="l">Total klik</div><div class="v">${fmt(l.clicks)}</div></div><div class="kpi"><div class="l">Klik ${days} hari</div><div class="v" id="k-range">${fmt(d.stats.total)}</div></div><div class="kpi"><div class="l">Pindai QR</div><div class="v">${fmt(l.qrScans)}</div></div><div class="kpi"><div class="l">Negara</div><div class="v">${fmt(Object.keys(d.stats.ctry).length)}</div></div></div>
<div class="tabs" role="tablist"><button data-tab="stat">Statistik</button><button data-tab="qr">QR code</button><button data-tab="info">Info & keamanan</button></div><div id="tabc"></div>`, l.title || l.slug);
  $('#d-copy', v).onclick = () => copy(s); $('#d-share', v).onclick = () => share(s, l.title || 'Tautan');
  $('#d-more', v).onclick = () => moreMenu(l, () => { if (location.hash.startsWith('#/link/')) linkDetailView(slug, params); });
  const showTab = async (t) => {
    tab = t; $$('.tabs button', v).forEach((b) => b.classList.toggle('on', b.dataset.tab === t));
    const c = $('#tabc', v);
    if (t === 'stat') {
      c.innerHTML = `<div class="row" style="justify-content:flex-end;margin-bottom:12px"><select id="d-days" aria-label="Rentang waktu" style="flex:0 1 200px"><option value="7">7 hari</option><option value="30">30 hari</option><option value="90">90 hari</option><option value="365">1 tahun</option></select></div>${statBlocks(d.stats, days)}<div class="card" style="margin-top:16px"><h3 style="margin-top:0">Klik terbaru</h3>${recentTable(d.stats.recent)}</div>`;
      $('#d-days', c).value = String(days);
      $('#d-days', c).onchange = async (e) => { days = Number(e.target.value); d = await api(`links/${encodeURIComponent(slug)}?days=${days}`); $('#k-range', v).textContent = fmt(d.stats.total); $('#k-range', v).previousElementSibling.textContent = `Klik ${days} hari`; showTab('stat'); };
    } else if (t === 'qr') {
      c.innerHTML = '<div class="card" id="studio"></div>';
      mountStudio($('#studio', c), { getText: () => s + '?qr=1', opts: l.qr || {}, fileName: `qr-${l.slug}`, note: 'QR ini berisi tautan pendek Anda, jadi tujuannya bisa diubah kapan saja tanpa mencetak ulang.',
        onSave: async (qr) => { await api('links/' + encodeURIComponent(l.slug), { method: 'PATCH', body: { qr } }); l.qr = qr; invalidate(); } });
    } else {
      c.innerHTML = `<div class="grid2"><div class="card"><h3 style="margin-top:0">Cara pengunjung memeriksa tautan ini</h3><p class="small">Tambahkan tanda <b>+</b> di akhir tautan untuk melihat tujuan tanpa langsung membukanya:</p><p class="mono" style="word-break:break-all">${esc(s)}+</p><a class="btn sm" href="${esc(s)}+" target="_blank" rel="noopener">Buka halaman pratinjau</a></div>
<div class="card"><h3 style="margin-top:0">Periksa tujuan sekarang</h3><p class="small mut">Ringkas membuka alamat tujuan dari server dan mengikuti pengalihannya untuk memastikan tujuan masih aktif.</p><button class="btn sm" id="d-probe">Periksa tujuan</button><div id="d-probe-out"></div></div>
${l.notes ? `<div class="card"><h3 style="margin-top:0">Catatan</h3><p class="small" style="white-space:pre-wrap">${esc(l.notes)}</p></div>` : ''}
${l.utm ? `<div class="card"><h3 style="margin-top:0">UTM</h3><p class="small mono" style="word-break:break-all">${esc(Object.entries(l.utm).map(([k, x]) => `utm_${k}=${x}`).join(' · '))}</p></div>` : ''}
${l.routes ? `<div class="card"><h3 style="margin-top:0">Rute khusus</h3><ul class="small">${['ios', 'android', 'desktop'].filter((k) => l.routes[k]).map((k) => `<li><b>${{ ios: 'iPhone/iPad', android: 'Android', desktop: 'Komputer' }[k]}:</b> <span style="word-break:break-all">${esc(l.routes[k])}</span></li>`).join('')}${(l.routes.geo || []).map((x) => `<li><b>${esc(x.c)}:</b> <span style="word-break:break-all">${esc(x.url)}</span></li>`).join('')}</ul></div>` : ''}</div>`;
      $('#d-probe', c).onclick = async (e) => { const b = e.target; busy(b, true); const o = $('#d-probe-out', c); try { const r = await api(`links/${encodeURIComponent(l.slug)}/probe`, { method: 'POST' }); o.innerHTML = r.ok ? `<div class="alert ok">Tujuan aktif (kode ${esc(r.status)}). Alamat akhir: <span style="word-break:break-all">${esc(r.final)}</span>${r.hops ? ` setelah ${r.hops} pengalihan` : ''}.</div>` : `<div class="alert warn">${esc(r.error || `Situs tujuan menjawab dengan kode ${r.status}, jadi halamannya mungkin sudah tidak ada.`)}</div>`; } catch (err) { o.innerHTML = `<div class="alert bad">${esc(err.message)}</div>`; } busy(b, false); };
    }
  };
  $$('.tabs button', v).forEach((b) => b.onclick = () => showTab(b.dataset.tab));
  showTab(tab);
}
