import type { server as fr } from '../fr/server'

export const server: typeof fr = {
  notOrganizer: 'This account is not an organizer.',
  accessRequired: 'Access code required.',
  wrongCode: 'That’s not the right code.',
  siteClosedTitle: 'Coming soon…',
  siteClosed: 'The site is not open to guests yet. Come back a little later.',
  tooManyAttempts: 'Too many attempts right now. Try again in a few minutes.',
  codeTooShort: 'The code needs at least 6 characters, not counting spaces.',
  unknownLink: 'Unknown link.',
  maybeClosed: '“Maybe” is no longer offered: please choose yes or no.',
  photosClosed: 'Sending photos is closed.',
  invalidConfig: 'These settings are not valid: nothing was saved.',
  backstageOutdated: 'This page is older than the last update of the site, so the choices were not saved. Note your changes, reload the page, then redo them.',
  siteChanged: 'Another organizer just changed these settings, so nothing was saved. Note your changes, reload the page to see their version, then redo them.',
  mail: (name, link) =>
    `<p>Thanks ${name}!</p>` +
    `<p>To change your reply later, keep this link: <a href="${link}">${link}</a></p>` +
    '<p>It only works for you, so don’t share it.</p>',
}
