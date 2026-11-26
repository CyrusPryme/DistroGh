import { describe, expect, it } from 'vitest'
import { validateRow } from '@/lib/migration/validate'
import { parsePayoutStatus, parseVendorStatus } from '@/lib/migration/normalize'
import { prefetchProvenance, provenanceCacheKey } from '@/lib/migration/provenance'

// Template columns must agree with what the importer accepts: a value the template's own dropdown
// or the importer's database constraints would reject has to fail validation (Corrections stage),
// not fail the insert and roll back an entire 250-row import chunk.

describe('status helpers match the database check constraints', () => {
  it('vendor status', () => {
    expect(parseVendorStatus('Active')).toBe('active')
    expect(parseVendorStatus('pending verification')).toBe('pending_verification')
    expect(parseVendorStatus('suspended')).toBe('suspended')
    expect(parseVendorStatus('banned')).toBeNull()
    expect(parseVendorStatus('')).toBeNull()
  })

  it('payout status', () => {
    expect(parsePayoutStatus('Completed')).toBe('completed')
    expect(parsePayoutStatus('processing')).toBe('processing')
    expect(parsePayoutStatus('paid')).toBeNull()
  })
})

describe('validateRow — vendors.status', () => {
  const base = { name: 'Acme', momo_number: '0244123456', momo_network: 'MTN' }

  it('accepts a valid status and normalizes its case', () => {
    const { errors, normalized } = validateRow('vendors', { ...base, status: 'Suspended' })
    expect(errors).toEqual([])
    expect(normalized.status).toBe('suspended')
  })

  it('rejects an unknown status instead of failing the insert later', () => {
    const { errors } = validateRow('vendors', { ...base, status: 'inactive' })
    expect(errors.some((e) => e.code === 'INVALID_STATUS')).toBe(true)
  })

  it('blank status is fine (defaults to active at creation)', () => {
    expect(validateRow('vendors', base).errors).toEqual([])
  })
})

describe('validateRow — payouts', () => {
  const base = { vendor_name: 'Acme', amount_paid: 100, payout_date: '2024-02-05' }

  it('rejects an unknown status', () => {
    const { errors } = validateRow('payouts', { ...base, status: 'paid' })
    expect(errors.some((e) => e.code === 'INVALID_STATUS')).toBe(true)
  })

  it('warns when a completed payout paid less than was due', () => {
    const { errors, warnings } = validateRow('payouts', { ...base, amount_due: 150, status: 'completed' })
    expect(errors).toEqual([])
    expect(warnings.some((w) => w.code === 'PAYOUT_COMPLETED_UNDERPAID')).toBe(true)
  })

  it('treats a blank status as completed for the underpaid warning', () => {
    const { warnings } = validateRow('payouts', { ...base, amount_due: 150 })
    expect(warnings.some((w) => w.code === 'PAYOUT_COMPLETED_UNDERPAID')).toBe(true)
  })

  it('does not warn for a pending partial payout or a fully paid completed one', () => {
    expect(
      validateRow('payouts', { ...base, amount_due: 150, status: 'pending' }).warnings.some(
        (w) => w.code === 'PAYOUT_COMPLETED_UNDERPAID'
      )
    ).toBe(false)
    expect(validateRow('payouts', { ...base, amount_due: 100 }).warnings).toEqual([])
  })
})

describe('validateRow — service_charges', () => {
  it('accepts day-first dates and a valid years_paid', () => {
    const { errors } = validateRow('service_charges', {
      vendor_name: 'Acme',
      paid_at: '15/01/2024',
      expires_at: '15/01/2025',
      years_paid: 1,
    })
    expect(errors).toEqual([])
  })

  it('rejects a date that cannot be parsed', () => {
    const { errors } = validateRow('service_charges', { vendor_name: 'Acme', paid_at: 'last year' })
    expect(errors.some((e) => e.code === 'INVALID_DATE')).toBe(true)
  })

  it.each([0, 21, 1.5, 'abc'])('rejects years_paid = %s (database allows whole numbers 1-20)', (years) => {
    const { errors } = validateRow('service_charges', { vendor_name: 'Acme', expires_at: '2025-01-01', years_paid: years })
    expect(errors.some((e) => e.code === 'INVALID_YEARS_PAID')).toBe(true)
  })

  it('warns when the row would change nothing', () => {
    const { warnings } = validateRow('service_charges', { vendor_name: 'Acme' })
    expect(warnings.some((w) => w.code === 'NOTHING_TO_IMPORT')).toBe(true)
  })
})

describe('validateRow — vendor_documents', () => {
  it('rejects an unparseable certificate date', () => {
    const { errors } = validateRow('vendor_documents', {
      vendor_name: 'Acme',
      fda_certificate_expiry_date: 'soon',
    })
    expect(errors.some((e) => e.code === 'INVALID_DATE')).toBe(true)
  })

  it('accepts a valid expiry date', () => {
    const { errors, warnings } = validateRow('vendor_documents', {
      vendor_name: 'Acme',
      fda_certificate_expiry_date: '2026-12-31',
    })
    expect(errors).toEqual([])
    expect(warnings).toEqual([])
  })

  it('warns when both dates are blank', () => {
    const { warnings } = validateRow('vendor_documents', { vendor_name: 'Acme' })
    expect(warnings.some((w) => w.code === 'NOTHING_TO_IMPORT')).toBe(true)
  })
})

describe('prefetchProvenance', () => {
  it('does no query for an empty chunk', async () => {
    const db = { query: () => Promise.reject(new Error('should not query')) }
    const out = await prefetchProvenance(db as never, 'sales', [])
    expect(out.size).toBe(0)
  })

  it('maps ledger rows back to the same cache keys the writers look up', async () => {
    const db = {
      query: async () => ({
        rows: [
          { source_file_checksum: 'abc', source_sheet: 'Data', source_row_number: 5, production_id: 'p-1' },
          { source_file_checksum: 'abc', source_sheet: 'Data', source_row_number: 6, production_id: null },
        ],
      }),
    }
    const out = await prefetchProvenance(db as never, 'sales', [
      { sourceFileChecksum: 'abc', sourceSheet: 'Data', sourceRowNumber: 5 },
      { sourceFileChecksum: 'abc', sourceSheet: 'Data', sourceRowNumber: 6 },
      { sourceFileChecksum: 'abc', sourceSheet: 'Data', sourceRowNumber: 7 },
    ])
    const key = (n: number) => provenanceCacheKey({ sourceFileChecksum: 'abc', sourceSheet: 'Data', sourceRowNumber: n })
    expect(out.get(key(5))).toBe('p-1')
    expect(out.get(key(6))).toBeNull()
    expect(out.has(key(7))).toBe(false)
  })
})
