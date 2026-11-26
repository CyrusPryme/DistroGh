type ApiSuccess<T> = { success: true; data: T }
type ApiFailure = { success: false; error: string }

export type ApiJson<T> = ApiSuccess<T> | ApiFailure

type FetchInit = RequestInit & { fallbackError?: string }

function errorFromBody(json: unknown, status: number, fallback?: string): string {
  if (json && typeof json === 'object' && 'error' in json && typeof json.error === 'string' && json.error) {
    return json.error
  }
  return fallback || `Request failed (${status})`
}

/** Full success JSON, including fields that sit beside `data` (totals, meta, filters). */
export async function apiFetchBody<T extends { success: true }>(path: string, init?: FetchInit): Promise<T> {
  const res = await fetch(path, { cache: 'no-store', ...init })
  const json = (await res.json().catch(() => null)) as T | ApiFailure | null
  if (!res.ok || !json || typeof json !== 'object' || !('success' in json) || json.success !== true) {
    throw new Error(errorFromBody(json, res.status, init?.fallbackError))
  }
  return json
}

export async function apiFetch<T>(path: string, init?: FetchInit): Promise<T> {
  const json = await apiFetchBody<{ success: true; data: T }>(path, init)
  return json.data
}

export async function apiFetchNullable<T>(
  path: string,
  init?: RequestInit & { fallbackError?: string }
): Promise<T | null> {
  const res = await fetch(path, { cache: 'no-store', ...init })
  const json = (await res.json().catch(() => null)) as ApiJson<T | null> | null
  if (!res.ok || !json?.success) {
    throw new Error(
      (json && 'error' in json && json.error) ||
        init?.fallbackError ||
        `Request failed (${res.status})`
    )
  }
  return (json.data ?? null) as T | null
}
