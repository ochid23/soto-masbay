# Data Science — Soto MasBay (Tim A26-CS210, Asah 2026)

Folder ini berisi seluruh artefak Learning Path **Data Science** untuk proyek Capstone **Soto MasBay** (aplikasi web *self-ordering* & pembayaran QRIS/Tunai untuk UMKM kuliner sekitar kampus): dataset & kamus data, skrip pembangkitan & *data wrangling*, notebook analisis tereksekusi, temuan & rekomendasi bisnis, serta **Dashboard Bisnis Interaktif (Streamlit)** yang terintegrasi dengan aplikasi web tim.

> **Peringatan Transparansi Data:** Seluruh data transaksi (`orders_*.csv`, `order_items_*.csv`, `transactions_flat.csv`) adalah **DATA DUMMY** (simulasi buatan tim DS untuk periode **1 September – 31 Oktober 2026** menggunakan daftar menu & harga resmi Soto MasBay serta asumsi operasional tim). Data transaksi ini **BUKAN** data operasional nyata UMKM dan selalu dilabeli `data_source = dummy`. Data ulasan **ASLI** pelanggan berasal dari 31 ulasan Google Maps Soto MasBay yang telah dianonimkan di [`../gen-ai/gen-ai/data/masbay_reviews_labeled.csv`](../gen-ai/gen-ai/data/masbay_reviews_labeled.csv).

---

## 1. Masalah UMKM & Peran Data dalam Solusi

**Masalah UMKM Soto MasBay:**
- Pencatatan pesanan dan pembukuan masih dilakukan secara manual sehingga pemilik sulit memantau omzet, menu terlaris, dan performa metode pembayaran secara cepat.
- Terjadi lonjakan antrean pada jam kuliah pagi–menjelang siang yang meningkatkan waktu tunggu pelanggan.
- Dagangan sering habis sebelum jam operasional berakhir tanpa catatan pola waktu habis yang terukur.
- Pembayaran non-tunai (QRIS) belum memiliki pelacakan status gagal/kedaluwarsa yang terintegrasi.

**Peran Data Science dalam Solusi Tim:**
1. Menyusun **skema & kamus data bersama** (`data/data_dictionary.csv`) yang digunakan secara konsisten oleh Back-End (`orders`, `order_items`), Dashboard Streamlit, dan Chatbot Gen AI.
2. Menjalankan **Data Wrangling & Validasi** untuk menjamin kualitas serta ketepatan perhitungan bisnis sebelum dipakai di aplikasi.
3. Menghasilkan **analisis & rekomendasi bisnis** berbasis 8 pertanyaan bisnis utama pada notebook tereksekusi.
4. Membangun **Dashboard Bisnis Streamlit** yang dapat di-*embed* (`?embed=true`) di halaman owner aplikasi web, mendukung unggah CSV, koneksi langsung ke database aplikasi (`DATABASE_URL`), dan panel ringkasan sentimen dari layanan Gen AI.

---

## 2. Pertanyaan Bisnis

Seluruh 8 pertanyaan bisnis dirinci di [`docs/INDIKATOR_DAN_FILTER_DASHBOARD.md`](docs/INDIKATOR_DAN_FILTER_DASHBOARD.md) dan dijawab lengkap di [`notebooks/analisis_penjualan_soto_masbay.ipynb`](notebooks/analisis_penjualan_soto_masbay.ipynb):
1. Berapa total penjualan, jumlah transaksi, dan rata-rata nilai pesanan?
2. Menu apa yang paling laris dan paling sedikit terjual?
3. Jam apa yang paling ramai? *(uji hipotesis puncak 09.00–11.00 WIB)*
4. Hari apa yang paling ramai? *(hari kuliah vs akhir pekan)*
5. QRIS atau Tunai yang lebih sering dipakai?
6. Seberapa sering pembayaran QRIS gagal atau kedaluwarsa?
7. Bagaimana panjang antrean memengaruhi waktu tunggu pesanan?
8. Seberapa cepat dagangan habis setiap harinya? *(uji hipotesis sebelum 13.00 WIB)*

*Aturan konsisten lintas tim:* total penjualan, transaksi berhasil, item terjual, dan AOV **hanya** menghitung pesanan dengan `payment_status = Berhasil`.

---

## 3. Ringkasan Data Wrangling

Pipeline wrangling dijalankan oleh [`scripts/clean_data.py`](scripts/clean_data.py) dari data mentah hasil [`scripts/generate_dummy_data.py`](scripts/generate_dummy_data.py) (`SEED=42`), dengan log otomatis di [`docs/wrangling_log.md`](docs/wrangling_log.md):
- **Baris awal (RAW):** `orders_raw = 5.884`, `order_items_raw = 13.750`
- **Penanganan:**
  - Duplikat `order_id` dibuang: **87 baris**
  - Kapitalisasi/spasi `payment_method` distandardisasi (`QRIS` / `Tunai`); nilai kosong diisi `'Tidak Diketahui'`: **55 baris**
  - `table_number` kosong diisi `0` (tidak tercatat): **115 baris**
  - Transaksi di luar jam jualan valid `08.00–13.59` dibuang: **34 baris**
  - Outlier `wait_time_minutes` (`<= 0` atau `> 60` menit) diubah menjadi `NaN`: **23 baris**
  - Item dengan `quantity <= 0` dibuang: **41 baris** (+ item dari pesanan yang dibuang)
  - `total_price` tidak cocok dengan jumlah `subtotal` item dihitung ulang: **67 pesanan**
- **Hasil akhir (CLEAN):** `orders_clean = 5.763`, `order_items_clean = 13.627`, `transactions_flat = 13.627`

---

## 4. Ringkasan Temuan Utama & Rekomendasi

Ringkasan lengkap tersedia di [`docs/TEMUAN_DAN_REKOMENDASI.md`](docs/TEMUAN_DAN_REKOMENDASI.md) dan [`notebooks/analisis_penjualan_soto_masbay.ipynb`](notebooks/analisis_penjualan_soto_masbay.ipynb).

**Temuan Utama (Data Dummy, 1 Sep – 31 Okt 2026):**
- **Total Penjualan Berhasil:** **Rp111.944.000** dari **5.545 transaksi** (**14.551 item terjual**; AOV **Rp20.188**; rata-rata **Rp1.835.148/hari**). Khusus **Oktober 2026**: **2.767 transaksi** dan **Rp55.876.000**.
- **Menu Terlaris vs Terendah:** Top 3 adalah **Soto Ayam Nasi** (2.221 porsi), **Teh Manis** (1.754 gelas), dan **Soto Ayam Pisah** (1.687 porsi). Volume terendah berada pada kategori **Tambahan** (`+ Kepala` 231, `+ Sayap` 313, `+ Ceker` 548) dan `Nutrisari` (471).
- **Jam & Hari Puncak:** **59,92%** transaksi terjadi pada **09.00–10.59 WIB**. Hari kuliah (**Senin–Jumat**, Rp2.044.659/hari) lebih tinggi **+58,1%** dibanding akhir pekan (**Sabtu–Minggu**, Rp1.292.882/hari).
- **Pembayaran & Antrean:** **QRIS** dipakai pada **52,86%** transaksi berhasil (Tunai 46,15%), namun **6,72%** pesanan QRIS (211/3.142; Rp4.206.000) berakhir Gagal/Kedaluwarsa. Rata-rata waktu tunggu **8,22 menit** dengan korelasi antrean **r = 0,8121**.
- **Waktu Habis Dagangan:** **100% hari (61/61)** mencatat transaksi terakhir sebelum **13.00 WIB** (rata-rata **12:03 WIB**, median **11:59 WIB**).
- **Ulasan Asli Pelanggan:** **31/31 (100%)** ulasan asli Google Maps Soto MasBay berlabel **positif**.

**Rekomendasi Utama:** Siapkan stok & tenaga penuh sebelum 09.00 WIB di hari kuliah; manfaatkan toggle menu habis secara real-time menjelang pukul 11.30–12.00; optimalkan alur *retry* QRIS & hitung mundur 15 menit; dorong *upselling* menu Tambahan; dan beralih ke mode `Database aplikasi` (`data_source = app`) saat aplikasi mulai digunakan di warung.

---

## 5. Metode & Hasil Validasi Ketepatan

Validasi dijalankan pada Bagian 6 notebook dan melalui unit test otomatis (`pytest`):
1. **Perhitungan ganda independen:** Total penjualan dari `orders_clean.csv`, `order_items_clean.csv`, dan `transactions_flat.csv` sama persis (**Rp111.944.000**, selisih Rp0).
2. **Konsistensi item vs pesanan:** `total_price == sum(subtotal)` cocok 100% pada 5.760 pesanan ber-item. Ditemukan 3 pesanan *orphan* di `orders_clean.csv` (`ORD-20261013-04113`, `ORD-20260921-01989`, `ORD-20260902-00212`) yang satu-satunya itemnya dibuang saat `quantity = 0`; ketiganya otomatis tersaring di `transactions_flat.csv` melalui *inner join*.
3. **Konsistensi Dashboard vs Notebook:** Output `streamlit_app/dashboard_logic.py` (`compute_kpis`) identik 100% dengan agregasi pandas di notebook.
4. **Kecocokan Kontrak API (`docs/api-contract.md` §8):** Oktober 2026 tepat **2.767 transaksi** dan **Rp55.876.000**.
5. **Pengujian Otomatis:** 8/8 unit test pada [`tests/test_dashboard_logic.py`](tests/test_dashboard_logic.py) lulus (`pytest`), dan dashboard diverifikasi berjalan *headless* (HTTP 200 pada `/_stcore/health`, `/`, dan `/?embed=true`).

---

## 6. Cara Anggota Tim Lain Menggunakan Data & Dashboard

- **Berkas CSV siap pakai (`data/`):**
  - `menu.csv`: 14 menu resmi Soto MasBay (dipakai seed Back-End).
  - `orders_clean.csv` & `order_items_clean.csv`: tabel relasional bersih untuk seed database (`npm run db:seed:dummy` / SQLite chatbot).
  - `transactions_flat.csv`: tabel gabungan 1 baris per item (sumber bawaan Dashboard & contoh format unggah CSV).
  - `data_dictionary.csv`: kamus data lengkap seluruh tabel, kolom, tipe, nilai valid, dan asal data.
- **Database Aplikasi (`docs/api-contract.md` §10):** Tabel `orders` dan `order_items` menggunakan nama kolom identik dengan `data_dictionary.csv`, sehingga Dashboard Streamlit dapat membaca langsung database PostgreSQL/SQLite aplikasi via `DATABASE_URL` (`postgres://` otomatis dinormalisasi ke `postgresql://`).
- **Ekspor CSV dari Back-End (`docs/api-contract.md` §8):** Endpoint `GET /api/v1/reports/transactions.csv?startDate=&endDate=&source=` menghasilkan CSV berformat sama persis dengan `transactions_flat.csv` sehingga dapat langsung diunggah ke Dashboard Streamlit.
- **Integrasi Front-End (Iframe):** Halaman owner dapat menyematkan URL Dashboard Streamlit dengan parameter `?embed=true` untuk tampilan ringkas.
- **Kolaborasi Data untuk Model AI (Gen AI):**
  - `data/reviews.csv` (dummy template) **tidak dipakai** untuk melatih/menguji model sentimen karena risiko *template leakage* dan skor evaluasi menggembung.
  - Model sentimen Gen AI memakai 31 ulasan asli Google Maps (`gen-ai/gen-ai/data/masbay_reviews_labeled.csv`, telah dianonimkan) + korpus kuliner publik SmSA/IndoNLU dengan split **80:20 stratified** bebas leakage (detail di [`../gen-ai/gen-ai/README_GENAI.md`](../gen-ai/gen-ai/README_GENAI.md) §4–§6).
  - Dashboard membaca ringkasan sentimen dari endpoint Gen AI `GET {AI_SERVICE_URL}/api/v1/sentiment/reviews` (header `X-API-Key`), dengan *fallback* otomatis ke CSV ulasan asli lokal bila layanan AI belum dikonfigurasi.

---

## 7. Cara Menjalankan Secara Lokal

```bash
# 1. Buat virtual environment & pasang dependensi (dari root repositori)
python -m venv data-science/.venv
# Windows PowerShell:
data-science\.venv\Scripts\Activate.ps1
# macOS / Linux:
# source data-science/.venv/bin/activate

pip install -r data-science/streamlit_app/requirements.txt matplotlib nbformat nbclient ipykernel pytest

# 2. (Opsional) Bangkitkan ulang data dummy & jalankan wrangling
python data-science/scripts/generate_dummy_data.py
python data-science/scripts/clean_data.py

# 3. Jalankan pengujian otomatis logika dashboard
pytest data-science/tests/test_dashboard_logic.py -v

# 4. Jalankan Dashboard Bisnis Streamlit
streamlit run data-science/streamlit_app/app.py
# Mode embed iframe: buka http://localhost:8501/?embed=true
```

Untuk membuka notebook analisis, buka `data-science/notebooks/analisis_penjualan_soto_masbay.ipynb` di VS Code atau Jupyter (seluruh output dan grafik sudah tereksekusi dan tersimpan di dalamnya).

---

## 8. Panduan Deployment ke Streamlit Community Cloud

1. Masuk ke [share.streamlit.io](https://share.streamlit.io/) dan hubungkan repositori GitHub proyek.
2. Atur konfigurasi aplikasi:
   - **Main file path:** `data-science/streamlit_app/app.py`
   - **Requirements file:** Streamlit otomatis mendeteksi `data-science/streamlit_app/requirements.txt` (termasuk `sqlalchemy`, `psycopg2-binary`, `requests`, `altair`, `pandas`, `numpy`).
   - **Theme:** Otomatis terbaca dari `data-science/streamlit_app/.streamlit/config.toml` (oranye `#F26A1B`, hijau `#17913A`, krem `#FFF6DC`).
3. Pada menu **App Settings → Secrets**, tambahkan konfigurasi mengacu pada [`streamlit_app/.streamlit/secrets.toml.example`](streamlit_app/.streamlit/secrets.toml.example) (**jangan pernah commit `secrets.toml` ke repositori**):
   ```toml
   DATABASE_URL = "postgresql://user_readonly:password@host/dbname?sslmode=require"
   AI_SERVICE_URL = "https://url-layanan-ai-anda"
   AI_SERVICE_KEY = "internal-api-key-anda"
   ```
4. Untuk menyematkan ke Front-End aplikasi web, gunakan URL deployment ditambah `?embed=true`.

---

## 9. Sumber Data, Lisensi, Asumsi, & Keterbatasan

| Sumber Data | Jenis | Lisensi / Privasi | Keterbatasan |
|---|---|---|---|
| Daftar menu & harga (`data/menu.csv`) | Primer (resmi UMKM) | Diizinkan owner Soto MasBay | Arti varian "Nasi" vs "Pisah" perlu konfirmasi lanjutan owner |
| Transaksi (`orders_*`, `order_items_*`, `transactions_flat.csv`) | **Dummy** (`SEED=42`) | Buatan tim DS | Simulasi 61 hari (1 Sep – 31 Okt 2026); **bukan** data penjualan nyata; belum mencakup HPP/margin |
| Ulasan dummy (`data/reviews.csv`) | **Dummy template** | Buatan tim DS | Hanya arsip Minggu 1; **tidak** dipakai untuk pelatihan/evaluasi model AI |
| Ulasan Google Maps (`gen-ai/gen-ai/data/masbay_reviews_labeled.csv`) | Publik, **Asli** | Dianonimkan (tanpa nama/foto/ID reviewer) | 31 ulasan seluruhnya bintang 5 (positif); kelas negatif dilengkapi SmSA/IndoNLU oleh tim Gen AI |

---

## 10. Pemetaan Checklist Learning Path Data Science

| Kategori | Poin Checklist | Bukti / Lokasi File |
|---|---|---|
| **Main Quest (a)** | Identifikasi & analisis masalah UMKM serta peran data | [`README_DS.md`](README_DS.md) §1, [`notebooks/analisis_penjualan_soto_masbay.ipynb`](notebooks/analisis_penjualan_soto_masbay.ipynb) §1 |
| **Main Quest (b)** | Perumusan pertanyaan bisnis yang dapat dijawab data | [`docs/INDIKATOR_DAN_FILTER_DASHBOARD.md`](docs/INDIKATOR_DAN_FILTER_DASHBOARD.md), [`notebooks/analisis_penjualan_soto_masbay.ipynb`](notebooks/analisis_penjualan_soto_masbay.ipynb) §2 |
| **Main Quest (c)** | Data Wrangling lengkap (Gathering, Assessing, Cleaning) | [`scripts/generate_dummy_data.py`](scripts/generate_dummy_data.py), [`scripts/clean_data.py`](scripts/clean_data.py), [`docs/wrangling_log.md`](docs/wrangling_log.md), [`notebooks/analisis_penjualan_soto_masbay.ipynb`](notebooks/analisis_penjualan_soto_masbay.ipynb) §3 |
| **Main Quest (d)** | Pemrosesan & analisis data menjawab pertanyaan bisnis | [`notebooks/analisis_penjualan_soto_masbay.ipynb`](notebooks/analisis_penjualan_soto_masbay.ipynb) §4 (tereksekusi penuh dengan 7 grafik matplotlib) |
| **Main Quest (e)** | Temuan mudah dipahami & rekomendasi relevan | [`docs/TEMUAN_DAN_REKOMENDASI.md`](docs/TEMUAN_DAN_REKOMENDASI.md), [`notebooks/analisis_penjualan_soto_masbay.ipynb`](notebooks/analisis_penjualan_soto_masbay.ipynb) §7 |
| **Main Quest (f)** | Penyediaan data/hasil siap pakai bagi anggota tim lain | [`data/data_dictionary.csv`](data/data_dictionary.csv), [`data/transactions_flat.csv`](data/transactions_flat.csv), [`README_DS.md`](README_DS.md) §6 |
| **Main Quest (g)** | Verifikasi ketepatan data & hasil analisis | [`notebooks/analisis_penjualan_soto_masbay.ipynb`](notebooks/analisis_penjualan_soto_masbay.ipynb) §6, [`tests/test_dashboard_logic.py`](tests/test_dashboard_logic.py) |
| **Side Quest: Dashboard** | Dashboard interaktif Streamlit, filter, unggah CSV & koneksi DB, label dummy, embed iframe | [`streamlit_app/app.py`](streamlit_app/app.py), [`streamlit_app/dashboard_logic.py`](streamlit_app/dashboard_logic.py), [`streamlit_app/.streamlit/config.toml`](streamlit_app/.streamlit/config.toml), [`streamlit_app/.streamlit/secrets.toml.example`](streamlit_app/.streamlit/secrets.toml.example) |
| **Side Quest: Data untuk AI** | Format data disepakati dengan Gen AI, kamus data, alasan menolak dummy review & rujukan split bebas leakage | [`data/data_dictionary.csv`](data/data_dictionary.csv), [`notebooks/analisis_penjualan_soto_masbay.ipynb`](notebooks/analisis_penjualan_soto_masbay.ipynb) §5, [`../gen-ai/gen-ai/README_GENAI.md`](../gen-ai/gen-ai/README_GENAI.md) §4–§6 |
