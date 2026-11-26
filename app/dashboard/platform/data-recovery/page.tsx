'use client'

import { useCallback, useState } from 'react'
import { cn } from '@/lib/utils'
import { PageToast } from '@/components/shared/PageToast'
import { useToast } from '@/hooks/useToast'
import { apiFetch, apiFetchBody } from '@/lib/api/client'
import { useAsync } from '@/hooks/useAsync'

type DeletedRecord = { id: string; label: string; deleted_at: string }
type TableMeta = { key: string; label: string }

export default function DataRecoveryPage() {
  const [activeTable, setActiveTable] = useState('vendors')
  const [restoring, setRestoring] = useState<string | null>(null)
  const { toast, showToast: showToastMsgFirst, dismissToast } = useToast(4000)
  const showToast = useCallback(
    (type: 'success' | 'error', message: string) => showToastMsgFirst(message, type),
    [showToastMsgFirst]
  )

  const { data, loading, error, setData } = useAsync(async () => {
    const json = await apiFetchBody<{ success: true; data: DeletedRecord[]; available_tables?: TableMeta[] }>(
      `/api/developer/data-recovery?table=${activeTable}`
    )
    return {
      records: json.data,
      tables: json.available_tables ?? [],
    }
  }, [activeTable])
  const records = data?.records ?? []
  const tables = data?.tables ?? []

  const handleRestore = async (id: string) => {
    setRestoring(id)
    try {
      await apiFetch('/api/developer/data-recovery/restore', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ table: activeTable, id }),
      })
      showToast('success', 'Record restored successfully.')
      setData(prev => (prev ? { ...prev, records: prev.records.filter(r => r.id !== id) } : prev))
    } catch (e) {
      showToast('error', e instanceof Error ? e.message : 'Network error')
    } finally { setRestoring(null) }
  }

  const fmtDate = (d: string) => new Date(d).toLocaleString()

  return (
    <div className="page-container">
      <PageToast message={toast?.message ?? null} type={toast?.type} onDismiss={dismissToast} />

      <div>
        <h1 className="text-xl font-bold text-slate-900">Data Recovery</h1>
        <p className="text-sm text-slate-500 mt-0.5">Restore soft-deleted records from the recovery bin</p>
      </div>

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">{error}</div>
      )}

      {/* Warning banner */}
      <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 text-sm text-amber-800">
        <strong>Caution:</strong> Restoring records makes them visible and active again. Ensure related data is consistent before restoring.
      </div>

      {/* Table selector */}
      <div className="flex gap-2 flex-wrap">
        {tables.map(t => (
          <button
            key={t.key}
            onClick={() => setActiveTable(t.key)}
            className={cn('px-4 py-2 rounded-lg text-sm font-medium border transition',
              activeTable === t.key
                ? 'bg-violet-600 text-white border-violet-600'
                : 'bg-white text-slate-600 border-slate-200 hover:border-violet-300'
            )}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Records */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 text-xs text-slate-500 uppercase">
            <tr>
              {['ID / Name','Deleted At','Action'].map(h => <th key={h} className="px-4 py-3 text-left font-semibold">{h}</th>)}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {loading ? (
              <tr><td colSpan={3} className="py-10 text-center text-slate-400">Loading…</td></tr>
            ) : error && records.length === 0 ? (
              <tr><td colSpan={3} className="py-10 text-center text-slate-400">Could not load deleted records.</td></tr>
            ) : records.length === 0 ? (
              <tr><td colSpan={3} className="py-10 text-center text-slate-400">No deleted records in this category.</td></tr>
            ) : records.map(rec => (
              <tr key={rec.id} className="hover:bg-slate-50">
                <td className="px-4 py-3">
                  <p className="font-medium text-slate-800 text-xs truncate max-w-xs">{rec.label ?? rec.id}</p>
                  <p className="font-mono text-xs text-slate-400">{rec.id}</p>
                </td>
                <td className="px-4 py-3 text-xs text-slate-500">{fmtDate(rec.deleted_at)}</td>
                <td className="px-4 py-3">
                  <button
                    onClick={() => handleRestore(rec.id)}
                    disabled={restoring === rec.id}
                    className="btn-secondary text-xs disabled:opacity-50"
                  >
                    {restoring === rec.id ? 'Restoring…' : 'Restore'}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}

