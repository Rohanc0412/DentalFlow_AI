import { describe, expect, it } from 'vitest'
import {
  clinicDate,
  clinicDayRange,
  clinicTimeCandidates,
  formatClinicTime,
} from '../../shared/clinic-time'

const timezone = 'America/New_York'

describe('clinic-local scheduling time', () => {
  it('uses clinic-local dates rather than UTC or the browser timezone', () => {
    expect(clinicDate('2030-03-15T02:00:00Z', timezone)).toBe('2030-03-14')
    expect(formatClinicTime('2030-03-15T13:00:00Z', timezone, false)).toBe('9:00 AM EDT')
  })

  it('rejects a skipped spring wall time', () => {
    expect(clinicTimeCandidates('2030-03-10T02:30', timezone)).toEqual([])
  })

  it('returns both instants for a repeated fall wall time and labels them distinctly', () => {
    const candidates = clinicTimeCandidates('2030-11-03T01:30', timezone)
    expect(candidates).toEqual(['2030-11-03T05:30:00.000Z', '2030-11-03T06:30:00.000Z'])
    expect(candidates.map((instant) => formatClinicTime(instant, timezone, false))).toEqual([
      '1:30 AM EDT',
      '1:30 AM EST',
    ])
  })

  it('uses local day boundaries across a 23-hour day', () => {
    expect(clinicDayRange('2030-03-10', 1, timezone)).toEqual({
      start: '2030-03-10T05:00:00.000Z',
      end: '2030-03-11T04:00:00.000Z',
    })
  })

  it('uses local day boundaries across a 25-hour day', () => {
    expect(clinicDayRange('2030-11-03', 1, timezone)).toEqual({
      start: '2030-11-03T04:00:00.000Z',
      end: '2030-11-04T05:00:00.000Z',
    })
  })

  it('sets weekly filter boundaries in the clinic timezone', () => {
    expect(clinicDayRange('2030-03-09', 7, timezone)).toEqual({
      start: '2030-03-09T05:00:00.000Z',
      end: '2030-03-16T04:00:00.000Z',
    })
  })
})
