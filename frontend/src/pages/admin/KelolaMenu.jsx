import { useCallback, useEffect, useMemo, useState } from 'react'
import { RefreshCw, UtensilsCrossed } from 'lucide-react'
import { toast } from 'sonner'
import api, { getErrorMessage } from '../../lib/api'
import { formatRupiah } from '../../lib/format'
import { Badge } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import { Card } from '../../components/ui/Card'
import { Skeleton } from '../../components/ui/Skeleton'
import { Switch } from '../../components/ui/Switch'
import { ErrorState } from '../../components/ui/ErrorState'
import { Tabs, TabsList, TabsTrigger } from '../../components/ui/Tabs'

const CATEGORIES = ['Semua', 'Makanan', 'Tambahan', 'Minuman']

function KelolaMenu() {
  const [menuList, setMenuList] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [activeCat, setActiveCat] = useState('Semua')
  const [updatingIds, setUpdatingIds] = useState({})

  const fetchMenu = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const res = await api.get('/menu')
      setMenuList(Array.isArray(res.data?.data) ? res.data.data : [])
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

  const filtered = useMemo(() => {
    if (activeCat === 'Semua') return menuList
    return menuList.filter((m) => m.category === activeCat)
  }, [menuList, activeCat])

  const availableCount = useMemo(
    () => menuList.filter((m) => m.isAvailable !== false).length,
    [menuList],
  )

  async function handleToggleAvailability(item, nextValue) {
    setUpdatingIds((prev) => ({ ...prev, [item.id]: true }))
    setMenuList((prev) =>
      prev.map((m) => (m.id === item.id ? { ...m, isAvailable: nextValue } : m)),
    )

    try {
      const res = await api.patch(`/menu/${item.id}`, { isAvailable: nextValue })
      const updated = res.data?.data
      if (updated) {
        setMenuList((prev) => prev.map((m) => (m.id === item.id ? { ...m, ...updated } : m)))
      }
      toast.success(
        `${item.name} ditandai ${nextValue ? 'Tersedia' : 'Habis'}.`,
      )
    } catch (err) {
      setMenuList((prev) =>
        prev.map((m) => (m.id === item.id ? { ...m, isAvailable: !nextValue } : m)),
      )
      toast.error(getErrorMessage(err))
    } finally {
      setUpdatingIds((prev) => {
        const next = { ...prev }
        delete next[item.id]
        return next
      })
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-extrabold text-brand-ink sm:text-2xl">Kelola Menu</h1>
          <p className="text-xs text-brand-muted sm:text-sm">
            Aktifkan atau nonaktifkan ketersediaan menu. Menu habis otomatis nonaktif di halaman
            pelanggan.
          </p>
        </div>
        <div className="flex items-center gap-2">
          {!loading && !error && (
            <Badge variant="green" className="px-3 py-1">
              {availableCount} / {menuList.length} Tersedia
            </Badge>
          )}
          <Button variant="outlineMuted" size="sm" onClick={fetchMenu} disabled={loading}>
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            Muat Ulang
          </Button>
        </div>
      </div>

      <Tabs value={activeCat} onValueChange={setActiveCat}>
        <TabsList className="flex flex-wrap gap-2">
          {CATEGORIES.map((cat) => (
            <TabsTrigger key={cat} value={cat}>
              {cat}
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>

      {loading ? (
        <div className="grid gap-3 md:grid-cols-2">
          {Array.from({ length: 6 }).map((_, i) => (
            <Card key={i} className="flex items-center justify-between p-4">
              <div className="space-y-2">
                <Skeleton className="h-4 w-40" />
                <Skeleton className="h-3 w-28" />
              </div>
              <Skeleton className="h-6 w-11 rounded-full" />
            </Card>
          ))}
        </div>
      ) : error ? (
        <ErrorState title="Gagal memuat menu" message={error} onRetry={fetchMenu} />
      ) : filtered.length === 0 ? (
        <Card className="p-8 text-center text-sm text-brand-muted">
          <UtensilsCrossed className="mx-auto mb-2 h-6 w-6 text-brand-muted" />
          Tidak ada menu di kategori {activeCat}.
        </Card>
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          {filtered.map((item) => {
            const available = item.isAvailable !== false
            const isUpdating = Boolean(updatingIds[item.id])

            return (
              <Card
                key={item.id}
                className={`flex items-center justify-between gap-4 p-4 transition-colors ${
                  !available ? 'bg-stone-50/90' : ''
                }`}
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-md bg-brand-cream px-1.5 py-0.5 text-[11px] font-bold text-brand-muted">
                      {item.code}
                    </span>
                    <strong className="text-sm font-bold text-brand-ink">{item.name}</strong>
                    <Badge variant="outline" className="text-[10px]">
                      {item.category}
                    </Badge>
                  </div>
                  {item.description && (
                    <p className="mt-1 text-xs text-brand-muted line-clamp-1">
                      {item.description}
                    </p>
                  )}
                  <div className="mt-1.5 flex items-center gap-2">
                    <span className="text-sm font-extrabold text-brand-orange">
                      {formatRupiah(item.price)}
                    </span>
                    <Badge variant={available ? 'green' : 'muted'}>
                      {available ? 'Tersedia' : 'Habis'}
                    </Badge>
                  </div>
                </div>

                <div className="flex shrink-0 flex-col items-end gap-1">
                  <Switch
                    checked={available}
                    disabled={isUpdating}
                    onCheckedChange={(checked) => handleToggleAvailability(item, checked)}
                    aria-label={`Ubah ketersediaan ${item.name}`}
                  />
                  <span className="text-[10px] font-semibold text-brand-muted">
                    {isUpdating ? 'Menyimpan...' : available ? 'Aktif' : 'Nonaktif'}
                  </span>
                </div>
              </Card>
            )
          })}
        </div>
      )}
    </div>
  )
}

export default KelolaMenu
