import { describe, expect, it } from 'vitest'
import { isNavActive } from '@/lib/nav-active'

const hrefs = [
  '/dashboard',
  '/dashboard/vendors',
  '/dashboard/vendors/activity',
  '/dashboard/vendors/stock-timeline',
  '/dashboard/sales',
  '/dashboard/sales/import',
]

describe('isNavActive', () => {
  it('highlights the dashboard only on the dashboard itself', () => {
    expect(isNavActive('/dashboard', '/dashboard', hrefs)).toBe(true)
    expect(isNavActive('/dashboard/vendors', '/dashboard', hrefs)).toBe(false)
  })

  it('keeps a parent link off when a more specific link matches', () => {
    expect(isNavActive('/dashboard/vendors/activity', '/dashboard/vendors', hrefs)).toBe(false)
    expect(isNavActive('/dashboard/vendors/activity', '/dashboard/vendors/activity', hrefs)).toBe(true)
    expect(isNavActive('/dashboard/sales/import', '/dashboard/sales', hrefs)).toBe(false)
    expect(isNavActive('/dashboard/sales/import', '/dashboard/sales/import', hrefs)).toBe(true)
  })

  it('keeps the vendors link on for a vendor profile', () => {
    expect(isNavActive('/dashboard/vendors/abc', '/dashboard/vendors', hrefs)).toBe(true)
    expect(isNavActive('/dashboard/vendors/abc', '/dashboard/vendors/activity', hrefs)).toBe(false)
  })
})
