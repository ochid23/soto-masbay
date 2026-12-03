import {
  ORDER_STATUS_DB_TO_API,
  PAYMENT_METHOD_DB_TO_API,
  PAYMENT_STATUS_DB_TO_API,
} from '../utils/status.js'
import { dbTimeToIsoWib } from '../utils/time.js'

export function serializeMenu(row) {
  let temperatureOptions = []
  try {
    temperatureOptions = JSON.parse(row.temperature_options || '[]')
  } catch {
    temperatureOptions = []
  }
  return {
    id: Number(row.id),
    code: row.code,
    category: row.category,
    variant: row.variant || '-',
    name: row.name,
    description: row.description || '',
    price: Number(row.price),
    isAvailable: Boolean(row.is_available),
    temperatureOptions,
  }
}

export function serializeOrder(orderRow, itemRows = [], historyRows = [], menuCodeToId = {}) {
  return {
    orderId: orderRow.order_id,
    queueNumber: Number(orderRow.queue_number || 0),
    tableNumber: Number(orderRow.table_number || 0),
    status: ORDER_STATUS_DB_TO_API[orderRow.order_status] || 'menunggu_bayar',
    paymentMethod: PAYMENT_METHOD_DB_TO_API[orderRow.payment_method] || 'qris',
    paymentStatus: PAYMENT_STATUS_DB_TO_API[orderRow.payment_status] || 'belum_bayar',
    totalItems: Number(orderRow.total_items || 0),
    totalPrice: Number(orderRow.total_price || 0),
    note: orderRow.note || null,
    items: itemRows.map((it) => ({
      menuId: menuCodeToId[it.menu_id] ?? Number(String(it.menu_id).replace(/\D/g, '') || 0),
      code: it.menu_id,
      name: it.menu_item,
      category: it.category,
      temperature: it.temperature || null,
      quantity: Number(it.quantity),
      price: Number(it.unit_price),
      subtotal: Number(it.subtotal),
    })),
    statusHistory: historyRows.map((h) => ({
      status: ORDER_STATUS_DB_TO_API[h.status] || h.status,
      at: dbTimeToIsoWib(h.changed_at),
    })),
    createdAt: dbTimeToIsoWib(orderRow.order_datetime),
    paidAt: dbTimeToIsoWib(orderRow.paid_at),
    waitTimeMinutes: orderRow.wait_time_minutes == null ? null : Number(orderRow.wait_time_minutes),
    dataSource: orderRow.data_source || 'app',
  }
}
