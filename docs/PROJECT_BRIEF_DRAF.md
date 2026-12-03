# Draf Isian Dokumen Project Brief — Tim A26-CS210 (Soto MasBay)

Gunakan teks di bawah ini untuk menggantikan bagian ber-placeholder (`[...]`) di dokumen Google Docs Project Brief
setelah tim melakukan deployment online dan mengunggah model ke Google Drive.

---

## Bagian 2 — Hasil Pengujian Internal

> Pengujian internal telah dilakukan secara otomatis dan terintegrasi (63 pengujian unit + uji integrasi live antara back-end Express dan layanan Gen AI FastAPI): alur pesan -> bayar QRIS simulasi/tunai -> masuk antrean -> pembaruan status berurutan (`Diterima -> Diproses -> Selesai`) berjalan tanpa error; input tidak valid (keranjang kosong, jumlah <= 0, teks ulasan kosong/terlalu panjang) ditolak dengan HTTP 400 dan pesan jelas; lompat status dan konfirmasi tunai ganda ditolak dengan HTTP 409; layanan sentimen mengembalikan klasifikasi positif/negatif (31/31 ulasan asli MasBay diprediksi positif); dan saat layanan AI/LLM tidak tersedia, sistem menampilkan pesan kesalahan yang jelas tanpa membuat aplikasi crash. Pengujian dan analisis penjualan memakai data dummy/publik, sehingga manfaat seperti antrean lebih singkat dan waktu layanan lebih cepat masih berupa harapan dan belum diukur pada operasional warung.

---

## Bagian 5 — Evaluasi AI

> Tim membandingkan **SVM (LinearSVC)** dan **Random Forest** untuk klasifikasi sentimen ulasan kuliner (ulasan asli Google Maps Soto MasBay + pelengkap publik SmSA IndoNLU untuk kelas negatif) pada data uji yang sama dan terpisah dari data latih (`n = 1.282`, pembagian 80:20 stratified, 0 duplikat antar split) dengan metrik utama **F1 macro**. Hasilnya: **SVM tuned = 0,8152** (accuracy 0,9345; recall negatif 0,6222) dan **Random Forest tuned = 0,7962** (accuracy 0,9345; recall negatif 0,5259). Tim memilih **SVM (LinearSVC) tuned** karena unggul pada F1 macro, lebih konsisten pada 5-fold cross-validation (0,806 ± 0,025 vs 0,765 ± 0,015), serta memiliki recall kelas negatif lebih tinggi (0,622 vs 0,526) sehingga keluhan pelanggan lebih jarang terlewat oleh owner. Penanganan ketidakseimbangan kelas (`class_weight=balanced`, proporsi kelas negatif 10,5%) meningkatkan F1 macro SVM dari 0,7877 menjadi 0,8152 dan recall negatif dari 0,4889 menjadi 0,6222; tuning GridSearchCV meningkatkan Random Forest dari 0,6279 menjadi 0,7962; sedangkan augmentasi acak menurunkan performa (SVM 0,8152 -> 0,8024) sehingga tidak dipakai pada model final. Model prediksi estimasi waktu tunggu bersifat opsional (prioritas ketiga) dan **tidak dikerjakan**.
>
> Chatbot asisten bisnis owner berupa AI agent dengan *tool calling* yang memakai **OpenRouter / Google Gemini API** untuk menjawab pertanyaan rekap penjualan langsung dari database tanpa RAG; jika API tidak dapat diakses, mencapai batas kuota (429), atau lambat/timeout (504), chatbot menampilkan pesan kesalahan Bahasa Indonesia yang jelas (terverifikasi melalui 45 pengujian otomatis dan uji integrasi live).
>
> **Keterbatasan:** Seluruh 31 ulasan berteks asli Google Maps Soto MasBay berlabel positif (bintang 5), sehingga kelas negatif berasal dari dataset publik SmSA domain kuliner (6.372 ulasan: 5.697 positif, 675 negatif); performa pada keluhan asli MasBay belum dapat diukur secara langsung. Data transaksi untuk analisis penjualan dan chatbot masih berupa data dummy (1 Sep–31 Okt 2026), sehingga jawaban chatbot belum menggambarkan penjualan nyata Soto MasBay.
>
> **Detail pembagian data dan perbandingan model:** `gen-ai/gen-ai/README_GENAI.md` (§6) dan `gen-ai/gen-ai/ml/artifacts/metrics.json`.

---

## Bagian 5 — Hasil Data Science

> **Pertanyaan bisnis yang dianalisis:** (1) total penjualan, jumlah transaksi, dan AOV; (2) menu paling laris dan paling sedikit terjual; (3) jam penjualan teramai; (4) perbandingan hari kuliah vs akhir pekan; (5) proporsi QRIS vs tunai; (6) tingkat kegagalan/kedaluwarsa QRIS; (7) hubungan panjang antrean terhadap waktu tunggu; dan (8) jam transaksi terakhir (indikasi habisnya dagangan).
>
> **Temuan utama (data dummy 1 Sep–31 Okt 2026, 61 hari):** Total 5.545 transaksi berhasil dengan total penjualan **Rp111.944.000** (AOV **Rp20.188**, rata-rata 90,9 transaksi/hari; khusus Oktober 2026: 2.767 transaksi, Rp55.876.000). Menu terlaris adalah **Soto Ayam Nasi** (2.221 porsi; Rp22.210.000), **Teh Manis** (1.754 gelas), dan **Soto Ayam Pisah** (1.687 porsi). Jam puncak terjadi pada **09.00–10.59 WIB** (59,92% transaksi), dengan penjualan hari kuliah +58,1% lebih tinggi dibanding akhir pekan. Pada transaksi berhasil, QRIS menyumbang 52,86% dan tunai 46,15%, namun 6,72% dari seluruh pesanan QRIS (211 transaksi) gagal atau kedaluwarsa. Seluruh hari (61/61) mencatat transaksi terakhir sebelum 13.00 WIB (rata-rata 12:03 WIB).
>
> **Rekomendasi:** (1) Siapkan stok bahan dan personel ekstra sebelum pukul 09.00 WIB pada hari kuliah (khususnya Soto Ayam Nasi/Pisah dan Teh Manis); (2) sediakan tombol "Buat QR Baru" yang jelas pada pembayaran QRIS untuk menekan kehilangan transaksi akibat QR kedaluwarsa/gagal; (3) evaluasi stok harian agar dagangan tidak selalu habis sebelum jam makan siang berakhir; (4) kalibrasi ulang seluruh analisis begitu data operasional nyata (`data_source='app'`) terkumpul.
>
> **Pemeriksaan ketepatan hasil:** Diverifikasi 4 lapis pada notebook (`analisis_penjualan_soto_masbay.ipynb`): konsistensi total penjualan lintas 3 tabel (`orders_clean`, `order_items_clean`, `transactions_flat` = Rp111.944.000), kecocokan `total_price == sum(subtotal)` pada 5.760 pesanan ber-item (ditemukan 3 pesanan orphan di `orders_clean` yang otomatis tersaring pada `transactions_flat`), kesamaan 100% antara perhitungan manual pandas dan fungsi KPI dasbor (`dashboard_logic.compute_kpis`), serta verifikasi angka Oktober 2026 (2.767 transaksi; Rp55.876.000). Karena analisis memakai data dummy, temuan menunjukkan fitur analisis dapat membaca pola pada data uji dan belum menggambarkan kondisi usaha yang sebenarnya.
>
> **Bukti analisis dan pemeriksaan:** `data-science/notebooks/analisis_penjualan_soto_masbay.ipynb` dan `data-science/docs/TEMUAN_DAN_REKOMENDASI.md`.
