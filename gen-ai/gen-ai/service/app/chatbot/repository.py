"""Akses data penjualan LANGSUNG dari database (tanpa RAG).

Skema yang diasumsikan (sama dengan data dictionary tim Data Science, data-science/data/data_dictionary.csv):

  orders(order_id, order_datetime, table_number, payment_method, payment_status, total_items,
         total_price, order_status)
  order_items(order_id, menu_id, menu_item, category, quantity, unit_price, subtotal)

Jika nama tabel/kolom di database Full-Stack berbeda, cukup ubah TABEL/KOLOM di bawah ini.
Aturan bisnis yang SAMA dengan dashboard Streamlit: penjualan hanya dari payment_status = 'Berhasil'.
Agregasi dilakukan di pandas agar tidak bergantung pada dialek SQL (SQLite/PostgreSQL/MySQL).
"""
from __future__ import annotations

from datetime import date, datetime

import pandas as pd
from sqlalchemy import create_engine, text

T_ORDERS, T_ITEMS = "orders", "order_items"
C_ORDERS = ["order_id", "order_datetime", "payment_method", "payment_status", "order_status"]
C_ITEMS = ["order_id", "menu_item", "category", "quantity", "subtotal"]
PAID = "Berhasil"


class DatabaseError(RuntimeError):
    pass


def _parse_date(value: str, name: str) -> date:
    try:
        return datetime.strptime(value, "%Y-%m-%d").date()
    except (TypeError, ValueError) as exc:
        raise ValueError(f"{name} harus berformat YYYY-MM-DD, diterima: {value!r}") from exc


def normalize_database_url(url: str) -> str:
    """Normalisasi URL database agar kompatibel dengan SQLAlchemy 2.x (postgres:// -> postgresql://)."""
    cleaned = (url or "").strip()
    if cleaned.startswith("postgres://"):
        return "postgresql://" + cleaned[len("postgres://"):]
    return cleaned


class SalesRepository:
    def __init__(self, database_url: str):
        self.database_url = normalize_database_url(database_url)
        self.engine = create_engine(self.database_url, pool_pre_ping=True)

    # -- pemuatan data ----------------------------------------------------
    def _load(self) -> tuple[pd.DataFrame, pd.DataFrame]:
        try:
            with self.engine.connect() as con:
                orders = pd.read_sql(text(f"SELECT {', '.join(C_ORDERS)} FROM {T_ORDERS}"), con)
                items = pd.read_sql(text(f"SELECT {', '.join(C_ITEMS)} FROM {T_ITEMS}"), con)
        except Exception as exc:  # noqa: BLE001 - semua galat koneksi/SQL dibungkus satu jenis
            raise DatabaseError("Database penjualan tidak dapat diakses saat ini.") from exc
        orders["order_datetime"] = pd.to_datetime(orders["order_datetime"], errors="coerce")
        orders = orders.dropna(subset=["order_datetime"]).copy()
        orders["date"] = orders["order_datetime"].dt.date
        orders["hour"] = orders["order_datetime"].dt.hour
        return orders, items

    def _paid_items(self, start: str, end: str) -> tuple[pd.DataFrame, pd.DataFrame]:
        s, e = _parse_date(start, "start_date"), _parse_date(end, "end_date")
        if s > e:
            raise ValueError("start_date tidak boleh setelah end_date.")
        orders, items = self._load()
        o = orders[(orders["payment_status"] == PAID) & (orders["date"] >= s) & (orders["date"] <= e)]
        it = items.merge(o[["order_id", "date", "hour", "payment_method"]], on="order_id", how="inner")
        return o, it

    # -- fungsi yang dipanggil sebagai tool oleh LLM -------------------------
    def data_range(self) -> dict:
        orders, _ = self._load()
        if orders.empty:
            return {"ada_data": False}
        return {"ada_data": True, "tanggal_awal": str(orders["date"].min()), "tanggal_akhir": str(orders["date"].max()),
                "jumlah_pesanan_tercatat": int(len(orders))}

    def sales_summary(self, start_date: str, end_date: str) -> dict:
        o, it = self._paid_items(start_date, end_date)
        n = int(it["order_id"].nunique())  # hanya pesanan yang punya item (sama dengan dashboard Streamlit)
        total = int(it["subtotal"].sum())
        return {"periode": f"{start_date} s/d {end_date}", "jumlah_transaksi": n, "total_penjualan_rp": total,
                "rata_rata_nilai_pesanan_rp": int(round(total / n)) if n else 0,
                "total_item_terjual": int(it["quantity"].sum())}

    def top_menu(self, start_date: str, end_date: str, limit: int = 5, order: str = "terlaris") -> dict:
        limit = max(1, min(int(limit), 20))
        _, it = self._paid_items(start_date, end_date)
        g = it.groupby("menu_item").agg(jumlah_terjual=("quantity", "sum"), penjualan_rp=("subtotal", "sum")).reset_index()
        g = g.sort_values("jumlah_terjual", ascending=(order == "tersedikit")).head(limit)
        return {"periode": f"{start_date} s/d {end_date}", "urutan": order,
                "menu": [{"menu": r.menu_item, "jumlah_terjual": int(r.jumlah_terjual), "penjualan_rp": int(r.penjualan_rp)}
                         for r in g.itertuples()]}

    def sales_by_hour(self, start_date: str, end_date: str) -> dict:
        _, it = self._paid_items(start_date, end_date)
        g = it.groupby("hour").agg(penjualan_rp=("subtotal", "sum"), item=("quantity", "sum")).reset_index().sort_values("hour")
        rows = [{"jam": f"{int(r.hour):02d}:00", "penjualan_rp": int(r.penjualan_rp), "item_terjual": int(r.item)} for r in g.itertuples()]
        busiest = max(rows, key=lambda r: r["penjualan_rp"])["jam"] if rows else None
        return {"periode": f"{start_date} s/d {end_date}", "jam_terramai": busiest, "per_jam": rows}

    def payment_breakdown(self, start_date: str, end_date: str) -> dict:
        s, e = _parse_date(start_date, "start_date"), _parse_date(end_date, "end_date")
        orders, _ = self._load()
        o = orders[(orders["date"] >= s) & (orders["date"] <= e)]
        berhasil = o[o["payment_status"] == PAID]
        return {"periode": f"{start_date} s/d {end_date}",
                "metode_pembayaran_berhasil": {k: int(v) for k, v in berhasil["payment_method"].value_counts().items()},
                "status_pembayaran_semua_pesanan": {k: int(v) for k, v in o["payment_status"].value_counts().items()}}
