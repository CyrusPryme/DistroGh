'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useParams, useRouter } from 'next/navigation'
import { useDropzone } from 'react-dropzone'
import {
  CheckCircle2, AlertTriangle, RefreshCw, RotateCcw, XCircle, Trash2,
} from 'lucide-react'
import { ConfirmDialog } from '@/components/shared/ConfirmDialog'
import { PageHeader } from '@/components/shared/PageHeader'
import { PageToast } from '@/components/shared/PageToast'
import { PageLoading } from '@/components/shared/PageLoading'
import { BusyOverlay } from '@/components/shared/BusyOverlay'
import { FormModal, FormModalBody, FormModalFooter } from '@/components/shared/FormModal'
import { MigrationApprovalStage } from '@/components/migrations/wizard/MigrationApprovalStage'
import { MigrationImportStage } from '@/components/migrations/wizard/MigrationImportStage'
import { MigrationPreviewStage } from '@/components/migrations/wizard/MigrationPreviewStage'
import { MigrationRelationshipsStage } from '@/components/migrations/wizard/MigrationRelationshipsStage'
import { MigrationReportStage } from '@/components/migrations/wizard/MigrationReportStage'
import { MigrationUploadStage } from '@/components/migrations/wizard/MigrationUploadStage'
import { MigrationValidationStage } from '@/components/migrations/wizard/MigrationValidationStage'
import type { MigrationFile, MigrationJob, MigrationProject, MigrationStagingRow, StagingFilter } from '@/components/migrations/wizard/types'
import { cn } from '@/lib/utils'
import { MIGRATION_STAGES, type MigrationEntityType } from '@/lib/migration/types'
import { canDeleteMigration, needsMigrationRetry, canRestartMigration, needsRevalidation, migrationAwaitingImportStart } from '@/lib/migration/lifecycle'

type Project = MigrationProject
type MigFile = MigrationFile
type Job = MigrationJob
type StagingRow = MigrationStagingRow

const ACTION_BUSY_LABELS: Record<string, { label: string; sublabel?: string }> = {
  analyse: { label: 'Analysing relationships…', sublabel: 'Mapping entities and building the import order.' },
  parse: { label: 'Parsing files…', sublabel: 'Reading rows from your uploaded spreadsheets.' },
  validate: { label: 'Validating data…', sublabel: 'Checking every row for errors and warnings.' },
  preview: { label: 'Building preview…' },
  approve: { label: 'Approving migration…' },
  start_import: { label: 'Starting import…', sublabel: 'Writing staged data to production. Please don\u2019t close this tab.' },
  reconcile: { label: 'Reconciling…', sublabel: 'Verifying imported counts match expectations.' },
  rollback: { label: 'Rolling back…', sublabel: 'Undoing production changes from this migration.' },
  restart: { label: 'Resetting workspace…', sublabel: 'Clearing uploads so you can start fresh.' },
  process: { label: 'Processing…' },
  correct_row: { label: 'Saving correction…' },
}

export default function MigrationWizardPage() {
  const params = useParams()
  const router = useRouter()
  const id = String(params.id)
  const [project, setProject] = useState<Project | null>(null)
  const [files, setFiles] = useState<MigFile[]>([])
  const [jobs, setJobs] = useState<Job[]>([])
  const [staging, setStaging] = useState<StagingRow[]>([])
  const [stagingTotal, setStagingTotal] = useState(0)
  const [stagingFilter, setStagingFilter] = useState<StagingFilter>('error')
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [busyLabel, setBusyLabel] = useState<{ label: string; sublabel?: string } | null>(null)
  const [toast, setToast] = useState<{ type: 'success' | 'error'; message: string } | null>(null)
  const [uploading, setUploading] = useState(false)
  const [cancelOpen, setCancelOpen] = useState(false)
  const [cancelReason, setCancelReason] = useState('')
  const [cancelError, setCancelError] = useState<string | null>(null)
  const [deleteOpen, setDeleteOpen] = useState(false)
  const [fileToRemove, setFileToRemove] = useState<{ id: string; name: string } | null>(null)
  const [deleteError, setDeleteError] = useState<string | null>(null)
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null)

  const load = useCallback(async () => {
    const res = await fetch(`/api/migrations/${id}`, { cache: 'no-store' })
    const j = await res.json()
    if (j.success) {
      setProject(j.data.project)
      setFiles(j.data.files)
      setJobs(j.data.jobs)
    }
    setLoading(false)
  }, [id])

  const loadStaging = useCallback(async (status?: string) => {
    const qs = new URLSearchParams({ limit: '200' })
    if (status) qs.set('status', status)
    const res = await fetch(`/api/migrations/${id}/staging?${qs}`)
    const j = await res.json()
    if (j.success) {
      setStaging(j.data)
      setStagingTotal(typeof j.total === 'number' ? j.total : j.data.length)
    }
  }, [id])

  useEffect(() => { load() }, [load])

  // Persist + resume: poll while importing
  useEffect(() => {
    if (!project) return
    const active = ['importing', 'analysing', 'verifying'].includes(project.status)
      || (project.status === 'failed' && !project.error_summary?.cancel_reason)
      || jobs.some((j) => j.status === 'queued' || j.status === 'running')
    if (!active) {
      if (pollRef.current) clearInterval(pollRef.current)
      return
    }
    pollRef.current = setInterval(async () => {
      await fetch(`/api/migrations/${id}/actions`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'process', max_jobs: 3 }),
      }).catch(() => {})
      await load()
    }, 2500)
    return () => { if (pollRef.current) clearInterval(pollRef.current) }
  }, [project?.status, jobs, id, load])

  useEffect(() => {
    if (!project || project.current_stage !== 5) return
    if (project.error_count > 0) setStagingFilter('error')
    else if (project.warning_count > 0) setStagingFilter('issues')
  }, [project?.current_stage, project?.error_count, project?.warning_count])

  useEffect(() => {
    if (project && project.current_stage >= 4) {
      loadStaging(project.current_stage === 5 ? stagingFilter : undefined)
    }
  }, [project?.current_stage, loadStaging, stagingFilter])

  const runAction = async (action: string, extra: Record<string, unknown> = {}) => {
    setBusyLabel(ACTION_BUSY_LABELS[action] ?? { label: 'Working…' })
    setBusy(true)
    try {
      const res = await fetch(`/api/migrations/${id}/actions`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, ...extra }),
      })
      const j = await res.json()
      if (!j.success) throw new Error(j.error || 'Action failed')
      const label = action === 'cancel'
        ? 'Migration cancelled'
        : action === 'restart'
          ? 'Workspace cleared — upload your corrected files'
          : `${action.replace(/_/g, ' ')} started`
      setToast({ type: 'success', message: label })
      await load()
      if (action === 'validate' || action === 'preview') await loadStaging()
    } catch (e) {
      setToast({ type: 'error', message: e instanceof Error ? e.message : 'Action failed' })
    } finally {
      setBusy(false)
      setBusyLabel(null)
    }
  }

  const saveStage = async (stage: number) => {
    await fetch(`/api/migrations/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ current_stage: stage, wizard_state: { stage, saved_at: new Date().toISOString() } }),
    })
    await load()
  }

  const onDrop = useCallback(async (accepted: File[]) => {
    if (!accepted.length) return
    setUploading(true)
    try {
      for (const file of accepted) {
        const fd = new FormData()
        fd.append('file', file)
        const res = await fetch(`/api/migrations/${id}/files`, { method: 'POST', body: fd })
        const j = await res.json()
        if (!j.success) throw new Error(j.error || 'Upload failed')
      }
      setToast({ type: 'success', message: `${accepted.length} file(s) uploaded` })
      await saveStage(2)
      await load()
    } catch (e) {
      setToast({ type: 'error', message: e instanceof Error ? e.message : 'Upload failed' })
    } finally {
      setUploading(false)
    }
  }, [id])

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop,
    multiple: true,
    accept: {
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': ['.xlsx'],
      'application/vnd.ms-excel': ['.xls'],
      'text/csv': ['.csv'],
    },
  })

  const setEntity = async (fileId: string, entity_type: MigrationEntityType) => {
    await fetch(`/api/migrations/${id}/files`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ file_id: fileId, entity_type }),
    })
    await load()
  }

  const removeFile = async (fileId: string) => {
    setBusyLabel({ label: 'Removing file…' })
    setBusy(true)
    try {
      const res = await fetch(`/api/migrations/${id}/files`, {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ file_id: fileId }),
      })
      const j = await res.json()
      if (!j.success) throw new Error(j.error || 'Failed to remove file')
      setToast({ type: 'success', message: 'File removed' })
      await load()
    } catch (e) {
      setToast({ type: 'error', message: e instanceof Error ? e.message : 'Failed to remove file' })
    } finally {
      setBusy(false)
      setBusyLabel(null)
      setFileToRemove(null)
    }
  }

  const correctRow = async (row: StagingRow, field: string, value: string) => {
    await fetch(`/api/migrations/${id}/actions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'correct_row',
        row_id: row.id,
        corrections: { [field]: value },
      }),
    })
    await loadStaging('error')
  }

  const excludeRow = async (row: StagingRow, exclude: boolean) => {
    setBusyLabel({ label: 'Re-validating…' })
    setBusy(true)
    try {
      const res = await fetch(`/api/migrations/${id}/actions`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: exclude ? 'exclude_row' : 'include_row', row_id: row.id }),
      })
      const j = await res.json()
      if (!j.success) throw new Error(j.error || 'Could not update the row')
      setToast({
        type: 'success',
        message: exclude ? `Row ${row.row_number} excluded from the import` : `Row ${row.row_number} will be imported again`,
      })
      await load()
      await loadStaging(stage === 5 ? stagingFilter : undefined)
    } catch (e) {
      setToast({ type: 'error', message: e instanceof Error ? e.message : 'Could not update the row' })
    } finally {
      setBusy(false)
      setBusyLabel(null)
    }
  }

  const stage = project?.current_stage ?? 1
  const importJobs = useMemo(() => jobs.filter((j) => j.job_type === 'import'), [jobs])
  const cancelReasonText = project?.error_summary?.cancel_reason
  const isUserCancelled = Boolean(cancelReasonText)
  const importErrorText = project?.error_summary?.import_error
  const needsRetry = project ? needsMigrationRetry(project) : false
  const canRetry = project ? canRestartMigration(project) : false
  const isLocked = project
    ? ['completed', 'archived', 'cancelled'].includes(project.status) || needsRetry
    : false
  const canManageFiles = project
    ? !needsRetry && !['importing', 'completed', 'archived'].includes(project.status)
    : false
  const deletable = project ? canDeleteMigration(project) : false
  // Files were re-parsed after the last successful validation — the staging rows are back to
  // 'pending' and haven't actually been checked in their current form. Approving or starting an
  // import in this state used to silently import nothing while reporting "completed".
  const staleValidation = project ? needsRevalidation(project) : false
  const awaitingImportStart =
    project &&
    migrationAwaitingImportStart(project) &&
    !jobs.some((j) => j.job_type === 'import')

  const handleCancel = async () => {
    const reason = cancelReason.trim()
    if (!reason) {
      setCancelError('Please provide a reason for cancelling this migration.')
      return
    }
    setCancelError(null)
    setBusyLabel({ label: 'Cancelling migration…', sublabel: 'Stopping jobs and clearing uploaded files.' })
    setBusy(true)
    try {
      const res = await fetch(`/api/migrations/${id}/actions`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'cancel', reason }),
      })
      const j = await res.json()
      if (!j.success) throw new Error(j.error || 'Cancellation failed')
      setCancelOpen(false)
      setCancelReason('')
      setToast({ type: 'success', message: 'Migration cancelled — click Upload corrected files when your spreadsheets are ready' })
      await load()
    } catch (e) {
      setCancelError(e instanceof Error ? e.message : 'Cancellation failed')
    } finally {
      setBusy(false)
      setBusyLabel(null)
    }
  }

  const handleDelete = async () => {
    setDeleteError(null)
    setBusyLabel({ label: 'Deleting migration…', sublabel: 'Removing uploads, staging data, and job history.' })
    setBusy(true)
    try {
      const res = await fetch(`/api/migrations/${id}`, { method: 'DELETE' })
      const j = await res.json()
      if (!j.success) throw new Error(j.error || 'Delete failed')
      router.push('/dashboard/data-management/historical-migrations')
    } catch (e) {
      setDeleteError(e instanceof Error ? e.message : 'Delete failed')
    } finally {
      setBusy(false)
      setBusyLabel(null)
    }
  }

  if (loading || !project) return <PageLoading label="Loading migration…" />

  return (
    <div className="space-y-6">
      <PageToast message={toast?.message ?? null} type={toast?.type} onDismiss={() => setToast(null)} />
      <ConfirmDialog
        open={fileToRemove !== null}
        title="Remove this file?"
        description={fileToRemove ? `Remove "${fileToRemove.name}" from this migration? The uploaded rows for that file will be dropped.` : ''}
        confirmLabel="Remove file"
        destructive
        busy={busy}
        onConfirm={() => {
          if (fileToRemove) void removeFile(fileToRemove.id)
        }}
        onClose={() => {
          if (!busy) setFileToRemove(null)
        }}
      />
      <BusyOverlay
        active={uploading || (busy && !cancelOpen && !deleteOpen && !fileToRemove)}
        label={uploading ? 'Uploading files…' : busyLabel?.label ?? 'Working…'}
        sublabel={uploading ? 'Please wait while your files are attached to this migration.' : busyLabel?.sublabel}
      />

      <PageHeader
        title={project.name}
        description={project.description || 'Stateful historical migration workspace'}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {!isLocked && (
              <button
                type="button"
                className="btn-danger"
                disabled={busy}
                onClick={() => {
                  setCancelError(null)
                  setCancelOpen(true)
                }}
              >
                <XCircle className="w-4 h-4" />
                Cancel migration
              </button>
            )}
            {canRetry && (
              <button
                type="button"
                className="btn-primary"
                disabled={busy}
                onClick={() => runAction('restart')}
              >
                <RotateCcw className="w-4 h-4" />
                Upload corrected files
              </button>
            )}
            {deletable && (
              <button
                type="button"
                className="btn-danger"
                disabled={busy}
                onClick={() => {
                  setDeleteError(null)
                  setDeleteOpen(true)
                }}
              >
                <Trash2 className="w-4 h-4" />
                Delete migration
              </button>
            )}
            <button type="button" className="btn-secondary" onClick={load}>
              <RefreshCw className="w-4 h-4" />
              Refresh
            </button>
          </div>
        }
      />

      {importErrorText && !isUserCancelled && (
        <div className="data-card bg-red-50 border-red-200">
          <div className="flex items-start gap-3">
            <AlertTriangle className="w-5 h-5 text-red-600 flex-shrink-0 mt-0.5" />
            <div>
              <h2 className="font-semibold text-red-900">Import error</h2>
              <p className="text-sm text-red-800 mt-1 font-mono text-xs break-all">{importErrorText}</p>
              <p className="text-xs text-red-700 mt-2">
                {importErrorText.includes('momo_network')
                  ? 'The mobile money network issue is fixed — click Process next job chunk to retry the import. Only upload new files if you changed the spreadsheet.'
                  : <>Fix the data if needed, then use <strong>Process next job chunk</strong> to retry import. Upload a corrected spreadsheet to replace an existing file, or use <strong>Upload corrected files</strong> to reset everything.</>}
              </p>
            </div>
          </div>
        </div>
      )}

      {(needsRetry && (cancelReasonText || project.status === 'rolled_back')) && (
        <div className={cn(
          'data-card',
          project.status === 'rolled_back' ? 'bg-amber-50 border-amber-200' : 'bg-amber-50 border-amber-200'
        )}>
          <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
            <div className="flex items-start gap-3">
              <RotateCcw className="w-5 h-5 text-amber-600 flex-shrink-0 mt-0.5" />
              <div>
                <h2 className="font-semibold text-amber-900">
                  {project.status === 'rolled_back' ? 'Migration rolled back' : 'Ready for corrected files'}
                </h2>
                <p className="text-sm text-amber-800 mt-1">
                  {project.status === 'rolled_back'
                    ? 'Production changes from this migration were undone. You can fix your spreadsheets and run the import again.'
                    : 'Your previous attempt was stopped so you could fix mistakes in the source files.'}
                </p>
                {cancelReasonText && (
                  <p className="text-sm text-amber-800 mt-2">
                    Reason: {cancelReasonText}
                  </p>
                )}
                <p className="text-xs text-amber-700 mt-2">
                  Click <strong>Upload corrected files</strong> to clear the workspace, then upload again — the same filenames are fine.
                </p>
              </div>
            </div>
            {canRetry && (
              <button
                type="button"
                className="btn-primary shrink-0"
                disabled={busy}
                onClick={() => runAction('restart')}
              >
                <RotateCcw className="w-4 h-4" />
                Upload corrected files
              </button>
            )}
          </div>
        </div>
      )}

      {(cancelReasonText && !needsRetry && (project.status === 'failed' || project.status === 'draft')) && (
        <div className={cn(
          'data-card',
          project.status === 'failed' ? 'bg-red-50 border-red-200' : 'bg-amber-50 border-amber-200'
        )}>
          <div className="flex items-start gap-3">
            <XCircle className={cn(
              'w-5 h-5 flex-shrink-0 mt-0.5',
              project.status === 'failed' ? 'text-red-600' : 'text-amber-600'
            )} />
            <div>
              <h2 className={cn(
                'font-semibold',
                project.status === 'failed' ? 'text-red-900' : 'text-amber-900'
              )}>
                {project.status === 'failed' ? 'Migration cancelled' : 'Previous attempt cancelled'}
              </h2>
              <p className={cn(
                'text-sm mt-1',
                project.status === 'failed' ? 'text-red-800' : 'text-amber-800'
              )}>
                {cancelReasonText}
              </p>
              {project.error_summary?.cancelled_at && (
                <p className={cn(
                  'text-xs mt-2',
                  project.status === 'failed' ? 'text-red-600' : 'text-amber-700'
                )}>
                  Cancelled {new Date(project.error_summary.cancelled_at).toLocaleString()}
                  {project.status === 'draft' ? ' · Upload new files below to continue.' : ''}
                </p>
              )}
            </div>
          </div>
        </div>
      )}

      <FormModal
        open={cancelOpen}
        onClose={() => {
          if (busy) return
          setCancelOpen(false)
          setCancelError(null)
        }}
        title="Cancel migration"
        description="This stops all jobs, clears uploaded files, and logs the cancellation. You can upload new files immediately after."
        error={cancelError}
        disableBackdropClose={busy}
        maxWidthClass="max-w-lg"
      >
        <FormModalBody>
          <label className="block text-sm font-medium text-slate-700 mb-1.5" htmlFor="cancel-reason">
            Reason for cancellation <span className="text-red-600">*</span>
          </label>
          <textarea
            id="cancel-reason"
            className="form-input min-h-[120px] resize-y"
            value={cancelReason}
            onChange={(e) => setCancelReason(e.target.value)}
            placeholder="Explain why this migration is being cancelled…"
            disabled={busy}
          />
        </FormModalBody>
        <FormModalFooter>
          <button
            type="button"
            className="btn-secondary"
            disabled={busy}
            onClick={() => {
              setCancelOpen(false)
              setCancelError(null)
            }}
          >
            Keep migration
          </button>
          <button type="button" className="btn-danger" disabled={busy} onClick={handleCancel}>
            {busy ? 'Cancelling…' : 'Cancel migration'}
          </button>
        </FormModalFooter>
      </FormModal>

      <FormModal
        open={deleteOpen}
        onClose={() => {
          if (busy) return
          setDeleteOpen(false)
          setDeleteError(null)
        }}
        title="Delete migration"
        description="This permanently removes the migration project, uploaded files, staging data, and job history. This cannot be undone."
        error={deleteError}
        disableBackdropClose={busy}
        maxWidthClass="max-w-lg"
      >
        <FormModalBody>
          <p className="text-sm text-slate-700">
            Delete <strong>{project.name}</strong>?
          </p>
          {cancelReasonText && (
            <p className="text-xs text-slate-500 mt-2">Cancellation reason: {cancelReasonText}</p>
          )}
          {importErrorText && !cancelReasonText && (
            <p className="text-xs text-slate-500 mt-2 font-mono break-all">Last error: {importErrorText}</p>
          )}
        </FormModalBody>
        <FormModalFooter>
          <button
            type="button"
            className="btn-secondary"
            disabled={busy}
            onClick={() => {
              setDeleteOpen(false)
              setDeleteError(null)
            }}
          >
            Keep migration
          </button>
          <button type="button" className="btn-danger" disabled={busy} onClick={handleDelete}>
            {busy ? 'Deleting…' : 'Delete permanently'}
          </button>
        </FormModalFooter>
      </FormModal>

      {/* Stage rail */}
      <div className="data-card !p-4 overflow-x-auto">
        <div className="flex gap-2 min-w-max">
          {MIGRATION_STAGES.map((s) => (
            <button
              key={s.stage}
              type="button"
              onClick={() => saveStage(s.stage)}
              className={cn(
                'px-3 py-2 rounded-lg text-xs font-medium border transition-colors',
                stage === s.stage
                  ? 'bg-brand-600 text-white border-brand-600'
                  : stage > s.stage
                    ? 'bg-brand-50 text-brand-800 border-brand-200'
                    : 'bg-white text-slate-500 border-slate-200'
              )}
            >
              {s.stage}. {s.label}
            </button>
          ))}
        </div>
        <div className="mt-3 flex items-center gap-3">
          <div className="flex-1 h-2 bg-slate-100 rounded-full overflow-hidden">
            <div className="h-full bg-brand-600 transition-all" style={{ width: `${project.progress_pct}%` }} />
          </div>
          <span className="text-xs text-slate-500 w-20 text-right">{Number(project.progress_pct).toFixed(0)}%</span>
          <span className="status-badge border bg-slate-50 text-slate-700 border-slate-200">{project.status.replace(/_/g, ' ')}</span>
        </div>
      </div>

      {awaitingImportStart && (
        <div className="flex items-start gap-3 bg-brand-50 border border-brand-200 rounded-xl px-4 py-3">
          <CheckCircle2 className="w-5 h-5 text-brand-700 flex-shrink-0 mt-0.5" />
          <div className="flex-1">
            <p className="text-sm font-medium text-brand-900">Validation complete — import not started yet</p>
            <p className="text-xs text-brand-800 mt-0.5">
              {project.preview_summary?.entities?.[0]
                ? `${String((project.preview_summary.entities[0] as Record<string, unknown>).total ?? 0)} intake rows are ready.`
                : 'Staged rows are ready.'}{' '}
              The progress bar stays low until import runs — go to <strong>Stage 7 · Approval</strong> and click{' '}
              <strong>Start import</strong>.
            </p>
          </div>
          <button type="button" className="btn-primary shrink-0" disabled={busy || staleValidation} onClick={() => saveStage(7)}>
            Go to approval
          </button>
        </div>
      )}

{(stage === 2 || stage === 1) && (
        <MigrationUploadStage
          canManageFiles={canManageFiles}
          needsRetry={needsRetry}
          canRetry={canRetry}
          uploading={uploading}
          busy={busy}
          files={files}
          getRootProps={getRootProps}
          getInputProps={getInputProps}
          isDragActive={isDragActive}
          onEntityChange={setEntity}
          onRemoveFile={setFileToRemove}
          onParse={() => runAction('parse')}
          onAnalyse={() => runAction('analyse')}
          onRestart={() => runAction('restart')}
        />
      )}

      {stage === 3 && (
        <MigrationRelationshipsStage
          project={project}
          busy={busy}
          onValidate={() => runAction('validate')}
        />
      )}

      {(stage === 4 || stage === 5) && (
        <MigrationValidationStage
          project={project}
          stage={stage}
          staging={staging}
          stagingTotal={stagingTotal}
          stagingFilter={stagingFilter}
          onStagingFilter={setStagingFilter}
          onReload={() => loadStaging(stage === 5 ? stagingFilter : undefined)}
          onCorrect={correctRow}
          onExclude={excludeRow}
          busy={busy}
          onValidate={() => runAction('validate')}
          onPreview={() => runAction('preview')}
        />
      )}

      {stage === 6 && (
        <MigrationPreviewStage
          project={project}
          busy={busy}
          onProceed={() => saveStage(7)}
        />
      )}

      {stage === 7 && (
        <MigrationApprovalStage
          project={project}
          busy={busy}
          staleValidation={staleValidation}
          onValidate={() => runAction('validate')}
          onApprove={() => runAction('approve')}
          onStartImport={() => runAction('start_import')}
        />
      )}

      {(stage === 8 || stage === 9 || project.status === 'importing' || (project.status === 'failed' && importErrorText)) && (
        <MigrationImportStage
          importJobs={importJobs}
          busy={busy}
          onProcess={() => runAction('process')}
          onReconcile={() => runAction('reconcile')}
        />
      )}

      {(stage === 10 || project.status === 'completed' || project.status === 'rolled_back') && (
        <MigrationReportStage
          project={project}
          busy={busy}
          onRollback={() => runAction('rollback')}
        />
      )}
    </div>
  )
}
