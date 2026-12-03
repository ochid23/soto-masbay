import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  BarChart3,
  Download,
  Loader2,
  Receipt,
  ShoppingBag,
  TrendingUp,
  Wallet,
  Info,
  RefreshCw,
} from 'lucide-react'
import { toast } from 'sonner'
import api, { getErrorMessage } from '../../lib/api'
import {
  formatRupiah,
  getDateOffsetWIB,
  getStartOfMonthWIB,
  getTodayWIB,
} from '../../lib/format'
import { Badge } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '../../components/ui/Card'
import { Input } from '../../components/ui/Input'
import { Skeleton } from '../../components/ui/Skeleton'
import { ErrorState } from '../../components/ui/ErrorState'

const SOURCE_OPTIONS = [
  { value: 'all', label: 'Semua' },
  { value: 'app', label: 'Aplikasi' },
  { value: 'dummy', label: 'Dummy' },
]

function RekapPenjualan() {
  const [startDate, setStartDate] = useState(() => getTodayWIB())
  const [endDate, setEndDate] = useState(() => getTodayWIB())
  const [source, setSource] = useState('all')
  const [summary, setSummary] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [downloading, setDownloading] = useState(false)

  const fetchSummary = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const res = await api.get('/reports/summary', {
        params: { startDate, endDate, source },
      })
      setSummary(res.data?.data || null)
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setLoading(false)
    }
  }, [startDate, endDate, source])

  useEffect(() => {
    let active = true
    ;(async () => {
      try {
        const res = await api.get('/reports/summary', {
          params: { startDate, endDate, source },
        })
        if (!active) return
        setSummary(res.data?.data || null)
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
  }, [startDate, endDate, source])

  function applyQuickRange(type) {
    const today = getTodayWIB()
    if (type === 'today') {
      setStartDate(today)
      setEndDate(today)
    } else if (type === '7d') {
      setStartDate(getDateOffsetWIB(-6))
      setEndDate(today)
    } else if (type === 'month') {
      setStartDate(getStartOfMonthWIB())
      setEndDate(today)
    } else if (type === 'oct2026') {
      setStartDate('2026-10-01')
      setEndDate('2026-10-31')
      setSource('all')
    }
  }

  async function handleDownloadCsv() {
    setDownloading(true)
    try {
      const res = await api.get('/reports/transactions.csv', {
        params: { startDate, endDate, source },
        responseType: 'blob',
      })
      const blob = new Blob([res.data], { type: 'text/csv;charset=utf-8;' })
      const url = window.URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = `transaksi-sotomasbay-${startDate}_${endDate}.csv`
      document.body.appendChild(link)
      link.click()
      link.remove()
      window.URL.revokeObjectURL(url)
      toast.success('File CSV transaksi berhasil diunduh.')
    } catch (err) {
      toast.error(getErrorMessage(err))
    } finally {
      setDownloading(false)
    }
  }

  const maxHourSales = useMemo(() => {
    const list = summary?.byHour || []
    return list.reduce((max, item) => Math.max(max, Number(item.sales) || 0), 0)
  }, [summary])

  const totalPaymentTx = useMemo(() => {
    const list = summary?.byPaymentMethod || []
    return list.reduce((acc, item) => acc + (Number(item.transactions) || 0), 0)
  }, [summary])

  const hasDummyData = (summary?.dataSources?.dummy || 0) > 0
  const isEmpty = !loading && !error && summary && summary.totalTransactions === 0

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-xl font-extrabold text-brand-ink sm:text-2xl">
              Rekap Penjualan
            </h1>
            {hasDummyData && (
              <Badge variant="amber" className="gap-1">
                <Info className="h-3 w-3" />
                Termasuk data dummy
              </Badge>
            )}
          </div>
          <p className="text-xs text-brand-muted sm:text-sm">
            Hanya menghitung transaksi lunas (QRIS berhasil &amp; tunai terkonfirmasi).
          </p>
        </div>

        <Button
          variant="secondary"
          onClick={handleDownloadCsv}
          disabled={downloading}
        >
          {downloading ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              Mengunduh...
            </>
          ) : (
            <>
              <Download className="h-4 w-4" />
              Unduh CSV
            </>
          )}
        </Button>
      </div>

      {/* Filters */}
      <Card className="p-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label htmlFor="rekap-start" className="mb-1 block text-xs font-bold text-brand-ink">
                Dari Tanggal
              </label>
              <Input
                id="rekap-start"
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="h-10"
              />
            </div>
            <div>
              <label htmlFor="rekap-end" className="mb-1 block text-xs font-bold text-brand-ink">
                Sampai Tanggal
              </label>
              <Input
                id="rekap-end"
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="h-10"
              />
            </div>
            <div>
              <span className="mb-1 block text-xs font-bold text-brand-ink">Sumber Data</span>
              <div className="grid grid-cols-3 gap-1 rounded-xl border border-brand-border bg-brand-cream/50 p-1">
                {SOURCE_OPTIONS.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setSource(opt.value)}
                    className={`rounded-lg py-1.5 text-xs font-bold transition-colors cursor-pointer ${
                      source === opt.value
                        ? 'bg-brand-green text-white shadow-2xs'
                        : 'text-brand-ink hover:bg-white/70'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <Button variant="outlineMuted" size="sm" onClick={() => applyQuickRange('today')}>
              Hari ini
            </Button>
            <Button variant="outlineMuted" size="sm" onClick={() => applyQuickRange('7d')}>
              7 hari
            </Button>
            <Button variant="outlineMuted" size="sm" onClick={() => applyQuickRange('month')}>
              Bulan ini
            </Button>
            <Button variant="outline" size="sm" onClick={() => applyQuickRange('oct2026')}>
              Okt 2026 (data dummy)
            </Button>
            <Button
              variant="ghost"
              size="icon"
              onClick={fetchSummary}
              disabled={loading}
              aria-label="Muat ulang rekap"
            >
              <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
            </Button>
          </div>
        </div>
      </Card>

      {loading ? (
        <div className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {Array.from({ length: 4 }).map((_, i) => (
              <Card key={i} className="space-y-2 p-4">
                <Skeleton className="h-3 w-24" />
                <Skeleton className="h-7 w-32" />
              </Card>
            ))}
          </div>
          <Skeleton className="h-64 w-full rounded-2xl" />
        </div>
      ) : error ? (
        <ErrorState
          title="Gagal memuat rekap penjualan"
          message={error}
          onRetry={fetchSummary}
        />
      ) : isEmpty ? (
        <Card className="p-10 text-center">
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-brand-cream text-brand-muted">
            <BarChart3 className="h-6 w-6" />
          </div>
          <h2 className="text-base font-bold text-brand-ink">Belum ada transaksi</h2>
          <p className="mt-1 text-xs text-brand-muted">
            Tidak ditemukan transaksi lunas pada rentang {startDate} s.d. {endDate}. Coba pilih
            rentang lain atau klik &ldquo;Okt 2026 (data dummy)&rdquo; untuk melihat data simulasi.
          </p>
        </Card>
      ) : summary ? (
        <div className="space-y-5">
          {hasDummyData && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-300 bg-amber-50 px-4 py-2.5 text-xs text-amber-900">
              <span>
                <strong>Catatan sumber data:</strong> Rekap ini <strong>termasuk data dummy</strong>{' '}
                (Aplikasi: {summary.dataSources?.app?.toLocaleString('id-ID') || 0} transaksi ·
                Dummy: {summary.dataSources?.dummy?.toLocaleString('id-ID') || 0} transaksi).
              </span>
            </div>
          )}

          {/* KPI Cards */}
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Card className="p-4">
              <div className="flex items-center justify-between text-xs font-semibold text-brand-muted">
                <span>Total Transaksi</span>
                <Receipt className="h-4 w-4 text-brand-orange" />
              </div>
              <div className="mt-2 text-2xl font-black text-brand-ink">
                {(summary.totalTransactions || 0).toLocaleString('id-ID')}
              </div>
            </Card>

            <Card className="p-4">
              <div className="flex items-center justify-between text-xs font-semibold text-brand-muted">
                <span>Total Penjualan</span>
                <Wallet className="h-4 w-4 text-brand-green" />
              </div>
              <div className="mt-2 text-2xl font-black text-brand-green">
                {formatRupiah(summary.totalSales)}
              </div>
            </Card>

            <Card className="p-4">
              <div className="flex items-center justify-between text-xs font-semibold text-brand-muted">
                <span>Rata-rata Pesanan</span>
                <TrendingUp className="h-4 w-4 text-brand-orange" />
              </div>
              <div className="mt-2 text-2xl font-black text-brand-ink">
                {formatRupiah(summary.averageOrderValue)}
              </div>
            </Card>

            <Card className="p-4">
              <div className="flex items-center justify-between text-xs font-semibold text-brand-muted">
                <span>Total Item Terjual</span>
                <ShoppingBag className="h-4 w-4 text-brand-orange" />
              </div>
              <div className="mt-2 text-2xl font-black text-brand-ink">
                {(summary.totalItems || 0).toLocaleString('id-ID')}
              </div>
            </Card>
          </div>

          {/* Charts Row */}
          <div className="grid gap-4 lg:grid-cols-3">
            {/* Sales by Hour */}
            <Card className="lg:col-span-2">
              <CardHeader>
                <CardTitle>Penjualan per Jam</CardTitle>
                <CardDescription>Distribusi omzet dan jumlah transaksi per jam (WIB)</CardDescription>
              </CardHeader>
              <CardContent className="space-y-2.5">
                {(summary.byHour || []).length === 0 ? (
                  <p className="text-xs text-brand-muted">Tidak ada data per jam.</p>
                ) : (
                  (summary.byHour || []).map((row) => {
                    const pct = maxHourSales > 0 ? Math.max(4, (row.sales / maxHourSales) * 100) : 0
                    return (
                      <div key={row.hour} className="space-y-1">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-bold text-brand-ink">
                            {String(row.hour).padStart(2, '0')}:00
                          </span>
                          <span className="text-brand-muted">
                            {row.transactions} transaksi ·{' '}
                            <strong className="text-brand-ink">{formatRupiah(row.sales)}</strong>
                          </span>
                        </div>
                        <div className="h-2.5 w-full overflow-hidden rounded-full bg-brand-cream">
                          <div
                            className="h-full rounded-full bg-brand-orange transition-all"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>
                    )
                  })
                )}
              </CardContent>
            </Card>

            {/* Payment Method Breakdown */}
            <Card>
              <CardHeader>
                <CardTitle>Metode Pembayaran</CardTitle>
                <CardDescription>Perbandingan transaksi QRIS dan Tunai</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                {(summary.byPaymentMethod || []).length === 0 ? (
                  <p className="text-xs text-brand-muted">Tidak ada data metode pembayaran.</p>
                ) : (
                  (summary.byPaymentMethod || []).map((row) => {
                    const pct =
                      totalPaymentTx > 0
                        ? Math.round((row.transactions / totalPaymentTx) * 100)
                        : 0
                    const isQris = String(row.method).toLowerCase() === 'qris'
                    return (
                      <div key={row.method} className="space-y-1.5">
                        <div className="flex items-center justify-between text-sm">
                          <strong className="text-brand-ink">{isQris ? 'QRIS' : 'Tunai'}</strong>
                          <Badge variant={isQris ? 'green' : 'amber'}>{pct}%</Badge>
                        </div>
                        <div className="h-3 w-full overflow-hidden rounded-full bg-brand-cream">
                          <div
                            className={`h-full rounded-full ${
                              isQris ? 'bg-brand-green' : 'bg-brand-orange'
                            }`}
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                        <div className="flex justify-between text-xs text-brand-muted">
                          <span>{row.transactions.toLocaleString('id-ID')} transaksi</span>
                          <strong className="text-brand-ink">{formatRupiah(row.sales)}</strong>
                        </div>
                      </div>
                    )
                  })
                )}
              </CardContent>
            </Card>
          </div>

          {/* Top Menu Table */}
          <Card>
            <CardHeader>
              <CardTitle>Menu Terlaris</CardTitle>
              <CardDescription>Urutan menu berdasarkan jumlah porsi terjual</CardDescription>
            </CardHeader>
            <CardContent className="overflow-x-auto">
              {(summary.topMenu || []).length === 0 ? (
                <p className="text-xs text-brand-muted">Belum ada data menu terjual.</p>
              ) : (
                <table className="w-full min-w-[480px] text-left text-sm">
                  <thead>
                    <tr className="border-b border-brand-border text-xs text-brand-muted">
                      <th className="pb-2.5 font-bold">Kode</th>
                      <th className="pb-2.5 font-bold">Nama Menu</th>
                      <th className="pb-2.5 text-right font-bold">Terjual</th>
                      <th className="pb-2.5 text-right font-bold">Penjualan</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-brand-border/60">
                    {(summary.topMenu || []).map((item) => (
                      <tr key={item.menuId || item.code}>
                        <td className="py-2.5 text-xs font-bold text-brand-muted">{item.code}</td>
                        <td className="py-2.5 font-semibold text-brand-ink">{item.name}</td>
                        <td className="py-2.5 text-right font-bold text-brand-orange">
                          {(item.quantity || 0).toLocaleString('id-ID')} porsi
                        </td>
                        <td className="py-2.5 text-right font-bold text-brand-ink">
                          {formatRupiah(item.sales)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </CardContent>
          </Card>
        </div>
      ) : null}
    </div>
  )
}

export default RekapPenjualan
