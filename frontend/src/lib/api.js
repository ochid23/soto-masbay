import axios from 'axios'

const TOKEN_KEY = 'sotomasbay_token'
const USER_KEY = 'sotomasbay_user'

function normalizeBaseUrl(raw, fallback) {
  const val = (raw || fallback).trim().replace(/\/$/, '')
  if (/^https?:\/\//i.test(val)) return val
  return `https://${val}`
}

export const API_BASE_URL =
  normalizeBaseUrl(import.meta.env.VITE_API_URL, 'http://localhost:3000') + '/api/v1'

export const CHATBOT_TIMEOUT = 60000

export function getAuthToken() {
  try {
    return localStorage.getItem(TOKEN_KEY)
  } catch {
    return null
  }
}

export function getStoredUser() {
  try {
    const raw = localStorage.getItem(USER_KEY)
    return raw ? JSON.parse(raw) : null
  } catch {
    return null
  }
}

export function setAuthSession(token, user) {
  try {
    if (token) localStorage.setItem(TOKEN_KEY, token)
    if (user) localStorage.setItem(USER_KEY, JSON.stringify(user))
  } catch {
    // ignore storage quota errors
  }
}

export function clearAuthSession() {
  try {
    localStorage.removeItem(TOKEN_KEY)
    localStorage.removeItem(USER_KEY)
  } catch {
    // ignore
  }
}

export const api = axios.create({
  baseURL: API_BASE_URL,
  timeout: 15000,
  headers: {
    'Content-Type': 'application/json',
  },
})

api.interceptors.request.use((config) => {
  const token = getAuthToken()
  if (token) {
    config.headers.Authorization = `Bearer ${token}`
  }
  return config
})

api.interceptors.response.use(
  (response) => response,
  (error) => {
    const status = error?.response?.status
    const isAdminPath =
      typeof window !== 'undefined' &&
      window.location.pathname.startsWith('/admin') &&
      window.location.pathname !== '/admin/login'

    if (status === 401 && isAdminPath) {
      clearAuthSession()
      window.dispatchEvent(new CustomEvent('sotomasbay:unauthorized'))
      window.location.replace('/admin/login')
    }
    return Promise.reject(error)
  },
)

export function getErrorMessage(err) {
  if (!err) return 'Terjadi kesalahan. Silakan coba lagi.'

  const data = err.response?.data
  if (data) {
    if (typeof data.message === 'string' && data.message.trim()) {
      return data.message.trim()
    }
    if (typeof data.error?.message === 'string' && data.error.message.trim()) {
      return data.error.message.trim()
    }
  }

  if (err.code === 'ECONNABORTED' || String(err.message || '').toLowerCase().includes('timeout')) {
    return 'Waktu permintaan habis. Server sedang sibuk atau lambat merespons, silakan coba lagi.'
  }

  if (!err.response) {
    return 'Tidak dapat terhubung ke server. Periksa koneksi internet lalu coba lagi.'
  }

  if (err.response.status >= 500) {
    return 'Terjadi gangguan pada server. Silakan coba beberapa saat lagi.'
  }

  return 'Permintaan tidak dapat diproses. Silakan coba lagi.'
}

export function getErrorDetails(err) {
  const details = err?.response?.data?.details
  return Array.isArray(details) ? details.filter(Boolean) : []
}

export default api
