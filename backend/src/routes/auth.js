import { Router } from 'express'
import Joi from 'joi'
import jwt from 'jsonwebtoken'
import rateLimit from 'express-rate-limit'
import { validateBody } from '../middleware/validate.js'
import { AppError } from '../utils/errors.js'

const loginSchema = Joi.object({
  username: Joi.string().trim().min(1).max(60).required().messages({
    'any.required': 'Username wajib diisi',
    'string.empty': 'Username wajib diisi',
  }),
  password: Joi.string().min(1).max(128).required().messages({
    'any.required': 'Password wajib diisi',
    'string.empty': 'Password wajib diisi',
  }),
})

export function createAuthRouter(config, requireAuth) {
  const router = Router()

  const loginLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: config.nodeEnv === 'test' ? 1000 : 25,
    standardHeaders: true,
    legacyHeaders: false,
    handler: (_req, res) => {
      res.status(429).json({
        error: 'TOO_MANY_REQUESTS',
        message: 'Terlalu banyak percobaan login. Coba lagi dalam beberapa menit.',
      })
    },
  })

  router.post('/login', loginLimiter, validateBody(loginSchema), (req, res, next) => {
    const { username, password } = req.body
    const account = config.staffAccounts.find(
      (a) => a.username === username && a.password === password,
    )
    if (!account) {
      return next(new AppError(401, 'UNAUTHORIZED', 'Username atau password salah'))
    }

    const token = jwt.sign(
      { username: account.username, role: account.role },
      config.jwtSecret,
      { expiresIn: config.jwtExpiresIn },
    )

    return res.json({
      data: {
        token,
        expiresIn: config.jwtExpiresIn,
        user: { username: account.username, role: account.role },
      },
    })
  })

  router.get('/me', requireAuth, (req, res) => {
    res.json({ data: req.user })
  })

  return router
}
