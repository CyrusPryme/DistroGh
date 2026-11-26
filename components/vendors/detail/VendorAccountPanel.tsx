'use client'

import {
  AlertCircle,
  CheckCircle,
  KeyRound,
  Loader2,
  MessageSquare,
  PowerOff,
  ShieldCheck,
  ShieldOff,
  XCircle,
} from 'lucide-react'
import { FdaCertificateViewer } from '@/components/vendors/FdaCertificateViewer'
import { cn, formatDate, formatGHS } from '@/lib/utils'
import type { Vendor } from '@/types'
import type { VendorDeactivationRequest } from './sales-report'

export function VendorAccountPanel({
  vendor,
  actionError,
  status,
  canVerify,
  verifying,
  onVerify,
  onRequestReactivate,
  onRequestSuspend,
  canSuspendForExpiry,
  facilityExpired,
  showPassword,
  onTogglePassword,
  showResetPassword,
  onShowResetPassword,
  newPassword,
  onNewPassword,
  confirmPassword,
  onConfirmPassword,
  resettingPassword,
  onResetPassword,
  onCancelResetPassword,
  showRequestChanges,
  onShowRequestChanges,
  feedbackMessage,
  onFeedbackMessage,
  requestChangesSubmitting,
  onRequestChanges,
  onCancelRequestChanges,
  deactivationRequest,
  deactivationActing,
  balance,
  onApproveDeactivation,
  onRejectDeactivation,
}: {
  vendor: Vendor
  actionError: string | null
  status: string
  canVerify: boolean
  verifying: boolean
  onVerify: () => void
  onRequestReactivate: () => void
  onRequestSuspend: () => void
  canSuspendForExpiry: boolean
  facilityExpired: boolean
  showPassword: boolean
  onTogglePassword: () => void
  showResetPassword: boolean
  onShowResetPassword: () => void
  newPassword: string
  onNewPassword: (value: string) => void
  confirmPassword: string
  onConfirmPassword: (value: string) => void
  resettingPassword: boolean
  onResetPassword: () => void
  onCancelResetPassword: () => void
  showRequestChanges: boolean
  onShowRequestChanges: () => void
  feedbackMessage: string
  onFeedbackMessage: (value: string) => void
  requestChangesSubmitting: boolean
  onRequestChanges: () => void
  onCancelRequestChanges: () => void
  deactivationRequest: VendorDeactivationRequest | null
  deactivationActing: boolean
  balance: number
  onApproveDeactivation: () => void
  onRejectDeactivation: () => void
}) {
  return (
    <div className="no-print data-card space-y-4">
      <h3 className="font-display font-semibold text-slate-900 flex items-center gap-2">
        <KeyRound className="w-5 h-5 text-amber-600" />
        Account & verification
      </h3>
      {actionError && (
        <div className="flex items-center gap-2 p-3 rounded-lg bg-red-50 text-red-700 text-sm">
          <AlertCircle className="w-4 h-4 shrink-0" />
          {actionError}
        </div>
      )}
      <div className="flex flex-wrap gap-2 items-center">
        <span className={cn(
          'status-badge',
          status === 'active' && 'bg-emerald-100 text-emerald-700 border-emerald-200',
          status === 'pending_verification' && 'bg-amber-100 text-amber-700 border-amber-200',
          status === 'suspended' && 'bg-red-100 text-red-700 border-red-200'
        )}>
          {status === 'active' ? 'Active' : status === 'pending_verification' ? 'Pending verification' : 'Suspended'}
        </span>
        {canVerify && (
          <button
            type="button"
            onClick={onVerify}
            disabled={verifying}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-emerald-600 text-white text-sm font-medium hover:bg-emerald-700 disabled:opacity-60"
          >
            {verifying ? <Loader2 className="w-4 h-4 animate-spin" /> : <ShieldCheck className="w-4 h-4" />}
            Activate vendor
          </button>
        )}
        {status === 'suspended' && (
          <button
            type="button"
            onClick={onRequestReactivate}
            disabled={verifying}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-emerald-600 text-white text-sm font-medium hover:bg-emerald-700 disabled:opacity-60"
          >
            {verifying ? <Loader2 className="w-4 h-4 animate-spin" /> : <ShieldCheck className="w-4 h-4" />}
            Reactivate
          </button>
        )}
        {status === 'active' && (
          <button
            type="button"
            onClick={onRequestSuspend}
            disabled={verifying}
            className={cn(
              'inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium disabled:opacity-60',
              canSuspendForExpiry
                ? 'bg-red-600 text-white hover:bg-red-700'
                : 'border border-red-200 text-red-700 hover:bg-red-50'
            )}
            title={canSuspendForExpiry ? 'Facility expiry date has passed' : undefined}
          >
            {verifying ? <Loader2 className="w-4 h-4 animate-spin" /> : <ShieldOff className="w-4 h-4" />}
            {canSuspendForExpiry ? 'Suspend (certificate/facility expired)' : 'Suspend'}
          </button>
        )}
      </div>
      {canSuspendForExpiry && (
        <div className="flex items-center gap-2 p-3 rounded-lg bg-amber-50 border border-amber-200 text-amber-800 text-sm">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>Facility expiry date ({vendor?.facility_expiry_date && formatDate(vendor.facility_expiry_date)}) has passed. Consider suspending the account until the vendor renews.</span>
        </div>
      )}
      {(vendor?.login_email != null || vendor?.initial_password != null) &&
        vendor.access_mode !== 'admin_managed' && (
        <div className="grid gap-3 sm:grid-cols-2">
          {vendor?.login_email && (
            <div>
              <p className="text-xs font-medium text-slate-500 mb-1">Login email</p>
              <p className="font-mono text-sm text-slate-800">{vendor.login_email}</p>
            </div>
          )}
          {vendor?.initial_password != null && vendor.initial_password !== '' && (
            <div>
              <p className="text-xs font-medium text-slate-500 mb-1">Initial password</p>
              <div className="flex items-center gap-2">
                <code className="flex-1 rounded-lg bg-slate-100 px-3 py-2 text-sm font-mono">
                  {showPassword ? vendor.initial_password : '••••••••••••'}
                </code>
                <button
                  type="button"
                  onClick={onTogglePassword}
                  className="text-xs font-medium text-slate-600 hover:text-slate-900"
                >
                  {showPassword ? 'Hide' : 'Show'}
                </button>
              </div>
            </div>
          )}
        </div>
      )}
      {vendor?.login_email && vendor.access_mode !== 'admin_managed' && (
        <div className="border-t border-slate-100 pt-4">
          {!showResetPassword ? (
            <button
              type="button"
              onClick={onShowResetPassword}
              className="text-sm font-medium text-amber-600 hover:text-amber-700"
            >
              Reset login password (e.g. for test accounts)
            </button>
          ) : (
            <div className="grid gap-2 sm:grid-cols-2 max-w-md">
              <div>
                <label className="text-xs font-medium text-slate-500 mb-1 block">New password</label>
                <input
                  type="password"
                  value={newPassword}
                  onChange={(e) => onNewPassword(e.target.value)}
                  placeholder="Min 8 characters"
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                  autoComplete="new-password"
                />
              </div>
              <div>
                <label className="text-xs font-medium text-slate-500 mb-1 block">Confirm</label>
                <input
                  type="password"
                  value={confirmPassword}
                  onChange={(e) => onConfirmPassword(e.target.value)}
                  placeholder="Same as above"
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                  autoComplete="new-password"
                />
              </div>
              <div className="sm:col-span-2 flex items-center gap-2">
                <button
                  type="button"
                  disabled={resettingPassword || newPassword.length < 8 || newPassword !== confirmPassword}
                  onClick={onResetPassword}
                  className="inline-flex items-center gap-2 px-3 py-2 rounded-lg bg-amber-600 text-white text-sm font-medium hover:bg-amber-700 disabled:opacity-50"
                >
                  {resettingPassword ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
                  Set new password
                </button>
                <button
                  type="button"
                  onClick={onCancelResetPassword}
                  className="text-sm text-slate-600 hover:text-slate-900"
                >
                  Cancel
                </button>
              </div>
            </div>
          )}
        </div>
      )}
      <div className="grid gap-4 sm:grid-cols-2 border-t border-slate-100 pt-4">
        <div className="sm:col-span-2">
          <p className="text-xs font-medium text-slate-500 mb-2">FDA certificate</p>
          <FdaCertificateViewer
            driveViewLink={vendor?.fda_drive_view_link}
            certificatePath={vendor?.fda_certificate_path}
            acquiredAt={vendor?.fda_certificate_acquired_at}
            expiresAt={vendor?.facility_expiry_date}
          />
        </div>
        <div>
          <p className="text-xs font-medium text-slate-500 mb-1">Facility expiry date</p>
          {vendor?.facility_expiry_date ? (
            <p className={cn('text-sm font-medium', facilityExpired ? 'text-red-700' : 'text-slate-800')}>
              {formatDate(vendor.facility_expiry_date)}
              {facilityExpired && <span className="ml-1.5 text-xs font-semibold">(Expired)</span>}
            </p>
          ) : (
            <p className="text-sm text-slate-500">Not submitted yet</p>
          )}
        </div>
      </div>
      {canVerify && (
        <div className="border-t border-slate-100 pt-4">
          {!showRequestChanges ? (
            <button
              type="button"
              onClick={onShowRequestChanges}
              className="inline-flex items-center gap-2 text-sm font-medium text-amber-600 hover:text-amber-700"
            >
              <MessageSquare className="w-4 h-4" />
              Request changes (send message to applicant)
            </button>
          ) : (
            <div className="space-y-2">
              <label className="block text-xs font-medium text-slate-500">Message for applicant (they will see this when they log in)</label>
              <textarea
                value={feedbackMessage}
                onChange={(e) => onFeedbackMessage(e.target.value)}
                placeholder="e.g. FDA certificate is expired. Please upload a valid certificate."
                rows={3}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
              />
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={requestChangesSubmitting || !feedbackMessage.trim()}
                  onClick={onRequestChanges}
                  className="inline-flex items-center gap-2 px-3 py-2 rounded-lg bg-amber-600 text-white text-sm font-medium hover:bg-amber-700 disabled:opacity-50"
                >
                  {requestChangesSubmitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <MessageSquare className="w-4 h-4" />}
                  Send message
                </button>
                <button
                  type="button"
                  onClick={onCancelRequestChanges}
                  className="text-sm text-slate-600 hover:text-slate-900"
                >
                  Cancel
                </button>
              </div>
            </div>
          )}
        </div>
      )}
      {vendor?.verified_at && (
        <p className="text-xs text-slate-500 border-t border-slate-100 pt-2">
          Verified on {formatDate(vendor.verified_at)}
        </p>
      )}

      {deactivationRequest && (
        <div className="border-t border-slate-200 pt-4 mt-4">
          <h4 className="font-display font-semibold text-slate-900 flex items-center gap-2 mb-3">
            <PowerOff className="w-5 h-5 text-slate-500" />
            Deactivation request
          </h4>
          <div className="flex flex-wrap items-start gap-3">
            <span className={cn(
              'inline-flex px-2 py-0.5 rounded text-xs font-medium',
              deactivationRequest.status === 'pending' && 'bg-amber-100 text-amber-800',
              deactivationRequest.status === 'approved' && 'bg-emerald-100 text-emerald-800',
              deactivationRequest.status === 'rejected' && 'bg-red-100 text-red-800'
            )}>
              {deactivationRequest.status}
            </span>
            <span className="text-sm text-slate-600">Requested {formatDate(deactivationRequest.requested_at)}</span>
          </div>
          {deactivationRequest.reason && (
            <p className="text-sm text-slate-700 mt-2">{deactivationRequest.reason}</p>
          )}
          {deactivationRequest.status === 'pending' && (
            <div className="flex flex-wrap gap-2 mt-3">
              <button
                type="button"
                disabled={deactivationActing || balance !== 0}
                onClick={onApproveDeactivation}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-emerald-600 text-white text-sm font-medium hover:bg-emerald-700 disabled:opacity-60 disabled:cursor-not-allowed"
                title={balance !== 0 ? 'Clear balance before approving' : undefined}
              >
                {deactivationActing ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle className="w-4 h-4" />}
                Approve (soft-delete vendor)
              </button>
              <button
                type="button"
                disabled={deactivationActing}
                onClick={onRejectDeactivation}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 text-slate-700 text-sm font-medium hover:bg-slate-50 disabled:opacity-60"
              >
                <XCircle className="w-4 h-4" />
                Reject
              </button>
              {balance !== 0 && (
                <p className="text-xs text-amber-700 self-center">Balance must be {formatGHS(0)} to approve</p>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  )
}
