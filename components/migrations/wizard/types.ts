import type { MigrationEntityType, MigrationStatus } from '@/lib/migration/types'

export type MigrationProject = {
  id: string
  name: string
  description: string | null
  status: MigrationStatus
  current_stage: number
  progress_pct: number
  validation_status: string
  dependency_graph: Array<{ entity: string; depends_on: string[]; missing_dependencies?: string[]; rank: number }>
  import_order: string[]
  preview_summary: {
    entities?: Array<Record<string, unknown>>
    delivery_exceptions?: { total: number; no_branch: number; no_transport_cost: number }
    category_changes?: { products_with_category_value: number; new_categories: number }
    financial_discrepancies?: Array<{
      entity_type: string
      category: string
      expected_value: number | null
      actual_value: number | null
      difference: number | null
      severity: 'info' | 'warning' | 'error'
      details?: Record<string, unknown>
    }>
  }
  reconciliation: Record<string, { expected: number; imported: number; status: string }>
  error_count: number
  warning_count: number
  rollback_available: boolean
  files_uploaded: number
  error_summary?: { cancel_reason?: string; cancelled_at?: string; import_error?: string; failed_at?: string }
  last_parsed_at?: string | null
  last_validated_at?: string | null
}

export type MigrationFile = {
  id: string
  original_filename: string
  entity_type: MigrationEntityType | null
  parse_status: string
  row_count: number
  size_bytes: number
}

export type MigrationJob = {
  id: string
  job_type: string
  entity_type: string | null
  status: string
  progress_pct: number
  current_record: number
  total_records: number
  error_message: string | null
}

export type MigrationStagingRow = {
  id: string
  entity_type: string
  row_number: number
  validation_status: string
  errors: Array<{ code: string; message: string }>
  warnings: Array<{ code: string; message: string }>
  infos: Array<{ code: string; message: string }>
  normalized_data: Record<string, unknown>
  corrections: Record<string, unknown>
  intended_action?: string
  production_id?: string | null
}

export type StagingFilter = 'error' | 'warning' | 'issues' | 'skipped'
