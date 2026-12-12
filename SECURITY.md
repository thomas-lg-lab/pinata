# Security

## Reporting a vulnerability

Please report it privately through GitHub: **Security › Report a vulnerability** on this repository.
Do not open a public issue. You should get an answer within a week.

## What Pinata protects, and how

- **Guests have no accounts.** An optional access code closes the whole API (info, photos, replies,
  scores) until it is entered. The server then sets an `HttpOnly` cookie signed from the code;
  changing the code revokes every access. Attempts are rate limited.
- **Replies** can only be read or changed with their random 32-character link.
- **Organizers** log in through OIDC, restricted to `ORGANIZER_EMAILS`, or with a password when
  `PARTY_PASSWORD_LOGIN=1`. No one can sign up.
- **Guest uploads** (photos, scores) are checked by collection rules: photos wait for review, scores
  are capped. Photos are re-encoded in the browser, which drops their location metadata.
- **Headers**: a strict Content-Security-Policy, `nosniff`, `SAMEORIGIN` framing, no indexing.

What it does not protect: the site's JavaScript, which holds the default texts, is public. The
"sealed until" date on guests' messages is a courtesy, not a lock.
