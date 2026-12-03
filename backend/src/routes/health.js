import { Router } from 'express'

export function createHealthRouter(db, config) {
  const router = Router()

  router.get('/health', async (_req, res) => {
    let dbStatus = 'ok'
    try {
      await db.raw('SELECT 1')
    } catch {
      dbStatus = 'error'
    }
    res.status(dbStatus === 'ok' ? 200 : 503).json({
      status: dbStatus === 'ok' ? 'ok' : 'degraded',
      database: dbStatus,
      paymentMode: config.paymentMode,
      aiConfigured: Boolean(config.aiServiceUrl),
    })
  })

  return router
}
