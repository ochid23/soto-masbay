import { useCallback, useEffect, useState } from 'react'
import { Link, useLocation, useParams } from 'react-router-dom'
import { Check, Banknote, ArrowRight } from 'lucide-react'
import api, { getErrorMessage } from '../../lib/api'
import { formatRupiah, formatTemperature } from '../../lib/format'
import { useCart } from '../../context/CartContext'
import { Badge } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import { Card } from '../../components/ui/Card'
import { Skeleton } from '../../components/ui/Skeleton'
import { ErrorState } from '../../components/ui/ErrorState'

function PesananTerkirim() {
  const { orderId } = useParams()
  const location = useLocation()
  const { setLastOrderId } = useCart()

  const [order, setOrder] = useState(location.state?.order || null)
  const [loading, setLoading] = useState(!location.state?.order)
  const [error, setError] = useState('')

  useEffect(() => {
    if (orderId) setLastOrderId(orderId)
  }, [orderId, setLastOrderId])

  const fetchOrder = useCallback(async () => {
    if (!orderId) return
    setLoading(true)
    setError('')
    try {
      const res = await api.get(`/orders/${orderId}`)
      setOrder(res.data?.data || null)
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setLoading(false)
    }
  }, [orderId])

  useEffect(() => {
    if (order || !orderId) return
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
  }, [order, orderId])

  return (
    <div className="safe-page-bottom mx-auto min-h-dvh w-full max-w-[430px] px-4 pt-6">
      {loading ? (
        <div className="space-y-4">
          <Skeleton className="mx-auto h-16 w-16 rounded-full" />
          <Skeleton className="mx-auto h-6 w-48" />
          <Skeleton className="h-36 w-full rounded-2xl" />
          <Skeleton className="h-32 w-full rounded-2xl" />
        </div>
      ) : error || !order ? (
        <ErrorState
          title="Pesanan tidak ditemukan"
          message={error || 'Data pesanan tidak dapat dimuat.'}
          onRetry={fetchOrder}
        />
      ) : (
        <div className="space-y-4">
          <div className="text-center">
            <div className="mx-auto mb-3 flex h-16 w-16 items-center justify-center rounded-full bg-brand-green text-white shadow-sm">
              <Check className="h-9 w-9 stroke-[3]" />
            </div>
            <h1 className="text-xl font-extrabold text-brand-ink">Pesanan Terkirim</h1>
            <p className="mt-1 text-xs text-brand-muted">
              Pesanan berhasil dicatat. Silakan lakukan pembayaran di kasir.
            </p>
          </div>

          <div className="warung-frame rounded-2xl bg-brand-orange p-5 text-center text-white shadow-sm">
            <span className="block text-xs font-bold tracking-widest text-brand-yellow">
              NOMOR ANTREAN
            </span>
            <div className="my-1 text-6xl font-black leading-none">#{order.queueNumber}</div>
            <div className="mt-3 flex items-center justify-center gap-2">
              <Badge variant="yellow">Meja {order.tableNumber}</Badge>
              {order.paymentStatus === 'lunas' ? (
                <Badge variant="green">Lunas</Badge>
              ) : (
                <Badge variant="default">Belum bayar</Badge>
              )}
            </div>
          </div>

          <Card className="border-amber-300 bg-amber-50 p-4">
            <div className="flex items-start gap-3">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-800">
                <Banknote className="h-5 w-5" />
              </div>
              <div>
                <strong className="block text-sm font-bold text-amber-950">
                  Instruksi Pembayaran Tunai
                </strong>
                <p className="mt-0.5 text-xs leading-relaxed text-amber-900">
                  Tunjukkan nomor antrean ini ke kasir untuk membayar. Pesanan akan langsung
                  diproses setelah kasir mengonfirmasi pembayaran.
                </p>
              </div>
            </div>
          </Card>

          <Card className="p-4">
            <div className="mb-2.5 flex items-center justify-between">
              <strong className="text-sm font-bold text-brand-ink">Rincian Pesanan</strong>
              <span className="text-[11px] font-medium text-brand-muted">{order.orderId}</span>
            </div>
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

          <Card className="flex items-center justify-between p-4 text-sm">
            <span className="text-brand-muted">Metode pembayaran</span>
            <strong className="text-brand-ink">
              {order.paymentMethod === 'qris' ? 'QRIS' : 'Tunai'}
            </strong>
          </Card>
        </div>
      )}

      <div className="safe-bottom fixed inset-x-0 bottom-0 z-20 mx-auto w-full max-w-[430px] border-t border-brand-border bg-white px-4 pt-3">
        <div className="flex flex-col gap-2">
          <Button asChild className="w-full">
            <Link to={`/status/${orderId}`}>
              Pantau Status Pesanan
              <ArrowRight className="h-4 w-4" />
            </Link>
          </Button>
          <Link
            to="/menu"
            className="text-center text-xs font-semibold text-brand-muted hover:text-brand-orange"
          >
            Kembali ke Daftar Menu
          </Link>
        </div>
      </div>
    </div>
  )
}

export default PesananTerkirim
