# SignalDesk

SignalDesk is a personal, read-only news desk. You list what you follow in one YAML file: news sites, blogs, YouTube channels, podcasts, Reddit, Hacker News, GitHub releases, Mastodon, Bluesky and plain websites. A collector gathers everything once a day and publishes a static site on GitHub Pages, or runs as a small container.

No account, no ads, no tracking, and no third-party scripts in the reader.

![SignalDesk on a desktop, light theme](docs/screenshots/reader-desktop-light.png)

<p align="center"><img src="docs/screenshots/reader-phone-briefing.png" alt="SignalDesk Briefing on a phone" width="260"></p>

## Features

**Sources it tracks**

- RSS, Atom, RDF and JSON Feed (detected from the content)
- Websites without feeds (feed discovery, sitemaps, or CSS selectors you supply)
- YouTube channels and playlists, with best-effort transcripts
- Podcasts (RSS enclosures, or a search through the iTunes directory) and Spotify shows
- Reddit, Hacker News, GitHub releases, Mastodon, Bluesky, Substack, Medium
- Google News searches, so you can follow sites that block bots

**Reading and filtering**

- Briefing: the important, corroborated stories first
- All stories, Unread, Trending, Most read, Starred, Read later
- Folders and tags with counts, and time filters from Today to a custom range
- A query language (`tag:ai cred>60 -source:x`) with a visual filter builder that writes the same query
- Saved searches and your own tags on any story
- One row per story, with a coverage strip that shows every outlet that ran it

**Trust signals**

- Credibility and importance scores, each with the reasons listed
- Labelled flags such as `corroborated`, `single-source`, `clickbait`
- Heuristics, not verdicts. The reader says so, and the [user guide](docs/user-guide.md#trust-panel) explains the limits.

**Listen and media**

- A queue that mixes podcast episodes with articles read aloud by the best voice on your device
- Speed from 0.75x to 2x, lock-screen controls where the browser supports them
- A YouTube player that loads only when you tap it, and a searchable transcript when one exists

**Sync and share**

- Sync read state, stars, tags and saved searches through your own container, a private GitHub Gist, or an export file
- Share to X, Bluesky, Mastodon, LinkedIn, Facebook, Reddit, Hacker News, WhatsApp, Telegram, email, Medium, or copy the link

**Builder**

- Paste a link, `@handle`, `r/subreddit`, `owner/repo` or a search term, and see what SignalDesk detected before you add it
- Edit folders, sources, rules and credibility lists, with a live YAML preview and validation
- Import an OPML file from Feedly or Inoreader; export OPML back out

**Delivery**

- GitHub Pages: collects daily and on every change to `feeds.yaml`
- Container image (amd64 and arm64) with a daily scheduler, sync and an optional admin API
- Weekly newsletter generated from the project log, with an archive on the [news board](https://h3nryza.github.io/Claude_SignalDesk/news.html)

## Quick start

Pick one path.

### A. Use it on GitHub Pages (fork)

1. Fork this repository.
2. In your fork, open **Settings > Pages** and set **Source** to **GitHub Actions**.
3. Open the **Actions** tab and enable workflows if GitHub asks.
4. Edit `feeds.yaml`, or use the builder at `<your site>/builder.html`. Set `settings.site_url` and `settings.repo` to your own site address and repository. The defaults point at the original author's site.
5. Run **Actions > Collect & deploy > Run workflow** once. After that it runs daily at 04:00 UTC and whenever you push changes to `feeds.yaml`.

Your site appears at `https://<you>.github.io/<repo>/`.

### B. Self-host with Docker

```bash
curl -O https://raw.githubusercontent.com/h3nryza/Claude_SignalDesk/main/docker-compose.yml
docker compose up -d
```

Open `http://localhost:8080`. The first start copies the default `feeds.yaml` into the `/config` volume. Edit that file (or use the builder) to change what you follow.

To build the image from a checkout instead of pulling it, uncomment `build: .` in `docker-compose.yml`. To use your own fork's image, change the `image:` line to `ghcr.io/<you>/signaldesk:latest`.

Admin actions and sync protection are off until you set `ADMIN_TOKEN` and `SYNC_TOKEN`. See the [self-hosting section](docs/user-guide.md#self-hosting) of the user guide.

### C. Local development

Requires Node.js 20 or newer (CI uses 22).

```bash
npm ci
npm run sample    # deterministic sample data, no network needed
npm run dev       # builds dist/ and serves http://localhost:8080
```

Useful commands:

| Command | What it does |
|---|---|
| `npm run collect` | Collect the real sources in `feeds.yaml` into `data/` (needs network) |
| `npm run validate` | Check `feeds.yaml` and print errors with line numbers |
| `npm run build` | Assemble `dist/` from `web/`, `data/` and `feeds.yaml` |
| `npm run serve` | Run the container server against `dist/` and `data/` |
| `npm test` | Unit tests (`node --test`) |
| `npm run test:e2e` | Browser tests with Playwright on phone (390×844), tablet (820×1180) and desktop (1440×900) |

## Configuration at a glance

Everything lives in `feeds.yaml`. Folders hold sources, tags flow down to the sources inside them, and rules tag, highlight or hide stories when they are collected.

```yaml
settings:
  title: SignalDesk
  retention_days: 30          # keep 30 or 90 days of stories
  site_url: https://you.github.io/your-repo/
  repo: you/your-repo

rules:
  - name: AI
    match: '\b(AI|LLMs?|Claude|OpenAI)\b'
    add_tags: [ai]
  - name: No sponsored content
    match: '\b(sponsored|advertorial)\b'
    action: hide

folders:
  - name: Technology
    tags: [tech]
    sources:
      - name: Hacker News
        type: hackernews
        query: frontpage
      - name: The Verge
        url: https://www.theverge.com/rss/index.xml
        tags: [consumer]
```

Each source needs a `url` or a type-specific key such as `channel`, `subreddit`, `query` or `repo`. The [user guide](docs/user-guide.md#subscriptions) lists every source type with an example.

## Documentation

- [User guide](docs/user-guide.md): subscriptions, reading, the query language, sync, the builder, self-hosting and troubleshooting
- [Known problems](docs/problems.md): sites that block automated readers, YouTube and Spotify limits, and workarounds
- [Architecture](docs/architecture.md): the `feeds.yaml` schema, data formats and the container API
- [Tasks](docs/tasks.md): the requirements and their status
- [Project log](docs/log.md): what was built, and by whom
- [News board](https://h3nryza.github.io/Claude_SignalDesk/news.html) and the [project news feed](https://h3nryza.github.io/Claude_SignalDesk/news.xml)

## Licence

MIT. See [LICENSE](LICENSE).
