import { useEffect } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { Clock, ClipboardList, Lock } from 'lucide-react'
import { useCart } from '../../context/CartContext'
import { Button } from '../../components/ui/Button'
import { Card, CardContent } from '../../components/ui/Card'

const langkahPemesanan = [
  { nomor: 1, label: 'Pilih menu' },
  { nomor: 2, label: 'Cek keranjang' },
  { nomor: 3, label: 'Bayar QRIS / Tunai' },
  { nomor: 4, label: 'Pantau status' },
]

function SelamatDatang() {
  const { nomor } = useParams()
  const [searchParams] = useSearchParams()
  const navigate = useNavigate()
  const { meja, setMeja, mulaiPesan, lastOrderId } = useCart()

  const rawMeja = nomor ?? searchParams.get('meja')
  const parsedMeja = Number.parseInt(rawMeja, 10)
  const adaParamMeja = Number.isInteger(parsedMeja) && parsedMeja >= 1 && parsedMeja <= 50
  const mejaAktif = adaParamMeja ? parsedMeja : meja

  useEffect(() => {
    if (adaParamMeja && parsedMeja !== meja) {
      setMeja(parsedMeja)
    }
  }, [adaParamMeja, parsedMeja, meja, setMeja])

  function handleMulai() {
    mulaiPesan(mejaAktif)
    navigate('/menu')
  }

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-[430px] flex-col justify-between gap-5 px-4 pt-6 pb-[calc(1.25rem+env(safe-area-inset-bottom))]">
      <div className="flex flex-col items-center">
        <div
          className="warung-frame mb-4 flex h-28 w-28 flex-col items-center justify-center rounded-full bg-brand-orange text-center shadow-sm sm:h-32 sm:w-32"
          aria-label="Warung Soto MasBay Yogyakarta"
        >
          <span className="text-[10px] font-extrabold tracking-wider text-brand-green">
            WARUNG
          </span>
          <strong className="text-xl font-black leading-none text-brand-yellow sm:text-2xl">
            SOTO
            <br />
            MASBAY
          </strong>
          <span className="mt-0.5 text-[10px] font-extrabold tracking-wider text-brand-yellow">
            YOGYAKARTA
          </span>
        </div>

        <h1 className="text-center text-2xl font-extrabold text-brand-ink sm:text-[26px]">
          Selamat datang!
        </h1>
        <p className="mt-1 mb-5 text-center text-xs text-brand-muted sm:text-sm">
          Soto Lamongan Ayam &amp; Sapi · Yogyakarta
        </p>

        <div className="warung-frame mb-4 w-full rounded-2xl bg-brand-orange px-4 py-5 text-center shadow-sm">
          <span className="block text-xs font-bold tracking-widest text-brand-yellow">
            ANDA DUDUK DI
          </span>
          <div className="my-1.5 text-4xl font-extrabold leading-tight text-white">
            MEJA {mejaAktif}
          </div>
          <p className="text-xs text-white/95">
            Nomor meja terbaca otomatis dari QR Code
          </p>
        </div>

        <Card className="w-full">
          <CardContent className="p-4">
            <h2 className="mb-3.5 text-sm font-bold text-brand-ink">Cara memesan</h2>
            <div className="grid grid-cols-4 gap-2 text-center">
              {langkahPemesanan.map((item) => (
                <div key={item.nomor} className="flex flex-col items-center gap-1.5">
                  <span className="flex h-8 w-8 items-center justify-center rounded-full bg-brand-yellow text-sm font-extrabold text-brand-ink">
                    {item.nomor}
                  </span>
                  <span className="text-[11px] font-medium leading-tight text-brand-muted">
                    {item.label}
                  </span>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      </div>

      <div className="flex flex-col gap-3">
        <Button size="lg" className="w-full text-base" onClick={handleMulai}>
          Mulai Pesan
        </Button>

        {lastOrderId && (
          <Button variant="outline" size="default" className="w-full" asChild>
            <Link to={`/status/${lastOrderId}`}>
              <ClipboardList className="h-4 w-4" />
              Lihat Status Pesanan Terakhir
            </Link>
          </Button>
        )}

        <div className="flex items-center justify-between pt-1 text-xs text-brand-muted">
          <span className="inline-flex items-center gap-1.5">
            <Clock className="h-3.5 w-3.5 text-brand-orange" />
            Buka setiap hari · 08.00 – 21.00
          </span>
          <Link
            to="/admin/login"
            className="inline-flex items-center gap-1 font-semibold text-brand-muted hover:text-brand-orange"
          >
            <Lock className="h-3 w-3" />
            Staf
          </Link>
        </div>
      </div>
    </div>
  )
}

export default SelamatDatang
