import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { startServer, cleanNotionItem, notionPagePayload, CSP } from '../../../server/index.mjs';

const tmp = mkdtempSync(join(tmpdir(), 'sd-notion-'));
mkdirSync(join(tmp, 'dist'), { recursive: true });
writeFileSync(join(tmp, 'dist', 'index.html'), '<!doctype html>');
const servers = [];
after(async () => { for (const s of servers) await s.close(); rmSync(tmp, { recursive: true, force: true }); });

const DB = { properties: { Title: { type: 'title' }, URL: { type: 'url' }, Tags: { type: 'multi_select' }, Source: { type: 'rich_text' } } };
const ITEM = { title: 'Rand rallies', url: 'https://example.com/a?b=1', summary: 'Short summary', tags: ['ai', 'markets,x'], source: 'Example' };

function fakeFetch(db = DB, fail) {
  const calls = [];
  const f = async (url, init) => {
    calls.push({ url, init });
    if (fail) return { ok: false, status: fail, json: async () => ({ code: 'object_not_found', message: 'Could not find database' }) };
    if (init.method === 'GET') return { ok: true, status: 200, json: async () => db };
    return { ok: true, status: 200, json: async () => ({ url: 'https://www.notion.so/page123' }) };
  };
  f.calls = calls;
  return f;
}

async function boot(o = {}) {
  const s = await startServer({ dist: join(tmp, 'dist'), data: join(tmp, 'data'), config: join(tmp, 'feeds.yaml'), port: 0, host: '127.0.0.1', collect: false, log: () => {}, env: {}, notionGapMs: 0, ...o });
  servers.push(s);
  return `http://127.0.0.1:${s.port}`;
}
const post = (base, body, headers = {}) => fetch(`${base}/api/notion`, { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: typeof body === 'string' ? body : JSON.stringify(body) });

test('health reports notion only when token and database are both set', async () => {
  assert.equal((await (await fetch(`${await boot()}/api/health`)).json()).notion, false);
  assert.equal((await (await fetch(`${await boot({ notionToken: 't' })}/api/health`)).json()).notion, false);
  assert.equal((await (await fetch(`${await boot({ notionToken: 't', notionDatabaseId: 'd' })}/api/health`)).json()).notion, true);
});

test('not configured: 503 with a clear message', async () => {
  const r = await post(await boot(), { item: ITEM });
  assert.equal(r.status, 503);
  assert.match((await r.json()).error, /NOTION_TOKEN/);
});

test('creates a page using the detected title property, Tags and Source', async () => {
  const f = fakeFetch();
  const r = await post(await boot({ notionToken: 'secret', notionDatabaseId: 'db1', fetch: f }), { item: ITEM });
  assert.equal(r.status, 200);
  assert.deepEqual(await r.json(), { ok: true, url: 'https://www.notion.so/page123' });
  assert.equal(f.calls.length, 2);
  assert.equal(f.calls[0].url, 'https://api.notion.com/v1/databases/db1');
  assert.equal(f.calls[1].url, 'https://api.notion.com/v1/pages');
  assert.equal(f.calls[1].init.headers['Notion-Version'], '2022-06-28');
  assert.equal(f.calls[1].init.headers.Authorization, 'Bearer secret');
  const p = JSON.parse(f.calls[1].init.body);
  assert.equal(p.parent.database_id, 'db1');
  assert.equal(p.properties.Title.title[0].text.content, 'Rand rallies');
  assert.equal(p.properties.URL.url, 'https://example.com/a?b=1');
  assert.deepEqual(p.properties.Tags.multi_select.map((t) => t.name), ['ai', 'marketsx']);
  assert.equal(p.properties.Source.rich_text[0].text.content, 'Example');
  assert.equal(p.children[0].type, 'paragraph');
  assert.equal(p.children.at(-1).bookmark.url, 'https://example.com/a?b=1');
});

test('payload skips properties the database does not have', () => {
  const p = notionPagePayload('d', { properties: { Name: { type: 'title' } } }, cleanNotionItem(ITEM));
  assert.deepEqual(Object.keys(p.properties), ['Name']);
  assert.equal(notionPagePayload('d', {}, cleanNotionItem({ ...ITEM, summary: '' })).children.length, 1);
});

test('validates the item', () => {
  assert.throws(() => cleanNotionItem(null), /Body must be/);
  assert.throws(() => cleanNotionItem({ ...ITEM, title: ' ' }), /title/);
  assert.throws(() => cleanNotionItem({ ...ITEM, url: 'javascript:alert(1)' }), /http/);
  assert.throws(() => cleanNotionItem({ ...ITEM, url: 'nope' }), /valid link/);
  assert.equal(cleanNotionItem({ ...ITEM, title: 'x'.repeat(500) }).title.length, 200);
});

test('rejects bad bodies, oversize bodies and wrong methods', async () => {
  const base = await boot({ notionToken: 't', notionDatabaseId: 'd', fetch: fakeFetch() });
  assert.equal((await post(base, 'not json')).status, 400);
  assert.equal((await post(base, { item: { ...ITEM, url: 'ftp://x' } })).status, 422);
  assert.equal((await post(base, { item: { ...ITEM, summary: 'x'.repeat(70 * 1024) } })).status, 413);
  assert.equal((await fetch(`${base}/api/notion`)).status, 405);
});

test('needs the sync or admin token when one is set', async () => {
  const f = fakeFetch();
  const base = await boot({ notionToken: 't', notionDatabaseId: 'd', fetch: f, syncToken: 'syn', adminToken: 'adm' });
  assert.equal((await post(base, { item: ITEM })).status, 401);
  assert.equal((await post(base, { item: ITEM }, { authorization: 'Bearer wrong' })).status, 401);
  assert.equal(f.calls.length, 0);
  assert.equal((await post(base, { item: ITEM }, { authorization: 'Bearer syn' })).status, 200);
  assert.equal((await post(base, { item: ITEM }, { authorization: 'Bearer adm' })).status, 200);
});

test('rate limit: one save per second', async () => {
  const base = await boot({ notionToken: 't', notionDatabaseId: 'd', fetch: fakeFetch(), notionGapMs: 1000 });
  assert.equal((await post(base, { item: ITEM })).status, 200);
  assert.equal((await post(base, { item: ITEM })).status, 429);
});

test('Notion errors come back as readable 502s', async () => {
  const r = await post(await boot({ notionToken: 't', notionDatabaseId: 'd', fetch: fakeFetch(DB, 404) }), { item: ITEM });
  assert.equal(r.status, 502);
  assert.match((await r.json()).error, /Share the database with your integration/);
});

test('CSP allows the analytics hosts', () => {
  assert.match(CSP, /script-src[^;]*googletagmanager\.com/);
  assert.match(CSP, /connect-src[^;]*google-analytics\.com[^;]*analytics\.google\.com[^;]*googletagmanager\.com/);
  assert.match(CSP, /img-src[^;]*google-analytics\.com/);
});
