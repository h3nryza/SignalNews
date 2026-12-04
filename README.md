# SignalNews

[![Release](https://img.shields.io/github/v/release/h3nryza/signalnews)](https://github.com/h3nryza/SignalNews/releases)
[![Release workflow](https://img.shields.io/github/actions/workflow/status/h3nryza/signalnews/release.yml?label=release)](https://github.com/h3nryza/SignalNews/actions/workflows/release.yml)
[![Security workflow](https://img.shields.io/github/actions/workflow/status/h3nryza/signalnews/security.yml?label=security)](https://github.com/h3nryza/SignalNews/actions/workflows/security.yml)
[![Image size](https://ghcr-badge.egpl.dev/h3nryza/signalnews/size?tag=latest&label=image%20size)](https://github.com/h3nryza/SignalNews/pkgs/container/signalnews)
[![Licence](https://img.shields.io/github/license/h3nryza/signalnews)](LICENSE)

SignalNews is a read-only news desk that you configure in one YAML file. It follows the sites, channels and podcasts you choose, collects them once a day, and gives you a reader that shows which stories several outlets are running and how far to trust them. You can run it as a container or publish it free on GitHub Pages.

![SignalNews on a desktop, light theme](docs/screenshots/reader-desktop-light.png)

<p align="center"><img src="docs/screenshots/reader-phone-briefing.png" alt="The SignalNews Briefing on a phone" width="260"></p>

## Quick start

This starts the latest release on <http://localhost:8080>. The first collection takes about 15 seconds.

```bash
docker run -d --name signalnews -p 8080:8080 \
  -v signalnews-data:/data -v signalnews-config:/config \
  ghcr.io/h3nryza/signalnews:latest
```

The [Getting Started guide](docs/getting-started.md) covers Compose, tokens, upgrading and backups. It also covers [your own site on GitHub Pages](docs/getting-started.md#your-own-site-on-github-pages) and [working on the code](docs/getting-started.md#hack-on-it-locally).

## What it does

### Sources

You list what you follow and SignalNews works out how to read it. It handles RSS, Atom, RDF and JSON Feed, websites without feeds (through feed discovery, sitemaps or CSS selectors you supply), YouTube channels and playlists, podcasts and Spotify shows, Reddit, Hacker News, GitHub releases, Mastodon, Bluesky, Substack and Medium. Google News searches cover the sites that block bots. Paste a link, an `@handle`, `r/subreddit` or `owner/repo` into the builder and it shows what it detected before you add anything.

### Reading and filtering

The Briefing puts the important, corroborated stories first. Behind it sit All stories, Unread, Trending, Most read, Starred and Read later, with folders, tags and time filters from Today to a custom range. There's a small query language (`tag:ai cred>60 -source:x`) and a visual filter builder that writes the same query. When several outlets run one story you get one row with a coverage strip showing each of them. You can save searches and add your own tags to any story.

### Trust signals

Every story has a credibility score and an importance score, and the reasons are listed beside them. Flags such as `corroborated`, `single-source` and `clickbait` tell you what the scorer saw. These are heuristics, not verdicts, and the reader says so. The [user guide](docs/user-guide.md#trust-panel) explains where they go wrong.

### Videos and Listen

YouTube videos play in a player that only loads when you tap it, with a searchable transcript when one exists. Listen builds a queue that mixes podcast episodes with articles read aloud by the best voice your device has. Speed runs from 0.75x to 2x, and lock-screen controls work wherever the browser supports them.

### Sharing

Share to X, Bluesky, Mastodon, LinkedIn, Facebook, Reddit, Hacker News, WhatsApp, Telegram, email or Medium, or copy the link. If you run the container with a Notion token, **Save to Notion** adds the story to your database. There's also a copy format for Obsidian notes.

### The builder

The builder edits folders, sources, rules and credibility lists with a live YAML preview and validation. It warns you when a site is known to block automated readers, so you find out before you add it rather than after a week of empty results. It imports OPML from Feedly or Inoreader and exports it back.

### Sync

Your read state, stars, read-later list, your own tags, saved searches and preferences can follow you between devices through your own container, a private GitHub Gist, or an export file. Nothing goes to a third party. On GitHub Pages there's no server, so use the Gist or the file.

#### Where your data lives

Every device keeps its own copy in the browser's `localStorage` under the key `signaldesk:state:v1`. That copy is always there, even with sync off, and it's what you see offline. Sync only adds a shared copy that every device merges with: each starred, read or tagged story carries the time you last changed it, and the newer change wins on every device.

| Where you run it | Shared copy for sync | What you set up |
|---|---|---|
| GitHub Pages | A private Gist named `signaldesk-sync.json` in **your own** GitHub account | Settings → Sync → GitHub Gist, paste a token with only the `gist` scope. The token stays in that browser. Do it once per device with the same GitHub account. |
| Container | `/data/sync/state.json` inside the container, which is the `signalnews-data` volume on your machine | Nothing: the app finds the server by itself. Set `SYNC_TOKEN` in `.env` if the port is reachable by anyone but you, and enter the same token on each device. |
| Either | A JSON file you export and import | Settings → Sync → Export, then Import on the other device. Good for a one-off move or a backup. |

Syncing runs when the app opens, when you come back to the tab, and four seconds after a change. The two hosts don't share a copy: if you use both the GitHub Pages site and a container, connect both to the same Gist. Back up the container's copy with the `signalnews-data` volume (see the [Getting Started guide](docs/getting-started.md)).

### Themes and design

Light, dark and system themes, an interface built for phone, tablet and desktop, and a look that tries to feel like a newspaper rather than a dashboard. The design rules are in [DESIGN.md](DESIGN.md), and [design-review](docs/design-review.md) records what we checked and fixed.

## Privacy

SignalNews has no accounts and no ads. Analytics are optional and off until you say otherwise. If the site owner has set a tag in `feeds.yaml`, visitors see a POPIA consent banner and nothing loads until they opt in. The tag only runs on the owner's own address, and you can withdraw consent at any time. The [privacy notice](https://h3nryza.github.io/SignalNews/privacy.html) (`web/privacy.html`) says what is collected and why. If you run your own copy and don't set `gtm_id`, there's no analytics code at all.

## How releases work

Releases are automatic. You write a conventional commit, [semantic-release](https://semantic-release.gitbook.io) picks the next version, and the pipeline builds, scans, pushes and checks the image. You never tag by hand.

| Commit type | Version | Image tags |
|---|---|---|
| `fix:`, `perf:` (including Dependabot base-image bumps) | patch, 1.2.2 to 1.2.3 | `1.2.3`, `1.2`, `1`, `latest`, `sha-<commit>` |
| `feat:` | minor, 1.2.2 to 1.3.0 | `1.3.0`, `1.3`, `1`, `latest`, `sha-<commit>` |
| `feat!:` or a `BREAKING CHANGE:` footer | major, 1.2.2 to 2.0.0 | `2.0.0`, `2.0`, `2`, `latest`, `sha-<commit>` |
| `docs:`, `chore:`, `ci:`, `test:`, `refactor:`, `style:`, `build:` | none | `edge`, `sha-<commit>` |

Every push to `main` builds an image, so `main` is always pullable as `:edge`. `latest` only ever points at a release. Each image is scanned by Trivy before it's pushed, then pulled back by digest and smoke-tested, and its build attestation is verified. The release notes get a **Container image** section with the pull command, digest, platforms and scan counts. Check any image yourself:

```bash
gh attestation verify oci://ghcr.io/h3nryza/signalnews:latest --owner h3nryza
```

I'd pin `:1.2` in production. See [Getting Started](docs/getting-started.md#pin-a-version) for the tags.

## Security

Two independent scanners, Gitleaks and TruffleHog, read the full git history for secrets on every push, pull request and week. Trivy scans the source, dependencies and Dockerfile, and scans the image before every release. CodeQL, Dependabot, secret scanning and push protection are on. Every third-party GitHub Action is pinned to a commit SHA, and Trivy itself runs from an image pinned by digest, because its action tags were hijacked in March 2026. Images carry provenance, an SBOM and a signed attestation. To report a vulnerability, follow [SECURITY.md](SECURITY.md).

## Architecture

A collector (Node, no framework) fetches every source in `feeds.yaml`, analyses the stories for coverage and trust, and writes JSON into `data/`. A build script combines that with the static reader in `web/` to produce `dist/`. GitHub Pages serves `dist/` as it is. The container serves it from a small `node:http` server that also exposes sync, config and collect endpoints and runs the daily schedule. The details are in [docs/architecture.md](docs/architecture.md).

## Documentation

- [Getting started](docs/getting-started.md): Docker, GitHub Pages and local development
- [User guide](docs/user-guide.md): subscriptions, reading, the query language, sync and the builder
- [Architecture](docs/architecture.md): the `feeds.yaml` schema, data formats and the container API
- [Known problems](docs/problems.md): sites that block readers, YouTube and Spotify limits, and workarounds
- [Tasks](docs/tasks.md): the requirements and their status
- [Project log](docs/log.md): what was built, and by whom
- [Design review](docs/design-review.md): what the design checks found
- [How it was built](docs/blog.md): a technical write-up of the build
- [News board](https://h3nryza.github.io/SignalNews/news.html) and its [feed](https://h3nryza.github.io/SignalNews/news.xml)

## Contributing

Read [CONTRIBUTING.md](CONTRIBUTING.md) first. The short version is to write your pull request title as `type: summary`, run `npm test` and `npm run test:e2e`, and never commit a real token. The interface is checked with [Impeccable](https://github.com/pbakaus/impeccable); the command is in the [Getting Started guide](docs/getting-started.md#the-design-check).

## Licence

MIT. See [LICENSE](LICENSE).
