import { useCallback, useEffect, useState } from 'react'
import {
  Banknote,
  CheckCircle2,
  Clock,
  ChefHat,
  Loader2,
  QrCode,
  RefreshCw,
  Inbox,
} from 'lucide-react'
import { toast } from 'sonner'
import api, { getErrorMessage } from '../../lib/api'
import {
  formatRupiah,
  formatTemperature,
  formatTimeWIB,
  getTodayWIB,
} from '../../lib/format'
import { Badge } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import { Card } from '../../components/ui/Card'
import { Input } from '../../components/ui/Input'
import { Skeleton } from '../../components/ui/Skeleton'
import { ErrorState } from '../../components/ui/ErrorState'
import { Tabs, TabsList, TabsTrigger } from '../../components/ui/Tabs'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '../../components/ui/AlertDialog'

const QUEUE_TABS = [
  { key: 'menunggu-tunai', label: 'Menunggu Tunai' },
  { key: 'diterima', label: 'Diterima' },
  { key: 'diproses', label: 'Diproses' },
  { key: 'selesai', label: 'Selesai' },
]

function AntreanAdmin() {
  const [activeTab, setActiveTab] = useState('menunggu-tunai')
  const [selectedDate, setSelectedDate] = useState(() => getTodayWIB())
  const [orders, setOrders] = useState([])
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState('')
  const [pendingAction, setPendingAction] = useState(null)
  const [actionLoading, setActionLoading] = useState(false)

  const fetchOrders = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true)
      else setRefreshing(true)
      setError('')

      const params = { date: selectedDate, limit: 100 }
      if (activeTab === 'menunggu-tunai') {
        params.view = 'menunggu-tunai'
      } else {
        params.view = 'antrean'
        params.status = activeTab
      }

      try {
        const res = await api.get('/orders', { params })
        setOrders(Array.isArray(res.data?.data) ? res.data.data : [])
      } catch (err) {
        if (!silent) setError(getErrorMessage(err))
      } finally {
        setLoading(false)
        setRefreshing(false)
      }
    },
    [activeTab, selectedDate],
  )

  useEffect(() => {
    let active = true
    const params = { date: selectedDate, limit: 100 }
    if (activeTab === 'menunggu-tunai') {
      params.view = 'menunggu-tunai'
    } else {
      params.view = 'antrean'
      params.status = activeTab
    }
    ;(async () => {
      try {
        const res = await api.get('/orders', { params })
        if (!active) return
        setOrders(Array.isArray(res.data?.data) ? res.data.data : [])
        setError('')
      } catch (err) {
        if (!active) return
        setError(getErrorMessage(err))
      } finally {
        if (active) setLoading(false)
      }
    })()
    return () => {
      active = false
    }
  }, [activeTab, selectedDate])

  // Poll every 5 seconds
  useEffect(() => {
    const timer = setInterval(() => {
      fetchOrders(true)
    }, 5000)
    return () => clearInterval(timer)
  }, [fetchOrders])

  async function executeAction() {
    if (!pendingAction) return
    setActionLoading(true)
    try {
      if (pendingAction.type === 'confirm-cash') {
        await api.patch(`/orders/${pendingAction.order.orderId}/confirm-cash`)
        toast.success(`Pembayaran tunai antrean #${pendingAction.order.queueNumber} dikonfirmasi.`)
      } else if (pendingAction.type === 'advance-status') {
        await api.patch(`/orders/${pendingAction.order.orderId}/status`, {
          status: pendingAction.nextStatus,
        })
        toast.success(
          `Status antrean #${pendingAction.order.queueNumber} diubah ke ${pendingAction.nextLabel}.`,
        )
      }
      setPendingAction(null)
      await fetchOrders(true)
    } catch (err) {
      const msg = getErrorMessage(err)
      toast.error(msg)
      setPendingAction(null)
      await fetchOrders(true)
    } finally {
      setActionLoading(false)
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-extrabold text-brand-ink sm:text-2xl">Antrean Pesanan</h1>
          <p className="text-xs text-brand-muted sm:text-sm">
            Diperbarui otomatis setiap 5 detik. Konfirmasi tunai dan majukan status satu langkah.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Input
            type="date"
            value={selectedDate}
            onChange={(e) => setSelectedDate(e.target.value)}
            className="h-10 w-40"
            aria-label="Pilih tanggal antrean"
          />
          <Button
            variant="outlineMuted"
            size="default"
            className="h-10"
            onClick={() => fetchOrders(true)}
            disabled={refreshing}
          >
            <RefreshCw className={`h-4 w-4 ${refreshing ? 'animate-spin' : ''}`} />
            <span className="hidden sm:inline">Muat Ulang</span>
          </Button>
        </div>
      </div>

      <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
        <TabsList className="flex w-full flex-wrap gap-2">
          {QUEUE_TABS.map((tab) => (
            <TabsTrigger key={tab.key} value={tab.key} className="flex-1 sm:flex-none">
              {tab.label}
              {activeTab === tab.key && !loading && (
                <span className="ml-1 rounded-full bg-white/25 px-1.5 py-0.5 text-[10px]">
                  {orders.length}
                </span>
              )}
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>

      {loading ? (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 3 }).map((_, idx) => (
            <Card key={idx} className="space-y-3 p-4">
              <Skeleton className="h-6 w-1/2" />
              <Skeleton className="h-16 w-full" />
              <Skeleton className="h-10 w-full" />
            </Card>
          ))}
        </div>
      ) : error ? (
        <ErrorState
          title="Gagal memuat daftar antrean"
          message={error}
          onRetry={() => fetchOrders(false)}
        />
      ) : orders.length === 0 ? (
        <Card className="p-10 text-center">
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-brand-cream text-brand-muted">
            <Inbox className="h-6 w-6" />
          </div>
          <p className="text-sm font-bold text-brand-ink">Belum ada pesanan di tab ini</p>
          <p className="mt-1 text-xs text-brand-muted">
            Tanggal {selectedDate} · Pesanan baru akan muncul secara otomatis.
          </p>
        </Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {orders.map((order) => (
            <Card key={order.orderId} className="flex flex-col justify-between p-4">
              <div>
                <div className="mb-3 flex items-start justify-between gap-2 border-b border-brand-border/70 pb-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-xl font-black text-brand-orange">
                        #{order.queueNumber}
                      </span>
                      <Badge variant="yellow">Meja {order.tableNumber}</Badge>
                    </div>
                    <span className="mt-0.5 block text-[11px] text-brand-muted">
                      {order.orderId}
                    </span>
                  </div>
                  <div className="flex flex-col items-end gap-1">
                    <Badge variant={order.paymentMethod === 'qris' ? 'green' : 'amber'}>
                      {order.paymentMethod === 'qris' ? (
                        <QrCode className="h-3 w-3" />
                      ) : (
                        <Banknote className="h-3 w-3" />
                      )}
                      {order.paymentMethod === 'qris' ? 'QRIS' : 'Tunai'}
                    </Badge>
                    <span className="inline-flex items-center gap-1 text-[11px] text-brand-muted">
                      <Clock className="h-3 w-3" />
                      {formatTimeWIB(order.createdAt)} WIB
                    </span>
                  </div>
                </div>

                <ul className="space-y-1.5 text-sm">
                  {(order.items || []).map((item, idx) => {
                    const temp = formatTemperature(item.temperature)
                    return (
                      <li key={`${item.menuId}-${idx}`} className="flex justify-between gap-2">
                        <span className="text-brand-ink">
                          <strong className="text-brand-orange">{item.quantity}×</strong>{' '}
                          {item.name}
                          {temp ? (
                            <span className="ml-1 text-xs font-semibold text-brand-green">
                              ({temp})
                            </span>
                          ) : null}
                        </span>
                        <span className="shrink-0 text-xs font-semibold text-brand-muted">
                          {formatRupiah(item.subtotal)}
                        </span>
                      </li>
                    )
                  })}
                </ul>

                {order.note && (
                  <div className="mt-3 rounded-xl bg-brand-cream px-3 py-2 text-xs text-brand-ink">
                    <strong>Catatan:</strong> {order.note}
                  </div>
                )}
              </div>

              <div className="mt-4 border-t border-brand-border/70 pt-3">
                <div className="mb-3 flex items-center justify-between text-sm">
                  <span className="text-brand-muted">Total ({order.totalItems} item)</span>
                  <strong className="text-base font-extrabold text-brand-ink">
                    {formatRupiah(order.totalPrice)}
                  </strong>
                </div>

                {activeTab === 'menunggu-tunai' && (
                  <Button
                    variant="secondary"
                    className="w-full"
                    onClick={() =>
                      setPendingAction({
                        type: 'confirm-cash',
                        order,
                        title: `Konfirmasi pembayaran tunai #${order.queueNumber}?`,
                        description: `Pastikan pelanggan Meja ${order.tableNumber} sudah membayar sebesar ${formatRupiah(order.totalPrice)}. Pesanan akan langsung masuk ke antrean Diterima.`,
                        confirmLabel: 'Konfirmasi Tunai',
                      })
                    }
                  >
                    <Banknote className="h-4 w-4" />
                    Konfirmasi Tunai
                  </Button>
                )}

                {activeTab === 'diterima' && (
                  <Button
                    className="w-full"
                    onClick={() =>
                      setPendingAction({
                        type: 'advance-status',
                        order,
                        nextStatus: 'diproses',
                        nextLabel: 'Diproses',
                        title: `Mulai proses pesanan #${order.queueNumber}?`,
                        description: `Pesanan Meja ${order.tableNumber} akan dipindahkan dari Diterima ke Diproses.`,
                        confirmLabel: 'Mulai Proses',
                      })
                    }
                  >
                    <ChefHat className="h-4 w-4" />
                    Mulai Proses
                  </Button>
                )}

                {activeTab === 'diproses' && (
                  <Button
                    variant="secondary"
                    className="w-full"
                    onClick={() =>
                      setPendingAction({
                        type: 'advance-status',
                        order,
                        nextStatus: 'selesai',
                        nextLabel: 'Selesai',
                        title: `Tandai pesanan #${order.queueNumber} selesai?`,
                        description: `Pesanan Meja ${order.tableNumber} akan ditandai Selesai dan pelanggan akan melihat status selesai.`,
                        confirmLabel: 'Tandai Selesai',
                      })
                    }
                  >
                    <CheckCircle2 className="h-4 w-4" />
                    Tandai Selesai
                  </Button>
                )}

                {activeTab === 'selesai' && (
                  <div className="flex items-center justify-between rounded-xl bg-brand-green-soft/70 px-3 py-2 text-xs font-bold text-brand-green">
                    <span className="inline-flex items-center gap-1.5">
                      <CheckCircle2 className="h-4 w-4" />
                      Selesai
                    </span>
                    {order.waitTimeMinutes != null && (
                      <span>Waktu tunggu: {order.waitTimeMinutes} mnt</span>
                    )}
                  </div>
                )}
              </div>
            </Card>
          ))}
        </div>
      )}

      <AlertDialog
        open={Boolean(pendingAction)}
        onOpenChange={(open) => {
          if (!open && !actionLoading) setPendingAction(null)
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{pendingAction?.title}</AlertDialogTitle>
            <AlertDialogDescription>{pendingAction?.description}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={actionLoading}>Batal</AlertDialogCancel>
            <AlertDialogAction
              disabled={actionLoading}
              onClick={(e) => {
                e.preventDefault()
                executeAction()
              }}
            >
              {actionLoading ? (
                <span className="inline-flex items-center gap-2">
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Menyimpan...
                </span>
              ) : (
                pendingAction?.confirmLabel || 'Konfirmasi'
              )}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}

export default AntreanAdmin
