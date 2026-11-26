'use client'

import { AlertTriangle, CheckCircle2, Play, RefreshCw, ShieldCheck } from 'lucide-react'
import type { MigrationProject } from './types'

export function MigrationApprovalStage({
  project,
  busy,
  staleValidation,
  onValidate,
  onApprove,
  onStartImport,
}: {
  project: MigrationProject
  busy: boolean
  staleValidation: boolean
  onValidate: () => void
  onApprove: () => void
  onStartImport: () => void
}) {
  return (
    <div className="data-card space-y-4">
      <div className="flex items-start gap-3">
        <ShieldCheck className="w-6 h-6 text-brand-600 mt-0.5" />
        <div>
          <h2 className="font-semibold text-slate-900">Approve production import</h2>
          <p className="text-sm text-slate-500 mt-1">
            Staging data will be written to production in dependency order using transactional background jobs.
            No partial financial commit without reconciliation.
          </p>
        </div>
      </div>

      {staleValidation && (
        <div className="flex items-start gap-3 bg-amber-50 border border-amber-200 rounded-lg px-4 py-3">
          <AlertTriangle className="w-5 h-5 text-amber-600 flex-shrink-0 mt-0.5" />
          <div className="flex-1">
            <p className="text-sm font-medium text-amber-900">Re-validation required</p>
            <p className="text-xs text-amber-700 mt-0.5">
              Files were re-parsed after the last successful validation, so the current data hasn&apos;t actually
              been checked yet. Approve and Start import are disabled until you validate again.
            </p>
          </div>
          <button type="button" className="btn-secondary shrink-0" disabled={busy} onClick={onValidate}>
            <RefreshCw className="w-4 h-4" /> Validate now
          </button>
        </div>
      )}

      {['approved', 'ready'].includes(project.status) ? (
        <div className="flex items-start gap-3 bg-brand-50 border border-brand-200 rounded-lg px-4 py-3">
          <CheckCircle2 className="w-5 h-5 text-brand-700 flex-shrink-0 mt-0.5" />
          <div className="flex-1">
            <p className="text-sm font-medium text-brand-900">Approved — ready to import</p>
            <p className="text-xs text-brand-700 mt-0.5">
              This migration has been approved. Starting the import writes data to production; this cannot be
              cancelled mid-run without a rollback.
            </p>
          </div>
          <button type="button" className="btn-primary shrink-0" disabled={busy || staleValidation} onClick={onStartImport}>
            <Play className="w-4 h-4" /> Start import
          </button>
        </div>
      ) : (
        <div className="flex items-start gap-3 bg-slate-50 border border-slate-200 rounded-lg px-4 py-3">
          <div className="flex-1">
            <p className="text-sm font-medium text-slate-800">Step 1 of 2 — Approve this migration</p>
            <p className="text-xs text-slate-500 mt-0.5">
              Once approved, you&apos;ll get a Start import button here to begin writing to production.
            </p>
          </div>
          <button type="button" className="btn-primary shrink-0" disabled={busy || staleValidation} onClick={onApprove}>
            <CheckCircle2 className="w-4 h-4" /> Approve migration
          </button>
        </div>
      )}
    </div>
  )
}
