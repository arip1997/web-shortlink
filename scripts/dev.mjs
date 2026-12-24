// Server lokal yang meniru rewrites Vercel untuk uji coba.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
process.env.LOCAL_STORE_DIR ||= path.join(root, '.data');
const app = (await import('../api/app.js')).default;
const go = (await import('../api/go.js')).default;
const pub = path.join(root, 'public');
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.webmanifest': 'application/manifest+json', '.txt': 'text/plain' };
function staticFile(p) {
  if (p.includes('..')) return null;
  for (const c of [p, p + '.html', path.join(p, 'index.html')]) { const f = path.join(pub, c); if (fs.existsSync(f) && fs.statSync(f).isFile()) return f; }
  return null;
}
const PORT = Number(process.env.PORT || 3456);
http.createServer(async (req, res) => {
  let u, p;
  try { u = new URL(req.url, 'http://localhost'); p = decodeURIComponent(u.pathname); }
  catch { res.writeHead(400, { 'Content-Type': 'text/plain; charset=utf-8' }); return res.end('Alamat tidak valid.'); }
  if (p.startsWith('/api/')) { u.searchParams.set('path', p.slice(5)); req.url = '/api/app?' + u.searchParams; return app(req, res); }
  const f = p === '/' ? path.join(pub, 'index.html') : staticFile(p);
  if (f) { res.writeHead(200, { 'Content-Type': types[path.extname(f)] || 'application/octet-stream' }); return fs.createReadStream(f).pipe(res); }
  let m;
  if ((m = p.match(/^\/p\/([^/]+)\/([^/]+)$/))) { u.searchParams.set('page', m[1]); u.searchParams.set('b', m[2]); }
  else if ((m = p.match(/^\/p\/([^/]+)$/))) u.searchParams.set('page', m[1]);
  else if ((m = p.match(/^\/([^/]+)\/qr$/))) { u.searchParams.set('s', m[1]); u.searchParams.set('mode', 'qr'); }
  else if ((m = p.match(/^\/([^/]+)$/))) u.searchParams.set('s', m[1]);
  else { res.writeHead(404, { 'Content-Type': 'text/html' }); return fs.createReadStream(path.join(pub, '404.html')).pipe(res); }
  req.url = '/api/go?' + u.searchParams; return go(req, res);
}).listen(PORT, () => console.log('Ringkas lokal: http://localhost:' + PORT));
