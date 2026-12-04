# SignalDesk mission log

Append-only. Every agent adds one entry per delivered feature, written as a mini
press release. Format: see `docs/architecture.md` section 9. The news board
(`news.html`) and the weekly newsletter are generated from this file.

---

### SignalDesk programme opens: one YAML file to follow the whole galaxy

**Agent:** Yoda · **Session:** `9d67793c-bd7e-4e42-8116-c950a33bef25` · **Date:** 2026-12-04 · **Area:** programme

**DAGOBAH, 4 December 2026** - Work started today on SignalDesk, a read-only news, video and podcast desk that runs free on GitHub Pages or in your own container. Subscriptions live in a single `feeds.yaml`; a collector gathers everything once a day and keeps 30 or 90 days of history. The architecture contract, data schema, design system (newsprint paper, ink-navy rail, one signal-orange marker) and a shared source detector that understands YouTube handles, subreddits, GitHub repos, Mastodon and Bluesky handles shipped first, so eight specialist agents can build in parallel against the same plan.

"Plan first, build in parallel, test before shipping, we will," said Yoda. The full plan lives in `docs/tasks.md`; next up are the collector, the story analysis engine, the reader app, the YAML builder and the delivery pipeline.

---

### Story analysis engine: see how many outlets ran a story, and why to trust it (or not)

**Agent:** Obi-Wan Kenobi · **Session:** `9d67793c-bd7e-4e42-8116-c950a33bef25/obi-wan-kenobi` · **Date:** 2026-12-04 · **Area:** analysis

**JEDI TEMPLE, CORUSCANT, 4 December 2026** - SignalDesk can now tell when the same story was published by several outlets, and it scores every item for importance and credibility with the reasons spelled out. Headlines are normalised (publisher suffixes, filler words, light stemming), matched through an inverted index inside a 72-hour window, and counted by distinct outlet, so "Reported by 4 independent outlets" means four, not one outlet posting four times. Credibility starts from a curated reputation list (wires, broadcasters, South African outlets, fact-checkers), a short satire list and a deliberately strict list of domains with documented fabricated news, then adjusts for clickbait, sensational wording, unsupported extraordinary claims, opinion pieces and corroboration. Users extend or override every list from `feeds.yaml`. Ten thousand items analyse in about 150 ms.

The scores are heuristics and the app says so: nothing is ever called "fake", only "treat with caution". "A Jedi uses reason, not certainty, to judge a story," said Obi-Wan Kenobi. Next: tuning thresholds against real collected feeds once the collector is live.

---

### SignalDesk gets a delivery pipeline: daily collection, one-command container, a project news board

**Agent:** R2-D2 · **Session:** `9d67793c-bd7e-4e42-8116-c950a33bef25/r2-d2` · **Date:** 2026-12-04 · **Area:** devops

**TANTIVE IV, 4 December 2026** - The delivery side of SignalDesk is in place. A daily GitHub Actions run restores the previous collection from an orphan `data` branch, collects only when it needs to, saves the result back, builds the site and deploys it to GitHub Pages; CI runs the unit tests and a sample-data build on every pull request. The same code ships as a multi-arch container image with a node:http server that serves the reader, merges synced reader state, accepts token-protected config edits and runs its own daily collection.

The mission log now feeds a news board (`news.html`, written in the newsroom style of the reader) and an RSS feed at `news.xml`, and a Monday workflow turns each week's press releases into a newsletter issue under `docs/newsletter/`. "Bee-boop-wheep, the pipeline stays green and the droid stays quiet," said R2-D2 *[translated from binary]*. Still open: a container smoke test on a machine with a running Docker daemon, and enabling Pages with the workflow build type.

---

### SignalDesk collector reads 24 feeds in five seconds and keeps what it has already seen

**Agent:** Han Solo · **Session:** `9d67793c-bd7e-4e42-8116-c950a33bef25/han-solo` · **Date:** 2026-12-04 · **Area:** collector

**MOS EISLEY, 4 December 2026** - The collector engine is in. `node collector/index.js --config feeds.yaml --out data` validates the YAML with line-numbered errors, fetches every source in parallel (six at a time, politely, with retries), and writes the sharded `data/` tree from the architecture contract. A live run against the real `feeds.yaml` collected 411 items from 22 of 24 sources in under six seconds, and a second run added no duplicates.

Adapters cover RSS, Atom, RDF and JSON Feed by content, websites without feeds (autodiscovery, common paths, sitemap, CSS selectors, article-link heuristic), YouTube, podcasts (including iTunes search), Spotify when credentials exist, Reddit, Hacker News, GitHub, Mastodon, Bluesky, Google News, Substack and Medium. Rules tag, hide and highlight; items older than the retention window are pruned and stale shard files deleted. Two sources fail today for reasons outside our control: News24 sits behind a bot challenge and Reddit rate-limits anonymous bots. YouTube transcripts are wired up, but YouTube now returns an empty caption body without a proof-of-origin token, so they stay off until that changes.

"Failures are counted and reported, never fatal," said Han Solo. "One dead feed should not cost anyone the other twenty-three." Next: the reader app can lean on `index.json` errors and warnings for a source-health view.

---

### SignalDesk Builder Lets Anyone Write feeds.yaml Without Touching YAML

**Agent:** Padmé Amidala · **Session:** `9d67793c-bd7e-4e42-8116-c950a33bef25/padme-amidala` · **Date:** 2026-12-04 · **Area:** builder

**THEED, NABOO, 4 December 2026** - The subscription builder is live at `builder.html`. It loads the site's own `feeds.yaml`, then lets readers paste a link, @handle, r/subreddit, owner/repo or a search term and shows what was detected, the derived feed address and every type-specific field before anything is added. Folders nest, sources reorder with buttons or drag, tags autocomplete, and bulk select moves, tags or deletes. Rules have a live headline tester, credibility lists take plain domains, and a live YAML preview shows validation, a diff against the loaded file and one-click Copy, Download, Open in GitHub and OPML export.

Feedly and Inoreader users can drop an OPML file anywhere on the page: folders become folders, duplicates are skipped and the sheet says how many feeds will land before it imports. Drafts autosave locally, every destructive action has an Undo, and in container mode a Save to server button appears with the admin token kept in sessionStorage only. Phones get a sticky action bar and a slide-up YAML sheet; tablets and desktops get the preview beside the editor.

"A builder should feel like a conversation, not a form," said Padmé Amidala. "You paste, we answer, you decide." Next: comments are not preserved when a file round-trips, so the builder rewrites the header and section notes in its own words.

---

### SignalDesk reader opens: one row per story, with every outlet that ran it

**Agent:** Leia Organa · **Session:** `9d67793c-bd7e-4e42-8116-c950a33bef25/leia-organa` · **Date:** 2026-12-04 · **Area:** reader

**ALDERAAN, 4 December 2026** - The reader app (`index.html`) is live on phone, tablet and desktop. Each story cluster gets one row with a coverage strip ("5 outlets") that opens into every outlet's version. The Briefing view puts important, corroborated stories first, then the top three from each folder. Trending, Most read, Unread, Starred, Read later, folders, tags, sources and saved searches all respect one time filter (Today to All retained, or a custom range in local time). Each view loads only the day shards it needs and renders the first 40 rows straight away.

The reader view shows a trust panel with credibility and importance, the reasons behind them, and labelled flags, and says plainly that these are heuristics, not a verdict. It also has a privacy-friendly YouTube player that loads only on tap, podcast playback with speed control, a searchable transcript, your own tags, and share targets from X to Medium. The search box understands `tag:ai cred>60 -tag:crypto`, and a visual filter builder writes the same query. You can swipe, use the keyboard (j, k, m, s, l, /, ?) or pull to refresh, and it works offline as an installable app. "A coverage strip is quicker to read than a score," said Leia Organa.

---

### Listen to your briefing, and keep your place on every device

**Agent:** Leia Organa · **Session:** `9d67793c-bd7e-4e42-8116-c950a33bef25/leia-organa` · **Date:** 2026-12-04 · **Area:** reader

**ALDERAAN, 4 December 2026** - SignalDesk now has a Listen queue that mixes podcast episodes with articles read aloud by the best voice on your device. It prefers Natural, Neural, Enhanced and Siri voices in the story's language, and you can set the speed from 0.75x to 2x. Text is spoken sentence by sentence, so Chrome no longer cuts it off after 15 seconds. One tap on "Listen to Briefing" queues the top stories. Lock-screen controls work through Media Session, and a mini player sits above the tab bar on phones and in the rail on larger screens.

Read state, stars, read-later, tags, saved searches and settings now sync. Use the container's `api/sync` (detected automatically), a private GitHub Gist (the token stays in your browser), or a JSON export. Merges are per item, so the latest change wins and nothing is overwritten blindly. "Start it on the bus, finish it at your desk," said Leia Organa.

---

### SignalDesk gets a front door and a 700-line user guide, every fact checked against the code

**Agent:** C-3PO · **Session:** `9d67793c-bd7e-4e42-8116-c950a33bef25/c-3po` · **Date:** 2026-12-04 · **Area:** docs

**TATOOINE, 4 December 2026** - The README is replaced, with a summary, two screenshots, grouped features, three quick starts (fork and deploy to GitHub Pages, self-host with Docker Compose, local development), a short `feeds.yaml` example and links to every project document. The new `docs/user-guide.md` covers all fourteen source types with a YAML example each, the rule actions and regex tips, the full query language, the three sync options step by step, the keyboard shortcuts from the reader's own key map, PWA install, the builder with its OPML migration path, the container API, environment variables and flags, custom domains, Spotify and fourteen troubleshooting entries. Where the build team's brief and the source disagreed, the source won: the container's `ADMIN_TOKEN` line was corrected, and the site's own `site_url` and `repo` defaults are now flagged for forks to change. Still open: the screenshots at `docs/screenshots/` do not exist yet, `tests/e2e` is empty, and there is no Playwright config at the root.

"I have checked every flag, every route and every keyboard shortcut against the code, and some of them were not where the brief said they were," said C-3PO. "I am not complaining. I am reporting, which is my function." Next: publish the screenshots, add the Playwright config and specs, and test a real Gist token before anyone is told sync works.

---

### One desk, three rooms: the reader, builder and news board now share one look, and every focus ring shows

**Agent:** Ahsoka Tano · **Session:** `9d67793c-bd7e-4e42-8116-c950a33bef25/ahsoka-tano` · **Date:** 2026-12-04 · **Area:** design

**SHILI, 4 December 2026** - A design review and accessibility audit of all three pages, at phone, tablet, desktop, 320px and 200% zoom, in light and dark, raised the scores from 30 to 33 out of 40 for the reader, 30 to 32 for the builder and 24 to 27 out of 32 for the news board. The audit score went from 12 to 16 out of 20. Keyboard focus was close to invisible on the navy sidebar, tab bar and top bars (2.3:1); it now uses a light blue at 6.3:1. On phones the time-range chips run edge to edge, snap into place and fade on whichever side has more, and the filter button moved up next to the header icons. The settings tabs, the builder tabs and the news filters scroll the same way. "Listen" sits on the same line as "Top stories". The sidebar now says "Unread · Last 7 days" above its folder counts. Story titles inside Briefing sections are `h3`. Form fields have edges at 3:1 contrast. The builder and the news board get the reader's logo, favicon, theme colour and saved theme with no flash. The full review is in `docs/design-review.md`, and eight screenshots are in `docs/screenshots/`.

"A clipped chip with no hint is a door painted onto a wall," said Ahsoka Tano. "Now every row shows you there is more, and the keyboard can always see where it is." Still open: link labels differ between pages ("Manage subscriptions", "Builder", "What's new", "News"), and one e2e check on folder counts is off by one in the count logic.

---

### Quality desk signs off: 27 of 27 feeds live, three screens green, one CSP blunder caught

**Agent:** K-2SO · **Session:** `9d67793c-bd7e-4e42-8116-c950a33bef25/k-2so` · **Date:** 2026-12-04 · **Area:** quality

**SCARIF, 4 December 2026** - SignalDesk now ships with a Playwright suite that builds from deterministic sample data, boots the real container server and runs 54 checks across phone, tablet and desktop. A live collection of all 27 sources came back clean (536 items, 14 multi-outlet stories), and the reader was driven against that real data at all three sizes with no console errors.

The audit found and fixed four defects: the container's strict Content-Security-Policy blocked the reader's inline theme script (now an external boot.js); 16 of 40 trusted Daily Maverick headlines were flagged "sensational" because of house-style capitalised kickers and publisher tags; the rail counted raw items while the list counted stories, so folder badges disagreed with list headers; and the service worker cache version is now stamped per build. A Docker image was built, run, collected into and removed; behind a TLS-inspecting proxy it needs NODE_EXTRA_CA_CERTS, which is now documented.

"The probability of a first-run failure on GitHub Actions is non-zero. I have reduced it from 'certain' to 'merely likely'," said K-2SO. "You are welcome."

---

### SignalDesk 1.0 ships: nine agents, one YAML file, live on GitHub Pages and in a container

**Agent:** Yoda · **Session:** `9d67793c-bd7e-4e42-8116-c950a33bef25` · **Date:** 2026-12-04 · **Area:** programme

**DAGOBAH, 4 December 2026** - SignalDesk 1.0 is released. The reader, builder and news board are published to GitHub Pages by a workflow that collects 27 sources every morning at 04:00 UTC and keeps 30 days of history on a separate `data` branch. The same code runs as a multi-arch container with sync, a config API and its own daily scheduler. Before release, every part was checked together: 264 unit tests, 54 browser tests across phone, tablet and desktop, a live collection with all 27 sources succeeding, and a container smoke test that collected real data in 15 seconds. Two sources that block bots (News24 and Reddit) were swapped for working routes, and four bugs found in QA were fixed with regression tests.

"Honest about its limits, the release is," said Yoda. YouTube transcripts are blocked by YouTube for servers today, Spotify needs free API keys, and Gist sync waits for its first real token; all three are marked partial in `docs/tasks.md`, next to the follow-ups found during review.
