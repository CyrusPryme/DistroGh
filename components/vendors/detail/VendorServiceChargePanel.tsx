'use client'

import { Loader2, Receipt } from 'lucide-react'
import {
  SERVICE_CHARGE_GRACE_DAYS,
  SERVICE_CHARGE_LIFECYCLE_LABELS,
  SERVICE_CHARGE_REMINDER_DAYS,
  SERVICE_CHARGE_YEAR_OPTIONS,
  formatServiceChargeCoverage,
  type ServiceChargeExtendMode,
  type ServiceChargeLifecycle,
  type ServiceChargePaymentPreview,
  type ServiceChargePaymentStatus,
} from '@/lib/vendor-service-charge'
import { cn, formatDate } from '@/lib/utils'
import type { Vendor } from '@/types'

export function VendorServiceChargePanel({
  vendor,
  status,
  serviceChargePaid,
  serviceChargeLifecycle,
  serviceChargePaidAt,
  onServiceChargePaidAt,
  serviceChargeYears,
  onServiceChargeYears,
  canExtendCurrentSubscription,
  serviceChargeMode,
  onServiceChargeMode,
  serviceChargePreview,
  recordingServiceCharge,
  onRecord,
}: {
  vendor: Vendor
  status: string
  serviceChargePaid: ServiceChargePaymentStatus
  serviceChargeLifecycle: ServiceChargeLifecycle
  serviceChargePaidAt: string
  onServiceChargePaidAt: (value: string) => void
  serviceChargeYears: number
  onServiceChargeYears: (years: number) => void
  canExtendCurrentSubscription: boolean
  serviceChargeMode: ServiceChargeExtendMode
  onServiceChargeMode: (mode: ServiceChargeExtendMode) => void
  serviceChargePreview: ServiceChargePaymentPreview | null
  recordingServiceCharge: boolean
  onRecord: () => void
}) {
  return (
    <div className="no-print data-card space-y-4">
      <h3 className="font-display font-semibold text-slate-900 flex items-center gap-2">
        <Receipt className="w-5 h-5 text-violet-600" />
        Annual service charge
      </h3>
      <p className="text-sm text-slate-500">
        Vendors receive a reminder {SERVICE_CHARGE_REMINDER_DAYS} days before expiry, then a{' '}
        {SERVICE_CHARGE_GRACE_DAYS}-day grace period before automatic suspension.
      </p>
      <div className="flex flex-wrap gap-2 items-center">
        <span
          className={cn(
            'status-badge',
            serviceChargePaid === 'paid' && serviceChargeLifecycle === 'active' && 'bg-emerald-100 text-emerald-800 border-emerald-200',
            serviceChargeLifecycle === 'unpaid' && 'bg-slate-100 text-slate-700 border-slate-200',
            serviceChargeLifecycle === 'expiring_soon' && 'bg-amber-100 text-amber-800 border-amber-200',
            serviceChargeLifecycle === 'grace_period' && 'bg-orange-100 text-orange-800 border-orange-200',
            (serviceChargeLifecycle === 'overdue' || (status === 'suspended' && vendor?.suspended_reason === 'service_charge')) &&
              'bg-red-100 text-red-800 border-red-200'
          )}
        >
          {SERVICE_CHARGE_LIFECYCLE_LABELS[serviceChargeLifecycle]}
        </span>
        <span className="text-xs text-slate-500">
          Payment: <strong className="text-slate-700">{serviceChargePaid === 'paid' ? 'Paid' : 'Unpaid'}</strong>
        </span>
      </div>
      <dl className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4 text-sm">
        <div>
          <dt className="text-xs text-slate-500 uppercase tracking-wide">Last paid</dt>
          <dd className="font-medium text-slate-800 mt-0.5">
            {vendor?.service_charge_paid_at ? formatDate(String(vendor.service_charge_paid_at).slice(0, 10)) : '—'}
          </dd>
        </div>
        <div>
          <dt className="text-xs text-slate-500 uppercase tracking-wide">Years (last payment)</dt>
          <dd className="font-medium text-slate-800 mt-0.5">
            {vendor?.service_charge_years_paid
              ? `${vendor.service_charge_years_paid} year${vendor.service_charge_years_paid === 1 ? '' : 's'}`
              : '—'}
          </dd>
        </div>
        <div>
          <dt className="text-xs text-slate-500 uppercase tracking-wide">Covered until</dt>
          <dd className="font-medium text-slate-800 mt-0.5">
            {vendor?.service_charge_expires_at ? formatDate(vendor.service_charge_expires_at) : '—'}
          </dd>
        </div>
      </dl>
      {vendor && formatServiceChargeCoverage(vendor) && (
        <p className="text-sm font-medium text-violet-800 bg-violet-50 border border-violet-100 rounded-lg px-3 py-2">
          {formatServiceChargeCoverage(vendor)}
        </p>
      )}
      {(serviceChargeLifecycle === 'expiring_soon' || serviceChargeLifecycle === 'grace_period') && (
        <div
          className={cn(
            'p-3 rounded-lg text-sm border',
            serviceChargeLifecycle === 'grace_period'
              ? 'bg-red-50 border-red-200 text-red-800'
              : 'bg-amber-50 border-amber-200 text-amber-800'
          )}
        >
          {serviceChargeLifecycle === 'expiring_soon'
            ? 'Renewal reminder window — vendor should see a banner in their dashboard.'
            : `Grace period active — suspend automatically after ${SERVICE_CHARGE_GRACE_DAYS} days past expiry if unpaid.`}
        </div>
      )}
      <div className="pt-2 border-t border-slate-100 space-y-4">
        <p className="text-xs font-semibold text-slate-600 uppercase tracking-wide">Record payment</p>
        <div className="flex flex-wrap items-end gap-3">
          <div>
            <label className="text-xs font-medium text-slate-600 mb-1 block">Payment date</label>
            <input
              type="date"
              value={serviceChargePaidAt}
              onChange={(e) => onServiceChargePaidAt(e.target.value)}
              className="form-input w-44"
            />
          </div>
          <div>
            <label className="text-xs font-medium text-slate-600 mb-1 block">Years paid</label>
            <select
              value={serviceChargeYears}
              onChange={(e) => onServiceChargeYears(Number(e.target.value))}
              className="form-input w-36"
            >
              {SERVICE_CHARGE_YEAR_OPTIONS.map((y) => (
                <option key={y} value={y}>
                  {y} year{y === 1 ? '' : 's'}
                </option>
              ))}
            </select>
          </div>
        </div>

        {canExtendCurrentSubscription && (
          <fieldset className="space-y-2">
            <legend className="text-xs font-medium text-slate-600">How to apply years</legend>
            <label className="flex items-start gap-2 cursor-pointer text-sm text-slate-700">
              <input
                type="radio"
                name="serviceChargeMode"
                checked={serviceChargeMode === 'extend_current'}
                onChange={() => onServiceChargeMode('extend_current')}
                className="mt-1"
              />
              <span>
                <strong>Extend after current coverage</strong> (recommended if they still have time left)
                {vendor?.service_charge_expires_at && (
                  <span className="block text-xs text-slate-500 mt-0.5">
                    Current end: {formatDate(vendor.service_charge_expires_at)}
                  </span>
                )}
              </span>
            </label>
            <label className="flex items-start gap-2 cursor-pointer text-sm text-slate-700">
              <input
                type="radio"
                name="serviceChargeMode"
                checked={serviceChargeMode === 'from_payment_date'}
                onChange={() => onServiceChargeMode('from_payment_date')}
                className="mt-1"
              />
              <span>
                <strong>From payment date only</strong> — replaces remaining time (use for new or lapsed accounts)
              </span>
            </label>
          </fieldset>
        )}

        {serviceChargePreview ? (
          <div className="rounded-xl border-2 border-violet-200 bg-violet-50/80 p-4 space-y-2">
            <p className="text-xs font-semibold text-violet-900 uppercase tracking-wide">Preview before saving</p>
            <p className="text-lg font-bold text-violet-950">
              Valid until {formatDate(serviceChargePreview.expiresAt)}
            </p>
            <ul className="text-sm text-violet-900 space-y-1">
              {serviceChargePreview.detailLines.map((line) => (
                <li key={line}>• {line}</li>
              ))}
            </ul>
          </div>
        ) : (
          <p className="text-sm text-red-600">Enter a valid payment date and years.</p>
        )}

        <button
          type="button"
          onClick={onRecord}
          disabled={recordingServiceCharge || !serviceChargePreview}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-violet-600 text-white text-sm font-medium hover:bg-violet-700 disabled:opacity-60"
        >
          {recordingServiceCharge ? <Loader2 className="w-4 h-4 animate-spin" /> : <Receipt className="w-4 h-4" />}
          Record {serviceChargeYears}-year payment
        </button>
      </div>
    </div>
  )
}
