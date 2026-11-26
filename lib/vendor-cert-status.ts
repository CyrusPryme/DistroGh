/** How soon a facility certificate counts as "expiring" on the vendor list and integrity scan. */
export const FACILITY_CERT_EXPIRING_DAYS = 30

export type FacilityCertStatus = 'expired' | 'expiring' | 'ok' | 'missing'

function localIsoDate(now: Date): string {
  const y = now.getFullYear()
  const m = String(now.getMonth() + 1).padStart(2, '0')
  const d = String(now.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

function addDaysIso(iso: string, days: number): string {
  const [y, m, d] = iso.split('-').map(Number)
  const date = new Date(y, m - 1, d)
  date.setDate(date.getDate() + days)
  return localIsoDate(date)
}

/**
 * Classifies a vendor facility / FDA certificate expiry for display and alerts.
 * Compares calendar dates as YYYY-MM-DD so a date-only column is not shifted by timezone.
 * A blank or unparseable value is "missing", not "ok".
 */
export function classifyFacilityCert(
  expiry: string | null | undefined,
  now: Date = new Date()
): FacilityCertStatus {
  const raw = String(expiry ?? '').trim().slice(0, 10)
  if (!/^\d{4}-\d{2}-\d{2}$/.test(raw)) return 'missing'
  const today = localIsoDate(now)
  if (raw < today) return 'expired'
  if (raw <= addDaysIso(today, FACILITY_CERT_EXPIRING_DAYS)) return 'expiring'
  return 'ok'
}

export function facilityCertLabel(status: FacilityCertStatus): string {
  switch (status) {
    case 'expired':
      return 'Expired'
    case 'expiring':
      return 'Expiring'
    case 'ok':
      return 'OK'
    case 'missing':
      return 'No date'
  }
}
