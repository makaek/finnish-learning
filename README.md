# Finnish Trainer (for Russian speakers)

A single-user daily web app to learn basic Finnish: vocabulary drills + a sentence
builder that grades Russian->Finnish translations with feedback in Russian.

**v1 runs at $0:** static front-end, grading by local lookup — no API key, no GPU. The
hard linguistic work is done at build time by a Claude Code subagent, not at runtime.
Progress lives in the browser's `localStorage`, namespaced per target language — there is
no account and no server on that path, so the app works offline and needs no credentials
anywhere. The trade is that progress is scoped to one browser on one device: clearing site
data loses it.

## Deploy (language.makaek.com)
`npm run build` produces a static SPA in `dist/`, so any static host works. This repo is
deployed as a container on the home server, beside the other sites, and the whole mechanism
lives in [makaek/infra](https://github.com/makaek/infra):

- `Dockerfile` — two stages. Node 24 (exact version pinned) runs `npm ci && npm run build`, then
  Caddy 2 (pinned too) serves `dist/` and nothing else. **The runtime image contains no Node.**
- `deploy/Caddyfile` — the server inside the image: the SPA fallback (what `vercel.json`'s
  `rewrites` used to do) and the cache lifetimes. `/assets/*` is content-hashed and therefore
  immutable for a year; `index.html` and `sw.js` keep their names across deploys and are
  served `no-cache`, because a cached service worker cannot notice it is out of date and
  would pin the installed PWA to an old build.
- `docker-compose.yml` — one service, `language-app`, joined to the shared external `edge`
  network with no published ports. TLS for `language.makaek.com` is terminated by the relay
  and forwarded to the shared Caddy on the origin, which reaches this container by name.

There is no `.env`, no volume and no database: see the note about `localStorage` above, which
is also why the infra repo's `backup.sh` has no line for this site. Deploys are push-to-main —
a cron on the origin notices within a minute and runs `docker compose up -d --build`.

**Smoke test after a deploy:** open the site, answer a few items, reload — progress survives.
Then check the two things the Caddyfile exists for: a deep link (`/?test`) must render the app
rather than a 404, and `curl -I` on `/sw.js` must say `no-cache`.

**Build locally the way the server does:**

```sh
docker compose build
docker run --rm -p 3000:3000 finnish-learning-language-app
```

### Install on your phone (PWA)
The app is a Progressive Web App (via `vite-plugin-pwa`): once deployed over HTTPS, open
the site in the phone browser and use **Add to Home Screen**. It then launches full-screen
like a native app, and a service worker precaches the shell so it opens and runs **offline**
(progress is local, so there is nothing to sync and nothing to wait for). The service worker
auto-updates on the next visit after a deploy.

## Start here
1. Read `PROJECT_GUIDE.md` — the full Product -> Design -> Implementation -> Testing
   playbook and the multi-agent / PowerShell setup.
2. `CLAUDE.md` is the project memory (loads automatically in Claude Code).

## Layout
```
.
├─ CLAUDE.md                       # project memory (auto-loaded)
├─ PROJECT_GUIDE.md                # the playbook
├─ README.md
├─ .gitignore
├─ .claude/
│  ├─ agents/
│  │  ├─ finnish-linguist.md       # owns Finnish correctness (Opus)
│  │  ├─ code-reviewer.md          # read-only review (Sonnet)
│  │  └─ test-runner.md            # runs tests, reports summaries (Haiku)
│  └─ commands/
│     └─ expand-sentences.md       # /expand-sentences  (build-time authoring)
├─ data/
│  ├─ dictionary.seed.json         # seed words + grammatical metadata
│  └─ sentences.seed.json          # accepted-answer sets for the grader
└─ src/core/
   └─ grader.contract.ts           # the grading interface to implement against
```

## First moves in Claude Code (PowerShell)
```
cd finnish-trainer
claude
```
Then, in plan mode, build the first vertical slice (word-recognition exercise). Use
`/expand-sentences` to grow the sentence bank, `@finnish-linguist` to verify any Finnish,
`@code-reviewer` after each slice, and the `test-runner` subagent before calling a slice
done. Restart Claude Code once after first checkout so the subagents load from disk.
