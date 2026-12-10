# Kontrak Layanan AI — Bagian 7 (`api-contract.md`)
**Tim A26-CS210 — Soto MasBay (Learning Path Gen AI)**
**Melengkapi:** `HANDOFF_DS_KE_TIM.md` §4 (A1, A2, A3, A4)

Semua endpoint dilayani oleh service FastAPI di folder `gen-ai/gen-ai/` (live: `https://soto-masbay.vercel.app`, dokumentasi Swagger: `/docs`).
Jika environment variable `INTERNAL_API_KEY` diisi, setiap request wajib menyertakan header `X-API-Key: <kunci>`.

---

## 7.1 Estimasi Waktu Tunggu Pesanan (A1)

Dipanggil oleh Back-End saat pesanan masuk antrean (status pembayaran `lunas`).
- **Batas timeout yang disarankan di Back-End:** `3000 ms` (3 detik).
- **Perilaku fallback saat layanan AI tidak dapat dijangkau / timeout:** Back-End **tidak boleh menggagalkan pesanan**; gunakan estimasi default **`10.0` menit** (`estimatedMinutes: 10.0`).

### Endpoint
`POST /predict/wait-time` *(alias: `POST /api/v1/predict/wait-time`)*

### Request Body
```json
{
  "queueLength": 5,
  "totalItems": 3,
  "hour": 10,
  "isWeekend": false
}
```
Aturan validasi:
- `queueLength`: integer `>= 0`
- `totalItems`: integer `>= 1`
- `hour`: integer `0..23` (jam di luar `8..13` tetap diterima dengan catatan keterbatasan di field `note`)
- `isWeekend`: boolean (`true` / `false`)

### Response `200 OK`
```json
{
  "estimatedMinutes": 8.2,
  "modelVersion": "v1",
  "model": "Ridge",
  "isDummyModel": true,
  "note": null
}
```

### Response `400 Bad Request`
```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Input tidak valid (queueLength: Input should be greater than or equal to 0)."
  }
}
```

---

## 7.2 Analisis Sentimen Ulasan & Keluaran Dashboard DS (A2)

### a) Prediksi Sentimen Tunggal & Batch
- `POST /api/v1/sentiment/predict` → `{ "text": "Sotonya enak, kuah segar!" }`
- `POST /api/v1/sentiment/predict-batch` → `{ "texts": ["...", "..."] }` (maks. 200 item)
- `GET /api/v1/sentiment/reviews` → ringkasan proporsi + daftar ulasan Google Maps Soto MasBay (khusus halaman owner).

### b) Keluaran Terstruktur untuk Tab "Ulasan Pelanggan" Dashboard Streamlit DS
- **File statis di repository:** `gen-ai/gen-ai/data/sentiment_dashboard_output.csv` (dapat di-regenerate via `python ml/export_sentiment_dashboard.py`)
- **Endpoint live:**
  - `GET /api/v1/sentiment/dashboard-reviews` → JSON `{ "data": [...], "total": 31, "model": "LinearSVC" }`
  - `GET /api/v1/sentiment/dashboard-reviews?format=csv` → langsung mengembalikan `text/csv`

Kolom keluaran (nol PII — tanpa nama pengulas, tautan profil, atau foto):
| Kolom | Tipe | Keterangan |
|---|---|---|
| `review_date` | string (`YYYY-MM-DD`) | Tanggal ulasan Google Maps |
| `sentiment` | string | `positif` atau `negatif` |
| `confidence` | float (`0..1`) | Skor keyakinan relatif model LinearSVC |
| `aspect` | string | `Rasa`, `Harga`, `Pelayanan`, `Antrean/Waktu Tunggu`, `Tempat`, atau `Lainnya` |
| `review_text` | string | Teks ulasan tanpa identitas pengulas |

> **Peringatan Analisis:** Insight ulasan pelanggan **tidak boleh** dikaitkan dengan data transaksi dummy DS.

---

## 7.3 Asisten Rekomendasi Menu + Cadangan Berbasis Aturan (A3)

### Endpoint
`POST /recommend/menu` *(alias: `POST /api/v1/recommend/menu`)*

### Request Body
```json
{
  "message": "Rekomendasi menu tidak pedas dengan budget 15 ribu",
  "availableMenuIds": [1, 2, 3, 4, 7, 10, 11, 14],
  "maxBudget": 15000
}
```
- `availableMenuIds` opsional; jika dikirim oleh Back-End dari `GET /api/v1/menu` (`isAvailable: true`), asisten **hanya** merekomendasikan ID menu yang ada di daftar tersebut.
- `maxBudget` opsional; jika tidak diisi, parser otomatis mengekstrak angka budget dari teks `message` (misal `"15 ribu"`, `"15rb"`, `"Rp 15000"`).

### Response `200 OK`
```json
{
  "answer": "Berikut rekomendasi kombinasi menu tersedia dari Soto MasBay:\n- **Soto Ayam Nasi** (Makanan) — Rp10,000\n- **Teh Manis** (Minuman) — Rp3,000\n- **+ Ceker** (Tambahan) — Rp1,000\n\nSemua menu soto bawaan di Soto MasBay disajikan kuah gurih tidak pedas (sambal terpisah; atribut rasa menunggu konfirmasi akhir owner). Total paket: **Rp14,000** (masih hemat Rp1,000 dari budget Rp15,000).",
  "recommendedItems": [
    { "id": 1, "code": "M01", "name": "Soto Ayam Nasi", "category": "Makanan", "price": 10000 },
    { "id": 10, "code": "M10", "name": "Teh Manis", "category": "Minuman", "price": 3000 },
    { "id": 7, "code": "M07", "name": "+ Ceker", "category": "Tambahan", "price": 1000 }
  ],
  "totalPrice": 14000,
  "fallback": true,
  "offTopic": false
}
```
- **Perilaku fallback:** Jika API generatif gagal, timeout, atau kuota habis, endpoint otomatis beralih ke rekomendasi berbasis aturan (`fallback: true`, tetap `200 OK`).
- **Pertanyaan di luar topik menu:** Mengembalikan `200 OK` dengan `offTopic: true`, `recommendedItems: []`, dan pesan penolakan sopan.
- **Pesan kosong:** Mengembalikan `400 VALIDATION_ERROR`.

---

## 7.4 Chatbot Asisten Bisnis Owner (Tool Calling, Tanpa RAG)

- `POST /api/v1/chatbot/ask` → `{ "message": "Menu apa yang paling laris bulan Oktober 2026?", "history": [] }`
- Khusus halaman **Owner** (dilindungi JWT `role: owner` di Back-End).
- Memanggil 5 tool database SQL langsung (`get_data_range`, `get_sales_summary`, `get_top_menu`, `get_sales_by_hour`, `get_payment_breakdown`).
- Kode galat standar: `400 VALIDATION_ERROR`, `401 UNAUTHORIZED`, `429 LLM_QUOTA_EXCEEDED`, `503 LLM_UNAVAILABLE`, `504 LLM_TIMEOUT`.
