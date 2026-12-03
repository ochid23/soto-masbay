"""
Generator dataset DUMMY Soto MasBay (A26-CS210) - Tim Data Science.

Seluruh data adalah DATA DUMMY buatan tim (bukan data operasional nyata UMKM).
Menu dan harga: daftar menu resmi Soto MasBay (diizinkan owner).
Pola jam (buka 08.00, puncak 09.00-11.00, habis 12.00-13.00): keterangan tim/owner.
Jumlah pesanan harian, jumlah meja, proporsi QRIS/tunai: ASUMSI tim (lihat docs).

Keluaran (folder data/):
  menu.csv, orders_raw.csv, order_items_raw.csv, reviews.csv

Jalankan:  python scripts/generate_dummy_data.py
Hasil bisa diulang (seed tetap).
"""
import os
import numpy as np
import pandas as pd

SEED = 42
START_DATE = "2026-09-01"
END_DATE = "2026-10-31"
N_TABLES = 12                    # ASUMSI: jumlah meja
WEEKDAY_MEAN_ORDERS = 110        # ASUMSI: rata-rata pesanan hari kuliah (Sen-Jum)
WEEKEND_MEAN_ORDERS = 70         # ASUMSI: rata-rata pesanan akhir pekan
P_QRIS = 0.55                    # ASUMSI
QUEUE_WINDOW_MIN = 12            # antrean = jumlah pesanan 12 menit terakhir

rng = np.random.default_rng(SEED)
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "data")
os.makedirs(OUT, exist_ok=True)

# ---------------------------------------------------------------- MENU
menu = pd.DataFrame([
    ("M01", "Soto Ayam Nasi",  "Makanan",  "Nasi",  10000, 0.28),
    ("M02", "Soto Sapi Nasi",  "Makanan",  "Nasi",  11000, 0.14),
    ("M03", "Soto Ceker Nasi", "Makanan",  "Nasi",  10000, 0.12),
    ("M04", "Soto Ayam Pisah", "Makanan",  "Pisah", 12000, 0.20),
    ("M05", "Soto Sapi Pisah", "Makanan",  "Pisah", 13000, 0.12),
    ("M06", "Soto Ceker Pisah","Makanan",  "Pisah", 12000, 0.14),
    ("M07", "+ Ceker",         "Tambahan", "-",      1000, 0.50),
    ("M08", "+ Sayap",         "Tambahan", "-",      4000, 0.30),
    ("M09", "+ Kepala",        "Tambahan", "-",      5000, 0.20),
    ("M10", "Teh Manis",       "Minuman",  "-",      3000, 0.35),
    ("M11", "Jeruk Manis",     "Minuman",  "-",      4000, 0.20),
    ("M12", "Nutrisari",       "Minuman",  "-",      3000, 0.10),
    ("M13", "Kopi",            "Minuman",  "-",      4000, 0.15),
    ("M14", "Air Es",          "Minuman",  "-",      1000, 0.20),
], columns=["menu_id", "menu_item", "category", "variant", "unit_price", "weight"])
menu.drop(columns="weight").to_csv(os.path.join(OUT, "menu.csv"), index=False)

def pick(cat, n=1):
    sub = menu[menu.category == cat]
    idx = rng.choice(len(sub), size=n, replace=False, p=(sub.weight / sub.weight.sum()).values)
    return sub.iloc[idx]

# ---------------------------------------------------------------- POLA JAM
def slot_weight(minute_of_day):
    h = minute_of_day / 60
    if h < 9:    return 0.35 + 0.65 * (h - 8)          # baru buka, naik
    if h < 11:   return 1.0                            # puncak 09-11
    if h < 12:   return 1.0 - 0.75 * (h - 11)          # turun cepat
    return 0.12                                        # 12-13 sangat sedikit
slots = np.arange(8 * 60, 13 * 60, 10)
slot_w = np.array([slot_weight(m + 5) for m in slots])
slot_w = slot_w / slot_w.sum()

# ---------------------------------------------------------------- ORDERS
dates = pd.date_range(START_DATE, END_DATE, freq="D")
orders, items = [], []
oid = 0
for d in dates:
    weekend = d.dayofweek >= 5
    n = max(20, int(rng.normal(WEEKEND_MEAN_ORDERS if weekend else WEEKDAY_MEAN_ORDERS, 12)))
    sold_out_min = int(rng.integers(11 * 60 + 30, 13 * 60))   # dagangan habis 11.30-13.00
    mins = rng.choice(slots, size=n, p=slot_w) + rng.integers(0, 10, size=n)
    mins = np.sort(mins[mins <= sold_out_min])
    day_orders = []
    for m in mins:
        oid += 1
        order_id = f"ORD-{d.strftime('%Y%m%d')}-{oid:05d}"
        n_main = int(rng.choice([1, 2, 3], p=[0.70, 0.22, 0.08]))
        lines = []
        for _, r in pick("Makanan", n_main).iterrows():
            lines.append((r, int(rng.choice([1, 2], p=[0.9, 0.1]))))
        if rng.random() < 0.20:
            lines.append((pick("Tambahan", 1).iloc[0], 1))
        if rng.random() < 0.80:
            lines.append((pick("Minuman", 1).iloc[0], int(rng.choice([1, 2], p=[0.85, 0.15]))))
        total_items = sum(q for _, q in lines)
        total_price = sum(int(r.unit_price) * q for r, q in lines)
        qris = rng.random() < P_QRIS
        status = rng.choice(["Berhasil", "Gagal", "Kedaluwarsa"], p=[0.93, 0.04, 0.03]) if qris else "Berhasil"
        day_orders.append(dict(
            order_id=order_id,
            order_datetime=d + pd.Timedelta(minutes=int(m)),
            table_number=int(rng.integers(1, N_TABLES + 1)),
            payment_method="QRIS" if qris else "Tunai",
            payment_status=str(status),
            total_items=total_items,
            total_price=total_price,
        ))
        for r, q in lines:
            items.append(dict(order_id=order_id, menu_id=r.menu_id, menu_item=r.menu_item,
                              category=r.category, quantity=q, unit_price=int(r.unit_price),
                              subtotal=int(r.unit_price) * q))
    if day_orders:
        t = np.array([o["order_datetime"].timestamp() for o in day_orders]) / 60
        for i, o in enumerate(day_orders):
            o["queue_length"] = int(((t < t[i]) & (t >= t[i] - QUEUE_WINDOW_MIN)).sum())
        orders.extend(day_orders)

orders = pd.DataFrame(orders)
items = pd.DataFrame(items)

noise = rng.normal(0, 1.5, size=len(orders))
orders["wait_time_minutes"] = np.clip(
    3 + 0.8 * orders.queue_length + 0.4 * orders.total_items + noise, 2, None).round(1)
valid = orders.payment_status == "Berhasil"
orders["order_status"] = np.where(valid, "Selesai", "Belum Masuk Antrean")
orders.loc[~valid, "wait_time_minutes"] = np.nan
orders["data_source"] = "dummy"
items["data_source"] = "dummy"

# ---------------------------------------------------------------- DATA KOTOR (disengaja)
raw_o, raw_i = orders.copy(), items.copy()
raw_o["order_datetime"] = raw_o["order_datetime"].dt.strftime("%Y-%m-%d %H:%M:%S")
n = len(raw_o)
idx = lambda frac: rng.choice(n, size=int(n * frac), replace=False)

raw_o.loc[idx(0.02), "table_number"] = np.nan
raw_o["payment_method"] = raw_o["payment_method"].astype(object)
raw_o.loc[idx(0.01), "payment_method"] = np.nan
pm_idx = idx(0.04)
raw_o.loc[pm_idx, "payment_method"] = rng.choice(["qris", " Tunai", "TUNAI", "Qris "], size=len(pm_idx))
for i in idx(0.006):
    day = pd.Timestamp(raw_o.at[i, "order_datetime"]).normalize()
    hh = int(rng.choice([6, 7, 14, 15, 19]))
    raw_o.at[i, "order_datetime"] = (day + pd.Timedelta(hours=hh, minutes=int(rng.integers(0, 60)))).strftime("%Y-%m-%d %H:%M:%S")
raw_o.loc[idx(0.004), "wait_time_minutes"] = rng.choice([95.0, 120.0, -3.0], size=int(n * 0.004))
raw_o.loc[idx(0.005), "total_price"] += 2000
raw_o = pd.concat([raw_o, raw_o.sample(frac=0.015, random_state=SEED)], ignore_index=True)
raw_o = raw_o.sample(frac=1, random_state=SEED).reset_index(drop=True)
raw_i.loc[rng.choice(len(raw_i), size=int(len(raw_i) * 0.003), replace=False), "quantity"] = 0

raw_o.to_csv(os.path.join(OUT, "orders_raw.csv"), index=False)
raw_i.to_csv(os.path.join(OUT, "order_items_raw.csv"), index=False)

# ---------------------------------------------------------------- ULASAN (model sentimen)
pos_open = ["Sotonya enak banget", "Kuahnya gurih dan segar", "Porsinya pas dan puas", "Harganya murah buat mahasiswa",
            "Pelayanan cepat", "Pesan lewat QR gampang banget", "Daging sapinya empuk", "Kuah hangat, cocok buat sarapan",
            "Rasanya mantap", "Pesanan datang tepat waktu", "Cekernya empuk dan bumbunya meresap", "Suka banget sama sotonya"]
pos_close = ["pasti balik lagi.", "recommended!", "worth it banget.", "bakal ajak teman kuliah ke sini.",
             "tidak mengecewakan.", "langganan deh.", "top pokoknya.", "mantap.", ""]
neg_open = ["Antrenya lama banget", "Nunggu pesanan terlalu lama", "Kuahnya kurang panas", "Sotonya hambar",
            "Pembayaran QRIS gagal terus", "Pesanan sempat salah", "Porsinya kurang banyak", "Menu favorit sudah habis",
            "Tempatnya penuh dan berisik", "Kuahnya terlalu asin", "Estimasi waktunya tidak sesuai", "Datang siang tapi sotonya sudah habis"]
neg_close = ["agak kecewa.", "semoga diperbaiki.", "kurang puas.", "mikir-mikir buat balik lagi.",
             "tolong dibenahi.", "sayang sekali.", "", ""]
menus = ["soto ayam", "soto sapi", "soto ceker", "teh manis", "kopi", "jeruk manis"]
rows = []
for _ in range(400):
    pos = rng.random() < 0.75            # sengaja tidak seimbang (75% positif)
    o = str(rng.choice(pos_open if pos else neg_open))
    c = str(rng.choice(pos_close if pos else neg_close))
    m = str(rng.choice(menus))
    form = int(rng.integers(0, 3))
    text = (f"{o}, {m} nya {'juara' if pos else 'biasa saja'}. {c}" if form == 0
            else f"{o}. {c}" if form == 1 else f"Pesan {m}: {o.lower()}, {c}")
    rows.append(dict(review_text=" ".join(text.split()).strip(),
                     sentiment="positif" if pos else "negatif", data_source="dummy_template"))
rev = pd.DataFrame(rows).drop_duplicates("review_text").reset_index(drop=True)
rev.insert(0, "review_id", [f"RV-{i+1:04d}" for i in range(len(rev))])
rev.to_csv(os.path.join(OUT, "reviews.csv"), index=False)

print(f"orders: {len(orders)} | items: {len(items)} | hari: {len(dates)} | ulasan: {len(rev)}")
print("Selesai. File tersimpan di", os.path.abspath(OUT))
