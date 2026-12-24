// Buat massal, analitik, kampanye, pengaturan dan admin.
import { $, $$, api, esc, toast, copy, busy, fmt, fmtDate, setTheme } from './common.js';
import { state, setView, modal, confirmBox, statBlocks, recentTable, bars, levelBadge } from './app-core.js';
import { invalidate, loadLinks } from './app-links.js';

// ---------- Buat massal ----------
function parseCsvLine(line) { const out = []; let cur = '', q = false; for (let i = 0; i < line.length; i++) { const ch = line[i]; if (q) { if (ch === '"' && line[i + 1] === '"') { cur += '"'; i++; } else if (ch === '"') q = false; else cur += ch; } else if (ch === '"') q = true; else if (ch === ',' || ch === ';' || ch === '\t') { out.push(cur); cur = ''; } else cur += ch; } out.push(cur); return out.map((x) => x.trim()); }
export function bulkView() {
  const v = setView(`<div class="ph"><div><h1>Buat tautan massal</h1><p class="mut" style="margin:4px 0 0">Hingga 100 alamat sekaligus. Setiap alamat tetap diperiksa keamanannya.</p></div></div>
<div class="card" style="margin-bottom:16px"><form id="bform" novalidate>
<div class="field"><label for="b-in">Satu alamat per baris</label><textarea id="b-in" style="min-height:180px" placeholder="https://contoh.sch.id/formulir&#10;https://contoh.sch.id/jadwal, Jadwal ujian, jadwal-ujian"></textarea><span class="hint">Format per baris: <span class="mono">alamat, judul, akhiran</span> (judul dan akhiran opsional). Bisa juga unggah CSV dengan kolom yang sama.</span></div>
<div class="row"><div class="field"><label for="b-file">Unggah CSV</label><input type="file" id="b-file" accept=".csv,text/csv,text/plain"></div><div class="field"><label for="b-tags">Label untuk semua</label><input id="b-tags" placeholder="ujian, kelas-9"></div><div class="field"><label for="b-camp">Kampanye</label><input id="b-camp" maxlength="60"></div></div>
<button class="btn pri" type="submit">Buat semua tautan</button></form></div><div id="b-out"></div>`, 'Buat massal');
  $('#b-file', v).onchange = async (e) => { const f = e.target.files[0]; if (!f) return; if (f.size > 1e6) return toast('File maksimal 1 MB.'); const t = await f.text(); const lines = t.replace(/^﻿/, '').split(/\r?\n/).filter((x) => x.trim()); const first = parseCsvLine(lines[0] || '')[0] || ''; $('#b-in', v).value = (/^https?:|\./.test(first) ? lines : lines.slice(1)).join('\n'); toast(`${Math.min(100, lines.length)} baris dimuat`); };
  $('#bform', v).onsubmit = async (e) => {
    e.preventDefault(); const btn = e.target.querySelector('[type=submit]');
    const items = $('#b-in', v).value.split(/\r?\n/).map((x) => x.trim()).filter(Boolean).map((line) => { const [url, title, slug] = parseCsvLine(line); return { url, title, slug }; }).filter((x) => x.url);
    if (!items.length) return toast('Isi minimal satu alamat.');
    if (items.length > 100) toast('Hanya 100 baris pertama yang diproses.');
    busy(btn, true, 'Membuat…');
    try {
      const d = await api('links/bulk', { method: 'POST', body: { items: items.slice(0, 100), tags: $('#b-tags', v).value, campaign: $('#b-camp', v).value } }); invalidate();
      const ok = d.results.filter((r) => r.ok);
      $('#b-out', v).innerHTML = `<div class="card"><div class="row" style="justify-content:space-between;align-items:center"><h3 style="margin:0;flex:1 1 auto">${ok.length} berhasil, ${d.results.length - ok.length} gagal</h3>${ok.length ? '<button class="btn sm" id="b-copy" style="flex:0 1 auto">Salin semua tautan</button><button class="btn sm" id="b-csv" style="flex:0 1 auto">Unduh CSV</button>' : ''}</div>
<div class="tablewrap"><table class="t"><thead><tr><th>Alamat asal</th><th>Hasil</th></tr></thead><tbody>${d.results.map((r) => `<tr><td style="word-break:break-all">${esc(r.input)}</td><td>${r.ok ? `<a class="mono" href="#/link/${encodeURIComponent(r.slug)}">${esc(r.short.replace(/^https?:\/\//, ''))}</a> ${r.level === 'waspada' ? '<span class="badge warn">Waspada</span>' : ''}` : `<span class="badge bad">Gagal</span> <span class="small">${esc(r.error)}</span>`}</td></tr>`).join('')}</tbody></table></div></div>`;
      $('#b-copy', v)?.addEventListener('click', () => copy(ok.map((r) => r.short).join('\n')));
      $('#b-csv', v)?.addEventListener('click', () => { const csv = '﻿alamat_asal,tautan_pendek\r\n' + ok.map((r) => `"${r.input.replace(/"/g, '""')}",${r.short}`).join('\r\n'); const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' })); a.download = 'hasil-massal-ringkas.csv'; a.click(); });
    } catch (err) { $('#b-out', v).innerHTML = `<div class="alert bad">${esc(err.message)}</div>`; }
    busy(btn, false);
  };
}

// ---------- Analitik ----------
export async function analyticsView(params) {
  setView('<div class="empty"><span class="spin"></span></div>', 'Analitik');
  const days = Number(params.get('days')) || 30, tag = params.get('tag') || '', camp = params.get('campaign') || '';
  const qs = new URLSearchParams({ days }); if (tag) qs.set('tag', tag); if (camp) qs.set('campaign', camp);
  const [st, links] = await Promise.all([api('stats?' + qs), loadLinks()]);
  const tags = [...new Set(links.flatMap((l) => l.tags || []))].sort(); const camps = [...new Set(links.map((l) => l.campaign).filter(Boolean))].sort();
  const v = setView(`<div class="ph"><div><h1>Analitik</h1><p class="mut" style="margin:4px 0 0">${fmt(st.total)} klik dari ${fmt(st.linkCount)} tautan dalam ${days} hari. Klik baru tampil beberapa detik setelah terjadi.</p></div>
<div class="row" style="flex:0 1 560px;gap:8px"><select id="a-d" aria-label="Rentang waktu"><option value="7">7 hari</option><option value="30">30 hari</option><option value="90">90 hari</option><option value="365">1 tahun</option></select><select id="a-t" aria-label="Label"><option value="">Semua label</option>${tags.map((t) => `<option value="${esc(t)}">#${esc(t)}</option>`).join('')}</select><select id="a-c" aria-label="Kampanye"><option value="">Semua kampanye</option>${camps.map((t) => `<option value="${esc(t)}">${esc(t)}</option>`).join('')}</select></div></div>
<div class="kpis"><div class="kpi"><div class="l">Klik</div><div class="v">${fmt(st.total)}</div></div><div class="kpi"><div class="l">Pindai QR (total)</div><div class="v">${fmt(st.qr)}</div></div><div class="kpi"><div class="l">Rata-rata per hari</div><div class="v">${fmt(Math.round(st.total / days))}</div></div><div class="kpi"><div class="l">Negara</div><div class="v">${fmt(Object.keys(st.ctry).length)}</div></div></div>
${statBlocks(st, days)}
<div class="grid2" style="margin-top:16px"><div class="card"><h3 style="margin-top:0">Tautan teratas</h3>${st.top.filter((t) => t.clicks).length ? `<div class="tablewrap"><table class="t"><thead><tr><th>Tautan</th><th>Klik</th></tr></thead><tbody>${st.top.filter((t) => t.clicks).map((t) => `<tr><td><a href="#/link/${encodeURIComponent(t.slug)}" class="mono">/${esc(t.slug)}</a><div class="tiny mut">${esc(t.title || '')}</div></td><td><b>${fmt(t.clicks)}</b></td></tr>`).join('')}</tbody></table></div>` : '<p class="mut small">Belum ada klik.</p>'}</div>
<div class="card"><h3 style="margin-top:0">Halaman bio</h3>${Object.keys(st.pages).length ? bars(Object.fromEntries(Object.entries(st.pages).map(([h, p]) => ['/p/' + h, p.views || 0])), { empty: 'Belum ada kunjungan.' }) : '<p class="mut small">Belum ada halaman bio.</p>'}</div></div>
<div class="card" style="margin-top:16px"><h3 style="margin-top:0">Klik terbaru</h3>${recentTable(st.recent, true)}</div>`, 'Analitik');
  $('#a-d', v).value = String(days); $('#a-t', v).value = tag; $('#a-c', v).value = camp;
  const go = () => { const p = new URLSearchParams({ days: $('#a-d', v).value }); if ($('#a-t', v).value) p.set('tag', $('#a-t', v).value); if ($('#a-c', v).value) p.set('campaign', $('#a-c', v).value); location.hash = '#/analytics?' + p; };
  ['#a-d', '#a-t', '#a-c'].forEach((id) => $(id, v).onchange = go);
}

// ---------- Kampanye ----------
export async function campaignsView() {
  setView('<div class="empty"><span class="spin"></span></div>', 'Kampanye');
  const [st, links] = await Promise.all([api('stats?days=365'), loadLinks(true)]);
  const v = setView(`<div class="ph"><div><h1>Kampanye</h1><p class="mut" style="margin:4px 0 0">Kelompokkan tautan per kegiatan, misalnya PPDB atau lomba, lalu bandingkan hasilnya.</p></div><a class="btn pri" href="#/new">＋ Tautan untuk kampanye</a></div>
${st.campaigns.length ? `<div class="grid3">${st.campaigns.map((c) => `<div class="card"><h3 style="margin-top:0">🎯 ${esc(c.name)}</h3><div class="kpis" style="grid-template-columns:1fr 1fr;margin:0 0 10px"><div class="kpi"><div class="l">Tautan</div><div class="v">${fmt(c.links)}</div></div><div class="kpi"><div class="l">Klik</div><div class="v">${fmt(c.clicks)}</div></div></div><a class="btn sm" href="#/analytics?days=90&campaign=${encodeURIComponent(c.name)}">Lihat analitik</a></div>`).join('')}</div>` : '<div class="card empty"><div class="ic">🎯</div>Belum ada kampanye. Isi kolom <b>Kampanye</b> saat membuat atau mengubah tautan.</div>'}
<div class="card" style="margin-top:16px"><h3 style="margin-top:0">Pembuat UTM cepat</h3><p class="small mut">Tambahkan parameter UTM ke alamat mana pun untuk dilacak di Google Analytics.</p>
<div class="field"><label for="ub-u">Alamat</label><input id="ub-u" type="url" placeholder="https://contoh.sch.id"></div><div class="row"><div class="field"><label for="ub-s">Sumber</label><input id="ub-s" placeholder="whatsapp"></div><div class="field"><label for="ub-m">Media</label><input id="ub-m" placeholder="grup"></div><div class="field"><label for="ub-c">Nama kampanye</label><input id="ub-c" placeholder="ppdb2027"></div></div>
<div class="alert info" style="word-break:break-all" id="ub-o">Isi alamat untuk melihat hasilnya.</div><div class="row"><button class="btn" id="ub-copy" style="flex:0 1 auto">Salin</button><button class="btn pri" id="ub-short" style="flex:0 1 auto">Pendekkan alamat ini</button></div></div>`, 'Kampanye');
  const out = () => { try { const u = new URL($('#ub-u', v).value.trim()); [['s', 'source'], ['m', 'medium'], ['c', 'campaign']].forEach(([a, b]) => { const x = $('#ub-' + a, v).value.trim(); if (x) u.searchParams.set('utm_' + b, x); }); return u.toString(); } catch { return ''; } };
  v.addEventListener('input', () => { $('#ub-o', v).textContent = out() || 'Isi alamat yang lengkap, misalnya https://contoh.sch.id'; });
  $('#ub-copy', v).onclick = () => (out() ? copy(out()) : toast('Isi alamat terlebih dahulu.'));
  $('#ub-short', v).onclick = () => { if (!out()) return toast('Isi alamat terlebih dahulu.'); location.hash = '#/new?url=' + encodeURIComponent(out()); };
  void links;
}

// ---------- Pengaturan ----------
export function settingsView() {
  const me = state.me;
  const bm = `javascript:(()=>{location.href='${state.origin}/app#/new?url='+encodeURIComponent(location.href)})()`;
  const v = setView(`<div class="ph"><div><h1>Pengaturan</h1></div></div>
<div class="grid2" style="align-items:start"><div>
<div class="card" style="margin-bottom:16px"><h3 style="margin-top:0">Profil</h3><form id="s-prof"><div class="field"><label for="s-n">Nama</label><input id="s-n" name="name" maxlength="60" value="${esc(me.name)}"></div><div class="field"><label for="s-em">Email</label><input id="s-em" type="email" value="${esc(me.email)}" disabled></div><p class="small mut">Paket: <b>${esc(me.plan)}</b> · Peran: <b>${me.role === 'admin' ? 'Admin' : 'Pengguna'}</b> · Bergabung ${fmtDate(me.createdAt)}</p><button class="btn pri">Simpan</button></form></div>
<div class="card" style="margin-bottom:16px"><h3 style="margin-top:0">Ganti kata sandi</h3><form id="s-pw"><div class="field"><label for="s-c">Kata sandi saat ini</label><input id="s-c" name="current" type="password" autocomplete="current-password"></div><div class="field"><label for="s-x">Kata sandi baru</label><input id="s-x" name="next" type="password" minlength="8" autocomplete="new-password"><span class="hint">Minimal 8 karakter. Perangkat lain akan otomatis keluar.</span></div><button class="btn pri">Ganti kata sandi</button></form></div>
<div class="card" style="margin-bottom:16px"><h3 style="margin-top:0">Tampilan</h3><div class="chips"><button class="chip" data-th="light">☀️ Terang</button><button class="chip" data-th="dark">🌙 Gelap</button></div></div>
<div class="card" style="margin-bottom:16px"><h3 style="margin-top:0">Tombol cepat di peramban</h3><p class="small mut">Seret tombol ini ke bilah markah peramban komputer. Saat membuka halaman mana pun, klik tombol itu untuk langsung membuat tautan pendeknya.</p><a class="btn" id="s-bm" href="#">🔗 Ringkas ini</a></div>
</div><div>
<div class="card" style="margin-bottom:16px"><h3 style="margin-top:0">Kunci API</h3><p class="small mut">Untuk aplikasi atau skrip Anda. Lihat <a href="/pengembang">dokumentasi API</a>.</p><div id="s-keys"></div><form id="s-newkey" class="row" style="margin-top:10px"><input name="name" maxlength="40" placeholder="Nama kunci, misalnya Situs sekolah" aria-label="Nama kunci API" style="flex:2 1 200px"><button class="btn" style="flex:0 1 auto">Buat kunci</button></form></div>
<div class="card" style="margin-bottom:16px"><h3 style="margin-top:0">Keamanan akun</h3><p class="small mut">Keluarkan akun dari semua perangkat lain, misalnya jika lupa keluar di komputer umum.</p><button class="btn" id="s-all">Keluar dari semua perangkat lain</button></div>
${me.role === 'admin' ? '' : `<div class="card" style="margin-bottom:16px"><h3 style="margin-top:0">Akses admin</h3><p class="small mut">Pengelola Ringkas bisa mengaktifkan panel admin dengan kode admin.</p><form id="s-adm" class="row"><input name="code" type="password" autocomplete="off" placeholder="Kode admin" aria-label="Kode admin" style="flex:2 1 180px"><button class="btn" style="flex:0 1 auto">Aktifkan</button></form></div>`}
<div class="card" style="margin-bottom:16px;border-color:color-mix(in srgb,var(--bad) 35%,var(--line))"><h3 style="margin-top:0">Hapus akun</h3><p class="small mut">Semua tautan, halaman bio, kunci API dan statistik dihapus permanen. Tautan yang sudah dibagikan berhenti berfungsi.</p><div class="row"><a class="btn" href="/api/links/export.csv" download style="flex:0 1 auto">Ekspor dulu ke CSV</a><button class="btn danger" id="s-del" style="flex:0 1 auto">Hapus akun saya</button></div></div>
</div></div>`, 'Pengaturan');
  $('#s-bm', v).setAttribute('href', bm); $('#s-bm', v).onclick = (e) => { e.preventDefault(); toast('Seret tombol ini ke bilah markah, jangan diklik di sini.'); };
  const th = () => $$('[data-th]', v).forEach((b) => b.classList.toggle('on', b.dataset.th === document.documentElement.getAttribute('data-theme')));
  $$('[data-th]', v).forEach((b) => b.onclick = () => { setTheme(b.dataset.th); th(); }); th();
  const keys = () => { $('#s-keys', v).innerHTML = state.me.apiKeys.length ? state.me.apiKeys.map((k) => `<div class="row" style="align-items:center;padding:8px 0;border-bottom:1px solid var(--line)"><div style="flex:1 1 auto"><b>${esc(k.name)}</b><div class="tiny mut mono">${esc(k.prefix)}… · dibuat ${fmtDate(k.createdAt)}</div></div><button class="btn sm danger" data-rk="${esc(k.id)}" style="flex:0 1 auto">Cabut</button></div>`).join('') : '<p class="small mut">Belum ada kunci API.</p>'; };
  keys();
  $('#s-keys', v).onclick = async (e) => { const b = e.target.closest('[data-rk]'); if (!b) return; if (!(await confirmBox('Cabut kunci API ini? Aplikasi yang memakainya akan berhenti bekerja.', { ok: 'Cabut' }))) return; try { await api('keys/' + b.dataset.rk, { method: 'DELETE' }); state.me.apiKeys = state.me.apiKeys.filter((k) => k.id !== b.dataset.rk); keys(); toast('Kunci dicabut'); } catch (err) { toast(err.message); } };
  $('#s-newkey', v).onsubmit = async (e) => { e.preventDefault(); const btn = e.target.querySelector('button'); busy(btn, true); try { const d = await api('keys', { method: 'POST', body: { name: e.target.name.value } }); const me2 = await api('me'); state.me = me2.user; keys(); e.target.reset();
    const { el } = modal(`<h2 style="margin-top:0;font-size:1.3rem">Kunci API baru</h2><div class="alert warn">Salin dan simpan kunci ini sekarang. Kunci hanya ditampilkan sekali.</div><p class="mono" style="word-break:break-all;background:var(--bg2);padding:12px;border-radius:10px">${esc(d.key)}</p><button class="btn pri" id="k-c">Salin kunci</button>`); $('#k-c', el).onclick = () => copy(d.key);
  } catch (err) { toast(err.message); } busy(btn, false); };
  $('#s-prof', v).onsubmit = async (e) => { e.preventDefault(); const btn = e.target.querySelector('button'); busy(btn, true); try { const d = await api('auth/profile', { method: 'PATCH', body: { name: e.target.name.value } }); state.me = d.user; $('#me-name').textContent = d.user.name; toast('Profil disimpan'); } catch (err) { toast(err.message); } busy(btn, false); };
  $('#s-pw', v).onsubmit = async (e) => { e.preventDefault(); const f = e.target; const btn = f.querySelector('button'); if (f.next.value.length < 8) return toast('Kata sandi baru minimal 8 karakter.'); busy(btn, true); try { await api('auth/password', { method: 'POST', body: { current: f.current.value, next: f.next.value } }); f.reset(); toast('Kata sandi diganti'); } catch (err) { toast(err.message); } busy(btn, false); };
  $('#s-all', v).onclick = async (e) => { if (!(await confirmBox('Keluarkan akun dari semua perangkat lain? Perangkat ini tetap masuk.', { ok: 'Keluarkan', danger: false }))) return; try { await api('auth/logout-all', { method: 'POST' }); toast('Perangkat lain sudah dikeluarkan'); } catch (err) { toast(err.message); } };
  $('#s-adm', v)?.addEventListener('submit', async (e) => { e.preventDefault(); const btn = e.target.querySelector('button'); busy(btn, true); try { const d = await api('auth/claim-admin', { method: 'POST', body: { code: e.target.code.value } }); state.me = d.user; $('#nav-admin').hidden = false; toast('Akses admin aktif'); settingsView(); } catch (err) { toast(err.message); busy(btn, false); } });
  $('#s-del', v).onclick = async () => { const pw = await confirmBox('Akun dan seluruh data akan dihapus permanen. Masukkan kata sandi untuk melanjutkan.', { ok: 'Hapus permanen', input: { label: 'Kata sandi', type: 'password' } }); if (!pw) return; try { await api('auth/delete-account', { method: 'POST', body: { password: pw } }); location.href = '/?akun=dihapus'; } catch (err) { toast(err.message); } };
}

// ---------- Admin ----------
export async function adminView(params) {
  if (state.me.role !== 'admin') { setView('<div class="card empty"><div class="ic">🛡️</div>Halaman ini khusus admin.</div>', 'Admin'); return; }
  setView('<div class="empty"><span class="spin"></span></div>', 'Admin');
  const tab = params.get('tab') || 'reports';
  const o = await api('admin/overview');
  const v = setView(`<div class="ph"><div><h1>Panel admin</h1><p class="mut" style="margin:4px 0 0">Penyimpanan: ${esc(o.store === 'blob' ? 'Vercel Blob' : 'lokal')}</p></div></div>
<div class="kpis"><div class="kpi"><div class="l">Pengguna</div><div class="v">${fmt(o.users)}</div></div><div class="kpi"><div class="l">Tautan</div><div class="v">${fmt(o.links)}</div></div><div class="kpi"><div class="l">Halaman bio</div><div class="v">${fmt(o.pages)}</div></div><div class="kpi"><div class="l">Laporan baru</div><div class="v">${fmt(o.reportsOpen)}</div></div></div>
<div class="tabs"><button data-t="reports">Laporan</button><button data-t="links">Tautan</button><button data-t="users">Pengguna</button><button data-t="block">Daftar blokir</button></div><div id="at"></div>`, 'Admin');
  $$('.tabs button', v).forEach((b) => { b.classList.toggle('on', b.dataset.t === tab); b.onclick = () => { location.hash = '#/admin?tab=' + b.dataset.t; }; });
  const c = $('#at', v);
  if (tab === 'reports') {
    const d = await api('admin/reports');
    c.innerHTML = d.reports.length ? `<div class="tablewrap"><table class="t"><thead><tr><th>Waktu</th><th>Tautan</th><th>Alasan</th><th>Status</th><th></th></tr></thead><tbody>${d.reports.map((r) => `<tr><td class="small">${fmtDate(r.at)}</td><td style="word-break:break-all"><span class="mono">${esc(r.target)}</span>${r.details ? `<div class="tiny mut">${esc(r.details)}</div>` : ''}${r.contact ? `<div class="tiny mut">Kontak: ${esc(r.contact)}</div>` : ''}</td><td><span class="badge warn">${esc(r.reason)}</span></td><td><span class="badge ${r.status === 'baru' ? 'info' : r.status === 'selesai' ? 'ok' : ''}">${esc(r.status)}</span></td><td><div class="row" style="gap:4px;flex-wrap:nowrap"><button class="btn sm" data-rs="${esc(r.id)}" data-st="selesai">Selesai</button><button class="btn sm ghost" data-rs="${esc(r.id)}" data-st="ditolak">Tolak</button></div></td></tr>`).join('')}</tbody></table></div><p class="small mut">Untuk menindak, buka tab Tautan, cari akhirannya, lalu nonaktifkan.</p>` : '<div class="card empty">Belum ada laporan.</div>';
    c.onclick = async (e) => { const b = e.target.closest('[data-rs]'); if (!b) return; try { await api('admin/reports/' + b.dataset.rs, { method: 'PATCH', body: { status: b.dataset.st } }); toast('Status diperbarui'); adminView(params); } catch (err) { toast(err.message); } };
  } else if (tab === 'links') {
    c.innerHTML = '<form id="al" class="row" style="margin-bottom:12px"><input type="search" name="q" placeholder="Cari akhiran atau alamat tujuan" aria-label="Cari tautan" style="flex:3 1 240px"><button class="btn" style="flex:0 1 auto">Cari</button></form><div id="al-out"><div class="empty"><span class="spin"></span></div></div>';
    const load = async (q = '') => { const d = await api('admin/links?q=' + encodeURIComponent(q)); $('#al-out', c).innerHTML = `<p class="small mut">${fmt(d.total)} tautan cocok, ditampilkan maksimal 60.</p><div class="tablewrap"><table class="t"><thead><tr><th>Tautan</th><th>Tujuan</th><th>Status</th><th></th></tr></thead><tbody>${d.links.map((l) => `<tr><td class="mono"><a href="${esc(state.origin)}/${esc(l.slug)}+" target="_blank" rel="noopener">/${esc(l.slug)}</a><div class="tiny mut">${l.anon ? 'Tanpa akun' : 'Pengguna'} · ${fmtDate(l.createdAt)}</div></td><td style="word-break:break-all;max-width:360px" class="small">${esc(l.url)}</td><td>${levelBadge(l.level)} ${l.disabled ? '<span class="badge bad">Nonaktif</span>' : ''}</td><td><div class="row" style="gap:4px;flex-wrap:nowrap"><button class="btn sm" data-dis="${esc(l.key)}" data-on="${l.disabled ? 0 : 1}">${l.disabled ? 'Aktifkan' : 'Nonaktifkan'}</button><button class="btn sm danger" data-del="${esc(l.key)}">Hapus</button></div></td></tr>`).join('')}</tbody></table></div>`; };
    $('#al', c).onsubmit = (e) => { e.preventDefault(); load(e.target.q.value.trim()); };
    $('#al-out', c).onclick = async (e) => {
      const b = e.target.closest('[data-dis],[data-del]'); if (!b) return;
      try {
        if (b.dataset.dis) { let reason = ''; if (b.dataset.on === '1') { reason = await confirmBox('Nonaktifkan tautan ini? Pengunjung akan melihat halaman pemberitahuan.', { ok: 'Nonaktifkan', input: { label: 'Alasan (ditampilkan ke pengunjung)' } }); if (reason === false) return; } await api('admin/links/' + b.dataset.dis, { method: 'PATCH', body: { disabled: b.dataset.on === '1', reason: reason || 'Melanggar kebijakan penggunaan' } }); toast('Status tautan diperbarui'); }
        else { if (!(await confirmBox('Hapus tautan ini permanen?', { ok: 'Hapus' }))) return; await api('admin/links/' + b.dataset.del, { method: 'DELETE' }); toast('Tautan dihapus'); }
        load($('#al', c).q.value.trim());
      } catch (err) { toast(err.message); }
    };
    load();
  } else if (tab === 'users') {
    const d = await api('admin/users');
    c.innerHTML = `<div class="tablewrap"><table class="t"><thead><tr><th>Nama</th><th>Email</th><th>Peran</th><th>Bergabung</th><th></th></tr></thead><tbody>${d.users.map((u) => `<tr><td>${esc(u.name)} ${u.disabled ? '<span class="badge bad">Diblokir</span>' : ''}</td><td class="small" style="word-break:break-all">${esc(u.email)}</td><td>${u.role === 'admin' ? '<span class="badge pri">Admin</span>' : 'Pengguna'}</td><td class="small">${fmtDate(u.createdAt)}</td><td>${u.id === state.me.id ? '<span class="tiny mut">Anda</span>' : `<div class="row" style="gap:4px;flex-wrap:nowrap"><button class="btn sm" data-u="${esc(u.id)}" data-k="disabled" data-v="${u.disabled ? 0 : 1}">${u.disabled ? 'Buka blokir' : 'Blokir'}</button><button class="btn sm ghost" data-u="${esc(u.id)}" data-k="role" data-v="${u.role === 'admin' ? 'user' : 'admin'}">${u.role === 'admin' ? 'Jadikan pengguna' : 'Jadikan admin'}</button></div>`}</td></tr>`).join('')}</tbody></table></div>`;
    c.onclick = async (e) => { const b = e.target.closest('[data-u]'); if (!b) return; if (!(await confirmBox('Lanjutkan perubahan untuk pengguna ini?', { ok: 'Lanjutkan', danger: false }))) return; try { await api('admin/users/' + b.dataset.u, { method: 'PATCH', body: b.dataset.k === 'disabled' ? { disabled: b.dataset.v === '1' } : { role: b.dataset.v } }); toast('Pengguna diperbarui'); adminView(params); } catch (err) { toast(err.message); } };
  } else {
    const d = await api('admin/blocklist');
    c.innerHTML = `<div class="card"><p class="small mut">Satu domain per baris. Tautan baru ke domain ini, termasuk subdomainnya, akan ditolak. Tautan lama tidak berubah, jadi nonaktifkan lewat tab Tautan jika perlu.</p><textarea id="bl" style="min-height:220px" class="mono">${esc((d.domains || []).join('\n'))}</textarea><button class="btn pri" id="bl-s" style="margin-top:10px">Simpan daftar blokir</button></div>`;
    $('#bl-s', c).onclick = async (e) => { busy(e.target, true); try { const r = await api('admin/blocklist', { method: 'PUT', body: { domains: $('#bl', c).value } }); $('#bl', c).value = r.domains.join('\n'); toast(`${r.domains.length} domain disimpan`); } catch (err) { toast(err.message); } busy(e.target, false); };
  }
}
