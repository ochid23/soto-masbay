import jwt from 'jsonwebtoken'
import { AppError } from '../utils/errors.js'

export function createRequireAuth(config) {
  return (req, _res, next) => {
    const header = req.headers.authorization || ''
    if (!header.startsWith('Bearer ')) {
      return next(new AppError(401, 'UNAUTHORIZED', 'Silakan login terlebih dahulu'))
    }
    const token = header.slice(7).trim()
    try {
      const payload = jwt.verify(token, config.jwtSecret)
      req.user = { username: payload.username, role: payload.role }
      return next()
    } catch {
      return next(new AppError(401, 'UNAUTHORIZED', 'Sesi login tidak valid atau telah berakhir'))
    }
  }
}

export function requireRole(...roles) {
  return (req, _res, next) => {
    if (!req.user || !roles.includes(req.user.role)) {
      return next(
        new AppError(403, 'FORBIDDEN', 'Fitur ini hanya dapat diakses oleh akun Owner.'),
      )
    }
    return next()
  }
}
