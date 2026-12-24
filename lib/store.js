// Penyimpanan data: Vercel Blob (produksi) atau folder lokal (pengujian).
import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';

const hasBlob = !!(process.env.BLOB_READ_WRITE_TOKEN || process.env.BLOB_STORE_ID);
// Di Vercel, folder lokal hanya bisa dibaca, jadi tanpa Blob penyimpanan dianggap belum tersambung.
const missing = !hasBlob && !process.env.LOCAL_STORE_DIR && !!process.env.VERCEL;
const useLocal = !missing && (!!process.env.LOCAL_STORE_DIR || !hasBlob);
export const STORE_MISSING_MSG = 'Penyimpanan data belum tersambung. Pemilik situs perlu membuat Blob store (akses Private) di Vercel, menghubungkannya ke proyek ini, lalu Redeploy.';
export class StoreMissingError extends Error { constructor() { super(STORE_MISSING_MSG); this.code = 'STORE_MISSING'; this.status = 503; } }
function missingBackend() {
  const fail = async () => { throw new StoreMissingError(); };
  return { get: fail, put: fail, del: fail, list: fail };
}

export class ConflictError extends Error { constructor(m = 'conflict') { super(m); this.code = 'CONFLICT'; } }

// ---------- Backend lokal ----------
function localBackend() {
  const root = process.env.LOCAL_STORE_DIR || path.join(process.cwd(), '.data');
  const fp = (p) => path.join(root, p);
  const etagOf = (buf) => crypto.createHash('md5').update(buf).digest('hex');
  return {
    async get(p) {
      try { const buf = await fs.readFile(fp(p)); return { text: buf.toString('utf8'), etag: etagOf(buf) }; }
      catch (e) { if (e.code === 'ENOENT') return null; throw e; }
    },
    async put(p, text, { create = false, ifMatch } = {}) {
      const f = fp(p); await fs.mkdir(path.dirname(f), { recursive: true });
      if (ifMatch) {
        let cur = null; try { cur = await fs.readFile(f); } catch {}
        if (!cur || etagOf(cur) !== ifMatch) throw new ConflictError('etag');
      }
      try { await fs.writeFile(f, text, { flag: create ? 'wx' : 'w' }); }
      catch (e) { if (e.code === 'EEXIST') throw new ConflictError('exists'); throw e; }
      return { etag: etagOf(Buffer.from(text)) };
    },
    async del(paths) { for (const p of [].concat(paths)) { try { await fs.unlink(fp(p)); } catch {} } },
    async list(prefix, { limit = 1000, cursor } = {}) {
      const out = [];
      async function walk(dir, rel) {
        let ents; try { ents = await fs.readdir(dir, { withFileTypes: true }); } catch { return; }
        for (const e of ents) {
          const r = rel ? rel + '/' + e.name : e.name;
          if (e.isDirectory()) await walk(path.join(dir, e.name), r); else out.push(r);
        }
      }
      await walk(root, '');
      const all = out.filter((p) => p.startsWith(prefix)).sort();
      const start = cursor ? Number(cursor) : 0;
      const items = all.slice(start, start + limit).map((pathname) => ({ pathname }));
      const next = start + limit < all.length ? String(start + limit) : undefined;
      return { items, cursor: next };
    },
  };
}

// ---------- Backend Vercel Blob (privat) ----------
function blobBackend() {
  let mod;
  const sdk = async () => (mod ||= await import('@vercel/blob'));
  return {
    async get(p, { fresh = false } = {}) {
      const { get } = await sdk();
      let r;
      try { r = await get(p, { access: 'private', useCache: !fresh }); }
      catch (e) { if (/not.?found/i.test(String(e?.name || '') + String(e?.message || ''))) return null; throw e; }
      if (!r || r.statusCode !== 200 || !r.stream) return null;
      const text = await new Response(r.stream).text();
      return { text, etag: r.blob.etag };
    },
    async put(p, text, { create = false, ifMatch } = {}) {
      const { put } = await sdk();
      const opts = { access: 'private', contentType: 'application/json', addRandomSuffix: false, cacheControlMaxAge: 60 };
      if (ifMatch) opts.ifMatch = ifMatch; else if (!create) opts.allowOverwrite = true;
      try { const r = await put(p, text, opts); return { etag: r.etag }; }
      catch (e) {
        const s = String(e?.name || '') + ' ' + String(e?.message || '');
        if (/already exists|precondition|etag|412|409|conflict/i.test(s)) throw new ConflictError(s);
        throw e;
      }
    },
    async del(paths) { const { del } = await sdk(); const arr = [].concat(paths); if (arr.length) await del(arr); },
    async list(prefix, { limit = 1000, cursor } = {}) {
      const { list } = await sdk();
      const r = await list({ prefix, limit, cursor });
      return { items: r.blobs.map((b) => ({ pathname: b.pathname, uploadedAt: b.uploadedAt })), cursor: r.hasMore ? r.cursor : undefined };
    },
  };
}

const backend = missing ? missingBackend() : useLocal ? localBackend() : blobBackend();
export const storeKind = missing ? 'missing' : useLocal ? 'local' : 'blob';

export async function getJSON(p, opts = {}) {
  const r = await backend.get(p, opts);
  if (!r) return null;
  try { return { data: JSON.parse(r.text), etag: r.etag }; } catch { return null; }
}
export async function readJSON(p, opts) { const r = await getJSON(p, opts); return r ? r.data : null; }
export async function putJSON(p, obj, opts = {}) { return backend.put(p, JSON.stringify(obj), opts); }
export async function del(paths) { return backend.del(paths); }
export async function listAll(prefix, max = 5000) {
  const out = []; let cursor;
  do { const r = await backend.list(prefix, { limit: 1000, cursor }); out.push(...r.items); cursor = r.cursor; } while (cursor && out.length < max);
  return out;
}

// Ubah dokumen JSON secara aman (optimistic concurrency, diulang bila bentrok).
export async function update(p, fn, { init = null, tries = 6 } = {}) {
  for (let i = 0; i < tries; i++) {
    const cur = await getJSON(p, { fresh: true });
    const base = cur ? cur.data : (typeof init === 'function' ? init() : structuredClone(init));
    if (base === null || base === undefined) return null;
    const next = await fn(base);
    if (next === undefined) return base; // tidak ada perubahan
    try {
      if (cur) await putJSON(p, next, { ifMatch: cur.etag }); else await putJSON(p, next, { create: true });
      return next;
    } catch (e) {
      if (e.code !== 'CONFLICT') throw e;
      await new Promise((r) => setTimeout(r, 40 + Math.random() * 120 * (i + 1)));
    }
  }
  throw new Error('Data sedang sibuk, coba lagi sebentar.');
}
