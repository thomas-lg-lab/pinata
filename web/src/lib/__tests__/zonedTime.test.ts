import { describe, expect, it } from 'vitest'
import { fromZonedInput, sameZone, sealed, toZonedInput, validZone, zoneChoices } from '../zonedTime'

describe('zoned date input', () => {
  it('reads the instant in the party\'s zone, whatever the device\'s', () => {
    expect(toZonedInput('2027-04-17T17:30:00.000Z', 'Europe/Paris')).toBe('2027-04-17T19:30')
    expect(toZonedInput('2027-01-16T18:30:00.000Z', 'Europe/Paris')).toBe('2027-01-16T19:30')
    expect(toZonedInput('2027-04-17T17:30:00.000Z', 'America/New_York')).toBe('2027-04-17T13:30')
  })

  it('turns a wall-clock time in a zone back into the instant, summer time or not', () => {
    expect(fromZonedInput('2027-04-17T19:30', 'Europe/Paris')).toBe('2027-04-17T17:30:00.000Z')
    expect(fromZonedInput('2027-01-16T19:30', 'Europe/Paris')).toBe('2027-01-16T18:30:00.000Z')
    expect(fromZonedInput('2027-03-28T12:00', 'Europe/Paris')).toBe('2027-03-28T10:00:00.000Z')
    expect(fromZonedInput('2027-04-17T13:30', 'America/New_York')).toBe('2027-04-17T17:30:00.000Z')
  })

  it('round-trips every hour of a year', () => {
    for (let t = Date.UTC(2027, 0, 1); t < Date.UTC(2028, 0, 1); t += 3600_000) {
      const iso = new Date(t).toISOString()
      const local = toZonedInput(iso, 'Europe/Paris')
      // The hour that the autumn change repeats maps back to its first occurrence.
      expect(toZonedInput(fromZonedInput(local, 'Europe/Paris'), 'Europe/Paris')).toBe(local)
    }
  })

  it('answers empty for no date or a malformed one', () => {
    expect(toZonedInput('', 'Europe/Paris')).toBe('')
    expect(toZonedInput('soon', 'Europe/Paris')).toBe('')
    expect(fromZonedInput('', 'Europe/Paris')).toBe('')
    expect(fromZonedInput('17/04/2027', 'Europe/Paris')).toBe('')
  })

  it('accepts only zones the browser knows', () => {
    expect(validZone('Europe/Paris')).toBe('Europe/Paris')
    expect(validZone('Mars/Olympus')).toBeUndefined()
    expect(validZone('')).toBeUndefined()
  })

  it('treats aliases of a zone as the same zone', () => {
    expect(sameZone('Asia/Calcutta', 'Asia/Kolkata')).toBe(true)
    expect(sameZone('UTC', 'Etc/UTC')).toBe(true)
    expect(sameZone('Europe/Paris', 'Europe/Berlin')).toBe(false)
  })
})

describe('zoneChoices', () => {
  it('offers the stored zone even when the browser lists it under another name', () => {
    expect(zoneChoices('Europe/Paris').filter((zone) => zone === 'Europe/Paris')).toHaveLength(1)
    expect(zoneChoices('UTC')[0]).toBe('UTC')
  })
})

describe('sealed', () => {
  it('holds until midnight in the party\'s zone, wherever it is read from', () => {
    const reveal = fromZonedInput('2027-04-17T00:00', 'Asia/Tokyo')
    expect(reveal).toBe('2027-04-16T15:00:00.000Z')
    expect(sealed(reveal, Date.UTC(2027, 3, 16, 14, 59))).toBe(true)
    expect(sealed(reveal, Date.UTC(2027, 3, 16, 15, 0))).toBe(false)
    expect(sealed('', 0)).toBe(false)
    expect(sealed(undefined, 0)).toBe(false)
  })
})
