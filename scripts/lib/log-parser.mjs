// Pure helpers for the mission log (docs/log.md) -> news entries -> weekly issues.
// No I/O here; scripts/build.mjs and scripts/newsletter.mjs do the reading and writing.

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August',
  'September', 'October', 'November', 'December'];

const FIELD_RE = /\*\*\s*(Agent|Session|Date|Area)\s*:\s*\*\*\s*([^·|\n]*?)\s*(?=(?:[·|]\s*\*\*)|$)/gi;

function cleanValue(v) {
  return String(v ?? '').replace(/^[`'"\s]+|[`'"\s]+$/g, '').trim();
}

/** Normalise odd date spellings to YYYY-MM-DD; returns '' when hopeless. */
export function normaliseDate(raw) {
  const s = cleanValue(raw);
  let m = s.match(/(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/);
  if (m) return `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`;
  m = s.match(/(\d{1,2})\s+([A-Za-z]{3,9})\.?,?\s+(\d{4})/);
  if (m) {
    const mi = MONTHS.findIndex((n) => n.toLowerCase().startsWith(m[2].slice(0, 3).toLowerCase()));
    if (mi >= 0) return `${m[3]}-${String(mi + 1).padStart(2, '0')}-${m[1].padStart(2, '0')}`;
  }
  return '';
}

/**
 * Parse docs/log.md. Tolerant: missing meta fields become '', entries without a
 * headline are dropped, stray `---` rules and CRLF line endings are fine.
 * @returns {{headline:string, agent:string, session:string, date:string, area:string, dateline:string, bodyMd:string}[]}
 */
export function parseLog(md) {
  const lines = String(md ?? '').replace(/\r\n?/g, '\n').split('\n');
  const blocks = [];
  let cur = null;
  let inFence = false;
  for (const line of lines) {
    if (/^\s*(```|~~~)/.test(line)) inFence = !inFence;
    const h = !inFence && line.match(/^#{3}\s+(.+?)\s*#*\s*$/);
    if (h) {
      cur = { headline: h[1].replace(/\*\*|__/g, '').trim(), lines: [] };
      blocks.push(cur);
    } else if (!inFence && (/^#{1,2}\s/.test(line) || /^#{3,6}\s*$/.test(line))) {
      cur = null; // a new top-level section ends the entry
    } else if (cur) {
      cur.lines.push(line);
    }
  }

  const entries = [];
  for (const b of blocks) {
    if (!b.headline) continue;
    // drop trailing rules/blank lines
    while (b.lines.length && /^\s*(-{3,}|\*{3,}|_{3,})?\s*$/.test(b.lines[b.lines.length - 1])) b.lines.pop();
    let i = 0;
    while (i < b.lines.length && !b.lines[i].trim()) i++;
    let meta = {};
    // meta line: first non-empty line that contains an **Agent:**-style field
    const metaIdx = b.lines.findIndex((l, idx) => idx >= i && /\*\*\s*(Agent|Date|Area|Session)\s*:/i.test(l));
    let rest = b.lines;
    if (metaIdx >= 0 && metaIdx - i <= 3) {
      const metaLine = b.lines[metaIdx];
      for (const m of metaLine.matchAll(FIELD_RE)) meta[m[1].toLowerCase()] = cleanValue(m[2]);
      rest = [...b.lines.slice(0, metaIdx), ...b.lines.slice(metaIdx + 1)];
    }
    let body = rest.join('\n').replace(/^\s*\n+/, '').replace(/\s+$/, '');
    let dateline = '';
    const dl = body.match(/^\*\*([^*\n]{3,120}?)\*\*\s*[-–—:]\s*/);
    if (dl) {
      dateline = dl[1].trim();
      body = body.slice(dl[0].length);
    }
    const date = normaliseDate(meta.date) || normaliseDate(dateline);
    entries.push({
      headline: b.headline,
      agent: meta.agent || 'Unknown',
      session: meta.session || '',
      date,
      area: (meta.area || 'programme').toLowerCase(),
      dateline,
      bodyMd: body,
    });
  }
  return entries;
}

function pad(n) { return String(n).padStart(2, '0'); }

/** ISO-8601 week of a YYYY-MM-DD date (UTC arithmetic). */
export function isoWeekOf(dateStr) {
  const m = String(dateStr || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return null;
  const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
  if (Number.isNaN(d.getTime())) return null;
  const day = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - day); // Thursday of this week decides the year
  const year = d.getUTCFullYear();
  const week = Math.ceil(((d - Date.UTC(year, 0, 1)) / 86400000 + 1) / 7);
  return { year, week, key: `${year}-W${pad(week)}` };
}

/** Monday and Sunday (YYYY-MM-DD) of an ISO week. */
export function isoWeekRange(year, week) {
  const jan4 = new Date(Date.UTC(year, 0, 4));
  const mondayW1 = new Date(jan4);
  mondayW1.setUTCDate(jan4.getUTCDate() - ((jan4.getUTCDay() || 7) - 1));
  const start = new Date(mondayW1);
  start.setUTCDate(mondayW1.getUTCDate() + (week - 1) * 7);
  const end = new Date(start);
  end.setUTCDate(start.getUTCDate() + 6);
  const f = (x) => x.toISOString().slice(0, 10);
  return { start: f(start), end: f(end) };
}

/** Group entries (any order) by ISO week; weeks newest first, entries newest first. */
export function groupByIsoWeek(entries) {
  const map = new Map();
  for (const e of entries) {
    const w = isoWeekOf(e.date);
    if (!w) continue;
    if (!map.has(w.key)) map.set(w.key, { ...w, ...isoWeekRange(w.year, w.week), entries: [] });
    map.get(w.key).entries.push(e);
  }
  const weeks = [...map.values()].sort((a, b) => (a.key < b.key ? 1 : -1));
  for (const w of weeks) {
    // stable: later log position first within the same date
    w.entries = w.entries.map((e, i) => [e, i]).sort((a, b) => (a[0].date === b[0].date ? b[1] - a[1] : a[0].date < b[0].date ? 1 : -1)).map((x) => x[0]);
  }
  return weeks;
}

export function weekTitle(week) {
  return `SignalDesk Weekly — Week ${week.week}, ${week.year}`;
}

function fmtDate(s) {
  const m = s.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  return m ? `${+m[3]} ${MONTHS[+m[2] - 1]} ${m[1]}` : s;
}

function list(items) {
  if (items.length <= 1) return items.join('');
  return `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`;
}

function plural(n, one, many) { return `${n} ${n === 1 ? one : many}`; }

export function countBy(entries, key) {
  const m = new Map();
  for (const e of entries) m.set(e[key], (m.get(e[key]) || 0) + 1);
  return [...m.entries()].sort((a, b) => b[1] - a[1] || String(a[0]).localeCompare(String(b[0])));
}

/** Open items (`- [ ] ...`) from docs/tasks.md, in file order. */
export function parseOpenTasks(tasksMd) {
  const out = [];
  let section = '';
  for (const line of String(tasksMd ?? '').split(/\r?\n/)) {
    const s = line.match(/^##\s+(.*)/);
    if (s) { section = s[1].trim(); continue; }
    const t = line.match(/^\s*[-*]\s+\[ \]\s+(.*)$/);
    if (t) {
      const m = t[1].match(/^(\S+)\s+(.*?)(?:\s+\(([^)]*)\))?\s*$/);
      out.push({ id: m ? m[1] : '', text: m ? m[2] : t[1], owner: m?.[3] || '', section });
    }
  }
  return out;
}

/** Breadth-first pick of open tasks: one per section, then a second per section, up to n. */
export function pickNext(tasks, n = 6) {
  const bySection = new Map();
  for (const t of tasks) {
    if (!bySection.has(t.section)) bySection.set(t.section, []);
    bySection.get(t.section).push(t);
  }
  const out = [];
  for (let round = 0; out.length < n; round++) {
    let any = false;
    for (const list of bySection.values()) {
      if (list[round]) { any = true; if (out.length < n) out.push(list[round]); }
    }
    if (!any) break;
  }
  return out;
}

/**
 * Markdown for one weekly issue.
 * @param week   result of groupByIsoWeek()[n]
 * @param entries the entries to print (normally week.entries)
 * @param opts   { openTasks?: ReturnType<typeof parseOpenTasks>, siteUrl?: string }
 */
export function renderIssueMarkdown(week, entries = week.entries, opts = {}) {
  const areas = countBy(entries, 'area');
  const agents = countBy(entries, 'agent');
  const L = [];
  L.push(`# ${weekTitle(week)}`);
  L.push('');
  L.push(`*${fmtDate(week.start)} to ${fmtDate(week.end)}. Generated from the mission log; do not edit by hand.*`);
  L.push('');
  const areaText = areas.map(([a, n]) => `${a} (${n})`);
  const agentText = agents.map(([a]) => a);
  if (!entries.length) {
    L.push('A quiet week on the wire: nothing was logged.');
  } else {
    L.push(`${plural(entries.length, 'press release', 'press releases')} crossed the desk this week, covering ${list(areaText)}. `
      + `${plural(agents.length, 'agent', 'agents')} filed: ${list(agentText)}.`);
    L.push('');
    L.push('In this issue:');
    L.push('');
    for (const e of entries) L.push(`- ${e.headline} (${e.agent}, ${fmtDate(e.date)})`);
  }
  for (const e of entries) {
    L.push('');
    L.push(`## ${e.headline}`);
    L.push('');
    L.push(`*${e.agent} · ${e.area} · ${fmtDate(e.date)}${e.session ? ` · session ${e.session}` : ''}*`);
    L.push('');
    const body = e.bodyMd.trim();
    L.push(e.dateline ? `**${e.dateline}** - ${body}` : body);
  }
  const next = pickNext(opts.openTasks || [], 6);
  if (next.length) {
    L.push('');
    L.push('## Coming next');
    L.push('');
    for (const t of next) L.push(`- ${t.id ? `${t.id} ` : ''}${t.text}${t.owner ? ` (${t.owner})` : ''}`);
  }
  L.push('');
  L.push('---');
  L.push('');
  L.push(`Subscribe: [RSS feed](${(opts.siteUrl || '').replace(/\/?$/, '/')}news.xml) · [News board](${(opts.siteUrl || '').replace(/\/?$/, '/')}news.html)`);
  L.push('');
  return L.join('\n');
}

/** Minimal markdown -> HTML for log bodies (paragraphs, bold, italic, code, links). Escapes everything first. */
export function mdInlineToHtml(md) {
  const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  return String(md ?? '').split(/\n{2,}/).map((p) => p.trim()).filter(Boolean).map((p) => {
    let h = esc(p);
    h = h.replace(/`([^`]+)`/g, '<code>$1</code>');
    h = h.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
    h = h.replace(/(^|[^*])\*([^*\s][^*]*)\*(?!\*)/g, '$1<em>$2</em>');
    h = h.replace(/\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g, '<a href="$2">$1</a>');
    return `<p>${h.replace(/\n/g, ' ')}</p>`;
  }).join('\n');
}
