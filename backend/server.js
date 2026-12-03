import { loadConfig } from './src/config.js'
import { createDb } from './src/db/index.js'
import { initSchema } from './src/db/schema.js'
import { seedMenu } from './src/db/seedMenu.js'
import { createApp } from './src/app.js'

const config = loadConfig()
const db = createDb(config)

await initSchema(db)
await seedMenu(db)

const app = createApp({ db, config })

const server = app.listen(config.port, () => {
  console.log(
    `[Soto MasBay API] Berjalan di http://localhost:${config.port} (db=${config.databaseUrl ? 'postgresql' : 'sqlite'}, payment=${config.paymentMode})`,
  )
})

async function shutdown() {
  server.close(async () => {
    await db.destroy()
    process.exit(0)
  })
}

process.on('SIGINT', shutdown)
process.on('SIGTERM', shutdown)
