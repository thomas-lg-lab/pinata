import { describe, expect, it } from 'vitest'
import { autoValue, infoForGuests, missingInfo, whenEmpty } from '../infoFields'
import type { SiteConfig } from '../types'

const base = {
  eventDate: '', dateLabel: '', startLabel: '', endLabel: '', venueName: '', address: '', city: '',
  mapsUrl: '', wazeUrl: '', dressCode: '', dressCodeText: '', rsvpDeadline: '', signature: '',
}
const at = (local: string) => new Date(local).toISOString()
const example = (field: string) => `[${field}]`

describe('whenEmpty', () => {
  it('works the date and time out from the exact date, and shows an example without it', () => {
    expect(whenEmpty({ ...base, eventDate: at('2027-04-17T19:00') }, 'dateLabel')).toBe('auto')
    expect(whenEmpty(base, 'startLabel')).toBe('example')
  })

  it('shows the place example only while the whole place is empty', () => {
    expect(whenEmpty(base, 'venueName')).toBe('example')
    expect(whenEmpty({ ...base, city: 'Bordeaux' }, 'venueName')).toBe('hidden')
  })

  it('builds map links once there is an address or a city', () => {
    expect(whenEmpty({ ...base, venueName: 'Chez Mia' }, 'mapsUrl')).toBe('hidden')
    expect(whenEmpty({ ...base, city: 'Bordeaux' }, 'wazeUrl')).toBe('auto')
  })

  it('hides the deadline and the signature', () => {
    expect(whenEmpty(base, 'rsvpDeadline')).toBe('hidden')
    expect(whenEmpty(base, 'signature')).toBe('hidden')
  })
})

describe('autoValue', () => {
  const c = { ...base, eventDate: at('2027-04-17T19:30'), venueName: 'La Guinguette', address: '12 quai des Pêcheurs', city: 'Bordeaux' }

  it('writes the date and the time the way each language reads them', () => {
    expect(autoValue(c, 'dateLabel', 'fr')).toBe('Samedi 17 avril')
    expect(autoValue(c, 'startLabel', 'fr')).toBe('19\u00a0h\u00a030')
    expect(autoValue(c, 'dateLabel', 'en')).toBe('Saturday 17 April')
    expect(autoValue(c, 'startLabel', 'en')).toBe('7:30 pm')
    expect(autoValue({ ...c, eventDate: at('2027-04-17T12:00') }, 'startLabel', 'en')).toBe('12 pm')
    expect(autoValue({ ...c, eventDate: at('2027-04-17T19:00') }, 'startLabel', 'fr')).toBe('19\u00a0h')
  })

  it('reads the date and the time in the zone the party was set in, wherever the guest is', () => {
    const paris = { ...c, eventDate: '2027-04-17T17:30:00.000Z', timeZone: 'Europe/Paris' }
    expect(autoValue(paris, 'startLabel', 'fr')).toBe('19\u00a0h\u00a030')
    expect(autoValue({ ...paris, timeZone: 'America/Toronto' }, 'startLabel', 'fr')).toBe('13\u00a0h\u00a030')
    const late = { ...c, eventDate: '2027-04-17T16:00:00.000Z', timeZone: 'Asia/Tokyo' }
    expect(autoValue(late, 'dateLabel', 'en')).toBe('Sunday 18 April')
    expect(autoValue(late, 'startLabel', 'en')).toBe('1 am')
  })

  it('searches the whole place in the map links', () => {
    expect(autoValue(c, 'mapsUrl', 'fr')).toBe('https://www.google.com/maps/search/?api=1&query=La%20Guinguette%2C%2012%20quai%20des%20P%C3%AAcheurs%2C%20Bordeaux')
    expect(autoValue(c, 'wazeUrl', 'fr')).toContain('https://waze.com/ul?q=La%20Guinguette')
  })
})

describe('infoForGuests', () => {
  it('keeps what the organizers typed and fills or clears the rest', () => {
    const c = { ...base, eventDate: at('2027-04-17T19:00'), dateLabel: 'Le 17', city: 'Bordeaux' } as SiteConfig
    const out = infoForGuests(c, 'fr', example)
    expect(out.dateLabel).toBe('Le 17')
    expect(out.startLabel).toBe('19\u00a0h')
    expect(out.venueName).toBe('')
    expect(out.signature).toBe('')
    expect(out.mapsUrl).toContain('Bordeaux')
  })

  it('lists what still shows an example', () => {
    expect(missingInfo(base)).toEqual(['dateLabel', 'startLabel', 'venueName', 'address', 'city'])
    expect(missingInfo({ ...base, eventDate: at('2027-04-17T19:00'), address: 'x' })).toEqual([])
  })
})
