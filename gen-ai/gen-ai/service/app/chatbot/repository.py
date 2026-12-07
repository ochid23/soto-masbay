"""Akses data penjualan LANGSUNG dari database (tanpa RAG).

Skema yang diasumsikan (sama dengan data dictionary tim Data Science, data-science/data/data_dictionary.csv):

  orders(order_id, order_datetime, table_number, payment_method, payment_status, total_items,
         total_price, order_status)
  order_items(order_id, menu_id, menu_item, category, quantity, unit_price, subtotal)

Jika nama tabel/kolom di database Full-Stack berbeda, cukup ubah TABEL/KOLOM di bawah ini.
Aturan bisnis yang SAMA dengan dashboard Streamlit: penjualan hanya dari payment_status = 'Berhasil'.
Agregasi dilakukan di pure Python agar ringan di serverless (Vercel) dan tidak bergantung dialek SQL.
"""
from __future__ import annotations

import logging
from collections import Counter, defaultdict
from datetime import date, datetime

from sqlalchemy import create_engine, text

logger = logging.getLogger(__name__)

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


def _parse_dt(value) -> datetime | None:
    if value is None:
        return None
    if isinstance(value, datetime):
        return value
    s = str(value).strip()
    if not s:
        return None
    for fmt in ("%Y-%m-%d %H:%M:%S", "%Y-%m-%dT%H:%M:%S", "%Y-%m-%d %H:%M:%S.%f", "%Y-%m-%d"):
        try:
            return datetime.strptime(s[:26].split("+")[0].rstrip("Z"), fmt)
        except ValueError:
            continue
    try:
        return datetime.fromisoformat(s.replace("Z", "+00:00"))
    except ValueError:
        return None


def normalize_database_url(url: str) -> str:
    """Normalisasi URL database agar kompatibel dengan SQLAlchemy 2.0 & 2.1 (psycopg2/psycopg)."""
    cleaned = (url or "").strip()
    if cleaned.startswith("postgres://"):
        cleaned = "postgresql://" + cleaned[len("postgres://"):]
    if cleaned.startswith("postgresql://"):
        try:
            import psycopg2  # noqa: F401, PLC0415
            return "postgresql+psycopg2://" + cleaned[len("postgresql://"):]
        except ImportError:
            pass
    return cleaned


class SalesRepository:
    def __init__(self, database_url: str):
        self.database_url = normalize_database_url(database_url)
        connect_args: dict = {}
        if (
            self.database_url.startswith("postgresql")
            and "sslmode=" not in self.database_url
            and "localhost" not in self.database_url
            and "127.0.0.1" not in self.database_url
        ):
            connect_args["sslmode"] = "require"
        self.engine = create_engine(self.database_url, pool_pre_ping=True, connect_args=connect_args)

    # -- pemuatan data ----------------------------------------------------
    def _load(self) -> tuple[list[dict], list[dict]]:
        try:
            with self.engine.connect() as con:
                ord_rows = con.execute(text(f"SELECT {', '.join(C_ORDERS)} FROM {T_ORDERS}")).mappings().all()
                it_rows = con.execute(text(f"SELECT {', '.join(C_ITEMS)} FROM {T_ITEMS}")).mappings().all()
        except Exception as exc:  # noqa: BLE001 - semua galat koneksi/SQL dibungkus satu jenis
            logger.error("SalesRepository._load gagal (%s): %s", type(exc).__name__, exc)
            raise DatabaseError("Database penjualan tidak dapat diakses saat ini.") from exc

        orders: list[dict] = []
        for r in ord_rows:
            dt = _parse_dt(r["order_datetime"])
            if dt is None:
                continue
            orders.append({
                "order_id": r["order_id"],
                "date": dt.date(),
                "hour": dt.hour,
                "payment_method": str(r["payment_method"] or ""),
                "payment_status": str(r["payment_status"] or ""),
                "order_status": str(r["order_status"] or ""),
            })

        items: list[dict] = [
            {
                "order_id": r["order_id"],
                "menu_item": str(r["menu_item"] or ""),
                "category": str(r["category"] or ""),
                "quantity": int(r["quantity"] or 0),
                "subtotal": int(r["subtotal"] or 0),
            }
            for r in it_rows
        ]
        return orders, items

    def _paid_items(self, start: str, end: str) -> tuple[list[dict], list[dict]]:
        s, e = _parse_date(start, "start_date"), _parse_date(end, "end_date")
        if s > e:
            raise ValueError("start_date tidak boleh setelah end_date.")
        orders, items = self._load()
        paid_map = {
            o["order_id"]: o
            for o in orders
            if o["payment_status"] == PAID and s <= o["date"] <= e
        }
        joined = [
            {**it, "date": paid_map[it["order_id"]]["date"], "hour": paid_map[it["order_id"]]["hour"]}
            for it in items
            if it["order_id"] in paid_map
        ]
        return list(paid_map.values()), joined

    # -- fungsi yang dipanggil sebagai tool oleh LLM -------------------------
    def data_range(self) -> dict:
        orders, _ = self._load()
        if not orders:
            return {"ada_data": False}
        dates = [o["date"] for o in orders]
        return {
            "ada_data": True,
            "tanggal_awal": str(min(dates)),
            "tanggal_akhir": str(max(dates)),
            "jumlah_pesanan_tercatat": len(orders),
        }

    def sales_summary(self, start_date: str, end_date: str) -> dict:
        _, it = self._paid_items(start_date, end_date)
        n = len({r["order_id"] for r in it})  # hanya pesanan yang punya item (sama dengan dashboard Streamlit)
        total = sum(r["subtotal"] for r in it)
        total_items = sum(r["quantity"] for r in it)
        return {
            "periode": f"{start_date} s/d {end_date}",
            "jumlah_transaksi": n,
            "total_penjualan_rp": total,
            "rata_rata_nilai_pesanan_rp": int(round(total / n)) if n else 0,
            "total_item_terjual": total_items,
        }

    def top_menu(self, start_date: str, end_date: str, limit: int = 5, order: str = "terlaris") -> dict:
        limit = max(1, min(int(limit), 20))
        _, it = self._paid_items(start_date, end_date)
        agg: dict[str, list[int]] = defaultdict(lambda: [0, 0])
        for r in it:
            agg[r["menu_item"]][0] += r["quantity"]
            agg[r["menu_item"]][1] += r["subtotal"]
        sorted_items = sorted(agg.items(), key=lambda kv: kv[1][0], reverse=(order != "tersedikit"))[:limit]
        return {
            "periode": f"{start_date} s/d {end_date}",
            "urutan": order,
            "menu": [
                {"menu": name, "jumlah_terjual": vals[0], "penjualan_rp": vals[1]}
                for name, vals in sorted_items
            ],
        }

    def sales_by_hour(self, start_date: str, end_date: str) -> dict:
        _, it = self._paid_items(start_date, end_date)
        agg: dict[int, list[int]] = defaultdict(lambda: [0, 0])
        for r in it:
            agg[r["hour"]][0] += r["subtotal"]
            agg[r["hour"]][1] += r["quantity"]
        rows = [
            {"jam": f"{h:02d}:00", "penjualan_rp": vals[0], "item_terjual": vals[1]}
            for h, vals in sorted(agg.items())
        ]
        busiest = max(rows, key=lambda r: r["penjualan_rp"])["jam"] if rows else None
        return {"periode": f"{start_date} s/d {end_date}", "jam_terramai": busiest, "per_jam": rows}

    def payment_breakdown(self, start_date: str, end_date: str) -> dict:
        s, e = _parse_date(start_date, "start_date"), _parse_date(end_date, "end_date")
        orders, _ = self._load()
        in_range = [o for o in orders if s <= o["date"] <= e]
        paid_methods = Counter(o["payment_method"] for o in in_range if o["payment_status"] == PAID)
        all_statuses = Counter(o["payment_status"] for o in in_range)
        return {
            "periode": f"{start_date} s/d {end_date}",
            "metode_pembayaran_berhasil": dict(paid_methods),
            "status_pembayaran_semua_pesanan": dict(all_statuses),
        }
