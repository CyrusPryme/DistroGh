'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { useAsync } from '@/hooks/useAsync'
import Link from 'next/link'
import { format, subDays } from 'date-fns'
import {
  ArrowLeft,
  User,
  Package,
  TrendingUp,
  FileText,
  AlertCircle,
  Loader2,
  MinusCircle,
} from 'lucide-react'
import { vendorService } from '@/services/vendor.service'
import { deductionService } from '@/services/deduction.service'
import {
  verifyVendor,
  suspendVendor,
  reactivateVendor,
  recordVendorServiceChargePaymentAdmin,
  resetVendorPassword,
  requestVerificationChanges,
  createDeductionAdmin,
  getDeactivationRequestForVendor,
  approveDeactivationRequest,
  rejectDeactivationRequest,
} from '@/app/dashboard/vendors/actions'
import {
  getServiceChargeLifecycle,
  getServiceChargePaymentStatus,
  previewServiceChargePayment,
  defaultServiceChargeExtendMode,
  type ServiceChargeExtendMode,
} from '@/lib/vendor-service-charge'
import { ConfirmDialog } from '@/components/shared/ConfirmDialog'
import { VendorPortalReport } from '@/components/vendors/VendorPortalReport'
import { VendorAccountPanel } from '@/components/vendors/detail/VendorAccountPanel'
import { VendorDeductionsTab } from '@/components/vendors/detail/VendorDeductionsTab'
import { VendorOverviewTab } from '@/components/vendors/detail/VendorOverviewTab'
import { VendorProductsTab } from '@/components/vendors/detail/VendorProductsTab'
import { VendorProfileCard } from '@/components/vendors/detail/VendorProfileCard'
import { VendorSalesTab } from '@/components/vendors/detail/VendorSalesTab'
import { VendorServiceChargePanel } from '@/components/vendors/detail/VendorServiceChargePanel'
import { VendorStatusBanners } from '@/components/vendors/detail/VendorStatusBanners'
import {
  DATE_PRESETS,
  type DatePresetKey,
  type VendorDeductionRow,
  type VendorDeactivationRequest,
  type VendorDetailTab,
  type VendorPayoutRow,
  type VendorSaleRow,
} from '@/components/vendors/detail/sales-report'
import { isAdminManagedVendor } from '@/lib/vendor-access'
import { cn } from '@/lib/utils'
import { printReport } from '@/lib/print'
import { canAdminActivateVendor, getVendorStatus } from '@/lib/vendor-verification'
import { classifyFacilityCert } from '@/lib/vendor-cert-status'
import { vendorHasFdaCertificate } from '@/lib/fda-certificate'
import type { Vendor } from '@/types'

type VendorDetailBundle = {
  vendor: Vendor
  products: { id: string; name: string; selling_price: number; vendor_price?: number; distrogh_markup?: number; created_at: string }[]
  balance: number
  payouts: VendorPayoutRow[]
  allSales: VendorSaleRow[]
  deductions: VendorDeductionRow[]
  deactivationRequest: VendorDeactivationRequest | null
}

async function loadVendorDetail(vendorId: string): Promise<VendorDetailBundle> {
  const [v, withProducts, bal, payoutList, salesList, deductionsList, deactReq] = await Promise.all([
    vendorService.getById(vendorId),
    vendorService.getVendorWithProducts(vendorId),
    vendorService.getVendorBalance(vendorId),
    vendorService.getVendorPayoutHistory(vendorId),
    vendorService.getVendorSales(vendorId),
    deductionService.getByVendor(vendorId),
    getDeactivationRequestForVendor(vendorId),
  ])
  if (!v) throw new Error('Vendor not found')
  const productsList = (withProducts as { products?: VendorDetailBundle['products'] } | null)?.products ?? []
  return {
    vendor: v,
    products: Array.isArray(productsList) ? productsList : [],
    balance: bal,
    payouts: (payoutList ?? []) as VendorPayoutRow[],
    allSales: (salesList ?? []) as VendorSaleRow[],
    deductions: (deductionsList ?? []).map((d) => ({
      id: d.id,
      amount: d.amount,
      reason: d.reason,
      deduction_date: d.deduction_date,
    })),
    deactivationRequest: deactReq ?? null,
  }
}

export default function VendorDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const [id, setId] = useState<string | null>(null)
  const { data, loading, error, setData } = useAsync(
    () => loadVendorDetail(id!),
    [id],
    { enabled: !!id }
  )
  const vendor = data?.vendor ?? null
  const productCount = data?.products.length ?? 0
  const balance = data?.balance ?? 0
  const payouts = data?.payouts ?? []
  const allSales = data?.allSales ?? []
  const [activeTab, setActiveTab] = useState<VendorDetailTab>('overview')
  const [datePreset, setDatePreset] = useState<DatePresetKey>('this_month')
  const [customStart, setCustomStart] = useState(format(subDays(new Date(), 29), 'yyyy-MM-dd'))
  const [customEnd, setCustomEnd] = useState(format(new Date(), 'yyyy-MM-dd'))
  const [actionError, setActionError] = useState<string | null>(null)
  const [verifying, setVerifying] = useState(false)
  const [showPassword, setShowPassword] = useState(false)
  const [showResetPassword, setShowResetPassword] = useState(false)
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [resettingPassword, setResettingPassword] = useState(false)
  const [showRequestChanges, setShowRequestChanges] = useState(false)
  const [feedbackMessage, setFeedbackMessage] = useState('')
  const [requestChangesSubmitting, setRequestChangesSubmitting] = useState(false)
  const deductions = data?.deductions ?? []
  const [showAddDeduction, setShowAddDeduction] = useState(false)
  const [deductionAmount, setDeductionAmount] = useState('')
  const [deductionReason, setDeductionReason] = useState('')
  const [deductionDate, setDeductionDate] = useState(format(new Date(), 'yyyy-MM-dd'))
  const [addDeductionSubmitting, setAddDeductionSubmitting] = useState(false)
  const deactivationRequest = data?.deactivationRequest ?? null
  const [deactivationActing, setDeactivationActing] = useState(false)
  const [recordingServiceCharge, setRecordingServiceCharge] = useState(false)
  const [pendingAccount, setPendingAccount] = useState<
    'suspend' | 'reactivate' | 'service_charge' | null
  >(null)
  const [serviceChargePaidAt, setServiceChargePaidAt] = useState(format(new Date(), 'yyyy-MM-dd'))
  const [serviceChargeYears, setServiceChargeYears] = useState(1)
  const [serviceChargeMode, setServiceChargeMode] = useState<ServiceChargeExtendMode>('from_payment_date')

  useEffect(() => {
    let cancelled = false
    params.then((p) => {
      if (!cancelled) setId(p.id)
    })
    return () => { cancelled = true }
  }, [params])

  const getStartEnd = useCallback((): { start: string; end: string } => {
    if (datePreset === 'custom') return { start: customStart, end: customEnd }
    const preset = DATE_PRESETS.find((p) => p.key === datePreset)
    return preset ? preset.getRange() : { start: customStart, end: customEnd }
  }, [datePreset, customStart, customEnd])

  const load = useCallback(async () => {
    if (!id) return
    setData(await loadVendorDetail(id))
  }, [id, setData])

  const { start: rangeStart, end: rangeEnd } = getStartEnd()

  const handlePrint = () => printReport('report-print-area')

  const handleVerify = async () => {
    if (!id) return
    setActionError(null)
    setVerifying(true)
    try {
      await verifyVendor(id)
      await load()
    } catch (e: unknown) {
      setActionError(e instanceof Error ? e.message : 'Failed to verify')
    } finally {
      setVerifying(false)
    }
  }

  const handleSuspend = async () => {
    if (!id) return
    setActionError(null)
    setVerifying(true)
    try {
      await suspendVendor(id)
      setPendingAccount(null)
      await load()
    } catch (e: unknown) {
      setActionError(e instanceof Error ? e.message : 'Failed to suspend')
      setPendingAccount(null)
    } finally {
      setVerifying(false)
    }
  }

  const status = vendor ? getVendorStatus(vendor) : 'pending_verification'
  const hasFdaAndFacility = vendor ? vendorHasFdaCertificate(vendor) : false
  const canVerify = vendor ? canAdminActivateVendor(vendor) : false
  const awaitingVendorDocs = status === 'pending_verification' && !hasFdaAndFacility
  const facilityExpired = classifyFacilityCert(vendor?.facility_expiry_date) === 'expired'
  const canSuspendForExpiry = status === 'active' && facilityExpired
  const serviceChargeLifecycle = vendor ? getServiceChargeLifecycle(vendor) : 'unpaid'
  const serviceChargePaid = vendor ? getServiceChargePaymentStatus(vendor) : 'unpaid'
  const canExtendCurrentSubscription = vendor
    ? defaultServiceChargeExtendMode(vendor) === 'extend_current'
    : false

  useEffect(() => {
    if (vendor) {
      setServiceChargeMode(defaultServiceChargeExtendMode(vendor))
    }
  }, [vendor?.id, vendor?.service_charge_expires_at])

  const serviceChargePreview = useMemo(() => {
    try {
      const paidAt = new Date(`${serviceChargePaidAt}T12:00:00`)
      if (Number.isNaN(paidAt.getTime())) return null
      return previewServiceChargePayment(
        paidAt,
        serviceChargeYears,
        vendor?.service_charge_expires_at,
        serviceChargeMode
      )
    } catch {
      return null
    }
  }, [serviceChargePaidAt, serviceChargeYears, serviceChargeMode, vendor?.service_charge_expires_at])

  const handleRecordServiceCharge = async () => {
    if (!id || !serviceChargePreview) return

    setActionError(null)
    setRecordingServiceCharge(true)
    try {
      const result = await recordVendorServiceChargePaymentAdmin(id, {
        paid_at: `${serviceChargePaidAt}T12:00:00.000Z`,
        years: serviceChargeYears,
        mode: serviceChargeMode,
      })
      if ('error' in result) {
        setActionError(result.error)
        setPendingAccount(null)
        return
      }
      setPendingAccount(null)
      await load()
    } catch (e: unknown) {
      setActionError(e instanceof Error ? e.message : 'Failed to record payment')
      setPendingAccount(null)
    } finally {
      setRecordingServiceCharge(false)
    }
  }

  const handleReactivate = async () => {
    if (!id) return
    setActionError(null)
    setVerifying(true)
    try {
      await reactivateVendor(id)
      setPendingAccount(null)
      await load()
    } catch (e: unknown) {
      setActionError(e instanceof Error ? e.message : 'Failed to reactivate')
      setPendingAccount(null)
    } finally {
      setVerifying(false)
    }
  }

  async function handleRequestChanges() {
    if (!id || !feedbackMessage.trim()) {
      setActionError('Please enter a message for the applicant.')
      return
    }
    setActionError(null)
    setRequestChangesSubmitting(true)
    try {
      await requestVerificationChanges(id, feedbackMessage.trim())
      setShowRequestChanges(false)
      setFeedbackMessage('')
      await load()
    } catch (e: unknown) {
      setActionError(e instanceof Error ? e.message : 'Failed to save feedback')
    } finally {
      setRequestChangesSubmitting(false)
    }
  }

  async function handleAddDeduction() {
    if (!id || !deductionAmount || !deductionReason.trim()) {
      setActionError('Amount and reason are required')
      return
    }
    const amt = parseFloat(deductionAmount)
    if (isNaN(amt) || amt <= 0) {
      setActionError('Amount must be greater than 0')
      return
    }
    setActionError(null)
    setAddDeductionSubmitting(true)
    try {
      const result = await createDeductionAdmin(id, {
        amount: amt,
        reason: deductionReason.trim(),
        deduction_date: deductionDate || undefined,
      })
      if ('error' in result) {
        setActionError(result.error)
        return
      }
      setShowAddDeduction(false)
      setDeductionAmount('')
      setDeductionReason('')
      setDeductionDate(format(new Date(), 'yyyy-MM-dd'))
      await load()
    } catch (e: unknown) {
      setActionError(e instanceof Error ? e.message : 'Failed to add deduction')
    } finally {
      setAddDeductionSubmitting(false)
    }
  }

  async function handleResetPassword() {
    if (!id || !newPassword.trim() || newPassword !== confirmPassword) {
      setActionError('Passwords must match and be at least 8 characters')
      return
    }
    if (newPassword.trim().length < 8) {
      setActionError('Password must be at least 8 characters')
      return
    }
    setActionError(null)
    setResettingPassword(true)
    try {
      await resetVendorPassword(id, newPassword.trim())
      setNewPassword('')
      setConfirmPassword('')
      setShowResetPassword(false)
      await load()
    } catch (e: unknown) {
      setActionError(e instanceof Error ? e.message : 'Failed to reset password')
    } finally {
      setResettingPassword(false)
    }
  }

  async function handleApproveDeactivation() {
    if (!deactivationRequest) return
    setDeactivationActing(true)
    setActionError(null)
    try {
      const result = await approveDeactivationRequest(deactivationRequest.id)
      if ('error' in result) {
        setActionError(result.error)
      } else {
        await load()
      }
    } finally {
      setDeactivationActing(false)
    }
  }

  async function handleRejectDeactivation() {
    if (!deactivationRequest) return
    setDeactivationActing(true)
    setActionError(null)
    try {
      const result = await rejectDeactivationRequest(deactivationRequest.id)
      if ('error' in result) {
        setActionError(result.error)
      } else {
        await load()
      }
    } finally {
      setDeactivationActing(false)
    }
  }

  if (!id) return null

  const reportRange = {
    rangeStart,
    rangeEnd,
    datePreset,
    onDatePreset: setDatePreset,
    customStart,
    customEnd,
    onCustomStart: setCustomStart,
    onCustomEnd: setCustomEnd,
    onPrint: handlePrint,
  }

  return (
    <div className="page-container space-y-6">
      <div className="no-print">
        <Link
          href="/dashboard/vendors"
          className="inline-flex items-center gap-2 text-slate-600 hover:text-emerald-700 text-sm font-medium"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to vendors
        </Link>
      </div>

      {loading ? (
        <div className="data-card flex items-center justify-center py-16">
          <Loader2 className="w-8 h-8 text-emerald-500 animate-spin" />
        </div>
      ) : error || !vendor ? (
        <div className="data-card flex items-center gap-3 p-6 text-red-600">
          <AlertCircle className="w-5 h-5" />
          <span>{error ?? 'Vendor not found'}</span>
        </div>
      ) : (
        <>
          <VendorStatusBanners
            canVerify={canVerify}
            verifying={verifying}
            onVerify={handleVerify}
            awaitingVendorDocs={awaitingVendorDocs}
            deactivationRequest={deactivationRequest}
          />

          <div id="report-print-area" className="space-y-6">
            <VendorProfileCard vendor={vendor} balance={balance} productCount={productCount} />

            {isAdminManagedVendor(vendor) && (
              <div className="no-print flex items-start gap-3 p-4 rounded-xl bg-amber-50 border border-amber-200">
                <FileText className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
                <div>
                  <p className="font-semibold text-amber-900">Admin-managed vendor</p>
                  <p className="text-sm text-amber-800 mt-1">
                    No portal login. Use the <strong>Vendor report</strong> tab to print the same statement and analytics they would receive.
                  </p>
                  {vendor.report_delivery_notes && (
                    <p className="text-sm text-amber-700 mt-2">
                      Delivery notes: {vendor.report_delivery_notes}
                    </p>
                  )}
                </div>
              </div>
            )}

            <VendorServiceChargePanel
              vendor={vendor}
              status={status}
              serviceChargePaid={serviceChargePaid}
              serviceChargeLifecycle={serviceChargeLifecycle}
              serviceChargePaidAt={serviceChargePaidAt}
              onServiceChargePaidAt={setServiceChargePaidAt}
              serviceChargeYears={serviceChargeYears}
              onServiceChargeYears={setServiceChargeYears}
              canExtendCurrentSubscription={canExtendCurrentSubscription}
              serviceChargeMode={serviceChargeMode}
              onServiceChargeMode={setServiceChargeMode}
              serviceChargePreview={serviceChargePreview}
              recordingServiceCharge={recordingServiceCharge}
              onRecord={() => setPendingAccount('service_charge')}
            />

            <VendorAccountPanel
              vendor={vendor}
              actionError={actionError}
              status={status}
              canVerify={canVerify}
              verifying={verifying}
              onVerify={handleVerify}
              onRequestReactivate={() => setPendingAccount('reactivate')}
              onRequestSuspend={() => setPendingAccount('suspend')}
              canSuspendForExpiry={canSuspendForExpiry}
              facilityExpired={facilityExpired}
              showPassword={showPassword}
              onTogglePassword={() => setShowPassword((p) => !p)}
              showResetPassword={showResetPassword}
              onShowResetPassword={() => setShowResetPassword(true)}
              newPassword={newPassword}
              onNewPassword={setNewPassword}
              confirmPassword={confirmPassword}
              onConfirmPassword={setConfirmPassword}
              resettingPassword={resettingPassword}
              onResetPassword={handleResetPassword}
              onCancelResetPassword={() => {
                setShowResetPassword(false)
                setNewPassword('')
                setConfirmPassword('')
                setActionError(null)
              }}
              showRequestChanges={showRequestChanges}
              onShowRequestChanges={() => setShowRequestChanges(true)}
              feedbackMessage={feedbackMessage}
              onFeedbackMessage={setFeedbackMessage}
              requestChangesSubmitting={requestChangesSubmitting}
              onRequestChanges={handleRequestChanges}
              onCancelRequestChanges={() => {
                setShowRequestChanges(false)
                setFeedbackMessage('')
                setActionError(null)
              }}
              deactivationRequest={deactivationRequest}
              deactivationActing={deactivationActing}
              balance={balance}
              onApproveDeactivation={handleApproveDeactivation}
              onRejectDeactivation={handleRejectDeactivation}
            />

            <div className="no-print flex flex-wrap gap-2 border-b border-slate-200 pb-4">
              {([
                { key: 'overview', label: 'Overview', icon: User },
                { key: 'vendor-portal', label: 'Vendor report', icon: FileText },
                { key: 'sales', label: 'Sales report', icon: TrendingUp },
                { key: 'products', label: 'Products report', icon: Package },
                { key: 'deductions', label: 'Deductions', icon: MinusCircle },
              ] as const).map(({ key, label, icon: Icon }) => (
                <button
                  key={key}
                  onClick={() => setActiveTab(key)}
                  className={cn(
                    'inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-medium transition-all',
                    activeTab === key
                      ? 'bg-emerald-600 text-white shadow-md'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  )}
                >
                  <Icon className="w-4 h-4" />
                  {label}
                </button>
              ))}
            </div>

            {activeTab === 'overview' && (
              <VendorOverviewTab
                allSales={allSales}
                balance={balance}
                productCount={productCount}
                payouts={payouts}
              />
            )}

            {activeTab === 'vendor-portal' && (
              <VendorPortalReport
                vendorId={id}
                vendorName={vendor.name}
                contactPersonName={vendor.contact_person_name}
                accessMode={vendor.access_mode}
                previewLabel={
                  isAdminManagedVendor(vendor)
                    ? 'Printable report for this admin-managed vendor — hand over in person or via WhatsApp.'
                    : 'Preview what this vendor sees on their portal statement (agreed price only, no markup).'
                }
              />
            )}

            {activeTab === 'sales' && (
              <VendorSalesTab vendorName={vendor.name} allSales={allSales} {...reportRange} />
            )}

            {activeTab === 'products' && (
              <VendorProductsTab vendorName={vendor.name} allSales={allSales} {...reportRange} />
            )}

            {activeTab === 'deductions' && (
              <VendorDeductionsTab
                deductions={deductions}
                showAddDeduction={showAddDeduction}
                onShowAddDeduction={() => {
                  setShowAddDeduction(true)
                  setActionError(null)
                }}
                onHideAddDeduction={() => {
                  setShowAddDeduction(false)
                  setActionError(null)
                }}
                actionError={actionError}
                deductionAmount={deductionAmount}
                onDeductionAmount={setDeductionAmount}
                deductionReason={deductionReason}
                onDeductionReason={setDeductionReason}
                deductionDate={deductionDate}
                onDeductionDate={setDeductionDate}
                addDeductionSubmitting={addDeductionSubmitting}
                onAddDeduction={handleAddDeduction}
              />
            )}
          </div>
        </>
      )}
      <ConfirmDialog
        open={pendingAccount !== null}
        title={
          pendingAccount === 'suspend'
            ? 'Suspend this vendor?'
            : pendingAccount === 'reactivate'
              ? 'Reactivate this vendor?'
              : 'Record this service charge?'
        }
        description={
          pendingAccount === 'suspend'
            ? 'They will not be able to log in until reactivated.'
            : pendingAccount === 'reactivate'
              ? 'They will be able to log in again.'
              : [
                  `Record service charge for ${vendor?.name ?? 'this vendor'}.`,
                  '',
                  ...(serviceChargePreview?.detailLines ?? []),
                  '',
                  serviceChargePreview ? `Summary: ${serviceChargePreview.summary}` : '',
                ].join('\n')
        }
        confirmLabel={
          pendingAccount === 'suspend'
            ? 'Suspend'
            : pendingAccount === 'reactivate'
              ? 'Reactivate'
              : 'Record payment'
        }
        destructive={pendingAccount === 'suspend'}
        busy={verifying || recordingServiceCharge}
        onConfirm={() => {
          if (pendingAccount === 'suspend') void handleSuspend()
          else if (pendingAccount === 'reactivate') void handleReactivate()
          else void handleRecordServiceCharge()
        }}
        onClose={() => {
          if (!verifying && !recordingServiceCharge) setPendingAccount(null)
        }}
      />
    </div>
  )
}
