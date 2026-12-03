"""
Logika inti Dashboard Bisnis Soto MasBay (Tim Data Science A26-CS210).
Dipisahkan dari app.py agar dapat diuji otomatis (pytest) dan divalidasi di notebook.
"""
from __future__ import annotations

import io
import os
from typing import Any, BinaryIO

import pandas as pd
import requests
from sqlalchemy import create_engine, text

REQUIRED_COLS = [
    "order_id",
    "order_datetime",
    "menu_item",
    "category",
    "quantity",
    "subtotal",
    "payment_method",
    "payment_status",
    "queue_length",
    "wait_time_minutes",
]

DAY_ID = {
    "Monday": "Senin",
    "Tuesday": "Selasa",
    "Wednesday": "Rabu",
    "Thursday": "Kamis",
    "Friday": "Jumat",
    "Saturday": "Sabtu",
    "Sunday": "Minggu",
}
DAY_ORDER_ID = ["Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu", "Minggu"]

VALID_PAYMENT_STATUSES = {"Berhasil", "Gagal", "Kedaluwarsa", "Menunggu"}


def format_rupiah(value: float | int | None) -> str:
    """Format angka ke format mata uang Rupiah Indonesia."""
    if value is None or pd.isna(value):
        return "Rp 0"
    return "Rp " + f"{float(value):,.0f}".replace(",", ".")


def normalize_database_url(database_url: str) -> str:
    """Konversi skema postgres:// (lama/Heroku/Neon) ke postgresql:// untuk SQLAlchemy 2.x."""
    url = (database_url or "").strip()
    if url.startswith("postgres://"):
        return "postgresql://" + url[len("postgres://"):]
    return url


def parse_uploaded_csv(file_obj: Any, filename: str | None = None) -> tuple[pd.DataFrame | None, str | None]:
    """
    Membaca file unggahan dengan validasi format (non-CSV, file kosong, gagal decode/parse).
    Mengembalikan (DataFrame | None, pesan_error | None).
    """
    if file_obj is None:
        return None, "File tidak ditemukan."

    if filename and not filename.lower().endswith(".csv"):
        return None, f"Format file tidak didukung ('{filename}'). Harap unggah file berformat .csv."

    try:
        if hasattr(file_obj, "getvalue"):
            raw_bytes = file_obj.getvalue()
        elif hasattr(file_obj, "read"):
            raw_bytes = file_obj.read()
        elif isinstance(file_obj, (bytes, bytearray)):
            raw_bytes = bytes(file_obj)
        elif isinstance(file_obj, str):
            raw_bytes = file_obj.encode("utf-8")
        else:
            return None, "Objek file tidak dapat dibaca."
    except Exception:
        return None, "Gagal membaca isi file unggahan."

    if not raw_bytes or len(raw_bytes.strip()) == 0:
        return None, "File CSV kosong (0 byte)."

    # Deteksi sederhana file biner non-CSV (mis. Excel .xlsx / PDF / PNG yang diganti ekstensinya)
    if raw_bytes[:4] in (b"PK\x03\x04", b"%PDF", b"\x89PNG") or b"\x00" in raw_bytes[:1024]:
        return None, "Isi file bukan teks CSV yang valid (terdeteksi file biner). Pastikan mengekspor sebagai CSV UTF-8."

    try:
        text_content = raw_bytes.decode("utf-8-sig")
    except UnicodeDecodeError:
        try:
            text_content = raw_bytes.decode("latin-1")
        except Exception:
            return None, "Encoding file tidak dapat dibaca. Simpan file sebagai CSV UTF-8."

    try:
        df = pd.read_csv(io.StringIO(text_content))
    except pd.errors.EmptyDataError:
        return None, "File CSV kosong atau tidak memiliki header kolom."
    except pd.errors.ParserError:
        return None, "Format CSV rusak atau delimiter tidak valid. Pastikan file dipisahkan koma (,)."
    except Exception as exc:
        return None, f"Gagal memproses file CSV: {exc}"

    return df, None


def validate_transactions_df(df: pd.DataFrame | None) -> tuple[pd.DataFrame | None, str | None]:
    """
    Validasi struktur, tipe tanggal, dan nilai numerik pada DataFrame transaksi flat.
    Mengembalikan (df_siap, pesan_error).
    """
    if df is None or df.empty:
        return None, "File kosong atau tidak memiliki baris transaksi."

    missing = [c for c in REQUIRED_COLS if c not in df.columns]
    if missing:
        return None, "Kolom wajib hilang: " + ", ".join(missing)

    out = df.copy()

    # Validasi tanggal
    parsed_dt = pd.to_datetime(out["order_datetime"], errors="coerce")
    if parsed_dt.isna().all():
        return None, "Kolom order_datetime tidak dapat dibaca sebagai tanggal (contoh format valid: 2026-10-01 09:15:00)."
    invalid_dt_count = int(parsed_dt.isna().sum())
    if invalid_dt_count > 0:
        return None, f"Terdapat {invalid_dt_count} baris dengan format order_datetime tidak valid."
    out["order_datetime"] = parsed_dt

    # Validasi quantity & subtotal
    qty = pd.to_numeric(out["quantity"], errors="coerce")
    if qty.isna().any():
        return None, "Kolom quantity mengandung nilai bukan angka."
    if (qty <= 0).any():
        bad_qty = int((qty <= 0).sum())
        return None, f"Terdapat {bad_qty} baris dengan quantity <= 0 (negatif atau nol tidak diperbolehkan)."
    out["quantity"] = qty.astype(int)

    subtotal = pd.to_numeric(out["subtotal"], errors="coerce")
    if subtotal.isna().any():
        return None, "Kolom subtotal mengandung nilai bukan angka."
    if (subtotal < 0).any():
        bad_sub = int((subtotal < 0).sum())
        return None, f"Terdapat {bad_sub} baris dengan subtotal negatif."
    out["subtotal"] = subtotal

    out["queue_length"] = pd.to_numeric(out["queue_length"], errors="coerce")
    out["wait_time_minutes"] = pd.to_numeric(out["wait_time_minutes"], errors="coerce")

    # Normalisasi kolom string
    out["payment_method"] = out["payment_method"].fillna("Tidak Diketahui").astype(str).str.strip()
    out["payment_status"] = out["payment_status"].fillna("Menunggu").astype(str).str.strip()
    out["category"] = out["category"].fillna("Lainnya").astype(str).str.strip()
    out["menu_item"] = out["menu_item"].fillna("-").astype(str).str.strip()

    if "data_source" not in out.columns:
        out["data_source"] = "uploaded"
    else:
        out["data_source"] = out["data_source"].fillna("unknown").astype(str).str.strip().str.lower()

    # Kolom turunan waktu
    out["date"] = out["order_datetime"].dt.date
    out["hour"] = out["order_datetime"].dt.hour
    out["day_name"] = out["order_datetime"].dt.day_name().map(DAY_ID)
    out["is_weekend"] = out["order_datetime"].dt.day_of_week >= 5

    return out, None


def load_from_database(database_url: str) -> tuple[pd.DataFrame | None, str | None]:
    """
    Memuat data transaksi dari database aplikasi (PostgreSQL/SQLite) dengan menggabungkan
    tabel `orders` dan `order_items` menjadi format flat yang sama dengan transactions_flat.csv.
    """
    url = normalize_database_url(database_url)
    if not url:
        return None, "DATABASE_URL belum dikonfigurasi pada secrets atau environment variable."

    query = text(
        """
        SELECT
            oi.order_id,
            oi.menu_id,
            oi.menu_item,
            oi.category,
            oi.quantity,
            oi.unit_price,
            oi.subtotal,
            o.order_datetime,
            o.table_number,
            o.payment_method,
            o.payment_status,
            o.total_price,
            o.queue_length,
            o.wait_time_minutes,
            o.order_status,
            COALESCE(o.data_source, 'app') AS data_source
        FROM order_items oi
        INNER JOIN orders o ON oi.order_id = o.order_id
        ORDER BY o.order_datetime ASC
        """
    )

    engine = None
    try:
        engine = create_engine(url, pool_pre_ping=True)
        with engine.connect() as conn:
            df = pd.read_sql_query(query, conn)
    except Exception as exc:
        return None, f"Gagal terhubung atau membaca tabel database aplikasi: {exc}"
    finally:
        if engine is not None:
            engine.dispose()

    if df.empty:
        return None, "Database terhubung, tetapi belum ada baris transaksi di tabel orders / order_items."

    return validate_transactions_df(df)


def detect_data_source_status(df: pd.DataFrame) -> dict[str, Any]:
    """
    Mendeteksi apakah data murni dummy, murni aplikasi, campuran (mixed), atau unggahan manual.
    Mengembalikan dict: {mode, has_dummy, has_app, counts, banner_level, banner_text}.
    """
    if df is None or df.empty or "data_source" not in df.columns:
        return {
            "mode": "unknown",
            "has_dummy": False,
            "has_app": False,
            "counts": {},
            "banner_level": "info",
            "banner_text": "Asal data tidak tercatat pada kolom data_source.",
        }

    orders = df.drop_duplicates("order_id")
    counts = orders["data_source"].str.lower().value_counts().to_dict()
    has_dummy = counts.get("dummy", 0) > 0
    has_app = counts.get("app", 0) > 0

    if has_dummy and has_app:
        return {
            "mode": "mixed",
            "has_dummy": True,
            "has_app": True,
            "counts": counts,
            "banner_level": "warning",
            "banner_text": (
                f"DATA CAMPURAN (APP + DUMMY): Menampilkan {counts.get('app', 0):,} pesanan aplikasi "
                f"dan {counts.get('dummy', 0):,} pesanan DUMMY buatan tim. "
                "Angka gabungan bukan seluruhnya data operasional nyata UMKM."
            ),
        }
    if has_dummy:
        return {
            "mode": "dummy",
            "has_dummy": True,
            "has_app": False,
            "counts": counts,
            "banner_level": "warning",
            "banner_text": (
                "DATA DUMMY: Seluruh transaksi yang ditampilkan adalah data simulasi buatan tim Data Science "
                "(periode 1 Sep – 31 Okt 2026), BUKAN data penjualan operasional nyata Soto MasBay."
            ),
        }
    if has_app:
        return {
            "mode": "app",
            "has_dummy": False,
            "has_app": True,
            "counts": counts,
            "banner_level": "success",
            "banner_text": f"DATA APLIKASI: Menampilkan {counts.get('app', 0):,} transaksi tercatat dari aplikasi Soto MasBay.",
        }

    return {
        "mode": "uploaded",
        "has_dummy": False,
        "has_app": False,
        "counts": counts,
        "banner_level": "info",
        "banner_text": "DATA UNGGAHAN: Pastikan memverifikasi apakah data CSV yang diunggah merupakan data operasional nyata atau simulasi.",
    }


def apply_filters(
    df: pd.DataFrame,
    date_start: Any,
    date_end: Any,
    categories: list[str],
    payment_methods: list[str],
    days: list[str],
    hour_range: tuple[int, int],
) -> tuple[pd.DataFrame, pd.DataFrame]:
    """
    Menerapkan filter dashboard.
    Mengembalikan (df_filtered_all_status, df_filtered_paid_only).
    Penjualan hanya dihitung dari payment_status == 'Berhasil'.
    """
    mask = (
        (df["date"] >= date_start)
        & (df["date"] <= date_end)
        & (df["category"].isin(categories))
        & (df["payment_method"].isin(payment_methods))
        & (df["day_name"].isin(days))
        & (df["hour"].between(hour_range[0], hour_range[1]))
    )
    filtered_all = df[mask].copy()
    filtered_paid = filtered_all[filtered_all["payment_status"] == "Berhasil"].copy()
    return filtered_all, filtered_paid


def compute_kpis(df_all_status: pd.DataFrame, df_paid: pd.DataFrame) -> dict[str, Any]:
    """
    Menghitung seluruh KPI bisnis utama secara konsisten:
    - total_sales: total penjualan (hanya payment_status == 'Berhasil')
    - total_transactions: jumlah pesanan unik berhasil
    - avg_order_value: rata-rata nilai pesanan berhasil
    - total_items_sold: jumlah item terjual pada pesanan berhasil
    - avg_wait_time: rata-rata waktu tunggu (menit) pada pesanan berhasil yang tercatat
    - qris_total_orders: total pesanan QRIS (semua status) pada cakupan filter
    - qris_failed_expired_orders: jumlah pesanan QRIS Gagal atau Kedaluwarsa
    - qris_failed_expired_pct: persentase QRIS gagal/kedaluwarsa (0-100)
    """
    if df_paid is None or df_paid.empty:
        total_sales = 0.0
        total_transactions = 0
        avg_order_value = 0.0
        total_items_sold = 0
        avg_wait_time = None
    else:
        orders_paid = df_paid.drop_duplicates("order_id")
        total_sales = float(df_paid["subtotal"].sum())
        total_transactions = int(orders_paid["order_id"].nunique())
        avg_order_value = (total_sales / total_transactions) if total_transactions > 0 else 0.0
        total_items_sold = int(df_paid["quantity"].sum())
        wt = orders_paid["wait_time_minutes"].dropna()
        avg_wait_time = float(wt.mean()) if len(wt) > 0 else None

    if df_all_status is None or df_all_status.empty:
        qris_total = 0
        qris_failed_expired = 0
        qris_failed_expired_pct = None
    else:
        orders_all = df_all_status.drop_duplicates("order_id")
        qris_orders = orders_all[orders_all["payment_method"].str.upper() == "QRIS"]
        qris_total = int(len(qris_orders))
        qris_failed_expired = int(qris_orders["payment_status"].isin(["Gagal", "Kedaluwarsa"]).sum())
        qris_failed_expired_pct = (qris_failed_expired / qris_total * 100.0) if qris_total > 0 else None

    return {
        "total_sales": total_sales,
        "total_transactions": total_transactions,
        "avg_order_value": avg_order_value,
        "total_items_sold": total_items_sold,
        "avg_wait_time": avg_wait_time,
        "qris_total_orders": qris_total,
        "qris_failed_expired_orders": qris_failed_expired,
        "qris_failed_expired_pct": qris_failed_expired_pct,
    }


def fetch_sentiment_summary(
    ai_service_url: str | None = None,
    ai_api_key: str | None = None,
    fallback_csv_path: str | None = None,
    timeout: float = 5.0,
) -> dict[str, Any]:
    """
    Mengambil ringkasan sentimen ulasan dari endpoint Gen AI:
      GET {AI_SERVICE_URL}/api/v1/sentiment/reviews (header X-API-Key).
    Jika layanan AI tidak dikonfigurasi atau tidak dapat dijangkau, fallback ke CSV
    ulasan asli Google Maps (masbay_reviews_labeled.csv) bila tersedia.
    """
    base_url = (ai_service_url or "").strip().rstrip("/")
    if base_url and not base_url.lower().startswith(("http://", "https://")):
        base_url = f"https://{base_url}"
    api_error: str | None = None

    if base_url:
        url = f"{base_url}/api/v1/sentiment/reviews"
        headers = {"Accept": "application/json"}
        if ai_api_key:
            headers["X-API-Key"] = ai_api_key.strip()
        try:
            resp = requests.get(url, headers=headers, timeout=timeout)
            if resp.status_code == 200:
                payload = resp.json()
                data = payload.get("data", {})
                return {
                    "source": "ai_service",
                    "model": payload.get("model", "LinearSVC"),
                    "total": int(data.get("total", 0)),
                    "ringkasan": data.get("ringkasan", {}),
                    "persentase": data.get("persentase", {}),
                    "reviews": data.get("reviews", []),
                    "catatan": data.get("catatan", "Data sentimen diambil langsung dari layanan Gen AI."),
                    "error": None,
                }
            api_error = f"Layanan AI mengembalikan status HTTP {resp.status_code}."
        except Exception as exc:
            api_error = f"Layanan AI tidak dapat dijangkau ({exc})."

    # Fallback ke CSV ulasan asli berlabel (jika ada)
    if fallback_csv_path and os.path.exists(fallback_csv_path):
        try:
            rev_df = pd.read_csv(fallback_csv_path)
            if not rev_df.empty and {"ulasan", "label"}.issubset(rev_df.columns):
                total = int(len(rev_df))
                counts = rev_df["label"].astype(str).str.lower().value_counts().to_dict()
                pos = int(counts.get("positif", 0))
                neg = int(counts.get("negatif", 0))
                reviews_list = [
                    {
                        "id": int(row["id"]) if "id" in rev_df.columns and pd.notna(row["id"]) else idx + 1,
                        "tanggal": str(row["tanggal"]) if "tanggal" in rev_df.columns and pd.notna(row["tanggal"]) else "-",
                        "ulasan": str(row["ulasan"]),
                        "sentimen": str(row["label"]).lower(),
                        "confidence": None,
                    }
                    for idx, row in rev_df.iterrows()
                ]
                note_prefix = (
                    f"{api_error} " if api_error else "AI_SERVICE_URL belum dikonfigurasi. "
                )
                return {
                    "source": "local_csv",
                    "model": "Label manual (fallback CSV lokal)",
                    "total": total,
                    "ringkasan": {"positif": pos, "negatif": neg},
                    "persentase": {
                        "positif": round(pos / total * 100.0, 1) if total else 0.0,
                        "negatif": round(neg / total * 100.0, 1) if total else 0.0,
                    },
                    "reviews": reviews_list,
                    "catatan": (
                        note_prefix
                        + "Menampilkan fallback 31 ulasan ASLI Google Maps Soto MasBay yang telah dianonimkan "
                        "(masbay_reviews_labeled.csv). Seluruh ulasan berlabel positif (bintang 5)."
                    ),
                    "error": api_error,
                }
        except Exception as exc:
            return {
                "source": "unavailable",
                "model": None,
                "total": 0,
                "ringkasan": {},
                "persentase": {},
                "reviews": [],
                "catatan": f"Gagal membaca fallback CSV ulasan lokal: {exc}",
                "error": api_error or str(exc),
            }

    return {
        "source": "unavailable",
        "model": None,
        "total": 0,
        "ringkasan": {},
        "persentase": {},
        "reviews": [],
        "catatan": (
            (f"{api_error} " if api_error else "AI_SERVICE_URL belum dikonfigurasi. ")
            + "File fallback ulasan lokal (gen-ai/gen-ai/data/masbay_reviews_labeled.csv) juga tidak ditemukan "
            "di lingkungan deployment ini. Atur AI_SERVICE_URL dan AI_SERVICE_KEY di Streamlit Secrets "
            "untuk mengaktifkan ringkasan sentimen langsung dari layanan Gen AI."
        ),
        "error": api_error,
    }
