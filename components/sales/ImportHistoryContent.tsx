'use client'

import { useEffect, useState, useMemo } from 'react'
import Link from 'next/link'
import { Trash2, Loader2, AlertCircle, RefreshCw } from 'lucide-react'
import { getImportHistory, deleteSalesBatch, type ImportHistory } from '@/lib/actions/sales'
import { formatDate, formatGHS, formatReportMonth, cn } from '@/lib/utils'
import { PaginationBar, getPageSlice, DEFAULT_PAGE_SIZE } from '@/components/shared/PaginationBar'
import { usePageSize } from '@/hooks/usePageSize'
import { PageToast } from '@/components/shared/PageToast'
import { ConfirmDialog } from '@/components/shared/ConfirmDialog'

type ImportHistoryContentProps = {
  importHref?: string
  emptyCtaLabel?: string
}

export function ImportHistoryContent({
  importHref = '/dashboard/sales/import',
  emptyCtaLabel = 'Import Sales',
}: ImportHistoryContentProps) {
  const [history, setHistory] = useState<ImportHistory[]>([])
  const [loading, setLoading] = useState(true)
  const [deleting, setDeleting] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [toast, setToast] = useState<{ msg: string; type: 'success' | 'error' } | null>(null)
  const [histPage, setHistPage] = useState(1)
  const [histPageSize, setHistPageSize] = usePageSize('sales-import-history', DEFAULT_PAGE_SIZE)
  const [pendingDelete, setPendingDelete] = useState<{ batchId: string; rowCount: number } | null>(null)

  const loadHistory = async () => {
    setLoading(true)
    setError(null)
    try {
      const result = await getImportHistory()
      if (result.success && result.data) {
        setHistory(result.data)
      } else {
        setError(result.error || 'Failed to load import history')
      }
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Failed to load import history')
    } finally {
      setLoading(false)
    }
  }

  const handleDelete = async () => {
    if (!pendingDelete) return
    const { batchId } = pendingDelete

    setDeleting(batchId)
    try {
      const result = await deleteSalesBatch(batchId)
      if (result.success) {
        setHistory((prev) => prev.filter((item) => item.import_batch_id !== batchId))
        setToast({ msg: `Successfully deleted batch ${batchId}`, type: 'success' })
      } else {
        setToast({ msg: result.error || 'Failed to delete batch', type: 'error' })
      }
    } catch (e: unknown) {
      setToast({ msg: e instanceof Error ? e.message : 'Failed to delete batch', type: 'error' })
    } finally {
      setDeleting(null)
      setPendingDelete(null)
    }
  }

  useEffect(() => {
    loadHistory()
  }, [])

  useEffect(() => {
    setHistPage(1)
  }, [history.length])

  const paginatedHistory = useMemo(
    () => getPageSlice(history, histPage, histPageSize),
    [history, histPage, histPageSize]
  )

  return (
    <div className="space-y-6">
      <PageToast
        message={toast?.msg ?? null}
        type={toast?.type}
        onDismiss={() => setToast(null)}
      />

      <div className="flex items-center justify-end">
        <button
          type="button"
          onClick={loadHistory}
          disabled={loading}
          className="btn-secondary"
        >
          <RefreshCw className={cn('w-4 h-4', loading && 'animate-spin')} />
          Refresh
        </button>
      </div>

      {error && (
        <div className="data-card bg-red-50 border-red-200">
          <div className="flex items-center gap-3">
            <AlertCircle className="w-5 h-5 text-red-600 flex-shrink-0" />
            <div>
              <h3 className="font-medium text-red-900">Error</h3>
              <p className="text-red-700 text-sm mt-1">{error}</p>
            </div>
          </div>
        </div>
      )}

      {loading && (
        <div className="data-card text-center py-16">
          <Loader2 className="w-8 h-8 animate-spin text-brand-600 mx-auto mb-4" />
          <p className="text-slate-500">Loading import history…</p>
        </div>
      )}

      {!loading && !error && history.length === 0 && (
        <div className="data-card text-center py-16">
          <div className="w-16 h-16 bg-slate-100 rounded-2xl flex items-center justify-center mx-auto mb-5">
            <AlertCircle className="w-8 h-8 text-slate-400" />
          </div>
          <h2 className="font-display text-xl font-semibold text-slate-900 mb-2">No import history</h2>
          <p className="text-slate-500 mb-6">You haven&apos;t imported any sales data yet.</p>
          <Link href={importHref} className="btn-primary">
            {emptyCtaLabel}
          </Link>
        </div>
      )}

      {!loading && !error && history.length > 0 && (
        <div className="data-card p-0 overflow-hidden">
          <div className="overflow-x-auto data-table-wrapper">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Date / time</th>
                  <th>Supermarket</th>
                  <th>Report month</th>
                  <th>Total rows</th>
                  <th>Total sales</th>
                  <th>Batch ID</th>
                  <th className="text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {paginatedHistory.map((item) => (
                  <tr key={item.import_batch_id}>
                    <td>
                      <div className="text-sm text-slate-900">{formatDate(item.imported_at)}</div>
                      <div className="text-xs text-slate-500">
                        {new Date(item.imported_at).toLocaleTimeString()}
                      </div>
                    </td>
                    <td>
                      <span className="text-sm text-slate-900">{item.chain_names || '—'}</span>
                    </td>
                    <td>
                      <span className="text-sm text-slate-900">
                        {!item.report_month
                          ? '—'
                          : item.report_month_end && item.report_month_end !== item.report_month
                            ? `${formatReportMonth(item.report_month)} – ${formatReportMonth(item.report_month_end)}`
                            : formatReportMonth(item.report_month)}
                      </span>
                    </td>
                    <td>
                      <span className="status-badge border bg-brand-50 text-brand-700 border-brand-200">
                        {item.row_count} rows
                      </span>
                    </td>
                    <td>
                      <span className="text-sm font-medium text-slate-800">{formatGHS(item.total_sales)}</span>
                    </td>
                    <td>
                      <code className="px-2 py-1 bg-slate-100 text-slate-700 text-xs rounded font-mono">
                        {item.import_batch_id}
                      </code>
                    </td>
                    <td className="text-right">
                      <button
                        type="button"
                        onClick={() => setPendingDelete({ batchId: item.import_batch_id, rowCount: item.row_count })}
                        disabled={deleting === item.import_batch_id}
                        className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border border-red-200 text-red-600 text-sm font-medium hover:bg-red-50 transition-colors disabled:opacity-50"
                      >
                        {deleting === item.import_batch_id ? (
                          <>
                            <Loader2 className="w-4 h-4 animate-spin" />
                            Deleting…
                          </>
                        ) : (
                          <>
                            <Trash2 className="w-4 h-4" />
                            Delete
                          </>
                        )}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <PaginationBar
              page={histPage}
              pageSize={histPageSize}
              totalItems={history.length}
              onPageChange={setHistPage}
              onPageSizeChange={setHistPageSize}
            />
          </div>
        </div>
      )}
      <ConfirmDialog
        open={pendingDelete !== null}
        title="Delete this import batch?"
        description={
          pendingDelete
            ? `This permanently removes all ${pendingDelete.rowCount} sales from batch ${pendingDelete.batchId}.`
            : ''
        }
        confirmLabel="Delete batch"
        destructive
        busy={deleting !== null}
        onConfirm={() => void handleDelete()}
        onClose={() => {
          if (!deleting) setPendingDelete(null)
        }}
      />
    </div>
  )
}
