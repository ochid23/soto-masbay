# Pertanyaan Bisnis, Indikator, dan Filter Dashboard

| # | Pertanyaan bisnis | Indikator / grafik | Kolom sumber |
|---|---|---|---|
| 1 | Berapa penjualan dan jumlah transaksi? | Total penjualan, jumlah transaksi, rata-rata nilai pesanan | subtotal, order_id |
| 2 | Menu apa yang paling laris / paling sedikit? | Top 5 menu terlaris (+ bottom 5 untuk laporan) | menu_item, quantity |
| 3 | Jam apa yang paling ramai? (hipotesis: 09.00-11.00) | Penjualan per jam | hour, subtotal |
| 4 | Hari apa yang paling ramai? (hari kuliah vs akhir pekan) | Penjualan per hari dalam seminggu | day_name |
| 5 | QRIS atau tunai yang lebih sering dipakai? | Proporsi metode bayar | payment_method |
| 6 | Seberapa sering pembayaran QRIS gagal/kedaluwarsa? | Persentase status pembayaran | payment_status |
| 7 | Bagaimana antrean memengaruhi waktu tunggu? | Scatter antrean vs waktu tunggu, rata-rata waktu tunggu | queue_length, wait_time_minutes |
| 8 | Seberapa cepat dagangan habis? | Jam transaksi terakhir per hari (tambahan, butuh agregasi) | order_datetime |

**Filter:** rentang tanggal, kategori menu, metode pembayaran, hari, rentang jam (08-13).
Aturan: penjualan hanya dihitung dari `payment_status = Berhasil`.

**Hipotesis untuk diuji saat analisis (jangan ditulis sebagai fakta sebelum divalidasi owner):** puncak 09.00-11.00; dagangan habis sebelum 13.00; Soto Ayam paling laris.
