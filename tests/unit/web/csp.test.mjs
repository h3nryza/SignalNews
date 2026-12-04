import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { CSP } from '../../../server/index.mjs';

const WEB = new URL('../../../web/', import.meta.url);

test('the container CSP forbids inline scripts, so no page may rely on one', () => {
  assert.match(CSP, /script-src 'self' https:\/\/www\.googletagmanager\.com(;|$)/);
  assert.ok(!/script-src[^;]*unsafe-inline/.test(CSP));
  for (const f of readdirSync(WEB).filter((n) => n.endsWith('.html'))) {
    const html = readFileSync(new URL(f, WEB), 'utf8');
    for (const m of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)) {
      assert.match(m[1], /\bsrc=/, `${f}: inline <script> would be blocked by the CSP`);
      assert.equal(m[2].trim(), '', `${f}: <script src> must be empty`);
    }
    assert.ok(!/\son[a-z]+=["']/i.test(html), `${f}: inline event handler attributes are blocked by the CSP`);
  }
});

test('every script the reader shell loads is precached by the service worker', () => {
  const html = readFileSync(new URL('index.html', WEB), 'utf8');
  const sw = readFileSync(new URL('sw.js', WEB), 'utf8');
  for (const m of html.matchAll(/<script[^>]*\bsrc="([^"]+)"/g)) assert.ok(sw.includes(`'${m[1]}'`), `${m[1]} missing from sw.js SHELL_FILES`);
});
