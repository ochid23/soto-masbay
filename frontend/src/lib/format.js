export function formatRupiah(value) {
  const num = Number(value) || 0
  return `Rp${Math.round(num).toLocaleString('id-ID')}`
}

export function formatTimeWIB(isoString) {
  if (!isoString) return '-'
  const date = new Date(isoString)
  if (Number.isNaN(date.getTime())) return '-'
  return new Intl.DateTimeFormat('id-ID', {
    timeZone: 'Asia/Jakarta',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(date)
}

export function formatDateTimeWIB(isoString) {
  if (!isoString) return '-'
  const date = new Date(isoString)
  if (Number.isNaN(date.getTime())) return '-'
  return new Intl.DateTimeFormat('id-ID', {
    timeZone: 'Asia/Jakarta',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(date)
}

function formatYMDWIB(date) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Jakarta',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date)
  const map = Object.fromEntries(parts.map((p) => [p.type, p.value]))
  return `${map.year}-${map.month}-${map.day}`
}

export function getTodayWIB() {
  return formatYMDWIB(new Date())
}

export function getDateOffsetWIB(days) {
  const d = new Date()
  d.setDate(d.getDate() + days)
  return formatYMDWIB(d)
}

export function getStartOfMonthWIB() {
  const today = getTodayWIB()
  return `${today.slice(0, 8)}01`
}

export function formatTemperature(temp) {
  if (!temp) return null
  const lower = String(temp).toLowerCase()
  if (lower === 'panas') return 'Panas'
  if (lower === 'dingin') return 'Dingin'
  return temp
}

export function formatCountdown(seconds) {
  const safe = Math.max(0, Math.floor(seconds))
  const m = Math.floor(safe / 60)
  const s = safe % 60
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
}
