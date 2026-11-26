'use client'

import { AlertTriangle } from 'lucide-react'
import type { MigrationJob } from './types'

export function MigrationImportStage({
  importJobs,
  busy,
  onProcess,
  onReconcile,
}: {
  importJobs: MigrationJob[]
  busy: boolean
  onProcess: () => void
  onReconcile: () => void
}) {
  return (
    <div className="space-y-4">
      {importJobs.map((j) => (
        <div key={j.id} className="data-card">
          <div className="flex items-center justify-between mb-2">
            <p className="text-sm font-semibold text-slate-800">
              Importing {j.entity_type || '…'} · {j.status}
            </p>
            <p className="text-xs text-slate-500">
              {j.current_record} / {j.total_records || '…'}
            </p>
          </div>
          <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
            <div className="h-full bg-brand-600" style={{ width: `${j.progress_pct}%` }} />
          </div>
          {j.error_message && (
            <p className="text-xs text-red-600 mt-2 flex items-center gap-1">
              <AlertTriangle className="w-3.5 h-3.5" /> {j.error_message}
            </p>
          )}
        </div>
      ))}
      <button type="button" className="btn-secondary" disabled={busy} onClick={onProcess}>
        Process next job chunk
      </button>
      <button type="button" className="btn-primary" disabled={busy} onClick={onReconcile}>
        Run reconciliation
      </button>
    </div>
  )
}
