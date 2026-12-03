"""Uji kompatibilitas SalesRepository dengan skema database back-end produksi (Neon PostgreSQL / SQLite)."""
from __future__ import annotations

import sqlite3

from service.app.chatbot.repository import SalesRepository, normalize_database_url


def test_normalize_database_url():
    assert (
        normalize_database_url("postgres://u:p@ep-1.aws.neon.tech/neondb?sslmode=require")
        == "postgresql://u:p@ep-1.aws.neon.tech/neondb?sslmode=require"
    )
    assert (
        normalize_database_url("postgresql://u:p@ep-1.aws.neon.tech/neondb?sslmode=require")
        == "postgresql://u:p@ep-1.aws.neon.tech/neondb?sslmode=require"
    )
    assert normalize_database_url("sqlite:///data/test.sqlite") == "sqlite:///data/test.sqlite"


def _create_backend_schema_db(db_path):
    """Buat SQLite sementara dengan skema PERSIS seperti docs/api-contract.md §10."""
    with sqlite3.connect(db_path) as con:
        con.executescript(
            """
            CREATE TABLE orders (
                order_id TEXT PRIMARY KEY,
                order_datetime TEXT NOT NULL,
                table_number INTEGER NOT NULL,
                payment_method TEXT NOT NULL,
                payment_status TEXT NOT NULL,
                total_items INTEGER NOT NULL,
                total_price INTEGER NOT NULL,
                queue_length INTEGER DEFAULT 0,
                wait_time_minutes REAL,
                order_status TEXT NOT NULL,
                data_source TEXT NOT NULL DEFAULT 'app',
                queue_number INTEGER,
                note TEXT,
                paid_at TEXT,
                completed_at TEXT,
                updated_at TEXT
            );

            CREATE TABLE order_items (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                order_id TEXT NOT NULL,
                menu_id TEXT NOT NULL,
                menu_item TEXT NOT NULL,
                category TEXT NOT NULL,
                quantity INTEGER NOT NULL,
                unit_price INTEGER NOT NULL,
                subtotal INTEGER NOT NULL,
                temperature TEXT
            );
            """
        )


def test_repository_with_exact_backend_schema_excludes_unpaid_orders(tmp_path):
    db_path = tmp_path / "backend_app.sqlite"
    _create_backend_schema_db(db_path)

    with sqlite3.connect(db_path) as con:
        con.executemany(
            """
            INSERT INTO orders (
                order_id, order_datetime, table_number, payment_method, payment_status,
                total_items, total_price, queue_length, wait_time_minutes, order_status,
                data_source, queue_number, note, paid_at, completed_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            [
                # Berhasil (QRIS) -> DIHITUNG
                ("ORD-20261203-00001", "2026-12-03 09:15:00", 3, "QRIS", "Berhasil",
                 3, 23000, 1, 6.5, "Selesai", "app", 1, "tanpa seledri",
                 "2026-12-03 09:15:30", "2026-12-03 09:22:00", "2026-12-03 09:22:00"),
                # Berhasil (Tunai) -> DIHITUNG
                ("ORD-20261203-00002", "2026-12-03 10:30:00", 5, "Tunai", "Berhasil",
                 1, 11000, 2, None, "Diproses", "app", 2, None,
                 "2026-12-03 10:31:00", None, "2026-12-03 10:31:00"),
                # Menunggu (belum bayar) -> TIDAK boleh dihitung sebagai penjualan
                ("ORD-20261203-00003", "2026-12-03 10:45:00", 7, "Tunai", "Menunggu",
                 2, 24000, 0, None, "Belum Masuk Antrean", "app", 3, "tunggu kasir",
                 None, None, "2026-12-03 10:45:00"),
                # Gagal & Kedaluwarsa -> TIDAK boleh dihitung sebagai penjualan
                ("ORD-20261203-00004", "2026-12-03 11:00:00", 2, "QRIS", "Gagal",
                 1, 10000, 0, None, "Belum Masuk Antrean", "app", 4, None,
                 None, None, "2026-12-03 11:01:00"),
                ("ORD-20261203-00005", "2026-12-03 11:10:00", 4, "QRIS", "Kedaluwarsa",
                 1, 13000, 0, None, "Belum Masuk Antrean", "app", 5, None,
                 None, None, "2026-12-03 11:25:00"),
            ],
        )
        con.executemany(
            """
            INSERT INTO order_items (
                order_id, menu_id, menu_item, category, quantity, unit_price, subtotal, temperature
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
            """,
            [
                ("ORD-20261203-00001", "M01", "Soto Ayam Nasi", "Makanan", 2, 10000, 20000, None),
                ("ORD-20261203-00001", "M10", "Teh Manis", "Minuman", 1, 3000, 3000, "dingin"),
                ("ORD-20261203-00002", "M02", "Soto Sapi Nasi", "Makanan", 1, 11000, 11000, None),
                # Item milik pesanan 'Menunggu', 'Gagal', 'Kedaluwarsa' -> harus terfilter
                ("ORD-20261203-00003", "M04", "Soto Ayam Pisah", "Makanan", 2, 12000, 24000, None),
                ("ORD-20261203-00004", "M01", "Soto Ayam Nasi", "Makanan", 1, 10000, 10000, None),
                ("ORD-20261203-00005", "M05", "Soto Sapi Pisah", "Makanan", 1, 13000, 13000, None),
            ],
        )

    repo = SalesRepository(f"sqlite:///{db_path}")

    dr = repo.data_range()
    assert dr == {
        "ada_data": True,
        "tanggal_awal": "2026-12-03",
        "tanggal_akhir": "2026-12-03",
        "jumlah_pesanan_tercatat": 5,
    }

    summary = repo.sales_summary("2026-12-03", "2026-12-03")
    assert summary["jumlah_transaksi"] == 2
    assert summary["total_penjualan_rp"] == 34000
    assert summary["total_item_terjual"] == 4
    assert summary["rata_rata_nilai_pesanan_rp"] == 17000

    top = repo.top_menu("2026-12-03", "2026-12-03", limit=5)["menu"]
    names = [m["menu"] for m in top]
    assert names[0] == "Soto Ayam Nasi"
    assert "Soto Ayam Pisah" not in names  # pesanan Menunggu tidak masuk
    assert "Soto Sapi Pisah" not in names  # pesanan Kedaluwarsa tidak masuk

    by_hour = repo.sales_by_hour("2026-12-03", "2026-12-03")
    assert by_hour["jam_terramai"] == "09:00"
    assert [r["jam"] for r in by_hour["per_jam"]] == ["09:00", "10:00"]

    pay = repo.payment_breakdown("2026-12-03", "2026-12-03")
    assert pay["metode_pembayaran_berhasil"] == {"QRIS": 1, "Tunai": 1}
    assert pay["status_pembayaran_semua_pesanan"] == {
        "Berhasil": 2,
        "Menunggu": 1,
        "Gagal": 1,
        "Kedaluwarsa": 1,
    }


def test_repository_handles_empty_tables(tmp_path):
    db_path = tmp_path / "empty_backend.sqlite"
    _create_backend_schema_db(db_path)
    repo = SalesRepository(f"sqlite:///{db_path}")

    assert repo.data_range() == {"ada_data": False}
    assert repo.sales_summary("2026-12-03", "2026-12-03")["jumlah_transaksi"] == 0
    assert repo.top_menu("2026-12-03", "2026-12-03")["menu"] == []
    assert repo.sales_by_hour("2026-12-03", "2026-12-03")["jam_terramai"] is None
