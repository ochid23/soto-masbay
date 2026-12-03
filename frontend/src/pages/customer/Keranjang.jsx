import { Link } from 'react-router-dom'
import { ArrowLeft, Minus, Plus, Trash2, Flame, Snowflake, ShoppingBag } from 'lucide-react'
import { toast } from 'sonner'
import { useCart } from '../../context/CartContext'
import { formatRupiah, formatTemperature } from '../../lib/format'
import { Badge } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import { Card } from '../../components/ui/Card'
import { Textarea } from '../../components/ui/Textarea'

function Keranjang() {
  const {
    cartList,
    totalItems,
    totalPrice,
    note,
    setNote,
    meja,
    incrementItem,
    decrementItem,
    removeItem,
    setItemTemperature,
  } = useCart()

  function handleRemove(item) {
    removeItem(item.menuId)
    toast.info(`${item.name} dihapus dari keranjang`)
  }

  return (
    <div className="safe-page-bottom mx-auto min-h-dvh w-full max-w-[430px] px-4 pt-4">
      <div className="mb-4 flex items-center justify-between">
        <Link
          to="/menu"
          className="flex h-9 w-9 items-center justify-center rounded-xl border border-brand-border bg-white text-brand-ink hover:bg-brand-cream"
          aria-label="Kembali ke menu"
        >
          <ArrowLeft className="h-4 w-4" />
        </Link>
        <h1 className="text-base font-extrabold text-brand-ink">Keranjang Pesanan</h1>
        <Badge variant="yellow" className="px-3 py-1">
          Meja {meja}
        </Badge>
      </div>

      {totalItems === 0 ? (
        <Card className="p-8 text-center">
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-brand-yellow-soft text-brand-orange">
            <ShoppingBag className="h-6 w-6" />
          </div>
          <h2 className="text-base font-bold text-brand-ink">Keranjang masih kosong</h2>
          <p className="mt-1 mb-5 text-xs text-brand-muted">
            Pilih menu favorit Anda untuk mulai memesan.
          </p>
          <Button asChild className="w-full">
            <Link to="/menu">Lihat Daftar Menu</Link>
          </Button>
        </Card>
      ) : (
        <div className="space-y-3">
          {cartList.map((item) => {
            const tempOptions = Array.isArray(item.temperatureOptions)
              ? item.temperatureOptions
              : []

            return (
              <Card key={item.menuId} className="p-3.5">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <strong className="block text-sm font-bold text-brand-ink">
                      {item.name}
                    </strong>
                    <span className="block text-xs text-brand-muted">
                      {formatRupiah(item.price)} / porsi
                    </span>
                    <button
                      type="button"
                      onClick={() => handleRemove(item)}
                      className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-red-600 hover:text-red-700 cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Hapus
                    </button>
                  </div>

                  <div className="flex shrink-0 flex-col items-end gap-2">
                    <span className="text-sm font-extrabold text-brand-orange">
                      {formatRupiah(item.price * item.quantity)}
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => decrementItem(item.menuId)}
                        className="flex h-8 w-8 items-center justify-center rounded-full bg-brand-yellow text-brand-ink hover:brightness-95 cursor-pointer"
                        aria-label={`Kurangi ${item.name}`}
                      >
                        <Minus className="h-4 w-4" />
                      </button>
                      <span className="min-w-5 text-center text-sm font-extrabold">
                        {item.quantity}
                      </span>
                      <button
                        type="button"
                        onClick={() => incrementItem(item.menuId)}
                        className="flex h-8 w-8 items-center justify-center rounded-full bg-brand-yellow text-brand-ink hover:brightness-95 cursor-pointer"
                        aria-label={`Tambah ${item.name}`}
                      >
                        <Plus className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                </div>

                {tempOptions.length > 0 && (
                  <div className="mt-3 flex items-center justify-between border-t border-brand-border/70 pt-2.5">
                    <span className="text-xs font-semibold text-brand-muted">
                      Penyajian minuman
                    </span>
                    <div className="flex gap-1.5" role="group" aria-label={`Pilih suhu ${item.name}`}>
                      {tempOptions.map((opt) => {
                        const active = item.temperature === opt
                        return (
                          <button
                            key={opt}
                            type="button"
                            aria-pressed={active}
                            onClick={() => setItemTemperature(item.menuId, opt)}
                            className={`inline-flex items-center gap-1 rounded-full border px-3 py-1 text-xs font-bold transition-colors cursor-pointer ${
                              active
                                ? 'border-brand-green bg-brand-green text-white'
                                : 'border-brand-border bg-white text-brand-ink hover:bg-brand-cream'
                            }`}
                          >
                            {opt === 'panas' ? (
                              <Flame className="h-3 w-3" />
                            ) : (
                              <Snowflake className="h-3 w-3" />
                            )}
                            {formatTemperature(opt)}
                          </button>
                        )
                      })}
                    </div>
                  </div>
                )}
              </Card>
            )
          })}

          <div className="pt-2">
            <div className="mb-1.5 flex items-center justify-between">
              <label htmlFor="catatan-pesanan" className="text-xs font-bold text-brand-ink">
                Catatan pesanan (opsional)
              </label>
              <span className="text-[11px] text-brand-muted">{note.length}/200</span>
            </div>
            <Textarea
              id="catatan-pesanan"
              maxLength={200}
              rows={2}
              placeholder="Contoh: tanpa bawang goreng, sambal dipisah"
              value={note}
              onChange={(e) => setNote(e.target.value)}
            />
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
        {totalItems === 0 ? (
          <Button className="w-full" disabled>
            Lanjut ke Pembayaran
          </Button>
        ) : (
          <Button asChild className="w-full">
            <Link to="/pembayaran">Lanjut ke Pembayaran</Link>
          </Button>
        )}
      </div>
    </div>
  )
}

export default Keranjang
