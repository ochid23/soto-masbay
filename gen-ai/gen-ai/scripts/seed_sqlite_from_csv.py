"""Membuat database SQLite contoh dari CSV bersih tim Data Science (data dummy).

Dipakai agar chatbot bisa dites tanpa menunggu database back-end Full-Stack.
Di produksi, set DATABASE_URL ke database back-end (tabel orders & order_items).

    python scripts/seed_sqlite_from_csv.py
"""
from __future__ import annotations

import sqlite3
from pathlib import Path

import pandas as pd

ROOT = Path(__file__).resolve().parents[1]


def _repo_root(start: Path) -> Path:
    """Naik dari folder gen-ai sampai ketemu root repo (berisi data-science/), jadi tetap jalan
    walau folder gen-ai ter-nest (gen-ai/gen-ai) atau datar."""
    for p in [start, *start.parents]:
        if (p / "data-science").is_dir():
            return p
    raise SystemExit("Folder data-science/ tidak ditemukan di atas gen-ai/")


DS = _repo_root(ROOT) / "data-science" / "data"
OUT = ROOT / "data" / "masbay_dummy.sqlite"

orders = pd.read_csv(DS / "orders_clean.csv")
items = pd.read_csv(DS / "order_items_clean.csv")
orders = orders[["order_id", "order_datetime", "table_number", "payment_method", "payment_status",
                 "total_items", "total_price", "order_status"]]
items = items[["order_id", "menu_id", "menu_item", "category", "quantity", "unit_price", "subtotal"]]

OUT.unlink(missing_ok=True)
with sqlite3.connect(OUT) as con:
    orders.to_sql("orders", con, index=False)
    items.to_sql("order_items", con, index=False)
    con.execute("CREATE INDEX idx_items_order ON order_items(order_id)")
print(f"OK: {OUT}  orders={len(orders)} order_items={len(items)}")
