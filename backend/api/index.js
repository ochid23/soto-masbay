import { loadConfig } from '../src/config.js'
import { createDb } from '../src/db/index.js'
import { initSchema } from '../src/db/schema.js'
import { seedMenu } from '../src/db/seedMenu.js'
import { createApp } from '../src/app.js'

let cachedApp = null
let initPromise = null

async function getApp() {
  if (cachedApp) return cachedApp
  if (!initPromise) {
    initPromise = (async () => {
      const config = loadConfig()
      const db = createDb(config)
      await initSchema(db)
      await seedMenu(db)
      cachedApp = createApp({ db, config })
      return cachedApp
    })()
  }
  return initPromise
}

export default async function handler(req, res) {
  const app = await getApp()
  return app(req, res)
}
