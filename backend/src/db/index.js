import fs from 'node:fs'
import path from 'node:path'
import knex from 'knex'

export function createDb(config) {
  if (config.databaseUrl) {
    const normalized = config.databaseUrl.replace(/^postgres:\/\//, 'postgresql://')
    const needsSsl = /neon\.tech|render\.com|supabase\.co|supabase\.com|sslmode=require/i.test(normalized)
    let connectionString = normalized
    if (needsSsl) {
      // Hapus sslmode dari query string agar pg v8 tidak menimpa opsi rejectUnauthorized: false
      try {
        const u = new URL(normalized)
        u.searchParams.delete('sslmode')
        connectionString = u.toString()
      } catch {
        // biarkan apa adanya jika parsing gagal
      }
    }
    return knex({
      client: 'pg',
      connection: needsSsl
        ? { connectionString, ssl: { rejectUnauthorized: false } }
        : connectionString,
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
