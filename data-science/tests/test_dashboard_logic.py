r"""
Pengujian unit untuk logika Dashboard Bisnis Soto MasBay (streamlit_app/dashboard_logic.py).
Jalankan: data-science\.venv\Scripts\python.exe -m pytest data-science/tests/test_dashboard_logic.py -v
"""
from __future__ import annotations

import io
import os
import sys
from unittest.mock import MagicMock, patch

import pandas as pd
import pytest
from sqlalchemy import create_engine, text

DS_ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
APP_DIR = os.path.join(DS_ROOT, "streamlit_app")
if APP_DIR not in sys.path:
    sys.path.insert(0, APP_DIR)

from dashboard_logic import (  # noqa: E402
    apply_filters,
    compute_kpis,
    detect_data_source_status,
    fetch_sentiment_summary,
    format_rupiah,
    load_from_database,
    normalize_database_url,
    parse_uploaded_csv,
    validate_transactions_df,
)


def _sample_df() -> pd.DataFrame:
    return pd.DataFrame(
        [
            {
                "order_id": "ORD-20261001-00001",
                "order_datetime": "2026-10-01 09:15:00",
                "menu_item": "Soto Ayam Nasi",
                "category": "Makanan",
                "quantity": 2,
                "subtotal": 20000,
                "payment_method": "QRIS",
                "payment_status": "Berhasil",
                "queue_length": 4,
                "wait_time_minutes": 7.0,
                "data_source": "dummy",
            },
            {
                "order_id": "ORD-20261001-00001",
                "order_datetime": "2026-10-01 09:15:00",
                "menu_item": "Teh Manis",
                "category": "Minuman",
                "quantity": 1,
                "subtotal": 3000,
                "payment_method": "QRIS",
                "payment_status": "Berhasil",
                "queue_length": 4,
                "wait_time_minutes": 7.0,
                "data_source": "dummy",
            },
            {
                "order_id": "ORD-20261001-00002",
                "order_datetime": "2026-10-01 10:05:00",
                "menu_item": "Soto Sapi Pisah",
                "category": "Makanan",
                "quantity": 1,
                "subtotal": 13000,
                "payment_method": "QRIS",
                "payment_status": "Gagal",
                "queue_length": 6,
                "wait_time_minutes": None,
                "data_source": "dummy",
            },
            {
                "order_id": "ORD-20261001-00003",
                "order_datetime": "2026-10-01 10:30:00",
                "menu_item": "Soto Ceker Nasi",
                "category": "Makanan",
                "quantity": 1,
                "subtotal": 10000,
                "payment_method": "Tunai",
                "payment_status": "Berhasil",
                "queue_length": 2,
                "wait_time_minutes": 5.0,
                "data_source": "app",
            },
        ]
    )


def test_format_rupiah():
    assert format_rupiah(55876000) == "Rp 55.876.000"
    assert format_rupiah(0) == "Rp 0"
    assert format_rupiah(None) == "Rp 0"


def test_normalize_database_url():
    assert normalize_database_url("postgres://u:p@h/db") == "postgresql://u:p@h/db"
    assert normalize_database_url("postgresql://u:p@h/db") == "postgresql://u:p@h/db"
    assert normalize_database_url("  sqlite:///test.db  ") == "sqlite:///test.db"


def test_parse_uploaded_csv_errors():
    # Empty file
    df, err = parse_uploaded_csv(io.BytesIO(b""), filename="kosong.csv")
    assert df is None and "kosong" in err.lower()

    # Wrong extension
    df, err = parse_uploaded_csv(io.BytesIO(b"a,b\n1,2"), filename="data.xlsx")
    assert df is None and ".csv" in err.lower()

    # Binary content disguised as .csv
    df, err = parse_uploaded_csv(io.BytesIO(b"PK\x03\x04binarydata"), filename="fake.csv")
    assert df is None and "biner" in err.lower()


def test_validate_transactions_df_rejects_bad_inputs():
    # Missing columns
    df, err = validate_transactions_df(pd.DataFrame({"order_id": ["ORD-1"]}))
    assert df is None and "Kolom wajib hilang" in err

    # Unparseable dates
    bad_date = _sample_df()
    bad_date["order_datetime"] = "bukan-tanggal"
    df, err = validate_transactions_df(bad_date)
    assert df is None and "order_datetime" in err

    # Negative quantity
    bad_qty = _sample_df()
    bad_qty.loc[0, "quantity"] = -2
    df, err = validate_transactions_df(bad_qty)
    assert df is None and "quantity <= 0" in err


def test_compute_kpis_counts_only_berhasil_and_qris_failure_rate():
    df_valid, err = validate_transactions_df(_sample_df())
    assert err is None

    f_all, f_paid = apply_filters(
        df_valid,
        date_start=df_valid["date"].min(),
        date_end=df_valid["date"].max(),
        categories=["Makanan", "Minuman"],
        payment_methods=["QRIS", "Tunai"],
        days=["Kamis"],
        hour_range=(8, 13),
    )
    kpis = compute_kpis(f_all, f_paid)

    # Berhasil orders: ORD-1 (20000+3000=23000, 3 items, wt 7.0) + ORD-3 (10000, 1 item, wt 5.0)
    # Gagal order ORD-2 (13000) MUST NOT be counted in sales/transactions/items
    assert kpis["total_sales"] == 33000.0
    assert kpis["total_transactions"] == 2
    assert kpis["avg_order_value"] == 16500.0
    assert kpis["total_items_sold"] == 4
    assert kpis["avg_wait_time"] == 6.0
    # QRIS orders in f_all: ORD-1 (Berhasil) and ORD-2 (Gagal) -> 1/2 = 50%
    assert kpis["qris_total_orders"] == 2
    assert kpis["qris_failed_expired_orders"] == 1
    assert kpis["qris_failed_expired_pct"] == pytest.approx(50.0)


def test_detect_data_source_status():
    df_valid, _ = validate_transactions_df(_sample_df())
    mixed = detect_data_source_status(df_valid)
    assert mixed["mode"] == "mixed"
    assert mixed["has_dummy"] is True and mixed["has_app"] is True

    only_dummy = df_valid[df_valid["data_source"] == "dummy"]
    assert detect_data_source_status(only_dummy)["mode"] == "dummy"

    only_app = df_valid[df_valid["data_source"] == "app"]
    assert detect_data_source_status(only_app)["mode"] == "app"


def test_load_from_database_sqlite_join(tmp_path):
    db_file = tmp_path / "test_masbay.db"
    db_url = f"sqlite:///{db_file.as_posix()}"
    engine = create_engine(db_url)
    with engine.begin() as conn:
        conn.execute(
            text(
                """
                CREATE TABLE orders (
                    order_id TEXT PRIMARY KEY,
                    order_datetime TEXT,
                    table_number INTEGER,
                    payment_method TEXT,
                    payment_status TEXT,
                    total_items INTEGER,
                    total_price INTEGER,
                    queue_length INTEGER,
                    wait_time_minutes REAL,
                    order_status TEXT,
                    data_source TEXT
                )
                """
            )
        )
        conn.execute(
            text(
                """
                CREATE TABLE order_items (
                    id INTEGER PRIMARY KEY,
                    order_id TEXT,
                    menu_id TEXT,
                    menu_item TEXT,
                    category TEXT,
                    quantity INTEGER,
                    unit_price INTEGER,
                    subtotal INTEGER
                )
                """
            )
        )
        conn.execute(
            text(
                """
                INSERT INTO orders VALUES
                ('ORD-20261203-00001', '2026-12-03 09:30:00', 4, 'QRIS', 'Berhasil', 2, 20000, 3, 6.5, 'Selesai', 'app')
                """
            )
        )
        conn.execute(
            text(
                """
                INSERT INTO order_items VALUES
                (1, 'ORD-20261203-00001', 'M01', 'Soto Ayam Nasi', 'Makanan', 2, 10000, 20000)
                """
            )
        )
    engine.dispose()

    df, err = load_from_database(db_url)
    assert err is None
    assert len(df) == 1
    assert df.loc[0, "order_id"] == "ORD-20261203-00001"
    assert df.loc[0, "data_source"] == "app"


def test_fetch_sentiment_summary_api_and_fallback(tmp_path):
    # Test API success
    fake_resp = MagicMock()
    fake_resp.status_code = 200
    fake_resp.json.return_value = {
        "model": "LinearSVC",
        "data": {
            "total": 31,
            "ringkasan": {"positif": 31, "negatif": 0},
            "persentase": {"positif": 100.0, "negatif": 0.0},
            "reviews": [{"id": 1, "tanggal": "2026-11-18", "ulasan": "Enak!", "sentimen": "positif", "confidence": 0.9}],
            "catatan": "OK",
        },
    }
    with patch("dashboard_logic.requests.get", return_value=fake_resp) as mock_get:
        res = fetch_sentiment_summary("http://ai.local", "secret-key")
        assert res["source"] == "ai_service"
        assert res["total"] == 31
        mock_get.assert_called_once()
        assert mock_get.call_args.kwargs["headers"]["X-API-Key"] == "secret-key"

    # Test fallback to local CSV when AI URL is empty
    csv_path = tmp_path / "masbay_reviews_labeled.csv"
    csv_path.write_text("id,tanggal,ulasan,label,sumber\n1,2026-11-18,Enak banget,positif,google_maps_masbay\n", encoding="utf-8")
    res_fb = fetch_sentiment_summary(ai_service_url="", fallback_csv_path=str(csv_path))
    assert res_fb["source"] == "local_csv"
    assert res_fb["total"] == 1
    assert res_fb["ringkasan"]["positif"] == 1
