// Studio QR code: gaya, logo, bingkai dan unduhan.
import { $, $$, esc, toast, busy } from './common.js';
import qrcode from '/vendor/qrcode.mjs';
import { qrSvg } from '/js/qrcore.mjs';
import { setView } from './app-core.js';

const PRESETS = [['#0b1f33', null], ['#0f766e', null], ['#1d4ed8', null], ['#7c3aed', null], ['#be123c', null], ['#c2410c', null], ['#0f766e', '#1d4ed8'], ['#7c3aed', '#db2777']];
export const DEFAULT_QR = { fg: '#0b1f33', bg: '#ffffff', eye: '', fg2: '#1d4ed8', grad: 'none', dots: 'square', corners: 'square', frame: 'none', frameText: 'PINDAI SAYA', ec: 'M', logo: '', logoSize: 0.22 };

export function svgFor(text, o, size = 512) {
  const opts = { ...o, size, eye: o.eye || o.fg, logo: o.logo || null, bg: o.bg || '#ffffff' };
  if (opts.grad === 'none') opts.grad = null;
  return qrSvg(qrcode, text, opts);
}
export async function downloadQr(text, o, fmtType, name = 'qr-ringkas') {
  const { svg, ratio } = svgFor(text, o, 1024);
  if (fmtType === 'svg') return save(new Blob([svg], { type: 'image/svg+xml' }), `${name}.svg`);
  const img = new Image(); const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
  await new Promise((res, rej) => { img.onload = res; img.onerror = () => rej(new Error('Gagal membuat gambar.')); img.src = url; });
  const c = document.createElement('canvas'); c.width = 1024; c.height = Math.round(1024 * ratio);
  const g = c.getContext('2d');
  if (fmtType === 'jpg' || o.bg === 'transparent') { if (fmtType === 'jpg') { g.fillStyle = '#ffffff'; g.fillRect(0, 0, c.width, c.height); } }
  g.drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(url);
  const blob = await new Promise((r) => c.toBlob(r, fmtType === 'jpg' ? 'image/jpeg' : 'image/png', 0.95));
  save(blob, `${name}.${fmtType === 'jpg' ? 'jpg' : 'png'}`);
}
function save(blob, filename) { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = filename; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000); }

function readImage(file, max = 256, type = 'image/png') {
  return new Promise((res, rej) => {
    if (!file || !/^image\//.test(file.type)) return rej(new Error('Pilih file gambar (PNG, JPG, WEBP atau SVG).'));
    if (file.size > 3e6) return rej(new Error('Gambar maksimal 3 MB.'));
    const fr = new FileReader(); fr.onerror = () => rej(new Error('Gagal membaca gambar.'));
    fr.onload = () => { const img = new Image(); img.onload = () => { const s = Math.min(1, max / Math.max(img.width, img.height)); const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(img.width * s)); c.height = Math.max(1, Math.round(img.height * s)); c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); const jpg = () => { const w = document.createElement('canvas'); w.width = c.width; w.height = c.height; const g = w.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, w.width, w.height); g.drawImage(c, 0, 0); return w.toDataURL('image/jpeg', 0.85); }; let out = type === 'image/jpeg' ? jpg() : c.toDataURL(type); if (type === 'image/png' && out.length > 110000) out = jpg(); res(out); }; img.onerror = () => rej(new Error('Gambar tidak bisa dibuka.')); img.src = fr.result; };
    fr.readAsDataURL(file);
  });
}
export { readImage };

const seg = (name, cur, items) => `<div class="chips" role="radiogroup">${items.map(([v, t]) => `<button type="button" class="chip${cur === v ? ' on' : ''}" data-k="${name}" data-v="${v}" role="radio" aria-checked="${cur === v}">${t}</button>`).join('')}</div>`;

// Menempelkan studio QR ke elemen. getText() memberi isi QR terkini.
export function mountStudio(el, { getText, opts = {}, onSave, fileName = 'qr-ringkas', note = '' }) {
  const o = { ...DEFAULT_QR, ...opts };
  if (!o.logo || o.logo === true) o.logo = '';
  const render = () => {
    el.innerHTML = `<div class="grid2" style="align-items:start">
<div><div class="qrprev" id="qs-prev"></div>${note ? `<p class="tiny mut center" style="margin-top:8px">${note}</p>` : ''}
<div class="row" style="margin-top:12px;gap:8px"><button class="btn pri" data-dl="png">Unduh PNG</button><button class="btn" data-dl="svg">SVG</button><button class="btn" data-dl="jpg">JPG</button></div>
${onSave ? '<button class="btn block" id="qs-save" style="margin-top:8px">Simpan gaya QR</button>' : ''}</div>
<div>
<div class="field"><span class="lbl">Warna cepat</span><div class="swatch">${PRESETS.map(([a, b], i) => `<button type="button" data-preset="${i}" aria-label="Warna ${i + 1}" style="background:${b ? `linear-gradient(135deg,${a},${b})` : a}"></button>`).join('')}</div></div>
<div class="row"><div class="field"><label for="qs-fg">Warna titik</label><input type="color" id="qs-fg" value="${o.fg}"></div><div class="field"><label for="qs-eye">Warna sudut</label><input type="color" id="qs-eye" value="${o.eye || o.fg}"></div><div class="field"><label for="qs-bg">Latar</label><input type="color" id="qs-bg" value="${o.bg === 'transparent' ? '#ffffff' : o.bg}"></div></div>
<label class="check" style="margin-bottom:12px"><input type="checkbox" id="qs-tr" ${o.bg === 'transparent' ? 'checked' : ''}> Latar transparan (PNG/SVG)</label>
<div class="field"><span class="lbl">Gradasi</span>${seg('grad', o.grad, [['none', 'Tanpa'], ['linear', 'Diagonal'], ['radial', 'Melingkar']])}${o.grad !== 'none' ? `<div style="margin-top:8px"><label class="small" for="qs-fg2">Warna kedua</label> <input type="color" id="qs-fg2" value="${o.fg2}"></div>` : ''}</div>
<div class="field"><span class="lbl">Bentuk titik</span>${seg('dots', o.dots, [['square', 'Kotak'], ['rounded', 'Membulat'], ['dots', 'Bulat']])}</div>
<div class="field"><span class="lbl">Bentuk sudut</span>${seg('corners', o.corners, [['square', 'Kotak'], ['rounded', 'Membulat'], ['dot', 'Lingkaran']])}</div>
<div class="field"><span class="lbl">Bingkai</span>${seg('frame', o.frame, [['none', 'Tanpa'], ['bottom', 'Label bawah'], ['rounded', 'Label membulat']])}${o.frame !== 'none' ? `<input type="text" id="qs-ft" maxlength="30" value="${esc(o.frameText)}" style="margin-top:8px" aria-label="Teks bingkai">` : ''}</div>
<div class="field"><span class="lbl">Logo di tengah</span><div class="row" style="align-items:center"><input type="file" id="qs-logo" accept="image/png,image/jpeg,image/webp,image/svg+xml" style="flex:1 1 180px">${o.logo ? '<button type="button" class="btn sm" id="qs-nologo" style="flex:0 1 auto">Hapus logo</button>' : ''}</div>${o.logo ? `<label class="small" for="qs-ls" style="margin-top:6px">Ukuran logo</label><input type="range" id="qs-ls" min="0.12" max="0.3" step="0.01" value="${o.logoSize}">` : '<span class="hint">Koreksi galat otomatis dinaikkan ke tingkat tertinggi agar tetap terbaca.</span>'}</div>
<div class="field"><label for="qs-ec">Koreksi galat</label><select id="qs-ec" ${o.logo ? 'disabled' : ''}><option value="L">Rendah (7%)</option><option value="M">Sedang (15%)</option><option value="Q">Tinggi (25%)</option><option value="H">Maksimal (30%)</option></select></div>
</div></div>`;
    $('#qs-ec', el).value = o.logo ? 'H' : o.ec;
    paint(); bind();
  };
  const paint = () => {
    const t = getText();
    const p = $('#qs-prev', el);
    if (!t) { p.innerHTML = '<p class="mut small center">Isi data terlebih dahulu.</p>'; return; }
    try { p.innerHTML = svgFor(t, o, 600).svg; } catch { p.innerHTML = '<p class="mut small center">Isi terlalu panjang untuk QR code.</p>'; }
  };
  const bind = () => {
    $$('[data-k]', el).forEach((b) => b.onclick = () => { o[b.dataset.k] = b.dataset.v; render(); });
    $$('[data-preset]', el).forEach((b) => b.onclick = () => { const [a, c] = PRESETS[b.dataset.preset]; o.fg = a; o.eye = a; if (c) { o.fg2 = c; o.grad = 'linear'; } else o.grad = 'none'; render(); });
    const live = (id, k) => { const i = $(id, el); if (i) i.oninput = () => { o[k] = i.value; paint(); }; };
    live('#qs-fg', 'fg'); live('#qs-eye', 'eye'); live('#qs-fg2', 'fg2'); live('#qs-ft', 'frameText');
    $('#qs-bg', el).oninput = (e) => { o.bg = e.target.value; $('#qs-tr', el).checked = false; paint(); };
    $('#qs-tr', el).onchange = (e) => { o.bg = e.target.checked ? 'transparent' : $('#qs-bg', el).value; paint(); };
    $('#qs-ec', el).onchange = (e) => { o.ec = e.target.value; paint(); };
    const ls = $('#qs-ls', el); if (ls) ls.oninput = () => { o.logoSize = Number(ls.value); paint(); };
    $('#qs-logo', el).onchange = async (e) => { try { o.logo = await readImage(e.target.files[0], 200); render(); } catch (err) { toast(err.message); } };
    const nl = $('#qs-nologo', el); if (nl) nl.onclick = () => { o.logo = ''; render(); };
    $$('[data-dl]', el).forEach((b) => b.onclick = async () => { const t = getText(); if (!t) return toast('Isi data QR terlebih dahulu.'); try { await downloadQr(t, o, b.dataset.dl, fileName); } catch (err) { toast(err.message); } });
    const sv = $('#qs-save', el); if (sv) sv.onclick = async () => { busy(sv, true); try { await onSave(clean(o)); toast('Gaya QR disimpan'); } catch (err) { toast(err.message); } busy(sv, false); };
  };
  render();
  return { refresh: paint, get: () => clean(o) };
}
function clean(o) { const r = { ...o }; if (!r.logo) delete r.logo; if (!r.eye) r.eye = r.fg; return r; }

// ---------- Halaman QR code statis ----------
const TYPES = [['url', 'Situs web'], ['text', 'Teks'], ['wifi', 'Wi‑Fi'], ['wa', 'WhatsApp'], ['email', 'Email'], ['tel', 'Telepon'], ['sms', 'SMS'], ['vcard', 'Kartu kontak']];
const wifiEsc = (s) => String(s).replace(/([\;,:"])/g, '\\$1');
function fieldsFor(t) {
  const f = (id, label, type = 'text', ph = '', extra = '') => `<div class="field"><label for="${id}">${label}</label><input id="${id}" type="${type}" placeholder="${ph}" ${extra}></div>`;
  switch (t) {
    case 'url': return f('q-url', 'Alamat situs', 'url', 'https://contoh.sch.id') + '<p class="hint">Ingin bisa melihat jumlah pindaian dan mengganti tujuan kapan saja? <a href="#/new">Buat tautan pendek</a> lalu buka tab QR code di detail tautannya.</p>';
    case 'text': return `<div class="field"><label for="q-text">Teks</label><textarea id="q-text" maxlength="1200"></textarea></div>`;
    case 'wifi': return f('q-ssid', 'Nama jaringan (SSID)') + f('q-pass', 'Kata sandi Wi‑Fi', 'text', '', 'autocomplete="off"') + `<div class="field"><label for="q-enc">Keamanan</label><select id="q-enc"><option value="WPA">WPA/WPA2/WPA3</option><option value="WEP">WEP</option><option value="nopass">Tanpa sandi</option></select></div><label class="check"><input type="checkbox" id="q-hid"> Jaringan tersembunyi</label><p class="hint">QR ini dibuat di perangkat Anda. Kata sandi tidak dikirim ke server.</p>`;
    case 'wa': return f('q-wa', 'Nomor WhatsApp', 'tel', '0812xxxxxxx') + `<div class="field"><label for="q-wam">Pesan awal (opsional)</label><textarea id="q-wam" maxlength="500"></textarea></div>`;
    case 'email': return f('q-em', 'Alamat email', 'email') + f('q-ems', 'Subjek') + `<div class="field"><label for="q-emb">Isi pesan</label><textarea id="q-emb"></textarea></div>`;
    case 'tel': return f('q-tel', 'Nomor telepon', 'tel', '0812xxxxxxx');
    case 'sms': return f('q-sms', 'Nomor tujuan', 'tel') + `<div class="field"><label for="q-smsb">Pesan</label><textarea id="q-smsb" maxlength="300"></textarea></div>`;
    case 'vcard': return `<div class="row">${f('q-vn', 'Nama lengkap')}${f('q-vo', 'Instansi / organisasi')}</div><div class="row">${f('q-vt', 'Jabatan')}${f('q-vp', 'Telepon', 'tel')}</div><div class="row">${f('q-ve', 'Email', 'email')}${f('q-vw', 'Situs web', 'url')}</div>${f('q-va', 'Alamat')}`;
  }
  return '';
}
const val = (id) => ($(id)?.value || '').trim();
const intlPhone = (p) => { let d = p.replace(/[^\d+]/g, ''); if (d.startsWith('+')) return d.slice(1); if (d.startsWith('0')) return '62' + d.slice(1); return d; };
function textFor(t) {
  switch (t) {
    case 'url': { const u = val('#q-url'); if (!u) return ''; return /^https?:\/\//i.test(u) ? u : 'https://' + u; }
    case 'text': return val('#q-text');
    case 'wifi': { const s = val('#q-ssid'); if (!s) return ''; const e = $('#q-enc').value; return `WIFI:T:${e};S:${wifiEsc(s)};${e !== 'nopass' ? `P:${wifiEsc($('#q-pass').value)};` : ''}${$('#q-hid').checked ? 'H:true;' : ''};`; }
    case 'wa': { const n = intlPhone(val('#q-wa')); if (!n) return ''; const m = val('#q-wam'); return `https://wa.me/${n}${m ? '?text=' + encodeURIComponent(m) : ''}`; }
    case 'email': { const e = val('#q-em'); if (!e) return ''; const p = new URLSearchParams(); if (val('#q-ems')) p.set('subject', val('#q-ems')); if (val('#q-emb')) p.set('body', val('#q-emb')); const qs = p.toString().replace(/\+/g, '%20'); return `mailto:${e}${qs ? '?' + qs : ''}`; }
    case 'tel': { const n = val('#q-tel').replace(/[^\d+]/g, ''); return n ? 'tel:' + n : ''; }
    case 'sms': { const n = val('#q-sms').replace(/[^\d+]/g, ''); if (!n) return ''; const b = val('#q-smsb'); return `SMSTO:${n}:${b}`; }
    case 'vcard': { const n = val('#q-vn'); if (!n) return ''; const e = (s) => s.replace(/([,;\\])/g, '\\$1'); return ['BEGIN:VCARD', 'VERSION:3.0', `FN:${e(n)}`, `N:${e(n)};;;;`, val('#q-vo') && `ORG:${e(val('#q-vo'))}`, val('#q-vt') && `TITLE:${e(val('#q-vt'))}`, val('#q-vp') && `TEL;TYPE=CELL:${val('#q-vp')}`, val('#q-ve') && `EMAIL:${val('#q-ve')}`, val('#q-vw') && `URL:${val('#q-vw')}`, val('#q-va') && `ADR;TYPE=WORK:;;${e(val('#q-va'))};;;;`, 'END:VCARD'].filter(Boolean).join('\n'); }
  }
  return '';
}
export function qrPage() {
  let type = 'url';
  setView(`<div class="ph"><div><h1>QR code</h1><p class="mut" style="margin:4px 0 0">Buat QR code untuk situs, Wi‑Fi, WhatsApp, kartu kontak dan lainnya. Semuanya dibuat langsung di perangkat Anda.</p></div></div>
<div class="tabs" role="tablist" id="qtypes">${TYPES.map(([k, t]) => `<button role="tab" data-t="${k}" class="${k === type ? 'on' : ''}">${t}</button>`).join('')}</div>
<div class="grid2" style="grid-template-columns:minmax(0,1fr) minmax(0,1.4fr);align-items:start"><div class="card"><h3 style="margin-top:0">Isi QR</h3><form id="qform"></form></div><div class="card" id="qstudio"></div></div>`, 'QR code');
  const st = mountStudio($('#qstudio'), { getText: () => textFor(type), fileName: 'qr-ringkas' });
  const setType = (t) => { type = t; $$('#qtypes button').forEach((b) => b.classList.toggle('on', b.dataset.t === t)); $('#qform').innerHTML = fieldsFor(t); st.refresh(); };
  $$('#qtypes button').forEach((b) => b.onclick = () => setType(b.dataset.t));
  $('#qform').addEventListener('submit', (e) => e.preventDefault());
  $('#qform').addEventListener('input', () => st.refresh()); $('#qform').addEventListener('change', () => st.refresh());
  setType('url');
}
