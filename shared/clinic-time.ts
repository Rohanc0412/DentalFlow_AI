export function clinicDate(instant: string | Date, timezone: string): string {
  return clinicLocalTime(instant, timezone).slice(0, 10)
}

export function clinicLocalTime(instant: string | Date, timezone: string): string {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: timezone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(new Date(instant))
  const part = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((entry) => entry.type === type)?.value
  return `${part('year')}-${part('month')}-${part('day')}T${part('hour')}:${part('minute')}`
}

export function offsetClinicDate(date: string, days: number): string {
  const utc = new Date(date + 'T00:00:00Z')
  utc.setUTCDate(utc.getUTCDate() + days)
  return utc.toISOString().slice(0, 10)
}

// Try offsets on both sides of a transition and round-trip candidates through the clinic zone.
// This distinguishes repeated clock times and returns no candidate for skipped clock times.
export function clinicTimeCandidates(localTime: string, timezone: string): string[] {
  const wallTime = Date.parse(localTime + 'Z')
  if (!Number.isFinite(wallTime)) return []
  const offsets = new Set(
    [-24, 0, 24].map((hours) => {
      const sample = wallTime + hours * 3_600_000
      return Date.parse(clinicLocalTime(new Date(sample), timezone) + 'Z') - sample
    }),
  )
  return [...offsets]
    .map((offset) => new Date(wallTime - offset).toISOString())
    .filter((candidate) => clinicLocalTime(candidate, timezone) === localTime)
    .sort()
}

export function clinicDayRange(date: string, days: number, timezone: string) {
  const start = clinicTimeCandidates(date + 'T00:00', timezone)[0]
  const end = clinicTimeCandidates(offsetClinicDate(date, days) + 'T00:00', timezone)[0]
  return start && end ? { start, end } : null
}

export function formatClinicTime(instant: string, timezone: string, showDate = true) {
  return new Intl.DateTimeFormat('en-US', {
    ...(showDate ? { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' } : {}),
    timeZone: timezone,
    hour: 'numeric',
    minute: '2-digit',
    timeZoneName: 'short',
  }).format(new Date(instant))
}
