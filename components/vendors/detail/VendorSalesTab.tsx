'use client'

import { useMemo } from 'react'
import {
  Area,
  AreaChart,
  CartesianGrid,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { TrendingUp } from 'lucide-react'
import { formatDate, formatGHS, formatGHSChartAxis, formatSalesPeriod } from '@/lib/utils'
import { getSaleMarkupAmount } from '@/lib/sale-amounts'
import { VendorReportPeriodControls } from './VendorReportPeriodControls'
import {
  aggregateVendorSalesByMonth,
  filterSalesByDateRange,
  type DatePresetKey,
  type VendorSaleRow,
} from './sales-report'

export function VendorSalesTab({
  vendorName,
  allSales,
  rangeStart,
  rangeEnd,
  datePreset,
  onDatePreset,
  customStart,
  customEnd,
  onCustomStart,
  onCustomEnd,
  onPrint,
}: {
  vendorName: string
  allSales: VendorSaleRow[]
  rangeStart: string
  rangeEnd: string
  datePreset: DatePresetKey
  onDatePreset: (key: DatePresetKey) => void
  customStart: string
  customEnd: string
  onCustomStart: (value: string) => void
  onCustomEnd: (value: string) => void
  onPrint: () => void
}) {
  // A vendor can have thousands of sales rows; only recompute when the data or period changes,
  // not on every keystroke in the custom date inputs of the parent page.
  const { weeklyAgg, totalSalesInRange, totalMarkupInRange, totalVendorDueInRange, weeklyChartData } = useMemo(() => {
    const filteredSales = rangeStart && rangeEnd ? filterSalesByDateRange(allSales, rangeStart, rangeEnd) : allSales
    const agg = aggregateVendorSalesByMonth(filteredSales)
    return {
      weeklyAgg: agg,
      totalSalesInRange: filteredSales.reduce((s, r) => s + Number(r.total_sales ?? 0), 0),
      totalMarkupInRange: filteredSales.reduce((s, r) => s + getSaleMarkupAmount(r), 0),
      totalVendorDueInRange: filteredSales.reduce((s, r) => s + Number(r.vendor_due ?? 0), 0),
      weeklyChartData: agg.map((w) => ({
        week: formatSalesPeriod(w.week_start, w.week_end),
        'Total Sales': Number(w.total_sales),
        Markup: Number(w.total_commission),
        'Vendor Due': Number(w.total_vendor_due),
      })),
    }
  }, [allSales, rangeStart, rangeEnd])
  const rangeLabel = rangeStart && rangeEnd ? `${formatDate(rangeStart)} – ${formatDate(rangeEnd)}` : 'All time'

  return (
    <div className="space-y-6">
      <VendorReportPeriodControls
        datePreset={datePreset}
        onDatePreset={onDatePreset}
        customStart={customStart}
        customEnd={customEnd}
        onCustomStart={onCustomStart}
        onCustomEnd={onCustomEnd}
        onPrint={onPrint}
      />
      <div className="data-card">
        <h3 className="font-display font-semibold text-slate-900 mb-2 flex items-center gap-2">
          <TrendingUp className="w-5 h-5 text-emerald-600" />
          Sales report — {vendorName}
        </h3>
        <p className="text-slate-500 text-sm mb-4">{rangeLabel}</p>
        <div className="flex flex-wrap gap-4 mb-6">
          <div>
            <p className="text-xs text-slate-500">Total sales</p>
            <p className="text-lg font-bold text-slate-800">{formatGHS(totalSalesInRange)}</p>
          </div>
          <div>
            <p className="text-xs text-slate-500">Markup</p>
            <p className="text-lg font-bold text-violet-600">{formatGHS(totalMarkupInRange)}</p>
          </div>
          <div>
            <p className="text-xs text-slate-500">Vendor due</p>
            <p className="text-lg font-bold text-emerald-600">{formatGHS(totalVendorDueInRange)}</p>
          </div>
        </div>
        {weeklyAgg.length === 0 ? (
          <p className="text-slate-500 text-sm py-6">No sales in this period.</p>
        ) : (
          <>
            <div className="overflow-x-auto mb-6">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Week</th>
                    <th className="text-right">Total sales</th>
                    <th className="text-right">Markup</th>
                    <th className="text-right">Vendor due</th>
                  </tr>
                </thead>
                <tbody>
                  {weeklyAgg.map((w) => (
                    <tr key={w.week_start}>
                      <td className="font-medium">{formatSalesPeriod(w.week_start, w.week_end)}</td>
                      <td className="text-right font-mono">{formatGHS(Number(w.total_sales))}</td>
                      <td className="text-right font-mono text-violet-600">{formatGHS(Number(w.total_commission))}</td>
                      <td className="text-right font-mono text-emerald-600">{formatGHS(Number(w.total_vendor_due))}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="h-64 print-hide-chart">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={weeklyChartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                  <XAxis dataKey="week" tick={{ fontSize: 11, fill: '#94a3b8' }} />
                  <YAxis tick={{ fontSize: 11, fill: '#94a3b8' }} tickFormatter={formatGHSChartAxis} />
                  <Tooltip formatter={(v: number) => [formatGHS(v), '']} />
                  <Area type="monotone" dataKey="Total Sales" stroke="#2563eb" fill="#2563eb" fillOpacity={0.2} strokeWidth={2} />
                  <Area type="monotone" dataKey="Vendor Due" stroke="#16a34a" fill="#16a34a" fillOpacity={0.2} strokeWidth={2} />
                  <Line type="monotone" dataKey="Markup" stroke="#7c3aed" strokeWidth={1.5} dot={false} strokeDasharray="4 4" />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </>
        )}
      </div>
    </div>
  )
}
