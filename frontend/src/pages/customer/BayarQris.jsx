import { useCallback, useEffect, useState } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom'
import { QRCodeSVG } from 'qrcode.react'
import {
  ArrowLeft,
  Clock,
  ExternalLink,
  FlaskConical,
  Loader2,
  RefreshCw,
  AlertTriangle,
  CheckCircle2,
  XCircle,
} from 'lucide-react'
import { toast } from 'sonner'
import api, { getErrorMessage } from '../../lib/api'
import { formatCountdown, formatRupiah } from '../../lib/format'
import { useCart } from '../../context/CartContext'
import { Badge } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import { Card } from '../../components/ui/Card'
import { Skeleton } from '../../components/ui/Skeleton'
import { ErrorState } from '../../components/ui/ErrorState'

function computeRemainingSeconds(expiresAt) {
  if (!expiresAt) return 0
  const diff = Math.floor((new Date(expiresAt).getTime() - Date.now()) / 1000)
  return Math.max(0, diff)
}

function BayarQris() {
  const { orderId } = useParams()
  const location = useLocation()
  const navigate = useNavigate()
  const { setLastOrderId } = useCart()

  const [order, setOrder] = useState(location.state?.order || null)
  const [payment, setPayment] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [creatingQr, setCreatingQr] = useState(false)
  const [checking, setChecking] = useState(false)
  const [simulating, setSimulating] = useState('')
  const [secondsLeft, setSecondsLeft] = useState(0)

  useEffect(() => {
    if (orderId) setLastOrderId(orderId)
  }, [orderId, setLastOrderId])

  const initPayment = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      let currentOrder = location.state?.order || null
      if (!currentOrder) {
        const orderRes = await api.get(`/orders/${orderId}`)
        currentOrder = orderRes.data?.data || null
      }
      setOrder(currentOrder)

      if (currentOrder?.paymentStatus === 'lunas') {
        navigate(`/status/${orderId}`, { replace: true })
        return
      }
      if (currentOrder?.paymentMethod === 'tunai') {
        navigate(`/pesanan-terkirim/${orderId}`, { replace: true, state: { order: currentOrder } })
        return
      }

      const payRes = await api.post('/payments', { orderId })
      const payData = payRes.data?.data
      setPayment(payData)
      setSecondsLeft(computeRemainingSeconds(payData?.expiresAt))

      if (payData?.paymentStatus === 'lunas') {
        toast.success('Pembayaran QRIS berhasil!')
        navigate(`/status/${orderId}`, { replace: true })
      }
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setLoading(false)
    }
  }, [orderId, location.state, navigate])

  useEffect(() => {
    let active = true
    ;(async () => {
      try {
        let currentOrder = location.state?.order || null
        if (!currentOrder) {
          const orderRes = await api.get(`/orders/${orderId}`)
          currentOrder = orderRes.data?.data || null
        }
        if (!active) return
        setOrder(currentOrder)

        if (currentOrder?.paymentStatus === 'lunas') {
          navigate(`/status/${orderId}`, { replace: true })
          return
        }
        if (currentOrder?.paymentMethod === 'tunai') {
          navigate(`/pesanan-terkirim/${orderId}`, {
            replace: true,
            state: { order: currentOrder },
          })
          return
        }

        const payRes = await api.post('/payments', { orderId })
        if (!active) return
        const payData = payRes.data?.data
        setPayment(payData)
        setSecondsLeft(computeRemainingSeconds(payData?.expiresAt))
        setError('')

        if (payData?.paymentStatus === 'lunas') {
          toast.success('Pembayaran QRIS berhasil!')
          navigate(`/status/${orderId}`, { replace: true })
        }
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
  }, [orderId, location.state, navigate])

  // Countdown timer
  useEffect(() => {
    if (!payment?.expiresAt || payment?.paymentStatus !== 'belum_bayar') return
    const timer = setInterval(() => {
      setSecondsLeft(computeRemainingSeconds(payment.expiresAt))
    }, 1000)
    return () => clearInterval(timer)
  }, [payment?.expiresAt, payment?.paymentStatus])

  const pollStatus = useCallback(
    async (manual = false) => {
      if (!orderId) return
      if (manual) setChecking(true)
      try {
        const res = await api.get(`/payments/${orderId}`)
        const data = res.data?.data
        if (!data) return
        setPayment((prev) => ({ ...prev, ...data }))
        if (data.paymentStatus === 'lunas') {
          toast.success('Pembayaran QRIS berhasil! Pesanan masuk antrean.')
          navigate(`/status/${orderId}`, { replace: true })
        } else if (manual && data.paymentStatus === 'belum_bayar') {
          toast.info('Pembayaran belum diterima. Silakan selesaikan pembayaran QRIS.')
        }
      } catch (err) {
        if (manual) toast.error(getErrorMessage(err))
      } finally {
        if (manual) setChecking(false)
      }
    },
    [orderId, navigate],
  )

  // Poll every 4 seconds while belum_bayar
  useEffect(() => {
    if (!payment || payment.paymentStatus !== 'belum_bayar') return
    const interval = setInterval(() => {
      pollStatus(false)
    }, 4000)
    return () => clearInterval(interval)
  }, [payment, pollStatus])

  async function handleRegenerateQr() {
    setCreatingQr(true)
    try {
      const res = await api.post('/payments', { orderId })
      const data = res.data?.data
      setPayment(data)
      setSecondsLeft(computeRemainingSeconds(data?.expiresAt))
      toast.success('QR baru berhasil dibuat')
    } catch (err) {
      toast.error(getErrorMessage(err))
    } finally {
      setCreatingQr(false)
    }
  }

  async function handleSimulate(result) {
    setSimulating(result)
    try {
      await api.post(`/payments/${orderId}/simulate`, { result })
      if (result === 'berhasil') {
        toast.success('Simulasi berhasil! Mengarahkan ke status pesanan...')
        navigate(`/status/${orderId}`, { replace: true })
      } else {
        await pollStatus(false)
        toast.warning(
          result === 'gagal'
            ? 'Simulasi pembayaran gagal.'
            : 'Simulasi pembayaran kedaluwarsa.',
        )
      }
    } catch (err) {
      toast.error(getErrorMessage(err))
    } finally {
      setSimulating('')
    }
  }

  const isFailedOrExpired =
    payment?.paymentStatus === 'gagal' || payment?.paymentStatus === 'kedaluwarsa'
  const amount = payment?.amount ?? order?.totalPrice ?? 0

  return (
    <div className="safe-page-bottom mx-auto min-h-dvh w-full max-w-[430px] px-4 pt-4">
      <div className="mb-4 flex items-center justify-between">
        <Link
          to={`/status/${orderId}`}
          className="flex h-9 w-9 items-center justify-center rounded-xl border border-brand-border bg-white text-brand-ink hover:bg-brand-cream"
          aria-label="Ke status pesanan"
        >
          <ArrowLeft className="h-4 w-4" />
        </Link>
        <h1 className="text-base font-extrabold text-brand-ink">Pembayaran QRIS</h1>
        {order?.tableNumber ? (
          <Badge variant="yellow" className="px-3 py-1">
            Meja {order.tableNumber}
          </Badge>
        ) : (
          <span className="w-9" />
        )}
      </div>

      {loading ? (
        <Card className="space-y-4 p-5">
          <Skeleton className="mx-auto h-6 w-40" />
          <Skeleton className="mx-auto h-56 w-56 rounded-2xl" />
          <Skeleton className="h-10 w-full" />
        </Card>
      ) : error ? (
        <ErrorState
          title="Gagal memuat pembayaran QRIS"
          message={error}
          onRetry={initPayment}
        />
      ) : (
        <div className="space-y-3.5">
          <div className="warung-frame rounded-2xl bg-brand-orange p-4 text-center text-white">
            <div className="flex items-center justify-center gap-2 text-xs font-semibold text-brand-yellow">
              <span>TOTAL BAYAR</span>
              {order?.queueNumber && <span>· ANTREAN #{order.queueNumber}</span>}
            </div>
            <div className="mt-1 text-3xl font-black">{formatRupiah(amount)}</div>
            <p className="mt-1 text-[11px] text-white/90">ID: {orderId}</p>
          </div>

          {isFailedOrExpired ? (
            <Card className="border-red-200 bg-red-50/70 p-5 text-center">
              <div className="mx-auto mb-2.5 flex h-12 w-12 items-center justify-center rounded-full bg-red-100 text-red-600">
                <AlertTriangle className="h-6 w-6" />
              </div>
              <h2 className="text-base font-extrabold text-red-900">
                {payment.paymentStatus === 'kedaluwarsa'
                  ? 'Kode QR Kedaluwarsa'
                  : 'Pembayaran Gagal'}
              </h2>
              <p className="mt-1 mb-4 text-xs text-red-700">
                {payment.paymentStatus === 'kedaluwarsa'
                  ? 'Batas waktu 15 menit telah habis. Buat kode QR baru untuk melanjutkan pembayaran.'
                  : 'Pembayaran tidak berhasil diproses. Anda dapat membuat kode QR baru untuk mencoba lagi.'}
              </p>
              <Button
                className="w-full"
                disabled={creatingQr}
                onClick={handleRegenerateQr}
              >
                {creatingQr ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Membuat QR Baru...
                  </>
                ) : (
                  <>
                    <RefreshCw className="h-4 w-4" />
                    Buat QR Baru
                  </>
                )}
              </Button>
            </Card>
          ) : (
            <Card className="p-5 text-center">
              <div className="mb-3 flex items-center justify-between text-xs">
                <Badge variant="default">Menunggu Pembayaran</Badge>
                <span className="inline-flex items-center gap-1 font-bold text-brand-orange">
                  <Clock className="h-3.5 w-3.5" />
                  {formatCountdown(secondsLeft)}
                </span>
              </div>

              <div className="mx-auto flex w-fit items-center justify-center rounded-2xl border-2 border-brand-border bg-white p-4 shadow-2xs">
                {payment?.qrString ? (
                  <QRCodeSVG
                    value={payment.qrString}
                    size={210}
                    level="M"
                    includeMargin={false}
                  />
                ) : payment?.qrImageUrl ? (
                  <img
                    src={payment.qrImageUrl}
                    alt="Kode QRIS pembayaran"
                    className="h-52 w-52 object-contain"
                  />
                ) : (
                  <div className="flex h-52 w-52 items-center justify-center text-xs text-brand-muted">
                    Kode QR tidak tersedia
                  </div>
                )}
              </div>

              <p className="mt-3 text-xs text-brand-muted">
                Pindai kode QR di atas dengan aplikasi e-wallet atau mobile banking Anda. Status
                diperbarui otomatis setiap 4 detik.
              </p>

              <Button
                variant="outlineMuted"
                size="sm"
                className="mt-3 w-full"
                disabled={checking}
                onClick={() => pollStatus(true)}
              >
                {checking ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <RefreshCw className="h-3.5 w-3.5" />
                )}
                Cek Status Pembayaran
              </Button>
            </Card>
          )}

          {payment?.mode === 'simulasi' && !isFailedOrExpired && (
            <Card className="border-2 border-dashed border-brand-orange/60 bg-brand-yellow-soft/40 p-4">
              <div className="mb-2 flex items-center gap-2 text-xs font-extrabold text-brand-ink">
                <FlaskConical className="h-4 w-4 text-brand-orange" />
                <span>Mode simulasi (demo)</span>
              </div>
              <p className="mb-3 text-xs text-brand-muted">
                Server berjalan dalam mode simulasi lokal. Gunakan tombol di bawah untuk menguji
                hasil pembayaran QRIS:
              </p>
              <div className="grid grid-cols-3 gap-2">
                <Button
                  size="sm"
                  variant="secondary"
                  disabled={Boolean(simulating)}
                  onClick={() => handleSimulate('berhasil')}
                >
                  {simulating === 'berhasil' ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <CheckCircle2 className="h-3.5 w-3.5" />
                  )}
                  Berhasil
                </Button>
                <Button
                  size="sm"
                  variant="destructive"
                  disabled={Boolean(simulating)}
                  onClick={() => handleSimulate('gagal')}
                >
                  {simulating === 'gagal' ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <XCircle className="h-3.5 w-3.5" />
                  )}
                  Gagal
                </Button>
                <Button
                  size="sm"
                  variant="outlineMuted"
                  disabled={Boolean(simulating)}
                  onClick={() => handleSimulate('kedaluwarsa')}
                >
                  {simulating === 'kedaluwarsa' ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Clock className="h-3.5 w-3.5" />
                  )}
                  Kedaluwarsa
                </Button>
              </div>
            </Card>
          )}

          {payment?.mode === 'midtrans' && !isFailedOrExpired && (
            <Card className="border-brand-green/30 bg-brand-green-soft/40 p-3.5 text-xs">
              <p className="font-bold text-brand-green">Mode Midtrans Sandbox</p>
              <p className="mt-1 text-brand-ink/80 leading-relaxed">
                Untuk uji pembayaran QRIS di lingkungan Sandbox, buka simulator resmi Midtrans
                lalu unggah atau tempel tautan QR di atas.
              </p>
              <a
                href="https://simulator.sandbox.midtrans.com/"
                target="_blank"
                rel="noreferrer"
                className="mt-2 inline-flex items-center gap-1 font-bold text-brand-green underline"
              >
                Buka Midtrans Sandbox Simulator
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
            </Card>
          )}
        </div>
      )}

      <div className="safe-bottom fixed inset-x-0 bottom-0 z-20 mx-auto w-full max-w-[430px] border-t border-brand-border bg-white px-4 pt-3">
        <Button variant="outline" className="w-full" asChild>
          <Link to={`/status/${orderId}`}>Lihat Halaman Status Pesanan</Link>
        </Button>
      </div>
    </div>
  )
}

export default BayarQris
