# Kontrak API Layanan AI (untuk tim Full-Stack & Data Science)

Status: **Disepakati bersama Full-Stack** — selaras dengan kontrak back-end Express di [`docs/api-contract.md`](../../../docs/api-contract.md) §9–§10.

Base URL lokal: `http://localhost:8000` · Dokumentasi interaktif Swagger/OpenAPI: `/docs`
Jika `INTERNAL_API_KEY` diisi di server AI, semua `/api/v1/*` wajib header `X-API-Key: <nilai>`.
**Simpan key di environment variable back-end (`AI_SERVICE_KEY`), jangan di front-end maupun repositori.**

## Format Galat dan Pemetaan ke Back-end Express

Format galat (semua endpoint layanan AI):
```json
{ "error": { "code": "VALIDATION_ERROR", "message": "Input tidak valid (text: ...)." } }
```

| HTTP AI | `error.code` (FastAPI) | Pemetaan di Back-end Express (`docs/api-contract.md` §9) | Arti & pesan ke owner |
|---|---|---|---|
| `400` | `VALIDATION_ERROR` | `400 VALIDATION_ERROR` | Input kosong / bukan teks / melebihi batas panjang |
| `401` | `UNAUTHORIZED` | `503 AI_UNAVAILABLE` (internal) | Header `X-API-Key` salah atau tidak ada |
| `429` | `LLM_QUOTA_EXCEEDED` | `429 AI_QUOTA_EXCEEDED` | Kuota gratis / batas permintaan API LLM habis → teruskan `error.message` ("Kuota gratis layanan AI sedang habis. Silakan coba lagi beberapa saat lagi.") |
| `503` | `MODEL_UNAVAILABLE` / `DATA_UNAVAILABLE` / `LLM_UNAVAILABLE` | `503 AI_UNAVAILABLE` | Model, dataset, kunci API LLM tidak valid (401/403), galat jaringan, atau 5xx dari penyedia LLM → teruskan `error.message` |
| `504` | `LLM_TIMEOUT` | `504 AI_TIMEOUT` | API LLM terlalu lama merespons (`httpx.TimeoutException` / HTTP 408 / 504) → teruskan `error.message` |

---

## GET `/health`
Endpoint ringan untuk health check platform hosting (tanpa query database maupun panggilan LLM):
```json
{ "status": "ok", "model_loaded": true, "model": "LinearSVC" }
```

## POST `/api/v1/sentiment/predict`
```json
// request
{ "text": "Sotonya enak banget, murah, pelayanan ramah!" }
// 200
{ "data": { "label": "positif", "confidence": 0.81, "scores": { "negatif": 0.19, "positif": 0.81 } }, "model": "LinearSVC" }
```
`text`: string 1–1000 karakter. `confidence` = skor relatif 0–1 (bukan probabilitas terkalibrasi).

## POST `/api/v1/sentiment/predict-batch`
`{ "texts": ["...", "..."] }` (1–200 teks) → `{ "data": [ {label, confidence, scores}, ... ], "model": "LinearSVC" }`

## GET `/api/v1/sentiment/reviews` ← untuk panel sentimen di dashboard owner
```json
{
  "data": {
    "total": 31,
    "ringkasan": { "positif": 31, "negatif": 0 },
    "persentase": { "positif": 100.0, "negatif": 0.0 },
    "reviews": [
      { "id": 1, "tanggal": "2026-11-18", "ulasan": "...", "sentimen": "positif", "confidence": 0.64 }
    ],
    "catatan": "Ulasan asli Google Maps Soto MasBay; nama/ID reviewer tidak disertakan."
  },
  "model": "LinearSVC"
}
```

## POST `/api/v1/chatbot/ask` ← hanya dipanggil dari halaman owner/admin lewat back-end
```json
// request (history opsional, maks 10 giliran; role: user|assistant)
{ "message": "Menu apa yang paling laris bulan Oktober?", "history": [] }
// 200
{ "answer": "Soto Ayam Nasi paling laris (1.084 porsi) ...", "tools_used": ["get_top_menu"], "off_topic": false }
```
- Pesan kosong / >500 karakter → `400 VALIDATION_ERROR`.
- Kuota LLM habis → `429 LLM_QUOTA_EXCEEDED`.
- LLM timeout → `504 LLM_TIMEOUT`.
- LLM tidak tersedia / API key salah / 5xx / jaringan mati → `503 LLM_UNAVAILABLE`.

---

## Contoh pemanggilan dari back-end Express (Axios)
```js
const ai = axios.create({
  baseURL: process.env.AI_SERVICE_URL,
  timeout: 35000,
  headers: { "X-API-Key": process.env.AI_SERVICE_KEY },
});
const { data } = await ai.get("/api/v1/sentiment/reviews");
try {
  const r = await ai.post("/api/v1/chatbot/ask", { message, history });
  // r.data -> { answer, tools_used, off_topic }
} catch (e) {
  const status = e.response?.status;
  const msg = e.response?.data?.error?.message ?? "Layanan AI sedang tidak tersedia.";
  // petakan 429 -> AI_QUOTA_EXCEEDED, 504 -> AI_TIMEOUT, lainnya -> 503 AI_UNAVAILABLE
}
```

## Kesepakatan Integrasi dengan Full-Stack & Data Science
1. **Database**: chatbot membaca langsung tabel `orders` dan `order_items` milik back-end (Neon PostgreSQL di produksi, SQLite di lokal) sesuai skema `docs/api-contract.md` §10:
   - `orders`: `order_id, order_datetime, payment_method, payment_status, order_status` (kolom tambahan seperti `data_source, queue_number, note, paid_at, completed_at, updated_at` aman dibiarkan).
   - `order_items`: `order_id, menu_item, category, quantity, subtotal` (kolom tambahan seperti `id, menu_id, unit_price, temperature` aman dibiarkan).
   - `order_datetime` bertipe `timestamp without time zone` (WIB) di PostgreSQL dan `TEXT` (`YYYY-MM-DD HH:MM:SS`) di SQLite; keduanya didukung otomatis.
   - `DATABASE_URL` berawalan `postgres://` dinormalisasi otomatis ke `postgresql://` dengan tetap menjaga `?sslmode=require`.
   - Hanya `payment_status = 'Berhasil'` yang dihitung sebagai penjualan (`Menunggu`, `Gagal`, `Kedaluwarsa` tidak dihitung).
   - Gunakan **akun database read-only** untuk layanan AI di produksi.
2. **Keamanan**: alur wajib `browser owner → back-end Express (JWT staf) → layanan AI (X-API-Key)`. Jangan expose URL/key layanan AI ke browser.
3. **Deployment**: gunakan `Dockerfile` atau Python 3.12 di Render; set env dari `.env.example` dan `CORS_ORIGINS`.
4. **Dashboard Streamlit (tim DS)**: dapat membaca `GET /api/v1/sentiment/reviews` untuk ringkasan sentimen.
