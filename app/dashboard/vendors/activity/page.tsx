'use client'

import { Route } from 'lucide-react'
import { PageHeader } from '@/components/shared/PageHeader'
import { VendorActivityPanel } from '@/components/vendors/VendorActivityPanel'
import { vendorService } from '@/services/vendor.service'
import { useSession } from '@/hooks/useSession'
import { useAsync } from '@/hooks/useAsync'

export default function AdminVendorActivityPage() {
  useSession({ redirectVendorFromAdmin: true })
  const { data, loading: vendorsLoading, error } = useAsync(() => vendorService.getAll(), [])
  const vendors = data ?? []

  return (
    <div className="space-y-6 p-4 sm:p-6 lg:p-8">
      <PageHeader
        title="Vendor flow"
        description="Compare how much each vendor received at the warehouse, delivered to stores, sold, and returned — for any period."
        icon={<Route className="h-7 w-7 text-brand-600" />}
      />
      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">{error}</div>
      )}
      <VendorActivityPanel mode="admin" vendors={vendors} vendorsLoading={vendorsLoading} />
    </div>
  )
}
