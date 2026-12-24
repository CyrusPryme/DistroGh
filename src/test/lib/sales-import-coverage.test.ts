import { describe, expect, it } from 'vitest'
import {
  alreadyImportedMonthMessage,
  conflictOutletLabel,
  nextReportMonth,
  suggestedReportMonth,
} from '@/lib/sales-import-coverage'

describe('nextReportMonth', () => {
  it('rolls December into the next year', () => {
    expect(nextReportMonth('2026-12')).toBe('2027-01')
  })

  it('advances a mid-year month', () => {
    expect(nextReportMonth('2026-10')).toBe('2026-11')
  })
})

describe('suggestedReportMonth', () => {
  const today = new Date(2026, 11, 24) // 24 Dec 2026 → default import month is November

  it('uses the previous calendar month when nothing has been imported', () => {
    expect(suggestedReportMonth(null, today)).toBe('2026-11')
  })

  it('offers the month after the last imported month', () => {
    expect(suggestedReportMonth('2026-10', today)).toBe('2026-11')
  })

  it('does not jump past the previous calendar month', () => {
    expect(suggestedReportMonth('2026-11', today)).toBe('2026-11')
  })
})

describe('alreadyImportedMonthMessage', () => {
  it('names the supermarket, month, and that the old batch must be deleted first', () => {
    const msg = alreadyImportedMonthMessage({
      chainName: 'Palace',
      reportMonth: '2026-11',
      rowCount: 42,
    })
    expect(msg).toContain('Palace')
    expect(msg).toContain('November 2026')
    expect(msg).toContain('42 sales')
    expect(msg).toContain('Sales Import History')
  })

  it('uses the outlet label when one is given', () => {
    const msg = alreadyImportedMonthMessage({
      chainName: 'Melcom',
      reportMonth: '2026-11',
      outletLabel: 'Melcom — East',
      rowCount: 1,
    })
    expect(msg).toContain('Melcom — East')
    expect(msg).toContain('1 sale')
  })
})

describe('conflictOutletLabel', () => {
  it('includes the branch when present', () => {
    expect(
      conflictOutletLabel({
        supermarket_id: '1',
        chain_name: 'Palace',
        branch: 'SPINTEX',
        row_count: 3,
      })
    ).toBe('Palace SPINTEX')
  })
})
