# Working on Pinata

## Layout

| Folder | Contents |
| --- | --- |
| `pb/pb_migrations/` | The schema: `organizers`, `site`, `access`, `rsvps`, `photos` and `scores` collections, access rules, per-address rate limits and the initial content (the per-device limits are in `pb/pb_hooks/lib/limits.js`). Files are applied in name order, once |
| `pb/pb_hooks/*.pb.js` | Server hooks, loaded by PocketBase: `bootstrap` (settings from the environment, the backup before new migrations, a new install closed to guests), `auth` (who may log in), `guard` (the only JS middleware: security headers, pages typed without their `#`, access-code gate, per-device limits), `access` (code screen), `rsvp` (reply routes, and the job that sends the reply link emails every minute), `pages` (closes guest photos when the organizers switch them off), `metadata` (strips EXIF, XMP, IPTC and comments from every image stored in `photos` and `site`, keeping a JPEG's orientation), `site` (refuses a site config with the wrong shape, and a save sent with an `X-Site-Version` that is no longer the stored `updated`: 409 `site_changed`), `share` (share tags, calendar file), `health` (`/healthz`) |
| `pb/pb_hooks/lib/` | Helpers the hooks require: environment, OIDC, access code, pending migrations and the backup before them, replies, server-side texts, calendar, site config check, image metadata removal (`metadata.js`, tested from Node in `tests/metadata.test.mjs`), logging (`log.js` also prints to the container log) |
| `web/src/pages/` | Guest screens: entry, home, info, reply, thanks, gallery, games |
| `web/src/admin/` | The backstage, one component per tab |
| `web/src/lib/` | State, PocketBase client, and the pure helpers (layout, reply form, quiz, CSV…) |
| `web/src/i18n/` | One folder per language: grammar, default template texts, guest interface, backstage interface, server messages. `server.ts` is built into `pb/pb_hooks/lib/i18n.js` |
| `tests/` | API tests against a throwaway PocketBase, organizer login against a stand-in OIDC provider, upgrades of a party made by an earlier version |
| `docs/brand/` | The logo files and `build_logo.py`, which rebuilds them and `web/public/favicon.svg` |

## Run it

Requirements: Node 26 and the PocketBase binary in `pb/`, at the version set in the `Dockerfile`
(`ARG PB_VERSION`), from the [official releases](https://github.com/pocketbase/pocketbase/releases).

```bash
cd web && npm ci && npm run build
```

```bash
cd pb && PARTY_PASSWORD_LOGIN=1 ./pocketbase serve --http 127.0.0.1:8090 --indexFallback=false
```

The site is at http://127.0.0.1:8090, the backstage at http://127.0.0.1:8090/#/backstage. For hot
reload, keep PocketBase running and start Vite next to it (http://127.0.0.1:5173, API calls are
proxied to 8090):

```bash
cd web && npm run dev
```

To get in, create a superuser, then an `organizers` record with a password from the PocketBase admin
(http://127.0.0.1:8090/_/):

```bash
cd pb && ./pocketbase superuser upsert <email> <password>
```

Keep local credentials in `pb/.dev-credentials`, which git ignores. Local data lives in `pb/pb_data/`:
delete it to start from an empty party.

## Checks

```bash
cd web && npm run check && npm run lint && npm test
```

```bash
node --test 'tests/*.test.mjs'
```

```bash
cd web && npm run e2e
```

The API tests start PocketBase on a free port with a temporary data folder, a stand-in identity
provider and no SMTP, except `tests/mail.test.mjs`: it runs its own mail server and waits for the job that sends
the emails, so it takes about a minute. They use `pb/pocketbase` (or `PB_BIN`) and, for the share-page tests, a built
`web/`: without it they are skipped with the reason, except in CI (`CI` set), where they fail. Set
`PINATA_TEST_LOG=/some/file` to keep the server's debug log. `tests/api.test.mjs` shares one server between its
tests to stay fast: a test sets up what it reads and puts back what it changes, even when it fails, so that each one
passes alone (`--test-name-pattern`) and in any order (`node --test --test-randomize tests/api.test.mjs`). CI runs all of this, plus an
image build, on every pull request and on `main`. Building the image locally needs BuildKit (`docker buildx`,
or a recent Docker where it is the default builder): the legacy builder stops at the first `FROM`.

`npm run lint` (ESLint, `web/eslint.config.js`, run from the repository root) covers `web/src`, `web/e2e`, the hooks, the
migrations and `tests/`. It refuses a promise nobody waits for: `await` it, or write `void load()` when the function
handles its own errors. The hooks and migrations are checked as plain JavaScript against the globals PocketBase
gives them, listed in that config: a hook that uses one more (a new `on...` hook, a new error class) adds it there.

The browser tests (`web/e2e`, Playwright) play the main journeys of a guest and of an organizer against the
built site, so run `npm run build` first. They also check every page with axe against WCAG 2.2 AA, which
finds only part of the accessibility problems: keyboard use and screen readers still need a person. They use
the Chrome already installed; `E2E_CHANNEL=msedge` picks Edge. Each spec file has its own project in
`web/playwright.config.ts`: add one with a new file, or it does not run.

## Things that are easy to get wrong

- **Hooks run in isolated contexts.** PocketBase runs each handler in its own JavaScript VM: a
  variable or `require` at the top of a `.pb.js` file is not visible inside a handler. Each handler
  requires what it needs from `${__hooks}/lib/`.
- **The server's texts are built from the site's.** The share preview, the entry screen, the email and
  the error messages are written by the server, which cannot import TypeScript: `npm run build`
  bundles `web/src/i18n/server.ts` into `pb/pb_hooks/lib/i18n.js` (git ignores it), so PocketBase
  needs a built `web/` to start. That file runs in goja, which has no `Intl` and no npm modules: keep
  the grammar and the template texts plain, as the unit test checks.
- **A translation sits next to what it translates.** Organizer-typed info keeps its main value, in the
  default language, and an optional `tr: { <lang>: {...} }` beside it (on the config for single
  fields, on each item for lists). Lists inside a translation (quiz answers, choice options,
  catchphrases) line up with the main list by index. A choice answer is stored as its option's id
  (`optionIds`, in line with `options`), never as a text: an option can be renamed or translated
  without losing its answers.
- **Backstage tabs save only what they own.** `saveConfig(owned, patch)` merges a tab's keys into the
  config as it is on the server, and refuses the save when one of the owned keys changed there since the
  tab showed it. A new tab names its keys; a key several tabs merge field by field (`tr`) is owned by none:
  a tab passes the translations it writes as `saveConfig`'s third argument, and they are checked the same way.
- **Migrations are forever.** Never edit one that has shipped: add a new file with a later
  timestamp, with a `down` function that undoes it. A migration that rewrites replies writes them with SQL, not
  `app.save(record)`, which stamps each one as updated today, the date organizers read as the guest's last change.
  `tests/migration.test.mjs` builds a party with the first schema, upgrades it and reverts it: a new migration that
  rewrites data adds what it rewrites to that party. `down` serves development and these
  tests; a party in production goes back by restoring its `pre_migration_<date>.zip` (docs/deploy.md).
- **Rules live in the schema.** Who may read or write a collection is set by its rules in the
  migrations, and the access-code gate in `guard.pb.js` comes on top. A new collection needs both
  thought through.
- **One JS middleware.** PocketBase lends every JS handler a runtime from a pool of 15 and keeps it until the
  handlers after it return; past the pool, each request builds a runtime of a few MB. The `routerUse` of
  `guard.pb.js` is the only JS middleware, and file routes use PocketBase's own handlers (`static.pb.js`): with
  three middlewares chained, 300 phones opening the gallery at once took 3.5 GB. Add to that middleware, or to a
  `lib/` helper it calls, rather than adding a `routerUse`. The image's `--hooksPool=100` and `GOMEMLIMIT` keep
  the same burst at about 760 MB (Dockerfile).

## Adding a language

1. Create `web/src/i18n/<lang>/` with `grammar.ts`, `template.ts`, `guest.ts` and `admin.ts`, modelled
   on `web/src/i18n/en/`. TypeScript flags any missing key.
2. Add the language to `LOCALE_IDS` and `LOCALES` in `web/src/i18n/locales.ts`, and its bundle in
   `web/src/i18n/index.svelte.ts`.
3. Add `server.ts` (error messages and email) to the folder and the language to `LANGS` in
   `web/src/i18n/server.ts`, and to the `lang` select of `rsvps` in a new migration.
