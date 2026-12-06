import type { Pool } from 'pg'
import { buildDependencyGraph, ENTITY_PRODUCTION_TABLE } from '@/lib/migration/entities'
import { listMigrationFiles } from '@/lib/migration/files'
import { parseAllActiveFiles } from '@/lib/migration/parse'
import { validateMigrationStaging } from '@/lib/migration/validate'
import { claimNextJob, updateJobProgress } from '@/lib/migration/jobs'
import { importStagingRow, IDEMPOTENT_ENTITIES } from '@/lib/migration/writers'
import { updateMigrationProject, getMigrationProject, isMigrationAborted } from '@/lib/migration/projects'
import { writeMigrationAudit } from '@/lib/migration/audit'
import type { MigrationEntityType } from '@/lib/migration/types'
import { refreshFinancialDiscrepancies } from '@/lib/migration/financial-integrity'
import { clearProvenanceForMigration, prefetchProvenance } from '@/lib/migration/provenance'
import { migrationProgressForStage } from '@/lib/migration/lifecycle'

/**
 * Row count per entity's backing production table — lets buildDependencyGraph() tell "this
 * dependency wasn't uploaded this time, but it already happened historically" apart from "never
 * recorded anywhere", e.g. a Deliveries file staged with zero Receiving records (intakes) on
 * record anywhere is very likely an out-of-order upload, not a legitimate incremental migration.
 */
async function getProductionEntityCounts(pool: Pool): Promise<Partial<Record<MigrationEntityType, number>>> {
  const entries = Object.entries(ENTITY_PRODUCTION_TABLE) as Array<[MigrationEntityType, string]>
  const counted = await Promise.all(
    entries.map(async ([entity, table]) => {
      try {
        const { rows } = await pool.query(`SELECT COUNT(*)::int AS c FROM public.${table}`)
        return [entity, rows[0]?.c ?? 0] as const
      } catch {
        // Table missing/renamed shouldn't break analysis — just skip it (treated as "unknown").
        return [entity, undefined] as const
      }
    })
  )
  return Object.fromEntries(counted.filter(([, c]) => c !== undefined)) as Partial<Record<MigrationEntityType, number>>
}

async function runAnalyse(pool: Pool, migrationId: string, actorId?: string | null) {
  await updateMigrationProject(pool, migrationId, { status: 'analysing', current_stage: 3 }, actorId)
  const files = await listMigrationFiles(pool, migrationId)
  const byEntity = new Map<MigrationEntityType, string[]>()
  for (const f of files) {
    if (!f.entity_type) continue
    const list = byEntity.get(f.entity_type) ?? []
    list.push(f.id)
    byEntity.set(f.entity_type, list)
  }
  const present = [...byEntity.entries()].map(([entity, file_ids]) => ({ entity, file_ids }))
  const productionCounts = await getProductionEntityCounts(pool)
  const { graph, importOrder } = buildDependencyGraph(present, productionCounts)
  await updateMigrationProject(
    pool,
    migrationId,
    {
      dependency_graph: graph,
      import_order: importOrder,
      current_stage: 3,
      wizard_state: { stage: 3, analysed_at: new Date().toISOString(), import_order: importOrder },
      progress_pct: 15,
    },
    actorId,
    'migration.analysed'
  )
  return { graph, importOrder }
}

async function runParse(pool: Pool, migrationId: string, actorId?: string | null) {
  await updateMigrationProject(pool, migrationId, { status: 'analysing', current_stage: 3 }, actorId)
  const results = await parseAllActiveFiles(pool, migrationId, actorId)
  // Parsing deletes and re-inserts every staging row (validation_status resets to 'pending'),
  // so record when it happened — needsRevalidation() compares this against last_validated_at
  // to block Approve/Start Import on stale data instead of silently importing nothing.
  await updateMigrationProject(pool, migrationId, { last_parsed_at: new Date().toISOString() }, actorId)
  await runAnalyse(pool, migrationId, actorId)
  return results
}

async function runImportChunk(pool: Pool, jobId: string, migrationId: string, entityType: MigrationEntityType) {
  const project = await getMigrationProject(pool, migrationId)
  if (!project || isMigrationAborted(project)) {
    await updateJobProgress(pool, jobId, {
      status: 'cancelled',
      error_message: 'Migration was cancelled',
    })
    return { done: true, processed: 0, cancelled: true }
  }

  const jobRes = await pool.query(`SELECT * FROM public.migration_jobs WHERE id = $1`, [jobId])
  const job = jobRes.rows[0]
  const chunkSize = Number(job.chunk_size || 250)
  const cursor = Number(job.last_cursor || 0)

  const { rows } = await pool.query(
    `SELECT id, normalized_data, resolved_refs, corrections, intended_action, production_id, row_number, file_id
     FROM public.migration_staging_rows
     WHERE migration_id = $1
       AND entity_type = $2
       AND production_id IS NULL
       AND validation_status IN ('valid','warning','corrected')
       AND intended_action <> 'skip'
       AND row_number > $3
     ORDER BY row_number ASC
     LIMIT $4`,
    [migrationId, entityType, cursor, chunkSize]
  )

  if (!rows.length) {
    await updateJobProgress(pool, jobId, {
      status: 'completed',
      progress_pct: 100,
      result_summary: { done: true },
    })
    return { done: true, processed: 0 }
  }

  const fileIds = [...new Set(rows.map((r) => r.file_id).filter(Boolean))]
  const fileMeta = new Map<string, { checksum: string; sheet: string }>()
  if (fileIds.length) {
    const { rows: fileRows } = await pool.query(
      `SELECT id, checksum_sha256, sheet_names FROM public.migration_files WHERE id = ANY($1::uuid[])`,
      [fileIds]
    )
    for (const f of fileRows) {
      fileMeta.set(String(f.id), {
        checksum: String(f.checksum_sha256 ?? f.id),
        sheet: Array.isArray(f.sheet_names) && f.sheet_names[0] ? String(f.sheet_names[0]) : '',
      })
    }
  }

  const client = await pool.connect()
  let lastRow = cursor
  let created = 0
  let updated = 0
  let skipped = 0
  const productionIds: string[] = []

  try {
    await client.query('BEGIN')

    // Idempotency ledger: one lookup for the whole chunk instead of one per row.
    let provenancePrefetch: Map<string, string | null> | undefined
    if (IDEMPOTENT_ENTITIES.has(entityType)) {
      const keys = rows.flatMap((r) => {
        const meta = r.file_id ? fileMeta.get(String(r.file_id)) : undefined
        return meta
          ? [{ sourceFileChecksum: meta.checksum, sourceSheet: meta.sheet, sourceRowNumber: Number(r.row_number) }]
          : []
      })
      provenancePrefetch = await prefetchProvenance(client, entityType, keys)
    }

    // Staging rows are marked imported in one statement after the loop (same transaction) rather
    // than one UPDATE per row.
    const importedStagingIds: string[] = []
    const importedProductionIds: string[] = []

    for (const row of rows) {
      try {
        const result = await importStagingRow(
          client,
          entityType,
          {
            id: row.id,
            file_id: row.file_id ?? null,
            row_number: Number(row.row_number),
            normalized_data: row.normalized_data,
            resolved_refs: row.resolved_refs ?? {},
            corrections: row.corrections ?? {},
            intended_action: row.intended_action,
            production_id: row.production_id,
          },
          {
            migrationId,
            batchTag: jobId.slice(0, 8),
            actorId: project?.approved_by ?? project?.created_by ?? null,
            fileMeta,
            provenancePrefetch,
          }
        )
        if (result.action === 'create') created++
        if (result.action === 'update') updated++
        if (result.action === 'skip') skipped++
        if (result.productionId) {
          productionIds.push(result.productionId)
          importedStagingIds.push(row.id)
          importedProductionIds.push(result.productionId)
        }
        lastRow = row.row_number
      } catch (e) {
        // Opening balances policy skip
        if (e instanceof Error && e.message === 'OPENING_BALANCES_REQUIRE_EXPLICIT_POLICY') {
          skipped++
          lastRow = row.row_number
          continue
        }
        throw e
      }
    }

    if (importedStagingIds.length) {
      await client.query(
        `UPDATE public.migration_staging_rows AS t
         SET production_id = v.production_id, imported_at = now(), import_phase = $3, updated_at = now()
         FROM unnest($1::uuid[], $2::uuid[]) AS v(id, production_id)
         WHERE t.id = v.id`,
        [importedStagingIds, importedProductionIds, entityType]
      )
    }

    await client.query(
      `INSERT INTO public.migration_phase_results
        (migration_id, phase, entity_type, expected_count, imported_count, updated_count, skipped_count, status, production_ids, started_at, completed_at)
       VALUES ($1,'import',$2,$3,$4,$5,$6,'balanced',$7::uuid[], now(), now())
       ON CONFLICT (migration_id, phase, entity_type) DO UPDATE SET
         imported_count = public.migration_phase_results.imported_count + EXCLUDED.imported_count,
         updated_count = public.migration_phase_results.updated_count + EXCLUDED.updated_count,
         skipped_count = public.migration_phase_results.skipped_count + EXCLUDED.skipped_count,
         production_ids = public.migration_phase_results.production_ids || EXCLUDED.production_ids,
         completed_at = now()`,
      [migrationId, entityType, rows.length, created, updated, skipped, productionIds]
    )

    await client.query('COMMIT')
  } catch (e) {
    await client.query('ROLLBACK')
    throw e
  } finally {
    client.release()
  }

  const total = Number(job.total_records) || 1
  const current = Math.min(total, Number(job.current_record || 0) + rows.length)
  const pct = Math.min(99, Math.round((current / total) * 1000) / 10)

  const afterProject = await getMigrationProject(pool, migrationId)
  if (!afterProject || isMigrationAborted(afterProject)) {
    await updateJobProgress(pool, jobId, {
      current_record: current,
      progress_pct: pct,
      last_cursor: String(lastRow),
      status: 'cancelled',
      error_message: 'Migration was cancelled',
    })
    return { done: true, processed: rows.length, cancelled: true }
  }

  await updateJobProgress(pool, jobId, {
    current_record: current,
    progress_pct: pct,
    last_cursor: String(lastRow),
    status: 'queued', // re-queue for next chunk
  })

  // unlock so claim can pick again
  await pool.query(
    `UPDATE public.migration_jobs SET status = 'queued', locked_at = NULL, locked_by = NULL WHERE id = $1`,
    [jobId]
  )

  return { done: false, processed: rows.length }
}

async function runReconcile(pool: Pool, migrationId: string) {
  const { rows } = await pool.query(
    `SELECT entity_type,
            COUNT(*) AS total,
            COUNT(*) FILTER (
              WHERE validation_status IN ('valid','warning','corrected') AND intended_action <> 'skip'
            ) AS expected,
            COUNT(*) FILTER (
              WHERE validation_status IN ('valid','warning','corrected') AND intended_action = 'skip'
            ) AS skipped,
            COUNT(*) FILTER (WHERE production_id IS NOT NULL) AS imported
     FROM public.migration_staging_rows
     WHERE migration_id = $1
     GROUP BY entity_type`,
    [migrationId]
  )

  const reconciliation: Record<string, unknown> = {}
  // Defaulting this to `true` was itself an instance of the same bug: if a migration somehow
  // reaches Reconcile with zero staging rows at all (nothing ever parsed/uploaded), the loop
  // below never runs and an empty reconciliation object would still read as "balanced" ->
  // "completed". Zero data is never a completed migration.
  let allBalanced = rows.length > 0
  for (const r of rows) {
    const total = Number(r.total)
    const expected = Number(r.expected)
    const skipped = Number(r.skipped)
    const imported = Number(r.imported)
    // A migration with staged rows that were never validated (expected === 0 despite rows
    // existing) must never read as "balanced" — that is exactly the bug where Start Import
    // finds nothing eligible, enqueues no import jobs, and the migration falsely completes
    // having imported zero rows. Distinguish it explicitly from a genuine 0-expected/0-imported
    // no-op (which can't occur here since GROUP BY only returns entities with staged rows).
    // Rows deliberately skipped (cancelled reversal pairs, admin exclusions) are validated rows that
    // are never imported, so they are not expected; but if *nothing* is eligible and the rest of the
    // rows are not all accounted for as skipped, the data was never validated.
    const status =
      total > 0 && expected === 0 && skipped < total
        ? 'unvalidated'
        : expected === imported
          ? 'balanced'
          : 'mismatch'
    if (status !== 'balanced') allBalanced = false
    reconciliation[r.entity_type] = { total, expected, skipped, imported, status }
  }

  await updateMigrationProject(pool, migrationId, {
    reconciliation,
    status: allBalanced ? 'completed' : 'verifying',
    current_stage: allBalanced ? 10 : 9,
    progress_pct: allBalanced ? 100 : 95,
    rollback_available: true,
    completed_at: allBalanced ? new Date().toISOString() : null,
    wizard_state: { stage: allBalanced ? 10 : 9, reconciled_at: new Date().toISOString() },
  })

  return { reconciliation, allBalanced }
}

export async function runRollback(pool: Pool, migrationId: string, actorId?: string | null) {
  const client = await pool.connect()
  try {
    await client.query('BEGIN')
    // Soft-delete imported sales/payouts/returns/intakes/deliveries by production ids from phase results
    const { rows: phases } = await client.query(
      `SELECT entity_type, production_ids FROM public.migration_phase_results WHERE migration_id = $1`,
      [migrationId]
    )

    const softDeleteTables: Partial<Record<MigrationEntityType, string>> = {
      sales: 'sales',
      payouts: 'payouts',
      returns: 'product_returns',
      intakes: 'intakes',
      deliveries: 'delivery_runs',
      products: 'products',
      vendors: 'vendors',
      supermarkets: 'supermarkets',
    }

    let affected = 0
    for (const phase of phases) {
      const ids: string[] = phase.production_ids ?? []
      if (!ids.length) continue
      const entity = phase.entity_type as MigrationEntityType
      const table = softDeleteTables[entity]
      if (table) {
        const res = await client.query(
          `UPDATE public.${table} SET deleted_at = now() WHERE id = ANY($1::uuid[]) AND deleted_at IS NULL`,
          [ids]
        )
        affected += res.rowCount ?? 0
      }
      if (entity === 'deductions') {
        const res = await client.query(`DELETE FROM public.vendor_deductions WHERE id = ANY($1::uuid[])`, [ids])
        affected += res.rowCount ?? 0
      }
      // Categories have no deleted_at column. Only hard-delete rows this migration created
      // AND that no surviving (non-deleted) product still references — never remove a
      // category that is in use, even if this migration happened to create it.
      if (entity === 'categories') {
        const res = await client.query(
          `DELETE FROM public.categories c
           WHERE c.id = ANY($1::uuid[])
             AND NOT EXISTS (
               SELECT 1 FROM public.products p
               WHERE p.deleted_at IS NULL AND lower(trim(p.category)) = lower(trim(c.name))
             )`,
          [ids]
        )
        affected += res.rowCount ?? 0
      }
    }

    // Restore previous product categories exactly as they were before this migration
    // touched them — never leave a product with a NULL/blank category on rollback.
    const { rows: categoryChanges } = await client.query(
      `SELECT id, product_id, previous_category
       FROM public.migration_category_changes
       WHERE migration_id = $1 AND rolled_back_at IS NULL
       ORDER BY changed_at DESC`,
      [migrationId]
    )
    const restoredProducts = new Set<string>()
    for (const change of categoryChanges) {
      if (restoredProducts.has(change.product_id)) continue // most-recent change per product wins
      restoredProducts.add(change.product_id)
      await client.query(
        `UPDATE public.products SET category = $2, updated_at = now()
         WHERE id = $1 AND deleted_at IS NULL`,
        [change.product_id, change.previous_category]
      )
    }
    if (categoryChanges.length) {
      await client.query(
        `UPDATE public.migration_category_changes SET rolled_back_at = now()
         WHERE migration_id = $1 AND rolled_back_at IS NULL`,
        [migrationId]
      )
      affected += restoredProducts.size
    }

    await client.query(
      `UPDATE public.migration_staging_rows SET production_id = NULL, imported_at = NULL WHERE migration_id = $1`,
      [migrationId]
    )
    // Rolled-back production rows are soft-deleted, so the idempotency ledger must not
    // keep claiming "already migrated" — otherwise a legitimate re-import after fixing
    // the source data would be silently skipped forever.
    await clearProvenanceForMigration(client, migrationId)
    await client.query(
      `INSERT INTO public.migration_rollback_log (migration_id, scope, rows_affected, details, performed_by)
       VALUES ($1,'full',$2,$3::jsonb,$4)`,
      [migrationId, affected, JSON.stringify({ phases: phases.length, categories_restored: restoredProducts.size }), actorId ?? null]
    )
    await client.query('COMMIT')
  } catch (e) {
    await client.query('ROLLBACK')
    throw e
  } finally {
    client.release()
  }

  await updateMigrationProject(pool, migrationId, {
    status: 'rolled_back',
    rollback_available: false,
    current_stage: 10,
    progress_pct: 100,
  }, actorId, 'migration.rolled_back')
}

/**
 * Process up to `maxJobs` claimed jobs. Safe to call repeatedly (resume).
 */
export async function processMigrationJobs(pool: Pool, opts?: { maxJobs?: number; workerId?: string }) {
  const maxJobs = opts?.maxJobs ?? 3
  const workerId = opts?.workerId ?? `worker-${process.pid}`
  const results = []

  for (let i = 0; i < maxJobs; i++) {
    const job = await claimNextJob(pool, workerId)
    if (!job) break

    const project = await getMigrationProject(pool, job.migration_id)
    if (!project || isMigrationAborted(project)) {
      await updateJobProgress(pool, job.id, {
        status: 'cancelled',
        error_message: 'Migration was cancelled',
      })
      results.push({ jobId: job.id, type: job.job_type, cancelled: true })
      continue
    }

    try {
      if (job.job_type === 'analyse') {
        const r = await runAnalyse(pool, job.migration_id)
        await updateJobProgress(pool, job.id, { status: 'completed', progress_pct: 100, result_summary: r as unknown as Record<string, unknown> })
      } else if (job.job_type === 'parse') {
        const r = await runParse(pool, job.migration_id)
        await updateJobProgress(pool, job.id, { status: 'completed', progress_pct: 100, result_summary: { files: r.length } })
      } else if (job.job_type === 'validate') {
        const r = await validateMigrationStaging(pool, job.migration_id)
        await updateJobProgress(pool, job.id, { status: 'completed', progress_pct: 100, result_summary: r })
      } else if (job.job_type === 'import') {
        await updateMigrationProject(pool, job.migration_id, { status: 'importing', current_stage: 8 })
        const entity = job.entity_type
        if (!entity) throw new Error('Import job missing entity_type')

        // Set total if needed
        if (!job.total_records) {
          const { rows } = await pool.query(
            `SELECT COUNT(*)::int AS c FROM public.migration_staging_rows
             WHERE migration_id = $1 AND entity_type = $2 AND production_id IS NULL
               AND validation_status IN ('valid','warning','corrected')
               AND intended_action <> 'skip'`,
            [job.migration_id, entity]
          )
          await updateJobProgress(pool, job.id, { total_records: rows[0].c })
        }

        const chunk = await runImportChunk(pool, job.id, job.migration_id, entity)
        results.push({ jobId: job.id, type: job.job_type, ...chunk })
        continue
      } else if (job.job_type === 'reconcile') {
        const r = await runReconcile(pool, job.migration_id)
        await updateJobProgress(pool, job.id, { status: 'completed', progress_pct: 100, result_summary: r as unknown as Record<string, unknown> })
      } else if (job.job_type === 'rollback') {
        await runRollback(pool, job.migration_id)
        await updateJobProgress(pool, job.id, { status: 'completed', progress_pct: 100 })
      }

      results.push({ jobId: job.id, type: job.job_type, done: true })
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'Job failed'
      await updateJobProgress(pool, job.id, { status: 'failed', error_message: msg })
      const failedProject = await getMigrationProject(pool, job.migration_id)
      await updateMigrationProject(pool, job.migration_id, {
        status: 'failed',
        error_summary: {
          ...(failedProject?.error_summary ?? {}),
          import_error: msg,
          failed_job_id: job.id,
          failed_job_type: job.job_type,
          failed_at: new Date().toISOString(),
        },
      })
      await writeMigrationAudit(pool, {
        migrationId: job.migration_id,
        action: 'migration.job_failed',
        details: { job_id: job.id, error: msg },
      })
      results.push({ jobId: job.id, type: job.job_type, error: msg })
    }
  }

  return results
}

/**
 * DELIVERY EXCEPTIONS + PRODUCT CATEGORY CHANGES, computed from staged (not-yet-committed)
 * rows so admins see them before approving the import — never a surprise after commit.
 */
async function buildDeliveryExceptionsPreview(pool: Pool, migrationId: string) {
  const { rows: deliveryRows } = await pool.query(
    `SELECT id, normalized_data, corrections
     FROM public.migration_staging_rows
     WHERE migration_id = $1 AND entity_type = 'deliveries'
       AND validation_status IN ('valid','warning','corrected') AND intended_action <> 'skip'`,
    [migrationId]
  )
  let noBranch = 0
  let noTransportCost = 0
  for (const row of deliveryRows) {
    const d = { ...(row.normalized_data as object), ...(row.corrections as object) } as Record<string, unknown>
    const branch = String(d.branch ?? '').trim()
    const supermarketName = String(d.supermarket_name ?? d.name ?? d.store ?? '').trim()
    if (!branch && !supermarketName) noBranch++
    const tc = d.transport_cost
    if (tc == null || String(tc).trim() === '') noTransportCost++
  }
  return { total: deliveryRows.length, no_branch: noBranch, no_transport_cost: noTransportCost }
}

async function buildCategoryChangesPreview(pool: Pool, migrationId: string) {
  const { rows: productRows } = await pool.query(
    `SELECT id, normalized_data, corrections
     FROM public.migration_staging_rows
     WHERE migration_id = $1 AND entity_type = 'products'
       AND validation_status IN ('valid','warning','corrected') AND intended_action <> 'skip'`,
    [migrationId]
  )
  const { rows: categoryRows } = await pool.query(
    `SELECT id FROM public.migration_staging_rows
     WHERE migration_id = $1 AND entity_type = 'categories'
       AND validation_status IN ('valid','warning','corrected') AND intended_action <> 'skip'`,
    [migrationId]
  )

  const { rows: existingCategories } = await pool.query(`SELECT lower(name) AS name FROM public.categories`)
  const knownNames = new Set(existingCategories.map((r: { name: string }) => r.name))

  let willChange = 0
  let newCategories = 0
  const seenNewCategoryNames = new Set<string>()
  for (const row of productRows) {
    const d = { ...(row.normalized_data as object), ...(row.corrections as object) } as Record<string, unknown>
    const incoming = String(d.category ?? '').trim()
    if (!incoming) continue
    const normalized = incoming.replace(/\s+/g, ' ').toLowerCase()
    if (!knownNames.has(normalized) && !seenNewCategoryNames.has(normalized)) {
      seenNewCategoryNames.add(normalized)
      newCategories++
    }
    // Whether this specific product's category actually *changes* can only be known once
    // matched against production; this preview count is "products supplying a category
    // value", a conservative upper bound surfaced alongside the exact per-row detail
    // available in the correction workspace.
    willChange++
  }

  return {
    products_with_category_value: willChange,
    new_categories: newCategories + categoryRows.length,
  }
}

export async function buildPreviewSummary(pool: Pool, migrationId: string) {
  const { rows } = await pool.query(
    `SELECT entity_type,
            COUNT(*) AS total,
            COUNT(*) FILTER (WHERE intended_action = 'create') AS to_create,
            COUNT(*) FILTER (WHERE intended_action = 'update') AS to_update,
            COUNT(*) FILTER (WHERE intended_action = 'skip') AS to_skip,
            COUNT(*) FILTER (WHERE validation_status = 'error') AS errors,
            COUNT(*) FILTER (WHERE validation_status = 'warning') AS warnings
     FROM public.migration_staging_rows
     WHERE migration_id = $1
     GROUP BY entity_type`,
    [migrationId]
  )
  const project = await getMigrationProject(pool, migrationId)
  const deliveryExceptions = await buildDeliveryExceptionsPreview(pool, migrationId)
  const categoryChanges = await buildCategoryChangesPreview(pool, migrationId)
  const financialDiscrepancies = await refreshFinancialDiscrepancies(pool, migrationId)
  const summary = {
    entities: rows,
    import_order: project?.import_order ?? [],
    delivery_exceptions: deliveryExceptions,
    category_changes: categoryChanges,
    financial_discrepancies: financialDiscrepancies,
    generated_at: new Date().toISOString(),
  }
  await updateMigrationProject(pool, migrationId, {
    preview_summary: summary,
    current_stage: 6,
    progress_pct: migrationProgressForStage(6, project?.status),
    wizard_state: { stage: 6, preview_at: summary.generated_at },
  })
  return summary
}
