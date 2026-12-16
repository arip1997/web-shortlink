// Halaman bio: daftar dan penyunting dengan pratinjau langsung.
import { $, $$, api, esc, toast, copy, busy, fmt, share } from './common.js';
import { state, setView, modal, confirmBox } from './app-core.js';
import { readImage, svgFor, downloadQr } from './app-qr.js';

const THEMES = {
  samudra: ['Samudra', 'linear-gradient(160deg,#0f766e,#0e7490 55%,#1e3a8a)', '#fff', 'rgba(255,255,255,.95)', '#0b1f33'],
  malam: ['Malam', 'linear-gradient(160deg,#0b1020,#1f2937)', '#f8fafc', '#1e293b', '#f8fafc'],
  senja: ['Senja', 'linear-gradient(160deg,#f97316,#db2777)', '#fff', 'rgba(255,255,255,.95)', '#3b0a1e'],
  hutan: ['Hutan', 'linear-gradient(160deg,#14532d,#3f6212)', '#f7fee7', '#f7fee7', '#14532d'],
  kertas: ['Kertas', '#f5f5f4', '#1c1917', '#ffffff', '#1c1917'],
  ungu: ['Ungu', 'linear-gradient(160deg,#4c1d95,#7c3aed)', '#fff', 'rgba(255,255,255,.95)', '#2e1065'],
};
const SOC = [['instagram', 'Instagram', '@akun'], ['tiktok', 'TikTok', '@akun'], ['youtube', 'YouTube', '@kanal'], ['facebook', 'Facebook', 'nama halaman'], ['x', 'X', '@akun'], ['whatsapp', 'WhatsApp', '0812…'], ['telegram', 'Telegram', '@akun'], ['linkedin', 'LinkedIn', 'nama-profil'], ['email', 'Email', 'nama@contoh.id'], ['website', 'Situs web', 'contoh.sch.id']];

export async function pagesView() {
  setView('<div class="empty"><span class="spin"></span></div>', 'Halaman bio');
  const d = await api('pages'); state.origin = d.origin || state.origin;
  const v = setView(`<div class="ph"><div><h1>Halaman bio</h1><p class="mut" style="margin:4px 0 0">Satu tautan untuk semua tautan penting Anda, cocok untuk bio Instagram, TikTok dan WhatsApp.</p></div><a class="btn pri" href="#/page/new">＋ Buat halaman</a></div>
${d.pages.length ? `<div class="grid3">${d.pages.map((p) => { const u = `${state.origin}/p/${p.handle}`; const clicks = Object.values(p.stats.clicks || {}).reduce((a, b) => a + b, 0); return `<div class="card" data-h="${esc(p.handle)}"><div style="height:90px;border-radius:14px;background:${p.theme?.bg || THEMES[p.theme?.preset]?.[1] || THEMES.samudra[1]};margin-bottom:12px"></div><h3 style="margin:0 0 4px">${esc(p.title)}</h3><a class="mono small" href="${esc(u)}" target="_blank" rel="noopener" style="word-break:break-all">${esc(u.replace(/^https?:\/\//, ''))}</a><p class="small mut">${fmt(p.stats.views)} kunjungan · ${fmt(clicks)} klik tombol · ${p.links.length} tombol</p><div class="row" style="gap:6px"><a class="btn sm pri" href="#/page/${encodeURIComponent(p.handle)}">Ubah</a><button class="btn sm" data-a="copy">Salin</button><button class="btn sm" data-a="qr">QR</button><button class="btn sm ghost" data-a="share">Bagikan</button><button class="btn sm danger" data-a="del">Hapus</button></div></div>`; }).join('')}</div>`
    : '<div class="card empty"><div class="ic">👤</div>Belum ada halaman bio.<br><a class="btn pri" href="#/page/new" style="margin-top:12px">Buat halaman pertama</a></div>'}`, 'Halaman bio');
  v.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-a]'); if (!b) return; const h = b.closest('[data-h]').dataset.h; const u = `${state.origin}/p/${h}`;
    if (b.dataset.a === 'copy') copy(u);
    if (b.dataset.a === 'share') share(u, 'Halaman saya');
    if (b.dataset.a === 'qr') { const { el } = modal(`<h2 style="margin-top:0;font-size:1.3rem">QR halaman /p/${esc(h)}</h2><div class="qrprev">${svgFor(u, {}, 500).svg}</div><div class="row" style="margin-top:12px"><button class="btn pri" data-f="png">Unduh PNG</button><button class="btn" data-f="svg">SVG</button></div>`); $$('[data-f]', el).forEach((x) => x.onclick = () => downloadQr(u, {}, x.dataset.f, `qr-${h}`)); }
    if (b.dataset.a === 'del') { if (!(await confirmBox(`Hapus halaman <b>/p/${esc(h)}</b>? Alamatnya berhenti berfungsi.`, { ok: 'Hapus' }))) return; try { await api('pages/' + encodeURIComponent(h), { method: 'DELETE' }); toast('Halaman dihapus'); pagesView(); } catch (err) { toast(err.message); } }
  });
}

export async function pageEditView(handle) {
  setView('<div class="empty"><span class="spin"></span></div>', 'Halaman bio');
  const isNew = handle === 'new';
  let p = isNew ? { handle: '', title: state.me?.name || '', bio: '', theme: { preset: 'samudra', button: 'rounded' }, links: [{ label: '', url: '' }], socials: {}, avatar: null } : (await api('pages/' + encodeURIComponent(handle))).page;
  p = JSON.parse(JSON.stringify(p)); p.theme ||= { preset: 'samudra', button: 'rounded' };
  const v = setView(`<div class="ph"><div><a class="small" href="#/pages">← Halaman bio</a><h1>${isNew ? 'Buat halaman bio' : 'Ubah halaman bio'}</h1></div>${isNew ? '' : `<a class="btn" href="${esc(state.origin)}/p/${esc(p.handle)}" target="_blank" rel="noopener">Lihat halaman ↗</a>`}</div>
<div class="grid2" style="grid-template-columns:minmax(0,1.3fr) minmax(0,1fr);align-items:start"><form id="pform" novalidate>
<div class="card" style="margin-bottom:16px"><h3 style="margin-top:0">Profil</h3>
<div class="field"><label for="p-h">Alamat halaman</label><div class="prefix"><span>${esc(state.origin.replace(/^https?:\/\//, ''))}/p/</span><input id="p-h" name="handle" value="${esc(p.handle)}" ${isNew ? '' : 'disabled'} maxlength="30" autocapitalize="off" autocomplete="off" spellcheck="false" placeholder="nama-anda"></div><span class="hint">3–30 karakter: huruf kecil, angka, titik, garis bawah atau tanda hubung.${isNew ? '' : ' Alamat tidak bisa diubah.'}</span></div>
<div class="row" style="align-items:center"><div style="flex:0 0 72px"><div id="p-avprev" style="width:64px;height:64px;border-radius:50%;background:var(--bg2);overflow:hidden;display:flex;align-items:center;justify-content:center;font-weight:800"></div></div><div class="field" style="flex:1 1 200px;margin:0"><label for="p-av">Foto profil</label><input type="file" id="p-av" accept="image/png,image/jpeg,image/webp"></div><button type="button" class="btn sm" id="p-avdel" style="flex:0 1 auto">Hapus foto</button></div>
<div class="field" style="margin-top:12px"><label for="p-t">Nama atau judul</label><input id="p-t" name="title" maxlength="80" value="${esc(p.title)}"></div>
<div class="field"><label for="p-b">Bio singkat</label><textarea id="p-b" name="bio" maxlength="400">${esc(p.bio || '')}</textarea></div></div>
<div class="card" style="margin-bottom:16px"><div class="row" style="justify-content:space-between;align-items:center"><h3 style="margin:0;flex:1 1 auto">Tombol tautan</h3><button type="button" class="btn sm" id="p-add" style="flex:0 1 auto">＋ Tambah tombol</button></div><p class="hint">Setiap alamat diperiksa keamanannya. Jumlah klik tiap tombol tercatat.</p><div id="p-links"></div></div>
<div class="card" style="margin-bottom:16px"><h3 style="margin-top:0">Media sosial</h3><div class="grid2">${SOC.map(([k, t, ph]) => `<div class="field" style="margin:0"><label for="s-${k}">${t}</label><input id="s-${k}" data-soc="${k}" value="${esc(p.socials?.[k] || '')}" placeholder="${ph}"></div>`).join('')}</div></div>
<div class="card" style="margin-bottom:16px"><h3 style="margin-top:0">Tampilan</h3><div class="field"><span class="lbl">Tema</span><div class="chips">${Object.entries(THEMES).map(([k, t]) => `<button type="button" class="chip" data-theme-p="${k}"><span style="display:inline-block;width:14px;height:14px;border-radius:50%;background:${t[1]};vertical-align:-2px;margin-right:6px;border:1px solid var(--line2)"></span>${t[0]}</button>`).join('')}</div></div>
<div class="field"><span class="lbl">Bentuk tombol</span><div class="chips">${[['rounded', 'Membulat'], ['square', 'Kotak'], ['pill', 'Kapsul']].map(([k, t]) => `<button type="button" class="chip" data-btn="${k}">${t}</button>`).join('')}</div></div>
<div class="row"><div class="field"><label for="p-bg">Warna latar khusus</label><div class="row" style="gap:6px;align-items:center"><input type="color" id="p-bg" value="${p.theme.bg || '#0f766e'}" style="flex:0 0 52px"><label class="check" style="flex:1 1 auto"><input type="checkbox" id="p-bgon" ${p.theme.bg ? 'checked' : ''}> Pakai</label></div></div><div class="field"><label for="p-ac">Warna teks tombol</label><div class="row" style="gap:6px;align-items:center"><input type="color" id="p-ac" value="${p.theme.accent || '#0b1f33'}" style="flex:0 0 52px"><label class="check" style="flex:1 1 auto"><input type="checkbox" id="p-acon" ${p.theme.accent ? 'checked' : ''}> Pakai</label></div></div></div></div>
<div id="p-err"></div><div class="row"><button class="btn pri lg" type="submit">${isNew ? 'Terbitkan halaman' : 'Simpan perubahan'}</button></div></form>
<div style="position:sticky;top:80px"><p class="small mut center">Pratinjau langsung</p><div class="phone" style="background:transparent"><div id="p-prev" style="height:100%;overflow:auto"></div></div></div></div>`, 'Halaman bio');
  const form = $('#pform', v);
  const drawLinks = () => {
    $('#p-links', v).innerHTML = p.links.map((l, i) => `<div class="card flat" style="padding:12px;margin-bottom:10px" data-i="${i}"><div class="row" style="gap:8px"><input data-f="label" value="${esc(l.label || '')}" placeholder="Teks tombol, misalnya Formulir PPDB" aria-label="Teks tombol ${i + 1}" maxlength="80" style="flex:1 1 180px"><input data-f="url" type="url" value="${esc(l.url || '')}" placeholder="https://…" aria-label="Alamat tombol ${i + 1}" style="flex:2 1 220px"></div>
<div class="row" style="gap:6px;margin-top:8px;align-items:center"><label class="check small" style="flex:0 1 auto"><input type="checkbox" data-f="highlight" ${l.highlight ? 'checked' : ''}> Sorot</label><label class="check small" style="flex:0 1 auto"><input type="checkbox" data-f="hidden" ${l.hidden ? 'checked' : ''}> Sembunyikan</label><span style="flex:1"></span><button type="button" class="btn sm ghost icon" data-mv="-1" aria-label="Naikkan" style="flex:0 0 auto" ${i === 0 ? 'disabled' : ''}>↑</button><button type="button" class="btn sm ghost icon" data-mv="1" aria-label="Turunkan" style="flex:0 0 auto" ${i === p.links.length - 1 ? 'disabled' : ''}>↓</button><button type="button" class="btn sm ghost icon" data-del aria-label="Hapus tombol" style="flex:0 0 auto">🗑</button></div></div>`).join('') || '<p class="mut small">Belum ada tombol.</p>';
  };
  const av = () => { $('#p-avprev', v).innerHTML = p.avatar ? `<img src="${esc(p.avatar)}" alt="" style="width:100%;height:100%;object-fit:cover">` : esc((p.title || '?').charAt(0).toUpperCase()); };
  const chips = () => { $$('[data-theme-p]', v).forEach((b) => b.classList.toggle('on', b.dataset.themeP === p.theme.preset)); $$('[data-btn]', v).forEach((b) => b.classList.toggle('on', b.dataset.btn === (p.theme.button || 'rounded'))); };
  const prev = () => {
    const t = THEMES[p.theme.preset] || THEMES.samudra; const bg = p.theme.bg || t[1]; const r = p.theme.button === 'square' ? '8px' : p.theme.button === 'pill' ? '999px' : '16px';
    const ini = esc((p.title || '?').trim().split(/\s+/).map((w) => w[0]).slice(0, 2).join('').toUpperCase());
    $('#p-prev', v).innerHTML = `<div style="min-height:100%;background:${bg};color:${t[2]};padding:28px 16px;text-align:center;font-family:system-ui,sans-serif">${p.avatar ? `<img src="${esc(p.avatar)}" alt="" style="width:76px;height:76px;border-radius:50%;object-fit:cover;border:3px solid rgba(255,255,255,.7)">` : `<div style="width:76px;height:76px;border-radius:50%;background:rgba(255,255,255,.2);display:inline-flex;align-items:center;justify-content:center;font-size:26px;font-weight:800">${ini}</div>`}
<div style="font-size:18px;font-weight:800;margin:10px 0 4px">${esc(p.title || 'Nama Anda')}</div><div style="font-size:13px;opacity:.9;white-space:pre-line;margin-bottom:14px">${esc(p.bio || '')}</div>
${p.links.filter((l) => !l.hidden && (l.label || l.url)).map((l) => `<div style="padding:12px;margin:9px 0;border-radius:${r};background:${t[3]};color:${p.theme.accent || t[4]};font-weight:700;font-size:14px;box-shadow:0 4px 12px rgba(0,0,0,.12);${l.highlight ? `outline:3px solid ${p.theme.accent || '#fde047'};outline-offset:2px` : ''}">${esc(l.label || l.url)}</div>`).join('')}
<div style="margin-top:12px">${SOC.filter(([k]) => p.socials[k]).map(([, t2]) => `<span style="display:inline-block;margin:4px;padding:5px 10px;border-radius:999px;border:1px solid currentColor;font-size:12px">${t2}</span>`).join('')}</div><div style="font-size:11px;opacity:.7;margin-top:16px">Dibuat dengan Ringkas</div></div>`;
  };
  drawLinks(); av(); chips(); prev();
  $('#p-links', v).addEventListener('input', (e) => { const c = e.target.closest('[data-i]'); if (!c) return; const f = e.target.dataset.f; p.links[c.dataset.i][f] = e.target.type === 'checkbox' ? e.target.checked : e.target.value; prev(); });
  $('#p-links', v).addEventListener('click', (e) => { const c = e.target.closest('[data-i]'); if (!c) return; const i = Number(c.dataset.i); const mv = e.target.closest('[data-mv]'); if (mv) { const j = i + Number(mv.dataset.mv); [p.links[i], p.links[j]] = [p.links[j], p.links[i]]; drawLinks(); prev(); } if (e.target.closest('[data-del]')) { p.links.splice(i, 1); drawLinks(); prev(); } });
  $('#p-add', v).onclick = () => { if (p.links.length >= 40) return toast('Maksimal 40 tombol.'); p.links.push({ label: '', url: '' }); drawLinks(); $$('#p-links [data-f=label]', v).at(-1)?.focus(); };
  form.title.oninput = () => { p.title = form.title.value; prev(); av(); }; form.bio.oninput = () => { p.bio = form.bio.value; prev(); };
  $$('[data-soc]', v).forEach((i) => i.oninput = () => { p.socials[i.dataset.soc] = i.value.trim(); if (!p.socials[i.dataset.soc]) delete p.socials[i.dataset.soc]; prev(); });
  $$('[data-theme-p]', v).forEach((b) => b.onclick = () => { p.theme.preset = b.dataset.themeP; chips(); prev(); });
  $$('[data-btn]', v).forEach((b) => b.onclick = () => { p.theme.button = b.dataset.btn; chips(); prev(); });
  const col = () => { p.theme.bg = $('#p-bgon', v).checked ? $('#p-bg', v).value : null; p.theme.accent = $('#p-acon', v).checked ? $('#p-ac', v).value : null; prev(); };
  ['#p-bg', '#p-ac'].forEach((id) => $(id, v).oninput = () => { $(id + 'on', v).checked = true; col(); }); ['#p-bgon', '#p-acon'].forEach((id) => $(id, v).onchange = col);
  $('#p-av', v).onchange = async (e) => { try { const f = e.target.files[0]; if (f && !/^image\/(png|jpeg|webp)$/.test(f.type)) throw new Error('Foto harus PNG, JPG atau WEBP.'); p.avatar = await readImage(f, 320, 'image/jpeg'); if (p.avatar.length > 190000) p.avatar = await readImage(f, 200, 'image/jpeg'); av(); prev(); } catch (err) { toast(err.message); } };
  $('#p-avdel', v).onclick = () => { p.avatar = null; $('#p-av', v).value = ''; av(); prev(); };
  if (isNew) form.handle.oninput = () => { form.handle.value = form.handle.value.toLowerCase().replace(/[^a-z0-9._-]/g, ''); };
  form.onsubmit = async (e) => {
    e.preventDefault(); const btn = form.querySelector('[type=submit]'); const err = $('#p-err', v); err.innerHTML = '';
    const body = { handle: isNew ? form.handle.value.trim() : p.handle, title: p.title, bio: p.bio, theme: p.theme, avatar: p.avatar, socials: p.socials, links: p.links.filter((l) => l.url && l.url.trim()).map((l) => ({ ...l, url: /^https?:\/\//i.test(l.url.trim()) ? l.url.trim() : 'https://' + l.url.trim() })) };
    if (isNew && !body.handle) { err.innerHTML = '<div class="alert bad">Isi alamat halaman.</div>'; form.handle.focus(); return; }
    busy(btn, true);
    try { const d = isNew ? await api('pages', { method: 'POST', body }) : await api('pages/' + encodeURIComponent(p.handle), { method: 'PUT', body }); toast(isNew ? 'Halaman diterbitkan' : 'Perubahan disimpan'); if (isNew) { copy(`${state.origin}/p/${d.page.handle}`); location.hash = '#/page/' + encodeURIComponent(d.page.handle); } else busy(btn, false); }
    catch (e2) { err.innerHTML = `<div class="alert bad">${esc(e2.message)}</div>`; busy(btn, false); }
  };
}
