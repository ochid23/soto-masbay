import { BrowserRouter, Navigate, Route, Routes, useSearchParams } from 'react-router-dom'
import { Toaster } from 'sonner'
import { AuthProvider, useAuth } from './context/AuthContext'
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
import QrMeja from './pages/admin/QrMeja'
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

function RequireOwner({ children }) {
  const { user } = useAuth()
  if (user?.role !== 'owner') {
    return <Navigate to="/admin" replace />
  }
  return children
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
              <Route path="meja" element={<QrMeja />} />
              <Route path="bantuan" element={<BantuanAdmin />} />
              <Route
                path="rekap"
                element={
                  <RequireOwner>
                    <RekapPenjualan />
                  </RequireOwner>
                }
              />
              <Route
                path="sentimen"
                element={
                  <RequireOwner>
                    <SentimenUlasan />
                  </RequireOwner>
                }
              />
              <Route
                path="asisten"
                element={
                  <RequireOwner>
                    <AsistenBisnis />
                  </RequireOwner>
                }
              />
              <Route
                path="dasbor"
                element={
                  <RequireOwner>
                    <DasborAnalitik />
                  </RequireOwner>
                }
              />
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
