<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/brand/pinata-logo-name-white.svg">
    <img src="docs/brand/pinata-logo-name.svg" alt="Pinata" width="260">
  </picture>
</p>

# Pinata

[![OpenSSF Scorecard](https://api.scorecard.dev/projects/github.com/thomas-lg-lab/pinata/badge)](https://scorecard.dev/viewer/?uri=github.com/thomas-lg-lab/pinata)

A ready-made, funny and fully customizable birthday party website: practical info, guest replies, a photo gallery
sorted by era, mini-games starring the guest of honour's face, and an organizers' area (the "backstage").

- **Server**: [PocketBase](https://pocketbase.io) 0.40.6 (a single Go binary: SQLite, files, access rules, OIDC).
- **Front end**: Svelte 5 + Vite + TypeScript, built into `pb/pb_public` and served by PocketBase.
- **One container image**, works with Docker and podman. One party = one container = one database.
- **Tested**: unit tests for the front end, API tests against a real PocketBase, run in CI.

## Screenshots

Guest side, on a phone (demo party with made-up data):

<p>
  <img src="docs/screenshots/home.png" alt="Home page with countdown and bottom tab bar" width="200">
  <img src="docs/screenshots/info.png" alt="Practical info page" width="200">
  <img src="docs/screenshots/reply.png" alt="Reply form" width="200">
  <img src="docs/screenshots/gallery.png" alt="Photo gallery sorted by era" width="200">
</p>
<p>
  <img src="docs/screenshots/games.png" alt="Games corner" width="200">
  <img src="docs/screenshots/gate.png" alt="Access code screen" width="200">
</p>

The backstage, for organizers:

![Replies with summaries and playlist](docs/screenshots/backstage-replies.png)

![Photo review with era suggestion](docs/screenshots/backstage-photos.png)

![Pages and texts, with the live phone preview](docs/screenshots/backstage-texts.png)

![Checklist before sending the link](docs/screenshots/backstage-checklist.png)

## White label

Nothing in the code is specific to one person. Everything is set from the backstage:

| Tab | What it covers |
| --- | --- |
| Before sending | A checklist of what is left to do before sharing the link, with a ready-to-paste invitation message |
| Replies | Guest replies, summaries (diets, logistics, playlist), CSV export |
| Messages | Guests' messages, and the date until which they stay sealed |
| Photos | Upload, review (publish, set aside, reject, download), gallery eras |
| The party | What guests see, with a phone-sized preview that shows every change before it is saved: switches for the gallery and for guests sending photos, and for each block of the home and practical info pages, in the order guests see them (the Games tab shows while a game is on). Then date and time, venue, optional end time and dress code (hidden when empty), a free list of "good to know" items (title and text, with suggestions such as parking or presents), the reply form (whether "maybe" is offered, whether guests are asked for an email or phone, which built-in blocks show and in what order, and custom questions: free text, yes/no or pick from a list), program, contacts |
| Games | Enabled games and their settings (record, catchphrases, quiz), jokes, leaderboard and score moderation |
| Pages and texts | Every sentence of the site. A phone-sized preview shows them before saving |
| Look and access | Guest access code, guest languages (default and offered), guest of honour (name, age, year of birth, pronouns), key images, site name and logo, colors |

Each tab has a single Save button. Leaving a tab with unsaved changes asks for confirmation. Only file uploads
(photos, key images) and actions on a single photo or score take effect immediately.

Template texts accept variables, which depend on the language. In French: `{prenom}`, `{de}` (de or d’ before the
name: `{de}{prenom}`), `{age}`, `{anniversaire}` / `{Anniversaire}` (les 30 ans, le premier anniversaire),
`{naissance}`, `{annee}`, and agreement helpers `{elle}` / `{Elle}` (elle, il, iel), `{lui}` (elle, lui, iel),
`{la}` (la, le, lae), `{e}` (e, nothing, ·e). In English: `{name}`, `{age}`, `{ageth}` (30th, 21st), `{birthday}`
(30th birthday), `{born}`, `{year}`, `{they}` / `{They}`, `{them}`, `{their}` / `{Their}`, `{is}`, `{has}`. In
every language, `{she form|he form|they form}` picks the right form, and `{age:singular|plural}` the form that
agrees with the age. The Pages and texts tab lists the variables of the language being edited.

## Languages

The site is available in French and English.

- **Guest languages**: set in Look and access. The default language is the one organizers type the party info
  in; the share preview uses it. A party can also offer the other language: each guest then reads the site in
  their browser's language and can switch at the top of the screen (the choice is remembered). The entry screen,
  the calendar file, the server's error messages and the confirmation email follow the guest's language.
- **Backstage language**: each organizer picks their own, from the menu or the login screen. The browser
  remembers it.
- **Custom texts**: stored separately for each language; Pages and texts edits each offered language.
- **Info typed by the organizers** (dates, venue, address, dress code, deadlines, signature, program, contact
  notes, good-to-know items, reply-form questions, quiz, catchphrases, era titles): when a second language is
  offered, each gets an optional translation field. An empty translation shows the main text, and the Before
  sending tab counts what is left. Changing the default language swaps main texts and translations.

Adding a language is described in [docs/development.md](docs/development.md#adding-a-language).

A fresh install starts with bracketed values to fill in (`[NAME]`, `[VENUE NAME]`…), shown in the guest's
language. An empty practical-info field is worked out when it can be (the displayed date and start time from
the exact date, the Maps and Waze links from the address), hidden otherwise. The date and start time without an
exact date, and the venue, address and city while the whole place is empty, show a bracketed example instead. The
Before sending tab lists those.

## Run it

To try it on your machine:

```bash
cd web && npm ci && npm run build
```

```bash
cd pb && PARTY_PASSWORD_LOGIN=1 ./pocketbase serve --http 127.0.0.1:8090 --indexFallback=false
```

This needs Node 26 and the [PocketBase binary](https://github.com/pocketbase/pocketbase/releases) in
`pb/`. [docs/development.md](docs/development.md) explains how to log in, the code layout and the
tests.

To host a party, see [docs/deploy.md](docs/deploy.md): the image (`ghcr.io/thomas-lg-lab/pinata`),
the environment variables, the reverse proxy, SSO for organizers, backups and upgrades. In short:

```bash
cp .env.example .env
docker compose up -d
```

`compose.yaml` pulls the `latest` image, which exists once a version is published: until then, set the
image to `:edge` there (docs/deploy.md, "Get the image"). For a party, pin a release with `PINATA_VERSION` in
`.env`.

A new install is closed to guests ("Coming soon") until an organizer opens it from the backstage.

## Design choices and limits

- **Opening**: a new install is closed to guests, code or not, until an organizer opens it (Before sending, or
  Look and access). Closing it again turns away the guests who already entered the code.
- **Access code**: set in Look and access. While it is empty, anyone with the link can see the site once it is open. Otherwise
  the whole API is closed to guests (info, photos, replies, scores) until they enter the code; the server then
  sets an `HttpOnly` cookie valid for 180 days, signed from the code. Changing the code revokes every access.
  Case and spaces are ignored, and 10 wrong codes are allowed per address every 5 minutes. Logged-in organizers skip the code.
  While a code is required, the share preview only shows a neutral title, without a photo. The code only protects
  data: the site's JavaScript, which holds the default template texts, stays public.
- **Reply form**: built-in blocks (plus-ones, diet, bed, car sharing, song, message) can be switched off and reordered; switching one off keeps the data already received, and the Replies tab keeps showing it while some reply holds it. Custom questions are stored per reply in an `answers` field; the server keeps only answers to questions that exist, with a valid value.
- **Organizers**: log in through any OpenID Connect provider, restricted to a list of emails, or with
  a password. No one can sign up.
- **Replies**: no guest accounts. Each reply gets a random 32-character token; the link `#/reply/<token>` lets
  the guest read and edit it. The token is also kept in the browser, so the home button becomes "Change my reply".
- **Photos**: resized and re-encoded in the browser before upload. The server strips image metadata (EXIF with
  its GPS position, XMP, IPTC, comments) from every upload, not only the ones re-encoded by the browser, and keeps
  only a JPEG's orientation. A guest's photo waits for review and is never published directly. While the gallery
  or its sending switch is off, the server refuses guests' photos.
- **Messages for the guest of honour**: the unsealing date is a courtesy, not a lock, since the guest of honour
  may be an organizer.
- **Scores**: capped server-side (150 in Bonk the head, 400 in Catch them) and limited to 10 submissions per
  minute.
- **Share previews**: the title, description and share image (the home photo, when `APP_URL` is set) are written
  into the page by the server, because link previews do not run JavaScript.

## Documentation

- [Deploying](docs/deploy.md)
- [Working on the code](docs/development.md)
- [Logo](docs/brand/README.md)
- [Security](SECURITY.md)
- [License](#license)

## License

Copyright (C) 2026 thomas-lg. Released under the GNU Affero General Public License, version 3 or (at your
option) any later version ([LICENSE](LICENSE)): anyone who runs a modified version as a network service must
offer its source to the users of that service.
