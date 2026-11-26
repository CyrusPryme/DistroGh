'use client'

import { ArrowRight, FileSpreadsheet, RotateCcw, Trash2, Upload } from 'lucide-react'
import type { DropzoneState } from 'react-dropzone'
import { ENTITY_LABELS } from '@/lib/migration/entities'
import type { MigrationEntityType } from '@/lib/migration/types'
import { cn } from '@/lib/utils'
import type { MigrationFile } from './types'

const ENTITY_OPTIONS = Object.keys(ENTITY_LABELS) as MigrationEntityType[]

export function MigrationUploadStage({
  canManageFiles,
  needsRetry,
  canRetry,
  uploading,
  busy,
  files,
  getRootProps,
  getInputProps,
  isDragActive,
  onEntityChange,
  onRemoveFile,
  onParse,
  onAnalyse,
  onRestart,
}: {
  canManageFiles: boolean
  needsRetry: boolean
  canRetry: boolean
  uploading: boolean
  busy: boolean
  files: MigrationFile[]
  getRootProps: DropzoneState['getRootProps']
  getInputProps: DropzoneState['getInputProps']
  isDragActive: boolean
  onEntityChange: (fileId: string, entityType: MigrationEntityType) => void
  onRemoveFile: (file: { id: string; name: string }) => void
  onParse: () => void
  onAnalyse: () => void
  onRestart: () => void
}) {
  return (
    <div className="space-y-4">
      {canManageFiles ? (
        <div
          {...getRootProps()}
          className={cn(
            'data-card border-dashed cursor-pointer text-center py-12',
            isDragActive && 'border-brand-400 bg-brand-50/40'
          )}
        >
          <input {...getInputProps()} />
          <Upload className="w-8 h-8 text-slate-400 mx-auto mb-3" />
          <p className="font-medium text-slate-800">
            {uploading ? 'Uploading…' : 'Drag & drop Excel/CSV files here'}
          </p>
          <p className="text-xs text-slate-500 mt-1">xlsx · xls · csv · multiple files · re-uploading the same filename replaces the previous version</p>
          <p className="text-xs text-amber-700 mt-3 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2 inline-block max-w-xl mx-auto">
            Vendors: use <strong>momo_number</strong> (MoMo wallet for payouts) and <strong>contact_phone</strong> (business/contact line) as separate columns.
            All vendors import as <strong>admin-managed</strong> (no portal login).
          </p>
        </div>
      ) : needsRetry ? (
        <div className="data-card text-center py-10">
          <RotateCcw className="w-8 h-8 text-amber-500 mx-auto mb-3" />
          <p className="text-slate-700 font-medium">Upload area locked until you reset the workspace</p>
          <p className="text-sm text-slate-500 mt-1 max-w-lg mx-auto">
            Click <strong>Upload corrected files</strong> above, then drag the same spreadsheets back in with your fixes applied.
          </p>
          {canRetry && (
            <button
              type="button"
              className="btn-primary mt-4"
              disabled={busy}
              onClick={onRestart}
            >
              <RotateCcw className="w-4 h-4" />
              Upload corrected files
            </button>
          )}
        </div>
      ) : null}

      <div className="data-card p-0 overflow-hidden">
        <table className="data-table">
          <thead>
            <tr>
              <th>File</th>
              <th>Entity</th>
              <th>Parse</th>
              <th>Rows</th>
              <th>Size</th>
              {canManageFiles && <th className="text-right">Remove</th>}
            </tr>
          </thead>
          <tbody>
            {files.length === 0 ? (
              <tr><td colSpan={canManageFiles ? 6 : 5} className="text-center text-slate-400 py-8">No files uploaded yet</td></tr>
            ) : files.map((f) => (
              <tr key={f.id}>
                <td className="flex items-center gap-2">
                  <FileSpreadsheet className="w-4 h-4 text-brand-600" />
                  {f.original_filename}
                </td>
                <td>
                  <select
                    className="form-input !py-1.5 text-xs"
                    value={f.entity_type ?? ''}
                    onChange={(e) => onEntityChange(f.id, e.target.value as MigrationEntityType)}
                    disabled={!canManageFiles || busy}
                  >
                    <option value="">Detect / assign…</option>
                    {ENTITY_OPTIONS.map((e) => (
                      <option key={e} value={e}>{ENTITY_LABELS[e]}</option>
                    ))}
                  </select>
                </td>
                <td className="text-xs">{f.parse_status}</td>
                <td>{f.row_count}</td>
                <td className="text-xs text-slate-500">{(f.size_bytes / 1024).toFixed(1)} KB</td>
                {canManageFiles && (
                  <td className="text-right">
                    <button
                      type="button"
                      className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-xs font-medium text-red-600 hover:bg-red-50 transition-colors disabled:opacity-50"
                      disabled={busy}
                      onClick={() => onRemoveFile({ id: f.id, name: f.original_filename })}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      Remove
                    </button>
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="flex gap-2">
        <button type="button" className="btn-secondary" disabled={busy || !files.length} onClick={onParse}>
          Parse files
        </button>
        <button type="button" className="btn-primary" disabled={busy || !files.length} onClick={onAnalyse}>
          Analyse relationships <ArrowRight className="w-4 h-4" />
        </button>
      </div>
    </div>
  )
}
