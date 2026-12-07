import { loadConfig } from '../src/config.js'
import { createDb } from '../src/db/index.js'
import { initSchema } from '../src/db/schema.js'
import { seedMenu } from '../src/db/seedMenu.js'
import { createApp } from '../src/app.js'

let cachedApp = null

async function getApp() {
  if (cachedApp) return cachedApp
  const config = loadConfig()
  const db = createDb(config)
  await initSchema(db)
  await seedMenu(db)
  cachedApp = createApp({ db, config })
  return cachedApp
}

export default async function handler(req, res) {
  try {
    const app = await getApp()
    return await new Promise((resolve, reject) => {
      res.on('finish', resolve)
      res.on('close', resolve)
      app(req, res, (err) => {
        if (err) reject(err)
        else resolve()
      })
    })
  } catch (err) {
    console.error('[VERCEL_BACKEND_INIT_ERROR]', err)
    if (!res.headersSent) {
      res.status(500).json({
        error: 'SERVER_INIT_ERROR',
        message: err?.message || 'Gagal menginisialisasi server back-end.',
      })
    }
  }
}
