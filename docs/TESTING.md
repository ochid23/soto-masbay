# Ringkasan Pengujian Otomatis & Manual — Soto MasBay (Tim A26-CS210)

## 1. Hasil Pengujian Otomatis (Terverifikasi)

| Modul | Perintah | Hasil | Cakupan Utama |
|---|---|---|---|
| **Back-End Express** | `cd backend && npm test` | **10/10 PASSED** | `/health`, 14 menu, login/JWT 401, validasi Joi 400 (keranjang kosong, qty <= 0), alur QRIS simulasi (gagal -> retry -> lunas), status berurutan + tolak lompat 409, konfirmasi tunai + tolak ganda 409, toggle menu habis, rekap & CSV, proxy AI + `ai_logs` + error 503/429, verifikasi signature SHA-512 Midtrans |
| **Back-End Seeder** | `cd backend && npm run db:seed:dummy` | **PASSED** | Memuat 5.763 pesanan & 13.627 item dummy dengan label `data_source = 'dummy'` |
| **Front-End React** | `cd frontend && npm run lint && npm run build` | **PASSED** (0 error, 0 warning) | Migrasi Tailwind CSS v4 + Radix UI + Axios; build produksi `dist/` sukses |
| **Data Science (Notebook)** | `nbclient` pada `analisis_penjualan_soto_masbay.ipynb` | **12/12 cell PASSED** (0 error) | Wrangling, 7 grafik, validasi 4 lapis (Oktober 2026 = 2.767 tx, Rp55.876.000) |
| **Data Science (Dasbor)** | `cd data-science && pytest` + HTTP probe Streamlit | **8/8 PASSED** + HTTP `200` | Validasi CSV (kosong/kolom hilang/tanggal invalid), KPI, join SQLAlchemy, fallback sentimen, `/_stcore/health` & `/?embed=true` |
| **Gen AI (Model & FastAPI)** | `cd gen-ai/gen-ai && pytest -q` | **45/45 PASSED** | Preprocessing, model sentimen, normalisasi PostgreSQL, skema DB back-end (`Menunggu` tidak terhitung), error 429/503/504, prompt & few-shot, skrip uji 12 pertanyaan off-topic, `/docs` |
| **Integrasi Live End-to-End** | Express (`:3011`) + FastAPI (`:8011`) bersamaan | **ALL PASSED** | Pesanan -> QRIS simulasi -> status -> rekap/CSV -> proxy sentimen live (31/31 positif + prediksi positif & negatif) -> fallback chatbot 503 -> tercatat di `ai_logs` |

## 2. Daftar Uji Manual Setelah Deployment Online

1. **Uji responsivitas ponsel & browser:** buka tautan Netlify/Vercel di ponsel (Chrome/Safari) dan desktop, jalankan alur `/?meja=5` -> pilih menu -> keranjang -> bayar -> status.
2. **Uji Midtrans Sandbox (jika Server Key diisi):** gunakan [Midtrans Sandbox Simulator](https://simulator.sandbox.midtrans.com/) untuk QRIS berhasil, gagal, dan kedaluwarsa.
3. **Uji Chatbot dengan API Key asli:** jalankan `python scripts/uji_di_luar_konteks.py` dan uji pertanyaan penjualan ("Berapa total penjualan Oktober 2026?" -> cocokkan dengan Rp55.876.000 & 2.767 transaksi).
4. **Uji unggah CSV di Streamlit Cloud:** unduh CSV dari `/admin/rekap` ("Unduh CSV") lalu unggah ke dasbor Streamlit, serta uji file kosong/format salah.
