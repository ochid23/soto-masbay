# Log Data Wrangling (otomatis)

- Baris awal: orders=5884, items=13750
- Duplikat order_id dibuang: 87
- payment_method kosong diisi 'Tidak Diketahui': 55
- table_number kosong diisi 0 (tidak tercatat): 115
- Transaksi di luar jam 08.00-13.59 dibuang: 34
- wait_time di luar 0-60 menit diubah ke kosong (NaN): 23
- Item dengan quantity <= 0 dibuang: 41
- total_price tidak cocok dengan item (dihitung ulang): 67
- Hasil akhir: orders=5763, items=13627, flat=13627
