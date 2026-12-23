# Deploying Pinata

One party is one container with one data volume. Everything the organizers type, every reply and
every photo lives in that volume (`/data`, a SQLite database plus uploaded files).

## What you need

- A machine that runs containers (Docker or podman).
- A domain name and a reverse proxy that serves it over **HTTPS**. Guests' access cookie is only
  marked `Secure` when `APP_URL` starts with `https://`.
- Optional: an OpenID Connect provider for organizer login (Authelia, Authentik, Keycloak, Google…),
  and an SMTP account to send guests their "change my reply" link.

## 1. Get the image

Each release publishes `ghcr.io/thomas-lg-lab/pinata` for `linux/amd64` and `linux/arm64`, with build
provenance:

| Tag | What |
| --- | --- |
| `latest` | the last release |
| `X.Y.Z`, `X.Y`, `X` | a release, to pin |
| `edge` | the last commit on `main`, not released |

The [releases page](https://github.com/thomas-lg-lab/pinata/releases) lists the published versions. If none is
published there (a draft does not count), `latest` does not exist yet: use `edge`, here and in `compose.yaml`.

Run a pinned version (`X.Y.Z`) for a party. With `latest` or `edge`, any `docker compose pull` (or an update tool
such as Watchtower or Unraid's "update all") upgrades the site and applies its migrations to your data whenever it
happens, a week before the party included. `compose.yaml` reads the version from `PINATA_VERSION` in `.env`, and
falls back to `latest` without it:

```bash
PINATA_VERSION=1.2.3
```

```bash
docker pull ghcr.io/thomas-lg-lab/pinata:latest
```

Or build it yourself from a clone:

```bash
docker build -t localhost/pinata .
```

Then use `localhost/pinata` wherever this page says `ghcr.io/thomas-lg-lab/pinata:latest`, and run compose
with the build override: `docker compose -f compose.yaml -f compose.build.yaml up -d --build`.

The build compiles the front end and downloads PocketBase, checking it against the release
checksums. Pin another PocketBase version with `--build-arg PB_VERSION=x.y.z`. The image runs as the
non-root user `99:100` (`nobody:users`, the Unraid default); see [Volumes and permissions](#volumes-and-permissions).

## 2. Configure

Copy `.env.example` to `.env` and fill it in. Set `APP_URL`; every other variable is optional:

| Variable | Purpose |
| --- | --- |
| `APP_URL` | Public address of the site (e.g. `https://party.example.com`). Used in emails, for the share image and for the cookie's `Secure` flag. Without it, guests get no edit link by email, shared links show no image and the cookie is not `Secure`; the container log warns about it at start |
| `TRUSTED_IP_HEADER` | Header carrying the real client IP behind the reverse proxy (e.g. `X-Real-IP`). Without it, the per-address ceilings below see every guest as the proxy; the container log warns about it when the proxy sends `X-Forwarded-For` or `X-Real-IP` |
| `ORGANIZER_EMAILS` (or `_FILE`) | Comma-separated emails allowed into the backstage, through SSO or a password. Someone taken off the list loses the backstage on their next request, and a page they left open stops receiving replies (a `_FILE` is read each time, the variable at start); their sessions end at the next restart |
| `OIDC_ISSUER` | Your identity provider. With `OIDC_CLIENT_ID`, enables the SSO button. Endpoints are read from `<issuer>/.well-known/openid-configuration` |
| `OIDC_CLIENT_ID`, `OIDC_CLIENT_SECRET` | The OIDC client. Each can be read from a file with the `_FILE` suffix (e.g. `OIDC_CLIENT_SECRET_FILE=/run/secrets/oidc`). A `_FILE` that does not exist yet reads as empty, with a warning in the log; for `ORGANIZER_EMAILS_FILE` that lets nobody into the backstage |
| `OIDC_DISPLAY_NAME` | Label of the login button: "Log in with …" (default `SSO`) |
| `OIDC_AUTH_URL`, `OIDC_TOKEN_URL`, `OIDC_USERINFO_URL` | Only for a provider without a discovery document |
| `PARTY_PASSWORD_LOGIN` | `1` to let organizers log in with a password, next to the SSO button if SSO is set |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USERNAME`, `SMTP_PASSWORD` (or `_FILE`), `SMTP_SENDER` | Sends the edit link by email, within a minute of the reply; a restart in that minute drops the email and says so in the log. Each address gets at most 3 emails a day. Without `SMTP_HOST`, the link is only shown after replying. `SMTP_SENDER`, the address emails come from, is required with `SMTP_HOST` |
| `BACKUP_CRON`, `BACKUP_KEEP` | Automatic backups to `/data/backups` (e.g. `0 3 * * *` and `7`), the schedule in UTC whatever `TZ` says; copy them elsewhere, see [Backups](#backups) |
| `PARTY_DISABLE_ADMIN_UI` | `1` to answer 404 on the PocketBase admin (`/_/`) and its superuser API; manage superusers with `pocketbase superuser` in the container |
| `PARTY_GATE_MAX_FAILURES` | Wrong access codes accepted in 10 minutes, from all addresses together, before every attempt waits (default `300`) |
| `TZ` | Time zone of the container (default `Europe/Paris`) |

A value the server cannot use in `APP_URL`, `TRUSTED_IP_HEADER`, the `SMTP_*` variables or the `BACKUP_*` ones
(`SMTP_PORT=abc`, `SMTP_HOST` without `SMTP_SENDER`, a `BACKUP_CRON` that is not a schedule) does not stop the
start: what it configures is off, and a line starting with `ERROR` in the container log names the variable.

## 3. Run

Both commands below run the container with a read-only root filesystem, no Linux capability and no privilege
escalation: PocketBase only writes to `/data` and to a 256 MB `/tmp` in memory. Drop an option only if your host
refuses it (for example `pids_limit` on rootless podman with cgroup v1).

They also cap the container at 1 GB of memory and 2 CPUs. These are estimates, not measurements: they keep a
runaway from taking the host down and leave a party of a few hundred guests room to spare. The memory covers the
`/tmp` above, which counts against it (up to 256 MB of uploads in transit), and the thumbnails PocketBase makes
from photos, a few at a time and each tens of MB while it is decoded. If the container log or `docker inspect`
shows it was killed for memory (`OOMKilled`), raise the memory. At start, the image sets `GOMEMLIMIT` to 70% of
the container's memory limit (about 720 MiB for the 1 GB), so that Go frees memory before the limit is reached; a
`GOMEMLIMIT` you set yourself wins.

If you start it with a command of your own (a Kubernetes `args:`, a custom Docker command), keep the image's
entrypoint, which sets `GOMEMLIMIT` (a Kubernetes `command:` replaces it), and the
flags of the image's `CMD`: `--automigrate=false` and `--indexFallback=false` are part of how it works, and
`--hooksPool=100` keeps a burst of guests within the memory limit.

With compose (Docker or podman):

```bash
docker compose up -d
```

Or directly:

```bash
docker run -d --name pinata --restart unless-stopped --env-file .env -p 127.0.0.1:8080:8080 -v pinata-data:/data \
  --read-only --tmpfs /tmp:size=256m --cap-drop ALL --security-opt no-new-privileges:true --pids-limit 256 \
  --memory 1g --cpus 2 \
  ghcr.io/thomas-lg-lab/pinata:1.2.3
```

On Unraid, the Docker template has no field for these: paste them into **Extra Parameters** (advanced view):
`--read-only --tmpfs /tmp:size=256m --cap-drop ALL --security-opt no-new-privileges:true --pids-limit 256 --memory 1g --cpus 2`,
and set the repository to a pinned version (`ghcr.io/thomas-lg-lab/pinata:1.2.3`).

The container listens on port 8080 and answers `/healthz`, without the access code: 200, or 503 when the server's generated texts
(`pb_hooks/lib/i18n.js`) are missing, which fails every page. Docker uses it as
a healthcheck; podman ignores `HEALTHCHECK` in the default OCI format. A start that backs up before migrating (see
[Upgrades](#upgrades)) listens only once the backup is written, so the healthcheck has a **15-minute start period**:
failures during it do not count, so a container that never answers stays `starting` that long before it turns
`unhealthy`. An ordinary start answers within seconds, and that first success ends the period at once. Docker never
restarts an unhealthy container by itself, but a watcher such as autoheal does, and without the start period it
would cut the backup and start it again, in a loop. 15 minutes covers a backup of about 10 GB on a NAS: PocketBase
zips the whole volume (fast compression, which photos barely shrink) then copies the zip, so 5 GB of photos means some
20 GB read and written, three to seven minutes on hard disks. A larger volume or a slower disk needs more: lengthen it
with `healthcheck: start_period: 30m` under the service in `compose.yaml` (`--health-start-period 30m` with
`docker run`), and give a Kubernetes liveness probe the same delay through a startup probe.

A new install is **closed to guests**: whoever opens the link sees a "Coming soon" page, code or not, and nothing
of the placeholder party behind it. Organizers open it from the backstage once the party is ready (see
[Then](#then)).

Under Kubernetes, the same holds: a read-only root filesystem works as long as `/data` and `/tmp` are
writable. Secrets mounted as files are read through the `_FILE` variables (see Configure).

## 4. Reverse proxy

Point your proxy at port 8080 and pass the client IP in the header named by `TRUSTED_IP_HEADER`.

Guests are limited per device, with a cookie: 10 photos an hour, 10 scores a minute, 10 new replies in
10 minutes. A second, higher ceiling counts per IP address (60 photos an hour, 200 scores a minute), so
that a whole venue on one Wi-Fi is not held back by one guest; it is what stops someone who discards the
cookie, and it needs the real address. Entering the access code allows 10 wrong codes in 5 minutes per
address, and 100 attempts in all, so that guests who know the code are not held back. A superuser can change these ceilings in the PocketBase admin (Settings › Application).

Uploads go up to 15 MB. The server compresses its own pages, scripts and styles; the `encode` and `gzip`
lines below add the API answers.

Caddy:

```
party.example.com {
	encode zstd gzip
	reverse_proxy 127.0.0.1:8080 {
		header_up X-Real-IP {remote_host}
	}
}
```

nginx:

```nginx
server {
    server_name party.example.com;
    client_max_body_size 20m;
    gzip on;
    gzip_types application/json;
    location / {
        proxy_pass http://127.0.0.1:8080;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_http_version 1.1;
        proxy_set_header Connection '';
        proxy_buffering off;
    }
}
```

`proxy_buffering off` keeps the realtime connection open: the backstage receives new replies through it.

Do not put the whole site behind your SSO at the proxy: guests have no account. The site has its own
optional access code for them.

## 5. First login

### With SSO (recommended)

1. In your identity provider, create a client with the redirect URL `<APP_URL>/api/oauth2-redirect`,
   the `openid email profile` scopes and PKCE.
2. Set `OIDC_ISSUER`, `OIDC_CLIENT_ID`, `OIDC_CLIENT_SECRET` and `ORGANIZER_EMAILS`, then restart.
3. Open `<APP_URL>/#/backstage` and log in. The first login of a listed email creates its organizer
   account; any other account is turned away.

If the button does not show, the container log says why (for example a failed discovery).

### Without SSO

1. Set `PARTY_PASSWORD_LOGIN=1` and restart.
2. Create a superuser, then open the PocketBase admin at `<APP_URL>/_/`:
   ```bash
   docker compose exec pinata pocketbase superuser upsert you@example.com 'a-long-random-password' --dir /data
   ```
   With `docker run --name pinata` or Unraid, the same after `docker exec -it pinata` instead of
   `docker compose exec pinata`.
3. In the `organizers` collection, create one record per organizer with an email and a long password.
   If `ORGANIZER_EMAILS` is set, add each of these emails to it too: an account whose email is not
   on the list cannot log in.
4. Log in at `<APP_URL>/#/backstage`.

Login attempts are limited to 10 a minute per IP.

### Then

- Fill in the party from the backstage. The **Before sending** tab lists what is still missing, and
  gives a ready-to-paste invitation once everything is set.
- Open the site to guests: **Open the site** in that tab, or **Site open to guests** in **Look and access**.
  Until then guests see a "Coming soon" page. The same box closes it again, for guests who already entered the
  code too.
- Set an access code in **Look and access** if the link may travel beyond your guests.
- Set `PARTY_DISABLE_ADMIN_UI=1` once you no longer need the PocketBase admin, or block `/_/` at
  the proxy. Organizers never need it. Backups on demand, restores in place and PocketBase's own logs
  live in that admin: with it closed, rely on `BACKUP_CRON` and on the restore steps below.
- As long as no superuser exists, every start prints a link to create one, with a superuser token in it
  that works for 30 minutes, even with `PARTY_DISABLE_ADMIN_UI=1`. Treat the container log as a secret, or
  create a superuser (the command above) to stop the link from being printed.

## Backups

Everything is in the `/data` volume. With `BACKUP_CRON=0 3 * * *` and `BACKUP_KEEP=7`, PocketBase
writes a zip of the database and the uploaded files to `/data/backups` every night and keeps the
last 7. PocketBase reads the schedule in UTC, even with `TZ` set: `0 3 * * *` runs at 04:00 in Paris in
winter and 05:00 in summer. You can also make one at any time in the PocketBase admin (Settings › Backups).

A copy on the same disk is lost with that disk: copy the zips somewhere else, with whatever you
already use. Pinata only needs the folder to be readable:

- **Mount the folder on another disk.** Bind `/data/backups` to a path of its own, next to the
  `/data` volume (`-v /mnt/other-disk/pinata-backups:/data/backups`, or a second entry under
  `volumes:` in `compose.yaml`). The folder must be writable by the container's user (uid 99,
  gid 100 in the image).
- **Copy it from the host on a schedule**: your NAS's backup tool, `rsync`, `rclone`, `restic`,
  a synced folder. Without a host path: `docker compose cp pinata:/data/backups ./backups` (`docker cp` with `docker run`
  or Unraid).
- **Copy the whole volume**: stop the container, copy the volume, start it again.

The zip also holds the settings, so the SMTP password and the OIDC client secret: keep the copies
private.

PocketBase logs a failed backup in its own logs (admin › Logs), not in `docker logs`: once the
copies are set up, check that a fresh zip arrives the next morning.

A start that has migrations to apply also writes a `pre_migration_<date>.zip` there first (see
[Upgrades](#upgrades)). The last 3 of these are kept, apart from the `BACKUP_KEEP` nightly ones.

### Restoring

1. Take the zip from your copy, from `/data/backups`, or from the PocketBase admin
   (Settings › Backups › download).
2. Stop the container.
3. Unzip the archive into an empty volume (or an empty folder bound to `/data`).
4. Start the container on it.

`tests/backup.test.mjs` runs these steps on every change. The PocketBase admin can also restore in
place, but it replaces the running data at once: prefer the steps above, which keep the old volume
until the restored one works.

### Rolling back an upgrade

Migrations only move forward. To go back to the previous version, restore the `pre_migration_<date>.zip` the
upgrade wrote (or a backup taken before it) into an empty volume, following the steps above, and start the
previous image tag on it. Starting an older image on data a newer one has migrated is not supported.

## Upgrades

Read the release notes, set `PINATA_VERSION` in `.env` to the new version, then pull it and restart:

```bash
docker compose pull
docker compose up -d
```

With your own build, `git pull` then `docker compose -f compose.yaml -f compose.build.yaml up -d --build`.

New migrations apply on start. Before applying them, the start writes `/data/backups/pre_migration_<date>.zip`,
the data as it was, and the container log says so (`WARNING Backed up the data before applying new migrations`).
It takes as long as a backup of the whole volume, photos included, and the site answers only after it. If the
backup fails (a full disk, a `/data/backups` the container cannot write), nothing is migrated and the container
stops with the reason in its log: fix it and start again. Leave room for it: while it is written, the disk needs
about twice the size of `/data` free (PocketBase zips into `/data/.pb_temp_to_delete`, then copies the zip into
`/data/backups`), and the last three of these zips stay there. The zip sits on the same disk as the data, so copy it
elsewhere as well, like the nightly ones. PocketBase's own migrations, which come with a new PocketBase version,
run before the site's hooks and are not covered: a backup of your own before upgrading still covers them.

### To the version that starts new installs closed

A party that already exists keeps working as it did, open to anyone with the link or behind its code: the
upgrade marks it open. Only a new, empty volume starts closed. Going back to an older version keeps a closed site
out of reach by giving it a new random access code, in place of its own if it had one, readable in **Look and access**.

### From an image that used port 8090 and `/pb/pb_data`

Since the lab runtime contract, the container listens on **8080** and keeps its data in **`/data`**.
Before pulling the new image, change both in your setup. The volume itself and its content stay as they are:

- the volume: `-v pinata-data:/pb/pb_data` becomes `-v pinata-data:/data` (the same in `compose.yaml`
  or an Unraid template);
- the port: `-p 127.0.0.1:8090:8090` becomes `-p 127.0.0.1:8080:8080`, and your reverse proxy points
  at 8080.

A container that still mounts the volume at `/pb/pb_data` refuses to start and says so in its log,
rather than opening an empty party.

## Volumes and permissions

A named volume (as above) inherits the right owner. For a bind mount, give the folder to the image's
user, or run the image as yours:

```bash
mkdir -p ./data && sudo chown 99:100 ./data
docker run … -v ./data:/data ghcr.io/thomas-lg-lab/pinata:latest
# or: docker run --user "$(id -u):$(id -g)" …
```

## Guest data

What the site keeps about guests, all of it in the `/data` volume:

- **Replies**: whether they come, first and last name, contact (email or phone), how many people they bring
  and their names, diet, bed and car-sharing needs, the answers to your questions, a song and its artist, a
  free message, the language they replied in and when. Only organizers read them; a guest reaches their own
  reply through the link they were given.
- **Photos** they send, with the name, year and caption they typed. A photo is visible to other guests once
  an organizer publishes it. The server strips every uploaded image of its metadata (EXIF with its GPS
  position, XMP, IPTC, comments), whether the site re-encoded it or it was sent straight to the API; an image
  it cannot read to the end is refused.
- **Scores**, with the name they typed, visible to other guests unless an organizer hides them.
- **Request log**: for 5 days, the requests the server refused and its own warnings, without the caller's IP
  address. A guest's reply link is never part of it. Superusers alone read it.

Deleting a reply, a photo or a score in the backstage removes it from the site at once. It stays in the
automatic backups until the last `BACKUP_KEEP` of them no longer hold it, and in every backup made by hand
and every copy until you delete them. The zips also hold the request log.

## After the party

Export the replies to CSV (Replies tab), download the photos (Photos tab, "Download all"), keep a
last backup, then stop the container. Deleting the volume deletes everything.
