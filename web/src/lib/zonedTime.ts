export function validZone(zone: string | undefined): string | undefined {
  if (!zone) return undefined
  try {
    new Intl.DateTimeFormat('en', { timeZone: zone })
    return zone
  } catch {
    return undefined
  }
}

/** Whether two zones are the same, aliases included (Asia/Calcutta and Asia/Kolkata, UTC and Etc/UTC). */
export function sameZone(a: string, b: string): boolean {
  const canonical = (zone: string) => new Intl.DateTimeFormat('en', { timeZone: zone }).resolvedOptions().timeZone
  return canonical(a) === canonical(b)
}

export function deviceZone(): string {
  return Intl.DateTimeFormat().resolvedOptions().timeZone
}

function wallClock(time: number, zone: string): number {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-GB', { timeZone: zone, year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', hourCycle: 'h23' })
      .formatToParts(new Date(time))
      .map((p) => [p.type, Number(p.value)]),
  )
  return Date.UTC(parts.year, parts.month - 1, parts.day, parts.hour, parts.minute)
}

export function toZonedInput(iso: string, zone: string): string {
  const time = iso ? new Date(iso).getTime() : NaN
  if (Number.isNaN(time)) return ''
  return new Date(wallClock(time, zone)).toISOString().slice(0, 16)
}

export function fromZonedInput(local: string, zone: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(local)
  if (!m) return ''
  const wanted = Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]), Number(m[4]), Number(m[5]))
  // The offset depends on the instant itself (summer time), so a second pass corrects a first guess made across a change.
  let time = wanted - (wallClock(wanted, zone) - wanted)
  time = wanted - (wallClock(time, zone) - time)
  return new Date(time).toISOString()
}
