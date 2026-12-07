import 'dotenv/config'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const BACKEND_ROOT = path.resolve(__dirname, '..')

function ensureHttpUrl(raw) {
  const val = (raw || '').trim().replace(/\/$/, '')
  if (!val) return ''
  return /^https?:\/\//i.test(val) ? val : `https://${val}`
}

export function loadConfig(overrides = {}) {
  const env = { ...process.env, ...overrides }
  const corsRaw = (env.CORS_ORIGINS || 'http://localhost:5173').trim()
  const corsOrigins =
    corsRaw === '*'
      ? '*'
      : corsRaw
          .split(',')
          .map((s) => ensureHttpUrl(s))
          .filter(Boolean)

  const midtransServerKey = (env.MIDTRANS_SERVER_KEY || '').trim()

  const defaultSqlite = env.VERCEL
    ? '/tmp/masbay.sqlite'
    : path.join(BACKEND_ROOT, 'data', 'masbay.sqlite')

  return {
    port: Number(env.PORT || 3000),
    nodeEnv: env.NODE_ENV || 'development',
    databaseUrl: (env.DATABASE_URL || '').trim(),
    sqlitePath: env.SQLITE_PATH || defaultSqlite,
    corsOrigins,
    jwtSecret: env.JWT_SECRET || 'dev-secret-soto-masbay-ubah-di-produksi',
    jwtExpiresIn: env.JWT_EXPIRES_IN || '12h',
    staffAccounts: [
      {
        username: (env.OWNER_USERNAME || 'owner').trim(),
        password: env.OWNER_PASSWORD || 'masbay-owner-dev',
        role: 'owner',
      },
      {
        username: (env.KASIR_USERNAME || 'kasir').trim(),
        password: env.KASIR_PASSWORD || 'masbay-kasir-dev',
        role: 'kasir',
      },
    ],
    midtransServerKey,
    midtransIsProduction: String(env.MIDTRANS_IS_PRODUCTION || 'false').toLowerCase() === 'true',
    paymentMode: midtransServerKey ? 'midtrans' : 'simulasi',
    aiServiceUrl: ensureHttpUrl(env.AI_SERVICE_URL),
    aiServiceKey: (env.AI_SERVICE_KEY || env.INTERNAL_API_KEY || '').trim(),
    aiTimeoutMs: Number(env.AI_TIMEOUT_MS || 30000),
  }
}
