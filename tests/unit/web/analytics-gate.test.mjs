import { test } from 'node:test';
import assert from 'node:assert/strict';
import { shouldLoad, parseAnalyticsMeta, analyticsState, validAnalyticsId } from '../../../web/js/lib/analytics-gate.js';

const ok = { hostname: 'h3nryza.github.io', host: 'h3nryza.github.io', optedOut: false, gpc: false, id: 'GTM-TWFCLVQK' };

test('loads only on the configured host with a valid id', () => {
  assert.equal(shouldLoad(ok), true);
  assert.equal(shouldLoad({ ...ok, id: 'G-ABCD1234' }), true);
  assert.equal(shouldLoad({ ...ok, hostname: 'H3nryza.github.io' }), true, 'host compare ignores case');
});

test('never loads on localhost, forks, containers or unknown hosts', () => {
  for (const hostname of ['localhost', '127.0.0.1', 'someone-else.github.io', 'h3nryza.github.io.evil.test', '']) assert.equal(shouldLoad({ ...ok, hostname }), false, hostname);
  assert.equal(shouldLoad({ ...ok, host: '' }), false);
});

test('opt-out and Global Privacy Control win', () => {
  assert.equal(shouldLoad({ ...ok, optedOut: true }), false);
  assert.equal(shouldLoad({ ...ok, gpc: true }), false);
  assert.equal(shouldLoad({ ...ok, gpc: undefined }), true);
});

test('rejects missing or malformed ids', () => {
  for (const id of [undefined, '', 'GTM-', 'GTM-abc', 'UA-12345', 'GTM-ABC', '<script>']) assert.equal(shouldLoad({ ...ok, id }), false, String(id));
  assert.equal(validAnalyticsId('GTM-TWFCLVQK'), true);
  assert.equal(shouldLoad(), false);
});

test('meta parsing and state description', () => {
  assert.deepEqual(parseAnalyticsMeta('{"id":"GTM-TWFCLVQK","host":"Example.org"}'), { id: 'GTM-TWFCLVQK', host: 'example.org' });
  assert.equal(parseAnalyticsMeta('nope'), null);
  assert.equal(parseAnalyticsMeta('{"id":"x","host":"a"}'), null);
  assert.equal(analyticsState(ok), 'on');
  assert.equal(analyticsState({ ...ok, optedOut: true }), 'off');
  assert.equal(analyticsState({ ...ok, gpc: true }), 'gpc');
  assert.equal(analyticsState({ ...ok, hostname: 'localhost' }), 'other-host');
  assert.equal(analyticsState({ ...ok, id: undefined }), 'unconfigured');
});
