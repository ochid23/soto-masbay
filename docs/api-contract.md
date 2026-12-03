# Kontrak API - Soto MasBay (v1.0 FINAL)

Status: **FINAL** - disepakati Full-Stack, Gen AI, dan Data Science sebelum implementasi lanjutan.
Riwayat: v0.1 (26 Nov 2026, draf Bayu) -> v1.0 (keputusan terbuka di Bagian 11 sudah diputuskan).

Dokumen ini berlaku untuk **back-end Express** (`backend/`). Kontrak layanan AI FastAPI ada di
[`gen-ai/gen-ai/docs/API_CONTRACT.md`](../gen-ai/gen-ai/docs/API_CONTRACT.md); front-end **tidak** memanggil layanan AI
secara langsung, semua lewat back-end (Bagian 9).

---

## 1. Aturan Umum

- Base URL: `/api/v1` (contoh lokal `http://localhost:3000/api/v1`)
- Format data: JSON (`Content-Type: application/json`), penamaan field **camelCase**
- Uang: bilangan bulat Rupiah (contoh `37000`)
- Waktu: ISO 8601 zona WIB (contoh `2026-12-03T10:42:00+07:00`)
- ID pesanan: string `ORD-YYYYMMDD-nnnnn` (sama dengan format data Data Science)
- ID menu: angka `1..14`, kode menu `M01..M14` (sama dengan `data-science/data/menu.csv`)
- Database: PostgreSQL (Neon) di produksi, SQLite untuk pengembangan lokal & pengujian otomatis
- Midtrans: hanya mode **Sandbox**; jika server key kosong back-end otomatis memakai **mode simulasi**
- Endpoint staf (owner/kasir) wajib header `Authorization: Bearer <token>` dari `POST /auth/login`

### Format error (semua endpoint)

```json
{ "error": "VALIDATION_ERROR", "message": "Pesan yang jelas untuk pengguna", "details": ["items[0].quantity harus >= 1"] }
```

| HTTP | error | Kapan |
|---|---|---|
| 400 | `VALIDATION_ERROR` | Input kosong, negatif, tidak lengkap, tipe salah (divalidasi **Joi**) |
| 401 | `UNAUTHORIZED` | Token tidak ada/kedaluwarsa, username/password salah |
| 403 | `FORBIDDEN` | Aksi tidak diizinkan pada mode ini (mis. simulasi pembayaran saat Midtrans aktif) |
| 404 | `NOT_FOUND` | Data/alamat tidak ditemukan |
| 409 | `CONFLICT` | Aksi ganda atau status tidak valid (konfirmasi dua kali, lompat status, bayar pesanan lunas) |
| 429 | `TOO_MANY_REQUESTS` / `AI_QUOTA_EXCEEDED` | Terlalu banyak percobaan login / kuota API model generatif habis |
| 502 | `PAYMENT_UNAVAILABLE` | Midtrans Sandbox tidak dapat diakses |
| 503 | `AI_UNAVAILABLE` | Layanan AI (FastAPI) atau API LLM tidak dapat diakses |
| 504 | `AI_TIMEOUT` | Layanan AI terlalu lama merespons |
| 500 | `SERVER_ERROR` | Kesalahan di server |

---

## 2. Status (keputusan final)

| Konsep | Nilai di API | Nilai di database (kompatibel data DS & chatbot) |
|---|---|---|
| Status pesanan `status` | `menunggu_bayar` -> `diterima` -> `diproses` -> `selesai` | `Belum Masuk Antrean`, `Diterima`, `Diproses`, `Selesai` |
| Status bayar `paymentStatus` | `belum_bayar`, `lunas`, `gagal`, `kedaluwarsa` | `Menunggu`, `Berhasil`, `Gagal`, `Kedaluwarsa` |
| Metode `paymentMethod` | `qris`, `tunai` | `QRIS`, `Tunai` |

- **3 status antrean** (Diterima, Diproses, Selesai) mengikuti Project Brief; status "Siap" dari Figma tidak dipakai.
- Status **tidak boleh lompat** dan hanya maju satu langkah (409 `CONFLICT`).
- QRIS masuk antrean **hanya jika pembayaran berhasil**; tunai masuk antrean **hanya setelah kasir konfirmasi**.
- Penjualan pada rekap hanya dihitung dari `paymentStatus = lunas` (sama dengan dashboard Streamlit dan chatbot).

---

## 3. Kesehatan layanan

`GET /health` -> `200 { "status": "ok", "database": "ok", "paymentMode": "simulasi" | "midtrans", "aiConfigured": true }`

---

## 4. Menu (publik)

### GET `/api/v1/menu`

```json
{
  "data": [
    { "id": 1, "code": "M01", "category": "Makanan", "variant": "Nasi", "name": "Soto Ayam Nasi",
      "description": "Soto Lamongan ayam suwir, nasi", "price": 10000, "isAvailable": true,
      "temperatureOptions": [] },
    { "id": 10, "code": "M10", "category": "Minuman", "variant": "-", "name": "Teh Manis",
      "description": "Hangat atau dingin", "price": 3000, "isAvailable": true,
      "temperatureOptions": ["panas", "dingin"] }
  ]
}
```

- `category`: `Makanan` | `Tambahan` | `Minuman` (Tambahan dipisah, mengikuti Figma).
- `temperatureOptions`: pilihan suhu untuk minuman (kosong jika tidak ada pilihan, mis. Air Es).

### PATCH `/api/v1/menu/:id` (staf)

Request `{ "isAvailable": false }` -> 200 menu terbaru. Dipakai untuk menandai menu **habis**.

---

## 5. Pesanan

### POST `/api/v1/orders` (publik)

```json
{
  "tableNumber": 5,
  "paymentMethod": "qris",
  "note": "tanpa bawang goreng",
  "items": [
    { "menuId": 1, "quantity": 2 },
    { "menuId": 10, "quantity": 1, "temperature": "dingin" }
  ]
}
```

Validasi (400 jika dilanggar): `tableNumber` bulat 1-50; `paymentMethod` `qris`/`tunai`; `items` 1-30 baris;
`quantity` bulat 1-50 (0/negatif ditolak); `menuId` ada dan `isAvailable`; `temperature` hanya untuk menu yang punya
`temperatureOptions`; `note` opsional maks 200 karakter.

Respons **201** (objek `Order`, juga dipakai semua endpoint pesanan):

```json
{
  "data": {
    "orderId": "ORD-20261203-00012",
    "queueNumber": 12,
    "tableNumber": 5,
    "status": "menunggu_bayar",
    "paymentMethod": "qris",
    "paymentStatus": "belum_bayar",
    "totalItems": 3,
    "totalPrice": 23000,
    "note": "tanpa bawang goreng",
    "items": [
      { "menuId": 1, "code": "M01", "name": "Soto Ayam Nasi", "category": "Makanan", "temperature": null,
        "quantity": 2, "price": 10000, "subtotal": 20000 },
      { "menuId": 10, "code": "M10", "name": "Teh Manis", "category": "Minuman", "temperature": "dingin",
        "quantity": 1, "price": 3000, "subtotal": 3000 }
    ],
    "statusHistory": [ { "status": "menunggu_bayar", "at": "2026-12-03T10:40:00+07:00" } ],
    "createdAt": "2026-12-03T10:40:00+07:00",
    "paidAt": null,
    "waitTimeMinutes": null,
    "dataSource": "app"
  }
}
```

- Total **dihitung ulang di server** dari harga menu di database; total dari front-end tidak dipercaya.
- `queueNumber` diberikan saat pesanan dibuat dan **reset tiap hari** (WIB), supaya pelanggan tunai bisa
  menyebut nomor antrean ke kasir.

### GET `/api/v1/orders/:orderId` (publik)

Respons 200 objek `Order` (dipakai halaman status pelanggan, polling tiap 5 detik). 404 jika tidak ada.

### GET `/api/v1/orders` (staf)

Query opsional:

| Query | Nilai | Keterangan |
|---|---|---|
| `view` | `antrean` (default) | pesanan yang sudah valid masuk antrean (`lunas`) |
| | `menunggu-tunai` | pesanan tunai yang belum dikonfirmasi kasir |
| | `semua` | semua pesanan |
| `status` | `diterima` / `diproses` / `selesai` | filter status |
| `date` | `YYYY-MM-DD` | default hari ini (WIB) |
| `limit` | 1-200 | default 100 |

Respons 200 `{ "data": [Order, ...], "meta": { "date": "2026-12-03", "count": 4 } }`.

### PATCH `/api/v1/orders/:orderId/status` (staf)

Request `{ "status": "diproses" }`. Hanya maju satu langkah. Lompat/mundur -> 409. Belum lunas -> 409. Tidak ada -> 404.
Saat `selesai`, server mencatat `waitTimeMinutes` (selisih waktu lunas -> selesai).

### PATCH `/api/v1/orders/:orderId/confirm-cash` (staf)

Tanpa body. Hanya pesanan `tunai`; QRIS -> 409; konfirmasi dua kali -> 409; tidak ada -> 404.
Respons 200: `paymentStatus: "lunas"`, `status: "diterima"`.

---

## 6. Pembayaran QRIS (Midtrans Sandbox)

### POST `/api/v1/payments` (publik)

Request `{ "orderId": "ORD-20261203-00012" }` -> **201**

```json
{
  "data": {
    "orderId": "ORD-20261203-00012",
    "attempt": 1,
    "mode": "midtrans",
    "paymentStatus": "belum_bayar",
    "amount": 23000,
    "qrString": "00020101021226...",
    "qrImageUrl": "https://api.sandbox.midtrans.com/v2/qris/.../qr-code",
    "expiresAt": "2026-12-03T10:55:00+07:00"
  }
}
```

- Hanya untuk pesanan QRIS yang belum lunas (lunas/tunai -> 409). Jika percobaan sebelumnya masih aktif, data yang
  sama dikembalikan (tidak membuat QR baru). Jika `gagal`/`kedaluwarsa`, panggil lagi untuk QR baru (`attempt` naik).
- QR berlaku **15 menit**. `mode: "simulasi"` jika `MIDTRANS_SERVER_KEY` kosong (QR dibuat lokal, bukan Midtrans).

### GET `/api/v1/payments/:orderId` (publik)

```json
{ "data": { "orderId": "...", "attempt": 1, "mode": "midtrans", "paymentStatus": "lunas",
            "paidAt": "2026-12-03T10:42:00+07:00", "expiresAt": "...", "qrString": "...", "qrImageUrl": "..." } }
```

Pada mode `midtrans`, server juga menanyakan status ke Midtrans (berguna saat webhook belum bisa menjangkau server).

### POST `/api/v1/payments/notification`

Webhook dari Midtrans (bukan dari front-end). Server memverifikasi `signature_key`
(SHA-512 dari `order_id + status_code + gross_amount + serverKey`) sebelum mengubah status. Signature salah -> 401.
Pemetaan: `settlement`/`capture` -> `lunas` (pesanan otomatis `diterima`), `deny`/`cancel`/`failure` -> `gagal`,
`expire` -> `kedaluwarsa`, `pending` -> `belum_bayar`.

### POST `/api/v1/payments/:orderId/simulate` (publik, **hanya mode simulasi**)

Request `{ "result": "berhasil" | "gagal" | "kedaluwarsa" }`. Saat Midtrans aktif -> 403
(gunakan simulator resmi https://simulator.sandbox.midtrans.com/ untuk QRIS sandbox).

---

## 7. Autentikasi staf

### POST `/api/v1/auth/login`

Request `{ "username": "owner", "password": "..." }` -> 200
`{ "data": { "token": "<JWT>", "expiresIn": "12h", "user": { "username": "owner", "role": "owner" } } }`.
Salah -> 401. Terlalu banyak percobaan -> 429. Akun dibaca dari environment variable (`OWNER_*`, `KASIR_*`), tidak
disimpan di repositori.

### GET `/api/v1/auth/me` (staf) -> `{ "data": { "username": "owner", "role": "owner" } }`

---

## 8. Rekap Penjualan (staf)

### GET `/api/v1/reports/summary?startDate=2026-10-01&endDate=2026-10-31&source=all`

Default `startDate = endDate = hari ini (WIB)`; `source` = `all` | `app` | `dummy`.

```json
{
  "data": {
    "startDate": "2026-10-01", "endDate": "2026-10-31", "source": "all",
    "totalTransactions": 2767, "totalSales": 55876000, "totalItems": 6540, "averageOrderValue": 20194,
    "topMenu": [ { "menuId": 1, "code": "M01", "name": "Soto Ayam Nasi", "quantity": 1084, "sales": 10840000 } ],
    "byHour": [ { "hour": 9, "transactions": 820, "sales": 16500000 } ],
    "byPaymentMethod": [ { "method": "qris", "transactions": 1500, "sales": 30000000 } ],
    "dataSources": { "app": 12, "dummy": 2755 }
  }
}
```

Jika belum ada transaksi: angka 0 dan daftar kosong (bukan error). `dataSources.dummy > 0` wajib ditampilkan sebagai
label **"termasuk data dummy"** di front-end (aturan Data Science).

### GET `/api/v1/reports/transactions.csv?startDate=&endDate=&source=`

Unduhan CSV berformat sama dengan `data-science/data/transactions_flat.csv` (1 baris per item), bisa langsung diunggah
ke dashboard Streamlit.

---

## 9. Layanan AI lewat back-end (staf, khusus halaman owner/admin)

Back-end meneruskan ke layanan FastAPI (`AI_SERVICE_URL`) dengan header `X-API-Key` (`AI_SERVICE_KEY`). API key dan URL
layanan **tidak pernah** dikirim ke browser. Setiap hasil (berhasil/gagal) disimpan ke tabel `ai_logs`.

| Endpoint back-end | Diteruskan ke layanan AI | Respons 200 |
|---|---|---|
| `GET /api/v1/ai/sentiment/reviews` | `GET /api/v1/sentiment/reviews` | `{ data: { total, ringkasan, persentase, reviews[], catatan }, model }` |
| `POST /api/v1/ai/sentiment/predict` `{ text }` | `POST /api/v1/sentiment/predict` | `{ data: { label, confidence, scores }, model }` |
| `POST /api/v1/ai/chatbot` `{ message, history? }` | `POST /api/v1/chatbot/ask` | `{ data: { answer, toolsUsed, offTopic } }` |
| `GET /api/v1/ai/history?type=chatbot\|sentiment&limit=20` | - (dari database) | `{ data: [ { id, type, input, output, status, durationMs, createdAt } ] }` |

Validasi di back-end: `text` 1-1000 karakter, `message` 1-500 karakter, `history` maks 10 giliran.
Kegagalan layanan AI dipetakan ke 503 `AI_UNAVAILABLE`, 504 `AI_TIMEOUT`, 429 `AI_QUOTA_EXCEEDED` dengan pesan yang
dapat langsung ditampilkan (contoh: "Asisten bisnis sedang tidak tersedia. Silakan coba lagi beberapa saat lagi.").

---

## 10. Skema database (dibagikan ke Gen AI & Data Science)

Nama tabel/kolom `orders` dan `order_items` **sengaja sama** dengan `data-science/data/data_dictionary.csv`, sehingga
chatbot (`gen-ai/.../chatbot/repository.py`) dan dashboard Streamlit dapat membaca database aplikasi secara langsung.

| Tabel | Kolom utama |
|---|---|
| `menu_items` | `id`, `code`, `name`, `category`, `variant`, `description`, `price`, `is_available`, `temperature_options` |
| `orders` | `order_id` (PK), `order_datetime`, `table_number`, `payment_method`, `payment_status`, `total_items`, `total_price`, `queue_length`, `wait_time_minutes`, `order_status`, `data_source` (`app`/`dummy`), `queue_number`, `note`, `paid_at`, `completed_at`, `updated_at` |
| `order_items` | `id`, `order_id`, `menu_id` (kode `M01`), `menu_item`, `category`, `quantity`, `unit_price`, `subtotal`, `temperature` |
| `order_status_history` | `id`, `order_id`, `status`, `changed_at`, `changed_by` |
| `payments` | `id`, `order_id`, `attempt`, `provider`, `provider_order_id`, `status`, `amount`, `qr_string`, `qr_url`, `expires_at`, `paid_at`, `raw_response` |
| `ai_logs` | `id`, `type`, `input`, `output`, `status`, `duration_ms`, `created_at`, `username` |

Waktu disimpan sebagai waktu lokal WIB `YYYY-MM-DD HH:mm:ss` (sama dengan data dummy DS). Data dummy DS dapat dimuat
dengan `npm run db:seed:dummy` dan selalu berlabel `data_source = 'dummy'`.

---

## 11. Keputusan atas pertanyaan terbuka v0.1

| No | Pertanyaan | Keputusan |
|---|---|---|
| 1 | Status 3 atau 4? | **3** (Diterima, Diproses, Selesai) sesuai Project Brief & skenario uji |
| 2 | Kategori Tambahan? | **Dipisah** (Makanan / Tambahan / Minuman) |
| 3 | Login kasir/admin? | **Ya**, login sederhana JWT; akun dari environment variable |
| 4 | AI di halaman pelanggan atau owner? | **Owner/admin saja**; halaman pelanggan tanpa fitur AI |
| 5 | Database & tipe ID? | PostgreSQL (Neon); ID pesanan string `ORD-YYYYMMDD-nnnnn` |
| 6 | Nomor antrean kapan? | **Saat pesanan dibuat**, reset harian |
| 7 | Endpoint AI | Bagian 9 + kontrak FastAPI |
| 8 | Format data dashboard | Tabel `orders`/`order_items` (Bagian 10) atau CSV `transactions.csv` |

## 12. Cara menguji

Pengujian otomatis: `cd backend && npm test` (node:test + supertest, SQLite in-memory). Uji manual Postman: tiap endpoint
diuji 4 kondisi (valid 2xx, field kurang 400, tipe salah 400, data tidak ada 404). Skenario lengkap:
[`docs/TESTING.md`](TESTING.md).
