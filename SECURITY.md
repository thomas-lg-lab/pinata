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
  `PARTY_PASSWORD_LOGIN=1`. No one can sign up.
- **Guest uploads** (photos, scores) are checked by collection rules: photos wait for review, scores
  are capped. Photos are re-encoded in the browser, which drops their location metadata.
- **Headers**: a Content-Security-Policy that allows scripts, fonts and connections from the site
  itself only (inline styles are allowed: the interface sets some), `nosniff`, `SAMEORIGIN` framing,
  no indexing. Cross-origin reads are allowed for the site's own address only.

What it does not protect: the site's JavaScript, which holds the default texts, is public. The
"sealed until" date on guests' messages is a courtesy, not a lock.
