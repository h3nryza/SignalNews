import { test } from 'node:test';
import assert from 'node:assert/strict';
import { shareUrl, normalizeInstance, shareClipboardText, SHARE_TARGETS } from '../../../web/js/lib/share.js';

const it = { url: 'https://example.com/a?b=1&c=2', title: 'Rand firms & bonds rally' };
const qs = (u) => new URL(u).searchParams;

test('every documented target is listed', () => {
  const ids = SHARE_TARGETS.map((t) => t.id);
  for (const id of ['x', 'facebook', 'linkedin', 'reddit', 'whatsapp', 'telegram', 'bluesky', 'mastodon', 'email', 'hackernews', 'medium', 'copy']) assert.ok(ids.includes(id), id);
});

test('intent URLs encode title and url', () => {
  assert.equal(qs(shareUrl('x', it)).get('url'), it.url);
  assert.equal(qs(shareUrl('x', it)).get('text'), it.title);
  assert.equal(qs(shareUrl('facebook', it)).get('u'), it.url);
  assert.equal(qs(shareUrl('linkedin', it)).get('url'), it.url);
  assert.equal(qs(shareUrl('reddit', it)).get('title'), it.title);
  assert.equal(qs(shareUrl('whatsapp', it)).get('text'), `${it.title} ${it.url}`);
  assert.equal(qs(shareUrl('telegram', it)).get('url'), it.url);
  assert.equal(qs(shareUrl('bluesky', it)).get('text'), `${it.title} ${it.url}`);
  assert.equal(qs(shareUrl('hackernews', it)).get('u'), it.url);
  assert.equal(qs(shareUrl('hackernews', it)).get('t'), it.title);
  assert.ok(shareUrl('x', it).startsWith('https://x.com/intent/post?'));
  assert.ok(!shareUrl('x', it).includes('&c=2'), 'inner query string is encoded');
});

test('email builds a mailto with subject and body', () => {
  const u = shareUrl('email', { ...it, text: 'Summary here' });
  assert.ok(u.startsWith('mailto:?subject='));
  assert.ok(decodeURIComponent(u).includes('Summary here\n\nhttps://example.com/a?b=1&c=2'));
});

test('mastodon needs a valid instance', () => {
  assert.equal(shareUrl('mastodon', it), null);
  assert.equal(shareUrl('mastodon', it, { instance: 'not an instance' }), null);
  const u = shareUrl('mastodon', it, { instance: 'https://Mastodon.Social/home' });
  assert.ok(u.startsWith('https://mastodon.social/share?text='));
  assert.equal(normalizeInstance('@me@hachyderm.io'), 'hachyderm.io');
  assert.equal(normalizeInstance(''), null);
  assert.equal(normalizeInstance('javascript:alert(1)'), null);
});

test('medium has no intent: open the editor and copy text', () => {
  assert.equal(shareUrl('medium', it), 'https://medium.com/new-story');
  assert.equal(shareClipboardText(it), `${it.title}\n${it.url}`);
  assert.equal(shareUrl('nope', it), null);
});

test('builders tolerate missing fields', () => {
  for (const t of SHARE_TARGETS) assert.doesNotThrow(() => shareUrl(t.id, {}));
  assert.doesNotThrow(() => shareUrl('x'));
});
