# Back-End REST API — Soto MasBay (Tim A26-CS210)

RESTful API Express.js (`/api/v1/*`) dengan validasi skema **Joi**, penyimpanan persisten **PostgreSQL (Neon)** atau
**SQLite** lokal via **Knex**, integrasi **Midtrans Sandbox Core API (QRIS)** dengan fallback mode simulasi, serta
proxy aman ke layanan **Gen AI (FastAPI)** yang mencatat riwayat inferensi ke tabel `ai_logs`.

Kontrak API lengkap: [`docs/api-contract.md`](../docs/api-contract.md).

## Cara Menjalankan Lokal

```bash
cd backend
npm install
copy .env.example .env      # Linux/macOS: cp .env.example .env
npm run dev                 # http://localhost:3000
```

Opsional — memuat data transaksi dummy buatan tim Data Science (`data_source = 'dummy'`):

```bash
npm run db:seed:dummy
```

## Pengujian Otomatis

```bash
cd backend
npm test                    # 10 skenario uji (node:test + supertest + SQLite in-memory)
```

## Variabel Lingkungan (`.env.example`)

| Variabel | Wajib | Keterangan |
|---|---|---|
| `PORT` | Tidak (default `3000`) | Port HTTP server |
| `DATABASE_URL` | Produksi | Connection string PostgreSQL (Neon). Kosong = pakai SQLite `SQLITE_PATH` |
| `CORS_ORIGINS` | Ya | URL front-end (pisahkan dengan koma) |
| `JWT_SECRET` | Ya (produksi) | Kunci penandatanganan token login staf |
| `OWNER_USERNAME` / `OWNER_PASSWORD` | Ya (produksi) | Kredensial akun owner |
| `KASIR_USERNAME` / `KASIR_PASSWORD` | Ya (produksi) | Kredensial akun kasir |
| `MIDTRANS_SERVER_KEY` | Opsional | Server Key Midtrans Sandbox. Kosong = mode simulasi aktif otomatis |
| `AI_SERVICE_URL` | Ya (integrasi AI) | URL layanan FastAPI (`gen-ai`), mis. `http://localhost:8000` |
| `AI_SERVICE_KEY` | Opsional | Nilai `X-API-Key` yang sama dengan `INTERNAL_API_KEY` di layanan AI |
