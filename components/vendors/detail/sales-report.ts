import {
  format,
  startOfWeek,
  endOfWeek,
  startOfMonth,
  endOfMonth,
  subDays,
  startOfDay,
} from 'date-fns'
import { getSaleMarkupAmount } from '@/lib/sale-amounts'
import { salesPeriodMonthKey, normalizeSaleMonthPeriod } from '@/lib/utils'

export type DatePresetKey = 'this_week' | 'this_month' | 'last_7' | 'last_30' | 'custom'
export type VendorDetailTab = 'overview' | 'vendor-portal' | 'sales' | 'products' | 'deductions'

export const DATE_PRESETS: { key: DatePresetKey; label: string; getRange: () => { start: string; end: string } }[] = [
  {
    key: 'this_week',
    label: 'This week',
    getRange: () => {
      const start = startOfWeek(new Date(), { weekStartsOn: 1 })
      const end = endOfWeek(new Date(), { weekStartsOn: 1 })
      return { start: format(start, 'yyyy-MM-dd'), end: format(end, 'yyyy-MM-dd') }
    },
  },
  {
    key: 'this_month',
    label: 'This month',
    getRange: () => {
      const start = startOfMonth(new Date())
      const end = endOfMonth(new Date())
      return { start: format(start, 'yyyy-MM-dd'), end: format(end, 'yyyy-MM-dd') }
    },
  },
  {
    key: 'last_7',
    label: 'Last 7 days',
    getRange: () => {
      const end = startOfDay(new Date())
      const start = subDays(end, 6)
      return { start: format(start, 'yyyy-MM-dd'), end: format(end, 'yyyy-MM-dd') }
    },
  },
  {
    key: 'last_30',
    label: 'Last 30 days',
    getRange: () => {
      const end = startOfDay(new Date())
      const start = subDays(end, 29)
      return { start: format(start, 'yyyy-MM-dd'), end: format(end, 'yyyy-MM-dd') }
    },
  },
  { key: 'custom', label: 'Custom', getRange: () => ({ start: '', end: '' }) },
]

export const CHART_COLORS = ['#16a34a', '#2563eb', '#7c3aed', '#ea580c', '#0891b2', '#65a30d', '#d97706', '#dc2626']

export interface VendorSaleRow {
  id: string
  product_id: string
  supermarket_id: string
  qty_sold: number
  unit_price: number
  total_sales: number
  commission_amount: number
  vendor_due: number
  week_start: string
  week_end: string
  product?: {
    id: string
    name: string
    vendor_id: string
    commission_percent?: number
    distrogh_markup?: number
    vendor_price?: number
    selling_price?: number
  }
  supermarket?: { id: string; name: string; location?: string }
}

export type VendorDeductionRow = {
  id: string
  amount: number
  reason: string
  deduction_date: string
}

export type VendorDeactivationRequest = {
  id: string
  vendor_id: string
  reason: string | null
  status: string
  requested_at: string
  admin_notes: string | null
}

export type VendorPayoutRow = {
  id: string
  payout_date?: string | null
  week_start?: string | null
  week_end?: string | null
  amount_due?: number | string | null
  amount_paid?: number | string | null
  status?: string
}

export function filterSalesByDateRange(sales: VendorSaleRow[], start: string, end: string): VendorSaleRow[] {
  if (!start || !end) return sales
  return sales.filter(
    (s) => s.week_start <= end && s.week_end >= start
  )
}

export function aggregateVendorSalesByMonth(sales: VendorSaleRow[]): { week_start: string; week_end: string; total_sales: number; total_commission: number; total_vendor_due: number }[] {
  const map = new Map<string, { total_sales: number; total_commission: number; total_vendor_due: number }>()
  for (const s of sales) {
    const monthKey = s.week_start ? salesPeriodMonthKey(s.week_start) : ''
    if (!monthKey) continue
    const cur = map.get(monthKey) ?? { total_sales: 0, total_commission: 0, total_vendor_due: 0 }
    cur.total_sales += Number(s.total_sales ?? 0)
    cur.total_commission += getSaleMarkupAmount(s)
    cur.total_vendor_due += Number(s.vendor_due ?? 0)
    map.set(monthKey, cur)
  }
  return Array.from(map.entries())
    .map(([monthKey, v]) => {
      const { week_start, week_end } = normalizeSaleMonthPeriod(`${monthKey}-01`)
      return { week_start, week_end, ...v }
    })
    .sort((a, b) => a.week_start.localeCompare(b.week_start))
}

export function aggregateVendorSalesByProduct(sales: VendorSaleRow[]): { product_id: string; product_name: string; total_qty: number; total_sales: number }[] {
  const map = new Map<string, { product_name: string; total_qty: number; total_sales: number }>()
  for (const s of sales) {
    const pid = s.product_id
    const name = s.product?.name ?? 'Unknown'
    const cur = map.get(pid) ?? { product_name: name, total_qty: 0, total_sales: 0 }
    cur.total_qty += s.qty_sold ?? 0
    cur.total_sales += Number(s.total_sales ?? 0)
    map.set(pid, cur)
  }
  return Array.from(map.entries())
    .map(([product_id, v]) => ({ product_id, product_name: v.product_name, total_qty: v.total_qty, total_sales: v.total_sales }))
    .sort((a, b) => b.total_sales - a.total_sales)
}
