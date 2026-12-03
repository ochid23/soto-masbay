import fs from 'node:fs'
import path from 'node:path'
import knex from 'knex'

export function createDb(config) {
  if (config.databaseUrl) {
    const normalized = config.databaseUrl.replace(/^postgres:\/\//, 'postgresql://')
    const needsSsl = /neon\.tech|render\.com|supabase\.co|supabase\.com|sslmode=require/i.test(normalized)
    return knex({
      client: 'pg',
      connection: needsSsl
        ? { connectionString: normalized, ssl: { rejectUnauthorized: false } }
        : normalized,
      pool: { min: 0, max: 10 },
    })
  }

  const filename = config.sqlitePath || ':memory:'
  if (filename !== ':memory:') {
    fs.mkdirSync(path.dirname(filename), { recursive: true })
  }

  return knex({
    client: 'better-sqlite3',
    connection: { filename },
    useNullAsDefault: true,
    pool: {
      afterCreate: (conn, done) => {
        conn.pragma('foreign_keys = ON')
        done()
      },
    },
  })
}
