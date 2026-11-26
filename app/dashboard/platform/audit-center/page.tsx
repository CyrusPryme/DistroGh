'use client'

import React, { useEffect, useRef, useState } from 'react'
import { formatNumber } from '@/lib/utils'
import { apiFetchBody } from '@/lib/api/client'
import { useAsync } from '@/hooks/useAsync'
import { usePageSize } from '@/hooks/usePageSize'

const LIMIT_OPTIONS = [50, 100, 200]

type AuditLog = {
  id: string
  actor_id?: string
  actor_email?: string
  actor_role?: string
  action: string
  module?: string
  target_id?: string
  target_label?: string
  ip_address?: string
  metadata?: Record<string, unknown>
  created_at: string
}

type AuditResponse = {
  success: true
  data: AuditLog[]
  meta?: { total: number }
  filters?: { modules: string[]; actions: string[] }
}

export default function AuditCenterPage() {
  const [page, setPage] = useState(1)
  const [searchInput, setSearchInput] = useState('')
  const [search, setSearch] = useState('')
  const [module, setModule] = useState('')
  const [action, setAction] = useState('')
  const [dateFrom, setDateFrom] = useState('')
  const [dateTo, setDateTo] = useState('')
  const [expanded, setExpanded] = useState<string | null>(null)
  const [perPage, setPerPage] = usePageSize('audit-center', 50)
  const searchTimer = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => () => {
    if (searchTimer.current) clearTimeout(searchTimer.current)
  }, [])

  const { data, loading, error } = useAsync(async () => {
    const params = new URLSearchParams({
      page: String(page),
      limit: String(perPage),
      ...(search && { search }),
      ...(module && { module }),
      ...(action && { action }),
      ...(dateFrom && { date_from: dateFrom }),
      ...(dateTo && { date_to: dateTo }),
    })
    return apiFetchBody<AuditResponse>(`/api/admin/audit-logs?${params}`)
  }, [page, perPage, search, module, action, dateFrom, dateTo])

  const logs = data?.data ?? []
  const total = data?.meta?.total ?? 0
  const modules = data?.filters?.modules ?? []
  const actions = data?.filters?.actions ?? []

  const handleSearch = (v: string) => {
    setSearchInput(v)
    if (searchTimer.current) clearTimeout(searchTimer.current)
    searchTimer.current = setTimeout(() => {
      setSearch(v)
      setPage(1)
    }, 300)
  }

  const setFilter = (setter: (value: string) => void, value: string) => {
    setter(value)
    setPage(1)
  }

  const exportCSV = () => {
    const header = 'Date,Actor,Role,Action,Module,Target,IP'
    const csv = [header, ...logs.map(l => [
      new Date(l.created_at).toISOString(), l.actor_email ?? '', l.actor_role ?? '',
      l.action, l.module ?? '', l.target_label ?? l.target_id ?? '', l.ip_address ?? ''
    ].map(v => `"${String(v).replace(/"/g, '""')}"`).join(','))].join('\n')
    const a = document.createElement('a')
    a.href = URL.createObjectURL(new Blob([csv]))
    a.download = 'audit-center.csv'
    a.click()
  }

  const fmtDate = (d: string) => new Date(d).toLocaleString()
  const totalPages = Math.ceil(total / perPage)

  return (
    <div className="page-container">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Audit Center</h1>
          <p className="text-sm text-slate-500 mt-0.5">Immutable, fully searchable platform audit trail</p>
        </div>
        <button onClick={exportCSV} className="btn-secondary">Export CSV</button>
      </div>

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">{error}</div>
      )}

      {/* Filters */}
      <div className="flex flex-wrap gap-3 bg-white p-4 rounded-xl border border-slate-200">
        <input
          value={searchInput}
          onChange={e => handleSearch(e.target.value)}
          placeholder="Search actor, action, target…"
          className="input-base flex-1 min-w-48"
        />
        <select value={module} onChange={e => setFilter(setModule, e.target.value)} className="input-base">
          <option value="">All Modules</option>
          {modules.map(m => <option key={m} value={m}>{m}</option>)}
        </select>
        <select value={action} onChange={e => setFilter(setAction, e.target.value)} className="input-base">
          <option value="">All Actions</option>
          {actions.map(a => <option key={a} value={a}>{a}</option>)}
        </select>
        <input type="date" value={dateFrom} onChange={e => setFilter(setDateFrom, e.target.value)} className="input-base" />
        <input type="date" value={dateTo} onChange={e => setFilter(setDateTo, e.target.value)} className="input-base" />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-slate-500">{formatNumber(total)} events</p>
        <label className="flex items-center gap-1.5 text-sm text-slate-500">
          <span>Rows per page</span>
          <select
            value={perPage}
            onChange={(e) => { setPerPage(Number(e.target.value)); setPage(1) }}
            className="border border-slate-200 rounded-lg pl-2 pr-6 py-1 text-slate-700 bg-white hover:border-slate-300 focus:outline-none focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500"
          >
            {LIMIT_OPTIONS.map((n) => (
              <option key={n} value={n}>{n}</option>
            ))}
          </select>
        </label>
      </div>

      {/* Table */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 text-xs text-slate-500 uppercase">
            <tr>
              {['Time','Actor','Role','Action','Module','Target','IP','Details'].map(h => (
                <th key={h} className="px-4 py-3 text-left font-semibold">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {loading ? (
              <tr><td colSpan={8} className="py-10 text-center text-slate-400">Loading…</td></tr>
            ) : error && logs.length === 0 ? (
              <tr><td colSpan={8} className="py-10 text-center text-slate-400">Could not load audit logs.</td></tr>
            ) : logs.length === 0 ? (
              <tr><td colSpan={8} className="py-10 text-center text-slate-400">No audit logs found.</td></tr>
            ) : logs.map(log => (
              <React.Fragment key={log.id}>
                <tr className="hover:bg-slate-50">
                  <td className="px-4 py-3 text-xs text-slate-500 whitespace-nowrap">{fmtDate(log.created_at)}</td>
                  <td className="px-4 py-3 text-slate-700 text-xs">{log.actor_email ?? '—'}</td>
                  <td className="px-4 py-3">
                    <span className="px-1.5 py-0.5 bg-slate-100 text-slate-600 rounded text-xs">{log.actor_role ?? '—'}</span>
                  </td>
                  <td className="px-4 py-3 font-medium text-slate-800 text-xs">{log.action}</td>
                  <td className="px-4 py-3 text-slate-500 text-xs">{log.module ?? '—'}</td>
                  <td className="px-4 py-3 text-slate-500 text-xs truncate max-w-32">
                    {log.target_label ?? log.target_id ?? '—'}
                  </td>
                  <td className="px-4 py-3 font-mono text-xs text-slate-400">{log.ip_address ?? '—'}</td>
                  <td className="px-4 py-3">
                    {log.metadata && (
                      <button
                        onClick={() => setExpanded(expanded === log.id ? null : log.id)}
                        className="text-xs text-blue-600 hover:underline"
                      >
                        {expanded === log.id ? 'Hide' : 'Show'}
                      </button>
                    )}
                  </td>
                </tr>
                {expanded === log.id && log.metadata && (
                  <tr className="bg-slate-50">
                    <td colSpan={8} className="px-4 py-2">
                      <pre className="text-xs text-slate-600 overflow-x-auto">
                        {JSON.stringify(log.metadata, null, 2)}
                      </pre>
                    </td>
                  </tr>
                )}
              </React.Fragment>
            ))}
          </tbody>
        </table>
      </div>

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="flex justify-center gap-2">
          <button
            onClick={() => setPage(p => Math.max(1, p - 1))}
            disabled={page <= 1}
            className="btn-secondary disabled:opacity-40"
          >
            Prev
          </button>
          <span className="px-4 py-2 text-sm text-slate-600">Page {page} of {totalPages}</span>
          <button
            onClick={() => setPage(p => Math.min(totalPages, p + 1))}
            disabled={page >= totalPages}
            className="btn-secondary disabled:opacity-40"
          >
            Next
          </button>
        </div>
      )}
    </div>
  )
}
