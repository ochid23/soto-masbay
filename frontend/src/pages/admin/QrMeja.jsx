import { useState } from 'react'
import { QRCodeCanvas } from 'qrcode.react'
import { QrCode, Plus, Trash2, Download, Copy, ExternalLink, Printer, RotateCcw } from 'lucide-react'
import { toast } from 'sonner'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '../../components/ui/Card'
import { Button } from '../../components/ui/Button'
import { Input } from '../../components/ui/Input'
import { Badge } from '../../components/ui/Badge'

const STORAGE_KEY = 'sotomasbay_tables'
const DEFAULT_TABLES = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]

function loadTables() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return DEFAULT_TABLES
    const parsed = JSON.parse(raw)
    if (Array.isArray(parsed) && parsed.length > 0) {
      return [...new Set(parsed.map(Number).filter((n) => Number.isInteger(n) && n >= 1 && n <= 50))].sort((a, b) => a - b)
    }
  } catch {
    // ignore storage errors
  }
  return DEFAULT_TABLES
}

function saveTables(list) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(list))
  } catch {
    // ignore
  }
}

function QrMeja() {
  const [tables, setTables] = useState(loadTables)
  const [newTable, setNewTable] = useState('')
  const [baseUrl, setBaseUrl] = useState(() => window.location.origin)

  const cleanBase = baseUrl.trim().replace(/\/$/, '') || window.location.origin

  function updateTables(next) {
    const sorted = [...new Set(next)].sort((a, b) => a - b)
    setTables(sorted)
    saveTables(sorted)
  }

  function handleAddTable(e) {
    e.preventDefault()
    const num = Number.parseInt(newTable, 10)
    if (!Number.isInteger(num) || num < 1 || num > 50) {
      toast.error('Masukkan nomor meja antara 1 sampai 50.')
      return
    }
    if (tables.includes(num)) {
      toast.info(`Meja ${num} sudah ada di daftar.`)
      return
    }
    updateTables([...tables, num])
    setNewTable('')
    toast.success(`QR Meja ${num} berhasil ditambahkan.`)
  }

  function handleAddNext() {
    const next = tables.length > 0 ? Math.max(...tables) + 1 : 1
    if (next > 50) {
      toast.error('Maksimal 50 meja.')
      return
    }
    updateTables([...tables, next])
    toast.success(`QR Meja ${next} berhasil ditambahkan.`)
  }

  function handleRemove(num) {
    updateTables(tables.filter((t) => t !== num))
    toast.info(`Meja ${num} dihapus dari daftar.`)
  }

  function handleReset() {
    updateTables(DEFAULT_TABLES)
    toast.info('Daftar meja dikembalikan ke Meja 1–12.')
  }

  async function handleCopy(url, num) {
    try {
      await navigator.clipboard.writeText(url)
      toast.success(`Link Meja ${num} disalin.`)
    } catch {
      toast.error('Gagal menyalin link.')
    }
  }

  // Ekspor kartu QR siap cetak (PNG dengan judul Warung + Nomor Meja + instruksi)
  function handleDownloadPng(num) {
    const qrCanvas = document.getElementById(`qr-canvas-meja-${num}`)
    if (!qrCanvas) {
      toast.error('QR Code belum siap diunduh.')
      return
    }

    const out = document.createElement('canvas')
    out.width = 480
    out.height = 600
    const ctx = out.getContext('2d')

    // Latar kartu krem + bingkai hijau & oranye
    ctx.fillStyle = '#FFF6DC'
    ctx.fillRect(0, 0, out.width, out.height)

    ctx.strokeStyle = '#17913A'
    ctx.lineWidth = 10
    ctx.strokeRect(12, 12, out.width - 24, out.height - 24)

    // Header oranye
    ctx.fillStyle = '#F26A1B'
    ctx.fillRect(24, 24, out.width - 48, 104)

    ctx.fillStyle = '#FFF6DC'
    ctx.font = 'bold 16px sans-serif'
    ctx.textAlign = 'center'
    ctx.fillText('WARUNG', out.width / 2, 58)

    ctx.fillStyle = '#FFD21F'
    ctx.font = '900 32px sans-serif'
    ctx.fillText('SOTO MASBAY', out.width / 2, 102)

    // Nomor meja
    ctx.fillStyle = '#17913A'
    ctx.font = '900 34px sans-serif'
    ctx.fillText(`MEJA ${num}`, out.width / 2, 180)

    // Kotak putih QR
    const qrSize = 260
    const qrX = (out.width - qrSize) / 2
    const qrY = 205
    ctx.fillStyle = '#FFFFFF'
    ctx.fillRect(qrX - 16, qrY - 16, qrSize + 32, qrSize + 32)
    ctx.drawImage(qrCanvas, qrX, qrY, qrSize, qrSize)

    // Instruksi bawah
    ctx.fillStyle = '#222222'
    ctx.font = 'bold 18px sans-serif'
    ctx.fillText('Scan untuk Pesan & Bayar Mandiri', out.width / 2, 518)
    ctx.fillStyle = '#666052'
    ctx.font = '14px sans-serif'
    ctx.fillText('Tanpa antre · QRIS & Tunai tersedia', out.width / 2, 548)

    const link = document.createElement('a')
    link.download = `qr-soto-masbay-meja-${num}.png`
    link.href = out.toDataURL('image/png')
    link.click()
    toast.success(`Kartu QR Meja ${num} berhasil diunduh.`)
  }

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between print:hidden">
        <div>
          <h1 className="text-xl font-extrabold text-brand-ink sm:text-2xl flex items-center gap-2">
            <QrCode className="h-6 w-6 text-brand-orange" />
            QR Code Meja
          </h1>
          <p className="text-xs text-brand-muted sm:text-sm">
            Buat, unduh, atau cetak QR Code untuk ditempel di tiap meja pelanggan.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <Button variant="outlineMuted" size="sm" onClick={handleReset}>
            <RotateCcw className="h-4 w-4" />
            Reset 1–12
          </Button>
          <Button variant="secondary" size="sm" onClick={() => window.print()}>
            <Printer className="h-4 w-4" />
            Cetak Semua QR
          </Button>
        </div>
      </div>

      {/* Form tambah meja & pengaturan URL */}
      <Card className="print:hidden">
        <CardHeader className="pb-3">
          <CardTitle className="text-base">Tambah Meja & Alamat Aplikasi</CardTitle>
          <CardDescription>
            Pelanggan yang memindai QR akan langsung diarahkan ke halaman pemesanan dengan nomor meja otomatis terisi.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4 md:grid-cols-2">
          <form onSubmit={handleAddTable} className="flex flex-wrap items-end gap-2">
            <div className="flex-1 min-w-[140px]">
              <label htmlFor="new-table" className="mb-1 block text-xs font-bold text-brand-ink">
                Nomor Meja Baru (1–50)
              </label>
              <Input
                id="new-table"
                type="number"
                min={1}
                max={50}
                placeholder="Mis. 13"
                value={newTable}
                onChange={(e) => setNewTable(e.target.value)}
              />
            </div>
            <Button type="submit" size="sm">
              <Plus className="h-4 w-4" />
              Tambah
            </Button>
            <Button type="button" variant="secondary" size="sm" onClick={handleAddNext}>
              + Meja Berikutnya
            </Button>
          </form>

          <div>
            <label htmlFor="base-url" className="mb-1 block text-xs font-bold text-brand-ink">
              Alamat Dasar Aplikasi (URL di dalam QR)
            </label>
            <Input
              id="base-url"
              type="url"
              value={baseUrl}
              onChange={(e) => setBaseUrl(e.target.value)}
              placeholder="https://soto-masbay-frontend.onrender.com"
            />
            <p className="mt-1 text-[11px] text-brand-muted">
              Otomatis mengikuti alamat saat ini. Saat produksi, pastikan memakai URL publik aplikasi.
            </p>
          </div>
        </CardContent>
      </Card>

      {/* Grid Kartu QR */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 print:grid-cols-2 print:gap-6">
        {tables.map((num) => {
          const tableUrl = `${cleanBase}/?meja=${num}`
          return (
            <Card key={num} className="overflow-hidden break-inside-avoid">
              <div className="flex items-center justify-between bg-brand-orange px-4 py-2.5 text-white">
                <div>
                  <span className="block text-[10px] font-semibold tracking-wider text-brand-cream">
                    WARUNG SOTO MASBAY
                  </span>
                  <strong className="text-lg font-black text-brand-yellow">MEJA {num}</strong>
                </div>
                <Badge variant="yellow" className="print:hidden">
                  #{num}
                </Badge>
              </div>

              <CardContent className="flex flex-col items-center gap-3 p-4 text-center">
                <div className="rounded-xl border-2 border-brand-border bg-white p-3 shadow-2xs">
                  <QRCodeCanvas
                    id={`qr-canvas-meja-${num}`}
                    value={tableUrl}
                    size={176}
                    level="M"
                    includeMargin={false}
                  />
                </div>

                <div>
                  <p className="text-xs font-bold text-brand-ink">Scan untuk Pesan &amp; Bayar Mandiri</p>
                  <p className="mt-0.5 break-all text-[11px] text-brand-muted print:hidden">
                    {tableUrl}
                  </p>
                </div>

                <div className="flex w-full flex-wrap justify-center gap-1.5 pt-1 print:hidden">
                  <Button
                    type="button"
                    size="sm"
                    variant="default"
                    className="flex-1"
                    onClick={() => handleDownloadPng(num)}
                  >
                    <Download className="h-3.5 w-3.5" />
                    Unduh PNG
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outlineMuted"
                    onClick={() => handleCopy(tableUrl, num)}
                    title="Salin link meja"
                  >
                    <Copy className="h-3.5 w-3.5" />
                  </Button>
                  <Button type="button" size="sm" variant="outlineMuted" asChild title="Buka halaman meja">
                    <a href={tableUrl} target="_blank" rel="noreferrer">
                      <ExternalLink className="h-3.5 w-3.5" />
                    </a>
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    className="text-red-600 hover:bg-red-50 hover:text-red-700"
                    onClick={() => handleRemove(num)}
                    title={`Hapus Meja ${num}`}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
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

export default QrMeja
