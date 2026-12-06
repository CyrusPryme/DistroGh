import { NextResponse } from 'next/server'
import { getDbPool } from '@/lib/db'
import { apiError } from '@/lib/api/respond'
import { requirePermission } from '@/lib/auth/require'
import { enqueueJob, listJobs, cancelMigrationJobs, resetFailedMigrationJobs } from '@/lib/migration/jobs'
import { buildPreviewSummary, processMigrationJobs } from '@/lib/migration/process'
import { getMigrationProject, updateMigrationProject, isMigrationWorkBlocked, isMigrationTerminal, prepareMigrationRetry, canRestartMigration } from '@/lib/migration/projects'
import { clearMigrationUploads } from '@/lib/migration/files'
import { needsMigrationRetry, needsRevalidation, migrationProgressForStage } from '@/lib/migration/lifecycle'
import { CANONICAL_IMPORT_ORDER } from '@/lib/migration/entities'
import type { MigrationEntityType } from '@/lib/migration/types'
import { writeMigrationAudit } from '@/lib/migration/audit'
import { countStagingRowsMissingProductId, validateMigrationStaging } from '@/lib/migration/validate'

type Action =
  | 'analyse'
  | 'parse'
  | 'validate'
  | 'preview'
  | 'approve'
  | 'start_import'
  | 'reconcile'
  | 'rollback'
  | 'cancel'
  | 'restart'
  | 'archive'
  | 'process'
  | 'correct_row'
  | 'exclude_row'
  | 'include_row'

export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const session = await requirePermission('historical_migrations', 'update')
    const { id } = await ctx.params
    const body = await req.json()
    const action = String(body.action || '') as Action
    const pool = getDbPool()
    const project = await getMigrationProject(pool, id)
    if (!project) return NextResponse.json({ success: false, error: 'Not found' }, { status: 404 })

    if (action !== 'cancel' && action !== 'restart' && isMigrationWorkBlocked(project)) {
      return NextResponse.json(
        { success: false, error: 'Migration is no longer active' },
        { status: 400 }
      )
    }

    if (action === 'correct_row') {
      const rowId = String(body.row_id || '')
      const corrections = body.corrections || {}
      const resolved_refs = body.resolved_refs || {}
      await pool.query(
        `UPDATE public.migration_staging_rows
         SET corrections = corrections || $2::jsonb,
             resolved_refs = resolved_refs || $3::jsonb,
             validation_status = 'corrected',
             updated_at = now()
         WHERE id = $1 AND migration_id = $4`,
        [rowId, JSON.stringify(corrections), JSON.stringify(resolved_refs), id]
      )
      await writeMigrationAudit(pool, {
        migrationId: id,
        actorId: session.user_id,
        action: 'migration.row_corrected',
        stage: 5,
        details: { row_id: rowId },
      })
      return NextResponse.json({ success: true })
    }

    if (action === 'exclude_row' || action === 'include_row') {
      const rowId = String(body.row_id || '')
      const exclude = action === 'exclude_row'
      // Already-imported rows are history, not something to exclude from an import.
      const res = await pool.query(
        exclude
          ? `UPDATE public.migration_staging_rows
             SET corrections = corrections || '{"__exclude": true}'::jsonb, updated_at = now()
             WHERE id = $1 AND migration_id = $2 AND production_id IS NULL`
          : `UPDATE public.migration_staging_rows
             SET corrections = corrections - '__exclude', updated_at = now()
             WHERE id = $1 AND migration_id = $2 AND production_id IS NULL`,
        [rowId, id]
      )
      if (!res.rowCount) {
        return NextResponse.json(
          { success: false, error: 'Row not found, or it has already been imported' },
          { status: 404 }
        )
      }
      await writeMigrationAudit(pool, {
        migrationId: id,
        actorId: session.user_id,
        action: exclude ? 'migration.row_excluded' : 'migration.row_included',
        stage: 5,
        details: { row_id: rowId },
      })
      // Counts, error totals and skip state all derive from validation — refresh it now rather
      // than leave the project showing stale numbers until someone remembers to re-validate.
      const result = await validateMigrationStaging(pool, id, session.user_id)
      return NextResponse.json({ success: true, data: result })
    }

    if (action === 'preview') {
      const summary = await buildPreviewSummary(pool, id)
      return NextResponse.json({ success: true, data: summary })
    }

    if (action === 'approve') {
      await requirePermission('historical_migrations', 'approve')
      if (needsRevalidation(project)) {
        return NextResponse.json(
          {
            success: false,
            error:
              'Files were re-parsed after the last successful validation, so the current data has not actually been validated. Run "Validate" again before approving.',
          },
          { status: 400 }
        )
      }
      const updated = await updateMigrationProject(
        pool,
        id,
        {
          status: 'approved',
          current_stage: 7,
          progress_pct: migrationProgressForStage(7, 'approved'),
          approved_by: session.user_id,
          wizard_state: { stage: 7, approved_at: new Date().toISOString() },
        },
        session.user_id,
        'migration.approved'
      )
      return NextResponse.json({ success: true, data: updated })
    }

    if (action === 'cancel') {
      const reason = String(body.reason || '').trim()
      if (!reason) {
        return NextResponse.json(
          { success: false, error: 'Cancellation reason is required' },
          { status: 400 }
        )
      }
      if (isMigrationTerminal(project.status)) {
        return NextResponse.json(
          { success: false, error: 'Migration is already finished' },
          { status: 400 }
        )
      }

      const cancelledJobs = await cancelMigrationJobs(pool, id, reason)
      const cancelledAt = new Date().toISOString()
      const filesRemoved = await clearMigrationUploads(pool, id, session.user_id)
      const previousCancellation = {
        reason,
        cancelled_at: cancelledAt,
        cancelled_by: session.user_id,
        cancelled_at_stage: project.current_stage,
        cancelled_jobs: cancelledJobs,
        files_removed: filesRemoved,
      }
      const updated = await updateMigrationProject(
        pool,
        id,
        {
          status: 'draft',
          current_stage: 2,
          progress_pct: 0,
          validation_status: 'pending',
          error_summary: {
            ...project.error_summary,
            ...previousCancellation,
            cancel_reason: reason,
          },
          wizard_state: {
            ...project.wizard_state,
            stage: 2,
            previous_cancellation: previousCancellation,
            cancel_reason: reason,
            cancelled_at: cancelledAt,
          },
        },
        session.user_id,
        'migration.cancelled'
      )
      await writeMigrationAudit(pool, {
        migrationId: id,
        actorId: session.user_id,
        action: 'migration.failed',
        stage: project.current_stage,
        details: {
          reason,
          cancelled_jobs: cancelledJobs,
          files_removed: filesRemoved,
          previous_status: project.status,
        },
      })
      return NextResponse.json({
        success: true,
        data: { project: updated, cancelled_jobs: cancelledJobs, files_removed: filesRemoved },
      })
    }

    if (action === 'restart') {
      if (!canRestartMigration(project)) {
        return NextResponse.json(
          { success: false, error: 'This migration cannot be reset for a new upload attempt' },
          { status: 400 }
        )
      }
      const updated = await prepareMigrationRetry(pool, id, session.user_id)
      return NextResponse.json({ success: true, data: { project: updated } })
    }

    if (action === 'archive') {
      const updated = await updateMigrationProject(
        pool,
        id,
        { status: 'archived' },
        session.user_id,
        'migration.archived'
      )
      return NextResponse.json({ success: true, data: updated })
    }

    if (action === 'start_import') {
      await requirePermission('historical_migrations', 'approve')
      if (project.status !== 'approved' && project.status !== 'ready') {
        return NextResponse.json(
          { success: false, error: 'Migration must be approved before import' },
          { status: 400 }
        )
      }
      if (needsRevalidation(project)) {
        return NextResponse.json(
          {
            success: false,
            error:
              'Files were re-parsed after the last successful validation, so the current data has not actually been validated. Run "Validate" again before importing.',
          },
          { status: 400 }
        )
      }
      if ((project.error_count ?? 0) > 0) {
        return NextResponse.json(
          {
            success: false,
            error:
              'Validation still has error rows — fix them in Corrections and re-validate before importing.',
          },
          { status: 400 }
        )
      }
      const missingProductRows = await countStagingRowsMissingProductId(pool, id)
      if (missingProductRows > 0) {
        return NextResponse.json(
          {
            success: false,
            error: `${missingProductRows} row(s) are missing a resolvable product — add the products to this migration or production, then re-validate before importing.`,
          },
          { status: 400 }
        )
      }
      const order = (project.import_order.length
        ? project.import_order
        : CANONICAL_IMPORT_ORDER) as MigrationEntityType[]

      let totalEligible = 0
      for (const entity of order) {
        const { rows } = await pool.query(
          `SELECT COUNT(*)::int AS c FROM public.migration_staging_rows
           WHERE migration_id = $1 AND entity_type = $2
             AND production_id IS NULL
             AND validation_status IN ('valid','warning','corrected')
             AND intended_action <> 'skip'`,
          [id, entity]
        )
        totalEligible += rows[0].c
        if (rows[0].c > 0) {
          await enqueueJob(pool, {
            migrationId: id,
            jobType: 'import',
            entityType: entity,
            totalRecords: rows[0].c,
            actorId: session.user_id,
          })
        }
      }

      // Previously this proceeded regardless, enqueueing only a 'reconcile' job — which then
      // read "0 expected / 0 imported" as "balanced" and marked the whole migration "completed"
      // despite importing nothing. Fail loudly instead of a silent, invisible no-op.
      if (totalEligible === 0) {
        return NextResponse.json(
          {
            success: false,
            error:
              'No valid rows are ready to import — every staged row is either pending, in error, skipped, or already imported. Re-check validation before importing.',
          },
          { status: 400 }
        )
      }

      await enqueueJob(pool, { migrationId: id, jobType: 'reconcile', actorId: session.user_id })
      await updateMigrationProject(pool, id, {
        status: 'importing',
        current_stage: 8,
        progress_pct: 5,
      })
      processMigrationJobs(pool, { maxJobs: 5 }).catch(() => {})
      return NextResponse.json({ success: true, data: { jobs: await listJobs(pool, id) } })
    }

    if (action === 'process') {
      if (project.status === 'failed' && project.error_summary?.import_error && !project.error_summary?.cancel_reason) {
        await resetFailedMigrationJobs(pool, id)
        await updateMigrationProject(pool, id, {
          status: 'importing',
          current_stage: 8,
          error_summary: {
            ...project.error_summary,
            import_error: null,
            last_retry_at: new Date().toISOString(),
          },
        })
      }
      const results = await processMigrationJobs(pool, { maxJobs: Number(body.max_jobs || 5) })
      return NextResponse.json({ success: true, data: results })
    }

    const jobTypeMap: Record<string, 'analyse' | 'parse' | 'validate' | 'reconcile' | 'rollback'> = {
      analyse: 'analyse',
      parse: 'parse',
      validate: 'validate',
      reconcile: 'reconcile',
      rollback: 'rollback',
    }
    const jobType = jobTypeMap[action]
    if (!jobType) {
      return NextResponse.json({ success: false, error: `Unknown action: ${action}` }, { status: 400 })
    }

    if (jobType === 'rollback') {
      await requirePermission('historical_migrations', 'manage')
    }

    const job = await enqueueJob(pool, {
      migrationId: id,
      jobType,
      actorId: session.user_id,
    })
    // analyse/parse/validate/reconcile/rollback are single-pass jobs sized to one migration's
    // worth of staged rows (unlike 'import', which is intentionally chunked and left async for
    // the client-side poller to drive). Firing this off without awaiting it used to let the
    // response return — and the UI reload right after it — before the job had actually finished,
    // so a staging-eligibility check running immediately afterwards (e.g. Start Import) could see
    // pre-validation state and report "0 eligible rows" even though validation was about to
    // succeed moments later. Await it so the response reflects the real, finished state.
    await processMigrationJobs(pool, { maxJobs: 3 }).catch(() => {})
    const freshProject = await getMigrationProject(pool, id)
    return NextResponse.json({ success: true, data: freshProject ?? job })
  } catch (e) {
    return apiError(e, 'Migration action failed')
  }
}
