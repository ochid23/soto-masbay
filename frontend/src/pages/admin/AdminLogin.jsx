import { useState } from 'react'
import { Link, Navigate, useNavigate } from 'react-router-dom'
import { Eye, EyeOff, Loader2, Lock, ArrowLeft, AlertCircle } from 'lucide-react'
import { toast } from 'sonner'
import { useAuth } from '../../context/AuthContext'
import { getErrorMessage } from '../../lib/api'
import { Button } from '../../components/ui/Button'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '../../components/ui/Card'
import { Input } from '../../components/ui/Input'

function AdminLogin() {
  const { isAuthenticated, checking, login } = useAuth()
  const navigate = useNavigate()

  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [errorMsg, setErrorMsg] = useState('')

  if (!checking && isAuthenticated) {
    return <Navigate to="/admin" replace />
  }

  async function handleSubmit(e) {
    e.preventDefault()
    if (!username.trim() || !password) {
      setErrorMsg('Username dan password wajib diisi.')
      return
    }

    setSubmitting(true)
    setErrorMsg('')
    try {
      const user = await login(username.trim(), password)
      toast.success(`Selamat datang, ${user?.username || 'Staf'}!`)
      navigate('/admin', { replace: true })
    } catch (err) {
      const msg = getErrorMessage(err)
      setErrorMsg(msg)
      toast.error(msg)
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="flex min-h-dvh flex-col items-center justify-center bg-brand-cream px-4 py-8">
      <div className="w-full max-w-sm space-y-5">
        <div className="flex flex-col items-center text-center">
          <div className="warung-frame mb-3 flex h-20 w-20 flex-col items-center justify-center rounded-full bg-brand-orange text-center shadow-sm">
            <span className="text-[9px] font-extrabold text-brand-green">WARUNG</span>
            <strong className="text-sm font-black leading-none text-brand-yellow">
              SOTO
              <br />
              MASBAY
            </strong>
          </div>
          <h1 className="text-xl font-extrabold text-brand-ink">Masuk Panel Staf</h1>
          <p className="mt-1 text-xs text-brand-muted">
            Khusus kasir dan pemilik Warung Soto MasBay
          </p>
        </div>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Lock className="h-4 w-4 text-brand-orange" />
              Login Staf
            </CardTitle>
            <CardDescription>
              Masukkan akun staf untuk mengelola antrean, menu, rekap, dan fitur analisis.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="space-y-1.5">
                <label htmlFor="username" className="block text-xs font-bold text-brand-ink">
                  Username
                </label>
                <Input
                  id="username"
                  autoComplete="username"
                  placeholder="Contoh: owner atau kasir"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  disabled={submitting}
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="password" className="block text-xs font-bold text-brand-ink">
                  Password
                </label>
                <div className="relative">
                  <Input
                    id="password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    placeholder="Masukkan password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    disabled={submitting}
                    className="pr-10"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-md p-1 text-brand-muted hover:text-brand-ink cursor-pointer"
                    aria-label={showPassword ? 'Sembunyikan password' : 'Tampilkan password'}
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              {errorMsg && (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-700"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{errorMsg}</span>
                </div>
              )}

              <Button type="submit" className="w-full" disabled={submitting}>
                {submitting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Memproses...
                  </>
                ) : (
                  'Masuk'
                )}
              </Button>
            </form>
          </CardContent>
        </Card>

        <div className="text-center">
          <Link
            to="/menu"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-brand-muted hover:text-brand-orange"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Kembali ke halaman pelanggan
          </Link>
        </div>
      </div>
    </div>
  )
}

export default AdminLogin
