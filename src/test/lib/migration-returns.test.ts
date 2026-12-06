import { describe, expect, it } from 'vitest'
import {
  onlyChainName,
  resolveSupermarketReference,
  type SupermarketLookup,
} from '@/lib/supermarket-match'
import { normalizeReturnReason } from '@/lib/migration/normalize'
import { pairReturnReversals, type ReturnReversalCandidate } from '@/lib/migration/return-reversals'

const outlets: SupermarketLookup[] = [
  { id: 'p-adenta', name: 'Palace', branch: 'ADENTA' },
  { id: 'p-atomic', name: 'Palace', branch: 'ATOMIC' },
  { id: 'p-labone', name: 'Palace', branch: 'LABONE' },
  { id: 'p-spintex', name: 'Palace', branch: 'SPINTEX' },
  { id: 'p-tema', name: 'Palace', branch: 'TEMA' },
  { id: 'm-main', name: 'Melcom', branch: 'Main' },
  { id: 'm-east', name: 'Melcom', branch: 'East' },
  { id: 'a-only', name: 'Accra Mall Shop', branch: null },
]

describe('resolveSupermarketReference', () => {
  it('ignores case, spacing and punctuation in the chain and branch', () => {
    const r = resolveSupermarketReference('palace', 'spin-tex', outlets)
    expect(r.supermarket?.id).toBe('p-spintex')
    expect(resolveSupermarketReference('  PALACE ', ' Labone', outlets).supermarket?.id).toBe('p-labone')
  })

  it('defaults a blank Palace branch to the Spintex warehouse', () => {
    const r = resolveSupermarketReference('PALACE', '', outlets)
    expect(r.supermarket?.id).toBe('p-spintex')
    expect(r.supermarket && 'how' in r && r.how).toBe('central_default')
  })

  it('resolves a blank branch to the only outlet of a single-outlet chain', () => {
    const r = resolveSupermarketReference('accra mall shop', '', outlets)
    expect(r.supermarket?.id).toBe('a-only')
  })

  it('asks for a branch when a non-Palace chain has several and none is the warehouse', () => {
    const r = resolveSupermarketReference('Melcom', '', outlets)
    expect(r.supermarket).toBeNull()
    if (r.supermarket === null) {
      expect(r.reason).toBe('branch_required')
      expect(r.candidates).toEqual(['Main', 'East'])
    }
  })

  it('reports an unknown chain and an unknown branch separately', () => {
    const chain = resolveSupermarketReference('Shoprite', '', outlets)
    expect(chain.supermarket === null && chain.reason).toBe('chain_not_found')
    const branch = resolveSupermarketReference('Palace', 'Kumasi', outlets)
    expect(branch.supermarket === null && branch.reason).toBe('branch_not_found')
  })
})

describe('onlyChainName', () => {
  it('returns the chain when the system has exactly one, ignoring case', () => {
    expect(
      onlyChainName([
        { id: '1', name: 'Palace', branch: 'A' },
        { id: '2', name: 'PALACE', branch: 'B' },
      ])
    ).toBe('PALACE')
  })

  it('returns null when several chains exist or none do', () => {
    expect(onlyChainName(outlets)).toBeNull()
    expect(onlyChainName([])).toBeNull()
  })
})

describe('normalizeReturnReason', () => {
  it('accepts the allowed reasons in any case', () => {
    expect(normalizeReturnReason('Expired')).toEqual({ reason: 'expired', exact: true, original: 'Expired' })
    expect(normalizeReturnReason('DEFECTIVE PRODUCT').reason).toBe('defective_product')
    expect(normalizeReturnReason('defective-packaging').reason).toBe('defective_packaging')
  })

  it('maps expiry wording to expired', () => {
    expect(normalizeReturnReason('expiry').reason).toBe('expired')
  })

  it('files anything unrecognised as other and keeps the original wording', () => {
    const r = normalizeReturnReason('Customer complaint')
    expect(r.reason).toBe('other')
    expect(r.exact).toBe(false)
    expect(r.original).toBe('Customer complaint')
  })

  it('treats a blank reason as other without flagging it', () => {
    expect(normalizeReturnReason('')).toMatchObject({ reason: 'other', exact: true })
    expect(normalizeReturnReason(undefined)).toMatchObject({ reason: 'other', exact: true })
  })
})

describe('pairReturnReversals', () => {
  const row = (id: string, q: number, date: string, product = 'p1', reason = 'expired'): ReturnReversalCandidate => ({
    id,
    productKey: product,
    reason,
    quantity: q,
    date,
  })

  it('pairs a negative row with the earlier return it cancels', () => {
    const { reversalToOriginal, originalToReversal } = pairReturnReversals([
      row('orig', 5, '2026-01-10'),
      row('rev', -5, '2026-02-01'),
      row('fixed', 3, '2026-02-01'),
    ])
    expect(reversalToOriginal.get('rev')).toBe('orig')
    expect(originalToReversal.get('orig')).toBe('rev')
    expect(reversalToOriginal.size).toBe(1)
  })

  it('does not cancel a same-day positive row (that is the re-entered correction)', () => {
    const { reversalToOriginal } = pairReturnReversals([row('same', 5, '2026-02-01'), row('rev', -5, '2026-02-01')])
    expect(reversalToOriginal.size).toBe(0)
  })

  it('needs the same product, reason and quantity', () => {
    const { reversalToOriginal } = pairReturnReversals([
      row('a', 5, '2026-01-01', 'p1'),
      row('b', 5, '2026-01-01', 'p2', 'expired'),
      row('c', 5, '2026-01-01', 'p1', 'other'),
      row('d', 4, '2026-01-01', 'p1'),
      row('rev', -5, '2026-02-01', 'p1'),
    ])
    expect(reversalToOriginal.get('rev')).toBe('a')
  })

  it('uses each original once, picking the closest earlier one', () => {
    const { reversalToOriginal } = pairReturnReversals([
      row('old', 5, '2026-01-01'),
      row('new', 5, '2026-01-20'),
      row('rev1', -5, '2026-02-01'),
      row('rev2', -5, '2026-02-02'),
    ])
    expect(reversalToOriginal.get('rev1')).toBe('new')
    expect(reversalToOriginal.get('rev2')).toBe('old')
  })

  it('leaves an unmatched negative row unpaired', () => {
    const { reversalToOriginal } = pairReturnReversals([row('rev', -5, '2026-02-01')])
    expect(reversalToOriginal.has('rev')).toBe(false)
  })
})
