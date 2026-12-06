'use client'

import { useState, useEffect } from 'react'
import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import {
  LayoutDashboard, Users, Package, ShoppingCart, Upload,
  CreditCard, BarChart3, LogOut, Menu, ChevronRight, ChevronDown, ChevronUp,
  Building2, RotateCcw, Inbox, Truck, Store, Layers, FileText, HelpCircle, User, MessageCircle, PowerOff, Settings,
  Shield, UserCog, KeyRound, ScrollText,
  Crown, BadgeDollarSign, Scale, ClipboardList, CalendarRange, HeartPulse, ArchiveRestore,
  ShieldAlert, Database, SlidersHorizontal, DatabaseBackup, PanelLeftClose, PanelLeft, ShieldCheck
} from 'lucide-react'
import { cn } from '@/lib/utils'
import { isNavActive } from '@/lib/nav-active'
import { permKey } from '@/lib/auth/permissions'
import { deliveryService } from '@/services/delivery.service'
import { payoutService } from '@/services/payout.service'
import { ServiceChargeBanner } from '@/components/vendors/ServiceChargeBanner'
import { DistroGHLogo } from '@/components/shared/DistroGHLogo'
import { TooltipProvider } from '@/components/ui/tooltip'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { useSessionContext } from '@/lib/client/session-context'
import type { ServiceChargeBanner as ServiceChargeBannerData } from '@/lib/vendor-service-charge'

type NavGroup = 'overview' | 'catalog' | 'operate' | 'money' | 'admin'

type NavItem = {
  href: string
  label: string
  icon: typeof LayoutDashboard
  roles: string[]
  group: NavGroup
  /** When set, non-elevated admins need module:read in JWT permissions. */
  permissionModule?: string
}

const NAV_GROUPS: { id: NavGroup; label: string }[] = [
  { id: 'overview', label: 'Overview' },
  { id: 'catalog', label: 'Catalog' },
  { id: 'operate', label: 'Operate' },
  { id: 'money', label: 'Money' },
  { id: 'admin', label: 'Admin' },
]

// Define navigation items with role-based access
const navItems: NavItem[] = [
  { 
    href: '/dashboard', 
    label: 'Dashboard', 
    icon: LayoutDashboard,
    roles: ['admin', 'user'],
    group: 'overview',
  },
  { 
    href: '/dashboard/vendor', 
    label: 'Dashboard', 
    icon: LayoutDashboard,
    roles: ['vendor'],
    group: 'overview',
  },
  { 
    href: '/dashboard/vendor/payouts', 
    label: 'Payout history', 
    icon: CreditCard,
    roles: ['vendor'],
    group: 'money',
  },
  { 
    href: '/dashboard/vendor/statement', 
    label: 'Statement', 
    icon: FileText,
    roles: ['vendor'],
    group: 'money',
  },
  {
    href: '/dashboard/vendor/activity',
    label: 'Product flow',
    icon: ClipboardList,
    roles: ['vendor'],
    group: 'catalog',
  },
  { 
    href: '/dashboard/vendor/delivery-status', 
    label: 'Delivery status', 
    icon: Truck,
    roles: ['vendor'],
    group: 'operate',
  },
  { 
    href: '/dashboard/vendors', 
    label: 'Vendors', 
    icon: Users,
    roles: ['admin'],
    group: 'catalog',
  },
  {
    href: '/dashboard/vendors/activity',
    label: 'Vendor flow',
    icon: ClipboardList,
    roles: ['admin'],
    group: 'catalog',
  },
  {
    href: '/dashboard/vendors/stock-timeline',
    label: 'Stock timeline',
    icon: CalendarRange,
    roles: ['admin'],
    group: 'catalog',
  },
  { 
    href: '/dashboard/admin/applications', 
    label: 'Applications', 
    icon: Building2,
    roles: ['admin'],
    group: 'catalog',
  },
  { 
    href: '/dashboard/products', 
    label: 'Products', 
    icon: Package,
    roles: ['admin', 'vendor'],
    permissionModule: 'products',
    group: 'catalog',
  },
  { 
    href: '/dashboard/sales', 
    label: 'Sales', 
    icon: ShoppingCart,
    roles: ['admin', 'vendor', 'user'],
    group: 'operate',
  },
  { 
    href: '/dashboard/sales/import', 
    label: 'Import Sales', 
    icon: Upload,
    roles: ['admin'],
    group: 'operate',
  },
  {
    href: '/dashboard/data-management/historical-migrations',
    label: 'Data Management',
    icon: DatabaseBackup,
    roles: ['admin'],
    group: 'admin',
  },
  { 
    href: '/dashboard/returns', 
    label: 'Returns', 
    icon: RotateCcw,
    roles: ['admin', 'vendor'],
    permissionModule: 'returns',
    group: 'operate',
  },
  { 
    href: '/dashboard/receiving', 
    label: 'Receiving', 
    icon: Inbox,
    roles: ['admin', 'vendor'],
    group: 'operate',
  },
  { 
    href: '/dashboard/deliveries', 
    label: 'Deliveries', 
    icon: Truck,
    roles: ['admin'],
    permissionModule: 'deliveries',
    group: 'operate',
  },
  { 
    href: '/dashboard/supermarkets', 
    label: 'Supermarkets', 
    icon: Store,
    roles: ['admin', 'user'],
    group: 'operate',
  },
  { 
    href: '/dashboard/stock-at-supermarkets', 
    label: 'Store stock', 
    icon: Layers,
    roles: ['admin', 'user'],
    group: 'operate',
  },
  { 
    href: '/dashboard/payouts', 
    label: 'Payouts', 
    icon: CreditCard,
    roles: ['admin'],
    permissionModule: 'payouts',
    group: 'money',
  },
  { 
    href: '/dashboard/reports', 
    label: 'Reports', 
    icon: BarChart3,
    roles: ['admin', 'user'],
    group: 'money',
  },
  { 
    href: '/dashboard/settings', 
    label: 'Settings', 
    icon: Settings,
    roles: ['admin'],
    group: 'admin',
  },
]

export default function AppLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname()
  const router = useRouter()
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false)
  // Session data comes from the app-wide <SessionProvider> (see app/layout.tsx) instead of this
  // component fetching /api/me itself — avoids one more redundant round trip on every page load.
  const { data: sessionData } = useSessionContext()
  const userRole: string | null = sessionData?.role ?? null
  const userAdminRole = sessionData?.admin_role ?? null
  const userPermissions = sessionData?.permissions ?? null
  const userEmail = sessionData?.email ?? ''
  const displayName = sessionData?.display_name ?? null
  const serviceChargeBanner: ServiceChargeBannerData | null =
    sessionData?.role === 'vendor' ? (sessionData.service_charge?.banner ?? null) : null
  const [vendorInfo, setVendorInfo] = useState<{ name: string } | null>(null)
  const [vendorProfileOpen, setVendorProfileOpen] = useState(false)
  const [pendingDeliveries, setPendingDeliveries] = useState(0)
  const [pendingPayoutAlerts, setPendingPayoutAlerts] = useState(0)

  useEffect(() => {
    try {
      const stored = localStorage.getItem('distrogh-sidebar-collapsed')
      // eslint-disable-next-line react-hooks/set-state-in-effect -- one-time sync read of localStorage (browser-only API) on mount; no external-system subscription here.
      if (stored === 'true') setSidebarCollapsed(true)
    } catch {
      /* ignore */
    }
  }, [])

  const toggleSidebarCollapsed = () => {
    setSidebarCollapsed((prev) => {
      const next = !prev
      try {
        localStorage.setItem('distrogh-sidebar-collapsed', String(next))
      } catch {
        /* ignore */
      }
      return next
    })
  }

  // Vendor display name isn't part of the session payload — fetch it once we know the vendor_id.
  useEffect(() => {
    const vendorId = sessionData?.role === 'vendor' ? sessionData.vendor_id : null
    if (!vendorId) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- derived-state reset (no vendor on this session), not a fetch; the fetch below already uses a cancelled guard.
      setVendorInfo(null)
      return
    }
    let cancelled = false
    fetch(`/api/vendors/${vendorId}`, { cache: 'no-store' })
      .then((res) => res.json().catch(() => null))
      .then((json) => {
        if (cancelled) return
        if (json?.success && json?.data?.name) {
          setVendorInfo({ name: String(json.data.name) })
        } else {
          setVendorInfo(null)
        }
      })
      .catch(() => {
        if (!cancelled) setVendorInfo(null)
      })
    return () => {
      cancelled = true
    }
  }, [sessionData])

  useEffect(() => {
    if (userRole !== 'admin') return
    const refetchDeliveries = () =>
      deliveryService.getPendingDeliveryCount().then(setPendingDeliveries).catch(() => {})
    const refetchPayouts = () =>
      payoutService
        .getPendingSummary()
        .then((s) => setPendingPayoutAlerts(s.alert_count))
        .catch(() => setPendingPayoutAlerts(0))

    refetchDeliveries()
    refetchPayouts()

    const onDelivery = () => refetchDeliveries()
    const onPayout = () => refetchPayouts()
    window.addEventListener('delivery-confirmed', onDelivery)
    window.addEventListener('delivery-created', onDelivery)
    window.addEventListener('payout-updated', onPayout)
    return () => {
      window.removeEventListener('delivery-confirmed', onDelivery)
      window.removeEventListener('delivery-created', onDelivery)
      window.removeEventListener('payout-updated', onPayout)
    }
  }, [userRole])

  const handleLogout = async () => {
    await fetch('/api/auth/logout', { method: 'POST' }).catch(() => {})
    router.push('/login')
    router.refresh()
  }

  // Filter navigation items based on user role. When role not yet loaded, only show items
  // that include vendor (minimal set so we never show Supermarkets, Reports, etc. to vendors)
  const visibleNavItems = navItems.filter((item) => {
    if (!userRole) return false
    if (!item.roles.includes(userRole)) return false
    if (userRole !== 'admin' || !item.permissionModule) return true
    if (userAdminRole === 'developer' || userAdminRole === 'super_admin') return true
    return userPermissions?.includes(permKey(item.permissionModule, 'read')) ?? false
  })

  const profileHref =
    userRole === 'vendor' ? '/dashboard/vendor/profile' : '/dashboard/profile'

  const isProfileActive =
    pathname === profileHref || pathname.startsWith(`${profileHref}/`)

  const sidebarContent = (collapsed: boolean) => (
    <div className="flex flex-col h-full">
      {/* Logo - compact */}
      <div className={cn('px-4 py-3 border-b border-slate-100', collapsed && 'px-2 flex justify-center')}>
        {collapsed ? (
          <DistroGHLogo size="sm" href="/dashboard" />
        ) : (
          <DistroGHLogo size="sm" href="/dashboard" />
        )}
      </div>

      {/* Ghana accent strip */}
      <div className="ghana-accent" />

      {/* User info badge - compact */}
      {userRole && !collapsed && (
        <div className="px-4 py-2 bg-slate-50 border-b border-slate-100">
          <div className="flex items-center gap-2">
            <div className={cn(
              'px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wide',
              userAdminRole === 'developer' && 'bg-violet-100 text-violet-700',
              userAdminRole === 'super_admin' && 'bg-purple-100 text-purple-700',
              userAdminRole === 'admin' && 'bg-brand-100 text-brand-700',
              userAdminRole === 'user' && 'bg-slate-200 text-slate-700',
              !userAdminRole && userRole === 'admin' && 'bg-brand-100 text-brand-700',
              userRole === 'vendor' && 'bg-blue-100 text-blue-700',
            )}>
              {userAdminRole ? userAdminRole.replace(/_/g, ' ') : userRole}
            </div>
            <span className="text-xs text-slate-500 truncate">{displayName || userEmail}</span>
          </div>
        </div>
      )}

      {/* Navigation - compact so all items fit without scrolling on typical screens */}
      <nav className="flex-1 min-h-0 px-2 py-3 overflow-y-auto custom-scrollbar">
        {NAV_GROUPS.flatMap((group) => {
          const items = visibleNavItems.filter((item) => item.group === group.id)
          return items.length === 0 ? [] : [{ ...group, items }]
        }).map((group, groupIndex) => {
          const hrefs = visibleNavItems.map((item) => item.href)
          return (
            <div key={group.id} className="mt-3 first:mt-0">
              {!collapsed ? (
                <p className="px-2.5 pb-1.5 text-[10px] font-semibold uppercase tracking-widest text-slate-400">
                  {group.label}
                </p>
              ) : groupIndex > 0 ? (
                <div className="mx-2 mb-1 h-px bg-slate-200" />
              ) : null}
              <div className="space-y-0.5">
                {group.items.map(({ href, label, icon: Icon }) => {
                  const isActive = isNavActive(pathname, href, hrefs)
                  const isDeliveries = href === '/dashboard/deliveries'
                  const isPayouts = href === '/dashboard/payouts'
                  const hasPending =
                    (isDeliveries && pendingDeliveries > 0) ||
                    (isPayouts && pendingPayoutAlerts > 0)
                  const pendingTitle = isPayouts
                    ? `${pendingPayoutAlerts} payment(s) need attention`
                    : `${pendingDeliveries} pending delivery(ies)`
                  return (
                    <Link
                      key={href}
                      href={href}
                      onClick={() => setSidebarOpen(false)}
                      className={cn(
                        'sidebar-link',
                        collapsed && 'justify-center px-2',
                        hasPending && !isActive && 'text-red-600 hover:bg-red-50 hover:text-red-700',
                        isActive && !hasPending && 'active',
                        isActive && hasPending && 'bg-red-50 text-red-800 font-semibold border-l-2 border-red-500'
                      )}
                      title={collapsed ? label : undefined}
                    >
                      <Icon className={cn('w-4 h-4 flex-shrink-0', hasPending && 'text-red-500')} />
                      {!collapsed && <span className="flex-1 truncate">{label}</span>}
                      {!collapsed && hasPending && (
                        <span className="shrink-0 w-2 h-2 rounded-full bg-red-500" title={pendingTitle} />
                      )}
                      {!collapsed && isActive && !hasPending && <ChevronRight className="w-3 h-3 opacity-50 flex-shrink-0" />}
                      {!collapsed && isActive && hasPending && <ChevronRight className="w-3 h-3 text-red-500 flex-shrink-0" />}
                    </Link>
                  )
                })}
              </div>
            </div>
          )
        })}

        {/* Administration section — visible to super_admin and developer */}
        {(userAdminRole === 'super_admin' || userAdminRole === 'developer') && (
          <div className="mt-4">
            {!collapsed && (
              <p className="px-2.5 pb-1.5 text-[10px] font-semibold uppercase tracking-widest text-purple-400">
                Administration
              </p>
            )}
            <div className="space-y-0.5">
              {[
                { href: '/dashboard/administration/admin-accounts', label: 'Admin Accounts', icon: UserCog },
                { href: '/dashboard/administration/roles-permissions', label: 'Roles & Permissions', icon: KeyRound },
                { href: '/dashboard/administration/audit-logs', label: 'Audit Logs', icon: ScrollText },
              ].map(({ href, label, icon: Icon }) => {
                const isActive = pathname === href || pathname.startsWith(href + '/')
                return (
                  <Link
                    key={href}
                    href={href}
                    onClick={() => setSidebarOpen(false)}
                    className={cn(
                      'flex items-center gap-2.5 px-2.5 py-2 rounded-lg transition-all duration-150 text-xs font-medium',
                      collapsed && 'justify-center px-2',
                      isActive
                        ? 'bg-purple-50 text-purple-800 font-semibold border-l-2 border-purple-500'
                        : 'text-slate-600 hover:bg-purple-50 hover:text-purple-700'
                    )}
                    title={collapsed ? label : undefined}
                  >
                    <Icon className="w-4 h-4 flex-shrink-0" />
                    {!collapsed && <span className="flex-1 truncate">{label}</span>}
                    {!collapsed && isActive && <ChevronRight className="w-3 h-3 opacity-50 flex-shrink-0" />}
                  </Link>
                )
              })}
            </div>
          </div>
        )}

        {/* Platform Management section — visible to developer only */}
        {userAdminRole === 'developer' && (
          <div className="mt-4">
            {!collapsed && (
              <p className="px-2.5 pb-1.5 text-[10px] font-semibold uppercase tracking-widest text-violet-400">
                Platform Management
              </p>
            )}
            <div className="space-y-0.5">
              {[
                { href: '/dashboard/platform', label: 'Overview', icon: LayoutDashboard },
                { href: '/dashboard/platform/developer-accounts', label: 'Developer Accounts', icon: Crown },
                { href: '/dashboard/platform/revenue', label: 'Platform Revenue', icon: BadgeDollarSign },
                { href: '/dashboard/platform/reconciliation', label: 'Reconciliation', icon: Scale },
                { href: '/dashboard/platform/data-integrity', label: 'Data Integrity', icon: ShieldCheck },
                { href: '/dashboard/platform/audit-center', label: 'Audit Center', icon: ClipboardList },
                { href: '/dashboard/platform/system-health', label: 'System Health', icon: HeartPulse },
                { href: '/dashboard/platform/data-recovery', label: 'Data Recovery', icon: ArchiveRestore },
                { href: '/dashboard/platform/security', label: 'Security Center', icon: ShieldAlert },
                { href: '/dashboard/platform/database', label: 'Database', icon: Database },
                { href: '/dashboard/platform/configuration', label: 'Configuration', icon: SlidersHorizontal },
              ].map(({ href, label, icon: Icon }) => {
                const isActive = pathname === href ||
                  (href !== '/dashboard/platform' && pathname.startsWith(href + '/'))
                return (
                  <Link
                    key={href}
                    href={href}
                    onClick={() => setSidebarOpen(false)}
                    className={cn(
                      'flex items-center gap-2.5 px-2.5 py-2 rounded-lg transition-all duration-150 text-xs font-medium',
                      collapsed && 'justify-center px-2',
                      isActive
                        ? 'bg-violet-50 text-violet-800 font-semibold border-l-2 border-violet-500'
                        : 'text-slate-600 hover:bg-violet-50 hover:text-violet-700'
                    )}
                    title={collapsed ? label : undefined}
                  >
                    <Icon className="w-4 h-4 flex-shrink-0" />
                    {!collapsed && <span className="flex-1 truncate">{label}</span>}
                    {!collapsed && isActive && <ChevronRight className="w-3 h-3 opacity-50 flex-shrink-0" />}
                  </Link>
                )
              })}
            </div>
          </div>
        )}
      </nav>

      {/* Footer - one account button; Support, Profile and Sign Out open upward from it */}
      <div className="p-3 border-t border-slate-100">
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button
              type="button"
              className={cn(
                'group w-full flex items-center gap-2.5 rounded-lg px-2 py-2 text-left transition-colors',
                'hover:bg-slate-100 data-[state=open]:bg-slate-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500',
                collapsed && 'justify-center px-1'
              )}
              title={collapsed ? 'Account' : undefined}
              aria-label="Account menu"
            >
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-brand-100 text-xs font-bold text-brand-700">
                {(displayName || userEmail || '?').charAt(0).toUpperCase()}
              </span>
              {!collapsed && (
                <>
                  <span className="flex-1 min-w-0 truncate text-xs font-medium text-slate-700">
                    {displayName || userEmail || 'Account'}
                  </span>
                  <ChevronUp className="h-3.5 w-3.5 shrink-0 text-slate-400 transition-transform group-data-[state=open]:rotate-180" />
                </>
              )}
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent side="top" align="start" sideOffset={8} className="w-56 p-1.5">
            {(userRole === 'vendor' || userRole === 'admin') && (
              <DropdownMenuItem asChild className="cursor-pointer text-xs">
                <Link
                  href="/dashboard/support"
                  onClick={() => setSidebarOpen(false)}
                  className={cn(
                    (pathname === '/dashboard/support' || pathname.startsWith('/dashboard/support/')) &&
                      'bg-brand-50 text-brand-700 font-semibold'
                  )}
                >
                  <HelpCircle className="w-3.5 h-3.5" />
                  Contact / Support
                </Link>
              </DropdownMenuItem>
            )}
            {userRole && (
              <DropdownMenuItem asChild className="cursor-pointer text-xs">
                <Link
                  href={profileHref}
                  onClick={() => setSidebarOpen(false)}
                  className={cn(isProfileActive && 'bg-brand-50 text-brand-700 font-semibold')}
                >
                  <User className="w-3.5 h-3.5" />
                  Profile
                </Link>
              </DropdownMenuItem>
            )}
            <DropdownMenuSeparator />
            <DropdownMenuItem
              className="cursor-pointer text-xs text-slate-600 focus:bg-red-50 focus:text-red-600"
              onSelect={() => {
                setSidebarOpen(false)
                handleLogout()
              }}
            >
              <LogOut className="w-3.5 h-3.5" />
              Sign Out
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </div>
  )

  return (
    <div className="app-layout-root flex h-screen bg-slate-50 overflow-hidden">
      {/* Desktop Sidebar */}
      <aside className={cn(
        'app-layout-sidebar no-print hidden lg:flex flex-col bg-white border-r border-slate-200/80 shrink-0 shadow-sm transition-[width] duration-200',
        sidebarCollapsed ? 'w-[4.5rem]' : 'w-64'
      )}>
        {sidebarContent(sidebarCollapsed)}
      </aside>

      {/* Mobile Sidebar Overlay */}
      {sidebarOpen && (
        <div
          className="app-layout-mobile-overlay no-print fixed inset-0 z-40 lg:hidden"
          onClick={() => setSidebarOpen(false)}
        >
          <div className="absolute inset-0 bg-black/30 backdrop-blur-sm" />
          <aside
            className="absolute left-0 top-0 h-full w-60 bg-white shadow-xl transform transition-transform duration-300 ease-in-out"
            onClick={(e) => e.stopPropagation()}
          >
            {sidebarContent(false)}
          </aside>
        </div>
      )}

      {/* Main Content */}
      <main className="app-layout-main flex-1 flex flex-col overflow-hidden min-w-0">
        {/* Desktop shell bar — sidebar toggle + space for page actions */}
        <header className="app-layout-header no-print hidden lg:flex items-center gap-3 px-4 py-2.5 bg-white border-b border-slate-100 shrink-0">
          <button
            type="button"
            onClick={toggleSidebarCollapsed}
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-800 transition-colors"
            aria-label={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            {sidebarCollapsed ? <PanelLeft className="h-5 w-5" /> : <PanelLeftClose className="h-5 w-5" />}
          </button>
        </header>

        {/* Top bar - vendor profile dropdown (visible for vendors on desktop) */}
        {userRole === 'vendor' && (
          <header className="app-layout-header no-print hidden lg:flex items-center justify-end px-4 py-2 sm:px-6 bg-white border-b border-slate-100 shrink-0">
            <div className="relative">
              <button
                type="button"
                onClick={() => setVendorProfileOpen((o) => !o)}
                className="flex items-center gap-2 px-3 py-2 rounded-lg text-slate-600 hover:bg-slate-100 hover:text-slate-900 transition-colors"
                aria-expanded={vendorProfileOpen}
                aria-haspopup="true"
              >
                <User className="w-5 h-5 text-slate-500" />
                <span className="text-sm font-medium hidden sm:inline">
                  {vendorInfo?.name ?? 'Profile'}
                </span>
                <ChevronDown className={cn('w-4 h-4 transition-transform', vendorProfileOpen && 'rotate-180')} />
              </button>
              {vendorProfileOpen && (
                <>
                  <div className="fixed inset-0 z-40" onClick={() => setVendorProfileOpen(false)} aria-hidden="true" />
                  <div className="absolute right-0 top-full mt-1 py-1 w-56 bg-white rounded-xl shadow-lg border border-slate-200 z-50">
                    <Link
                      href="/dashboard/vendor/profile"
                      onClick={() => setVendorProfileOpen(false)}
                      className="flex items-center gap-2.5 px-4 py-2.5 text-sm text-slate-700 hover:bg-slate-50"
                    >
                      <User className="w-4 h-4 text-slate-500" />
                      Update contact & company details
                    </Link>
                    <Link
                      href="/dashboard/support"
                      onClick={() => setVendorProfileOpen(false)}
                      className="flex items-center gap-2.5 px-4 py-2.5 text-sm text-slate-700 hover:bg-slate-50"
                    >
                      <MessageCircle className="w-4 h-4 text-slate-500" />
                      Contact support
                    </Link>
                    <Link
                      href="/dashboard/vendor/request-deactivation"
                      onClick={() => setVendorProfileOpen(false)}
                      className="flex items-center gap-2.5 px-4 py-2.5 text-sm text-slate-700 hover:bg-slate-50"
                    >
                      <PowerOff className="w-4 h-4 text-slate-500" />
                      Request deactivation
                    </Link>
                  </div>
                </>
              )}
            </div>
          </header>
        )}

        {/* Mobile Header - touch-friendly for vendors on the move */}
        <header className="app-layout-header no-print lg:hidden flex items-center justify-between px-4 py-3 sm:p-4 bg-white border-b border-slate-100 shrink-0">
          <button
            onClick={() => setSidebarOpen(true)}
            className="min-h-[44px] min-w-[44px] flex items-center justify-center -ml-2 rounded-lg text-slate-500 hover:bg-slate-100 active:bg-slate-200 transition-colors"
            aria-label="Open menu"
          >
            <Menu className="w-6 h-6" />
          </button>

          <div className="flex items-center gap-2">
            {userRole === 'vendor' && (
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setVendorProfileOpen((o) => !o)}
                  className="flex items-center gap-1.5 px-2.5 py-2 rounded-lg text-slate-600 hover:bg-slate-100 min-h-[44px]"
                  aria-expanded={vendorProfileOpen}
                >
                  <User className="w-5 h-5 text-slate-500" />
                  <ChevronDown className={cn('w-4 h-4', vendorProfileOpen && 'rotate-180')} />
                </button>
                {vendorProfileOpen && (
                  <>
                    <div className="fixed inset-0 z-40" onClick={() => setVendorProfileOpen(false)} aria-hidden="true" />
                    <div className="absolute right-0 top-full mt-1 py-1 w-52 bg-white rounded-xl shadow-lg border border-slate-200 z-50">
                      <Link href="/dashboard/vendor/profile" onClick={() => setVendorProfileOpen(false)} className="flex items-center gap-2 px-4 py-2.5 text-sm text-slate-700 hover:bg-slate-50">
                        <User className="w-4 h-4 text-slate-500" />
                        Profile
                      </Link>
                      <Link href="/dashboard/support" onClick={() => setVendorProfileOpen(false)} className="flex items-center gap-2 px-4 py-2.5 text-sm text-slate-700 hover:bg-slate-50">
                        <MessageCircle className="w-4 h-4 text-slate-500" />
                        Contact support
                      </Link>
                      <Link href="/dashboard/vendor/request-deactivation" onClick={() => setVendorProfileOpen(false)} className="flex items-center gap-2 px-4 py-2.5 text-sm text-slate-700 hover:bg-slate-50">
                        <PowerOff className="w-4 h-4 text-slate-500" />
                        Request deactivation
                      </Link>
                    </div>
                  </>
                )}
              </div>
            )}
            {userRole && (
              <div className={cn(
                'px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wide',
                userAdminRole === 'developer' && 'bg-violet-100 text-violet-700',
                userAdminRole === 'super_admin' && 'bg-purple-100 text-purple-700',
                userAdminRole === 'admin' && 'bg-brand-100 text-brand-700',
                userAdminRole === 'user' && 'bg-slate-200 text-slate-700',
                !userAdminRole && userRole === 'admin' && 'bg-brand-100 text-brand-700',
                userRole === 'vendor' && 'bg-blue-100 text-blue-700',
                userRole === 'user' && !userAdminRole && 'bg-slate-200 text-slate-700',
              )}>
                {userAdminRole ? userAdminRole.replace(/_/g, ' ') : userRole}
              </div>
            )}
            <div className="text-right min-w-0">
              <span className="text-xs text-slate-500 truncate block max-w-[140px]">
                {displayName || userEmail}
              </span>
              {vendorInfo && (
                <span className="text-xs text-slate-600 font-medium block truncate max-w-[140px]">
                  {vendorInfo.name}
                </span>
              )}
            </div>
          </div>
        </header>

        {userRole === 'vendor' && serviceChargeBanner && (
          <ServiceChargeBanner banner={serviceChargeBanner} />
        )}

        {/* Page Content — horizontal padding lives here; pages use .page-container for width */}
        <div className="app-layout-content flex-1 overflow-y-auto overflow-x-hidden px-4 py-5 sm:px-6 sm:py-6 lg:px-8 lg:py-8 bg-slate-50/90">
          <TooltipProvider delayDuration={250}>{children}</TooltipProvider>
        </div>
      </main>
    </div>
  )
}
