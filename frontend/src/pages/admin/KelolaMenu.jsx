import { useCallback, useEffect, useMemo, useState } from 'react'
import { RefreshCw, UtensilsCrossed, Plus, Pencil, Trash2, Loader2 } from 'lucide-react'
import { toast } from 'sonner'
import api, { getErrorMessage } from '../../lib/api'
import { formatRupiah } from '../../lib/format'
import { useAuth } from '../../context/AuthContext'
import { Badge } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import { Card } from '../../components/ui/Card'
import { Input } from '../../components/ui/Input'
import { Skeleton } from '../../components/ui/Skeleton'
import { Switch } from '../../components/ui/Switch'
import { ErrorState } from '../../components/ui/ErrorState'
import { Tabs, TabsList, TabsTrigger } from '../../components/ui/Tabs'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '../../components/ui/Dialog'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '../../components/ui/AlertDialog'

const CATEGORIES = ['Semua', 'Makanan', 'Tambahan', 'Minuman']
const FORM_CATEGORIES = ['Makanan', 'Tambahan', 'Minuman']

const EMPTY_FORM = {
  name: '',
  category: 'Makanan',
  price: '',
  description: '',
  hasTempOptions: false,
}

function KelolaMenu() {
  const { user } = useAuth()
  const isOwner = user?.role === 'owner'

  const [menuList, setMenuList] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [activeCat, setActiveCat] = useState('Semua')
  const [updatingIds, setUpdatingIds] = useState({})

  // State modal Tambah / Edit menu (khusus Owner)
  const [dialogOpen, setDialogOpen] = useState(false)
  const [editingItem, setEditingItem] = useState(null)
  const [form, setForm] = useState(EMPTY_FORM)
  const [saving, setSaving] = useState(false)

  // State konfirmasi Hapus menu (khusus Owner)
  const [deleteTarget, setDeleteTarget] = useState(null)
  const [deleting, setDeleting] = useState(false)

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

  function openCreateDialog() {
    setEditingItem(null)
    setForm(EMPTY_FORM)
    setDialogOpen(true)
  }

  function openEditDialog(item) {
    setEditingItem(item)
    setForm({
      name: item.name || '',
      category: item.category || 'Makanan',
      price: String(item.price || ''),
      description: item.description || '',
      hasTempOptions: Array.isArray(item.temperatureOptions) && item.temperatureOptions.length > 0,
    })
    setDialogOpen(true)
  }

  async function handleSaveMenu(e) {
    e.preventDefault()
    const priceNum = Number.parseInt(form.price, 10)
    if (!form.name.trim() || form.name.trim().length < 2) {
      toast.error('Nama menu minimal 2 karakter.')
      return
    }
    if (!Number.isInteger(priceNum) || priceNum < 500) {
      toast.error('Harga minimal Rp500 (bilangan bulat).')
      return
    }

    const payload = {
      name: form.name.trim(),
      category: form.category,
      price: priceNum,
      description: form.description.trim(),
      temperatureOptions: form.category === 'Minuman' && form.hasTempOptions ? ['panas', 'dingin'] : [],
    }

    setSaving(true)
    try {
      if (editingItem) {
        const res = await api.patch(`/menu/${editingItem.id}`, payload)
        const updated = res.data?.data
        if (updated) {
          setMenuList((prev) => prev.map((m) => (m.id === editingItem.id ? updated : m)))
        }
        toast.success(`Menu "${payload.name}" berhasil diperbarui.`)
      } else {
        const res = await api.post('/menu', payload)
        const created = res.data?.data
        if (created) {
          setMenuList((prev) => [...prev, created])
        }
        toast.success(`Menu "${payload.name}" berhasil ditambahkan.`)
      }
      setDialogOpen(false)
    } catch (err) {
      toast.error(getErrorMessage(err))
    } finally {
      setSaving(false)
    }
  }

  async function handleConfirmDelete() {
    if (!deleteTarget) return
    setDeleting(true)
    try {
      await api.delete(`/menu/${deleteTarget.id}`)
      setMenuList((prev) => prev.filter((m) => m.id !== deleteTarget.id))
      toast.success(`Menu "${deleteTarget.name}" telah dihapus.`)
      setDeleteTarget(null)
    } catch (err) {
      toast.error(getErrorMessage(err))
    } finally {
      setDeleting(false)
    }
  }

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
      toast.success(`${item.name} ditandai ${nextValue ? 'Tersedia' : 'Habis'}.`)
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
            {isOwner
              ? 'Tambah, ubah, hapus, atau tandai menu habis. Perubahan langsung tampil di halaman pelanggan.'
              : 'Aktifkan atau nonaktifkan ketersediaan menu. Menu habis otomatis nonaktif di halaman pelanggan.'}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {!loading && !error && (
            <Badge variant="green" className="px-3 py-1">
              {availableCount} / {menuList.length} Tersedia
            </Badge>
          )}
          <Button variant="outlineMuted" size="sm" onClick={fetchMenu} disabled={loading}>
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            Muat Ulang
          </Button>
          {isOwner && (
            <Button size="sm" onClick={openCreateDialog}>
              <Plus className="h-4 w-4" />
              Tambah Menu
            </Button>
          )}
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
                  <div className="mt-1.5 flex flex-wrap items-center gap-2">
                    <span className="text-sm font-extrabold text-brand-orange">
                      {formatRupiah(item.price)}
                    </span>
                    <Badge variant={available ? 'green' : 'muted'}>
                      {available ? 'Tersedia' : 'Habis'}
                    </Badge>
                    {Array.isArray(item.temperatureOptions) && item.temperatureOptions.length > 0 && (
                      <Badge variant="yellow" className="text-[10px]">
                        Panas / Dingin
                      </Badge>
                    )}
                  </div>
                </div>

                <div className="flex shrink-0 items-center gap-2">
                  {isOwner && (
                    <div className="flex items-center gap-1">
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8 text-brand-muted hover:text-brand-ink"
                        onClick={() => openEditDialog(item)}
                        title={`Edit ${item.name}`}
                      >
                        <Pencil className="h-4 w-4" />
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8 text-red-600 hover:bg-red-50 hover:text-red-700"
                        onClick={() => setDeleteTarget(item)}
                        title={`Hapus ${item.name}`}
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  )}

                  <div className="flex flex-col items-end gap-1 pl-1">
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
                </div>
              </Card>
            )
          })}
        </div>
      )}

      {/* Modal Tambah / Edit Menu */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{editingItem ? 'Edit Menu' : 'Tambah Menu Baru'}</DialogTitle>
            <DialogDescription>
              {editingItem
                ? `Perbarui informasi untuk ${editingItem.name} (${editingItem.code}).`
                : 'Menu baru akan langsung muncul di daftar menu pelanggan.'}
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSaveMenu} className="space-y-4">
            <div>
              <label htmlFor="menu-name" className="mb-1 block text-xs font-bold text-brand-ink">
                Nama Menu *
              </label>
              <Input
                id="menu-name"
                value={form.name}
                onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                placeholder="Mis. Soto Babat Nasi"
                required
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="menu-cat" className="mb-1 block text-xs font-bold text-brand-ink">
                  Kategori *
                </label>
                <select
                  id="menu-cat"
                  value={form.category}
                  onChange={(e) =>
                    setForm((f) => ({
                      ...f,
                      category: e.target.value,
                      hasTempOptions: e.target.value === 'Minuman' ? f.hasTempOptions : false,
                    }))
                  }
                  className="flex h-10 w-full rounded-xl border border-brand-border bg-white px-3 text-sm font-medium text-brand-ink focus:border-brand-orange focus:outline-none"
                >
                  {FORM_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="menu-price" className="mb-1 block text-xs font-bold text-brand-ink">
                  Harga (Rp) *
                </label>
                <Input
                  id="menu-price"
                  type="number"
                  min={500}
                  step={500}
                  value={form.price}
                  onChange={(e) => setForm((f) => ({ ...f, price: e.target.value }))}
                  placeholder="12000"
                  required
                />
              </div>
            </div>

            <div>
              <label htmlFor="menu-desc" className="mb-1 block text-xs font-bold text-brand-ink">
                Deskripsi Singkat
              </label>
              <Input
                id="menu-desc"
                value={form.description}
                onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
                placeholder="Mis. Kuah gurih, babat empuk, nasi"
              />
            </div>

            {form.category === 'Minuman' && (
              <label className="flex items-center gap-2.5 rounded-xl border border-brand-border bg-brand-cream/50 p-3 text-xs font-semibold text-brand-ink cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.hasTempOptions}
                  onChange={(e) => setForm((f) => ({ ...f, hasTempOptions: e.target.checked }))}
                  className="h-4 w-4 accent-brand-orange"
                />
                Tampilkan pilihan suhu Panas / Dingin untuk pelanggan
              </label>
            )}

            <DialogFooter>
              <Button
                type="button"
                variant="outlineMuted"
                onClick={() => setDialogOpen(false)}
                disabled={saving}
              >
                Batal
              </Button>
              <Button type="submit" disabled={saving}>
                {saving && <Loader2 className="h-4 w-4 animate-spin" />}
                {editingItem ? 'Simpan Perubahan' : 'Tambah Menu'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Konfirmasi Hapus Menu */}
      <AlertDialog open={Boolean(deleteTarget)} onOpenChange={(open) => !open && setDeleteTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Hapus Menu?</AlertDialogTitle>
            <AlertDialogDescription>
              Menu <strong>{deleteTarget?.name}</strong> akan dihapus dari katalog pelanggan. Riwayat
              transaksi sebelumnya tetap aman di database.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleting}>Batal</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleConfirmDelete}
              disabled={deleting}
              className="bg-red-600 hover:bg-red-700"
            >
              {deleting ? 'Menghapus...' : 'Ya, Hapus'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}

export default KelolaMenu
