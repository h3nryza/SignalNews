#!/usr/bin/env node
// SignalDesk container server: static files, /api/*, daily collection scheduler. node:http only.
import http from 'node:http';
import { createReadStream, existsSync, readFileSync, realpathSync } from 'node:fs';
import { mkdir, readFile, rename, stat, writeFile, rm } from 'node:fs/promises';
import { createHash, timingSafeEqual } from 'node:crypto';
import { spawn } from 'node:child_process';
import { gzipSync, brotliCompressSync, constants as zc } from 'node:zlib';
import { dirname, extname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import yaml from 'js-yaml';
import { mergeState, emptyState } from '../web/js/lib/state.js';
import { validateConfig } from '../web/js/lib/config-schema.js';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const BODY_LIMIT = 2 * 1024 * 1024;
const DAY_MS = 24 * 3600 * 1000;

const MIME = {
  '.html': 'text/html; charset=utf-8', '.htm': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8', '.yaml': 'text/yaml; charset=utf-8', '.yml': 'text/yaml; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8', '.md': 'text/markdown; charset=utf-8',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.gif': 'image/gif',
  '.webp': 'image/webp', '.avif': 'image/avif', '.ico': 'image/x-icon',
  '.woff2': 'font/woff2', '.woff': 'font/woff', '.ttf': 'font/ttf', '.map': 'application/json; charset=utf-8',
};
const COMPRESSIBLE = new Set(['.html', '.htm', '.css', '.js', '.mjs', '.json', '.webmanifest', '.xml', '.yaml', '.yml', '.txt', '.md', '.svg', '.map']);

export const CSP = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' https: data:",
  "media-src 'self' https:",
  "font-src 'self'",
  "frame-src https://www.youtube-nocookie.com https://open.spotify.com",
  "connect-src 'self' https://api.github.com",
  "manifest-src 'self'",
  "worker-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'self'",
].join('; ');

const SECURITY_HEADERS = {
  'Content-Security-Policy': CSP,
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=(), usb=()',
  'Cross-Origin-Opener-Policy': 'same-origin',
};

function tokenOk(provided, expected) {
  const a = createHash('sha256').update(String(provided ?? '')).digest();
  const b = createHash('sha256').update(String(expected ?? '')).digest();
  return timingSafeEqual(a, b);
}

function bearer(req) {
  const h = req.headers.authorization || '';
  const m = h.match(/^Bearer\s+(.+)$/i);
  return m ? m[1].trim() : (req.headers['x-admin-token'] || req.headers['x-sync-token'] || '');
}

class HttpError extends Error {
  constructor(status, message, extra) { super(message); this.status = status; this.extra = extra; }
}

async function readBody(req) {
  const len = Number(req.headers['content-length']);
  if (Number.isFinite(len) && len > BODY_LIMIT) throw new HttpError(413, 'Request body too large (limit 2 MB)');
  const chunks = [];
  let size = 0;
  for await (const c of req) {
    size += c.length;
    if (size > BODY_LIMIT) throw new HttpError(413, 'Request body too large (limit 2 MB)');
    chunks.push(c);
  }
  return Buffer.concat(chunks).toString('utf8');
}

async function atomicWrite(file, text) {
  await mkdir(dirname(file), { recursive: true });
  const tmp = `${file}.${process.pid}.${Date.now()}.tmp`;
  try {
    await writeFile(tmp, text);
    await rename(tmp, file);
  } catch (e) {
    await rm(tmp, { force: true }).catch(() => {});
    throw e;
  }
}

function realOrSelf(p) { try { return realpathSync(p); } catch { return p; } }

/** Resolve a URL pathname inside `base`; returns absolute path or null when it escapes / is hidden. */
export function safeJoin(base, pathname) {
  let p;
  try { p = decodeURIComponent(pathname); } catch { return null; }
  if (p.includes('\0') || p.includes('\\')) return null;
  const parts = p.split('/').filter(Boolean);
  if (parts.some((s) => s === '..' || s === '.' || s.startsWith('.'))) return null;
  const full = resolve(base, ...parts);
  if (full !== base && !full.startsWith(base + sep)) return null;
  return full;
}

export function startServer(opts = {}) {
  const env = opts.env || process.env;
  const distDir = resolve(opts.dist ?? env.DIST_DIR ?? 'dist');
  const dataDir = resolve(opts.data ?? env.DATA_DIR ?? 'data');
  const configPath = resolve(opts.config ?? env.CONFIG_PATH ?? 'feeds.yaml');
  const port = opts.port ?? (env.PORT !== undefined ? Number(env.PORT) : 8080);
  const host = opts.host ?? env.HOST ?? '0.0.0.0';
  const adminToken = opts.adminToken ?? env.ADMIN_TOKEN ?? '';
  const syncToken = opts.syncToken ?? env.SYNC_TOKEN ?? '';
  const collectEnabled = opts.collect ?? true;
  const collectorCmd = opts.collectorCmd || [process.execPath, join(ROOT, 'collector/index.js'), '--config', configPath, '--out', dataDir];
  const logRequests = opts.logRequests ?? env.NODE_ENV !== 'production';
  const logf = opts.log || ((m) => console.log(m));
  const syncFile = join(dataDir, 'sync', 'state.json');

  const startedAt = Date.now();
  const status = { collecting: false, lastRun: null, nextCollect: null, child: null };
  let timer = null;
  let closing = false;
  let syncQueue = Promise.resolve();
  const gzCache = new Map();

  // ---------- collection ----------
  function collectTime() {
    try {
      const t = String(yaml.load(readFileSync(configPath, 'utf8'))?.settings?.collect_time ?? '04:00');
      const m = t.match(/^(\d{1,2}):(\d{2})$/);
      if (m && +m[1] < 24 && +m[2] < 60) return { h: +m[1], m: +m[2] };
    } catch { /* default */ }
    return { h: 4, m: 0 };
  }

  function nextRunAt(now = new Date()) {
    const { h, m } = collectTime();
    const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), h, m, 0));
    if (d.getTime() <= now.getTime()) d.setUTCDate(d.getUTCDate() + 1);
    return d;
  }

  function schedule() {
    if (!collectEnabled || closing) return;
    const at = nextRunAt();
    status.nextCollect = at.toISOString();
    clearTimeout(timer);
    timer = setTimeout(async () => { await runCollection('schedule'); schedule(); }, Math.min(at.getTime() - Date.now(), 2 ** 31 - 1));
  }

  function runCollection(reason = 'manual') {
    if (status.collecting) return Promise.resolve({ started: false, reason: 'already running' });
    status.collecting = true;
    const t0 = Date.now();
    logf(`[collect] start (${reason})`);
    return new Promise((done) => {
      let tail = '';
      let finished = false;
      const finish = (info) => {
        if (finished) return;
        finished = true;
        clearTimeout(killTimer);
        status.collecting = false;
        status.child = null;
        status.lastRun = { reason, at: new Date().toISOString(), durationMs: Date.now() - t0, ...info };
        logf(`[collect] ${info.ok ? 'done' : 'failed'} in ${Math.round((Date.now() - t0) / 1000)}s${info.ok ? '' : `: ${info.error}`}`);
        done({ started: true, ...status.lastRun });
      };
      let child;
      try {
        child = spawn(collectorCmd[0], collectorCmd.slice(1), { cwd: ROOT, env: process.env, stdio: ['ignore', 'pipe', 'pipe'] });
      } catch (e) { return finish({ ok: false, error: e.message }); }
      status.child = child;
      const killTimer = setTimeout(() => child.kill('SIGKILL'), 30 * 60 * 1000);
      const keep = (b) => { tail = (tail + b).slice(-2000); };
      child.stdout.on('data', keep);
      child.stderr.on('data', keep);
      child.on('error', (e) => finish({ ok: false, error: e.message }));
      child.on('close', (code, sig) => finish(code === 0 ? { ok: true } : { ok: false, error: `exit ${code ?? sig}: ${tail.trim().split('\n').slice(-3).join(' | ')}` }));
    });
  }

  async function readIndex() {
    try { return JSON.parse(await readFile(join(dataDir, 'index.json'), 'utf8')); } catch { return null; }
  }

  async function initialCollect() {
    const idx = await readIndex();
    const age = idx?.generatedAt && !idx.pending ? Date.now() - Date.parse(idx.generatedAt) : Infinity;
    if (!idx || idx.pending || !(age < DAY_MS)) await runCollection('startup');
  }

  // ---------- static ----------
  async function pickFile(pathname) {
    const candidates = [];
    if (pathname === '/feeds.yaml') candidates.push(configPath);
    else if (pathname === '/data' || pathname.startsWith('/data/')) {
      const rel = pathname.slice('/data'.length) || '/';
      if (/^\/sync(\/|$)/.test(rel)) return null; // sync state is API-only
      const f = safeJoin(dataDir, rel);
      if (f) candidates.push(f);
    }
    const f = safeJoin(distDir, pathname);
    if (f) { candidates.push(f); candidates.push(join(f, 'index.html')); }
    else if (!candidates.length) return undefined; // traversal attempt
    for (const c of candidates) {
      try {
        const real = realpathSync(c);
        const allowed = [distDir, dataDir, configPath].some((b0) => { const b = realOrSelf(b0); return real === b || real.startsWith(b + sep); });
        if (!allowed) continue;
        const s = await stat(real);
        if (s.isFile()) return { file: real, stat: s };
      } catch { /* next */ }
    }
    return null;
  }

  function cacheControl(ext, file) {
    if (ext === '.woff2' || ext === '.woff') return 'public, max-age=31536000, immutable';
    if (['.html', '.json', '.xml', '.yaml', '.yml', '.webmanifest'].includes(ext) || file.endsWith(`${sep}sw.js`)) return 'no-cache';
    if (['.js', '.mjs', '.css'].includes(ext)) return 'no-cache';
    return 'public, max-age=3600';
  }

  async function sendFile(req, res, hit, status_ = 200) {
    const ext = extname(hit.file).toLowerCase();
    const type = MIME[ext] || 'application/octet-stream';
    const etag = `W/"${hit.stat.size.toString(16)}-${Math.floor(hit.stat.mtimeMs).toString(16)}"`;
    const headers = {
      'Content-Type': type, 'Cache-Control': cacheControl(ext, hit.file), ETag: etag,
      'Last-Modified': hit.stat.mtime.toUTCString(), Vary: 'Accept-Encoding', ...SECURITY_HEADERS,
    };
    if (status_ === 200 && req.headers['if-none-match'] === etag) { res.writeHead(304, headers); return res.end(); }
    const accept = String(req.headers['accept-encoding'] || '');
    const enc = COMPRESSIBLE.has(ext) && hit.stat.size > 256 && hit.stat.size < 8 * 1024 * 1024
      ? (/\bbr\b/.test(accept) ? 'br' : /\bgzip\b/.test(accept) ? 'gzip' : null) : null;
    if (enc) {
      const key = `${hit.file}|${etag}|${enc}`;
      let buf = gzCache.get(key);
      if (!buf) {
        const raw = await readFile(hit.file);
        buf = enc === 'br' ? brotliCompressSync(raw, { params: { [zc.BROTLI_PARAM_QUALITY]: 5 } }) : gzipSync(raw, { level: 6 });
        if (gzCache.size > 200) gzCache.clear();
        gzCache.set(key, buf);
      }
      res.writeHead(status_, { ...headers, 'Content-Encoding': enc, 'Content-Length': buf.length });
      return res.end(req.method === 'HEAD' ? undefined : buf);
    }
    res.writeHead(status_, { ...headers, 'Content-Length': hit.stat.size });
    if (req.method === 'HEAD') return res.end();
    createReadStream(hit.file).on('error', () => res.destroy()).pipe(res);
  }

  function json(res, code, body, extra = {}) {
    const text = JSON.stringify(body);
    res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'Content-Length': Buffer.byteLength(text), ...SECURITY_HEADERS, ...extra });
    res.end(text);
  }

  // ---------- API ----------
  function needAdmin(req) {
    if (!adminToken) throw new HttpError(403, 'Admin actions are disabled. Set the ADMIN_TOKEN environment variable and restart the container to enable them.');
    if (!tokenOk(bearer(req), adminToken)) throw new HttpError(401, 'Missing or wrong admin token. Send "Authorization: Bearer <ADMIN_TOKEN>".');
  }
  function needSync(req) {
    if (syncToken && !tokenOk(bearer(req), syncToken)) throw new HttpError(401, 'Missing or wrong sync token. Send "Authorization: Bearer <SYNC_TOKEN>".');
  }

  async function loadSync() {
    try { return JSON.parse(await readFile(syncFile, 'utf8')); } catch { return emptyState(); }
  }

  async function api(req, res, pathname) {
    const m = req.method;
    if (pathname === '/api/health') {
      if (m !== 'GET' && m !== 'HEAD') throw new HttpError(405, 'Method not allowed');
      const idx = await readIndex();
      return json(res, 200, {
        ok: true, mode: 'container',
        lastCollect: status.lastRun?.at && status.lastRun.ok ? status.lastRun.at : (idx && !idx.pending ? idx.generatedAt ?? null : null),
        nextCollect: status.nextCollect, collecting: status.collecting,
        lastRun: status.lastRun ? { ok: status.lastRun.ok, at: status.lastRun.at, error: status.lastRun.error || null } : null,
        syncProtected: Boolean(syncToken), adminEnabled: Boolean(adminToken), uptimeSec: Math.round((Date.now() - startedAt) / 1000),
      });
    }
    if (pathname === '/api/sync') {
      needSync(req);
      if (m === 'GET') return json(res, 200, await loadSync());
      if (m === 'PUT' || m === 'POST') {
        let incoming;
        try { incoming = JSON.parse(await readBody(req)); } catch (e) { if (e instanceof HttpError) throw e; throw new HttpError(400, 'Body must be JSON'); }
        if (incoming === null || typeof incoming !== 'object' || Array.isArray(incoming)) throw new HttpError(400, 'Body must be a JSON object (the client state)');
        const merged = await (syncQueue = syncQueue.catch(() => {}).then(async () => {
          const out = mergeState(await loadSync(), incoming);
          await atomicWrite(syncFile, JSON.stringify(out));
          return out;
        }));
        return json(res, 200, merged);
      }
      throw new HttpError(405, 'Method not allowed');
    }
    if (pathname === '/api/collect') {
      if (m !== 'POST') throw new HttpError(405, 'Use POST');
      needAdmin(req);
      if (!collectEnabled) throw new HttpError(409, 'Collection is disabled (--no-collect)');
      if (status.collecting) return json(res, 409, { ok: false, error: 'A collection is already running' });
      runCollection('api').catch(() => {});
      return json(res, 202, { ok: true, started: true });
    }
    if (pathname === '/api/config') {
      if (m === 'GET' || m === 'HEAD') {
        const text = await readFile(configPath, 'utf8').catch(() => null);
        if (text === null) throw new HttpError(404, 'No feeds.yaml found');
        res.writeHead(200, { 'Content-Type': MIME['.yaml'], 'Cache-Control': 'no-store', ...SECURITY_HEADERS });
        return res.end(m === 'HEAD' ? undefined : text);
      }
      if (m === 'PUT') {
        needAdmin(req);
        let text = await readBody(req);
        if ((req.headers['content-type'] || '').includes('json')) {
          try { const o = JSON.parse(text); text = typeof o === 'string' ? o : o?.yaml; } catch { throw new HttpError(400, 'Invalid JSON body'); }
          if (typeof text !== 'string') throw new HttpError(400, 'JSON body must be a string or { "yaml": "..." }');
        }
        let obj;
        try { obj = yaml.load(text); } catch (e) { return json(res, 422, { ok: false, errors: [{ path: '', message: `YAML syntax: ${e.reason || e.message}`, line: e.mark?.line != null ? e.mark.line + 1 : undefined }] }); }
        const { errors, warnings } = validateConfig(obj);
        if (errors?.length) return json(res, 422, { ok: false, errors, warnings });
        await atomicWrite(configPath, text.endsWith('\n') ? text : `${text}\n`);
        schedule();
        return json(res, 200, { ok: true, warnings: warnings || [] });
      }
      throw new HttpError(405, 'Method not allowed');
    }
    throw new HttpError(404, 'Unknown API route');
  }

  // ---------- request handler ----------
  async function handler(req, res) {
    const t0 = Date.now();
    try {
      let pathname;
      try { pathname = new URL(req.url, 'http://x').pathname; } catch { throw new HttpError(400, 'Bad request'); }
      if (pathname.startsWith('/api/')) {
        await api(req, res, pathname);
      } else if (req.method !== 'GET' && req.method !== 'HEAD') {
        throw new HttpError(405, 'Method not allowed');
      } else {
        const hit = await pickFile(pathname);
        if (hit === undefined) throw new HttpError(400, 'Bad path');
        if (hit) await sendFile(req, res, hit);
        else if (!extname(pathname) && !/^\/(data)(\/|$)/.test(pathname) && String(req.headers.accept || '').includes('text/html')) {
          const idx = await pickFile('/404.html') || await pickFile('/index.html');
          if (!idx) throw new HttpError(404, 'Not found');
          await sendFile(req, res, idx, 404);
        } else throw new HttpError(404, 'Not found');
      }
    } catch (e) {
      const code = e instanceof HttpError ? e.status : 500;
      if (code === 500) logf(`[error] ${req.method} ${req.url}: ${e.stack || e}`);
      if (!res.headersSent) json(res, code, { ok: false, error: code === 500 ? 'Internal server error' : e.message, ...(e.extra || {}) }, code === 405 ? { Allow: 'GET, HEAD' } : {});
      else res.destroy();
    }
    if (logRequests) logf(`${req.method} ${req.url} ${res.statusCode} ${Date.now() - t0}ms`);
  }

  const server = http.createServer((req, res) => { handler(req, res); });
  server.requestTimeout = 60_000;
  server.headersTimeout = 20_000;
  server.keepAliveTimeout = 5_000;

  return new Promise((resolveStart, reject) => {
    server.once('error', reject);
    server.listen(port, host, () => {
      const addr = server.address();
      logf(`SignalDesk listening on http://${host === '0.0.0.0' ? 'localhost' : host}:${addr.port}  dist=${distDir} data=${dataDir} config=${configPath}`);
      if (!adminToken) logf('ADMIN_TOKEN not set: /api/collect and PUT /api/config are disabled.');
      if (collectEnabled) { schedule(); initialCollect().catch((e) => logf(`[collect] ${e.message}`)); }
      resolveStart({
        server, port: addr.port, status, runCollection,
        async close() {
          closing = true;
          clearTimeout(timer);
          status.child?.kill('SIGTERM');
          server.closeIdleConnections?.();
          await new Promise((r) => { server.close(() => r()); setTimeout(() => { server.closeAllConnections?.(); r(); }, 3000).unref(); });
        },
      });
    });
  });
}

function parseArgs(argv) {
  const o = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    const next = () => argv[++i];
    if (a === '--dist') o.dist = next();
    else if (a === '--data') o.data = next();
    else if (a === '--config') o.config = next();
    else if (a === '--port') o.port = Number(next());
    else if (a === '--host') o.host = next();
    else if (a === '--no-collect') o.collect = false;
    else if (a === '--log') o.logRequests = true;
    else if (a === '-h' || a === '--help') {
      console.log('usage: node server/index.mjs [--dist dist] [--data data] [--config feeds.yaml] [--port 8080] [--host 0.0.0.0] [--no-collect] [--log]\nenv: DIST_DIR DATA_DIR CONFIG_PATH PORT ADMIN_TOKEN SYNC_TOKEN');
      process.exit(0);
    }
  }
  return o;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  startServer(parseArgs(process.argv.slice(2))).then((s) => {
    let stopping = false;
    const stop = async (sig) => {
      if (stopping) return;
      stopping = true;
      console.log(`${sig} received, shutting down`);
      await s.close();
      process.exit(0);
    };
    process.on('SIGTERM', () => stop('SIGTERM'));
    process.on('SIGINT', () => stop('SIGINT'));
  }).catch((e) => { console.error(`Failed to start: ${e.message}`); process.exit(1); });
}
