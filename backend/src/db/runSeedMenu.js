import { loadConfig } from '../config.js'
import { createDb } from './index.js'
import { initSchema } from './schema.js'
import { seedMenu } from './seedMenu.js'

const config = loadConfig()
const db = createDb(config)

try {
  await initSchema(db)
  await seedMenu(db)
  console.log('Seed menu selesai (14 item).')
} finally {
  await db.destroy()
}
