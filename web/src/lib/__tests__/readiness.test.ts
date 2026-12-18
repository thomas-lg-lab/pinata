import { ClientResponseError } from 'pocketbase'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const server = vi.hoisted(() => ({ rsvps: 0, failing: '', accessStatus: 0, published: true, signedIn: true }))

vi.mock('../pb', () => ({
  isOrganizer: () => server.signedIn,
  fileUrl: () => '',
  pb: {
    collection: (name: string) => ({
      getList: async () => {
        if (server.failing === name) throw new ClientResponseError({ status: 500 })
        return { totalItems: name === 'rsvps' ? server.rsvps : 0 }
      },
      getFirstListItem: async () => {
        if (server.accessStatus) throw new ClientResponseError({ status: server.accessStatus })
        return { id: 'a1', code: ' Confetti 42 ', published: server.published }
      },
    }),
  },
}))
// The real one reaches the router, which needs a browser.
vi.mock('../../i18n/index.svelte', () => ({ a: (key: string) => key, guestLang: () => 'en', defaultLang: () => 'en', uiLang: () => 'en' }))
vi.mock('../site.svelte', () => ({
  siteImage: () => '',
  config: () => ({ person: { name: 'Mia', age: 30 }, lang: 'en', langs: ['en'], games: {}, pages: {}, quiz: [], layout: {}, infoItems: [], program: [], contacts: [], texts: {}, tr: {}, rsvp: { form: null } }),
}))

const { loadChecks } = await import('../readiness')
const ok = async (id: string) => (await loadChecks()).find((x) => x.id === id)?.ok

describe('loadChecks', () => {
  beforeEach(() => Object.assign(server, { rsvps: 0, failing: '', accessStatus: 0, published: true, signedIn: true }))

  it('refuses to check once the session has expired, when the server answers empty lists', async () => {
    server.signedIn = false
    await expect(loadChecks()).rejects.toThrow()
  })

  it('passes the test-data check only when the replies were really counted', async () => {
    expect(await ok('testData')).toBe(true)
    server.rsvps = 2
    expect(await ok('testData')).toBe(false)
    server.failing = 'rsvps'
    await expect(loadChecks()).rejects.toThrow()
  })

  it('reports a missing code, but not one it could not read', async () => {
    expect(await ok('access')).toBe(true)
    server.accessStatus = 404
    expect(await ok('access')).toBe(false)
    server.accessStatus = 500
    await expect(loadChecks()).rejects.toThrow()
  })

  it('reports a site closed to guests, and one whose access settings are missing, as closed', async () => {
    expect(await ok('published')).toBe(true)
    server.published = false
    expect(await ok('published')).toBe(false)
    server.published = true
    server.accessStatus = 404
    expect(await ok('published')).toBe(false)
  })
})
