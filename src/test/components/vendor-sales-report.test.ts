import { describe, expect, it } from 'vitest'
import {
  aggregateVendorSalesByMonth,
  aggregateVendorSalesByProduct,
  filterSalesByDateRange,
  type VendorSaleRow,
} from '@/components/vendors/detail/sales-report'

function sale(partial: Partial<VendorSaleRow> & Pick<VendorSaleRow, 'id' | 'week_start' | 'week_end'>): VendorSaleRow {
  return {
    product_id: 'p1',
    supermarket_id: 's1',
    qty_sold: 1,
    unit_price: 10,
    total_sales: 10,
    commission_amount: 2,
    vendor_due: 8,
    ...partial,
  }
}

describe('vendor sales report ranges', () => {
  const rows = [
    sale({ id: 'a', week_start: '2026-01-01', week_end: '2026-01-07', total_sales: 10, qty_sold: 2, product: { id: 'p1', name: 'Shito', vendor_id: 'v' } }),
    sale({ id: 'b', week_start: '2026-02-01', week_end: '2026-02-07', total_sales: 30, qty_sold: 1, product_id: 'p2', product: { id: 'p2', name: 'Pepper', vendor_id: 'v' } }),
  ]

  it('keeps sales that overlap the selected range', () => {
    const filtered = filterSalesByDateRange(rows, '2026-01-05', '2026-01-20')
    expect(filtered.map((row) => row.id)).toEqual(['a'])
  })

  it('returns every sale when the range is blank', () => {
    expect(filterSalesByDateRange(rows, '', '2026-01-20')).toHaveLength(2)
  })

  it('rolls overlapping weeks into one month and one product total', () => {
    const months = aggregateVendorSalesByMonth(filterSalesByDateRange(rows, '2026-01-01', '2026-01-31'))
    expect(months).toHaveLength(1)
    expect(months[0].total_sales).toBe(10)

    const products = aggregateVendorSalesByProduct(rows)
    expect(products.map((row) => row.product_name)).toEqual(['Pepper', 'Shito'])
    expect(products[0].total_qty).toBe(1)
  })
})
