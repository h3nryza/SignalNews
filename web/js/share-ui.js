// Share sheet: native share when available, plus explicit targets.

import { html, icon, render, $, openDialog, sheetHead, toast, copyText, promptDialog } from './dom.js';
import { SHARE_TARGETS, shareUrl, shareClipboardText, normalizeInstance } from './lib/share.js';
import { outletOf } from './data.js';

const MASTODON_KEY = 'signaldesk:mastodon';
let item = null;

export function openShare(it) {
  item = it;
  const dlg = $('#dlg-share');
  const canNative = typeof navigator.share === 'function';
  const instance = localStorage.getItem(MASTODON_KEY);
  render(dlg, html`<div class="share">
    ${sheetHead('dlg-share-title', 'Share story')}
    <div class="sheet__body">
      <div class="share__preview">
        <p class="share__src">${outletOf(it).name}</p>
        <p class="share__title">${it.title}</p>
        <p class="share__url">${it.url}</p>
      </div>
      ${canNative ? html`<button class="btn btn--primary share__native" type="button" data-share="native">${icon('i-share')}Share with another app</button>` : ''}
      <ul class="share__grid" role="list">
        ${SHARE_TARGETS.map((t) => html`<li><button class="share__target" type="button" data-share="${t.id}">
          <span class="share__icon">${icon(t.icon)}</span>
          <span class="share__label">${t.label}</span>
          ${t.id === 'mastodon' && instance ? html`<span class="share__hint">${instance}</span>` : ''}
          ${t.id === 'medium' ? html`<span class="share__hint">copies text</span>` : ''}
        </button></li>`)}
      </ul>
      ${instance ? html`<button class="btn btn--ghost btn--sm share__reset" type="button" data-share="mastodon-reset">Change Mastodon server (${instance})</button>` : ''}
    </div>
  </div>`);
  if (!dlg.dataset.bound) {
    dlg.dataset.bound = '1';
    dlg.addEventListener('click', onClick);
  }
  openDialog(dlg, { focus: canNative ? '[data-share="native"]' : '[data-share="x"]' });
}

function openWindow(url) {
  if (url.startsWith('mailto:')) { location.href = url; return; }
  const w = window.open(url, '_blank', 'noopener,noreferrer');
  if (!w) location.href = url;
}

async function onClick(e) {
  const dlg = $('#dlg-share');
  if (e.target.closest('[data-close]')) { dlg.close(); return; }
  const b = e.target.closest('[data-share]');
  if (!b || !item) return;
  const id = b.dataset.share;
  const payload = { url: item.url, title: item.title, text: item.summary };
  if (id === 'native') {
    try { await navigator.share({ title: item.title, text: item.title, url: item.url }); dlg.close(); } catch (err) { if (err?.name !== 'AbortError') toast('Sharing was blocked. Pick a target below instead.'); }
    return;
  }
  if (id === 'copy') {
    const ok = await copyText(item.url);
    toast(ok ? 'Link copied' : 'Could not copy. Press and hold the link to copy it.', { tone: ok ? undefined : 'error' });
    if (ok) dlg.close();
    return;
  }
  if (id === 'medium') {
    const ok = await copyText(shareClipboardText(payload));
    openWindow(shareUrl('medium', payload));
    toast(ok ? 'Medium has no share link. Title and link are copied: paste them into the new story.' : 'Medium has no share link. Copy the title and link from the story to paste them.', { timeout: 8000 });
    dlg.close();
    return;
  }
  if (id === 'mastodon-reset') { localStorage.removeItem(MASTODON_KEY); openShare(item); return; }
  if (id === 'mastodon') {
    let inst = localStorage.getItem(MASTODON_KEY);
    if (!inst) {
      const v = await promptDialog({
        title: 'Your Mastodon server', label: 'Server address', placeholder: 'mastodon.social',
        hint: 'Asked once and remembered in this browser. You can also type @you@server.', confirm: 'Continue',
        validate: (x) => (normalizeInstance(x) ? null : 'Enter a server like mastodon.social or hachyderm.io'),
      });
      inst = normalizeInstance(v);
      if (!inst) return;
      localStorage.setItem(MASTODON_KEY, inst);
    }
    openWindow(shareUrl('mastodon', payload, { instance: inst }));
    if (dlg.open) dlg.close();
    return;
  }
  const url = shareUrl(id, payload);
  if (url) { openWindow(url); dlg.close(); }
}
