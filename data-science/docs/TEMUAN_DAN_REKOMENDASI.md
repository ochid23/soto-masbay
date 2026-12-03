# Temuan Utama & Rekomendasi Bisnis — Soto MasBay (Tim A26-CS210)

> **Peringatan Transparansi Data:** Seluruh angka transaksi, antrean, dan pembayaran pada dokumen ini berasal dari **DATA DUMMY** simulasi buatan tim Data Science (periode **1 September – 31 Oktober 2026**, 61 hari, dibangkitkan melalui `scripts/generate_dummy_data.py` menggunakan daftar menu & harga resmi Soto MasBay serta asumsi operasional tim). Data transaksi ini **BUKAN** data penjualan nyata UMKM. Sementara itu, ringkasan sentimen ulasan berasal dari **31 ulasan ASLI** Google Maps Soto MasBay yang telah dianonimkan (`gen-ai/gen-ai/data/masbay_reviews_labeled.csv`).

Dokumen ini merangkum hasil lengkap dari notebook tereksekusi [`../notebooks/analisis_penjualan_soto_masbay.ipynb`](../notebooks/analisis_penjualan_soto_masbay.ipynb).

---

## 1. Ringkasan Kinerja & Jawaban 8 Pertanyaan Bisnis

Aturan perhitungan: penjualan, jumlah transaksi berhasil, item terjual, dan rata-rata nilai pesanan **hanya menghitung pesanan dengan `payment_status = Berhasil`**.

| # | Pertanyaan Bisnis | Temuan Utama (Data Dummy, 1 Sep – 31 Okt 2026) |
|---:|---|---|
| 1 | Berapa penjualan, jumlah transaksi, dan rata-rata nilai pesanan? | **Rp111.944.000** dari **5.545 transaksi berhasil** (**14.551 item terjual**). Rata-rata nilai pesanan (**AOV**) **Rp20.188**; rata-rata harian **Rp1.835.148** (**90,9 transaksi/hari**). Rincian bulanan: **September 2026** = 2.778 transaksi (Rp56.068.000); **Oktober 2026** = **2.767 transaksi** (**Rp55.876.000**). |
| 2 | Menu apa yang paling laris dan paling sedikit terjual? | **Top 5 (Qty):** (1) **Soto Ayam Nasi** 2.221 porsi (Rp22.210.000), (2) **Teh Manis** 1.754 gelas (Rp5.262.000), (3) **Soto Ayam Pisah** 1.687 porsi (Rp20.244.000), (4) **Soto Sapi Nasi** 1.222 porsi (Rp13.442.000), (5) **Soto Ceker Pisah** 1.194 porsi (Rp14.328.000). **Bottom 5 (Qty):** `+ Kepala` (231), `+ Sayap` (313), `Nutrisari` (471), `+ Ceker` (548), `Kopi` (806). |
| 3 | Jam apa yang paling ramai? *(hipotesis 09.00–11.00)* | **Terkonfirmasi:** Rentang pukul **09.00–10.59 WIB** menyumbang **59,92%** seluruh transaksi berhasil dan omzet, sekaligus menjadi periode antrean dan waktu tunggu tertinggi. |
| 4 | Hari apa yang paling ramai? *(hari kuliah vs akhir pekan)* | **Hari kuliah (Senin–Jumat)** rata-rata **Rp2.044.659/hari** (**101,7 transaksi/hari**), lebih tinggi **+58,1%** dibanding **akhir pekan (Sabtu–Minggu)** yang rata-rata **Rp1.292.882/hari** (**63,1 transaksi/hari**). |
| 5 | QRIS atau Tunai yang lebih sering dipakai? | Pada transaksi berhasil: **QRIS 52,86%** (2.931 transaksi), **Tunai 46,15%** (2.559 transaksi), dan **Tidak Diketahui 0,99%** (55 transaksi akibat nilai kosong yang diisi saat cleaning). |
| 6 | Seberapa sering pembayaran QRIS gagal/kedaluwarsa? | Dari **3.142 pesanan QRIS**, sebanyak **211 pesanan (6,72%)** berakhir **Gagal** atau **Kedaluwarsa**, dengan nilai pesanan tertunda sebesar **Rp4.206.000** (tidak masuk omzet). |
| 7 | Bagaimana antrean memengaruhi waktu tunggu? | Rata-rata waktu tunggu **8,22 menit** (median 8,1 menit; P90 11,8 menit). Korelasi Pearson positif kuat **r = 0,8121** (`wait_time = 4,12 + 0,79 * queue_length`). *(Mencerminkan rumus sintetis generator; wajib dikalibrasi ulang saat data nyata aplikasi terkumpul.)* |
| 8 | Seberapa cepat dagangan habis? *(hipotesis < 13.00)* | **Terkonfirmasi:** **61/61 hari (100%)** mencatat transaksi terakhir sebelum pukul **13.00 WIB**, dengan rata-rata pukul **12:03 WIB** dan median **11:59 WIB** (**31/61 hari atau 50,8%** selesai sebelum pukul 12.00). |

### Ringkasan Data Ulasan Pelanggan (Asli vs Dummy)
- **Ulasan Asli Google Maps (`gen-ai/gen-ai/data/masbay_reviews_labeled.csv`):** **31 ulasan berteks** (dari 38 ulasan, 7 hanya bintang dibuang; tanpa nama/foto/ID reviewer), **100% positif (bintang 5)**. Tema pujian berulang: rasa kuah gurih/segar, harga ramah mahasiswa (Rp10.000), porsi memuaskan, koya *refill* gratis, dan pelayanan ramah.
- **Ulasan Dummy (`data-science/data/reviews.csv`):** Tidak digunakan untuk pelatihan/evaluasi model AI karena berbasis template kalimat (berisiko *template leakage* dan skor evaluasi menggembung). Tim Gen AI melatih model sentimen dengan ulasan asli MasBay + korpus kuliner asli **SmSA/IndoNLU** (split 80:20 stratified, 0 duplikat antar split).

---

## 2. Validasi Ketepatan Hasil

Seluruh angka di atas telah melewati 4 lapis verifikasi pada Bagian 6 notebook:
1. **Perhitungan ganda independen:** Total penjualan dari `orders_clean.csv`, `order_items_clean.csv`, dan `transactions_flat.csv` identik tepat **Rp111.944.000** (selisih Rp0).
2. **Konsistensi per pesanan:** `total_price == sum(subtotal)` cocok 100% (0 selisih pada 5.760 pesanan ber-item). Teridentifikasi pula 3 pesanan *orphan* di `orders_clean.csv` (`ORD-20261013-04113`, `ORD-20260921-01989`, `ORD-20260902-00212`) yang satu-satunya itemnya ber-`quantity = 0` pada data mentah; ketiganya otomatis tersaring oleh *inner join* di `transactions_flat.csv`.
3. **Konsistensi Dashboard vs Notebook:** Output fungsi `compute_kpis()` pada `streamlit_app/dashboard_logic.py` identik 100% dengan agregasi pandas manual.
4. **Kecocokan dengan Kontrak API (`docs/api-contract.md` §8):** Data Oktober 2026 tepat **2.767 transaksi** dan **Rp55.876.000**.

---

## 3. Rekomendasi Actionable untuk Owner Soto MasBay

| Prioritas | Rekomendasi | Dasar Data / Analisis | Keterkaitan dengan Solusi Aplikasi Tim |
|---|---|---|---|
| **1 (Tinggi)** | **Siapkan stok & tenaga dapur penuh sebelum pukul 09.00 WIB**, khususnya pada **Senin–Jumat** (hari kuliah). Fokuskan kesiapan bahan Soto Ayam (Nasi & Pisah) dan Teh Manis. | 59,92% transaksi terkonsentrasi pada 09.00–10.59 WIB; hari kuliah +58,1% lebih ramai; 3 menu teratas menyumbang porsi terbesar. | Dashboard Bisnis menampilkan tren per jam & per hari untuk penyesuaian stok harian. |
| **2 (Tinggi)** | **Aktifkan penandaan menu habis secara real-time** saat stok mulai menipis menjelang pukul 11.30–12.00 WIB. | 100% hari simulasi habis sebelum 13.00 WIB (50,8% sebelum 12.00 WIB). | Fitur toggle ketersediaan menu (`PATCH /api/v1/menu/:id`) di halaman staf mencegah pesanan pada menu kosong. |
| **3 (Sedang)** | **Optimalkan alur pembayaran QRIS**: tampilkan batas waktu 15 menit secara jelas dan mudahkan tombol *retry* QRIS atau beralih ke Tunai jika gagal. | 52,86% transaksi berhasil memakai QRIS, namun 6,72% pesanan QRIS gagal/kedaluwarsa (nilai pesanan Rp4,21 juta). | Alur `POST /api/v1/payments` mendukung percobaan QRIS baru (`attempt` naik) dan KPI `% QRIS Gagal/Kedaluwarsa` dipantau di Dashboard. |
| **4 (Sedang)** | **Dorong penjualan kategori Tambahan (`+ Ceker`, `+ Sayap`, `+ Kepala`) dan minuman kurang laris (`Nutrisari`, `Kopi`)** lewat rekomendasi *add-on* atau paket hemat. | Kategori Tambahan menempati posisi terbawah dari sisi volume penjualan. | Dapat ditampilkan sebagai rekomendasi *upselling* di keranjang belanja aplikasi self-ordering untuk menaikkan AOV (saat ini Rp20.188). |
| **5 (Wajib Pasca-Rilis)** | **Ganti evaluasi dari data dummy ke data operasional nyata** setelah 2–4 minggu aplikasi dipakai di warung. | Seluruh pola transaksi saat ini masih berbasis simulasi asumsi tim. | Hubungkan Dashboard ke `Database aplikasi` (`DATABASE_URL`) dan periksa banner status (`DATA APLIKASI` vs `DATA CAMPURAN`). |

---

## 4. Keterbatasan
1. **Data transaksi bersifat dummy:** Seluruh pola jam, proporsi QRIS/Tunai, jumlah meja, dan hubungan antrean–waktu tunggu perlu divalidasi ulang menggunakan data asli begitu aplikasi berjalan di warung.
2. **Belum mencakup HPP / margin laba:** Analisis hanya melihat omzet (*revenue*) dan kuantitas terjual karena data biaya bahan baku tidak tersedia.
3. **Keterbatasan kelas sentimen di domain MasBay:** Seluruh 31 ulasan asli Google Maps positif, sehingga kemampuan model sentimen menangkap keluhan spesifik Soto MasBay belum dapat diukur langsung pada data lokal.
