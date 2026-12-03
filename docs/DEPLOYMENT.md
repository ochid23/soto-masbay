# Panduan Deployment Gratis (Free Tier) — Soto MasBay

Seluruh layanan dapat di-deploy menggunakan layanan **gratis / free tier** sesuai checklist Capstone Playbook.

## Opsi Tercepat: Deploy Semua 4 Layanan Sekaligus di Render (1 Klik Blueprint)

`render.yaml` di root repositori sudah dikonfigurasi untuk men-deploy **Front-End + Back-End + Gen AI + Dasbor Streamlit sekaligus** dan menyambungkan URL antar-layanan serta `INTERNAL_API_KEY` secara otomatis:

1. Buka [dashboard.render.com](https://dashboard.render.com) -> **New -> Blueprint** -> pilih repo GitHub tim.
2. Render akan menampilkan 4 layanan (`soto-masbay-frontend`, `soto-masbay-backend`, `soto-masbay-ai`, `soto-masbay-dashboard`) + 1 env group (`soto-masbay-shared`).
3. Isi variabel yang diminta:
   - `DATABASE_URL` (cukup 1x di `soto-masbay-shared`, ambil URI **Session Pooler** dari Supabase/Neon)
   - `OWNER_PASSWORD` & `KASIR_PASSWORD` (untuk login `/admin/login`)
   - `LLM_API_KEY` (API key OpenRouter/Gemini untuk chatbot)
   - `MIDTRANS_SERVER_KEY` (opsional — biarkan kosong untuk mode simulasi QRIS otomatis)
4. Klik **Apply**. Setelah semua selesai build, buka URL `soto-masbay-frontend`.

---

## Opsi Terpisah (Jika Ingin Front-End di Vercel/Netlify & Dasbor di Streamlit Cloud)

### 1. Database PostgreSQL — Supabase atau Neon (Free Tier)
- **Jika memakai Supabase:**
  1. Buka Dashboard Supabase -> klik **Connect** (atau **Project Settings -> Database -> Connection string -> URI**).
  2. Pilih **Session pooler** (port `5432`, mendukung IPv4 untuk Render & Streamlit Cloud) — **bukan** key `sb_publishable_...`.
  3. Salin URI (`postgresql://postgres.<ref>:<DB_PASSWORD>@aws-0-<region>.pooler.supabase.com:5432/postgres?sslmode=require`).
- **Jika memakai Neon:**
  1. Buat proyek baru di [neon.tech](https://neon.tech) (region Singapore `ap-southeast-1`) dan salin connection string PostgreSQL.
- Untuk mengisi menu & data dummy ke database dari lokal (jangan simpan URL ke GitHub):
  ```bash
  cd backend
  set DATABASE_URL=postgresql://...   # PowerShell: $env:DATABASE_URL="postgresql://..."
  npm run db:seed
  npm run db:seed:dummy               # opsional, semua baris berlabel data_source='dummy'
  ```

### 2. Layanan AI (FastAPI) & Back-End (Express) — Render (Free Tier)
1. Push repository ke GitHub (**private** sesuai aturan playbook).
2. Di [dashboard.render.com](https://dashboard.render.com), pilih **New -> Blueprint** dan pilih repo ini (otomatis membaca `render.yaml`).
3. Isi environment variable yang bertanda `sync: false`:
   - **`soto-masbay-ai`:**
     - `DATABASE_URL` = connection string Neon
     - `LLM_API_KEY` = API key OpenRouter (atau ubah `LLM_PROVIDER=gemini` dan isi Gemini API key)
     - `INTERNAL_API_KEY` = buat string rahasia acak (mis. 32 karakter)
     - `CORS_ORIGINS` = URL back-end & front-end
   - **`soto-masbay-backend`:**
     - `DATABASE_URL` = connection string Neon
     - `CORS_ORIGINS` = URL front-end Netlify/Vercel (mis. `https://soto-masbay.netlify.app`)
     - `OWNER_PASSWORD` & `KASIR_PASSWORD` = password staf untuk demo
     - `MIDTRANS_SERVER_KEY` = Server Key Midtrans Sandbox (atau biarkan kosong untuk mode simulasi)
     - `AI_SERVICE_URL` = URL publik `soto-masbay-ai` (mis. `https://soto-masbay-ai.onrender.com`)
     - `AI_SERVICE_KEY` = **nilai yang sama** dengan `INTERNAL_API_KEY` di layanan AI
4. Pastikan `/health` pada kedua layanan mengembalikan HTTP `200 OK`.
   - Jika memakai Midtrans Sandbox, atur **Payment Notification URL** di Dashboard Midtrans Sandbox ke:
     `https://<url-backend>.onrender.com/api/v1/payments/notification`

### 3. Dasbor Analitik — Streamlit Community Cloud (Free)
1. Buka [share.streamlit.io](https://share.streamlit.io) -> **New app**.
2. Pilih repo, branch `main`, dan Main file path: `data-science/streamlit_app/app.py`.
3. Pada **Advanced settings -> Secrets**, salin format dari `data-science/streamlit_app/.streamlit/secrets.toml.example` dan isi `DATABASE_URL`, `AI_SERVICE_URL`, `AI_SERVICE_KEY`.
4. Catat URL publik dasbor (mis. `https://soto-masbay.streamlit.app`).

### 4. Front-End — Netlify atau Vercel (Free)
- **Netlify:**
  - Base directory: `frontend`
  - Build command: `npm run build`
  - Publish directory: `frontend/dist` (`public/_redirects` sudah siap untuk SPA routing)
  - Environment variables:
    - `VITE_API_URL` = URL publik `soto-masbay-backend` (tanpa `/api/v1`)
    - `VITE_DASHBOARD_URL` = URL publik Streamlit (tanpa `?embed=true`, front-end menambahkan otomatis)
- **Vercel:**
  - Root directory: `frontend` (`vercel.json` sudah siap untuk SPA rewrite)
  - Environment variables sama seperti di atas.

### 5. Unggah Model ML ke Google Drive (Syarat Playbook)
1. Unggah `gen-ai/gen-ai/ml/artifacts/sentiment_model.joblib` ke Google Drive.
2. Bagikan akses **Viewer** kepada `capstone@student.devacademy.id`.
3. Tempel tautannya pada `README.md` (§5) dan `gen-ai/gen-ai/README_GENAI.md` (§3a).

### 6. Uji Chatbot dengan API Key Asli (12 Pertanyaan di Luar Konteks)
Setelah `soto-masbay-ai` aktif dengan `LLM_API_KEY` asli:
```bash
cd gen-ai/gen-ai
python scripts/uji_di_luar_konteks.py --url https://<url-ai>.onrender.com --api-key <INTERNAL_API_KEY>
```
Hasil otomatis tersimpan di `gen-ai/gen-ai/docs/HASIL_UJI_DI_LUAR_KONTEKS.md` untuk disalin ke `README_GENAI.md` §8a.
