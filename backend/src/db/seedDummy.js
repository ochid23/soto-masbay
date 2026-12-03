// Memuat data transaksi dummy buatan tim Data Science ke tabel orders & order_items
// Semua baris diberi label data_source = 'dummy' (aturan Capstone Playbook).
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { parse } from 'csv-parse/sync'
import { loadConfig } from '../config.js'
import { createDb } from './index.js'
import { initSchema } from './schema.js'
import { seedMenu } from './seedMenu.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const DS_DATA = path.resolve(__dirname, '../../../data-science/data')

const config = loadConfig()
const db = createDb(config)

function chunked(arr, size) {
  const out = []
  for (let i = 0; i < arr.length; i += size) out.push(arr.slice(i, i + size))
  return out
}

try {
  await initSchema(db)
  await seedMenu(db)

  const existingDummy = await db('orders').where({ data_source: 'dummy' }).count('* as cnt').first()
  if (Number(existingDummy?.cnt || 0) > 0 && !process.argv.includes('--force')) {
    console.log(`Data dummy sudah ada (${existingDummy.cnt} pesanan). Gunakan --force untuk memuat ulang.`)
    process.exit(0)
  }

  const ordersCsv = fs.readFileSync(path.join(DS_DATA, 'orders_clean.csv'), 'utf8')
  const itemsCsv = fs.readFileSync(path.join(DS_DATA, 'order_items_clean.csv'), 'utf8')

  const ordersRaw = parse(ordersCsv, { columns: true, skip_empty_lines: true })
  const itemsRaw = parse(itemsCsv, { columns: true, skip_empty_lines: true })

  // Hapus data dummy lama jika --force
  await db('orders').where({ data_source: 'dummy' }).del()

  const orderRows = ordersRaw.map((r) => ({
    order_id: r.order_id,
    order_datetime: r.order_datetime,
    table_number: Number(r.table_number || 0),
    payment_method: r.payment_method || 'Tidak Diketahui',
    payment_status: r.payment_status || 'Berhasil',
    total_items: Math.round(Number(r.total_items || 0)),
    total_price: Math.round(Number(r.total_price || 0)),
    queue_length: Math.round(Number(r.queue_length || 0)),
    wait_time_minutes: r.wait_time_minutes === '' || r.wait_time_minutes == null ? null : Number(r.wait_time_minutes),
    order_status: r.order_status || 'Selesai',
    data_source: 'dummy',
    queue_number: Number(r.order_id.split('-').pop() || 0),
    note: null,
    paid_at: r.payment_status === 'Berhasil' ? r.order_datetime : null,
    completed_at: r.order_status === 'Selesai' ? r.order_datetime : null,
    updated_at: r.order_datetime,
  }))

  const itemRows = itemsRaw.map((r) => ({
    order_id: r.order_id,
    menu_id: r.menu_id,
    menu_item: r.menu_item,
    category: r.category,
    quantity: Math.round(Number(r.quantity || 1)),
    unit_price: Math.round(Number(r.unit_price || 0)),
    subtotal: Math.round(Number(r.subtotal || 0)),
    temperature: null,
  }))

  await db.transaction(async (trx) => {
    for (const batch of chunked(orderRows, 250)) {
      await trx('orders').insert(batch)
    }
    for (const batch of chunked(itemRows, 500)) {
      await trx('order_items').insert(batch)
    }
  })

  console.log(`Seed data dummy selesai: ${orderRows.length} orders, ${itemRows.length} order_items.`)
} finally {
  await db.destroy()
}
