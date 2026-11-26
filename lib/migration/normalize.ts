export type MomoNetwork = 'MTN' | 'Vodafone' | 'AirtelTigo'

const VALID: MomoNetwork[] = ['MTN', 'Vodafone', 'AirtelTigo']

/** Map spreadsheet variants to the vendors.momo_network check constraint values. */
export function normalizeMomoNetwork(raw: unknown): MomoNetwork {
  const v = String(raw ?? '').trim()
  if (!v) return 'MTN'
  if (VALID.includes(v as MomoNetwork)) return v as MomoNetwork

  const lower = v.toLowerCase().replace(/[\s_-]+/g, '')
  if (lower.includes('mtn')) return 'MTN'
  if (lower.includes('vodafone') || lower.includes('telecel') || lower.includes('voda')) return 'Vodafone'
  if (lower.includes('airtel') || lower.includes('tigo') || lower === 'at') return 'AirtelTigo'

  return 'MTN'
}

export function momoNetworkWasNormalized(raw: unknown): boolean {
  const original = String(raw ?? '').trim()
  if (!original) return false
  if (VALID.includes(original as MomoNetwork)) return false
  return normalizeMomoNetwork(raw) !== original
}

/** vendors.status check constraint values. */
export const VENDOR_STATUSES = ['pending_verification', 'active', 'suspended'] as const
export type VendorStatus = (typeof VENDOR_STATUSES)[number]

/** payouts.status check constraint values. */
export const PAYOUT_STATUSES = ['pending', 'processing', 'completed', 'failed'] as const
export type PayoutStatus = (typeof PAYOUT_STATUSES)[number]

/** Returns the canonical (lower-case) vendor status, or null if blank/unrecognised. */
export function parseVendorStatus(raw: unknown): VendorStatus | null {
  const v = String(raw ?? '').trim().toLowerCase().replace(/[\s-]+/g, '_')
  return (VENDOR_STATUSES as readonly string[]).includes(v) ? (v as VendorStatus) : null
}

/** Returns the canonical (lower-case) payout status, or null if blank/unrecognised. */
export function parsePayoutStatus(raw: unknown): PayoutStatus | null {
  const v = String(raw ?? '').trim().toLowerCase()
  return (PAYOUT_STATUSES as readonly string[]).includes(v) ? (v as PayoutStatus) : null
}
