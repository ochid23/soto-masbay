import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import api, {
  clearAuthSession,
  getAuthToken,
  getStoredUser,
  setAuthSession,
} from '../lib/api'

const AuthContext = createContext(null)

export function AuthProvider({ children }) {
  const [token, setToken] = useState(() => getAuthToken())
  const [user, setUser] = useState(() => getStoredUser())
  const [checking, setChecking] = useState(() => Boolean(getAuthToken()))

  useEffect(() => {
    let active = true

    async function validateToken() {
      const currentToken = getAuthToken()
      if (!currentToken) {
        if (active) setChecking(false)
        return
      }
      try {
        const res = await api.get('/auth/me')
        if (!active) return
        const freshUser = res.data?.data || null
        setUser(freshUser)
        setToken(currentToken)
        setAuthSession(currentToken, freshUser)
      } catch {
        if (!active) return
        clearAuthSession()
        setToken(null)
        setUser(null)
      } finally {
        if (active) setChecking(false)
      }
    }

    validateToken()

    function handleUnauthorized() {
      setToken(null)
      setUser(null)
      setChecking(false)
    }

    window.addEventListener('sotomasbay:unauthorized', handleUnauthorized)
    return () => {
      active = false
      window.removeEventListener('sotomasbay:unauthorized', handleUnauthorized)
    }
  }, [])

  const login = useCallback(async (username, password) => {
    const res = await api.post('/auth/login', { username, password })
    const payload = res.data?.data
    if (!payload?.token) {
      throw new Error('Respons login tidak valid.')
    }
    setAuthSession(payload.token, payload.user)
    setToken(payload.token)
    setUser(payload.user)
    return payload.user
  }, [])

  const logout = useCallback(() => {
    clearAuthSession()
    setToken(null)
    setUser(null)
  }, [])

  const value = useMemo(
    () => ({
      token,
      user,
      checking,
      isAuthenticated: Boolean(token && user),
      login,
      logout,
    }),
    [token, user, checking, login, logout],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

// eslint-disable-next-line react-refresh/only-export-components
export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth harus digunakan di dalam AuthProvider')
  return ctx
}
