import { useCallback, useEffect, useState } from 'react'
import {
  ThumbsUp,
  ThumbsDown,
  Sparkles,
  Loader2,
  RefreshCw,
  Info,
  MessageSquareQuote,
} from 'lucide-react'
import { toast } from 'sonner'
import api, { getErrorMessage } from '../../lib/api'
import { Badge } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '../../components/ui/Card'
import { Skeleton } from '../../components/ui/Skeleton'
import { Textarea } from '../../components/ui/Textarea'
import { ErrorState } from '../../components/ui/ErrorState'

function SentimenUlasan() {
  const [data, setData] = useState(null)
  const [modelName, setModelName] = useState('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const [testText, setTestText] = useState('')
  const [predicting, setPredicting] = useState(false)
  const [prediction, setPrediction] = useState(null)
  const [predictError, setPredictError] = useState('')

  const fetchReviews = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const res = await api.get('/ai/sentiment/reviews')
      setData(res.data?.data || null)
      setModelName(res.data?.model || '')
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    let active = true
    ;(async () => {
      try {
        const res = await api.get('/ai/sentiment/reviews')
        if (!active) return
        setData(res.data?.data || null)
        setModelName(res.data?.model || '')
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
  }, [])

  async function handlePredict(e) {
    e.preventDefault()
    const trimmed = testText.trim()
    if (!trimmed) {
      setPredictError('Tulis teks ulasan terlebih dahulu.')
      return
    }
    setPredicting(true)
    setPredictError('')
    setPrediction(null)
    try {
      const res = await api.post('/ai/sentiment/predict', { text: trimmed })
      setPrediction({
        ...(res.data?.data || {}),
        model: res.data?.model || modelName,
      })
      toast.success('Analisis sentimen berhasil!')
    } catch (err) {
      const msg = getErrorMessage(err)
      setPredictError(msg)
      toast.error(msg)
    } finally {
      setPredicting(false)
    }
  }

  const total = data?.total || 0
  const posCount = data?.ringkasan?.positif || 0
  const negCount = data?.ringkasan?.negatif || 0
  const posPct = Number(data?.persentase?.positif ?? (total ? (posCount / total) * 100 : 0))
  const negPct = Number(data?.persentase?.negatif ?? (total ? (negCount / total) * 100 : 0))

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-xl font-extrabold text-brand-ink sm:text-2xl">Sentimen Ulasan</h1>
            {modelName && <Badge variant="outline">Model: {modelName}</Badge>}
          </div>
          <p className="text-xs text-brand-muted sm:text-sm">
            Ringkasan sentimen ulasan pelanggan Warung Soto MasBay dan uji prediksi ulasan baru.
          </p>
        </div>
        <Button variant="outlineMuted" size="sm" onClick={fetchReviews} disabled={loading}>
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          Muat Ulang
        </Button>
      </div>

      {/* Uji ulasan baru */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-brand-orange" />
            Uji Ulasan Baru
          </CardTitle>
          <CardDescription>
            Masukkan teks ulasan pelanggan (1–1000 karakter) untuk memprediksi sentimennya.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handlePredict} className="space-y-3">
            <div>
              <Textarea
                rows={3}
                maxLength={1000}
                placeholder="Contoh: Sotonya enak banget, kuah segar, porsi pas, harga ramah mahasiswa!"
                value={testText}
                onChange={(e) => setTestText(e.target.value)}
                disabled={predicting}
              />
              <div className="mt-1 flex justify-between text-[11px] text-brand-muted">
                <span>Prediksi diproses melalui layanan AI back-end</span>
                <span>{testText.length}/1000</span>
              </div>
            </div>

            {predictError && (
              <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-700">
                {predictError}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3">
              <Button type="submit" disabled={predicting || !testText.trim()}>
                {predicting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Menganalisis...
                  </>
                ) : (
                  <>
                    <Sparkles className="h-4 w-4" />
                    Analisis Sentimen
                  </>
                )}
              </Button>

              {prediction && (
                <div className="flex flex-wrap items-center gap-2 rounded-xl border border-brand-border bg-brand-cream/60 px-3.5 py-2">
                  <span className="text-xs font-semibold text-brand-muted">Hasil:</span>
                  <Badge
                    variant={prediction.label === 'positif' ? 'green' : 'destructive'}
                    className="uppercase"
                  >
                    {prediction.label === 'positif' ? (
                      <ThumbsUp className="h-3 w-3" />
                    ) : (
                      <ThumbsDown className="h-3 w-3" />
                    )}
                    {prediction.label}
                  </Badge>
                  <span className="text-xs font-bold text-brand-ink">
                    Confidence: {Math.round((Number(prediction.confidence) || 0) * 100)}%
                  </span>
                </div>
              )}
            </div>
          </form>
        </CardContent>
      </Card>

      {/* Reviews summary & list */}
      {loading ? (
        <div className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-3">
            {Array.from({ length: 3 }).map((_, i) => (
              <Card key={i} className="space-y-2 p-4">
                <Skeleton className="h-3 w-24" />
                <Skeleton className="h-7 w-20" />
              </Card>
            ))}
          </div>
          <Skeleton className="h-48 w-full rounded-2xl" />
        </div>
      ) : error ? (
        <ErrorState
          title="Layanan Sentimen Tidak Tersedia"
          message={error}
          onRetry={fetchReviews}
        />
      ) : data ? (
        <div className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-3">
            <Card className="p-4">
              <span className="text-xs font-semibold text-brand-muted">Total Ulasan</span>
              <div className="mt-1.5 text-2xl font-black text-brand-ink">{total}</div>
            </Card>
            <Card className="border-brand-green/30 bg-brand-green-soft/40 p-4">
              <div className="flex items-center justify-between text-xs font-semibold text-brand-green">
                <span>Ulasan Positif</span>
                <ThumbsUp className="h-4 w-4" />
              </div>
              <div className="mt-1.5 flex items-baseline gap-2">
                <span className="text-2xl font-black text-brand-green">{posCount}</span>
                <span className="text-sm font-bold text-brand-green/80">
                  ({posPct.toFixed(1)}%)
                </span>
              </div>
            </Card>
            <Card className="border-red-200 bg-red-50/60 p-4">
              <div className="flex items-center justify-between text-xs font-semibold text-red-700">
                <span>Ulasan Negatif</span>
                <ThumbsDown className="h-4 w-4" />
              </div>
              <div className="mt-1.5 flex items-baseline gap-2">
                <span className="text-2xl font-black text-red-700">{negCount}</span>
                <span className="text-sm font-bold text-red-600">({negPct.toFixed(1)}%)</span>
              </div>
            </Card>
          </div>

          {/* Visual Proportion Bar */}
          <Card className="p-4">
            <div className="mb-2 flex items-center justify-between text-xs font-bold">
              <span className="text-brand-green">Positif {posPct.toFixed(1)}%</span>
              <span className="text-red-600">Negatif {negPct.toFixed(1)}%</span>
            </div>
            <div className="flex h-4 w-full overflow-hidden rounded-full bg-stone-200">
              {posPct > 0 && (
                <div
                  className="h-full bg-brand-green transition-all"
                  style={{ width: `${posPct}%` }}
                />
              )}
              {negPct > 0 && (
                <div
                  className="h-full bg-red-500 transition-all"
                  style={{ width: `${negPct}%` }}
                />
              )}
            </div>
            {data.catatan && (
              <div className="mt-3 flex items-start gap-2 rounded-xl bg-brand-cream/80 p-3 text-xs text-brand-muted">
                <Info className="mt-0.5 h-4 w-4 shrink-0 text-brand-orange" />
                <span>{data.catatan}</span>
              </div>
            )}
          </Card>

          {/* Review list */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <MessageSquareQuote className="h-4 w-4 text-brand-orange" />
                Daftar Ulasan ({(data.reviews || []).length})
              </CardTitle>
            </CardHeader>
            <CardContent className="divide-y divide-brand-border/60 pt-0">
              {(data.reviews || []).length === 0 ? (
                <p className="py-6 text-center text-xs text-brand-muted">Belum ada ulasan.</p>
              ) : (
                (data.reviews || []).map((rev, idx) => {
                  const isPos = String(rev.sentimen || rev.label).toLowerCase() === 'positif'
                  return (
                    <div key={rev.id ?? idx} className="py-3.5 first:pt-2 last:pb-1">
                      <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <Badge variant={isPos ? 'green' : 'destructive'} className="capitalize">
                            {rev.sentimen || rev.label}
                          </Badge>
                          {rev.confidence != null && (
                            <span className="text-xs font-semibold text-brand-muted">
                              Keyakinan {Math.round(Number(rev.confidence) * 100)}%
                            </span>
                          )}
                        </div>
                        {rev.tanggal && (
                          <span className="text-xs text-brand-muted">{rev.tanggal}</span>
                        )}
                      </div>
                      <p className="text-sm leading-relaxed text-brand-ink">{rev.ulasan}</p>
                    </div>
                  )
                })
              )}
            </CardContent>
          </Card>
        </div>
      ) : null}
    </div>
  )
}

export default SentimenUlasan
