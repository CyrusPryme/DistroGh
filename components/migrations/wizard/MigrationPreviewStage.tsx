'use client'

import { AlertTriangle, ArrowRight } from 'lucide-react'
import { ENTITY_LABELS } from '@/lib/migration/entities'
import type { MigrationEntityType } from '@/lib/migration/types'
import { cn } from '@/lib/utils'
import type { MigrationProject } from './types'

export function MigrationPreviewStage({
  project,
  busy,
  onProceed,
}: {
  project: MigrationProject
  busy: boolean
  onProceed: () => void
}) {
  return (
    <div className="space-y-4">
      <div className="data-card p-0 overflow-hidden">
        <table className="data-table">
          <thead>
            <tr>
              <th>Entity</th>
              <th>Total</th>
              <th>Create</th>
              <th>Update</th>
              <th>Skip</th>
              <th>Errors</th>
              <th>Warnings</th>
            </tr>
          </thead>
          <tbody>
            {(project.preview_summary?.entities || []).map((e: Record<string, unknown>) => (
              <tr key={String(e.entity_type)}>
                <td>{ENTITY_LABELS[e.entity_type as MigrationEntityType] || String(e.entity_type)}</td>
                <td>{String(e.total)}</td>
                <td>{String(e.to_create)}</td>
                <td>{String(e.to_update)}</td>
                <td>{String(e.to_skip)}</td>
                <td className="text-red-600">{String(e.errors)}</td>
                <td className="text-amber-600">{String(e.warnings)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {(project.preview_summary?.delivery_exceptions || project.preview_summary?.category_changes) && (
        <div className="grid gap-4 md:grid-cols-2">
          {project.preview_summary?.delivery_exceptions && (
            <div className="data-card p-4 space-y-2">
              <h3 className="font-semibold text-slate-900 flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-amber-500" /> Delivery exceptions
              </h3>
              <p className="text-sm text-slate-600">
                Historical deliveries with no branch:{' '}
                <span className="font-medium text-slate-900">{project.preview_summary.delivery_exceptions.no_branch}</span> records
              </p>
              <p className="text-sm text-slate-600">
                Historical deliveries with no transport cost:{' '}
                <span className="font-medium text-slate-900">{project.preview_summary.delivery_exceptions.no_transport_cost}</span> records
              </p>
              <p className="text-xs text-slate-400">
                These are accepted historical records (branch/warehouse redistribution not part of the original
                delivery transaction; transport cost not recorded in source) — never fabricated.
              </p>
            </div>
          )}
          {project.preview_summary?.category_changes && (
            <div className="data-card p-4 space-y-2">
              <h3 className="font-semibold text-slate-900 flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-amber-500" /> Product category changes
              </h3>
              <p className="text-sm text-slate-600">
                Products with an incoming category value (populate/unchanged/override):{' '}
                <span className="font-medium text-slate-900">
                  {project.preview_summary.category_changes.products_with_category_value}
                </span>{' '}
                records
              </p>
              <p className="text-sm text-slate-600">
                New categories detected:{' '}
                <span className="font-medium text-slate-900">{project.preview_summary.category_changes.new_categories}</span>
              </p>
              <p className="text-xs text-slate-400">
                Exact per-product overrides (previous → new category, with source row) are recorded per-row in
                the audit log and are reversible via migration rollback.
              </p>
            </div>
          )}
        </div>
      )}

      {!!project.preview_summary?.financial_discrepancies?.length && (
        <div className="data-card p-0 overflow-hidden">
          <div className="px-4 py-2 border-b border-slate-100">
            <h3 className="font-semibold text-slate-900 flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-500" /> Financial integrity discrepancies
            </h3>
          </div>
          <table className="data-table">
            <thead>
              <tr>
                <th>Entity</th>
                <th>Category</th>
                <th>Expected</th>
                <th>Actual</th>
                <th>Difference</th>
                <th>Severity</th>
              </tr>
            </thead>
            <tbody>
              {project.preview_summary.financial_discrepancies.map((d, idx) => (
                <tr key={idx}>
                  <td>{d.entity_type}</td>
                  <td>{d.category.replace(/_/g, ' ')}</td>
                  <td>{d.expected_value ?? '—'}</td>
                  <td>{d.actual_value ?? '—'}</td>
                  <td>{d.difference ?? '—'}</td>
                  <td
                    className={cn(
                      d.severity === 'error' && 'text-red-600',
                      d.severity === 'warning' && 'text-amber-600',
                      d.severity === 'info' && 'text-slate-500'
                    )}
                  >
                    {d.severity}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <button
        type="button"
        className="btn-primary"
        disabled={
          busy ||
          project.error_count > 0 ||
          !!project.preview_summary?.financial_discrepancies?.some((d) => d.severity === 'error')
        }
        onClick={onProceed}
      >
        Proceed to approval <ArrowRight className="w-4 h-4" />
      </button>
    </div>
  )
}
