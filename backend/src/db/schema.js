// Skema database mengikuti docs/api-contract.md §10 dan data-science/data/data_dictionary.csv
// agar chatbot (Gen AI) dan dashboard Streamlit (Data Science) bisa membaca tabel orders & order_items langsung.

export async function initSchema(db) {
  const hasMenu = await db.schema.hasTable('menu_items')
  if (!hasMenu) {
    await db.schema.createTable('menu_items', (t) => {
      t.integer('id').primary()
      t.string('code', 16).notNullable().unique()
      t.string('name', 120).notNullable()
      t.string('category', 40).notNullable()
      t.string('variant', 40).notNullable().defaultTo('-')
      t.string('description', 255).notNullable().defaultTo('')
      t.integer('price').notNullable()
      t.boolean('is_available').notNullable().defaultTo(true)
      t.text('temperature_options').notNullable().defaultTo('[]')
    })
  }

  const hasOrders = await db.schema.hasTable('orders')
  if (!hasOrders) {
    await db.schema.createTable('orders', (t) => {
      t.string('order_id', 40).primary()
      t.string('order_datetime', 32).notNullable().index()
      t.integer('table_number').notNullable().defaultTo(0)
      t.string('payment_method', 32).notNullable()
      t.string('payment_status', 32).notNullable().index()
      t.integer('total_items').notNullable().defaultTo(0)
      t.integer('total_price').notNullable().defaultTo(0)
      t.integer('queue_length').notNullable().defaultTo(0)
      t.float('wait_time_minutes').nullable()
      t.string('order_status', 32).notNullable().index()
      t.string('data_source', 24).notNullable().defaultTo('app').index()
      t.integer('queue_number').notNullable().defaultTo(0)
      t.string('note', 255).nullable()
      t.string('paid_at', 32).nullable()
      t.string('completed_at', 32).nullable()
      t.string('updated_at', 32).nullable()
    })
  }

  const hasItems = await db.schema.hasTable('order_items')
  if (!hasItems) {
    await db.schema.createTable('order_items', (t) => {
      t.increments('id').primary()
      t.string('order_id', 40).notNullable().references('order_id').inTable('orders').onDelete('CASCADE').index()
      t.string('menu_id', 16).notNullable()
      t.string('menu_item', 120).notNullable()
      t.string('category', 40).notNullable()
      t.integer('quantity').notNullable()
      t.integer('unit_price').notNullable()
      t.integer('subtotal').notNullable()
      t.string('temperature', 20).nullable()
    })
  }

  const hasHistory = await db.schema.hasTable('order_status_history')
  if (!hasHistory) {
    await db.schema.createTable('order_status_history', (t) => {
      t.increments('id').primary()
      t.string('order_id', 40).notNullable().references('order_id').inTable('orders').onDelete('CASCADE').index()
      t.string('status', 32).notNullable()
      t.string('changed_at', 32).notNullable()
      t.string('changed_by', 40).notNullable().defaultTo('system')
    })
  }

  const hasPayments = await db.schema.hasTable('payments')
  if (!hasPayments) {
    await db.schema.createTable('payments', (t) => {
      t.increments('id').primary()
      t.string('order_id', 40).notNullable().references('order_id').inTable('orders').onDelete('CASCADE').index()
      t.integer('attempt').notNullable().defaultTo(1)
      t.string('provider', 24).notNullable()
      t.string('provider_order_id', 80).notNullable().unique()
      t.string('status', 24).notNullable()
      t.integer('amount').notNullable()
      t.text('qr_string').nullable()
      t.text('qr_url').nullable()
      t.string('expires_at', 32).notNullable()
      t.string('paid_at', 32).nullable()
      t.text('raw_response').nullable()
    })
  }

  const hasAiLogs = await db.schema.hasTable('ai_logs')
  if (!hasAiLogs) {
    await db.schema.createTable('ai_logs', (t) => {
      t.increments('id').primary()
      t.string('type', 24).notNullable().index()
      t.text('input').notNullable()
      t.text('output').notNullable()
      t.string('status', 32).notNullable()
      t.integer('duration_ms').notNullable().defaultTo(0)
      t.string('created_at', 32).notNullable().index()
      t.string('username', 40).notNullable().defaultTo('owner')
    })
  }
}
