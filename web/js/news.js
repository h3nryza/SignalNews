// News board: reads news.json (built from docs/log.md) and renders the front page,
// single releases and the weekly newsletter archive. No frameworks, relative URLs only.

const $ = (sel, root = document) => root.querySelector(sel);
const main = $('#main');
const state = { news: null, area: null, agent: null, repo: 'h3nryza/Claude_SignalDesk' };

try {
  const t = JSON.parse(localStorage.getItem('signaldesk:state:v1') || '{}')?.prefs?.theme;
  if (t === 'light' || t === 'dark') document.documentElement.dataset.theme = t;
} catch { /* storage unavailable */ }

function el(tag, attrs = {}, ...kids) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === false || v == null) continue;
    if (k === 'class') n.className = v;
    else if (k === 'html') n.innerHTML = v;
    else n.setAttribute(k, v === true ? '' : v);
  }
  for (const kid of kids.flat()) if (kid != null) n.append(kid.nodeType ? kid : document.createTextNode(kid));
  return n;
}

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
function fmtDate(s, short = false) {
  const m = String(s || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return s || '';
  const mon = MONTHS[+m[2] - 1];
  return `${+m[3]} ${short ? mon.slice(0, 3) : mon} ${m[1]}`;
}
const plural = (n, a, b) => `${n} ${n === 1 ? a : b}`;
const list = (a) => (a.length < 2 ? a.join('') : `${a.slice(0, -1).join(', ')} and ${a[a.length - 1]}`);
const cap = (s) => (s ? s[0].toUpperCase() + s.slice(1) : s);

function plain(html) {
  return html.replace(/<[^>]+>/g, '').replace(/&quot;/g, '"').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>');
}
function firstPara(e) { return (e.bodyHtml.match(/<p>[\s\S]*?<\/p>/) || [e.bodyHtml])[0]; }
function excerpt(e, n = 170) {
  const t = plain(firstPara(e)).trim();
  if (t.length <= n) return t;
  return `${t.slice(0, n).replace(/\s+\S*$/, '')}…`;
}

function byline(e, withDate = true, flag = null) {
  return el('p', { class: 'byline' },
    flag ? el('span', { class: 'badge badge--accent' }, flag) : null,
    el('span', { class: 'byline__agent' }, e.agent),
    el('span', { class: 'badge' }, e.area),
    withDate ? el('time', { datetime: e.date }, fmtDate(e.date, true)) : null);
}

function storyLink(e, cls) {
  return el('a', { class: cls, href: `#e/${e.id}` }, e.headline);
}

// ---------- filters ----------
function visible() {
  return state.news.entries.filter((e) => (!state.area || e.area === state.area) && (!state.agent || e.agent === state.agent));
}

function renderFilters() {
  const { areas, agents } = state.news;
  const mk = (box, items, key, label) => {
    box.replaceChildren(el('span', { class: 'filters__label' }, label));
    for (const it of items) {
      const b = el('button', { class: 'chip', type: 'button', 'aria-pressed': String(state[key] === it.name) }, it.name, el('span', { class: 'count' }, String(it.count)));
      b.addEventListener('click', () => { state[key] = state[key] === it.name ? null : it.name; route(); });
      box.append(b);
    }
  };
  mk($('#f-area'), areas, 'area', 'Area');
  mk($('#f-agent'), agents, 'agent', 'Agent');
  $('#f-clear').hidden = !(state.area || state.agent);
}
$('#f-clear').addEventListener('click', () => { state.area = state.agent = null; route(); });

// ---------- views ----------
function renderFront() {
  const all = visible();
  main.replaceChildren();
  if (!all.length) {
    main.append(el('div', { class: 'empty' }, el('h2', {}, 'No releases match those filters'),
      el('p', {}, 'Clear a filter to see the whole wire.')));
    return;
  }
  const [lead, ...rest] = all;
  const wire = rest.slice(0, 3);
  const briefs = rest.slice(3);

  const leadEl = el('article', { class: 'lead', id: lead.id },
    el('h2', { class: 'lead__headline' }, storyLink(lead, 'headline-link')),
    byline(lead, true, state.area || state.agent ? 'Top match' : 'Latest'),
    el('div', { class: 'prose', html: (lead.dateline ? `<p class="dateline">${esc(lead.dateline)}</p>` : '') + lead.bodyHtml }),
    el('p', { class: 'lead__more' }, el('a', { href: `#e/${lead.id}` }, 'Open this release'), lead.session ? el('span', { class: 'session' }, `session ${lead.session}`) : null));

  const front = el('div', { class: 'front' }, leadEl);
  if (wire.length) {
    front.append(el('aside', { class: 'wire', 'aria-label': 'Also on the wire' },
      el('h2', { class: 'section-title' }, 'Also on the wire'),
      el('ol', { class: 'wire__list' }, wire.map((e) => el('li', { class: 'wire__item', id: e.id },
        storyLink(e, 'wire__headline'), byline(e), el('p', { class: 'wire__excerpt' }, excerpt(e)))))));
  }
  main.append(front);

  if (briefs.length) {
    main.append(el('section', { class: 'briefs', 'aria-labelledby': 'briefs-h' },
      el('h2', { class: 'section-title', id: 'briefs-h' }, 'Earlier releases'),
      el('div', { class: 'briefs__cols' }, briefs.map((e) => el('article', { class: 'brief', id: e.id },
        byline(e), el('h3', { class: 'brief__headline' }, storyLink(e, 'headline-link')), el('p', { class: 'brief__excerpt' }, excerpt(e, 150)))))));
  }
}

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

function renderStory(id) {
  const e = state.news.entries.find((x) => x.id === id);
  main.replaceChildren();
  if (!e) {
    main.append(el('div', { class: 'empty' }, el('h2', {}, 'Release not found'), el('p', {}, 'It may have been renamed. Try the front page.'),
      el('p', {}, el('a', { class: 'btn', href: '#front' }, 'Back to the front page'))));
    return;
  }
  const idx = state.news.entries.indexOf(e);
  const newer = state.news.entries[idx - 1];
  const older = state.news.entries[idx + 1];
  const wk = state.news.weeks.find((w) => w.key === e.week);
  document.title = `${e.headline} - SignalDesk Dispatch`;
  main.append(el('article', { class: 'story' },
    el('p', { class: 'crumbs' }, el('a', { href: '#front' }, 'Front page'), wk ? [' / ', el('a', { href: `#issue/${wk.key}` }, `Week ${wk.week}, ${wk.year}`)] : null),
    el('h2', { class: 'story__headline' }, e.headline),
    byline(e),
    el('div', { class: 'prose', html: (e.dateline ? `<p class="dateline">${esc(e.dateline)}</p>` : '') + e.bodyHtml }),
    e.session ? el('p', { class: 'session' }, `Filed in session ${e.session}`) : null,
    el('nav', { class: 'pager', 'aria-label': 'More releases' },
      newer ? el('a', { href: `#e/${newer.id}`, rel: 'prev' }, el('span', { class: 'pager__dir' }, 'Newer'), newer.headline) : el('span'),
      older ? el('a', { href: `#e/${older.id}`, rel: 'next' }, el('span', { class: 'pager__dir' }, 'Older'), older.headline) : el('span'))));
}

function renderIssues() {
  main.replaceChildren();
  const { weeks } = state.news;
  const head = el('div', { class: 'issues__head' },
    el('h2', { class: 'page-title' }, 'Weekly newsletter'),
    el('p', { class: 'lede' }, 'One issue per ISO week, assembled from that week’s press releases. Subscribe in any feed reader and each release arrives as it is published.'),
    el('p', {}, el('a', { class: 'btn btn--primary', href: 'news.xml' }, 'Subscribe via RSS')));
  main.append(head);
  if (!weeks.length) { main.append(el('p', { class: 'status' }, 'No issues yet. The first one is written after the first full week.')); return; }
  main.append(el('ol', { class: 'issue-list' }, weeks.map((w) => el('li', { class: 'issue-row' },
    el('a', { class: 'issue-row__title', href: `#issue/${w.key}` }, `Week ${w.week}, ${w.year}`),
    el('span', { class: 'issue-row__range' }, `${fmtDate(w.start, true)} to ${fmtDate(w.end, true)}`),
    el('span', { class: 'issue-row__what' }, `${plural(w.count, 'release', 'releases')} · ${w.areas.map((a) => a.name).join(', ')}`)))));
}

function renderIssue(key) {
  const w = state.news.weeks.find((x) => x.key === key);
  main.replaceChildren();
  if (!w) {
    main.append(el('div', { class: 'empty' }, el('h2', {}, 'Issue not found'), el('p', {}, el('a', { class: 'btn', href: '#issues' }, 'See all issues'))));
    return;
  }
  const entries = w.entryIds.map((id) => state.news.entries.find((e) => e.id === id)).filter(Boolean);
  document.title = `${w.title} - SignalDesk Dispatch`;
  const areaText = w.areas.map((a) => `${a.name} (${a.count})`);
  const i = state.news.weeks.indexOf(w);
  const newer = state.news.weeks[i - 1];
  const older = state.news.weeks[i + 1];
  const issue = el('article', { class: 'issue' },
    el('p', { class: 'crumbs' }, el('a', { href: '#issues' }, 'Weekly newsletter'), ` / ${w.key}`),
    el('h2', { class: 'story__headline' }, w.title),
    el('p', { class: 'issue__range' }, `${fmtDate(w.start)} to ${fmtDate(w.end)}`),
    el('p', { class: 'lede' }, `${cap(plural(w.count, 'press release', 'press releases'))} crossed the desk this week, covering ${list(areaText)}. ${cap(plural(w.agents.length, 'agent', 'agents'))} filed: ${list(w.agents)}.`),
    el('nav', { class: 'toc', 'aria-label': 'In this issue' }, el('h3', { class: 'section-title' }, 'In this issue'),
      el('ul', {}, entries.map((e) => el('li', {}, el('a', { href: `#e/${e.id}` }, e.headline), el('span', { class: 'toc__who' }, ` ${e.agent}, ${fmtDate(e.date, true)}`))))));
  for (const e of entries) {
    issue.append(el('section', { class: 'issue__item' },
      el('h3', { class: 'issue__headline' }, el('a', { href: `#e/${e.id}`, class: 'headline-link' }, e.headline)),
      byline(e),
      el('div', { class: 'prose', html: (e.dateline ? `<p class="dateline">${esc(e.dateline)}</p>` : '') + e.bodyHtml })));
  }
  if (state.news.next?.length) {
    issue.append(el('section', { class: 'issue__next' }, el('h3', { class: 'section-title' }, 'Coming next'),
      el('ul', {}, state.news.next.map((t) => el('li', {}, `${t.id} ${t.text}`, t.owner ? el('span', { class: 'toc__who' }, ` ${t.owner}`) : null)))));
  }
  issue.append(el('p', { class: 'issue__src' }, el('a', { href: `https://github.com/${state.repo}/blob/main/docs/newsletter/${w.key}.md` }, 'Markdown source on GitHub')));
  issue.append(el('nav', { class: 'pager', 'aria-label': 'More issues' },
    newer ? el('a', { href: `#issue/${newer.key}` }, el('span', { class: 'pager__dir' }, 'Newer issue'), newer.title.replace('SignalDesk Weekly — ', '')) : el('span'),
    older ? el('a', { href: `#issue/${older.key}` }, el('span', { class: 'pager__dir' }, 'Older issue'), older.title.replace('SignalDesk Weekly — ', '')) : el('span')));
  main.append(issue);
}

// ---------- routing ----------
function route(focus = false) {
  if (!state.news) return;
  const h = decodeURIComponent(location.hash.replace(/^#/, ''));
  let view = 'front';
  document.title = 'SignalDesk Dispatch - project news';
  if (h.startsWith('e/')) { view = 'story'; renderStory(h.slice(2)); }
  else if (h.startsWith('issue/')) { view = 'issues'; renderIssue(h.slice(6)); }
  else if (h === 'issues') { view = 'issues'; renderIssues(); }
  else if (h && h !== 'front' && state.news.entries.some((e) => e.id === h)) { view = 'story'; renderStory(h); } // RSS links: news.html#<id>
  else renderFront();
  for (const a of document.querySelectorAll('.sections a')) {
    if (a.dataset.view === view || (view === 'story' && a.dataset.view === 'front')) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
  }
  $('#filters').hidden = view !== 'front';
  if (view === 'front') renderFilters();
  if (focus) { window.scrollTo(0, 0); main.focus({ preventScroll: true }); }
}

function meta() {
  const n = state.news;
  const latest = n.entries[0];
  $('#meta').textContent = n.entries.length
    ? `${plural(n.entries.length, 'release', 'releases')} · ${plural(n.weeks.length, 'weekly issue', 'weekly issues')} · latest ${fmtDate(latest.date)}`
    : 'No releases yet';
}

async function init() {
  try {
    const res = await fetch('news.json', { cache: 'no-cache' });
    if (!res.ok) throw new Error(`news.json returned ${res.status}`);
    state.news = await res.json();
  } catch (err) {
    main.replaceChildren(el('div', { class: 'empty' }, el('h2', {}, 'The news feed is not available'),
      el('p', {}, 'news.json could not be loaded. When running locally, build the site first with npm run build.'),
      el('p', {}, el('button', { class: 'btn', type: 'button', id: 'retry' }, 'Try again'))));
    $('#meta').textContent = 'Offline';
    $('#retry').addEventListener('click', () => location.reload());
    return;
  }
  fetch('data/index.json').then((r) => (r.ok ? r.json() : null)).then((j) => { if (j?.repo) state.repo = j.repo; }).catch(() => {});
  meta();
  route();
  window.addEventListener('hashchange', () => route(true));
}
init();
