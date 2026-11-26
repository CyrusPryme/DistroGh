'use client'

import { FileText } from 'lucide-react'
import { cn, formatDate, formatGHS } from '@/lib/utils'
import type { VendorPayoutRow, VendorSaleRow } from './sales-report'

export function VendorOverviewTab({
  allSales,
  balance,
  productCount,
  payouts,
}: {
  allSales: VendorSaleRow[]
  balance: number
  productCount: number
  payouts: VendorPayoutRow[]
}) {
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="data-card">
          <p className="text-xs font-medium text-slate-500 uppercase tracking-wider">Total sales (all time)</p>
          <p className="text-2xl font-bold text-slate-900 mt-1">
            {formatGHS(allSales.reduce((s, r) => s + Number(r.total_sales ?? 0), 0))}
          </p>
        </div>
        <div className="data-card">
          <p className="text-xs font-medium text-slate-500 uppercase tracking-wider">Current balance</p>
          <p className="text-2xl font-bold text-emerald-600 mt-1">{formatGHS(balance)}</p>
        </div>
        <div className="data-card">
          <p className="text-xs font-medium text-slate-500 uppercase tracking-wider">Products</p>
          <p className="text-2xl font-bold text-slate-900 mt-1">{productCount}</p>
          <p className="text-xs text-slate-400 mt-0.5">Pricing set per product</p>
        </div>
      </div>
      {payouts.length > 0 && (
        <div className="data-card">
          <h3 className="font-display font-semibold text-slate-900 mb-4 flex items-center gap-2">
            <FileText className="w-5 h-5 text-emerald-600" />
            Recent payouts
          </h3>
          <div className="overflow-x-auto">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Period</th>
                  <th className="text-right">Amount due</th>
                  <th className="text-right">Amount paid</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {payouts.slice(0, 10).map((p) => (
                  <tr key={p.id}>
                    <td>{p.payout_date ? formatDate(p.payout_date) : '—'}</td>
                    <td className="text-slate-600 text-sm">
                      {p.week_start && p.week_end ? `${formatDate(p.week_start)} – ${formatDate(p.week_end)}` : '—'}
                    </td>
                    <td className="text-right font-mono">{formatGHS(Number(p.amount_due ?? 0))}</td>
                    <td className="text-right font-mono font-semibold">{formatGHS(Number(p.amount_paid ?? 0))}</td>
                    <td>
                      <span className={cn('status-badge', p.status === 'completed' ? 'bg-emerald-100 text-emerald-800 border-emerald-200' : 'bg-amber-100 text-amber-800 border-amber-200')}>
                        {p.status}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  )
}
