// Utilitas waktu zona WIB (UTC+7) konsisten dengan data Data Science (YYYY-MM-DD HH:mm:ss)
const WIB_OFFSET_MS = 7 * 60 * 60 * 1000

function pad(n) {
  return String(n).padStart(2, '0')
}

export function getWibParts(date = new Date()) {
  const shifted = new Date(date.getTime() + WIB_OFFSET_MS)
  return {
    year: shifted.getUTCFullYear(),
    month: pad(shifted.getUTCMonth() + 1),
    day: pad(shifted.getUTCDate()),
    hour: pad(shifted.getUTCHours()),
    minute: pad(shifted.getUTCMinutes()),
    second: pad(shifted.getUTCSeconds()),
  }
}

export function formatSqlWib(date = new Date()) {
  const p = getWibParts(date)
  return `${p.year}-${p.month}-${p.day} ${p.hour}:${p.minute}:${p.second}`
}

export function formatIsoWib(date = new Date()) {
  const p = getWibParts(date)
  return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}:${p.second}+07:00`
}

export function todayWib(date = new Date()) {
  const p = getWibParts(date)
  return `${p.year}-${p.month}-${p.day}`
}

export function compactDateWib(date = new Date()) {
  const p = getWibParts(date)
  return `${p.year}${p.month}${p.day}`
}

// Konversi nilai datetime dari DB (string "YYYY-MM-DD HH:mm:ss" atau objek Date) ke ISO WIB
export function dbTimeToIsoWib(val) {
  if (!val) return null
  if (val instanceof Date) {
    return formatIsoWib(val)
  }
  const s = String(val).trim()
  if (/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}/.test(s)) {
    return s.slice(0, 19).replace(' ', 'T') + '+07:00'
  }
  if (/^\d{4}-\d{2}-\d{2}T/.test(s)) {
    return s.includes('+') || s.endsWith('Z') ? s : s + '+07:00'
  }
  const parsed = new Date(s)
  return Number.isNaN(parsed.getTime()) ? s : formatIsoWib(parsed)
}

export function sqlWibToDate(val) {
  if (!val) return null
  if (val instanceof Date) return val
  const iso = dbTimeToIsoWib(val)
  const d = new Date(iso)
  return Number.isNaN(d.getTime()) ? null : d
}

export function addMinutes(date, minutes) {
  return new Date(date.getTime() + minutes * 60 * 1000)
}

export function diffMinutes(startVal, endVal) {
  const a = sqlWibToDate(startVal)
  const b = sqlWibToDate(endVal)
  if (!a || !b) return null
  const diff = (b.getTime() - a.getTime()) / 60000
  return Math.max(0.1, Math.round(diff * 10) / 10)
}
