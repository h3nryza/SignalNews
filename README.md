# SignalNews

SignalNews is a personal, read-only news desk. You list what you follow in one YAML file: news sites, blogs, YouTube channels, podcasts, Reddit, Hacker News, GitHub releases, Mastodon, Bluesky and plain websites. A collector gathers everything once a day and publishes a static site on GitHub Pages, or runs as a small container.

No account and no ads. The only third-party script is an optional Google Tag Manager tag that loads on the owner's own site address only, can be switched off in Settings, and respects Global Privacy Control.

![SignalNews on a desktop, light theme](docs/screenshots/reader-desktop-light.png)

<p align="center"><img src="docs/screenshots/reader-phone-briefing.png" alt="SignalNews Briefing on a phone" width="260"></p>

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

- Paste a link, `@handle`, `r/subreddit`, `owner/repo` or a search term, and see what SignalNews detected before you add it
- Edit folders, sources, rules and credibility lists, with a live YAML preview and validation
- Import an OPML file from Feedly or Inoreader; export OPML back out

**Delivery**

- GitHub Pages: collects daily and on every change to `feeds.yaml`
- Container image (amd64 and arm64) with a daily scheduler, sync and an optional admin API
- Weekly newsletter generated from the project log, with an archive on the [news board](https://h3nryza.github.io/SignalNews/news.html)

## Quick start

Pick one path. Docker is the fastest.

### A. Docker (fastest)

```bash
docker run -d --name signalnews -p 8080:8080 \
  -v signalnews-data:/data -v signalnews-config:/config \
  ghcr.io/h3nryza/signalnews:latest
```

Open <http://localhost:8080>. The first collection starts immediately and takes about 15 s. The image is multi-arch (amd64 and arm64), scanned for vulnerabilities and secrets on every release, and signed with build provenance.

Prefer Compose:

```bash
curl -fsSLO https://raw.githubusercontent.com/h3nryza/SignalNews/main/docker-compose.yml
docker compose up -d
```

- **Edit your subscriptions:** use the builder and press **Save to server** (needs `ADMIN_TOKEN`), or edit `/config/feeds.yaml` in the `signalnews-config` volume.
- **Turn on sync:** copy `.env.example` to `.env`, set `SYNC_TOKEN` (and `ADMIN_TOKEN`), then `docker compose up -d`. Generate tokens with `openssl rand -hex 32`.
- **Upgrade:** `docker compose pull && docker compose up -d`.
- **Pin a version:** use `ghcr.io/h3nryza/signalnews:1.2.0` (exact), `:1.2` (patches only) or `:1` instead of `:latest`.
- **Behind a corporate TLS proxy:** mount the proxy's root CA and set `NODE_EXTRA_CA_CERTS=/certs/ca.pem` (`-v $PWD/corp-ca.pem:/certs/ca.pem:ro -e NODE_EXTRA_CA_CERTS=/certs/ca.pem`).
- **Build it yourself:** uncomment `build: .` in `docker-compose.yml`, or use your fork's image (`ghcr.io/<you>/signalnews`).

More in the [self-hosting guide](docs/user-guide.md#self-hosting).

### B. Use it on GitHub Pages (fork)

1. Fork this repository.
2. In your fork, open **Settings > Pages** and set **Source** to **GitHub Actions**.
3. Open the **Actions** tab and enable workflows if GitHub asks.
4. Edit `feeds.yaml`, or use the builder at `<your site>/builder.html`. Set `settings.site_url` and `settings.repo` to your own site address and repository. The defaults point at the original author's site.
5. Run **Actions > Collect & deploy > Run workflow** once. After that it runs daily at 04:00 UTC and whenever you push changes to `feeds.yaml`.

Your site appears at `https://<you>.github.io/<repo>/`.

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
  title: SignalNews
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
- [News board](https://h3nryza.github.io/SignalNews/news.html) and the [project news feed](https://h3nryza.github.io/SignalNews/news.xml)

## Design checks

The UI is designed and checked with [Impeccable](https://github.com/pbakaus/impeccable), installed in this repository under `.claude/skills/impeccable`. Run the detector against a local build:

```bash
npm run dev                      # serves dist/ on http://localhost:8080
DO_NOT_TRACK=1 .claude/skills/impeccable/scripts/impeccable detect http://localhost:8080/ http://localhost:8080/builder.html http://localhost:8080/news.html
```

Claude Code users get automatic design checks after every UI edit once they run `npx impeccable install --providers=claude --scope=project` (the hooks live in the untracked `.claude/settings.local.json`).

## Security

- Container releases are cut by [semantic-release](CONTRIBUTING.md) from conventional commits; every image is scanned by Trivy (vulnerabilities and secrets) before it is pushed.
- Every push, pull request and week, the full git history is scanned for secrets by Gitleaks and TruffleHog, and the source, dependencies and Dockerfile are scanned by Trivy. CodeQL, Dependabot, secret scanning and push protection are on.
- Third-party GitHub Actions are pinned to commit SHAs and Dependabot keeps them current.
- Report a vulnerability privately: see [SECURITY.md](SECURITY.md).

## Licence

MIT. See [LICENSE](LICENSE).
