import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  ExternalLink,
  LayoutDashboard,
  Settings2,
  BarChart3,
  Bot,
  Loader2,
} from 'lucide-react'
import { Button } from '../../components/ui/Button'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '../../components/ui/Card'

function normalizeUrl(raw) {
  const val = (raw || '').trim()
  if (!val) return ''
  return /^https?:\/\//i.test(val) ? val : `https://${val}`
}

function buildEmbedUrl(rawUrl) {
  const clean = normalizeUrl(rawUrl)
  if (!clean) return ''
  try {
    const u = new URL(clean)
    if (!u.searchParams.has('embed')) {
      u.searchParams.set('embed', 'true')
    }
    return u.toString()
  } catch {
    return clean.includes('?') ? `${clean}&embed=true` : `${clean}?embed=true`
  }
}

function DasborAnalitik() {
  const rawUrl = normalizeUrl(import.meta.env.VITE_DASHBOARD_URL)
  const embedUrl = useMemo(() => buildEmbedUrl(rawUrl), [rawUrl])
  const [iframeLoaded, setIframeLoaded] = useState(false)

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-extrabold text-brand-ink sm:text-2xl">
            Dasbor Analitik
          </h1>
          <p className="text-xs text-brand-muted sm:text-sm">
            Visualisasi interaktif transaksi, jam ramai, dan analisis bisnis (Streamlit).
          </p>
        </div>

        {rawUrl && (
          <Button variant="secondary" asChild>
            <a href={rawUrl} target="_blank" rel="noreferrer">
              <ExternalLink className="h-4 w-4" />
              Buka di Tab Baru
            </a>
          </Button>
        )}
      </div>

      {!rawUrl ? (
        <Card className="p-6 sm:p-8">
          <div className="mx-auto max-w-xl text-center">
            <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-brand-orange-soft text-brand-orange">
              <LayoutDashboard className="h-7 w-7" />
            </div>
            <h2 className="text-lg font-extrabold text-brand-ink">
              URL Dasbor Streamlit Belum Dikonfigurasi
            </h2>
            <p className="mt-1.5 text-sm leading-relaxed text-brand-muted">
              Halaman ini menampilkan dasbor analitik Streamlit secara langsung di dalam panel
              staf. Agar dasbor tampil, atur variabel lingkungan{' '}
              <code className="rounded bg-brand-cream px-1.5 py-0.5 text-xs font-bold text-brand-ink">
                VITE_DASHBOARD_URL
              </code>{' '}
              pada proyek front-end.
            </p>

            <div className="mt-5 rounded-xl border border-brand-border bg-brand-cream/60 p-4 text-left text-xs">
              <div className="mb-2 flex items-center gap-1.5 font-bold text-brand-ink">
                <Settings2 className="h-4 w-4 text-brand-orange" />
                Cara mengaktifkan:
              </div>
              <ol className="list-decimal space-y-1.5 pl-4 text-brand-muted">
                <li>
                  Buka file <code className="font-bold text-brand-ink">frontend/.env</code> (atau
                  pengaturan Environment Variables di Netlify/Vercel).
                </li>
                <li>
                  Isi{' '}
                  <code className="font-bold text-brand-ink">
                    VITE_DASHBOARD_URL=https://nama-app-anda.streamlit.app
                  </code>
                </li>
                <li>Mulai ulang server pengembangan atau deploy ulang front-end.</li>
              </ol>
            </div>

            <div className="mt-5 flex flex-wrap justify-center gap-2.5">
              <Button variant="default" asChild>
                <Link to="/admin/rekap">
                  <BarChart3 className="h-4 w-4" />
                  Buka Rekap &amp; Unduh CSV
                </Link>
              </Button>
              <Button variant="outline" asChild>
                <Link to="/admin/asisten">
                  <Bot className="h-4 w-4" />
                  Tanya Asisten Bisnis
                </Link>
              </Button>
            </div>
          </div>
        </Card>
      ) : (
        <Card className="overflow-hidden">
          <CardHeader className="flex flex-row items-center justify-between border-b border-brand-border/70 py-3">
            <div>
              <CardTitle className="text-sm">Pratinjau Streamlit</CardTitle>
              <CardDescription className="truncate max-w-md">{rawUrl}</CardDescription>
            </div>
            {!iframeLoaded && (
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-brand-muted">
                <Loader2 className="h-3.5 w-3.5 animate-spin text-brand-orange" />
                Memuat dasbor...
              </span>
            )}
          </CardHeader>
          <CardContent className="p-0">
            <iframe
              src={embedUrl}
              title="Dasbor Analitik Soto MasBay"
              className="h-[75vh] min-h-[540px] w-full border-0 bg-white"
              onLoad={() => setIframeLoaded(true)}
            />
          </CardContent>
        </Card>
      )}
    </div>
  )
}

export default DasborAnalitik
