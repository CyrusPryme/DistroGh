'use client'

import { AlertCircle, Loader2, MinusCircle, Plus } from 'lucide-react'
import { formatDate, formatGHS } from '@/lib/utils'
import type { VendorDeductionRow } from './sales-report'

export function VendorDeductionsTab({
  deductions,
  showAddDeduction,
  onShowAddDeduction,
  onHideAddDeduction,
  actionError,
  deductionAmount,
  onDeductionAmount,
  deductionReason,
  onDeductionReason,
  deductionDate,
  onDeductionDate,
  addDeductionSubmitting,
  onAddDeduction,
}: {
  deductions: VendorDeductionRow[]
  showAddDeduction: boolean
  onShowAddDeduction: () => void
  onHideAddDeduction: () => void
  actionError: string | null
  deductionAmount: string
  onDeductionAmount: (value: string) => void
  deductionReason: string
  onDeductionReason: (value: string) => void
  deductionDate: string
  onDeductionDate: (value: string) => void
  addDeductionSubmitting: boolean
  onAddDeduction: () => void
}) {
  return (
    <div className="space-y-6">
      <div className="data-card">
        <div className="flex items-center justify-between mb-4">
          <h3 className="font-display font-semibold text-slate-900 flex items-center gap-2">
            <MinusCircle className="w-5 h-5 text-amber-600" />
            Vendor deductions (delivery, other costs)
          </h3>
          <button
            onClick={onShowAddDeduction}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-medium"
          >
            <Plus className="w-4 h-4" />
            Add deduction
          </button>
        </div>
        {deductions.length === 0 ? (
          <p className="text-slate-500 text-sm py-6">No deductions recorded yet. Add delivery charges or other costs here.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Reason</th>
                  <th className="text-right">Amount</th>
                </tr>
              </thead>
              <tbody>
                {deductions.map((d) => (
                  <tr key={d.id}>
                    <td className="text-slate-600">{formatDate(d.deduction_date)}</td>
                    <td>{d.reason}</td>
                    <td className="text-right font-mono font-semibold text-amber-700">-{formatGHS(d.amount)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {deductions.length > 0 && (
          <p className="text-slate-500 text-sm mt-4 pt-4 border-t border-slate-100">
            Total deductions: <span className="font-semibold text-amber-700">{formatGHS(deductions.reduce((s, d) => s + d.amount, 0))}</span>
          </p>
        )}
      </div>

      {showAddDeduction && (
        <div className="data-card border-2 border-emerald-200 bg-emerald-50/50">
          <h4 className="font-display font-semibold text-slate-900 mb-4">Add deduction</h4>
          {actionError && (
            <div className="flex items-center gap-2 p-3 rounded-lg bg-red-50 text-red-700 text-sm mb-4">
              <AlertCircle className="w-4 h-4 shrink-0" />
              {actionError}
            </div>
          )}
          <div className="grid gap-4 max-w-md">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Amount (GHS)</label>
              <input
                type="number"
                step="0.01"
                min="0"
                value={deductionAmount}
                onChange={(e) => onDeductionAmount(e.target.value)}
                className="form-input"
                placeholder="0.00"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Reason</label>
              <input
                type="text"
                value={deductionReason}
                onChange={(e) => onDeductionReason(e.target.value)}
                className="form-input"
                placeholder="e.g. Delivery cost, Packaging fee"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Date</label>
              <input
                type="date"
                value={deductionDate}
                onChange={(e) => onDeductionDate(e.target.value)}
                className="form-input"
              />
            </div>
            <div className="flex gap-2">
              <button
                onClick={onAddDeduction}
                disabled={addDeductionSubmitting}
                className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-medium disabled:opacity-60 flex items-center gap-2"
              >
                {addDeductionSubmitting ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
                Add
              </button>
              <button
                onClick={onHideAddDeduction}
                className="px-4 py-2 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 text-sm font-medium"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
