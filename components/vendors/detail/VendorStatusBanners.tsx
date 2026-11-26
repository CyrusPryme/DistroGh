'use client'

import { AlertCircle, ShieldCheck, Loader2 } from 'lucide-react'
import { formatDate } from '@/lib/utils'
import type { VendorDeactivationRequest } from './sales-report'

export function VendorStatusBanners({
  canVerify,
  verifying,
  onVerify,
  awaitingVendorDocs,
  deactivationRequest,
}: {
  canVerify: boolean
  verifying: boolean
  onVerify: () => void
  awaitingVendorDocs: boolean
  deactivationRequest: VendorDeactivationRequest | null
}) {
  return (
    <>
      {canVerify && (
        <div className="no-print flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4 rounded-xl bg-emerald-50 border-2 border-emerald-300">
          <div className="flex items-start gap-3">
            <ShieldCheck className="w-6 h-6 text-emerald-600 shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold text-emerald-900">Final verification — ready to activate</p>
              <p className="text-sm text-emerald-800 mt-1">
                This vendor submitted their FDA certificate and facility expiry date. Review the documents below, then activate their account.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onVerify}
            disabled={verifying}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg bg-emerald-600 text-white text-sm font-semibold hover:bg-emerald-700 disabled:opacity-60 shrink-0"
          >
            {verifying ? <Loader2 className="w-4 h-4 animate-spin" /> : <ShieldCheck className="w-4 h-4" />}
            Activate vendor
          </button>
        </div>
      )}

      {awaitingVendorDocs && (
        <div className="no-print flex items-start gap-3 p-4 rounded-xl bg-amber-50 border border-amber-200">
          <AlertCircle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
          <div>
            <p className="font-semibold text-amber-900">Awaiting vendor documents</p>
            <p className="text-sm text-amber-800 mt-1">
              Application was approved, but the vendor has not submitted their FDA certificate and facility expiry date yet. The activate button will appear here once they complete onboarding.
            </p>
          </div>
        </div>
      )}

      {deactivationRequest?.status === 'pending' && (
        <div className="no-print mb-6 flex items-start gap-3 p-4 rounded-xl bg-amber-50 border-2 border-amber-200">
          <AlertCircle className="w-6 h-6 text-amber-600 shrink-0 mt-0.5" />
          <div className="flex-1 min-w-0">
            <p className="font-semibold text-amber-900">Deactivation request pending</p>
            <p className="text-sm text-amber-800 mt-1">
              This vendor has requested account deactivation on {formatDate(deactivationRequest.requested_at)}.
              {deactivationRequest.reason && ` Reason: ${deactivationRequest.reason}`}
            </p>
            <p className="text-sm text-amber-700 mt-2">
              Review the request below and approve only after all financial obligations are cleared.
            </p>
          </div>
        </div>
      )}
    </>
  )
}
