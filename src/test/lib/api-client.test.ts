import { afterEach, describe, expect, it, vi } from 'vitest'
import { apiFetch, apiFetchBody } from '@/lib/api/client'

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

describe('apiFetch', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('returns only data from a success envelope', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => jsonResponse({ success: true, data: { ok: 1 } })))
    await expect(apiFetch<{ ok: number }>('/api/example')).resolves.toEqual({ ok: 1 })
  })

  it('keeps sibling fields on the full success body', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => jsonResponse({ success: true, data: [{ label: 'Mar' }], totals: { total_sales: 10 } }))
    )
    await expect(
      apiFetchBody<{ success: true; data: Array<{ label: string }>; totals: { total_sales: number } }>('/api/revenue')
    ).resolves.toEqual({ success: true, data: [{ label: 'Mar' }], totals: { total_sales: 10 } })
  })

  it('throws the server error instead of returning an empty payload', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => jsonResponse({ success: false, error: 'Developer access required.' }, 403))
    )
    await expect(apiFetch('/api/developer/system-health')).rejects.toThrow('Developer access required.')
  })

  it('throws when the response is not ok and has no error message', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => jsonResponse(null, 500)))
    await expect(apiFetch('/api/developer/database', { fallbackError: 'Database unavailable' })).rejects.toThrow(
      'Database unavailable'
    )
  })
})
