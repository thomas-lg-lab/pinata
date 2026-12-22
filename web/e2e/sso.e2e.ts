// The organizers' SSO login in a browser, against an identity provider run by the test, on a site still closed to
// guests as a new install starts, in French: the page leaves for the provider and comes back signed in.
import { expect, test } from '@playwright/test'
import { cleanUp, freePort, startServer } from '../../tests/helpers.mjs'
import { CLIENT, startProvider } from '../../tests/oidc-provider.mjs'

const listed = 'orga@example.test'
const person = (email: string) => ({ sub: `sub-${email}`, email, email_verified: true, name: 'Orga' })

let provider: Awaited<ReturnType<typeof startProvider>>
let url: string

test.beforeAll(async () => {
  provider = startProvider(await freePort())
  const server = (await startServer({
    env: { OIDC_ISSUER: provider.issuer, OIDC_CLIENT_ID: CLIENT.id, OIDC_CLIENT_SECRET: CLIENT.secret, OIDC_DISPLAY_NAME: 'Test SSO', ORGANIZER_EMAILS: listed },
  })) as { base: string }
  url = server.base
})
test.afterAll(async () => {
  await cleanUp()
  await provider?.close()
})

test('signs an organizer in through the provider in the page itself, and leaves no code in the address', async ({ page }) => {
  provider.claims = person(listed)
  let popups = 0
  page.on('popup', () => popups++)
  await page.goto(`${url}/#/backstage`)
  await page.getByRole('button', { name: 'Se connecter avec Test SSO' }).click()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Avant d’envoyer le lien')
  expect(new URL(page.url()).search).toBe('')
  expect(popups).toBe(0)
})

test('says so when the provider signs in someone off the list', async ({ page }) => {
  provider.claims = person('stranger@example.test')
  await page.goto(`${url}/#/backstage`)
  await page.getByRole('button', { name: 'Se connecter avec Test SSO' }).click()
  await expect(page.getByRole('alert')).toHaveText('Ce compte n’est pas organisateur.')
})

test('refuses an answer it did not ask for', async ({ page }) => {
  await page.goto(`${url}/api/oauth2-redirect?code=forged&state=forged`)
  await expect(page.getByRole('alert')).toHaveText('La connexion n’a pas abouti. Réessayez.')
  expect(new URL(page.url()).search).toBe('')
})
