export const server = {
  notOrganizer: 'Ce compte n’est pas organisateur.',
  accessRequired: 'Code d’accès requis.',
  wrongCode: 'Ce n’est pas le bon code.',
  siteClosedTitle: 'Ça se prépare…',
  siteClosed: 'Le site n’est pas encore ouvert aux invités. Reviens un peu plus tard.',
  tooManyAttempts: 'Trop d’essais en ce moment. Réessaie dans quelques minutes.',
  codeTooShort: 'Le code doit faire au moins 6 caractères, espaces non comptés.',
  unknownLink: 'Lien inconnu.',
  maybeClosed: 'La réponse « peut-être » n’est plus proposée : choisis oui ou non.',
  photosClosed: 'L’envoi de photos est fermé.',
  invalidConfig: 'Ces réglages sont invalides : rien n’a été enregistré.',
  backstageOutdated: 'Cette page date d’avant une mise à jour du site, les choix proposés n’ont pas été enregistrés. Note tes changements, recharge la page, puis refais-les.',
  siteChanged: 'Un autre organisateur vient de modifier ces réglages, rien n’a été enregistré. Note tes changements, recharge la page pour voir sa version, puis refais-les.',
  /** `name` arrives HTML-escaped. */
  mail: (name: string, link: string) =>
    `<p>Merci ${name} !</p>` +
    `<p>Pour modifier ta réponse plus tard, garde ce lien : <a href="${link}">${link}</a></p>` +
    '<p>Il ne marche que pour toi, ne le partage pas.</p>',
}
