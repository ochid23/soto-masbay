"""Penentuan aspek ulasan pelanggan Soto MasBay berbasis kata kunci (A2 - Handoff DS).

Kategori aspek mengikuti permintaan tim Data Science:
- Rasa
- Harga
- Pelayanan
- Antrean/Waktu Tunggu
- Tempat
- Lainnya
"""
from __future__ import annotations

import re

ASPECT_RULES: list[tuple[str, tuple[str, ...]]] = [
    (
        "Antrean/Waktu Tunggu",
        (
            "antre", "antri", "lama", "nunggu", "menunggu", "cepat saji", "cepet",
            "waiting", "ramai banget", "rame banget", "penuh", "desak",
        ),
    ),
    (
        "Pelayanan",
        (
            "pelayan", "layan", "ramah", "jutek", "kasir", "karyawan", "pegawai",
            "mbak", "mas ", "ibuk", "penjual", "owner", "service", "servis", "sopan",
        ),
    ),
    (
        "Harga",
        (
            "harga", "murah", "mahal", "terjangkau", "kantong", "mahasiswa",
            "worth", "goceng", "ceban", "ribu", "ekonomis", "hemat",
        ),
    ),
    (
        "Tempat",
        (
            "tempat", "bersih", "kotor", "parkir", "nyaman", "panas", "gerah",
            "luas", "sempit", "meja", "kursi", "lokasi", "suasana", "warung",
        ),
    ),
    (
        "Rasa",
        (
            "enak", "sedap", "sedapp", "segar", "seger", "gurih", "hambar", "asin",
            "manis", "kuah", "soto", "ceker", "ayam", "sapi", "sambal", "sambel",
            "porsi", "mantap", "mantul", "endul", "endwul", "lezat", "nikmat",
            "bumbu", "teh", "jeruk", "rasa", "daging", "nasi", "koya", "gorengan",
        ),
    ),
]


def detect_aspect(text: str) -> str:
    """Klasifikasikan aspek dominan dari teks ulasan pelanggan."""
    low = re.sub(r"\s+", " ", (text or "").lower()).strip()
    if not low:
        return "Lainnya"
    for aspect, keywords in ASPECT_RULES:
        if any(kw in low for kw in keywords):
            return aspect
    return "Lainnya"
