import { useState } from 'react'
import { Link, NavLink, Navigate, Outlet, useNavigate } from 'react-router-dom'
import {
  ClipboardList,
  UtensilsCrossed,
  QrCode,
  BarChart3,
  MessageSquareHeart,
  Bot,
  LayoutDashboard,
  HelpCircle,
  LogOut,
  Menu,
  X,
  Store,
  Loader2,
} from 'lucide-react'
import { toast } from 'sonner'
import { useAuth } from '../../context/AuthContext'
import { Badge } from '../ui/Badge'
import { Button } from '../ui/Button'

const OPS_NAV_ITEMS = [
  { to: '/admin', label: 'Antrean Pesanan', icon: ClipboardList, end: true },
  { to: '/admin/menu', label: 'Kelola Menu', icon: UtensilsCrossed },
  { to: '/admin/meja', label: 'QR Code Meja', icon: QrCode },
  { to: '/admin/bantuan', label: 'Bantuan', icon: HelpCircle },
]

const OWNER_NAV_ITEMS = [
  { to: '/admin/rekap', label: 'Rekap Penjualan', icon: BarChart3 },
  { to: '/admin/sentimen', label: 'Sentimen Ulasan', icon: MessageSquareHeart },
  { to: '/admin/asisten', label: 'Asisten Bisnis AI', icon: Bot },
  { to: '/admin/dasbor', label: 'Dasbor Analitik', icon: LayoutDashboard },
]

function NavGroup({ title, items, onNavigate }) {
  return (
    <div className="space-y-1">
      <p className="px-3.5 pt-2 text-[10px] font-extrabold tracking-wider text-brand-muted uppercase">
        {title}
      </p>
      {items.map((item) => {
        const Icon = item.icon
        return (
          <NavLink
            key={item.to}
            to={item.to}
            end={item.end}
            onClick={onNavigate}
            className={({ isActive }) =>
              `flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-bold transition-colors ${
                isActive
                  ? 'bg-brand-green text-white shadow-2xs'
                  : 'text-brand-ink hover:bg-brand-cream'
              }`
            }
          >
            <Icon className="h-4 w-4 shrink-0" />
            <span>{item.label}</span>
          </NavLink>
        )
      })}
    </div>
  )
}

function SidebarContent({ user, onLogout, onNavigate }) {
  const isOwner = user?.role === 'owner'

  return (
    <div className="flex h-full flex-col">
      <div className="warung-frame m-3 rounded-2xl bg-brand-orange p-3.5 text-white">
        <div className="flex items-center gap-2.5">
          <div className="warung-frame flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-brand-orange text-xs font-black text-brand-yellow">
            SM
          </div>
          <div className="min-w-0">
            <span className="block text-[10px] font-semibold tracking-wider text-brand-cream">
              {isOwner ? 'PANEL OWNER' : 'PANEL KASIR'}
            </span>
            <strong className="block truncate text-base font-black leading-tight text-brand-yellow">
              SOTO MASBAY
            </strong>
          </div>
        </div>
        <div className="mt-3 flex items-center justify-between border-t border-white/20 pt-2.5 text-xs">
          <span className="truncate font-semibold text-white">{user?.username || 'staf'}</span>
          <Badge variant={isOwner ? 'yellow' : 'default'} className="uppercase text-[10px]">
            {isOwner ? 'Owner' : 'Kasir'}
          </Badge>
        </div>
      </div>

      <nav className="flex-1 space-y-3 overflow-y-auto px-3 py-2" aria-label="Menu Admin">
        <NavGroup title="Operasional" items={OPS_NAV_ITEMS} onNavigate={onNavigate} />
        {isOwner && (
          <NavGroup title="Analitik & AI (Owner)" items={OWNER_NAV_ITEMS} onNavigate={onNavigate} />
        )}
      </nav>

      <div className="space-y-2 border-t border-brand-border p-3">
        <Button variant="outlineMuted" size="sm" className="w-full justify-start" asChild>
          <Link to="/menu" onClick={onNavigate}>
            <Store className="h-4 w-4 text-brand-orange" />
            Lihat Halaman Pelanggan
          </Link>
        </Button>
        <Button
          variant="ghost"
          size="sm"
          className="w-full justify-start text-red-600 hover:bg-red-50 hover:text-red-700"
          onClick={onLogout}
        >
          <LogOut className="h-4 w-4" />
          Keluar
        </Button>
      </div>
    </div>
  )
}

function AdminLayout() {
  const { user, checking, isAuthenticated, logout } = useAuth()
  const navigate = useNavigate()
  const [drawerOpen, setDrawerOpen] = useState(false)

  if (checking) {
    return (
      <div className="flex min-h-dvh flex-col items-center justify-center gap-3 bg-brand-cream px-4 text-center">
        <Loader2 className="h-8 w-8 animate-spin text-brand-orange" />
        <p className="text-sm font-semibold text-brand-muted">Memverifikasi sesi staf...</p>
      </div>
    )
  }

  if (!isAuthenticated) {
    return <Navigate to="/admin/login" replace />
  }

  const isOwner = user?.role === 'owner'

  function handleLogout() {
    logout()
    toast.info('Anda telah keluar dari panel staf.')
    navigate('/admin/login', { replace: true })
  }

  return (
    <div className="min-h-dvh bg-brand-cream/70 lg:flex print:bg-white">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:sticky lg:top-0 lg:block lg:h-dvh lg:w-64 lg:shrink-0 lg:border-r lg:border-brand-border lg:bg-white print:hidden">
        <SidebarContent user={user} onLogout={handleLogout} />
      </aside>

      {/* Mobile Header */}
      <div className="sticky top-0 z-30 flex items-center justify-between border-b border-brand-border bg-white px-4 py-3 lg:hidden print:hidden">
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => setDrawerOpen(true)}
            className="flex h-9 w-9 items-center justify-center rounded-xl border border-brand-border bg-brand-cream/60 text-brand-ink cursor-pointer"
            aria-label="Buka menu navigasi"
          >
            <Menu className="h-5 w-5" />
          </button>
          <div>
            <strong className="block text-sm font-black text-brand-orange leading-tight">
              SOTO MASBAY
            </strong>
            <span className="block text-[11px] text-brand-muted">
              {isOwner ? 'Panel Owner' : 'Panel Kasir'}
            </span>
          </div>
        </div>
        <Badge variant={isOwner ? 'yellow' : 'default'} className="uppercase text-[10px]">
          {isOwner ? 'Owner' : 'Kasir'}
        </Badge>
      </div>

      {/* Mobile Drawer */}
      {drawerOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden print:hidden">
          <div
            className="fixed inset-0 bg-black/50"
            onClick={() => setDrawerOpen(false)}
            aria-hidden="true"
          />
          <div className="relative z-10 flex h-full w-72 max-w-[85vw] flex-col bg-white shadow-xl">
            <button
              type="button"
              onClick={() => setDrawerOpen(false)}
              className="absolute right-3 top-3 z-20 flex h-8 w-8 items-center justify-center rounded-lg bg-white/90 text-brand-ink shadow-xs cursor-pointer"
              aria-label="Tutup menu"
            >
              <X className="h-4 w-4" />
            </button>
            <SidebarContent
              user={user}
              onLogout={handleLogout}
              onNavigate={() => setDrawerOpen(false)}
            />
          </div>
        </div>
      )}

      {/* Main Content */}
      <main className="min-w-0 flex-1 p-4 sm:p-6 lg:p-8 print:p-0">
        <div className="mx-auto max-w-6xl">
          <Outlet />
        </div>
      </main>
    </div>
  )
}

export default AdminLayout
