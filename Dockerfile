# Two stages, and the second one runs no Node at all.
#
# This app is a Vite SPA: every answer it grades, every word it looks up and all
# 1.6 MB of content seeds are compiled into the bundle at build time, so what
# production needs is a web server for a directory and nothing else. The result
# is an image with no application runtime in it — nothing to keep up to date,
# nothing to restart, and no way for a dependency to have a Tuesday.
#
# It is still a container rather than a folder served by the shared Caddy,
# because that is the shape the deploy expects: autoupdate.sh runs
# `docker compose up -d --build` in every checkout, and a repository with no
# compose file has no deploy at all. See github.com/makaek/infra.

# An exact version in every FROM, moved by Dependabot (.github/dependabot.yml). A
# floating `24-alpine` or `2-alpine` changes only when something else happens to
# trigger a build, and then without a trace; this way a new Node or Caddy is a
# commit, and the commit is what deploys it.

# --- build ---
FROM node:24.24.0-alpine AS build
WORKDIR /app

# Manifests first so a source-only change reuses the install layer.
COPY package.json package-lock.json ./
# The full install, NOT --omit=dev: vite, the React plugin, vite-plugin-pwa and
# typescript are all devDependencies, and they are the entire build.
RUN npm ci

COPY . .
# `tsc --noEmit && vite build` — the type check is part of the build on purpose,
# so a type error fails the image instead of shipping.
RUN npm run build

# --- runtime ---
FROM caddy:2.11.9-alpine

# Copied into the image rather than bind-mounted, which is what keeps the
# Caddyfile inode trap (infra's docs/DEPLOY.md § The Caddyfile inode trap) away
# from this one: there is no mount to go stale, and a config change arrives the
# same way a code change does — as a rebuild.
COPY deploy/Caddyfile /etc/caddy/Caddyfile
COPY --from=build /app/dist /srv

# No published ports: the shared Caddy on the origin reaches this by service
# name over the `edge` network.
EXPOSE 3000

# Plain wget from busybox — this image has no node for the `node -e fetch(...)`
# probe the other stacks in the fleet use.
HEALTHCHECK --interval=30s --timeout=5s --start-period=5s \
  CMD wget -q -O /dev/null http://127.0.0.1:3000/ || exit 1
