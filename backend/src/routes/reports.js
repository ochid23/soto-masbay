import { Router } from 'express'
import Joi from 'joi'
import { validateQuery } from '../middleware/validate.js'
import { requireRole } from '../middleware/auth.js'
import { AppError } from '../utils/errors.js'
import { PAYMENT_METHOD_DB_TO_API } from '../utils/status.js'
import { todayWib } from '../utils/time.js'

const reportQuerySchema = Joi.object({
  startDate: Joi.string().pattern(/^\d{4}-\d{2}-\d{2}$/).optional().messages({
    'string.pattern.base': 'startDate harus berformat YYYY-MM-DD',
  }),
  endDate: Joi.string().pattern(/^\d{4}-\d{2}-\d{2}$/).optional().messages({
    'string.pattern.base': 'endDate harus berformat YYYY-MM-DD',
  }),
  source: Joi.string().valid('all', 'app', 'dummy').default('all'),
})

const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']

function csvEscape(val) {
  if (val == null) return ''
  const s = String(val)
  if (s.includes(',') || s.includes('"') || s.includes('\n')) {
    return `"${s.replace(/"/g, '""')}"`
  }
  return s
}

export function createReportsRouter(db, requireAuth) {
  const router = Router()

  // GET /api/v1/reports/summary (khusus owner)
  router.get('/summary', requireAuth, requireRole('owner'), validateQuery(reportQuerySchema), async (req, res, next) => {
    try {
      const today = todayWib()
      const startDate = req.validatedQuery.startDate || today
      const endDate = req.validatedQuery.endDate || startDate
      const { source } = req.validatedQuery

      if (startDate > endDate) {
        return next(new AppError(400, 'VALIDATION_ERROR', 'startDate tidak boleh setelah endDate'))
      }

      let orderQuery = db('orders')
        .where({ payment_status: 'Berhasil' })
        .where('order_datetime', '>=', `${startDate} 00:00:00`)
        .where('order_datetime', '<=', `${endDate} 23:59:59`)

      if (source !== 'all') {
        orderQuery = orderQuery.where({ data_source: source })
      }

      const orders = await orderQuery
      const dataSources = { app: 0, dummy: 0 }
      const orderIds = []
      const byHourMap = new Map()
      const byMethodMap = new Map()

      let totalSales = 0
      let totalItems = 0

      for (const o of orders) {
        orderIds.push(o.order_id)
        const src = o.data_source === 'dummy' ? 'dummy' : 'app'
        dataSources[src] += 1

        const sales = Number(o.total_price || 0)
        totalSales += sales
        totalItems += Number(o.total_items || 0)

        const hour = Number(String(o.order_datetime).slice(11, 13))
        if (!Number.isNaN(hour)) {
          const cur = byHourMap.get(hour) || { hour, transactions: 0, sales: 0 }
          cur.transactions += 1
          cur.sales += sales
          byHourMap.set(hour, cur)
        }

        const method = PAYMENT_METHOD_DB_TO_API[o.payment_method] || 'lainnya'
        const curM = byMethodMap.get(method) || { method, transactions: 0, sales: 0 }
        curM.transactions += 1
        curM.sales += sales
        byMethodMap.set(method, curM)
      }

      const topMenuMap = new Map()
      if (orderIds.length > 0) {
        const menuRows = await db('menu_items').select('id', 'code')
        const codeToId = new Map(menuRows.map((m) => [m.code, Number(m.id)]))

        // Ambil order_items per chunk agar aman untuk rentang tanggal besar
        for (let i = 0; i < orderIds.length; i += 500) {
          const chunk = orderIds.slice(i, i + 500)
          const items = await db('order_items').whereIn('order_id', chunk)
          for (const it of items) {
            const key = it.menu_id
            const cur = topMenuMap.get(key) || {
              menuId: codeToId.get(it.menu_id) ?? 0,
              code: it.menu_id,
              name: it.menu_item,
              quantity: 0,
              sales: 0,
            }
            cur.quantity += Number(it.quantity || 0)
            cur.sales += Number(it.subtotal || 0)
            topMenuMap.set(key, cur)
          }
        }
      }

      const totalTransactions = orders.length
      const averageOrderValue = totalTransactions > 0 ? Math.round(totalSales / totalTransactions) : 0

      return res.json({
        data: {
          startDate,
          endDate,
          source,
          totalTransactions,
          totalSales,
          totalItems,
          averageOrderValue,
          topMenu: [...topMenuMap.values()].sort((a, b) => b.quantity - a.quantity),
          byHour: [...byHourMap.values()].sort((a, b) => a.hour - b.hour),
          byPaymentMethod: [...byMethodMap.values()].sort((a, b) => b.transactions - a.transactions),
          dataSources,
        },
      })
    } catch (err) {
      return next(err)
    }
  })

  // GET /api/v1/reports/transactions.csv (khusus owner, format sama dengan data-science/data/transactions_flat.csv)
  router.get('/transactions.csv', requireAuth, requireRole('owner'), validateQuery(reportQuerySchema), async (req, res, next) => {
    try {
      const { startDate, endDate, source } = req.validatedQuery
      if (startDate && endDate && startDate > endDate) {
        return next(new AppError(400, 'VALIDATION_ERROR', 'startDate tidak boleh setelah endDate'))
      }

      let q = db('order_items as i')
        .join('orders as o', 'i.order_id', 'o.order_id')
        .select(
          'i.order_id',
          'i.menu_id',
          'i.menu_item',
          'i.category',
          'i.quantity',
          'i.unit_price',
          'i.subtotal',
          'o.order_datetime',
          'o.table_number',
          'o.payment_method',
          'o.payment_status',
          'o.total_price',
          'o.queue_length',
          'o.wait_time_minutes',
          'o.order_status',
          'o.data_source',
        )
        .orderBy('o.order_datetime', 'asc')

      if (startDate) q = q.where('o.order_datetime', '>=', `${startDate} 00:00:00`)
      if (endDate) q = q.where('o.order_datetime', '<=', `${endDate} 23:59:59`)
      if (source !== 'all') q = q.where('o.data_source', source)

      const rows = await q
      const header = [
        'order_id', 'menu_id', 'menu_item', 'category', 'quantity', 'unit_price', 'subtotal',
        'order_datetime', 'table_number', 'payment_method', 'payment_status', 'total_price',
        'queue_length', 'wait_time_minutes', 'order_status', 'data_source',
        'date', 'hour', 'day_name', 'is_weekend',
      ]

      const lines = [header.join(',')]
      for (const r of rows) {
        const dtStr = String(r.order_datetime || '')
        const datePart = dtStr.slice(0, 10)
        const hourPart = Number(dtStr.slice(11, 13))
        const jsDate = new Date(`${datePart}T00:00:00+07:00`)
        const dow = Number.isNaN(jsDate.getTime()) ? 0 : jsDate.getUTCDay()
        const dayName = DAY_NAMES[dow]
        const isWeekend = dow === 0 || dow === 6 ? 'True' : 'False'

        lines.push(
          [
            r.order_id, r.menu_id, r.menu_item, r.category, r.quantity, r.unit_price, r.subtotal,
            dtStr, r.table_number, r.payment_method, r.payment_status, r.total_price,
            r.queue_length, r.wait_time_minutes ?? '', r.order_status, r.data_source,
            datePart, Number.isNaN(hourPart) ? '' : hourPart, dayName, isWeekend,
          ]
            .map(csvEscape)
            .join(','),
        )
      }

      res.setHeader('Content-Type', 'text/csv; charset=utf-8')
      res.setHeader('Content-Disposition', 'attachment; filename="soto-masbay-transactions.csv"')
      return res.send(lines.join('\n') + '\n')
    } catch (err) {
      return next(err)
    }
  })

  return router
}
