# The front is static files: built once on the build machine's platform, whatever the image's platform.
FROM --platform=$BUILDPLATFORM docker.io/library/node:26.15.0-alpine@sha256:86e5f875d14818ce8131f24a3e8936c20694140045b8f03b645e60534852424e AS web
WORKDIR /src/web
COPY web/package.json web/package-lock.json ./
# Renovate merges the test and lint tooling's updates on its own: none of their install scripts may touch what the
# build ships. The build needs none (native binaries come as optional dependencies).
RUN npm ci --ignore-scripts
COPY web/ ./
RUN npm run build

FROM docker.io/library/alpine:3@sha256:69447917796609cfd4bc55d0e4989e311549510ca3c5ee4eb768e25dce5f78bc AS pocketbase
# renovate: datasource=github-releases depName=pocketbase/pocketbase extractVersion=^v(?<version>.+)$
ARG PB_VERSION=0.40.6
# No default: BuildKit sets it for each platform, and a default declared here would win over it. The binary is
# still checked against the platform this stage runs on, the one the image is for.
ARG TARGETARCH
WORKDIR /tmp/pb
RUN apk add --no-cache file unzip wget \
 && case "$(uname -m)" in x86_64) machine='x86-64' ;; aarch64) machine='aarch64' ;; *) echo "Unsupported platform $(uname -m)" >&2; exit 1 ;; esac \
 && wget -q "https://github.com/pocketbase/pocketbase/releases/download/v${PB_VERSION}/pocketbase_${PB_VERSION}_linux_${TARGETARCH}.zip" \
 && wget -q "https://github.com/pocketbase/pocketbase/releases/download/v${PB_VERSION}/checksums.txt" \
 && grep " pocketbase_${PB_VERSION}_linux_${TARGETARCH}.zip$" checksums.txt | sha256sum -c - \
 && unzip -q "pocketbase_${PB_VERSION}_linux_${TARGETARCH}.zip" pocketbase LICENSE.md \
 && { file pocketbase | grep -q "$machine" || { echo "pocketbase does not match this platform ($machine): check TARGETARCH" >&2; exit 1; }; }

FROM docker.io/library/alpine:3@sha256:69447917796609cfd4bc55d0e4989e311549510ca3c5ee4eb768e25dce5f78bc
RUN apk add --no-cache ca-certificates tzdata wget \
 && mkdir -p /data \
 && chown 99:100 /data
COPY --from=pocketbase /tmp/pb/pocketbase /usr/local/bin/pocketbase
# The site's own bundled packages list theirs in /pb/pb_public/third-party-licenses.txt (web/vite.config.ts).
COPY LICENSE /usr/share/licenses/pinata/LICENSE
COPY --from=pocketbase /tmp/pb/LICENSE.md /usr/share/licenses/pocketbase/LICENSE.md
COPY pb/pb_migrations /pb/pb_migrations
COPY pb/pb_hooks /pb/pb_hooks
COPY --from=web /src/pb/pb_public /pb/pb_public
COPY --from=web /src/pb/pb_hooks/lib/i18n.js /pb/pb_hooks/lib/i18n.js
ENV TZ=Europe/Paris
# Below the 1 GB that compose.yaml gives the container, so Go collects garbage harder before the limit kills it: a
# burst of guests leaves many throwaway JS runtimes behind (see --hooksPool). Lower it with a lower memory limit.
ENV GOMEMLIMIT=700MiB
# 8080, /data and /healthz are the lab cluster's runtime contract (thomas-lg-lab/gitops-lab); a plain Docker host
# runs the same image unchanged. 99:100 is Unraid's nobody:users; the lab runs it as its own uid anyway.
USER 99:100
WORKDIR /pb
VOLUME /data
EXPOSE 8080
# A start with migrations to apply backs up all of /data before it listens (docs/deploy.md, Upgrades): without a start
# period, a watcher such as autoheal would restart it mid-backup, over and over.
HEALTHCHECK --interval=30s --timeout=5s --start-period=15m CMD wget -qO- http://127.0.0.1:8080/healthz >/dev/null || exit 1
# --automigrate=false: otherwise a collection edited in the admin UI makes PocketBase write a migration file into
# the image, which fails on a read-only filesystem and is lost with the container anyway.
# --indexFallback=false: every route of the site is a #/ hash, so a missing path is a real 404. With the fallback, a
# build file removed by a redeploy came back as the page's HTML with a 200, which browsers may cache as that file.
# pb_hooks/static.pb.js serves these files in PocketBase's place and repeats that choice.
# --hooksPool=100: every request runs the JS middleware of pb_hooks/guard.pb.js, and past the pool (15 by default) each
# one builds a runtime of its own. 300 phones opening the gallery at once peaked at 1.8 GB with 15, and at 760 MB with
# 100 and the GOMEMLIMIT above; the 100 cost about 25 MB at start.
CMD ["pocketbase", "serve", "--http=0.0.0.0:8080", "--dir=/data", "--publicDir=/pb/pb_public", "--hooksDir=/pb/pb_hooks", "--migrationsDir=/pb/pb_migrations", "--automigrate=false", "--indexFallback=false", "--hooksPool=100"]
