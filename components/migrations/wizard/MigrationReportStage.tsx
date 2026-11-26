'use client'

import { RotateCcw } from 'lucide-react'
import { ENTITY_LABELS } from '@/lib/migration/entities'
import type { MigrationEntityType } from '@/lib/migration/types'
import { cn } from '@/lib/utils'
import type { MigrationProject } from './types'

export function MigrationReportStage({
  project,
  busy,
  onRollback,
}: {
  project: MigrationProject
  busy: boolean
  onRollback: () => void
}) {
  return (
    <div className="space-y-4">
      <div className="data-card">
        <h2 className="font-semibold text-slate-900 mb-3">Reconciliation report</h2>
        <div className="space-y-2">
          {Object.entries(project.reconciliation || {}).map(([entity, r]) => (
            <div key={entity} className="flex items-center justify-between text-sm border-b border-slate-50 py-2">
              <span className="font-medium text-slate-800">{ENTITY_LABELS[entity as MigrationEntityType] || entity}</span>
              <span className="text-slate-500">{r.imported} / {r.expected}</span>
              <span className={cn(
                'status-badge border',
                r.status === 'balanced' ? 'bg-brand-50 text-brand-700 border-brand-200' : 'bg-red-50 text-red-700 border-red-200'
              )}>
                {r.status === 'unvalidated' ? 'not validated' : r.status}
              </span>
            </div>
          ))}
          {!Object.keys(project.reconciliation || {}).length && (
            <p className="text-sm text-slate-400">No reconciliation data yet.</p>
          )}
        </div>
      </div>
      {project.rollback_available && (
        <button type="button" className="btn-danger" disabled={busy} onClick={onRollback}>
          <RotateCcw className="w-4 h-4" /> Rollback entire migration
        </button>
      )}
    </div>
  )
}
