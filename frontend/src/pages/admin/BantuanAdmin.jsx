import { Link } from 'react-router-dom'
import {
  ClipboardList,
  UtensilsCrossed,
  BarChart3,
  MessageSquareHeart,
  Bot,
  LayoutDashboard,
  ArrowRight,
} from 'lucide-react'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '../../components/ui/Card'
import { Button } from '../../components/ui/Button'

const GUIDES = [
  {
    icon: ClipboardList,
    title: '1. Konfirmasi Tunai & Antrean Dapur',
    to: '/admin',
    cta: 'Buka Antrean',
    steps: [
      'Pesanan QRIS yang sudah dibayar otomatis masuk ke tab Diterima.',
      'Pesanan Tunai muncul di tab Menunggu Tunai. Setelah pelanggan membayar di kasir, klik "Konfirmasi Tunai" agar pesanan masuk ke tab Diterima.',
      'Majukan status pesanan satu langkah secara berurutan: Diterima → Diproses → Selesai. Sistem mencegah lompatan status.',
      'Halaman antrean diperbarui otomatis setiap 5 detik.',
    ],
  },
  {
    icon: UtensilsCrossed,
    title: '2. Mengelola Ketersediaan Menu',
    to: '/admin/menu',
    cta: 'Buka Kelola Menu',
    steps: [
      'Jika ada menu yang habis (misalnya Soto Sapi atau Sate Telur Puyuh), matikan sakelar di samping nama menu.',
      'Menu yang dinonaktifkan otomatis tampil sebagai "Habis" dan tidak bisa dipesan di halaman pelanggan.',
    ],
  },
  {
    icon: BarChart3,
    title: '3. Membaca Rekap Penjualan & Unduh CSV',
    to: '/admin/rekap',
    cta: 'Buka Rekap',
    steps: [
      'Rekap hanya menghitung transaksi yang sudah berstatus Lunas.',
      'Gunakan tombol cepat "Hari ini", "7 hari", "Bulan ini", atau "Okt 2026 (data dummy)" untuk melihat ringkasan omzet, menu terlaris, dan jam ramai.',
      'Jika muncul label "Termasuk data dummy", artinya rentang tersebut mencakup data simulasi Data Science. Anda bisa memfilter hanya data "Aplikasi".',
      'Klik "Unduh CSV" untuk mengekspor data transaksi yang kompatibel dengan dasbor Streamlit.',
    ],
  },
  {
    icon: MessageSquareHeart,
    title: '4. Memantau Sentimen Ulasan',
    to: '/admin/sentimen',
    cta: 'Buka Sentimen',
    steps: [
      'Lihat proporsi ulasan positif dan negatif pelanggan beserta skor keyakinannya.',
      'Gunakan formulir "Uji Ulasan Baru" untuk mengetes teks ulasan secara langsung menggunakan model klasifikasi sentimen.',
    ],
  },
  {
    icon: Bot,
    title: '5. Menggunakan Asisten Bisnis AI',
    to: '/admin/asisten',
    cta: 'Buka Asisten',
    steps: [
      'Ketik pertanyaan dalam Bahasa Indonesia seperti "Menu apa yang paling laris bulan Oktober 2026?" atau pilih contoh pertanyaan cepat.',
      'Asisten membaca data transaksi dari database (dapat mencakup data dummy). Riwayat percakapan bisa dilihat di tombol "Riwayat".',
      'Pada layanan hosting gratis, permintaan pertama mungkin memerlukan waktu sedikit lebih lama saat layanan aktif kembali.',
    ],
  },
  {
    icon: LayoutDashboard,
    title: '6. Membuka Dasbor Analitik Streamlit',
    to: '/admin/dasbor',
    cta: 'Buka Dasbor',
    steps: [
      'Dasbor Streamlit tertanam langsung di halaman Dasbor Analitik jika variabel VITE_DASHBOARD_URL telah diatur.',
      'Gunakan tombol "Buka di Tab Baru" untuk tampilan layar penuh.',
    ],
  },
]

function BantuanAdmin() {
  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-extrabold text-brand-ink sm:text-2xl">
          Panduan Staf &amp; Pemilik
        </h1>
        <p className="text-xs text-brand-muted sm:text-sm">
          Panduan ringkas operasional harian Warung Soto MasBay.
        </p>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        {GUIDES.map((guide) => {
          const Icon = guide.icon
          return (
            <Card key={guide.title} className="flex flex-col justify-between">
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base">
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-brand-orange-soft text-brand-orange">
                    <Icon className="h-4 w-4" />
                  </span>
                  {guide.title}
                </CardTitle>
                <CardDescription />
              </CardHeader>
              <CardContent className="flex flex-1 flex-col justify-between gap-4 pt-0">
                <ul className="list-disc space-y-1.5 pl-4 text-xs leading-relaxed text-brand-ink/85">
                  {guide.steps.map((step, idx) => (
                    <li key={idx}>{step}</li>
                  ))}
                </ul>
                <div>
                  <Button variant="outline" size="sm" asChild>
                    <Link to={guide.to}>
                      {guide.cta}
                      <ArrowRight className="h-3.5 w-3.5" />
                    </Link>
                  </Button>
                </div>
              </CardContent>
            </Card>
          )
        })}
      </div>
    </div>
  )
}

export default BantuanAdmin
