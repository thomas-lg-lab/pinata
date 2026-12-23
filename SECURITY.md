# Security

## Reporting a vulnerability

Please report it privately through GitHub: **Security › Report a vulnerability** on this repository.
Do not open a public issue. You should get an answer within a week.

## What Pinata protects, and how

- **Guests have no accounts.** An optional access code closes the whole API (info, photos, replies,
  scores) until it is entered. The server then sets an `HttpOnly` cookie signed from the code;
  changing the code revokes every access, and putting an old code back does not revive its cookies.
  A code needs at least 6 characters. Attempts are limited per address, and past 300 wrong codes
  in 10 minutes from anywhere (`PARTY_GATE_MAX_FAILURES`), every new attempt waits; the container
  log says when.
- **Replies** can only be read or changed with their random 32-character link.
- **Organizers** log in through OIDC, restricted to `ORGANIZER_EMAILS`, or with a password when
  `PARTY_PASSWORD_LOGIN=1`. No one can sign up. Their login also sets an `HttpOnly` cookie holding
  their session token, sent only with image requests, so their browser loads images while the site
  is closed or without the code. It opens nothing else (a photo awaiting review still needs a file
  token), stops working when they leave the list, and otherwise lasts as long as the session would,
  logging out included.
- **Guest uploads** (photos, scores) are checked by collection rules: photos wait for review, scores
  are capped. The server strips image metadata, location included, from every upload, not only the ones
  re-encoded by the browser.
- **Headers**: a Content-Security-Policy that allows scripts, fonts and connections from the site
  itself only (inline styles are allowed: the interface sets some), `nosniff`, `SAMEORIGIN` framing,
  no indexing. Cross-origin reads are allowed for the site's own address only.

What it does not protect: the site's JavaScript, which holds the default texts, is public. The
"sealed until" date on guests' messages is a courtesy, not a lock.

## Known vulnerabilities in what the image ships

The image is scanned when it is built, and `edge` and `latest` again every Monday (`image-scan.yml`); the alerts
are under **Security › Code scanning**, `latest`'s in the `trivy-image-latest` category. An alert is fixed by a new PocketBase or Alpine version, which Renovate
proposes, or triaged here with the reason it is accepted.

As of 2026-12-15, every open alert is in the PocketBase 0.40.6 binary, the latest release, built
with Go 1.27.3, `golang.org/x/net` 0.61.0 and `golang.org/x/crypto` 0.58.0. No PocketBase release
carries the fixes yet.

| Alert | Where | Why it is accepted for now |
|---|---|---|
| CVE-2026-78661 (high), CVE-2026-97045 | `x/net/html` | PocketBase parses HTML in two places: to turn a mail into plain text, and for the `:excerpt` field modifier, which anyone allowed to read a collection can ask for. Pinata's mails are its own templates with guest values escaped, and every text field a guest can write is capped at 2,000 characters, too short for the quadratic slowdown to matter. Nothing is rendered from the parse, so the XSS does not apply. |
| CVE-2026-97048, CVE-2026-97049 | Go `mime`, multipart parsing | Reachable through photo uploads, behind the access code when one is set, and bounded by the request size limit. The risk is memory pressure, not data access. |
| CVE-2026-97054 | Go `net/http` | Needs a handler that reads the body while writing the response; PocketBase reads first. |
| CVE-2026-97044, -97047, -97050, -97053 | Go `net/http` client, IDNA | The server makes HTTP requests only to the OIDC provider chosen by the organizer; Pinata leaves PocketBase's S3 storage and S3 backups off. |
| GO-2026-5932 | `x/crypto/openpgp` | Not linked into the binary: the module is a dependency, the package is not used. |

If one of these becomes reachable, the way out is to build PocketBase in the Dockerfile with a fixed
Go toolchain instead of downloading the release.
