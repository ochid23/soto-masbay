import { Router } from 'express'
import Joi from 'joi'
import { validateBody, validateQuery } from '../middleware/validate.js'
import { AppError } from '../utils/errors.js'
import {
  NEXT_ORDER_STATUS,
  ORDER_STATUS_API_TO_DB,
  ORDER_STATUS_DB_TO_API,
  PAYMENT_METHOD_API_TO_DB,
} from '../utils/status.js'
import { compactDateWib, diffMinutes, formatSqlWib, todayWib } from '../utils/time.js'
import { serializeOrder } from '../services/orderSerializer.js'

const createOrderSchema = Joi.object({
  tableNumber: Joi.number().integer().min(1).max(50).required().messages({
    'any.required': 'Nomor meja wajib diisi',
    'number.base': 'Nomor meja harus berupa angka',
    'number.min': 'Nomor meja minimal 1',
    'number.max': 'Nomor meja maksimal 50',
  }),
  paymentMethod: Joi.string().valid('qris', 'tunai').required().messages({
    'any.required': 'Metode pembayaran wajib dipilih',
    'any.only': 'Metode pembayaran harus qris atau tunai',
  }),
  note: Joi.string().trim().max(200).allow('', null).optional().messages({
    'string.max': 'Catatan maksimal 200 karakter',
  }),
  items: Joi.array()
    .min(1)
    .max(30)
    .items(
      Joi.object({
        menuId: Joi.number().integer().min(1).required().messages({
          'any.required': 'menuId wajib diisi',
          'number.base': 'menuId harus berupa angka',
        }),
        quantity: Joi.number().integer().min(1).max(50).required().messages({
          'any.required': 'Jumlah item wajib diisi',
          'number.base': 'Jumlah item harus berupa angka',
          'number.min': 'Jumlah item minimal 1',
          'number.max': 'Jumlah item maksimal 50 per menu',
        }),
        temperature: Joi.string().valid('panas', 'dingin').allow('', null).optional().messages({
          'any.only': 'Pilihan suhu harus panas atau dingin',
        }),
      }),
    )
    .required()
    .messages({
      'any.required': 'Keranjang tidak boleh kosong',
      'array.min': 'Keranjang tidak boleh kosong',
      'array.max': 'Maksimal 30 jenis item per pesanan',
    }),
})

const listOrdersQuerySchema = Joi.object({
  view: Joi.string().valid('antrean', 'menunggu-tunai', 'semua').default('antrean'),
  status: Joi.string().valid('diterima', 'diproses', 'selesai').optional(),
  date: Joi.string().pattern(/^\d{4}-\d{2}-\d{2}$/).optional().messages({
    'string.pattern.base': 'Format tanggal harus YYYY-MM-DD',
  }),
  limit: Joi.number().integer().min(1).max(200).default(100),
})

const patchStatusSchema = Joi.object({
  status: Joi.string().valid('diterima', 'diproses', 'selesai').required().messages({
    'any.required': 'Status tujuan wajib diisi',
    'any.only': 'Status harus diterima, diproses, atau selesai',
  }),
})

async function buildMenuCodeMap(db) {
  const rows = await db('menu_items').select('id', 'code')
  const map = {}
  for (const r of rows) map[r.code] = Number(r.id)
  return map
}

async function fetchFullOrder(db, orderId) {
  const order = await db('orders').where({ order_id: orderId }).first()
  if (!order) return null
  const [items, history, menuMap] = await Promise.all([
    db('order_items').where({ order_id: orderId }).orderBy('id', 'asc'),
    db('order_status_history').where({ order_id: orderId }).orderBy('id', 'asc'),
    buildMenuCodeMap(db),
  ])
  return serializeOrder(order, items, history, menuMap)
}

export function createOrdersRouter(db, requireAuth) {
  const router = Router()

  // POST /api/v1/orders (publik)
  router.post('/', validateBody(createOrderSchema), async (req, res, next) => {
    try {
      const { tableNumber, paymentMethod, note, items } = req.body
      const menuIds = [...new Set(items.map((i) => i.menuId))]
      const menuRows = await db('menu_items').whereIn('id', menuIds)
      const menuById = new Map(menuRows.map((m) => [Number(m.id), m]))

      const preparedItems = []
      let totalItems = 0
      let totalPrice = 0

      for (const reqItem of items) {
        const menu = menuById.get(reqItem.menuId)
        if (!menu) {
          return next(new AppError(400, 'VALIDATION_ERROR', `Menu dengan ID ${reqItem.menuId} tidak ditemukan`))
        }
        if (!menu.is_available) {
          return next(new AppError(400, 'VALIDATION_ERROR', `Menu ${menu.name} sedang habis`))
        }

        let tempOptions = []
        try {
          tempOptions = JSON.parse(menu.temperature_options || '[]')
        } catch {
          tempOptions = []
        }

        const temp = reqItem.temperature || null
        if (temp && tempOptions.length === 0) {
          return next(new AppError(400, 'VALIDATION_ERROR', `Menu ${menu.name} tidak memiliki pilihan suhu`))
        }
        if (temp && !tempOptions.includes(temp)) {
          return next(new AppError(400, 'VALIDATION_ERROR', `Pilihan suhu untuk ${menu.name} tidak valid`))
        }

        const subtotal = Number(menu.price) * reqItem.quantity
        totalItems += reqItem.quantity
        totalPrice += subtotal
        preparedItems.push({
          menu_id: menu.code,
          menu_item: menu.name,
          category: menu.category,
          quantity: reqItem.quantity,
          unit_price: Number(menu.price),
          subtotal,
          temperature: temp || (tempOptions.length > 0 ? 'dingin' : null),
        })
      }

      const now = new Date()
      const nowSql = formatSqlWib(now)
      const dateCompact = compactDateWib(now)
      const prefix = `ORD-${dateCompact}-`

      const createdOrderId = await db.transaction(async (trx) => {
        const lastToday = await trx('orders')
          .where('order_id', 'like', `${prefix}%`)
          .max('queue_number as maxQ')
          .first()
        const queueNumber = Number(lastToday?.maxQ || 0) + 1
        const orderId = `${prefix}${String(queueNumber).padStart(5, '0')}`

        const activeQueue = await trx('orders')
          .whereIn('order_status', ['Diterima', 'Diproses'])
          .where({ payment_status: 'Berhasil' })
          .count('* as cnt')
          .first()

        await trx('orders').insert({
          order_id: orderId,
          order_datetime: nowSql,
          table_number: tableNumber,
          payment_method: PAYMENT_METHOD_API_TO_DB[paymentMethod],
          payment_status: 'Menunggu',
          total_items: totalItems,
          total_price: totalPrice,
          queue_length: Number(activeQueue?.cnt || 0),
          wait_time_minutes: null,
          order_status: ORDER_STATUS_API_TO_DB.menunggu_bayar,
          data_source: 'app',
          queue_number: queueNumber,
          note: note ? note.trim() : null,
          paid_at: null,
          completed_at: null,
          updated_at: nowSql,
        })

        await trx('order_items').insert(
          preparedItems.map((it) => ({ ...it, order_id: orderId })),
        )

        await trx('order_status_history').insert({
          order_id: orderId,
          status: 'menunggu_bayar',
          changed_at: nowSql,
          changed_by: 'pelanggan',
        })

        return orderId
      })

      const orderData = await fetchFullOrder(db, createdOrderId)
      return res.status(201).json({ data: orderData })
    } catch (err) {
      return next(err)
    }
  })

  // GET /api/v1/orders/:orderId (publik)
  router.get('/:orderId', async (req, res, next) => {
    try {
      const orderData = await fetchFullOrder(db, req.params.orderId)
      if (!orderData) {
        return next(new AppError(404, 'NOT_FOUND', 'Pesanan tidak ditemukan'))
      }
      return res.json({ data: orderData })
    } catch (err) {
      return next(err)
    }
  })

  // GET /api/v1/orders (staf)
  router.get('/', requireAuth, validateQuery(listOrdersQuerySchema), async (req, res, next) => {
    try {
      const { view, status, limit } = req.validatedQuery
      const dateStr = req.validatedQuery.date || todayWib()

      let query = db('orders')
        .where('order_datetime', '>=', `${dateStr} 00:00:00`)
        .where('order_datetime', '<=', `${dateStr} 23:59:59`)

      if (view === 'antrean') {
        query = query.where({ payment_status: 'Berhasil' })
        if (status) {
          query = query.where({ order_status: ORDER_STATUS_API_TO_DB[status] })
        }
      } else if (view === 'menunggu-tunai') {
        query = query.where({ payment_method: 'Tunai', payment_status: 'Menunggu' })
      } else if (status) {
        query = query.where({ order_status: ORDER_STATUS_API_TO_DB[status] })
      }

      const orders = await query.orderBy('order_datetime', 'desc').limit(limit)
      const orderIds = orders.map((o) => o.order_id)

      if (orderIds.length === 0) {
        return res.json({ data: [], meta: { date: dateStr, count: 0 } })
      }

      const [allItems, allHistory, menuMap] = await Promise.all([
        db('order_items').whereIn('order_id', orderIds).orderBy('id', 'asc'),
        db('order_status_history').whereIn('order_id', orderIds).orderBy('id', 'asc'),
        buildMenuCodeMap(db),
      ])

      const itemsByOrder = new Map()
      for (const it of allItems) {
        if (!itemsByOrder.has(it.order_id)) itemsByOrder.set(it.order_id, [])
        itemsByOrder.get(it.order_id).push(it)
      }

      const histByOrder = new Map()
      for (const h of allHistory) {
        if (!histByOrder.has(h.order_id)) histByOrder.set(h.order_id, [])
        histByOrder.get(h.order_id).push(h)
      }

      const data = orders.map((o) =>
        serializeOrder(o, itemsByOrder.get(o.order_id) || [], histByOrder.get(o.order_id) || [], menuMap),
      )

      return res.json({ data, meta: { date: dateStr, count: data.length } })
    } catch (err) {
      return next(err)
    }
  })

  // PATCH /api/v1/orders/:orderId/status (staf)
  router.patch('/:orderId/status', requireAuth, validateBody(patchStatusSchema), async (req, res, next) => {
    try {
      const { orderId } = req.params
      const targetStatus = req.body.status
      const order = await db('orders').where({ order_id: orderId }).first()
      if (!order) {
        return next(new AppError(404, 'NOT_FOUND', 'Pesanan tidak ditemukan'))
      }
      if (order.payment_status !== 'Berhasil') {
        return next(
          new AppError(409, 'CONFLICT', 'Pesanan belum lunas atau belum dikonfirmasi kasir'),
        )
      }

      const currentApiStatus = ORDER_STATUS_DB_TO_API[order.order_status]
      if (NEXT_ORDER_STATUS[currentApiStatus] !== targetStatus) {
        return next(
          new AppError(
            409,
            'CONFLICT',
            `Status tidak boleh melompat atau mundur (saat ini: ${currentApiStatus}, diminta: ${targetStatus})`,
          ),
        )
      }

      const nowSql = formatSqlWib()
      const updates = {
        order_status: ORDER_STATUS_API_TO_DB[targetStatus],
        updated_at: nowSql,
      }
      if (targetStatus === 'selesai') {
        updates.completed_at = nowSql
        updates.wait_time_minutes = diffMinutes(order.paid_at || order.order_datetime, nowSql)
      }

      await db.transaction(async (trx) => {
        await trx('orders').where({ order_id: orderId }).update(updates)
        await trx('order_status_history').insert({
          order_id: orderId,
          status: targetStatus,
          changed_at: nowSql,
          changed_by: req.user.username,
        })
      })

      const updated = await fetchFullOrder(db, orderId)
      return res.json({ data: updated })
    } catch (err) {
      return next(err)
    }
  })

  // PATCH /api/v1/orders/:orderId/confirm-cash (staf)
  router.patch('/:orderId/confirm-cash', requireAuth, async (req, res, next) => {
    try {
      const { orderId } = req.params
      const order = await db('orders').where({ order_id: orderId }).first()
      if (!order) {
        return next(new AppError(404, 'NOT_FOUND', 'Pesanan tidak ditemukan'))
      }
      if (order.payment_method !== 'Tunai') {
        return next(
          new AppError(409, 'CONFLICT', 'Konfirmasi kasir hanya berlaku untuk pembayaran tunai'),
        )
      }
      if (order.payment_status === 'Berhasil') {
        return next(
          new AppError(409, 'CONFLICT', 'Pembayaran tunai untuk pesanan ini sudah dikonfirmasi'),
        )
      }

      const nowSql = formatSqlWib()
      await db.transaction(async (trx) => {
        await trx('orders').where({ order_id: orderId }).update({
          payment_status: 'Berhasil',
          order_status: ORDER_STATUS_API_TO_DB.diterima,
          paid_at: nowSql,
          updated_at: nowSql,
        })
        await trx('order_status_history').insert({
          order_id: orderId,
          status: 'diterima',
          changed_at: nowSql,
          changed_by: req.user.username,
        })
      })

      const updated = await fetchFullOrder(db, orderId)
      return res.json({ data: updated })
    } catch (err) {
      return next(err)
    }
  })

  return router
}
