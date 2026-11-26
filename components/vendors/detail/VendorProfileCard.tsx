'use client'

import { Phone, CreditCard, Calendar, Package } from 'lucide-react'
import { VendorAccessBadge } from '@/components/vendors/VendorAccessBadge'
import { cn, formatDate, formatGHS, MOMO_NETWORK_COLORS } from '@/lib/utils'
import type { Vendor } from '@/types'

export function VendorProfileCard({
  vendor,
  balance,
  productCount,
}: {
  vendor: Vendor
  balance: number
  productCount: number
}) {
  return (
    <div className="data-card border-b-2 border-slate-200 pb-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className="w-14 h-14 rounded-2xl bg-emerald-100 flex items-center justify-center text-emerald-700 text-xl font-bold">
            {vendor.name.slice(0, 2).toUpperCase()}
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2 gap-y-1">
              <h1 className="font-display text-2xl font-bold text-slate-900">{vendor.name}</h1>
              {vendor.deleted_at && (
                <span className="status-badge bg-slate-200 text-slate-700 border-slate-300 text-[10px] uppercase tracking-wide">
                  Deleted
                </span>
              )}
              <VendorAccessBadge accessMode={vendor.access_mode} />
            </div>
            {vendor.contact_person_name && (
              <p className="text-slate-600 text-sm mt-0.5">Contact: {vendor.contact_person_name}</p>
            )}
            <p className="text-slate-500 text-sm mt-0.5">Vendor profile</p>
          </div>
        </div>
        <div className="flex flex-wrap gap-4">
          <div className="text-right">
            <p className="text-lg font-bold text-emerald-600">{formatGHS(balance)}</p>
            <p className="text-xs text-slate-500">Current balance</p>
          </div>
        </div>
      </div>
      <div className="mt-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="flex items-center gap-3 p-3 rounded-xl bg-slate-50">
          <Phone className="w-5 h-5 text-slate-400" />
          <div>
            <p className="text-xs text-slate-500">MoMo number</p>
            <p className="font-mono font-medium text-slate-800">{vendor.momo_number}</p>
          </div>
        </div>
        <div className="flex items-center gap-3 p-3 rounded-xl bg-slate-50">
          <CreditCard className="w-5 h-5 text-slate-400" />
          <div>
            <p className="text-xs text-slate-500">Network</p>
            <span
              className={cn(
                'status-badge',
                (MOMO_NETWORK_COLORS as any)[vendor.momo_network]?.bg ?? 'bg-gray-100',
                (MOMO_NETWORK_COLORS as any)[vendor.momo_network]?.text ?? 'text-gray-800',
                (MOMO_NETWORK_COLORS as any)[vendor.momo_network]?.border ?? 'border-gray-200'
              )}
            >
              {vendor.momo_network}
            </span>
          </div>
        </div>
        <div className="flex items-center gap-3 p-3 rounded-xl bg-slate-50">
          <Calendar className="w-5 h-5 text-slate-400" />
          <div>
            <p className="text-xs text-slate-500">Joined</p>
            <p className="font-medium text-slate-800">{formatDate(vendor.created_at)}</p>
          </div>
        </div>
        <div className="flex items-center gap-3 p-3 rounded-xl bg-slate-50">
          <Package className="w-5 h-5 text-slate-400" />
          <div>
            <p className="text-xs text-slate-500">Products</p>
            <p className="font-medium text-slate-800">{productCount} listed</p>
          </div>
        </div>
      </div>
    </div>
  )
}
