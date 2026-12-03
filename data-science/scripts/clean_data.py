"""
Data wrangling dataset dummy Soto MasBay.
Input : data/orders_raw.csv, data/order_items_raw.csv
Output: data/orders_clean.csv, data/order_items_clean.csv, data/transactions_flat.csv,
        docs/wrangling_log.md
"""
import os
import pandas as pd

BASE = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
D = lambda f: os.path.join(BASE, "data", f)
OPEN_H, CLOSE_H = 8, 13          # jam transaksi valid 08.00 - 13.59
log = []

o = pd.read_csv(D("orders_raw.csv"))
it = pd.read_csv(D("order_items_raw.csv"))
log.append(f"- Baris awal: orders={len(o)}, items={len(it)}")

n0 = len(o); o = o.drop_duplicates(subset="order_id", keep="first")
log.append(f"- Duplikat order_id dibuang: {n0 - len(o)}")

o["order_datetime"] = pd.to_datetime(o["order_datetime"], errors="coerce")

o["payment_method"] = o["payment_method"].str.strip().str.upper().replace({"TUNAI": "Tunai"})
n_pm = int(o["payment_method"].isna().sum())
o["payment_method"] = o["payment_method"].fillna("Tidak Diketahui")
log.append(f"- payment_method kosong diisi 'Tidak Diketahui': {n_pm}")

n_tb = int(o["table_number"].isna().sum())
o["table_number"] = o["table_number"].fillna(0).astype(int)
log.append(f"- table_number kosong diisi 0 (tidak tercatat): {n_tb}")

mask = o["order_datetime"].dt.hour.between(OPEN_H, CLOSE_H)
log.append(f"- Transaksi di luar jam {OPEN_H:02d}.00-{CLOSE_H:02d}.59 dibuang: {int((~mask).sum())}")
o = o[mask].copy()

bad = (o["wait_time_minutes"] <= 0) | (o["wait_time_minutes"] > 60)
log.append(f"- wait_time di luar 0-60 menit diubah ke kosong (NaN): {int(bad.sum())}")
o.loc[bad, "wait_time_minutes"] = float("nan")

n_q = int((it["quantity"] <= 0).sum())
it = it[(it["quantity"] > 0) & it["order_id"].isin(o["order_id"])].copy()
it["subtotal"] = it["quantity"] * it["unit_price"]
log.append(f"- Item dengan quantity <= 0 dibuang: {n_q}")

calc = it.groupby("order_id")["subtotal"].sum()
diff = int((o["total_price"].values != o["order_id"].map(calc).values).sum())
o["total_price"] = o["order_id"].map(calc)
o["total_items"] = o["order_id"].map(it.groupby("order_id")["quantity"].sum())
log.append(f"- total_price tidak cocok dengan item (dihitung ulang): {diff}")

o["date"] = o["order_datetime"].dt.date
o["hour"] = o["order_datetime"].dt.hour
o["day_name"] = o["order_datetime"].dt.day_name()
o["is_weekend"] = o["order_datetime"].dt.dayofweek >= 5

o.to_csv(D("orders_clean.csv"), index=False)
it.to_csv(D("order_items_clean.csv"), index=False)

flat = it.drop(columns=["data_source"]).merge(o.drop(columns=["total_items"]), on="order_id", how="inner")
flat.to_csv(D("transactions_flat.csv"), index=False)
log.append(f"- Hasil akhir: orders={len(o)}, items={len(it)}, flat={len(flat)}")

os.makedirs(os.path.join(BASE, "docs"), exist_ok=True)
with open(os.path.join(BASE, "docs", "wrangling_log.md"), "w", encoding="utf-8") as f:
    f.write("# Log Data Wrangling (otomatis)\n\n" + "\n".join(log) + "\n")
print("\n".join(log))
