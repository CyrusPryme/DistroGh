'use client'

import { Printer } from 'lucide-react'
import { cn } from '@/lib/utils'
import { DATE_PRESETS, type DatePresetKey } from './sales-report'

export function VendorReportPeriodControls({
  datePreset,
  onDatePreset,
  customStart,
  customEnd,
  onCustomStart,
  onCustomEnd,
  onPrint,
}: {
  datePreset: DatePresetKey
  onDatePreset: (key: DatePresetKey) => void
  customStart: string
  customEnd: string
  onCustomStart: (value: string) => void
  onCustomEnd: (value: string) => void
  onPrint: () => void
}) {
  return (
    <div className="no-print data-card flex flex-wrap items-end gap-4">
      <div>
        <label className="block text-xs font-medium text-slate-500 mb-1">Period</label>
        <div className="flex flex-wrap gap-2">
          {DATE_PRESETS.map((p) => (
            <button
              key={p.key}
              onClick={() => onDatePreset(p.key)}
              className={cn(
                'px-3 py-2 rounded-xl text-sm font-medium transition-all',
                datePreset === p.key ? 'bg-emerald-600 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              )}
            >
              {p.label}
            </button>
          ))}
        </div>
      </div>
      {datePreset === 'custom' && (
        <div className="flex flex-wrap gap-3 items-end">
          <div>
            <label className="block text-xs font-medium text-slate-500 mb-1">From</label>
            <input
              type="date"
              value={customStart}
              onChange={(e) => onCustomStart(e.target.value)}
              className="rounded-lg border border-slate-200 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-500 mb-1">To</label>
            <input
              type="date"
              value={customEnd}
              onChange={(e) => onCustomEnd(e.target.value)}
              className="rounded-lg border border-slate-200 px-3 py-2 text-sm"
            />
          </div>
        </div>
      )}
      <button
        onClick={onPrint}
        className="inline-flex items-center gap-2 px-4 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold rounded-xl"
      >
        <Printer className="w-4 h-4" />
        Print report
      </button>
    </div>
  )
}
