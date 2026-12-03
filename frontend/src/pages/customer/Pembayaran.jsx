import { useState } from 'react'
import { Link, Navigate, useNavigate } from 'react-router-dom'
import { ArrowLeft, QrCode, Banknote, Check, Loader2, AlertCircle } from 'lucide-react'
import { toast } from 'sonner'
import api, { getErrorDetails, getErrorMessage } from '../../lib/api'
import { formatRupiah, formatTemperature } from '../../lib/format'
import { useCart } from '../../context/CartContext'
import { Badge } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import { Card } from '../../components/ui/Card'

function Pembayaran() {
  const {
    cartList,
    totalItems,
    totalPrice,
    note,
    meja,
    clearCart,
    setLastOrderId,
  } = useCart()

  const [metode, setMetode] = useState('qris')
  const [submitting, setSubmitting] = useState(false)
  const [submitted, setSubmitted] = useState(false)
  const [errorMsg, setErrorMsg] = useState('')
  const [errorDetails, setErrorDetails] = useState([])
  const navigate = useNavigate()

  if (totalItems === 0 && !submitted) {
    return <Navigate to="/keranjang" replace />
  }

  async function handleSubmitOrder() {
    if (submitting) return
    setSubmitting(true)
    setErrorMsg('')
    setErrorDetails([])

    const payload = {
      tableNumber: meja,
      paymentMethod: metode,
      items: cartList.map((item) => {
        const entry = {
          menuId: item.menuId,
          quantity: item.quantity,
        }
        if (item.temperatureOptions?.length > 0 && item.temperature) {
          entry.temperature = item.temperature
        }
        return entry
      }),
    }

    if (note.trim()) {
      payload.note = note.trim()
    }

    try {
      const res = await api.post('/orders', payload)
      const order = res.data?.data
      if (!order?.orderId) {
        throw new Error('Respons pesanan tidak lengkap.')
      }

      setSubmitted(true)
      setLastOrderId(order.orderId)
      clearCart()
      toast.success('Pesanan berhasil dibuat!')

      if (metode === 'qris') {
        navigate(`/bayar/${order.orderId}`, { replace: true, state: { order } })
      } else {
        navigate(`/pesanan-terkirim/${order.orderId}`, { replace: true, state: { order } })
      }
    } catch (err) {
      const msg = getErrorMessage(err)
      const details = getErrorDetails(err)
      setErrorMsg(msg)
      setErrorDetails(details)
      toast.error(msg)
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="safe-page-bottom mx-auto min-h-dvh w-full max-w-[430px] px-4 pt-4">
      <div className="mb-4 flex items-center justify-between">
        <Link
          to="/keranjang"
          className="flex h-9 w-9 items-center justify-center rounded-xl border border-brand-border bg-white text-brand-ink hover:bg-brand-cream"
          aria-label="Kembali ke keranjang"
        >
          <ArrowLeft className="h-4 w-4" />
        </Link>
        <h1 className="text-base font-extrabold text-brand-ink">Pembayaran</h1>
        <Badge variant="yellow" className="px-3 py-1">
          Meja {meja}
        </Badge>
      </div>

      <Card className="mb-4 p-4">
        <h2 className="mb-2.5 text-sm font-bold text-brand-ink">Ringkasan Pesanan</h2>
        <div className="space-y-2 text-sm">
          {cartList.map((item) => {
            const tempLabel =
              item.temperatureOptions?.length > 0 && item.temperature
                ? formatTemperature(item.temperature)
                : null
            return (
              <div key={item.menuId} className="flex justify-between gap-2">
                <span className="text-brand-ink">
                  {item.quantity}× {item.name}
                  {tempLabel ? ` (${tempLabel})` : ''}
                </span>
                <span className="shrink-0 font-semibold">
                  {formatRupiah(item.price * item.quantity)}
                </span>
              </div>
            )
          })}
          {note.trim() && (
            <div className="rounded-lg bg-brand-cream/80 px-2.5 py-2 text-xs text-brand-muted">
              <strong className="text-brand-ink">Catatan:</strong> {note.trim()}
            </div>
          )}
          <div className="flex justify-between border-t border-brand-border pt-2.5">
            <strong className="text-brand-ink">Total</strong>
            <strong className="text-base text-brand-orange">{formatRupiah(totalPrice)}</strong>
          </div>
        </div>
      </Card>

      <h2 className="mb-2.5 text-sm font-bold text-brand-ink">Pilih Metode Pembayaran</h2>

      <div className="space-y-2.5">
        <button
          type="button"
          onClick={() => setMetode('qris')}
          disabled={submitting}
          className={`flex w-full items-center justify-between gap-3 rounded-2xl border-2 p-3.5 text-left transition-colors cursor-pointer ${
            metode === 'qris'
              ? 'border-brand-green bg-brand-green-soft'
              : 'border-brand-border bg-white hover:bg-brand-cream/40'
          }`}
        >
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white text-brand-green shadow-2xs">
              <QrCode className="h-5 w-5" />
            </div>
            <div>
              <strong className="block text-sm font-bold text-brand-ink">QRIS</strong>
              <span className="block text-xs text-brand-muted">
                Bayar nontunai lewat e-wallet / m-banking
              </span>
            </div>
          </div>
          <span
            className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-2 ${
              metode === 'qris'
                ? 'border-brand-green bg-brand-green text-white'
                : 'border-brand-border bg-white'
            }`}
          >
            {metode === 'qris' && <Check className="h-3.5 w-3.5" />}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setMetode('tunai')}
          disabled={submitting}
          className={`flex w-full items-center justify-between gap-3 rounded-2xl border-2 p-3.5 text-left transition-colors cursor-pointer ${
            metode === 'tunai'
              ? 'border-brand-green bg-brand-green-soft'
              : 'border-brand-border bg-white hover:bg-brand-cream/40'
          }`}
        >
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white text-brand-orange shadow-2xs">
              <Banknote className="h-5 w-5" />
            </div>
            <div>
              <strong className="block text-sm font-bold text-brand-ink">Tunai</strong>
              <span className="block text-xs text-brand-muted">
                Bayar langsung di kasir setelah memesan
              </span>
            </div>
          </div>
          <span
            className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-2 ${
              metode === 'tunai'
                ? 'border-brand-green bg-brand-green text-white'
                : 'border-brand-border bg-white'
            }`}
          >
            {metode === 'tunai' && <Check className="h-3.5 w-3.5" />}
          </span>
        </button>
      </div>

      <p className="mt-3 text-xs text-brand-muted">
        Nomor antrean diberikan setelah pesanan dikirim. Pesanan masuk dapur setelah pembayaran
        dikonfirmasi.
      </p>

      {errorMsg && (
        <div
          role="alert"
          className="mt-4 rounded-xl border border-red-200 bg-red-50 p-3.5 text-xs text-red-800"
        >
          <div className="flex items-start gap-2">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
            <div>
              <p className="font-bold">{errorMsg}</p>
              {errorDetails.length > 0 && (
                <ul className="mt-1 list-disc space-y-0.5 pl-4">
                  {errorDetails.map((d, i) => (
                    <li key={i}>{d}</li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </div>
      )}

      <div className="safe-bottom fixed inset-x-0 bottom-0 z-20 mx-auto w-full max-w-[430px] border-t border-brand-border bg-white px-4 pt-3">
        <div className="mb-2.5 flex items-center justify-between text-sm">
          <span className="text-brand-muted">Total Pembayaran</span>
          <strong className="text-base font-extrabold text-brand-orange">
            {formatRupiah(totalPrice)}
          </strong>
        </div>
        <Button
          className="w-full"
          disabled={submitting}
          onClick={handleSubmitOrder}
        >
          {submitting ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              Mengirim Pesanan...
            </>
          ) : metode === 'qris' ? (
            'Buat Pesanan & Bayar QRIS'
          ) : (
            'Kirim Pesanan Tunai'
          )}
        </Button>
      </div>
    </div>
  )
}

export default Pembayaran
