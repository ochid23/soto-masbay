import crypto from 'node:crypto'
import axios from 'axios'
import { AppError } from '../utils/errors.js'
import { addMinutes, formatIsoWib, formatSqlWib } from '../utils/time.js'

const QRIS_EXPIRY_MINUTES = 15

export function createMidtransService(config) {
  const baseUrl = config.midtransIsProduction
    ? 'https://api.midtrans.com'
    : 'https://api.sandbox.midtrans.com'

  function authHeader() {
    const encoded = Buffer.from(`${config.midtransServerKey}:`).toString('base64')
    return `Basic ${encoded}`
  }

  function mapMidtransStatus(transactionStatus) {
    switch (transactionStatus) {
      case 'settlement':
      case 'capture':
        return 'lunas'
      case 'deny':
      case 'cancel':
      case 'failure':
        return 'gagal'
      case 'expire':
        return 'kedaluwarsa'
      default:
        return 'belum_bayar'
    }
  }

  function verifySignature({ order_id, status_code, gross_amount, signature_key }) {
    if (!config.midtransServerKey) return false
    if (!order_id || !status_code || !gross_amount || !signature_key) return false
    const raw = `${order_id}${status_code}${gross_amount}${config.midtransServerKey}`
    const expected = crypto.createHash('sha512').update(raw).digest('hex')
    const a = Buffer.from(expected, 'utf8')
    const b = Buffer.from(String(signature_key), 'utf8')
    if (a.length !== b.length) return false
    return crypto.timingSafeEqual(a, b)
  }

  async function createQrisCharge({ orderId, attempt, amount, items }) {
    const providerOrderId = `${orderId}-A${attempt}`
    const now = new Date()
    const expiresDate = addMinutes(now, QRIS_EXPIRY_MINUTES)

    // Mode simulasi otomatis jika MIDTRANS_SERVER_KEY kosong
    if (!config.midtransServerKey) {
      const qrString = `SIMULASI-QRIS|SOTO-MASBAY|${providerOrderId}|RP${amount}`
      return {
        provider: 'simulasi',
        providerOrderId,
        status: 'belum_bayar',
        qrString,
        qrUrl: null,
        expiresAtSql: formatSqlWib(expiresDate),
        expiresAtIso: formatIsoWib(expiresDate),
        rawResponse: JSON.stringify({ mode: 'simulasi', providerOrderId, amount }),
      }
    }

    try {
      const payload = {
        payment_type: 'qris',
        transaction_details: {
          order_id: providerOrderId,
          gross_amount: amount,
        },
        qris: { acquirer: 'gopay' },
        custom_expiry: {
          expiry_duration: QRIS_EXPIRY_MINUTES,
          unit: 'minute',
        },
        item_details: items.map((it) => ({
          id: it.menu_id,
          price: it.unit_price,
          quantity: it.quantity,
          name: String(it.menu_item).slice(0, 50),
        })),
      }

      const { data } = await axios.post(`${baseUrl}/v2/charge`, payload, {
        headers: {
          Authorization: authHeader(),
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        timeout: 15000,
      })

      const qrAction = Array.isArray(data.actions)
        ? data.actions.find((a) => a.name === 'generate-qr-code' || a.name === 'generate-qr-code-v2')
        : null

      return {
        provider: 'midtrans',
        providerOrderId,
        status: mapMidtransStatus(data.transaction_status),
        qrString: data.qr_string || null,
        qrUrl: qrAction?.url || null,
        expiresAtSql: formatSqlWib(expiresDate),
        expiresAtIso: formatIsoWib(expiresDate),
        rawResponse: JSON.stringify(data),
      }
    } catch (err) {
      console.error('[MIDTRANS_CHARGE_ERROR]', err?.response?.data || err.message)
      throw new AppError(
        502,
        'PAYMENT_UNAVAILABLE',
        'Layanan pembayaran QRIS Midtrans sedang tidak dapat diakses. Silakan coba lagi atau pilih pembayaran tunai.',
      )
    }
  }

  async function fetchTransactionStatus(providerOrderId) {
    if (!config.midtransServerKey) return null
    try {
      const { data } = await axios.get(`${baseUrl}/v2/${encodeURIComponent(providerOrderId)}/status`, {
        headers: {
          Authorization: authHeader(),
          Accept: 'application/json',
        },
        timeout: 10000,
      })
      return {
        status: mapMidtransStatus(data.transaction_status),
        raw: data,
      }
    } catch {
      return null
    }
  }

  return {
    mode: config.paymentMode,
    mapMidtransStatus,
    verifySignature,
    createQrisCharge,
    fetchTransactionStatus,
  }
}
