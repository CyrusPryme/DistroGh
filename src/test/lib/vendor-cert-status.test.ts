import { describe, expect, it } from 'vitest'
import { classifyFacilityCert, facilityCertLabel } from '@/lib/vendor-cert-status'

const today = new Date(2026, 10, 26) // 26 Nov 2026, local

describe('classifyFacilityCert', () => {
  it('treats a past date as expired', () => {
    expect(classifyFacilityCert('2026-09-01', today)).toBe('expired')
  })

  it('treats today as still valid, not expired', () => {
    expect(classifyFacilityCert('2026-11-26', today)).toBe('expiring')
  })

  it('treats a date within 30 days as expiring', () => {
    expect(classifyFacilityCert('2026-12-26', today)).toBe('expiring')
  })

  it('treats a date after 30 days as ok', () => {
    expect(classifyFacilityCert('2026-12-27', today)).toBe('ok')
  })

  it('treats a blank or garbage value as missing', () => {
    expect(classifyFacilityCert(null, today)).toBe('missing')
    expect(classifyFacilityCert('', today)).toBe('missing')
    expect(classifyFacilityCert('not-a-date', today)).toBe('missing')
  })

  it('labels each status for the vendor list badge', () => {
    expect(facilityCertLabel('expired')).toBe('Expired')
    expect(facilityCertLabel('expiring')).toBe('Expiring')
    expect(facilityCertLabel('ok')).toBe('OK')
    expect(facilityCertLabel('missing')).toBe('No date')
  })
})
