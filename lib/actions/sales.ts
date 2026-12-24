'use server'

import { getDbPool } from '@/lib/db'
import { requireAdmin } from '@/lib/auth/require'

export interface ImportHistory {
  import_batch_id: string
  imported_at: string
  row_count: number
  report_month: string | null
  report_month_end: string | null
  chain_names: string | null
  total_sales: number
}

export async function deleteSalesBatch(batchId: string): Promise<{ success: boolean; error?: string }> {
  try {
    await requireAdmin()
    const pool = getDbPool()
    const client = await pool.connect()

    try {
      await client.query('begin')
      const { rows: sales } = await client.query(
        `select supermarket_id, product_id, qty_sold from public.sales where import_batch_id = $1`,
        [batchId]
      )
      if (sales.length === 0) {
        // No rows for this batch means there is nothing to undo — reporting success here would
        // look exactly like a real undo happened when in fact nothing was restored or deleted.
        await client.query('rollback')
        return { success: false, error: 'No sales found for this import batch — nothing to delete.' }
      }

      const byKey = new Map<string, number>()
      for (const s of sales) {
        const key = `${s.supermarket_id}:${s.product_id}`
        byKey.set(key, (byKey.get(key) ?? 0) + Number(s.qty_sold ?? 0))
      }

      for (const [key, totalRestore] of byKey) {
        const [supermarket_id, product_id] = key.split(':')
        const inv = await client.query(
          `
          select id, quantity from public.supermarket_inventory
          where supermarket_id = $1::uuid and product_id = $2::uuid
          for update
          `,
          [supermarket_id, product_id]
        )
        if (inv.rows[0]) {
          const newQty = Number(inv.rows[0].quantity ?? 0) + totalRestore
          await client.query(
            `update public.supermarket_inventory set quantity = $2, updated_at = now() where id = $1::uuid`,
            [inv.rows[0].id, newQty]
          )
        }
      }

      await client.query(`delete from public.sales where import_batch_id = $1`, [batchId])
      await client.query('commit')
      return { success: true }
    } catch (e) {
      await client.query('rollback')
      throw e
    } finally {
      client.release()
    }
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : 'Failed to delete sales batch'
    return { success: false, error: msg }
  }
}

export async function getImportHistory(): Promise<{ success: boolean; data?: ImportHistory[]; error?: string }> {
  try {
    await requireAdmin()
    const pool = getDbPool()
    const { rows } = await pool.query(
      `
      -- One row per batch: deleteSalesBatch removes every sale with this import_batch_id, so the
      -- listed count must be the whole batch (a batch can be written in several chunks/timestamps).
      select
        s.import_batch_id,
        max(s.imported_at) as imported_at,
        count(*)::int as row_count,
        min(to_char(s.week_start, 'YYYY-MM')) as report_month,
        max(to_char(s.week_start, 'YYYY-MM')) as report_month_end,
        string_agg(distinct sm.name, ', ' order by sm.name) as chain_names,
        coalesce(sum(s.total_sales), 0)::float as total_sales
      from public.sales s
      left join public.supermarkets sm on sm.id = s.supermarket_id
      where s.import_batch_id is not null
        and s.deleted_at is null
      group by s.import_batch_id
      order by max(s.imported_at) desc
      `
    )
    return {
      success: true,
      data: rows.map((r) => ({
        import_batch_id: r.import_batch_id,
        // pg returns timestamptz as a Date; the page expects (and formats) an ISO string.
        imported_at: r.imported_at instanceof Date ? r.imported_at.toISOString() : String(r.imported_at),
        row_count: Number(r.row_count),
        report_month: r.report_month ? String(r.report_month) : null,
        report_month_end: r.report_month_end ? String(r.report_month_end) : null,
        chain_names: r.chain_names ? String(r.chain_names) : null,
        total_sales: Number(r.total_sales ?? 0),
      })),
    }
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : 'Failed to fetch import history'
    return { success: false, error: msg }
  }
}
