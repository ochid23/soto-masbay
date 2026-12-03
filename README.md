# Soto MasBay — Aplikasi Pemesanan & Pembayaran Mandiri (Capstone Asah 2026 Tim A26-CS210)

Solusi digital untuk UMKM **Soto MasBay** (bidang F&B, pelanggan utama mahasiswa) yang menggabungkan aplikasi web
pemesanan & pembayaran mandiri (Full-Stack), analisis data & dasbor bisnis (Data Science), serta klasifikasi sentimen
ulasan & chatbot asisten bisnis owner (Gen AI).

---

## 1. Masalah UMKM & Solusi

- **Pengguna sasaran:**
  1. **Pelanggan (mayoritas mahasiswa):** memindai QR di meja, memilih menu, membayar mandiri (QRIS Sandbox atau tunai), dan memantau status pesanan.
  2. **Owner & kasir Soto MasBay:** mengelola antrean, memantau rekap penjualan, melihat hasil analisis sentimen ulasan pelanggan, dan bertanya rekap penjualan lewat chatbot asisten bisnis.
- **Penanganan sebelum ada solusi:** Pesanan dicatat manual dan pembayaran (tunai/QRIS) dilakukan setelah makan di satu titik kasir. Akibatnya muncul antrean saat jam ramai, risiko salah catat, pembukuan manual di spreadsheet memakan waktu, dan owner kesulitan merangkum ulasan maupun performa penjualan secara cepat.
- **Batasan desain yang disepakati:** Halaman **pelanggan** difokuskan pada alur cepat `Scan QR -> Pilih Menu -> Bayar -> Pantau Status` **tanpa fitur AI**. Seluruh fitur AI (analisis sentimen & chatbot asisten bisnis) dan dasbor analitik berada di halaman **owner/admin**.

---

## 2. Arsitektur Sistem

```
[Browser / Ponsel]
   │
   ▼
[Front-End React + Vite + Tailwind CSS + Radix UI + Axios]  (Netlify / Vercel)
   │  HTTP JSON (/api/v1/*)
   ▼
[Back-End Express.js + Joi + Knex + Midtrans Sandbox]       (Render Free Tier)
   ├──► [PostgreSQL (Neon) / SQLite lokal] ◄── dibaca langsung oleh Chatbot & Streamlit
   └──► [Layanan Gen AI FastAPI (X-API-Key)]                (Render Free Tier)
           ├── Model Sentimen (TF-IDF + LinearSVC)
           └── Chatbot Asisten Bisnis (Tool Calling -> DB, tanpa RAG, OpenRouter/Gemini API)

[Dasbor Analitik Streamlit] (Streamlit Community Cloud, disematkan via ?embed=true di /admin/dasbor)
```

---

## 3. Struktur Folder

```
.
├── backend/                 # Express.js REST API (/api/v1/*), Joi, Knex (PostgreSQL/SQLite), Midtrans Sandbox, proxy AI
├── frontend/                # React 19 + Vite 8 + Tailwind CSS v4 + Radix UI + Axios (halaman pelanggan & /admin)
├── data-science/            # Wrangling, notebook analisis tereksekusi, data dictionary, dasbor Streamlit
├── gen-ai/gen-ai/           # Preprocessing, training & evaluasi model sentimen, FastAPI + chatbot tool calling
├── sentimen-masbay/         # Dataset ulasan asli Google Maps teranonimisasi & kerangka evaluasi sentimen
├── docs/                    # api-contract.md, DEPLOYMENT.md, TESTING.md, PROJECT_BRIEF_DRAF.md
└── render.yaml              # Blueprint Render Free Tier (Back-End + Layanan Gen AI)
```

---

## 4. Setup Environment & Cara Menjalankan Lokal

> **Keamanan:** Jangan pernah meng-commit berkas `.env` atau kredensial asli. Gunakan `.env.example` di tiap folder sebagai template.

### A. Back-End (Express — Port `3000`)
```bash
cd backend
npm install
copy .env.example .env       # Linux/macOS: cp .env.example .env
npm run db:seed:dummy        # (opsional) muat 5.763 transaksi dummy Data Science berlabel data_source='dummy'
npm run dev                  # http://localhost:3000 (health: /health)
```

### B. Layanan Gen AI (FastAPI — Port `8000`)
```bash
cd gen-ai/gen-ai
python -m venv .venv
.venv\Scripts\activate       # Linux/macOS: source .venv/bin/activate
pip install -r requirements.txt
copy .env.example .env       # isi LLM_API_KEY (OpenRouter/Gemini) dan samakan INTERNAL_API_KEY dengan AI_SERVICE_KEY
uvicorn service.app.main:app --host 0.0.0.0 --port 8000
# Dokumentasi interaktif Swagger: http://localhost:8000/docs
```

### C. Front-End (React + Vite — Port `5173`)
```bash
cd frontend
npm install
copy .env.example .env       # VITE_API_URL=http://localhost:3000
npm run dev                  # http://localhost:5173  (panel staf: /admin/login)
```

### D. Dasbor Data Science (Streamlit — Port `8501`)
```bash
cd data-science
pip install -r streamlit_app/requirements.txt
streamlit run streamlit_app/app.py
```

---

## 5. Tautan Model ML (Syarat Capstone Playbook)

Sesuai ketentuan Capstone Playbook, file model terlatih diunggah ke Google Drive pribadi dengan akses lihat & unduh untuk akun `capstone@student.devacademy.id`:

| Berkas | Tautan Google Drive | Cara Memuat |
|---|---|---|
| `gen-ai/gen-ai/ml/artifacts/sentiment_model.joblib` (Pipeline Preprocessing + TF-IDF + LinearSVC, ±0,36 MB) | **[TODO: tempel tautan Google Drive yang dibagikan ke `capstone@student.devacademy.id`]** | `joblib.load("sentiment_model.joblib")` lalu `model.predict(["teks ulasan"])` (dengan `PYTHONPATH=gen-ai/gen-ai`) |

Model juga dapat dilatih ulang kapan saja lewat `python -m ml.train_evaluate` di folder `gen-ai/gen-ai`.

---

## 6. Ringkasan Model AI & Analisis Data Science

### Evaluasi Model Sentimen (Gen AI — Data Uji Terpisah, n = 1.282)
Detail lengkap di [`gen-ai/gen-ai/README_GENAI.md`](gen-ai/gen-ai/README_GENAI.md).

| Model | Accuracy | F1 Macro | Recall Negatif | Precision Negatif |
|---|---:|---:|---:|---:|
| Baseline (kelas mayoritas) | 0.8947 | 0.4722 | 0.0000 | 0.0000 |
| SVM default | 0.9306 | 0.7702 | 0.4519 | 0.8026 |
| **SVM tuned (`C=0.5`, `class_weight=balanced`) — Terpilih** | **0.9329** | **0.8184** | **0.6593** | **0.6899** |
| Random Forest default | 0.9158 | 0.6442 | 0.2000 | 1.0000 |
| Random Forest tuned | 0.9360 | 0.7994 | 0.5259 | 0.7978 |
| SVM tuned + augmentasi | 0.9321 | 0.8065 | 0.6000 | 0.7105 |

**Alasan pemilihan:** **LinearSVC tuned** unggul pada F1 macro (0,8184 vs 0,7994), cross-validation 5-fold (0,808 ± 0,025 vs 0,766 ± 0,014), dan recall kelas negatif jauh lebih tinggi (0,6593 vs 0,5259 — penting agar keluhan pelanggan tidak terlewat owner). Augmentasi acak menurunkan performa sehingga tidak dipakai pada model final.

### Temuan Utama Data Science (Data Dummy 1 Sep – 31 Okt 2026)
Detail lengkap di [`data-science/notebooks/analisis_penjualan_soto_masbay.ipynb`](data-science/notebooks/analisis_penjualan_soto_masbay.ipynb) dan [`data-science/docs/TEMUAN_DAN_REKOMENDASI.md`](data-science/docs/TEMUAN_DAN_REKOMENDASI.md).

- **Total 61 hari (data dummy):** 5.545 transaksi berhasil, penjualan **Rp111.944.000**, AOV **Rp20.188**. Bulan Oktober 2026: **2.767 transaksi** (**Rp55.876.000**).
- **Menu terlaris:** Soto Ayam Nasi (2.221 porsi), Teh Manis (1.754 gelas), Soto Ayam Pisah (1.687 porsi).
- **Jam puncak:** 09.00–10.59 WIB (59,92% transaksi); hari kuliah +58,1% dibanding akhir pekan.
- **QRIS vs Tunai:** 52,86% QRIS vs 46,15% Tunai; 6,72% pesanan QRIS (211 transaksi) gagal/kedaluwarsa -> perlu alur "Buat QR Baru" yang mudah.
- **Keterbatasan:** Seluruh analisis penjualan memakai data dummy; hasil menunjukkan sistem analitik bekerja dan belum menggambarkan operasional nyata warung.

---

## 7. Sumber Dataset, Library & API

| Item | Jenis | Sumber / Lisensi | Keterangan |
|---|---|---|---|
| Daftar menu & harga Soto MasBay (14 item) | Primer UMKM | Diizinkan langsung oleh owner Soto MasBay | Teks menu, harga resmi, jam operasional; tanpa data pelanggan |
| Transaksi penjualan (`data-science/data/`) | Dummy / Sintetis | Dibuat tim DS (`scripts/generate_dummy_data.py`, seed tetap) | Diberi label `data_source = 'dummy'` di CSV, DB, rekap, dan dasbor |
| Ulasan Google Maps Soto MasBay (31 berteks) | Publik (Asli) | Google Maps Reviews Scraper (25 Nov 2026), dianonimkan | Nama, foto, ID reviewer dibuang; 31/31 positif |
| SmSA (IndoNLU) subset kuliner (6.372 ulasan) | Publik (Asli) | [indobenchmark/indonlu](https://github.com/indobenchmark/indonlu) (Wilie dkk., 2020) | Pelengkap kelas negatif untuk model sentimen |
| Midtrans Sandbox Core API | API Sandbox | Midtrans | Mode simulasi QRIS otomatis aktif jika server key belum diisi |
| OpenRouter / Google Gemini API | API Proprietary | OpenRouter / Google | Digunakan oleh chatbot asisten bisnis (tool calling) |
| Library utama | Open-Source | React, Vite, Tailwind CSS, Radix UI, Axios, Express, Joi, Knex, FastAPI, scikit-learn, pandas, Streamlit, Altair | Lihat `package.json` dan `requirements.txt` di tiap folder |

---

## 8. Pengujian & Deployment

- **Ringkasan hasil pengujian otomatis (63 tes lulus + uji integrasi E2E):** [`docs/TESTING.md`](docs/TESTING.md)
- **Panduan deploy gratis (Neon + Render + Streamlit Cloud + Netlify/Vercel):** [`docs/DEPLOYMENT.md`](docs/DEPLOYMENT.md)
- **Kontrak API final (v1.0):** [`docs/api-contract.md`](docs/api-contract.md)
- **Draf isian Project Brief siap salin:** [`docs/PROJECT_BRIEF_DRAF.md`](docs/PROJECT_BRIEF_DRAF.md)
- **Dokumentasi per Learning Path:**
  - Full-Stack: [`backend/README.md`](backend/README.md) & [`frontend/README.md`](frontend/README.md)
  - Data Science: [`data-science/README_DS.md`](data-science/README_DS.md)
  - Gen AI: [`gen-ai/gen-ai/README_GENAI.md`](gen-ai/gen-ai/README_GENAI.md) & [`gen-ai/gen-ai/docs/CHECKLIST_GENAI.md`](gen-ai/gen-ai/docs/CHECKLIST_GENAI.md)
