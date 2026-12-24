import { NextResponse } from 'next/server'
import { getDbPool } from '@/lib/db'
import { apiError } from '@/lib/api/respond'
import { requirePermission } from '@/lib/auth/require'
import { getSalesImportCoverage } from '@/lib/sales-import-coverage'

export async function GET(req: Request) {
  try {
    await requirePermission('sales', 'read')
    const url = new URL(req.url)
    const chain = (url.searchParams.get('chain') ?? '').trim()
    const supermarketId = (url.searchParams.get('supermarket_id') ?? '').trim() || null
    if (!chain && !supermarketId) {
      return NextResponse.json(
        { success: false, error: 'Select a supermarket chain first' },
        { status: 400 }
      )
    }

    const coverage = await getSalesImportCoverage(getDbPool(), {
      chainName: chain,
      supermarketId,
    })
    return NextResponse.json({ success: true, data: coverage })
  } catch (e) {
    return apiError(e, 'Failed to load sales import coverage')
  }
}
