import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link, Navigate, useParams } from 'react-router-dom'
import {
  ArrowLeft,
  Check,
  Clock,
  QrCode,
  Banknote,
  RefreshCw,
  CheckCircle2,
} from 'lucide-react'
import api, { getErrorMessage } from '../../lib/api'
import { formatRupiah, formatTemperature, formatTimeWIB } from '../../lib/format'
import { useCart } from '../../context/CartContext'
import { Badge } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import { Card } from '../../components/ui/Card'
import { Skeleton } from '../../components/ui/Skeleton'
import { ErrorState } from '../../components/ui/ErrorState'

const TIMELINE_STEPS = [
  {
    key: 'menunggu_bayar',
    title: 'Menunggu pembayaran',
    desc: 'Menunggu pembayaran selesai dikonfirmasi',
  },
  {
    key: 'diterima',
    title: 'Diterima',
    desc: 'Pembayaran lunas, pesanan masuk antrean dapur',
  },
  {
    key: 'diproses',
    title: 'Diproses',
    desc: 'Pesanan sedang disiapkan oleh dapur',
  },
  {
    key: 'selesai',
    title: 'Selesai',
    desc: 'Pesanan siap dinikmati. Selamat menikmati!',
  },
]

const STATUS_INDEX = {
  menunggu_bayar: 0,
  diterima: 1,
  diproses: 2,
  selesai: 3,
}

function StatusPesanan() {
  const { orderId: paramOrderId } = useParams()
  const { lastOrderId, setLastOrderId } = useCart()
  const orderId = paramOrderId || lastOrderId

  const [order, setOrder] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [refreshing, setRefreshing] = useState(false)

  useEffect(() => {
    if (paramOrderId) {
      setLastOrderId(paramOrderId)
    }
  }, [paramOrderId, setLastOrderId])

  const fetchOrder = useCallback(
    async (silent = false) => {
      if (!orderId) return
      if (!silent) setLoading(true)
      else setRefreshing(true)
      setError('')
      try {
        const res = await api.get(`/orders/${orderId}`)
        setOrder(res.data?.data || null)
      } catch (err) {
        if (!silent) setError(getErrorMessage(err))
      } finally {
        setLoading(false)
        setRefreshing(false)
      }
    },
    [orderId],
  )

  useEffect(() => {
    if (!orderId) return
    let active = true
    ;(async () => {
      try {
        const res = await api.get(`/orders/${orderId}`)
        if (!active) return
        setOrder(res.data?.data || null)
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
  }, [orderId])

  // Poll every 5 seconds while not selesai
  useEffect(() => {
    if (!orderId || order?.status === 'selesai') return
    const timer = setInterval(() => {
      fetchOrder(true)
    }, 5000)
    return () => clearInterval(timer)
  }, [orderId, order?.status, fetchOrder])

  const historyMap = useMemo(() => {
    const map = {}
    for (const h of order?.statusHistory || []) {
      map[h.status] = h.at
    }
    return map
  }, [order?.statusHistory])

  if (!orderId) {
    return <Navigate to="/menu" replace />
  }

  const currentIdx = STATUS_INDEX[order?.status] ?? 0
  const isDone = order?.status === 'selesai'

  return (
    <div className="safe-page-bottom mx-auto min-h-dvh w-full max-w-[430px] px-4 pt-4">
      <div className="mb-4 flex items-center justify-between">
        <Link
          to="/menu"
          className="flex h-9 w-9 items-center justify-center rounded-xl border border-brand-border bg-white text-brand-ink hover:bg-brand-cream"
          aria-label="Kembali ke menu"
        >
          <ArrowLeft className="h-4 w-4" />
        </Link>
        <h1 className="text-base font-extrabold text-brand-ink">Status Pesanan</h1>
        {order?.tableNumber ? (
          <Badge variant="yellow" className="px-3 py-1">
            Meja {order.tableNumber}
          </Badge>
        ) : (
          <span className="w-9" />
        )}
      </div>

      {loading ? (
        <div className="space-y-3.5">
          <Skeleton className="h-28 w-full rounded-2xl" />
          <Skeleton className="h-56 w-full rounded-2xl" />
          <Skeleton className="h-36 w-full rounded-2xl" />
        </div>
      ) : error || !order ? (
        <ErrorState
          title="Gagal memuat status pesanan"
          message={error || 'Pesanan tidak ditemukan.'}
          onRetry={() => fetchOrder(false)}
        />
      ) : (
        <div className="space-y-3.5">
          <div className="warung-frame flex items-center justify-between rounded-2xl bg-brand-orange p-4 text-white shadow-sm">
            <div>
              <span className="block text-[11px] font-bold tracking-widest text-brand-yellow">
                NOMOR ANTREAN
              </span>
              <div className="text-4xl font-black leading-tight">#{order.queueNumber}</div>
              <span className="text-[11px] text-white/90">{order.orderId}</span>
            </div>
            <div className="flex flex-col items-end gap-1.5">
              {order.paymentStatus === 'lunas' ? (
                <Badge variant="green">Lunas</Badge>
              ) : order.paymentStatus === 'gagal' ? (
                <Badge variant="destructive">Gagal</Badge>
              ) : order.paymentStatus === 'kedaluwarsa' ? (
                <Badge variant="muted">Kedaluwarsa</Badge>
              ) : (
                <Badge variant="yellow">Belum bayar</Badge>
              )}
              <span className="text-xs font-semibold text-white/90">
                {order.paymentMethod === 'qris' ? 'QRIS' : 'Tunai'}
              </span>
            </div>
          </div>

          {order.status === 'menunggu_bayar' && order.paymentMethod === 'tunai' && (
            <Card className="border-amber-300 bg-amber-50 p-3.5">
              <div className="flex items-start gap-2.5">
                <Banknote className="mt-0.5 h-5 w-5 shrink-0 text-amber-700" />
                <div className="text-xs text-amber-900">
                  <strong className="block text-sm text-amber-950">
                    Menunggu konfirmasi kasir
                  </strong>
                  Tunjukkan nomor antrean <strong>#{order.queueNumber}</strong> ke kasir untuk
                  membayar tunai.
                </div>
              </div>
            </Card>
          )}

          {order.status === 'menunggu_bayar' && order.paymentMethod === 'qris' && (
            <Card className="border-brand-orange/40 bg-brand-orange-soft/50 p-3.5">
              <div className="flex items-center justify-between gap-3">
                <div className="text-xs text-brand-ink">
                  <strong className="block text-sm">Menunggu pembayaran QRIS</strong>
                  Selesaikan pembayaran agar pesanan masuk dapur.
                </div>
                <Button size="sm" asChild className="shrink-0">
                  <Link to={`/bayar/${order.orderId}`}>
                    <QrCode className="h-3.5 w-3.5" />
                    Bayar
                  </Link>
                </Button>
              </div>
            </Card>
          )}

          {isDone && (
            <div className="flex items-center gap-2 rounded-xl border border-brand-green bg-brand-green-soft px-3.5 py-2.5 text-sm font-bold text-brand-green">
              <CheckCircle2 className="h-5 w-5 shrink-0" />
              <span>Pesanan selesai. Terima kasih telah memesan!</span>
            </div>
          )}

          <Card className="p-4">
            <div className="mb-3.5 flex items-center justify-between">
              <h2 className="text-sm font-bold text-brand-ink">Progres Pesanan</h2>
              <button
                type="button"
                onClick={() => fetchOrder(true)}
                className="inline-flex items-center gap-1 text-xs font-semibold text-brand-muted hover:text-brand-orange cursor-pointer"
                disabled={refreshing}
              >
                <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} />
                Perbarui
              </button>
            </div>

            <div className="space-y-4">
              {TIMELINE_STEPS.map((step, idx) => {
                const completed = idx < currentIdx || isDone
                const active = idx === currentIdx && !isDone
                const timestamp = historyMap[step.key]

                return (
                  <div key={step.key} className="flex items-start gap-3">
                    <div
                      className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
                        completed
                          ? 'bg-brand-green text-white'
                          : active
                            ? 'bg-brand-orange text-white ring-4 ring-brand-orange-soft'
                            : 'bg-brand-yellow-soft text-brand-muted'
                      }`}
                    >
                      {completed ? <Check className="h-3.5 w-3.5 stroke-[3]" /> : idx + 1}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <strong
                          className={`text-sm ${
                            active
                              ? 'text-brand-orange'
                              : completed
                                ? 'text-brand-ink'
                                : 'text-brand-muted'
                          }`}
                        >
                          {step.title}
                        </strong>
                        {timestamp && (
                          <span className="inline-flex items-center gap-1 text-[11px] text-brand-muted">
                            <Clock className="h-3 w-3" />
                            {formatTimeWIB(timestamp)}
                          </span>
                        )}
                      </div>
                      <p
                        className={`mt-0.5 text-xs ${
                          active ? 'font-semibold text-brand-orange' : 'text-brand-muted'
                        }`}
                      >
                        {step.desc}
                      </p>
                    </div>
                  </div>
                )
              })}
            </div>
          </Card>

          <Card className="p-4">
            <h2 className="mb-2.5 text-sm font-bold text-brand-ink">Pesanan Anda</h2>
            <div className="space-y-1.5 text-sm">
              {(order.items || []).map((item, idx) => {
                const temp = formatTemperature(item.temperature)
                return (
                  <div key={`${item.menuId}-${idx}`} className="flex justify-between gap-2">
                    <span>
                      {item.quantity}× {item.name}
                      {temp ? ` (${temp})` : ''}
                    </span>
                    <span className="shrink-0 font-semibold">{formatRupiah(item.subtotal)}</span>
                  </div>
                )
              })}
              {order.note && (
                <div className="rounded-lg bg-brand-cream/80 px-2.5 py-1.5 text-xs text-brand-muted">
                  <strong className="text-brand-ink">Catatan:</strong> {order.note}
                </div>
              )}
              <div className="flex justify-between border-t border-brand-border pt-2.5">
                <strong>Total</strong>
                <strong className="text-base text-brand-orange">
                  {formatRupiah(order.totalPrice)}
                </strong>
              </div>
            </div>
          </Card>

          {!isDone && (
            <p className="text-center text-[11px] text-brand-muted">
              Halaman ini diperbarui otomatis setiap 5 detik.
            </p>
          )}
        </div>
      )}

      <div className="safe-bottom fixed inset-x-0 bottom-0 z-20 mx-auto w-full max-w-[430px] border-t border-brand-border bg-white px-4 pt-3">
        <Button variant="outline" className="w-full" asChild>
          <Link to="/menu">Pesan Lagi</Link>
        </Button>
      </div>
    </div>
  )
}

export default StatusPesanan
