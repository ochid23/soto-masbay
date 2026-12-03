"""Definisi tool (function calling) + eksekutornya."""
from __future__ import annotations

import json

from .repository import DatabaseError, SalesRepository

DATE_PROPS = {
    "start_date": {"type": "string", "description": "Tanggal mulai, format YYYY-MM-DD (inklusif)."},
    "end_date": {"type": "string", "description": "Tanggal akhir, format YYYY-MM-DD (inklusif)."},
}

TOOL_SPECS = [
    {"type": "function", "function": {
        "name": "get_data_range",
        "description": "Rentang tanggal data pesanan yang tersedia di database. Panggil dulu jika ragu periode apa yang ada datanya.",
        "parameters": {"type": "object", "properties": {}}}},
    {"type": "function", "function": {
        "name": "get_sales_summary",
        "description": "Ringkasan penjualan (jumlah transaksi, total penjualan Rp, rata-rata nilai pesanan, total item) pada rentang tanggal. Hanya pembayaran berhasil.",
        "parameters": {"type": "object", "properties": DATE_PROPS, "required": ["start_date", "end_date"]}}},
    {"type": "function", "function": {
        "name": "get_top_menu",
        "description": "Menu terlaris atau tersedikit terjual pada rentang tanggal.",
        "parameters": {"type": "object", "properties": {
            **DATE_PROPS,
            "limit": {"type": "integer", "description": "Jumlah menu (1-20), default 5."},
            "order": {"type": "string", "enum": ["terlaris", "tersedikit"]}},
            "required": ["start_date", "end_date"]}}},
    {"type": "function", "function": {
        "name": "get_sales_by_hour",
        "description": "Penjualan per jam dan jam terramai pada rentang tanggal.",
        "parameters": {"type": "object", "properties": DATE_PROPS, "required": ["start_date", "end_date"]}}},
    {"type": "function", "function": {
        "name": "get_payment_breakdown",
        "description": "Proporsi metode pembayaran (QRIS/Tunai) dan status pembayaran pada rentang tanggal.",
        "parameters": {"type": "object", "properties": DATE_PROPS, "required": ["start_date", "end_date"]}}},
]


def execute_tool(repo: SalesRepository, name: str, arguments: str | dict) -> str:
    """Jalankan tool dan kembalikan JSON string. Galat dikembalikan sebagai JSON agar LLM bisa menjelaskannya."""
    try:
        args = json.loads(arguments) if isinstance(arguments, str) else (arguments or {})
        if not isinstance(args, dict):
            raise ValueError("argumen tool harus berupa objek JSON")
        fn = {
            "get_data_range": lambda a: repo.data_range(),
            "get_sales_summary": lambda a: repo.sales_summary(a["start_date"], a["end_date"]),
            "get_top_menu": lambda a: repo.top_menu(a["start_date"], a["end_date"], a.get("limit", 5), a.get("order", "terlaris")),
            "get_sales_by_hour": lambda a: repo.sales_by_hour(a["start_date"], a["end_date"]),
            "get_payment_breakdown": lambda a: repo.payment_breakdown(a["start_date"], a["end_date"]),
        }.get(name)
        if fn is None:
            return json.dumps({"error": f"tool tidak dikenal: {name}"})
        return json.dumps(fn(args), ensure_ascii=False)
    except DatabaseError as exc:
        return json.dumps({"error": str(exc), "kode": "DATABASE_UNAVAILABLE"}, ensure_ascii=False)
    except (ValueError, KeyError, TypeError) as exc:
        return json.dumps({"error": f"argumen tidak valid: {exc}"}, ensure_ascii=False)
