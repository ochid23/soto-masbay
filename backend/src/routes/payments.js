import { Router } from 'express'
import Joi from 'joi'
import { validateBody } from '../middleware/validate.js'
import { AppError } from '../utils/errors.js'
import { ORDER_STATUS_API_TO_DB, PAYMENT_STATUS_API_TO_DB } from '../utils/status.js'
import { dbTimeToIsoWib, formatSqlWib } from '../utils/time.js'

const createPaymentSchema = Joi.object({
  orderId: Joi.string().trim().min(5).max(40).required().messages({
    'any.required': 'orderId wajib diisi',
    'string.empty': 'orderId wajib diisi',
  }),
})

const simulatePaymentSchema = Joi.object({
  result: Joi.string().valid('berhasil', 'gagal', 'kedaluwarsa').required().messages({
    'any.required': 'result wajib diisi (berhasil, gagal, atau kedaluwarsa)',
    'any.only': 'result harus berhasil, gagal, atau kedaluwarsa',
  }),
})

async function applyPaymentTransition(db, paymentRow, newApiStatus, changedBy = 'midtrans') {
  const nowSql = formatSqlWib()
  const dbPaymentStatus = PAYMENT_STATUS_API_TO_DB[newApiStatus]

  await db.transaction(async (trx) => {
    const paymentUpdate = { status: newApiStatus }
    if (newApiStatus === 'lunas') paymentUpdate.paid_at = nowSql
    await trx('payments').where({ id: paymentRow.id }).update(paymentUpdate)

    const orderUpdate = {
      payment_status: dbPaymentStatus,
      updated_at: nowSql,
    }
    if (newApiStatus === 'lunas') {
      orderUpdate.order_status = ORDER_STATUS_API_TO_DB.diterima
      orderUpdate.paid_at = nowSql
    }
    await trx('orders').where({ order_id: paymentRow.order_id }).update(orderUpdate)

    if (newApiStatus === 'lunas') {
      const hasDiterima = await trx('order_status_history')
        .where({ order_id: paymentRow.order_id, status: 'diterima' })
        .first()
      if (!hasDiterima) {
        await trx('order_status_history').insert({
          order_id: paymentRow.order_id,
          status: 'diterima',
          changed_at: nowSql,
          changed_by: changedBy,
        })
      }
    }
  })
}

export function createPaymentsRouter(db, midtrans) {
  const router = Router()

  // POST /api/v1/payments
  router.post('/', validateBody(createPaymentSchema), async (req, res, next) => {
    try {
      const { orderId } = req.body
      const order = await db('orders').where({ order_id: orderId }).first()
      if (!order) {
        return next(new AppError(404, 'NOT_FOUND', 'Pesanan tidak ditemukan'))
      }
      if (order.payment_method !== 'QRIS') {
        return next(new AppError(409, 'CONFLICT', 'Pembayaran QRIS hanya untuk pesanan metode QRIS'))
      }
      if (order.payment_status === 'Berhasil') {
        return next(new AppError(409, 'CONFLICT', 'Pesanan ini sudah lunas'))
      }

      const nowSql = formatSqlWib()
      const latest = await db('payments')
        .where({ order_id: orderId })
        .orderBy('attempt', 'desc')
        .first()

      // Jika percobaan sebelumnya masih aktif dan belum kedaluwarsa, kembalikan QR yang sama
      if (latest && latest.status === 'belum_bayar' && latest.expires_at > nowSql) {
        return res.status(201).json({
          data: {
            orderId: latest.order_id,
            attempt: Number(latest.attempt),
            mode: latest.provider,
            paymentStatus: latest.status,
            amount: Number(latest.amount),
            qrString: latest.qr_string,
            qrImageUrl: latest.qr_url,
            expiresAt: dbTimeToIsoWib(latest.expires_at),
          },
        })
      }

      const nextAttempt = latest ? Number(latest.attempt) + 1 : 1
      const items = await db('order_items').where({ order_id: orderId })
      const charge = await midtrans.createQrisCharge({
        orderId,
        attempt: nextAttempt,
        amount: Number(order.total_price),
        items,
      })

      await db.transaction(async (trx) => {
        await trx('payments').insert({
          order_id: orderId,
          attempt: nextAttempt,
          provider: charge.provider,
          provider_order_id: charge.providerOrderId,
          status: charge.status,
          amount: Number(order.total_price),
          qr_string: charge.qrString,
          qr_url: charge.qrUrl,
          expires_at: charge.expiresAtSql,
          paid_at: null,
          raw_response: charge.rawResponse,
        })
        await trx('orders').where({ order_id: orderId }).update({
          payment_status: 'Menunggu',
          updated_at: nowSql,
        })
      })

      return res.status(201).json({
        data: {
          orderId,
          attempt: nextAttempt,
          mode: charge.provider,
          paymentStatus: charge.status,
          amount: Number(order.total_price),
          qrString: charge.qrString,
          qrImageUrl: charge.qrUrl,
          expiresAt: charge.expiresAtIso,
        },
      })
    } catch (err) {
      return next(err)
    }
  })

  // POST /api/v1/payments/notification (webhook Midtrans Sandbox)
  router.post('/notification', async (req, res, next) => {
    try {
      const payload = req.body || {}
      if (!midtrans.verifySignature(payload)) {
        return next(new AppError(401, 'UNAUTHORIZED', 'Signature notifikasi Midtrans tidak valid'))
      }

      const payment = await db('payments')
        .where({ provider_order_id: payload.order_id })
        .first()
      if (!payment) {
        return next(new AppError(404, 'NOT_FOUND', 'Transaksi pembayaran tidak ditemukan'))
      }

      const newStatus = midtrans.mapMidtransStatus(payload.transaction_status)
      if (payment.status !== 'lunas' && newStatus !== payment.status) {
        await applyPaymentTransition(db, payment, newStatus, 'midtrans-webhook')
      }

      return res.json({ status: 'ok' })
    } catch (err) {
      return next(err)
    }
  })

  // GET /api/v1/payments/:orderId
  router.get('/:orderId', async (req, res, next) => {
    try {
      const { orderId } = req.params
      let payment = await db('payments')
        .where({ order_id: orderId })
        .orderBy('attempt', 'desc')
        .first()
      if (!payment) {
        return next(new AppError(404, 'NOT_FOUND', 'Data pembayaran tidak ditemukan'))
      }

      const nowSql = formatSqlWib()
      if (payment.status === 'belum_bayar' && payment.expires_at <= nowSql) {
        await applyPaymentTransition(db, payment, 'kedaluwarsa', 'expiry')
        payment = await db('payments').where({ id: payment.id }).first()
      } else if (payment.status === 'belum_bayar' && payment.provider === 'midtrans') {
        const remote = await midtrans.fetchTransactionStatus(payment.provider_order_id)
        if (remote && remote.status !== 'belum_bayar') {
          await applyPaymentTransition(db, payment, remote.status, 'midtrans-poll')
          payment = await db('payments').where({ id: payment.id }).first()
        }
      }

      return res.json({
        data: {
          orderId: payment.order_id,
          attempt: Number(payment.attempt),
          mode: payment.provider,
          paymentStatus: payment.status,
          amount: Number(payment.amount),
          paidAt: dbTimeToIsoWib(payment.paid_at),
          expiresAt: dbTimeToIsoWib(payment.expires_at),
          qrString: payment.qr_string,
          qrImageUrl: payment.qr_url,
        },
      })
    } catch (err) {
      return next(err)
    }
  })

  // POST /api/v1/payments/:orderId/simulate (hanya mode simulasi)
  router.post('/:orderId/simulate', validateBody(simulatePaymentSchema), async (req, res, next) => {
    try {
      if (midtrans.mode !== 'simulasi') {
        return next(
          new AppError(
            403,
            'FORBIDDEN',
            'Simulasi lokal dinonaktifkan saat Midtrans Sandbox aktif. Gunakan simulator resmi Midtrans Sandbox.',
          ),
        )
      }

      const { orderId } = req.params
      const payment = await db('payments')
        .where({ order_id: orderId })
        .orderBy('attempt', 'desc')
        .first()
      if (!payment) {
        return next(new AppError(404, 'NOT_FOUND', 'Data pembayaran tidak ditemukan'))
      }
      if (payment.status === 'lunas') {
        return next(new AppError(409, 'CONFLICT', 'Pembayaran ini sudah lunas'))
      }

      const mapResult = {
        berhasil: 'lunas',
        gagal: 'gagal',
        kedaluwarsa: 'kedaluwarsa',
      }
      const nextStatus = mapResult[req.body.result]
      await applyPaymentTransition(db, payment, nextStatus, 'simulasi')

      const updatedOrder = await db('orders').where({ order_id: orderId }).first()
      return res.json({
        data: {
          orderId,
          paymentStatus: nextStatus,
          orderStatus: updatedOrder.order_status === 'Diterima' ? 'diterima' : 'menunggu_bayar',
        },
      })
    } catch (err) {
      return next(err)
    }
  })

  return router
}
