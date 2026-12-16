// Pembuat QR code bergaya (berjalan di peramban dan server).
function utf8Bytes(s) { return Array.from(new TextEncoder().encode(String(s))); }
const escX = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export function qrMatrix(qrcode, text, ec = 'M') {
  qrcode.stringToBytes = utf8Bytes;
  const qr = qrcode(0, ec);
  qr.addData(String(text), 'Byte');
  qr.make();
  const n = qr.getModuleCount();
  const m = []; for (let r = 0; r < n; r++) { m.push([]); for (let c = 0; c < n; c++) m[r].push(qr.isDark(r, c)); }
  return { n, m };
}

export function qrSvg(qrcode, text, o = {}) {
  const fg = o.fg || '#0b1f33', bg = o.bg === 'transparent' ? null : (o.bg || '#ffffff');
  const eye = o.eye || fg; const logo = o.logo || null;
  const ec = logo ? 'H' : (o.ec || 'M');
  const { n, m } = qrMatrix(qrcode, text, ec);
  const margin = o.margin ?? 4;
  const frame = o.frame && o.frame !== 'none' ? o.frame : null;
  const W = n + margin * 2; const frameH = frame ? Math.max(7, Math.round(W * 0.2)) : 0;
  const H = W + frameH;
  const dots = o.dots || 'square', corners = o.corners || 'square';
  const inFinder = (r, c) => (r < 7 && c < 7) || (r < 7 && c >= n - 7) || (r >= n - 7 && c < 7);
  let hole = null;
  if (logo) { const s = Math.ceil(n * (o.logoSize || 0.22)); const st = Math.floor((n - s) / 2); hole = { a: st - 1, b: st + s }; }
  const inHole = (r, c) => hole && r >= hole.a && r <= hole.b && c >= hole.a && c <= hole.b;
  const paint = o.grad && o.grad !== 'none' && o.fg2 ? 'url(#rkg)' : fg;
  let body = '';
  const parts = [];
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) {
    if (!m[r][c] || inFinder(r, c) || inHole(r, c)) continue;
    const x = c + margin, y = r + margin;
    if (dots === 'dots') parts.push(`<circle cx="${x + 0.5}" cy="${y + 0.5}" r="0.46"/>`);
    else if (dots === 'rounded') parts.push(`<rect x="${x + 0.04}" y="${y + 0.04}" width="0.92" height="0.92" rx="0.32"/>`);
    else parts.push(`M${x} ${y}h1v1h-1z`);
  }
  if (dots === 'square') body += `<path fill="${paint}" d="${parts.join('')}"/>`;
  else body += `<g fill="${paint}">${parts.join('')}</g>`;
  const eyeAt = (r, c) => {
    const x = c + margin, y = r + margin;
    if (corners === 'dot') return `<circle cx="${x + 3.5}" cy="${y + 3.5}" r="3" fill="none" stroke="${eye}" stroke-width="1"/><circle cx="${x + 3.5}" cy="${y + 3.5}" r="1.5" fill="${eye}"/>`;
    const rx = corners === 'rounded' ? 1.6 : 0, rx2 = corners === 'rounded' ? 0.8 : 0;
    return `<rect x="${x + 0.5}" y="${y + 0.5}" width="6" height="6" rx="${rx}" fill="none" stroke="${eye}" stroke-width="1"/><rect x="${x + 2}" y="${y + 2}" width="3" height="3" rx="${rx2}" fill="${eye}"/>`;
  };
  body += eyeAt(0, 0) + eyeAt(0, n - 7) + eyeAt(n - 7, 0);
  let defs = '';
  if (paint !== fg) {
    defs = o.grad === 'radial'
      ? `<defs><radialGradient id="rkg" gradientUnits="userSpaceOnUse" cx="${W / 2}" cy="${W / 2}" r="${W / 1.6}"><stop offset="0" stop-color="${fg}"/><stop offset="1" stop-color="${o.fg2}"/></radialGradient></defs>`
      : `<defs><linearGradient id="rkg" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="${W}" y2="${W}"><stop offset="0" stop-color="${fg}"/><stop offset="1" stop-color="${o.fg2}"/></linearGradient></defs>`;
  }
  if (logo && hole) {
    const s = hole.b - hole.a - 1; const x = hole.a + 1 + margin, y = hole.a + 1 + margin;
    body += `<rect x="${x - 0.5}" y="${y - 0.5}" width="${s + 1}" height="${s + 1}" rx="1" fill="${bg || '#ffffff'}"/><image href="${escX(logo)}" x="${x}" y="${y}" width="${s}" height="${s}" preserveAspectRatio="xMidYMid meet"/>`;
  }
  let frameSvg = '';
  if (frame) {
    const txt = escX((o.frameText || 'PINDAI SAYA').slice(0, 30));
    const fs = Math.max(2.2, Math.min(frameH * 0.42, (W * 1.5) / Math.max(6, txt.length)));
    frameSvg = `<rect x="0" y="${W}" width="${W}" height="${frameH}" fill="${fg}" rx="${frame === 'rounded' ? 2 : 0}"/>`
      + `<text x="${W / 2}" y="${W + frameH / 2}" fill="${bg || '#ffffff'}" font-family="Arial, Helvetica, sans-serif" font-weight="700" font-size="${fs.toFixed(2)}" text-anchor="middle" dominant-baseline="central" letter-spacing="0.3">${txt}</text>`;
  }
  const px = o.size || 512;
  const bgRect = bg ? `<rect width="${W}" height="${H}" fill="${bg}"${frame === 'rounded' ? ' rx="2"' : ''}/>` : '';
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${px}" height="${Math.round((px * H) / W)}" shape-rendering="${dots === 'square' ? 'crispEdges' : 'geometricPrecision'}">${defs}${bgRect}${body}${frameSvg}</svg>`;
  return { svg, modules: n, ratio: H / W };
}
