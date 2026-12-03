import { BrowserRouter, Navigate, Route, Routes, useSearchParams } from 'react-router-dom'
import { Toaster } from 'sonner'
import { AuthProvider } from './context/AuthContext'
import { CartProvider, useCart } from './context/CartContext'

import SelamatDatang from './pages/customer/SelamatDatang'
import DaftarMenu from './pages/customer/DaftarMenu'
import Keranjang from './pages/customer/Keranjang'
import Pembayaran from './pages/customer/Pembayaran'
import BayarQris from './pages/customer/BayarQris'
import PesananTerkirim from './pages/customer/PesananTerkirim'
import StatusPesanan from './pages/customer/StatusPesanan'

import AdminLogin from './pages/admin/AdminLogin'
import AdminLayout from './components/admin/AdminLayout'
import AntreanAdmin from './pages/admin/AntreanAdmin'
import KelolaMenu from './pages/admin/KelolaMenu'
import RekapPenjualan from './pages/admin/RekapPenjualan'
import SentimenUlasan from './pages/admin/SentimenUlasan'
import AsistenBisnis from './pages/admin/AsistenBisnis'
import DasborAnalitik from './pages/admin/DasborAnalitik'
import BantuanAdmin from './pages/admin/BantuanAdmin'

function HalamanAwal() {
  const [searchParams] = useSearchParams()
  const { sudahMulai } = useCart()
  const rawMeja = searchParams.get('meja')
  const parsedMeja = Number.parseInt(rawMeja, 10)
  const adaQueryMeja = Number.isInteger(parsedMeja) && parsedMeja >= 1 && parsedMeja <= 50

  if (adaQueryMeja || !sudahMulai) {
    return <SelamatDatang />
  }
  return <DaftarMenu />
}

function App() {
  return (
    <AuthProvider>
      <CartProvider>
        <BrowserRouter>
          <Routes>
            {/* Customer routes */}
            <Route path="/" element={<HalamanAwal />} />
            <Route path="/meja/:nomor" element={<SelamatDatang />} />
            <Route path="/selamat-datang" element={<SelamatDatang />} />
            <Route path="/menu" element={<DaftarMenu />} />
            <Route path="/keranjang" element={<Keranjang />} />
            <Route path="/pembayaran" element={<Pembayaran />} />
            <Route path="/bayar/:orderId" element={<BayarQris />} />
            <Route path="/pesanan-terkirim/:orderId" element={<PesananTerkirim />} />
            <Route path="/status/:orderId" element={<StatusPesanan />} />
            <Route path="/status" element={<StatusPesanan />} />

            {/* Staff / Owner routes */}
            <Route path="/admin/login" element={<AdminLogin />} />
            <Route path="/admin" element={<AdminLayout />}>
              <Route index element={<AntreanAdmin />} />
              <Route path="menu" element={<KelolaMenu />} />
              <Route path="rekap" element={<RekapPenjualan />} />
              <Route path="sentimen" element={<SentimenUlasan />} />
              <Route path="asisten" element={<AsistenBisnis />} />
              <Route path="dasbor" element={<DasborAnalitik />} />
              <Route path="bantuan" element={<BantuanAdmin />} />
            </Route>

            {/* Fallback */}
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </BrowserRouter>
        <Toaster position="top-center" richColors closeButton />
      </CartProvider>
    </AuthProvider>
  )
}

export default App
