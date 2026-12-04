#!/usr/bin/env node
// Assemble dist/: web/ + data/ + feeds.yaml + news.json + news.xml + version.json (+ CNAME, .nojekyll, 404.html)
// usage: node scripts/build.mjs [--data data] [--out dist]
import { readFileSync, writeFileSync, mkdirSync, rmSync, cpSync, existsSync, readdirSync, statSync } from 'node:fs';
import { resolve, dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execSync } from 'node:child_process';
import yaml from 'js-yaml';
import { parseLog, groupByIsoWeek, weekTitle, countBy, parseOpenTasks, pickNext, mdInlineToHtml } from './lib/log-parser.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');

function arg(name, def) {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 && process.argv[i + 1] ? process.argv[i + 1] : def;
}

const xml = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const cdata = (s) => `<![CDATA[${String(s).replace(/]]>/g, ']]]]><![CDATA[>')}]]>`;

export function slug(s) {
  return String(s).toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60);
}

export function buildNews(logMd, tasksMd = '', now = new Date()) {
  const parsed = parseLog(logMd);
  const used = new Set();
  const entries = parsed.map((e) => {
    let id = `${e.date || 'undated'}-${slug(e.headline)}`;
    while (used.has(id)) id += '-x';
    used.add(id);
    return { id, ...e, bodyHtml: mdInlineToHtml(e.bodyMd) };
  });
  const weeks = groupByIsoWeek(entries);
  const openTasks = parseOpenTasks(tasksMd);
  const next = pickNext(openTasks, 6).map((t) => ({ id: t.id, text: t.text.replace(/`/g, ''), owner: t.owner }));
  // newest first overall (date, then later log position first)
  const order = new Map(entries.map((e, i) => [e.id, i]));
  entries.sort((a, b) => (a.date === b.date ? order.get(b.id) - order.get(a.id) : a.date < b.date ? 1 : -1));
  for (const e of entries) e.week = weeks.find((w) => w.entries.some((x) => x.id === e.id))?.key || null;
  return {
    version: 1,
    generatedAt: now.toISOString(),
    entries,
    areas: countBy(entries, 'area').map(([name, count]) => ({ name, count })),
    agents: countBy(entries, 'agent').map(([name, count]) => ({ name, count })),
    weeks: weeks.map((w) => ({
      key: w.key, year: w.year, week: w.week, start: w.start, end: w.end, title: weekTitle(w), count: w.entries.length,
      areas: countBy(w.entries, 'area').map(([name, count]) => ({ name, count })),
      agents: countBy(w.entries, 'agent').map(([name]) => name),
      entryIds: w.entries.map((e) => e.id),
    })),
    next,
  };
}

export function renderRss(news, { siteUrl, title = 'SignalDesk project news' }) {
  const base = siteUrl.replace(/\/?$/, '/');
  const items = news.entries.map((e) => {
    const pub = e.date ? new Date(`${e.date}T12:00:00Z`).toUTCString() : '';
    const html = (e.dateline ? `<p><strong>${xml(e.dateline)}</strong></p>` : '') + e.bodyHtml
      + `<p><em>${xml(e.agent)} &middot; ${xml(e.area)}</em></p>`;
    return `    <item>
      <title>${xml(e.headline)}</title>
      <link>${xml(`${base}news.html#${e.id}`)}</link>
      <guid isPermaLink="false">signaldesk:${xml(e.id)}</guid>
      ${pub ? `<pubDate>${pub}</pubDate>` : ''}
      <category>${xml(e.area)}</category>
      <dc:creator>${xml(e.agent)}</dc:creator>
      <description>${cdata(html)}</description>
    </item>`;
  });
  return `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom" xmlns:dc="http://purl.org/dc/elements/1.1/">
  <channel>
    <title>${xml(title)}</title>
    <link>${xml(`${base}news.html`)}</link>
    <description>Press releases from the SignalDesk crew, generated from the mission log.</description>
    <language>en</language>
    <lastBuildDate>${new Date(news.generatedAt).toUTCString()}</lastBuildDate>
    <atom:link href="${xml(`${base}news.xml`)}" rel="self" type="application/rss+xml"/>
${items.join('\n')}
  </channel>
</rss>
`;
}

function emptyIndex(settings, now) {
  return {
    version: 1,
    generatedAt: now.toISOString(),
    pending: true,
    title: settings.title || 'SignalDesk',
    retentionDays: settings.retention_days || 30,
    siteUrl: settings.site_url || '',
    repo: settings.repo || '',
    days: [], folders: [], sources: [], tags: [],
    stats: { items: 0, sources: 0, clusters: 0, durationMs: 0 },
    errors: [],
  };
}

function gitCommit(root, env) {
  if (env.GITHUB_SHA) return env.GITHUB_SHA;
  try { return execSync('git rev-parse HEAD', { cwd: root, stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim(); } catch { return 'unknown'; }
}

function countFiles(dir) {
  let n = 0;
  for (const f of readdirSync(dir, { withFileTypes: true })) n += f.isDirectory() ? countFiles(join(dir, f.name)) : 1;
  return n;
}

// Stamp the service worker cache version so every release invalidates the old shell cache.
export function stampServiceWorker(src, commit, now) {
  const sha = /^[0-9a-f]{7,40}$/i.test(commit) ? commit.slice(0, 7).toLowerCase() : 'dev';
  const stamp = now.toISOString().replace(/\D/g, '').slice(0, 12); // yyyymmddhhmm
  const version = `sd-${sha}-${stamp}`;
  const re = /^(const VERSION = )(['"`])[^'"`\n]*\2/m;
  if (!re.test(src)) throw new Error('sw.js: could not find the `const VERSION = ...` line to stamp');
  return { src: src.replace(re, `$1'${version}'`), version };
}

export function build({ data = 'data', out = 'dist', root = ROOT, env = process.env, now = new Date(), quiet = false } = {}) {
  const log = quiet ? () => {} : (m) => console.log(m);
  const dataDir = resolve(root, data);
  const outDir = resolve(root, out);
  if (outDir === root || root.startsWith(outDir + '/')) throw new Error(`Refusing to clean ${outDir}`);
  rmSync(outDir, { recursive: true, force: true });
  mkdirSync(outDir, { recursive: true });
  cpSync(join(root, 'web'), outDir, { recursive: true });

  const feedsPath = join(root, 'feeds.yaml');
  let settings = {};
  if (existsSync(feedsPath)) {
    cpSync(feedsPath, join(outDir, 'feeds.yaml'));
    try { settings = yaml.load(readFileSync(feedsPath, 'utf8'))?.settings || {}; } catch { /* the collector reports config errors */ }
  }

  // data
  const outData = join(outDir, 'data');
  let hasData = false;
  if (existsSync(dataDir) && statSync(dataDir).isDirectory() && existsSync(join(dataDir, 'index.json'))) {
    cpSync(dataDir, outData, { recursive: true, filter: (src) => relative(dataDir, src).split('/')[0] !== 'sync' && !src.endsWith('.DS_Store') });
    hasData = true;
  } else {
    mkdirSync(outData, { recursive: true });
    writeFileSync(join(outData, 'index.json'), JSON.stringify(emptyIndex(settings, now), null, 2) + '\n');
  }

  // site url
  let siteUrl = settings.site_url || 'https://h3nryza.github.io/Claude_SignalDesk/';
  if (env.CUSTOM_DOMAIN) siteUrl = `https://${env.CUSTOM_DOMAIN.replace(/^https?:\/\//, '').replace(/\/+$/, '')}/`;

  // news
  const logPath = join(root, 'docs/log.md');
  const tasksPath = join(root, 'docs/tasks.md');
  const news = buildNews(existsSync(logPath) ? readFileSync(logPath, 'utf8') : '', existsSync(tasksPath) ? readFileSync(tasksPath, 'utf8') : '', now);
  writeFileSync(join(outDir, 'news.json'), JSON.stringify(news));
  writeFileSync(join(outDir, 'news.xml'), renderRss(news, { siteUrl, title: `${settings.title || 'SignalDesk'} project news` }));

  const commit = gitCommit(root, env);
  const swPath = join(outDir, 'sw.js');
  let swVersion = null;
  if (existsSync(swPath)) {
    const stamped = stampServiceWorker(readFileSync(swPath, 'utf8'), commit, now);
    writeFileSync(swPath, stamped.src);
    swVersion = stamped.version;
  }
  writeFileSync(join(outDir, 'version.json'), JSON.stringify({ commit, builtAt: now.toISOString(), sw: swVersion }) + '\n');
  writeFileSync(join(outDir, '.nojekyll'), '');
  if (env.CUSTOM_DOMAIN) writeFileSync(join(outDir, 'CNAME'), env.CUSTOM_DOMAIN.replace(/^https?:\/\//, '').replace(/\/+$/, '') + '\n');
  if (existsSync(join(outDir, 'index.html'))) cpSync(join(outDir, 'index.html'), join(outDir, '404.html'));

  const summary = {
    out: outDir, files: countFiles(outDir), data: hasData ? 'copied' : 'empty (first collection pending)',
    news: news.entries.length, weeks: news.weeks.length, commit: commit.slice(0, 7), customDomain: env.CUSTOM_DOMAIN || null,
  };
  log(`SignalDesk build -> ${relative(process.cwd(), outDir) || '.'}`);
  log(`  files: ${summary.files}  data: ${summary.data}`);
  log(`  news: ${summary.news} entries, ${summary.weeks} weekly issues  commit: ${summary.commit}${summary.customDomain ? `  CNAME: ${summary.customDomain}` : ''}`);
  return summary;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try { build({ data: arg('data', 'data'), out: arg('out', 'dist'), root: ROOT }); } catch (e) { console.error(e.message); process.exit(1); }
}
