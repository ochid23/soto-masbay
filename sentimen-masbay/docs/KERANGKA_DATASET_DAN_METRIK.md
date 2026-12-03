# Kerangka Dataset dan Metrik Evaluasi Sentimen — Soto MasBay (Tim A26-CS210)

Dokumen ini melengkapi `panduan_dataset_dan_metrik_sentimen.docx` dan menyelaraskannya dengan **Capstone Playbook Asah 2026**
(checklist Gen AI) serta kode di `gen-ai/gen-ai/ml/`. Angka hasil berasal dari `gen-ai/gen-ai/ml/artifacts/metrics.json`
(`python -m ml.train_evaluate`, seed 42).

> Catatan: template Project Brief (Google Docs) tidak ikut diperiksa saat dokumen ini disusun. Saat mengisi Project Brief,
> cocokkan bagian ini dengan template tersebut.

## 1. Kaitan dengan checklist playbook

| Butir playbook (Gen AI) | Jenis | Dipenuhi oleh | Status |
|---|---|---|---|
| Preprocessing data sebelum dipakai model | Main Quest | `ml/preprocess.py`, README_GENAI §5 | Terpenuhi |
| Bandingkan minimal 2 model dengan metrik sama; tabel + alasan pemilihan di README | Main Quest | README_GENAI §6, sheet `Perbandingan_Model` | Terpenuhi |
| Periksa keseimbangan kelas dan tangani jika timpang | Side Quest | README_GENAI §6 (`class_weight=balanced`) | Terpenuhi |
| Teknik peningkatan kinerja (tuning/augmentasi) + pengaruhnya | Side Quest | README_GENAI §6 | Terpenuhi |
| Uji pada data uji yang disisihkan, metrik sesuai tugas (F1) | Side Quest | README_GENAI §6, sheet `Evaluasi_*` | Terpenuhi |
| Model sentimen minimal 2 kelas (positif, negatif) | Side Quest | `sentiment_model.joblib`, endpoint `/api/v1/sentiment/*` | Terpenuhi; tampil di dashboard = tugas FS/DS |
| Cantumkan sumber setiap dataset; data publik/dummy diberi label jelas | Main Quest / DS | sheet `Sumber_Data`, README_GENAI §4 | Terpenuhi |
| Cegah kebocoran data | DS | bagian 4 di bawah | Terpenuhi (diperiksa) |
| Data pribadi tidak boleh ada di repository | Aturan umum | `data/raw/*_anon.csv` | Diperbaiki; **cek riwayat Git** |

Larangan Main Quest yang relevan: model utama **tidak boleh** model siap pakai (mis. dari TensorFlow Hub) dan **tidak boleh**
AutoML. Model di sini (LinearSVC, Random Forest + TF-IDF, `GridSearchCV`) dilatih sendiri. Model siap pakai hanya boleh sebagai
komponen pendukung di Side Quest.

## 2. Kerangka dataset

**Sumber utama.** Ulasan Google Maps Soto Lamongan MasBay, diambil 2026-11-25 dengan Google Maps Reviews Scraper:
38 ulasan, 7 tanpa teks (dikeluarkan), **31 ulasan berteks**, seluruhnya bintang 5.

**Skema** (sheet `Dataset`, `dataset_sentimen_masbay.xlsx`):

| Kolom | Isi |
|---|---|
| `id` | Nomor urut 1..n (kunci utama) |
| `review_id_sumber` | ID ulasan dari sumber; hanya cek duplikat |
| `tanggal`, `rating` | Tanggal ulasan; bintang 1–5 (petunjuk awal saja) |
| `ulasan` | Teks asli (slang dan emoji dipertahankan) |
| `ulasan_bersih` | Hasil `ml/preprocess.py` (sudah terisi) |
| `label_draft` | Draf label oleh Claude; wajib direview manusia |
| `label_pelabel_2`, `label_pelabel_3` | Label anggota tim (dropdown positif/negatif/netral) |
| `label_final` | Suara terbanyak (rumus); `DISKUSI` bila tidak ada mayoritas |
| `catatan` | Alasan untuk kasus ambigu |

**Kelas dan aturan pelabelan** (lengkap di sheet `Aturan_Label`): positif = didominasi pujian/rekomendasi; negatif = didominasi
keluhan dan tidak merekomendasikan; netral = informasi/pertanyaan atau pujian dan keluhan berimbang. Bila bintang dan teks
bertentangan, **ikuti teks**.

**Kelas yang dilatih.** Kerangka mendefinisikan 3 kelas, tetapi model dilatih **2 kelas (positif/negatif)** karena syarat
playbook minimal 2 kelas dan belum ada ulasan netral asli. Template evaluasi 3×3 tetap dipakai dengan baris/kolom netral = 0.

**Data pelengkap.** Karena 31/31 ulasan MasBay positif, kelas negatif dipenuhi sementara dari **SmSA** (Purwarianti &
Crisdayanti, 2019; IndoNLU) yang disaring ke domain kuliner: 6.372 ulasan (5.697 positif, 675 negatif). Detail dan
keterbatasan: sheet `Sumber_Data`. Rencana jangka pendek: ulasan Google Maps warung soto lain di Yogyakarta, bintang 1–3.

**Privasi.** Nama, ID, URL profil, dan foto reviewer tidak boleh ada di repo. File mentah scraping disimpan sebagai
`..._anon.csv` (11 kolom reviewer dibuang).

## 3. Metrik evaluasi

Untuk kelas *k*: TP = benar diprediksi *k*, FP = salah diprediksi *k*, FN = ulasan *k* yang terlewat.

| Metrik | Rumus | Arti di kasus ini |
|---|---|---|
| Accuracy | (semua tebakan benar) / N | Menyesatkan jika kelas timpang |
| Precision (kelas *k*) | TP / (TP + FP) | Dari ulasan yang diberi label negatif, berapa yang benar-benar negatif (peringatan tidak banyak salah) |
| Recall (kelas *k*) | TP / (TP + FN) | Dari semua ulasan negatif, berapa yang terdeteksi (keluhan tidak terlewat owner) |
| F1-score (kelas *k*) | 2·P·R / (P + R) | Keseimbangan precision dan recall |
| **F1 macro (utama)** | rata-rata F1 semua kelas | Kelas kecil setara dengan kelas besar |
| Confusion matrix | tabel aktual × prediksi | Kelas mana yang tertukar |

**Protokol.** Split 80:20 stratified (`random_state=42`); data uji tidak disentuh saat tuning (`GridSearchCV` 5-fold hanya di
data latih); baseline "selalu tebak mayoritas" disertakan; metrik sama untuk semua model.

**Aturan memilih model.** F1 macro tertinggi pada data uji. Jika selisih < 0,02 → pilih recall negatif lebih tinggi → lalu
model yang lebih sederhana. (Ambang 0,02 adalah asumsi tim; ubah di sheet `Perbandingan_Model`, sel B10.)

## 4. Hasil dan bukti

| Model | Accuracy | F1 macro | Recall negatif | Precision negatif |
|---|---|---|---|---|
| Baseline (tebak positif) | 0,895 | 0,472 | 0,00 | 0,00 |
| **SVM (LinearSVC) tuned** | 0,935 | **0,815** | **0,62** | 0,72 |
| Random Forest tuned | 0,935 | 0,796 | 0,53 | 0,78 |

Selisih F1 macro 0,019 < 0,02, jadi SVM dipilih lewat aturan recall negatif; SVM juga unggul di cross-validation
(0,806 ± 0,025 vs 0,765 ± 0,015). Data uji n = 1.282 (1.275 SmSA + 7 MasBay).

**Pencegahan kebocoran data (diperiksa).** Duplikat dibuang sebelum split; pada split yang dipakai, **0** ulasan uji identik
dengan data latih (teks mentah maupun setelah preprocessing); **0** ulasan MasBay muncul di SmSA; augmentasi hanya pada data
latih; preprocessing tidak "belajar" dari data uji.

**Batasan yang wajib disebut.** Skor di atas mengukur pembedaan positif/negatif pada ulasan kuliner umum. Pada ulasan MasBay
sendiri hanya recall positif yang bisa diukur (31/31), karena kelas negatif MasBay belum ada.

## 5. Yang belum selesai

1. Pelabel kedua dan ketiga mengisi kolom label (tanpa melihat label lain), lalu jalankan
   `python sentimen-masbay/scripts/hitung_kappa.py` dan catat Kappa di README.
2. Persetujuan mentor atas penggunaan SmSA, atau pengambilan ulasan opsi 1 (Google Maps warung soto lain, bintang 1–3).
3. Putuskan perlakuan keluhan pengantaran bila ulasan ShopeeFood milik MasBay tersedia (dari akun merchant dengan izin owner,
   bukan scraping).
4. Cek riwayat Git: bila file mentah berisi data reviewer pernah di-commit, data itu masih ada di riwayat.
5. Unggah model ke Google Drive dan cantumkan tautannya di README (lihat `README_GENAI.md`).
