import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { test as base, request, type BrowserContextOptions } from '@playwright/test'
import { cleanUp, jpegWithExif, root, startServer } from '../../tests/helpers.mjs'

type State = Exclude<BrowserContextOptions['storageState'], string | undefined>
type Json = Record<string, unknown>

const CODE = 'Confetti 42'
const ORGANIZER = { email: 'organizer@example.test', password: 'not-a-real-password-2' }
export const SIGNED_OUT: State = { cookies: [], origins: [] }
export const PHONE = { width: 390, height: 844 }

const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64')
export const PHOTO = { name: 'photo.png', mimeType: 'image/png', buffer: PNG }
export const PHONE_PHOTO = { name: 'phone.jpg', mimeType: 'image/jpeg', buffer: jpegWithExif }

export interface Party {
  url: string
  code: string
  organizer: typeof ORGANIZER
  /** The browser state of a guest who already entered the code. */
  guest: State
  /** The browser state of a logged-in organizer. */
  backstage: State
  list: (collection: string) => Promise<Json[]>
  addPhoto: (fields: Record<string, string>) => Promise<void>
  addReply: (reply: Json) => Promise<string>
  setAccess: (fields: Json) => Promise<void>
  /** The stored file of a photo, as the organizers download it. */
  photoFile: (photo: Json) => Promise<Buffer>
  /** Merges `patch` into the site config and answers the config as it was, to put back. */
  setConfig: (patch: Json) => Promise<Json>
}

async function createParty(): Promise<Party> {
  if (!existsSync(join(root, 'pb', 'pb_public', 'index.html'))) throw new Error('web/ is not built: run `npm run build` first')
  const { base: url, token } = (await startServer({ env: { PARTY_PASSWORD_LOGIN: '1', ORGANIZER_EMAILS: ORGANIZER.email } })) as { base: string; token: string }
  const api = await request.newContext({ baseURL: url, extraHTTPHeaders: { Authorization: token } })
  const send = async (method: string, path: string, options: { data?: Json; multipart?: Record<string, string | typeof PHOTO> } = {}) => {
    const res = await api.fetch(path, { method, ...options })
    if (!res.ok()) throw new Error(`${method} ${path}: ${res.status()} ${await res.text()}`)
    return (await res.json()) as Json
  }
  const records = (collection: string) => `/api/collections/${collection}/records`
  const list = async (collection: string) => (await send('GET', records(collection))).items as Json[]

  const [site] = await list('site')
  await send('PATCH', `${records('site')}/${String(site.id)}`, {
    data: {
      config: {
        ...(site.config as Json),
        lang: 'en',
        langs: ['en', 'fr'],
        person: { name: 'Mia', pronoun: 'she', birthYear: 1997, age: 30 },
        eventDate: '2027-04-17T18:00:00.000Z',
        timeZone: 'Europe/Paris',
        dateLabel: 'Saturday 17 April 2027',
        venueName: 'The Old Barn',
        address: '1 Main Street',
        city: 'Springfield',
        program: [{ time: '8 pm', label: 'Drinks' }],
        contacts: [{ name: 'Sam', phone: '+33 6 00 00 00 00', note: 'For anything' }],
        quiz: [
          { q: 'Where was Mia born?', answers: ['Paris', 'Lyon'], correct: 1 },
          { q: 'What is her favourite cake?', answers: ['Lemon', 'Chocolate'], correct: 0 },
        ],
      },
    },
  })
  const [access] = await list('access')
  await send('PATCH', `${records('access')}/${String(access.id)}`, { data: { code: CODE, published: true } })
  await send('POST', records('organizers'), { data: { ...ORGANIZER, passwordConfirm: ORGANIZER.password, verified: true, name: 'Olive' } })

  const guest = await request.newContext({ baseURL: url })
  await guest.post('/api/party/access', { data: { code: CODE } })
  const login = await guest.post('/api/collections/organizers/auth-with-password', { data: { identity: ORGANIZER.email, password: ORGANIZER.password } })
  const auth = { name: 'pocketbase_auth', value: JSON.stringify(await login.json()) }

  return {
    url,
    code: CODE,
    organizer: ORGANIZER,
    guest: await guest.storageState(),
    backstage: { cookies: [], origins: [{ origin: url, localStorage: [auth] }] },
    list,
    addPhoto: async (fields) => {
      await send('POST', records('photos'), { multipart: { image: PHOTO, ...fields } })
    },
    addReply: async (reply) => String((await send('POST', '/api/party/rsvp', { data: reply })).token),
    setAccess: async (fields) => {
      await send('PATCH', `${records('access')}/${String(access.id)}`, { data: fields })
    },
    photoFile: async (photo) => {
      const { token: fileToken } = await send('POST', '/api/files/token')
      const res = await api.get(`/api/files/photos/${String(photo.id)}/${String(photo.image)}?token=${String(fileToken)}`)
      if (!res.ok()) throw new Error(`photo file: ${res.status()}`)
      return res.body()
    },
    setConfig: async (patch) => {
      const [current] = await list('site')
      const config = current.config as Json
      await send('PATCH', `${records('site')}/${String(site.id)}`, { data: { config: { ...config, ...patch } } })
      return config
    },
  }
}

/** Every page starts as a guest past the access code; `test.use({ as: ... })` starts signed out or as an organizer. */
export const test = base.extend<{ as: 'guest' | 'organizer' | 'stranger' }, { party: Party }>({
  party: [
    // Playwright reads a fixture's dependencies from this pattern, so it has to be there even when empty.
    async ({}, use) => {
      try {
        await use(await createParty())
      } finally {
        await cleanUp()
      }
    },
    { scope: 'worker', timeout: 60_000 },
  ],
  as: ['guest', { option: true }],
  baseURL: ({ party }, use) => use(party.url),
  storageState: ({ party, as }, use) => use(as === 'guest' ? party.guest : as === 'organizer' ? party.backstage : SIGNED_OUT),
})

export { expect } from '@playwright/test'
