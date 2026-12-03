# Front-end — Soto MasBay (A26-CS210)

Aplikasi web pemesanan mandiri (*self-ordering*), pembayaran digital (QRIS & Tunai), serta panel operasional kasir dan pemilik untuk **Warung Soto MasBay Yogyakarta**.

Dibangun menggunakan **React 19**, **Vite 8**, **React Router 7**, **Tailwind CSS v4**, komponen UI modern bergaya shadcn berbasis **Radix UI**, dan **Axios**.

---

## Keputusan Desain (*Design Rationale*)

### 1. Identitas Warna (Khas Warung Soto Lamongan)
Seluruh warna merek didefinisikan sebagai token tema Tailwind CSS v4 (`@theme`) di `src/index.css`:

| Token | Kode Hex | Peran & Alasan |
|---|---|---|
| `brand-orange` | `#F26A1B` | Warna aksi utama (CTA, harga, header warung) — menggugah selera dan langsung mengingatkan pada spanduk khas Soto Lamongan. |
| `brand-green` | `#17913A` | Status sukses, lunas, tab aktif, dan bingkai spanduk — memberi kontras segar terhadap oranye dan menandakan ketersediaan/konfirmasi. |
| `brand-yellow` | `#FFD21F` | Aksen badge nomor meja, tombol stepper, dan garis dalam bingkai — meningkatkan visibilitas informasi penting di layar ponsel. |
| `brand-cream` | `#FFF6DC` | Latar halaman yang hangat dan lembut di mata dibandingkan putih polos, membuat kartu putih (`#FFFFFF`) menonjol jelas. |
| `brand-ink` / `brand-muted` | `#222222` / `#77705F` | Hierarki teks dengan kontras tinggi untuk keterbacaan cepat di lingkungan warung yang terang. |

### 2. Tipografi
- Menggunakan **Plus Jakarta Sans** (dengan *fallback* `system-ui, sans-serif`) karena proporsi hurufnya bersih, ramah untuk pengguna mahasiswa, dan sangat jelas membaca angka harga Rupiah serta nomor antrean berukuran besar.

### 3. Tata Letak Responsif
- **Halaman Pelanggan** (`/` sampai `/status/:orderId`): pendekatan *mobile-first* dengan lebar maksimum `430px` terpusat, area sentuh ramah jari (`touch-action: manipulation`), bilah keranjang/aksi tetap di bawah (*sticky bottom bar* dengan dukungan `env(safe-area-inset-bottom)`), dan tanpa fitur AI agar alur pemesanan tetap cepat dan fokus.
- **Panel Staf & Pemilik** (`/admin/*`): tata letak responsif penuh — bilah sisi tetap (*sidebar*) di layar desktop (`lg+`) dan bilah atas + *drawer* geser di ponsel/tablet agar kasir bisa mengelola antrean baik lewat laptop maupun ponsel.

### 4. Komponen UI & Umpan Balik Pengguna
- Komponen reusable di `src/components/ui/` dibangun di atas primitif **Radix UI** (`Dialog`, `AlertDialog`, `Tabs`, `Switch`, `Slot`) dengan utilitas `cn` (`clsx` + `tailwind-merge`), ikon **Lucide React**, dan notifikasi toast **Sonner**.
- Setiap aksi pengguna menampilkan status *loading* (skeleton/spinner, tombol nonaktif saat mengirim), toast keberhasilan/kegagalan, serta panel galat dengan tombol **Coba lagi**.

---

## Variabel Lingkungan

Salin `.env.example` menjadi `.env`:

```env
VITE_API_URL=http://localhost:3000
VITE_DASHBOARD_URL=
```

- `VITE_API_URL`: URL dasar back-end Express tanpa akhiran `/api/v1` (klien Axios di `src/lib/api.js` otomatis menambahkan `/api/v1`).
- `VITE_DASHBOARD_URL`: URL aplikasi Streamlit untuk halaman `/admin/dasbor` (opsional; otomatis ditambahkan `?embed=true`).

---

## Menjalankan Secara Lokal

```bash
cd frontend
npm install
npm run dev
```

Perintah verifikasi:

```bash
npm run lint
npm run build
```

---

## Daftar Rute

### Pelanggan (Publik)
- `/` · `/?meja=5` · `/meja/:nomor` · `/selamat-datang` — Halaman sambutan, deteksi nomor meja otomatis, dan panduan 4 langkah cara memesan.
- `/menu` — Daftar menu dari `GET /api/v1/menu` (tab Makanan / Tambahan / Minuman, status Habis, pilihan suhu minuman Panas/Dingin).
- `/keranjang` — Ubah jumlah, hapus item, pilih penyajian minuman, dan catatan pesanan (tersimpan di `sessionStorage`).
- `/pembayaran` — Ringkasan pesanan dan pilihan metode bayar QRIS / Tunai (`POST /api/v1/orders`).
- `/bayar/:orderId` — Kode QRIS (`qrcode.react`), hitung mundur 15 menit, polling status tiap 4 detik, panel mode simulasi (demo) atau panduan Midtrans Sandbox.
- `/pesanan-terkirim/:orderId` — Konfirmasi pesanan tunai dengan nomor antrean dan instruksi bayar di kasir.
- `/status/:orderId` · `/status` — Lini masa 3 status antrean (`Diterima → Diproses → Selesai`) dengan polling tiap 5 detik (ID pesanan terakhir tersimpan di `localStorage`).

### Staf & Pemilik (Dilindungi JWT)
- `/admin/login` — Login staf (`POST /api/v1/auth/login`).
- `/admin` — Antrean pesanan (tab Menunggu Tunai, Diterima, Diproses, Selesai; konfirmasi tunai & majukan status satu langkah; polling tiap 5 detik).
- `/admin/menu` — Kelola ketersediaan menu Tersedia/Habis (`PATCH /api/v1/menu/:id`).
- `/admin/rekap` — Rekap penjualan, filter tanggal/sumber, badge `Termasuk data dummy`, grafik per jam, rincian metode bayar, menu terlaris, dan Unduh CSV.
- `/admin/sentimen` — Ringkasan sentimen ulasan & form uji ulasan baru.
- `/admin/asisten` — Chatbot Asisten Bisnis AI dengan chip saran pertanyaan, riwayat percakapan, dan timeout 60 detik.
- `/admin/dasbor` — Embed dasbor Streamlit (`VITE_DASHBOARD_URL`) atau panduan konfigurasi bila belum diisi.
- `/admin/bantuan` — Panduan ringkas operasional staf & pemilik.

---

## Deployment (SPA Fallback)

- **Netlify**: `public/_redirects` (`/*  /index.html  200`)
- **Vercel**: `vercel.json` (*rewrites* ke `/index.html`)
