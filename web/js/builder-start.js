// "Start or import" sheet: reload the site's file, start blank, paste YAML, import OPML.

import { h, icon, sheet, toast, plural, uid } from './builder-dom.js';
import { parseOpml } from './lib/opml.js';
import * as M from './lib/yaml-model.js';

const looksLikeOpml = (t) => /<opml[\s>]|<outline[\s>]/i.test(t);

export function readFile(file) {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result));
    r.onerror = () => reject(r.error);
    r.readAsText(file);
  });
}

function countFolders(list) { return list.reduce((n, f) => n + 1 + countFolders(f.folders || []), 0); }
function flatten(list, depth = 0, out = []) { for (const f of list) { out.push({ f, depth }); flatten(f.folders || [], depth + 1, out); } return out; }
const srcCount = (f) => f.sources.length + (f.folders || []).reduce((n, x) => n + srcCount(x), 0);

/** Open the sheet. mode: undefined (home) | 'paste' | 'opml'. extra: { text } to prefill. */
export function openStart(ctx, mode, extra = {}) {
  const body = h('div', { class: 'start' });
  const s = sheet({ title: 'Start or import', body, wide: true });

  const back = () => h('button', { class: 'btn btn--ghost', type: 'button', onclick: home }, icon('chevron', 'icon--flip'), 'Back');

  function option(ic, title, desc, run) {
    return h('button', { class: 'startopt', type: 'button', onclick: run }, h('span', { class: 'startopt__icon' }, icon(ic)), h('span', { class: 'startopt__text' }, h('strong', null, title), h('span', null, desc)));
  }

  function replaceWith(config, message) {
    ctx.commit(() => { ctx.state.config = config; ctx.state.ui.selected.clear(); ctx.state.ui.collapsed.clear(); ctx.state.ui.filter = ''; });
    ctx.state.ui.tab = 'sources'; ctx.rerender(); ctx.renderTabs();
    s.close();
    toast(message, { action: { label: 'Undo', run: () => ctx.undo() } });
  }

  function home() {
    body.replaceChildren(
      h('p', { class: 'sheet__lead' }, 'Pick where your subscriptions come from. Nothing is saved anywhere until you copy or download the YAML.'),
      h('div', { class: 'startopts' },
        ctx.loadedFrom ? option('rss', 'Reload the site file', `Discard changes and load feeds.yaml again (${ctx.loadedFrom}).`, () => { const r = M.fromYaml(ctx.baselineYaml); if (r.config) replaceWith(r.config, 'Reloaded feeds.yaml.'); }) : null,
        option('file', 'Start blank', 'An empty desk with sensible settings.', () => replaceWith(M.emptyConfig(), 'Started a blank desk.')),
        option('code', 'Paste YAML', 'Paste the contents of an existing feeds.yaml.', () => pasteView()),
        option('upload', 'Import OPML', 'Bring over subscriptions from Feedly, Inoreader, NetNewsWire and others.', () => opmlView())));
  }

  function pasteView(text = '', error = '') {
    const id = uid('paste');
    const ta = h('textarea', { class: 'textarea textarea--mono', id, rows: 12, spellcheck: 'false', placeholder: 'settings:\n  title: My desk\nfolders:\n  - name: News\n    sources:\n      - name: BBC\n        url: https://feeds.bbci.co.uk/news/rss.xml' });
    ta.value = text;
    const status = h('p', { class: 'hint', role: 'status', 'aria-live': 'polite' });
    const load = h('button', { class: 'btn btn--primary', type: 'button', disabled: true }, 'Load YAML');
    const check = () => {
      if (!ta.value.trim()) { status.textContent = 'Paste YAML above.'; status.className = 'hint'; load.disabled = true; ta.removeAttribute('aria-invalid'); return null; }
      if (looksLikeOpml(ta.value)) { status.textContent = 'This looks like OPML, not YAML. Use Import OPML instead.'; status.className = 'field-error'; load.disabled = true; return null; }
      const r = M.fromYaml(ta.value);
      if (r.error) { status.textContent = `${r.error.line ? `Line ${r.error.line}: ` : ''}${r.error.message}`; status.className = 'field-error'; ta.setAttribute('aria-invalid', 'true'); load.disabled = true; return null; }
      ta.removeAttribute('aria-invalid');
      const n = M.allSources(r.config).length;
      status.textContent = `Looks good: ${plural(n, 'source')} in ${plural(countFolders(r.config.folders), 'folder')}.`; status.className = 'hint hint--ok'; load.disabled = false;
      return r.config;
    };
    ta.addEventListener('input', check);
    load.addEventListener('click', () => { const c = check(); if (c) replaceWith(c, `Loaded ${plural(M.allSources(c).length, 'source')} from pasted YAML.`); });
    body.replaceChildren(
      h('div', { class: 'field' }, h('label', { class: 'label', for: id }, 'feeds.yaml contents'), ta, status),
      h('div', { class: 'start__actions' }, back(), load));
    if (error) { status.textContent = error; status.className = 'field-error'; }
    else check();
    ta.focus();
  }

  function opmlView(error = '') {
    const input = h('input', { class: 'visually-hidden', type: 'file', id: 'opml-file', accept: '.opml,.xml,.txt,text/xml,application/xml,text/x-opml' });
    const zone = h('label', { class: 'dropbox', for: 'opml-file' }, icon('upload'), h('strong', null, 'Choose an OPML file'), h('span', null, 'or drag it anywhere onto this page'),
      h('span', { class: 'hint' }, 'Feedly: Organize sources, OPML export. Inoreader: Preferences, Import / Export.'));
    const err = h('p', { class: 'field-error', role: 'alert', hidden: !error }, error);
    input.addEventListener('change', async () => {
      const f = input.files?.[0]; if (!f) return;
      try { summary(await readFile(f), f.name); } catch { err.textContent = 'Could not read that file.'; err.hidden = false; }
    });
    body.replaceChildren(zone, input, err, h('div', { class: 'start__actions' }, back()));
    zone.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); input.click(); } });
    zone.tabIndex = 0;
    zone.focus();
  }

  function summary(text, name = 'OPML file') {
    if (!looksLikeOpml(text)) {
      const r = M.fromYaml(text);
      if (r.config && M.allSources(r.config).length) { pasteView(text); return; }
      opmlView(`${name} does not look like OPML. Export "OPML" from your reader and try again.`); return;
    }
    const parsed = parseOpml(text);
    if (parsed.error || !parsed.folders.length) { opmlView(parsed.error || 'No subscriptions found in that file.'); return; }
    const trial = M.mergeFolders(structuredClone(ctx.state.config), parsed.folders);
    const list = flatten(parsed.folders);
    body.replaceChildren(
      h('div', { class: 'opmlsum' },
        h('p', { class: 'opmlsum__big' }, h('strong', { class: 'num' }, String(trial.added)), ` new ${trial.added === 1 ? 'feed' : 'feeds'} in `, h('strong', { class: 'num' }, String(countFolders(parsed.folders))), ` ${countFolders(parsed.folders) === 1 ? 'folder' : 'folders'}`),
        trial.skipped ? h('p', { class: 'hint' }, `${plural(trial.skipped, 'feed')} already in your list will be skipped.`) : null,
        h('p', { class: 'hint' }, `From ${name}${parsed.title ? ` (${parsed.title})` : ''}. Folders become SignalDesk folders; feeds at the top level go into "Imported". They are added to your current list, nothing is replaced.`),
        h('ul', { class: 'opmlsum__list' }, ...list.slice(0, 14).map(({ f, depth }) => h('li', { style: `--depth:${depth}` }, icon('folder', 'icon--sm'), h('span', null, f.name), h('span', { class: 'badge num' }, String(srcCount(f))))),
          list.length > 14 ? h('li', { class: 'hint' }, `and ${list.length - 14} more folders`) : null)),
      h('div', { class: 'start__actions' }, back(), h('button', { class: 'btn btn--primary', type: 'button', disabled: !trial.added, onclick: () => {
        let res;
        ctx.commit(() => { res = M.mergeFolders(ctx.state.config, parsed.folders); });
        ctx.state.ui.tab = 'sources'; ctx.rerender(); ctx.renderTabs();
        s.close();
        toast(`Imported ${plural(res.added, 'feed')}${res.skipped ? `, skipped ${res.skipped} duplicates` : ''}.`, { action: { label: 'Undo', run: () => ctx.undo() } });
      } }, icon('check'), `Import ${plural(trial.added, 'feed')}`)));
  }

  ctx.startSheet = { summary, close: () => s.close() };
  s.el.addEventListener('close', () => { ctx.startSheet = null; });
  if (mode === 'paste') pasteView(extra.text || '');
  else if (mode === 'opml') { if (extra.text) summary(extra.text, extra.name); else opmlView(); }
  else home();
}

/** Route dropped / picked text to the right flow. */
export function importText(ctx, text, name) {
  if (looksLikeOpml(text)) openStart(ctx, 'opml', { text, name });
  else openStart(ctx, 'paste', { text });
}
