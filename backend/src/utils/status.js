// Pemetaan dua arah antara nilai API (camelCase/snake_case) dan nilai DB (kompatibel data DS & chatbot)

export const ORDER_STATUS_API_TO_DB = {
  menunggu_bayar: 'Belum Masuk Antrean',
  diterima: 'Diterima',
  diproses: 'Diproses',
  selesai: 'Selesai',
}

export const ORDER_STATUS_DB_TO_API = {
  'Belum Masuk Antrean': 'menunggu_bayar',
  Diterima: 'diterima',
  Diproses: 'diproses',
  Selesai: 'selesai',
}

export const PAYMENT_STATUS_API_TO_DB = {
  belum_bayar: 'Menunggu',
  lunas: 'Berhasil',
  gagal: 'Gagal',
  kedaluwarsa: 'Kedaluwarsa',
}

export const PAYMENT_STATUS_DB_TO_API = {
  Menunggu: 'belum_bayar',
  Berhasil: 'lunas',
  Gagal: 'gagal',
  Kedaluwarsa: 'kedaluwarsa',
}

export const PAYMENT_METHOD_API_TO_DB = {
  qris: 'QRIS',
  tunai: 'Tunai',
}

export const PAYMENT_METHOD_DB_TO_API = {
  QRIS: 'qris',
  Tunai: 'tunai',
  'Tidak Diketahui': 'tidak_diketahui',
}

// Urutan status antrean (hanya boleh maju 1 langkah)
export const NEXT_ORDER_STATUS = {
  diterima: 'diproses',
  diproses: 'selesai',
}
