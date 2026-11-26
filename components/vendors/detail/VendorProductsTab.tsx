'use client'

import { useMemo } from 'react'
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts'
import { Package } from 'lucide-react'
import { formatDate, formatGHS } from '@/lib/utils'
import { VendorReportPeriodControls } from './VendorReportPeriodControls'
import {
  aggregateVendorSalesByProduct,
  CHART_COLORS,
  filterSalesByDateRange,
  type DatePresetKey,
  type VendorSaleRow,
} from './sales-report'

export function VendorProductsTab({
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
  const { productAgg, productChartData } = useMemo(() => {
    const filteredSales = rangeStart && rangeEnd ? filterSalesByDateRange(allSales, rangeStart, rangeEnd) : allSales
    const agg = aggregateVendorSalesByProduct(filteredSales)
    return {
      productAgg: agg,
      productChartData: agg.slice(0, 8).map((p) => ({
        name: p.product_name.length > 14 ? p.product_name.slice(0, 14) + '…' : p.product_name,
        value: p.total_sales,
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
          <Package className="w-5 h-5 text-blue-600" />
          Products report — {vendorName}
        </h3>
        <p className="text-slate-500 text-sm mb-4">{rangeLabel} (sales performance)</p>
        {productAgg.length === 0 ? (
          <p className="text-slate-500 text-sm py-6">No product sales in this period.</p>
        ) : (
          <div className="grid lg:grid-cols-2 gap-8">
            <div className="overflow-x-auto">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>#</th>
                    <th>Product</th>
                    <th className="text-right">Qty sold</th>
                    <th className="text-right">Sales</th>
                  </tr>
                </thead>
                <tbody>
                  {productAgg.map((p, i) => (
                    <tr key={p.product_id}>
                      <td className="text-slate-400 font-mono text-xs">{i + 1}</td>
                      <td className="font-medium">{p.product_name}</td>
                      <td className="text-right font-mono">{p.total_qty}</td>
                      <td className="text-right font-mono font-semibold">{formatGHS(p.total_sales)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {productChartData.length > 0 && (
              <div className="h-64 print-hide-chart">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={productChartData}
                      cx="50%"
                      cy="50%"
                      outerRadius={80}
                      innerRadius={40}
                      dataKey="value"
                      label={({ name, percent }) => `${name} ${(percent * 100).toFixed(0)}%`}
                    >
                      {productChartData.map((_, i) => (
                        <Cell key={i} fill={CHART_COLORS[i % CHART_COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip formatter={(v: number) => [formatGHS(v), 'Sales']} />
                  </PieChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  )
}
