import { after, before, describe, it } from 'node:test'
import assert from 'node:assert/strict'
import crypto from 'node:crypto'
import request from 'supertest'
import { loadConfig } from '../src/config.js'
import { createDb } from '../src/db/index.js'
import { initSchema } from '../src/db/schema.js'
import { seedMenu } from '../src/db/seedMenu.js'
import { createApp } from '../src/app.js'
import { AppError } from '../src/utils/errors.js'

describe('Soto MasBay Back-End REST API', () => {
  let db
  let app
  let staffToken

  before(async () => {
    const config = loadConfig({
      NODE_ENV: 'test',
      DATABASE_URL: '',
      SQLITE_PATH: ':memory:',
      JWT_SECRET: 'test-secret-key-12345',
      OWNER_USERNAME: 'owner',
      OWNER_PASSWORD: 'owner-password',
      KASIR_USERNAME: 'kasir',
      KASIR_PASSWORD: 'kasir-password',
      MIDTRANS_SERVER_KEY: '',
      AI_SERVICE_URL: 'http://fake-ai.local',
    })
    db = createDb(config)
    await initSchema(db)
    await seedMenu(db)

    // Mock AI client untuk menguji integrasi proxy & ai_logs
    const mockAiClient = {
      async getSentimentReviews() {
        return {
          data: {
            total: 2,
            ringkasan: { positif: 2, negatif: 0 },
            persentase: { positif: 100, negatif: 0 },
            reviews: [],
            catatan: 'Ulasan asli Google Maps',
          },
          model: 'LinearSVC',
        }
      },
      async predictSentiment(text, username) {
        if (text === '__TRIGGER_UNAVAILABLE__') {
          await db('ai_logs').insert({
            type: 'sentiment',
            input: JSON.stringify({ text }),
            output: JSON.stringify({ error: 'AI_UNAVAILABLE' }),
            status: 'error',
            duration_ms: 5,
            created_at: '2026-12-03 10:00:00',
            username,
          })
          throw new AppError(503, 'AI_UNAVAILABLE', 'Layanan analisis sentimen sedang tidak dapat diakses.')
        }
        const out = {
          data: { label: 'positif', confidence: 0.88, scores: { positif: 0.88, negatif: 0.12 } },
          model: 'LinearSVC',
        }
        await db('ai_logs').insert({
          type: 'sentiment',
          input: JSON.stringify({ text }),
          output: JSON.stringify(out),
          status: 'success',
          duration_ms: 12,
          created_at: '2026-12-03 10:00:00',
          username,
        })
        return out
      },
      async askChatbot({ message }, username) {
        if (message === '__TRIGGER_QUOTA__') {
          throw new AppError(429, 'AI_QUOTA_EXCEEDED', 'Kuota gratis layanan AI sedang habis.')
        }
        const out = {
          data: {
            answer: 'Menu terlaris hari ini adalah Soto Ayam Nasi.',
            toolsUsed: ['get_top_menu'],
            offTopic: false,
          },
        }
        await db('ai_logs').insert({
          type: 'chatbot',
          input: JSON.stringify({ message }),
          output: JSON.stringify(out.data),
          status: 'success',
          duration_ms: 45,
          created_at: '2026-12-03 10:00:01',
          username,
        })
        return out
      },
    }

    app = createApp({ db, config, aiClient: mockAiClient })

    const loginRes = await request(app)
      .post('/api/v1/auth/login')
      .send({ username: 'owner', password: 'owner-password' })
    assert.equal(loginRes.status, 200)
    staffToken = loginRes.body.data.token
  })

  after(async () => {
    await db.destroy()
  })

  it('GET /health mengembalikan status ok dan mode simulasi', async () => {
    const res = await request(app).get('/health')
    assert.equal(res.status, 200)
    assert.equal(res.body.status, 'ok')
    assert.equal(res.body.database, 'ok')
    assert.equal(res.body.paymentMode, 'simulasi')
  })

  it('GET /api/v1/menu mengembalikan 14 menu resmi Soto MasBay', async () => {
    const res = await request(app).get('/api/v1/menu')
    assert.equal(res.status, 200)
    assert.equal(res.body.data.length, 14)
    const teh = res.body.data.find((m) => m.code === 'M10')
    assert.deepEqual(teh.temperatureOptions, ['panas', 'dingin'])
  })

  it('Autentikasi staf menolak password salah (401) dan token kosong (401)', async () => {
    const bad = await request(app)
      .post('/api/v1/auth/login')
      .send({ username: 'owner', password: 'salah' })
    assert.equal(bad.status, 401)
    assert.equal(bad.body.error, 'UNAUTHORIZED')

    const noToken = await request(app).get('/api/v1/orders')
    assert.equal(noToken.status, 401)

    const me = await request(app)
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${staffToken}`)
    assert.equal(me.status, 200)
    assert.equal(me.body.data.role, 'owner')

    // RBAC: kasir boleh akses antrean, tapi ditolak (403) di rekap & AI
    const kasirLogin = await request(app)
      .post('/api/v1/auth/login')
      .send({ username: 'kasir', password: 'kasir-password' })
    assert.equal(kasirLogin.status, 200)
    const kasirToken = kasirLogin.body.data.token

    const kasirOrders = await request(app)
      .get('/api/v1/orders')
      .set('Authorization', `Bearer ${kasirToken}`)
    assert.equal(kasirOrders.status, 200)

    const kasirReport = await request(app)
      .get('/api/v1/reports/summary')
      .set('Authorization', `Bearer ${kasirToken}`)
    assert.equal(kasirReport.status, 403)
    assert.equal(kasirReport.body.error, 'FORBIDDEN')

    const kasirAi = await request(app)
      .get('/api/v1/ai/sentiment/reviews')
      .set('Authorization', `Bearer ${kasirToken}`)
    assert.equal(kasirAi.status, 403)
    assert.equal(kasirAi.body.error, 'FORBIDDEN')
  })

  it('POST /api/v1/orders menolak input tidak valid dengan 400 VALIDATION_ERROR', async () => {
    // Tanpa nomor meja & keranjang kosong
    const r1 = await request(app)
      .post('/api/v1/orders')
      .send({ paymentMethod: 'qris', items: [] })
    assert.equal(r1.status, 400)
    assert.equal(r1.body.error, 'VALIDATION_ERROR')

    // Quantity 0 / negatif
    const r2 = await request(app)
      .post('/api/v1/orders')
      .send({ tableNumber: 5, paymentMethod: 'tunai', items: [{ menuId: 1, quantity: 0 }] })
    assert.equal(r2.status, 400)
    assert.equal(r2.body.error, 'VALIDATION_ERROR')
  })

  it('Alur penuh QRIS simulasi: buat pesanan -> QRIS gagal -> buat QR baru -> lunas -> ubah status berurutan', async () => {
    // 1. Buat pesanan
    const createRes = await request(app)
      .post('/api/v1/orders')
      .send({
        tableNumber: 3,
        paymentMethod: 'qris',
        note: 'tanpa seledri',
        items: [
          { menuId: 1, quantity: 2 },
          { menuId: 10, quantity: 1, temperature: 'panas' },
        ],
      })
    assert.equal(createRes.status, 201)
    const order = createRes.body.data
    assert.equal(order.totalPrice, 23000)
    assert.equal(order.status, 'menunggu_bayar')
    assert.equal(order.paymentStatus, 'belum_bayar')

    // 2. Buat QR attempt 1
    const pay1 = await request(app).post('/api/v1/payments').send({ orderId: order.orderId })
    assert.equal(pay1.status, 201)
    assert.equal(pay1.body.data.attempt, 1)
    assert.equal(pay1.body.data.mode, 'simulasi')

    // 3. Simulasi gagal
    const failRes = await request(app)
      .post(`/api/v1/payments/${order.orderId}/simulate`)
      .send({ result: 'gagal' })
    assert.equal(failRes.status, 200)
    assert.equal(failRes.body.data.paymentStatus, 'gagal')
    assert.equal(failRes.body.data.orderStatus, 'menunggu_bayar')

    // 4. Pelanggan coba lagi -> attempt 2
    const pay2 = await request(app).post('/api/v1/payments').send({ orderId: order.orderId })
    assert.equal(pay2.status, 201)
    assert.equal(pay2.body.data.attempt, 2)

    // 5. Simulasi berhasil -> pesanan masuk antrean (diterima)
    const okRes = await request(app)
      .post(`/api/v1/payments/${order.orderId}/simulate`)
      .send({ result: 'berhasil' })
    assert.equal(okRes.status, 200)
    assert.equal(okRes.body.data.paymentStatus, 'lunas')
    assert.equal(okRes.body.data.orderStatus, 'diterima')

    // 6. Coba lompat status diterima -> selesai (harus ditolak 409)
    const skipRes = await request(app)
      .patch(`/api/v1/orders/${order.orderId}/status`)
      .set('Authorization', `Bearer ${staffToken}`)
      .send({ status: 'selesai' })
    assert.equal(skipRes.status, 409)
    assert.equal(skipRes.body.error, 'CONFLICT')

    // 7. Maju berurutan: diterima -> diproses -> selesai
    const s1 = await request(app)
      .patch(`/api/v1/orders/${order.orderId}/status`)
      .set('Authorization', `Bearer ${staffToken}`)
      .send({ status: 'diproses' })
    assert.equal(s1.status, 200)
    assert.equal(s1.body.data.status, 'diproses')

    const s2 = await request(app)
      .patch(`/api/v1/orders/${order.orderId}/status`)
      .set('Authorization', `Bearer ${staffToken}`)
      .send({ status: 'selesai' })
    assert.equal(s2.status, 200)
    assert.equal(s2.body.data.status, 'selesai')
    assert.ok(s2.body.data.waitTimeMinutes >= 0.1)
  })

  it('Alur tunai: menunggu konfirmasi -> konfirmasi kasir -> tolak konfirmasi ganda (409)', async () => {
    const createRes = await request(app)
      .post('/api/v1/orders')
      .send({
        tableNumber: 7,
        paymentMethod: 'tunai',
        items: [{ menuId: 2, quantity: 1 }],
      })
    assert.equal(createRes.status, 201)
    const { orderId } = createRes.body.data

    // Tampil di view menunggu-tunai
    const waitList = await request(app)
      .get('/api/v1/orders?view=menunggu-tunai')
      .set('Authorization', `Bearer ${staffToken}`)
    assert.equal(waitList.status, 200)
    assert.ok(waitList.body.data.some((o) => o.orderId === orderId))

    // Konfirmasi kasir
    const conf = await request(app)
      .patch(`/api/v1/orders/${orderId}/confirm-cash`)
      .set('Authorization', `Bearer ${staffToken}`)
    assert.equal(conf.status, 200)
    assert.equal(conf.body.data.paymentStatus, 'lunas')
    assert.equal(conf.body.data.status, 'diterima')

    // Konfirmasi kedua -> 409 CONFLICT
    const conf2 = await request(app)
      .patch(`/api/v1/orders/${orderId}/confirm-cash`)
      .set('Authorization', `Bearer ${staffToken}`)
    assert.equal(conf2.status, 409)

    // Pesanan tidak ada -> 404
    const notFound = await request(app)
      .patch('/api/v1/orders/ORD-99999999-99999/confirm-cash')
      .set('Authorization', `Bearer ${staffToken}`)
    assert.equal(notFound.status, 404)
  })

  it('Toggle menu habis mencegah pesanan pada menu tersebut (400)', async () => {
    const off = await request(app)
      .patch('/api/v1/menu/9')
      .set('Authorization', `Bearer ${staffToken}`)
      .send({ isAvailable: false })
    assert.equal(off.status, 200)
    assert.equal(off.body.data.isAvailable, false)

    const orderHabis = await request(app)
      .post('/api/v1/orders')
      .send({ tableNumber: 1, paymentMethod: 'tunai', items: [{ menuId: 9, quantity: 1 }] })
    assert.equal(orderHabis.status, 400)
    assert.match(orderHabis.body.message, /habis/i)

    // Kembalikan tersedia
    await request(app)
      .patch('/api/v1/menu/9')
      .set('Authorization', `Bearer ${staffToken}`)
      .send({ isAvailable: true })

    // Owner bisa tambah, edit, lalu hapus menu baru
    const created = await request(app)
      .post('/api/v1/menu')
      .set('Authorization', `Bearer ${staffToken}`)
      .send({
        name: 'Soto Babat Nasi',
        category: 'Makanan',
        description: 'Babat empuk, kuah segar',
        price: 14000,
      })
    assert.equal(created.status, 201)
    const newId = created.body.data.id
    assert.equal(created.body.data.name, 'Soto Babat Nasi')

    const edited = await request(app)
      .patch(`/api/v1/menu/${newId}`)
      .set('Authorization', `Bearer ${staffToken}`)
      .send({ price: 15000 })
    assert.equal(edited.status, 200)
    assert.equal(edited.body.data.price, 15000)

    const deleted = await request(app)
      .delete(`/api/v1/menu/${newId}`)
      .set('Authorization', `Bearer ${staffToken}`)
    assert.equal(deleted.status, 200)
    assert.equal(deleted.body.data.deleted, true)
  })

  it('Rekap penjualan & ekspor CSV sesuai transaksi yang lunas', async () => {
    const summary = await request(app)
      .get('/api/v1/reports/summary')
      .set('Authorization', `Bearer ${staffToken}`)
    assert.equal(summary.status, 200)
    assert.equal(summary.body.data.totalTransactions, 2)
    assert.equal(summary.body.data.totalSales, 34000)
    assert.equal(summary.body.data.dataSources.app, 2)

    const csv = await request(app)
      .get('/api/v1/reports/transactions.csv')
      .set('Authorization', `Bearer ${staffToken}`)
    assert.equal(csv.status, 200)
    assert.match(csv.headers['content-type'], /text\/csv/)
    assert.match(csv.text, /^order_id,menu_id,menu_item,category/)
  })

  it('Proxy AI menyimpan riwayat ke ai_logs dan meneruskan error 503/429', async () => {
    const rev = await request(app)
      .get('/api/v1/ai/sentiment/reviews')
      .set('Authorization', `Bearer ${staffToken}`)
    assert.equal(rev.status, 200)
    assert.equal(rev.body.data.total, 2)

    const pred = await request(app)
      .post('/api/v1/ai/sentiment/predict')
      .set('Authorization', `Bearer ${staffToken}`)
      .send({ text: 'Sotonya enak banget!' })
    assert.equal(pred.status, 200)
    assert.equal(pred.body.data.label, 'positif')

    const failPred = await request(app)
      .post('/api/v1/ai/sentiment/predict')
      .set('Authorization', `Bearer ${staffToken}`)
      .send({ text: '__TRIGGER_UNAVAILABLE__' })
    assert.equal(failPred.status, 503)
    assert.equal(failPred.body.error, 'AI_UNAVAILABLE')

    const chat = await request(app)
      .post('/api/v1/ai/chatbot')
      .set('Authorization', `Bearer ${staffToken}`)
      .send({ message: 'Menu terlaris hari ini?' })
    assert.equal(chat.status, 200)
    assert.match(chat.body.data.answer, /Soto Ayam Nasi/)

    const quota = await request(app)
      .post('/api/v1/ai/chatbot')
      .set('Authorization', `Bearer ${staffToken}`)
      .send({ message: '__TRIGGER_QUOTA__' })
    assert.equal(quota.status, 429)
    assert.equal(quota.body.error, 'AI_QUOTA_EXCEEDED')

    const hist = await request(app)
      .get('/api/v1/ai/history')
      .set('Authorization', `Bearer ${staffToken}`)
    assert.equal(hist.status, 200)
    assert.ok(hist.body.data.length >= 3)
  })

  it('Webhook Midtrans memverifikasi SHA-512 signature_key', async () => {
    const serverKey = 'SB-Mid-server-TESTKEY123'
    const cfg = loadConfig({
      NODE_ENV: 'test',
      DATABASE_URL: '',
      SQLITE_PATH: ':memory:',
      MIDTRANS_SERVER_KEY: serverKey,
    })
    const db2 = createDb(cfg)
    await initSchema(db2)
    await seedMenu(db2)

    const app2 = createApp({ db: db2, config: cfg })
    try {
      // Buat order + baris payment manual
      const ord = await request(app2)
        .post('/api/v1/orders')
        .send({ tableNumber: 2, paymentMethod: 'qris', items: [{ menuId: 1, quantity: 1 }] })
      const orderId = ord.body.data.orderId
      const providerOrderId = `${orderId}-A1`
      await db2('payments').insert({
        order_id: orderId,
        attempt: 1,
        provider: 'midtrans',
        provider_order_id: providerOrderId,
        status: 'belum_bayar',
        amount: 10000,
        qr_string: 'dummy',
        expires_at: '2099-01-01 00:00:00',
      })

      // Signature salah -> 401
      const badSig = await request(app2)
        .post('/api/v1/payments/notification')
        .send({
          order_id: providerOrderId,
          status_code: '200',
          gross_amount: '10000.00',
          transaction_status: 'settlement',
          signature_key: 'salah',
        })
      assert.equal(badSig.status, 401)

      // Signature valid -> 200 dan status pesanan jadi diterima
      const sig = crypto
        .createHash('sha512')
        .update(`${providerOrderId}20010000.00${serverKey}`)
        .digest('hex')
      const okSig = await request(app2)
        .post('/api/v1/payments/notification')
        .send({
          order_id: providerOrderId,
          status_code: '200',
          gross_amount: '10000.00',
          transaction_status: 'settlement',
          signature_key: sig,
        })
      assert.equal(okSig.status, 200)

      const updated = await request(app2).get(`/api/v1/orders/${orderId}`)
      assert.equal(updated.body.data.paymentStatus, 'lunas')
      assert.equal(updated.body.data.status, 'diterima')
    } finally {
      await db2.destroy()
    }
  })
})
