import { addMonths, format, parseISO } from 'date-fns'
import type { Pool, PoolClient } from 'pg'
import { formatReportMonth, getDefaultReportMonth } from '@/lib/utils'

type Queryable = Pool | PoolClient

export type ImportedSalesMonth = {
  report_month: string
  row_count: number
  total_sales: number
}

export type SalesImportCoverage = {
  last_report_month: string | null
  last_period_label: string | null
  imported_months: ImportedSalesMonth[]
  suggested_report_month: string
}

/** Next calendar month after a YYYY-MM value. */
export function nextReportMonth(monthValue: string): string {
  return format(addMonths(parseISO(`${monthValue}-01`), 1), 'yyyy-MM')
}

/**
 * Month to offer for a new import: the month after the last one already on file, but never
 * later than the previous calendar month (the current month is not finished).
 */
export function suggestedReportMonth(
  lastReportMonth: string | null,
  today: Date = new Date()
): string {
  const fallback = getDefaultReportMonth(today)
  if (!lastReportMonth) return fallback
  const next = nextReportMonth(lastReportMonth)
  return next > fallback ? fallback : next
}

export function alreadyImportedMonthMessage(params: {
  chainName: string
  reportMonth: string
  outletLabel?: string | null
  rowCount: number
}): string {
  const period = formatReportMonth(params.reportMonth)
  const who = params.outletLabel?.trim() || params.chainName.trim() || 'this supermarket'
  const rows = params.rowCount === 1 ? '1 sale' : `${params.rowCount} sales`
  return `${who} already has ${rows} for ${period}. Delete that import from Sales Import History before uploading this month again.`
}

export async function getSalesImportCoverage(
  db: Queryable,
  params: { chainName: string; supermarketId?: string | null }
): Promise<SalesImportCoverage> {
  const chain = params.chainName.trim()
  const supermarketId = params.supermarketId?.trim() || null
  if (!chain && !supermarketId) {
    return {
      last_report_month: null,
      last_period_label: null,
      imported_months: [],
      suggested_report_month: getDefaultReportMonth(),
    }
  }

  const { rows } = await db.query(
    `
    select
      to_char(s.week_start, 'YYYY-MM') as report_month,
      count(*)::int as row_count,
      coalesce(sum(s.total_sales), 0)::float as total_sales
    from public.sales s
    join public.supermarkets sm on sm.id = s.supermarket_id
    where s.deleted_at is null
      and ($1::text is null or lower(trim(sm.name)) = lower(trim($1)))
      and ($2::uuid is null or s.supermarket_id = $2::uuid)
    group by to_char(s.week_start, 'YYYY-MM')
    order by report_month desc
    `,
    [chain || null, supermarketId]
  )

  const imported_months: ImportedSalesMonth[] = rows.map((r) => ({
    report_month: String(r.report_month),
    row_count: Number(r.row_count),
    total_sales: Number(r.total_sales),
  }))
  const last = imported_months[0]?.report_month ?? null
  return {
    last_report_month: last,
    last_period_label: last ? formatReportMonth(last) : null,
    imported_months,
    suggested_report_month: suggestedReportMonth(last),
  }
}

export type ExistingSalesConflict = {
  supermarket_id: string
  chain_name: string
  branch: string | null
  row_count: number
}

/** Sales already stored for these outlets in this report month (week_start is the month start). */
export async function findExistingSalesForPeriod(
  db: Queryable,
  supermarketIds: string[],
  weekStart: string
): Promise<ExistingSalesConflict[]> {
  if (!supermarketIds.length) return []
  const { rows } = await db.query(
    `
    select
      s.supermarket_id,
      sm.name as chain_name,
      sm.branch,
      count(*)::int as row_count
    from public.sales s
    join public.supermarkets sm on sm.id = s.supermarket_id
    where s.deleted_at is null
      and date_trunc('month', s.week_start) = date_trunc('month', $1::date)
      and s.supermarket_id = any($2::uuid[])
    group by s.supermarket_id, sm.name, sm.branch
    order by sm.name, sm.branch
    `,
    [weekStart, supermarketIds]
  )
  return rows.map((r) => ({
    supermarket_id: String(r.supermarket_id),
    chain_name: String(r.chain_name),
    branch: r.branch == null ? null : String(r.branch),
    row_count: Number(r.row_count),
  }))
}

export function conflictOutletLabel(conflict: ExistingSalesConflict): string {
  return conflict.branch ? `${conflict.chain_name} ${conflict.branch}` : conflict.chain_name
}

/** Transaction-scoped locks so two imports of the same outlet+month cannot both pass the check. */
export async function lockSalesImportPeriod(
  client: PoolClient,
  supermarketIds: string[],
  weekStart: string
): Promise<void> {
  const keys = [...new Set(supermarketIds)]
    .map((id) => `sales-outlet-month:${id}:${weekStart}`)
    .sort()
  for (const key of keys) {
    await client.query(`select pg_advisory_xact_lock(hashtext($1))`, [key])
  }
}
