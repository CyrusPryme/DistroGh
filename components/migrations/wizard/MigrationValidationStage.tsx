'use client'

import { ArrowRight } from 'lucide-react'
import { cn } from '@/lib/utils'
import type { MigrationProject, MigrationStagingRow, StagingFilter } from './types'

export function MigrationValidationStage({
  project,
  stage,
  staging,
  stagingTotal,
  stagingFilter,
  onStagingFilter,
  onReload,
  onCorrect,
  onExclude,
  busy,
  onValidate,
  onPreview,
}: {
  project: MigrationProject
  stage: number
  staging: MigrationStagingRow[]
  stagingTotal: number
  stagingFilter: StagingFilter
  onStagingFilter: (filter: StagingFilter) => void
  onReload: () => void
  onCorrect: (row: MigrationStagingRow, field: string, value: string) => void
  /** Leave a row out of the import (or put it back). The page re-validates afterwards. */
  onExclude: (row: MigrationStagingRow, exclude: boolean) => void
  busy: boolean
  onValidate: () => void
  onPreview: () => void
}) {
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-3 gap-3">
        <div className="kpi-card !p-4 text-center">
          <p className="text-xl font-bold text-slate-800">{project.validation_status}</p>
          <p className="text-xs text-slate-500">Validation</p>
        </div>
        <div className="kpi-card !p-4 text-center">
          <p className="text-xl font-bold text-red-600">{project.error_count}</p>
          <p className="text-xs text-slate-500">Error rows</p>
        </div>
        <div className="kpi-card !p-4 text-center">
          <p className="text-xl font-bold text-amber-600">{project.warning_count}</p>
          <p className="text-xs text-slate-500">Warning rows</p>
        </div>
      </div>

      <div className="data-card p-0 overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-sm font-semibold text-slate-800">
              {stage === 5 ? 'Correction workspace' : 'Validation sample'}
            </p>
            {stage === 5 && stagingTotal > staging.length ? (
              <p className="text-xs text-slate-400 mt-0.5">
                Showing {staging.length} of {stagingTotal} rows — narrow with filters or fix in spreadsheet
              </p>
            ) : null}
          </div>
          <div className="flex items-center gap-2">
            {stage === 5 ? (
              <div className="flex rounded-lg border border-slate-200 overflow-hidden text-xs">
                {([
                  ['error', 'Errors'],
                  ['warning', 'Warnings'],
                  ['issues', 'All issues'],
                  ['skipped', 'Excluded'],
                ] as const).map(([value, label]) => (
                  <button
                    key={value}
                    type="button"
                    className={cn(
                      'px-2.5 py-1.5 font-medium transition-colors',
                      stagingFilter === value
                        ? value === 'error'
                          ? 'bg-red-50 text-red-700'
                          : 'bg-amber-50 text-amber-800'
                        : 'bg-white text-slate-600 hover:bg-slate-50'
                    )}
                    onClick={() => onStagingFilter(value)}
                  >
                    {label}
                  </button>
                ))}
              </div>
            ) : null}
            <button
              type="button"
              className="btn-ghost text-xs"
              onClick={onReload}
            >
              Reload rows
            </button>
          </div>
        </div>
        <table className="data-table">
          <thead>
            <tr>
              <th>Entity</th>
              <th>Row</th>
              <th>Status</th>
              <th>Issues</th>
              <th>Quick fix</th>
            </tr>
          </thead>
          <tbody>
            {staging.length === 0 ? (
              <tr>
                <td colSpan={5} className="text-center text-slate-400 py-8">
                  {stage === 5 && project.warning_count > 0 && project.error_count === 0
                    ? 'No error rows — switch to Warnings or All issues to review rows that still need attention'
                    : 'No rows to show'}
                </td>
              </tr>
            ) : staging.map((row) => (
              <tr key={row.id}>
                <td className="text-xs">{row.entity_type}</td>
                <td>{row.row_number}</td>
                <td>
                  <span className={cn(
                    'status-badge border',
                    row.intended_action === 'skip' ? 'bg-slate-100 text-slate-600 border-slate-200'
                      : row.validation_status === 'error' ? 'bg-red-50 text-red-700 border-red-200'
                        : row.validation_status === 'warning' ? 'bg-amber-50 text-amber-700 border-amber-200'
                          : 'bg-brand-50 text-brand-700 border-brand-200'
                  )}>
                    {row.intended_action === 'skip' ? 'excluded' : row.validation_status}
                  </span>
                </td>
                <td className="text-xs text-slate-600 max-w-xs space-y-0.5">
                  {row.errors?.length ? (
                    <p className="text-red-600">{row.errors.map((i) => i.message).join('; ')}</p>
                  ) : null}
                  {row.warnings?.length ? (
                    <p className="text-amber-600">{row.warnings.map((i) => i.message).join('; ')}</p>
                  ) : null}
                  {row.infos?.length ? (
                    <p className="text-slate-400">{row.infos.map((i) => i.message).join('; ')}</p>
                  ) : null}
                  {!row.errors?.length && !row.warnings?.length && !row.infos?.length ? '—' : null}
                </td>
                <td>
                  {row.entity_type === 'vendors' ? (
                    <div className="space-y-1 min-w-[200px]">
                      <input
                        className="form-input !py-1 text-xs w-full"
                        placeholder="momo_number"
                        defaultValue={String(row.corrections?.momo_number ?? row.normalized_data?.momo_number ?? '')}
                        onBlur={(e) => {
                          if (e.target.value) onCorrect(row, 'momo_number', e.target.value)
                        }}
                      />
                      <input
                        className="form-input !py-1 text-xs w-full"
                        placeholder="contact_phone"
                        defaultValue={String(row.corrections?.contact_phone ?? row.normalized_data?.contact_phone ?? '')}
                        onBlur={(e) => {
                          if (e.target.value) onCorrect(row, 'contact_phone', e.target.value)
                        }}
                      />
                    </div>
                  ) : row.entity_type === 'returns' ? null : (
                    <input
                      className="form-input !py-1 text-xs"
                      defaultValue={String(row.corrections?.name ?? row.normalized_data?.name ?? row.normalized_data?.vendor_name ?? '')}
                      onBlur={(e) => {
                        const field = row.entity_type === 'categories' ? 'name' : 'vendor_name'
                        if (e.target.value) onCorrect(row, field, e.target.value)
                      }}
                      placeholder="Inline correction"
                    />
                  )}
                  {row.production_id ? null : (
                    <button
                      type="button"
                      className="btn-ghost text-xs mt-1"
                      disabled={busy}
                      onClick={() => onExclude(row, row.intended_action !== 'skip')}
                    >
                      {row.intended_action === 'skip' ? 'Include row again' : 'Exclude row'}
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="flex gap-2">
        <button type="button" className="btn-secondary" disabled={busy} onClick={onValidate}>
          Re-validate
        </button>
        <button type="button" className="btn-primary" disabled={busy} onClick={onPreview}>
          Build preview <ArrowRight className="w-4 h-4" />
        </button>
        <a href="/dashboard/sales/import" className="btn-ghost text-xs">
          Open monthly sales correction UI (reuse for sales Excel)
        </a>
      </div>
    </div>
  )
}
