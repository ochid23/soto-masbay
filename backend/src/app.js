import express from 'express'
import cors from 'cors'
import helmet from 'helmet'
import { createRequireAuth } from './middleware/auth.js'
import { createMidtransService } from './services/midtrans.js'
import { createAiClient } from './services/aiClient.js'
import { createHealthRouter } from './routes/health.js'
import { createAuthRouter } from './routes/auth.js'
import { createMenuRouter } from './routes/menu.js'
import { createOrdersRouter } from './routes/orders.js'
import { createPaymentsRouter } from './routes/payments.js'
import { createReportsRouter } from './routes/reports.js'
import { createAiRouter } from './routes/ai.js'
import { errorHandler, notFoundHandler } from './utils/errors.js'

export function createApp({ db, config, aiClient: customAiClient, midtrans: customMidtrans }) {
  const app = express()
  app.set('trust proxy', 1)

  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: 'cross-origin' },
    }),
  )
  app.use(
    cors({
      origin: config.corsOrigins,
      methods: ['GET', 'POST', 'PATCH', 'DELETE', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'Authorization'],
    }),
  )
  app.use(express.json({ limit: '1mb' }))

  const requireAuth = createRequireAuth(config)
  const midtrans = customMidtrans || createMidtransService(config)
  const aiClient = customAiClient || createAiClient(config, db)

  app.use('/', createHealthRouter(db, config))
  app.use('/api/v1/auth', createAuthRouter(config, requireAuth))
  app.use('/api/v1/menu', createMenuRouter(db, requireAuth))
  app.use('/api/v1/orders', createOrdersRouter(db, requireAuth))
  app.use('/api/v1/payments', createPaymentsRouter(db, midtrans))
  app.use('/api/v1/reports', createReportsRouter(db, requireAuth))
  app.use('/api/v1/ai', createAiRouter(db, aiClient, requireAuth))

  app.use(notFoundHandler)
  app.use(errorHandler)

  return app
}
