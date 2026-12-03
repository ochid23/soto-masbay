import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { ShoppingBag, Plus, Minus, Flame, Snowflake, ClipboardList } from 'lucide-react'
import api, { getErrorMessage } from '../../lib/api'
import { formatRupiah, formatTemperature } from '../../lib/format'
import { useCart } from '../../context/CartContext'
import { Badge } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import { Card } from '../../components/ui/Card'
import { Skeleton } from '../../components/ui/Skeleton'
import { ErrorState } from '../../components/ui/ErrorState'
import { Tabs, TabsList, TabsTrigger } from '../../components/ui/Tabs'

const CATEGORIES = ['Makanan', 'Tambahan', 'Minuman']

function MenuBowlIcon({ category }) {
  if (category === 'Minuman') {
    return (
      <svg width="34" height="34" viewBox="0 0 48 48" fill="none" aria-hidden="true">
        <path
          d="M15 14h18l-2.5 22a3 3 0 0 1-3 2.7h-7a3 3 0 0 1-3-2.7L15 14Z"
          fill="#FFD21F"
        />
        <rect x="13" y="11" width="22" height="4" rx="2" fill="#17913A" />
        <path d="M27 7l3 7" stroke="#F26A1B" strokeWidth="3" strokeLinecap="round" />
      </svg>
    )
  }
  return (
    <svg width="34" height="34" viewBox="0 0 48 48" fill="none" aria-hidden="true">
      <path
        d="M17 17c-1.5-2.5 1.5-4 0-6.5M24 17c-1.5-2.5 1.5-4 0-6.5M31 17c-1.5-2.5 1.5-4 0-6.5"
        stroke="#F26A1B"
        strokeWidth="2.8"
        strokeLinecap="round"
      />
      <rect x="9" y="21" width="30" height="4.5" rx="2.25" fill="#FFD21F" />
      <path d="M11 25.5h26c0 8-5.8 14.5-13 14.5S11 33.5 11 25.5Z" fill="#17913A" />
    </svg>
  )
}

function DaftarMenu() {
  const {
    items: cartItems,
    totalItems,
    totalPrice,
    meja,
    lastOrderId,
    addItem,
    incrementItem,
    decrementItem,
    setItemTemperature,
  } = useCart()

  const [menuList, setMenuList] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [activeCategory, setActiveCategory] = useState('Makanan')

  const fetchMenu = useCallback(async (showSpinner = true) => {
    if (showSpinner) setLoading(true)
    setError('')
    try {
      const res = await api.get('/menu')
      const data = Array.isArray(res.data?.data) ? res.data.data : []
      setMenuList(data)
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
        const res = await api.get('/menu')
        if (!active) return
        setMenuList(Array.isArray(res.data?.data) ? res.data.data : [])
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

  const filteredMenu = useMemo(
    () => menuList.filter((item) => item.category === activeCategory),
    [menuList, activeCategory],
  )

  return (
    <div className="safe-page-bottom mx-auto min-h-dvh w-full max-w-[430px] px-4 pt-4">
      <header className="warung-frame mb-3.5 flex items-center justify-between gap-3 rounded-2xl bg-brand-orange px-3.5 py-3 text-white shadow-sm">
        <Link to="/selamat-datang" className="flex min-w-0 items-center gap-2.5">
          <div
            className="warung-frame flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-brand-orange text-sm font-black text-brand-yellow"
            aria-hidden="true"
          >
            SM
          </div>
          <div className="min-w-0">
            <span className="block text-[10px] font-semibold tracking-wider text-brand-cream">
              WARUNG
            </span>
            <strong className="block truncate text-lg font-black leading-tight text-brand-yellow">
              SOTO MASBAY
            </strong>
          </div>
        </Link>
        <div className="flex shrink-0 items-center gap-1.5">
          {lastOrderId && (
            <Link
              to={`/status/${lastOrderId}`}
              className="flex h-8 w-8 items-center justify-center rounded-full bg-white/20 text-white hover:bg-white/30"
              title="Status pesanan terakhir"
              aria-label="Status pesanan terakhir"
            >
              <ClipboardList className="h-4 w-4" />
            </Link>
          )}
          <Badge variant="yellow" className="px-3 py-1 text-xs">
            Meja {meja}
          </Badge>
        </div>
      </header>

      <Tabs value={activeCategory} onValueChange={setActiveCategory} className="w-full">
        <TabsList className="mb-3.5 grid w-full grid-cols-3">
          {CATEGORIES.map((cat) => (
            <TabsTrigger key={cat} value={cat} className="w-full">
              {cat}
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>

      {loading ? (
        <div className="space-y-3" aria-busy="true" aria-label="Memuat daftar menu">
          {Array.from({ length: 5 }).map((_, idx) => (
            <Card key={idx} className="flex items-center gap-3 p-3.5">
              <Skeleton className="h-16 w-16 shrink-0 rounded-xl" />
              <div className="flex-1 space-y-2">
                <Skeleton className="h-4 w-3/4" />
                <Skeleton className="h-3 w-full" />
                <Skeleton className="h-4 w-1/3" />
              </div>
              <Skeleton className="h-8 w-16 shrink-0 rounded-lg" />
            </Card>
          ))}
        </div>
      ) : error ? (
        <ErrorState
          title="Gagal memuat daftar menu"
          message={error}
          onRetry={fetchMenu}
        />
      ) : filteredMenu.length === 0 ? (
        <Card className="p-8 text-center text-sm text-brand-muted">
          Belum ada menu di kategori {activeCategory}.
        </Card>
      ) : (
        <div className="space-y-3">
          {filteredMenu.map((item) => {
            const cartEntry = cartItems[item.id]
            const qty = cartEntry?.quantity || 0
            const available = item.isAvailable !== false
            const tempOptions = Array.isArray(item.temperatureOptions)
              ? item.temperatureOptions
              : []

            return (
              <Card
                key={item.id}
                className={`p-3.5 transition-opacity ${!available ? 'opacity-65 bg-stone-50' : ''}`}
              >
                <div className="flex items-center gap-3">
                  <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-xl bg-brand-orange-soft/70">
                    <MenuBowlIcon category={item.category} />
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-2">
                      <strong className="text-sm font-bold text-brand-ink leading-snug">
                        {item.name}
                      </strong>
                    </div>
                    {item.description && (
                      <p className="mt-0.5 text-xs text-brand-muted leading-snug line-clamp-2">
                        {item.description}
                      </p>
                    )}
                    <div className="mt-1.5 flex items-center gap-2">
                      <span className="text-sm font-extrabold text-brand-orange">
                        {formatRupiah(item.price)}
                      </span>
                      {!available && <Badge variant="muted">Habis</Badge>}
                    </div>
                  </div>

                  <div className="shrink-0">
                    {!available ? (
                      <Button size="sm" variant="outlineMuted" disabled>
                        Habis
                      </Button>
                    ) : qty === 0 ? (
                      <Button size="sm" onClick={() => addItem(item)}>
                        Tambah
                      </Button>
                    ) : (
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => decrementItem(item.id)}
                          className="flex h-8 w-8 items-center justify-center rounded-full bg-brand-yellow text-brand-ink hover:brightness-95 cursor-pointer"
                          aria-label={`Kurangi ${item.name}`}
                        >
                          <Minus className="h-4 w-4" />
                        </button>
                        <span className="min-w-5 text-center text-sm font-extrabold">
                          {qty}
                        </span>
                        <button
                          type="button"
                          onClick={() => incrementItem(item.id)}
                          className="flex h-8 w-8 items-center justify-center rounded-full bg-brand-yellow text-brand-ink hover:brightness-95 cursor-pointer"
                          aria-label={`Tambah ${item.name}`}
                        >
                          <Plus className="h-4 w-4" />
                        </button>
                      </div>
                    )}
                  </div>
                </div>

                {qty > 0 && tempOptions.length > 0 && (
                  <div className="mt-2.5 flex items-center justify-between border-t border-brand-border/70 pt-2.5">
                    <span className="text-xs font-semibold text-brand-muted">
                      Pilih penyajian:
                    </span>
                    <div className="flex gap-1.5" role="group" aria-label={`Suhu ${item.name}`}>
                      {tempOptions.map((opt) => {
                        const active = cartEntry?.temperature === opt
                        return (
                          <button
                            key={opt}
                            type="button"
                            aria-pressed={active}
                            onClick={() => setItemTemperature(item.id, opt)}
                            className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs font-bold transition-colors cursor-pointer ${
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
        </div>
      )}

      <div className="safe-bottom fixed inset-x-0 bottom-0 z-20 mx-auto w-full max-w-[430px] border-t border-brand-border bg-white px-4 pt-3">
        {totalItems === 0 ? (
          <div className="flex items-center justify-center gap-2 rounded-xl bg-brand-yellow-soft px-4 py-3.5 text-sm font-bold text-brand-muted">
            <ShoppingBag className="h-4 w-4" />
            <span>Keranjang masih kosong</span>
          </div>
        ) : (
          <Link
            to="/keranjang"
            className="flex items-center justify-between rounded-xl bg-brand-orange px-4 py-3.5 text-sm font-bold text-white shadow-sm transition-colors hover:bg-brand-orange-dark"
          >
            <span className="inline-flex items-center gap-2">
              <ShoppingBag className="h-4 w-4" />
              <span>Keranjang · {totalItems} item</span>
            </span>
            <strong className="text-base">{formatRupiah(totalPrice)}</strong>
          </Link>
        )}
      </div>
    </div>
  )
}

export default DaftarMenu
