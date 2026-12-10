"""Asisten rekomendasi menu Soto MasBay dengan cadangan berbasis aturan (A3 - Handoff DS).

Aturan utama:
1. Hanya merekomendasikan menu yang tersedia (isAvailable = true).
2. Mematuhi preferensi budget (misal 'budget 15 ribu') dan preferensi rasa/bahan ('tidak pedas', 'ayam', 'sapi', 'ceker', 'pisah', dll.).
3. Tidak mengarang atribut yang tidak ada di data (mencatat bahwa kuah soto bawaan tidak pedas dan sambal disajikan terpisah; atribut menunggu konfirmasi owner).
4. Menolak pertanyaan di luar topik menu/makanan Soto MasBay (off_topic = true).
5. Jika API generatif gagal / kuota habis / tidak dikonfigurasi, otomatis fallback ke rekomendasi berbasis aturan (fallback = true, HTTP 200).
"""
from __future__ import annotations

import csv
import re
from pathlib import Path

from .chatbot.llm import LLMClient, LLMUnavailable

MENU_KEYWORDS = (
    "menu", "rekomendasi", "saran", "pesan", "makan", "minum", "soto", "ayam", "sapi",
    "ceker", "sayap", "kepala", "teh", "jeruk", "kopi", "nutrisari", "air", "es",
    "pedas", "pedes", "kuah", "nasi", "pisah", "budget", "bajet", "uang", "harga",
    "murah", "hemat", "kenyang", "lauk", "tambahan", "sarapan", "siang", "paket",
    "kombinasi", "ribu", "rb", "lapar", "haus", "segar", "manis", "hangat", "dingin",
)

OFF_TOPIC_REPLY = (
    "Maaf, saya hanya bisa membantu rekomendasi menu, paket hemat, dan pilihan makanan/minuman "
    "di Soto MasBay. Coba tanyakan misalnya: \"Rekomendasi menu tidak pedas dengan budget 15 ribu\"."
)


def load_menu_attributes(csv_path: Path) -> list[dict]:
    items: list[dict] = []
    with csv_path.open("r", encoding="utf-8", newline="") as f:
        for row in csv.DictReader(f):
            items.append(
                {
                    "id": int(row["id"]),
                    "code": row["code"].strip(),
                    "name": row["name"].strip(),
                    "category": row["category"].strip(),
                    "variant": row["variant"].strip(),
                    "price": int(row["price"]),
                    "isSpicy": row.get("is_spicy", "tidak_pedas").strip() == "pedas",
                    "mainIngredient": row.get("main_ingredient", "").strip(),
                    "suitableFor": [s.strip() for s in row.get("suitable_for", "").split(";") if s.strip()],
                    "ownerConfirmed": row.get("owner_confirmed", "false").strip().lower() == "true",
                    "isAvailable": True,
                }
            )
    return items


def parse_budget(message: str, explicit_budget: int | None = None) -> int | None:
    if explicit_budget is not None and explicit_budget > 0:
        return int(explicit_budget)
    low = (message or "").lower().replace(".", "").replace(",", "")
    # Cocokkan pola: "15 ribu", "15rb", "15k", "rp 15000", "budget 20000"
    m_rb = re.search(r"(\d+)\s*(?:ribu|rb|k)\b", low)
    if m_rb:
        return int(m_rb.group(1)) * 1000
    m_rp = re.search(r"(?:rp\s*|budget\s*|bajet\s*|maksimal\s*|maks\s*|uang\s*)(\d{4,6})\b", low)
    if m_rp:
        return int(m_rp.group(1))
    return None


def is_menu_topic(message: str) -> bool:
    low = (message or "").lower()
    if any(re.search(rf"\b{re.escape(kw)}\b", low) for kw in MENU_KEYWORDS):
        return True
    if parse_budget(low) is not None:
        return True
    return False


class MenuRecommender:
    def __init__(self, menu_csv: Path, llm: LLMClient | None = None):
        self.menu_csv = menu_csv
        self.llm = llm

    def _get_available_menu(self, available_ids: list[int] | None = None) -> list[dict]:
        all_items = load_menu_attributes(self.menu_csv)
        if available_ids is None:
            return [m for m in all_items if m["isAvailable"]]
        allowed = set(int(i) for i in available_ids)
        return [m for m in all_items if m["id"] in allowed]

    def _rule_based_recommend(
        self,
        message: str,
        available: list[dict],
        budget: int | None,
    ) -> tuple[str, list[dict]]:
        low = message.lower()
        want_no_spicy = any(k in low for k in ("tidak pedas", "nggak pedas", "ga pedas", "gak pedas", "tanpa pedas", "anti pedas"))
        want_pisah = "pisah" in low
        want_sapi = "sapi" in low
        want_ceker = "ceker" in low
        want_ayam = "ayam" in low
        want_drink_only = any(k in low for k in ("minum", "haus", "minuman")) and not any(
            k in low for k in ("soto", "makan", "lapar", "nasi", "paket", "ayam", "sapi", "ceker")
        )

        pool = [m for m in available if (not want_no_spicy or not m["isSpicy"])]
        mains = [m for m in pool if m["category"] == "Makanan"]
        drinks = [m for m in pool if m["category"] == "Minuman"]
        extras = [m for m in pool if m["category"] == "Tambahan"]

        if want_sapi:
            mains_pref = [m for m in mains if "sapi" in m["name"].lower()] or mains
        elif want_ceker:
            mains_pref = [m for m in mains if "ceker" in m["name"].lower()] or mains
        elif want_ayam:
            mains_pref = [m for m in mains if "ayam" in m["name"].lower()] or mains
        else:
            mains_pref = mains

        if want_pisah:
            mains_pref = [m for m in mains_pref if m["variant"].lower() == "pisah"] or mains_pref

        mains_pref = sorted(mains_pref, key=lambda x: x["price"])
        drinks_sorted = sorted(drinks, key=lambda x: x["price"])
        extras_sorted = sorted(extras, key=lambda x: x["price"])

        chosen: list[dict] = []
        if want_drink_only:
            for d in drinks_sorted:
                if budget is None or d["price"] <= budget:
                    chosen.append(d)
                if len(chosen) >= 3:
                    break
        else:
            # Cari kombinasi terbaik (1 makanan utama + 1 minuman + opsional tambahan) sesuai budget
            main_pick = None
            for m in mains_pref:
                if budget is None or m["price"] <= budget:
                    main_pick = m
                    break
            if main_pick:
                chosen.append(main_pick)
                rem = (budget - main_pick["price"]) if budget is not None else None
                # Pilih minuman pendamping (utamakan Teh Manis jika masuk budget)
                drink_candidates = sorted(
                    drinks_sorted,
                    key=lambda d: (0 if "teh manis" in d["name"].lower() else 1, d["price"]),
                )
                for d in drink_candidates:
                    if rem is None or d["price"] <= rem:
                        chosen.append(d)
                        if rem is not None:
                            rem -= d["price"]
                        break
                # Jika masih cukup sisa budget, tambahkan lauk tambahan (+ Ceker Rp1.000)
                if rem is not None and rem >= 1000:
                    for ex in extras_sorted:
                        if ex["price"] <= rem:
                            chosen.append(ex)
                            rem -= ex["price"]
                            break

        if not chosen:
            cheapest = sorted(pool, key=lambda x: x["price"])[:2]
            if not cheapest:
                return (
                    "Maaf, saat ini tidak ada menu tersedia yang cocok dengan kriteria tersebut.",
                    [],
                )
            min_price = cheapest[0]["price"]
            return (
                f"Dengan budget Rp{budget:,} belum ada paket makanan utama yang cocok "
                f"(menu termurah tersedia mulai Rp{min_price:,}, misalnya {cheapest[0]['name']}).",
                cheapest,
            )

        total = sum(c["price"] for c in chosen)
        lines = [f"- **{c['name']}** ({c['category']}) — Rp{c['price']:,}" for c in chosen]
        notes: list[str] = []
        if want_no_spicy:
            notes.append(
                "Semua menu soto bawaan di Soto MasBay disajikan kuah gurih tidak pedas (sambal terpisah; "
                "atribut rasa menunggu konfirmasi akhir owner)."
            )
        if budget is not None:
            sisa = budget - total
            notes.append(f"Total paket: **Rp{total:,}** (masih hemat Rp{sisa:,} dari budget Rp{budget:,}).")
        else:
            notes.append(f"Total perkiraan: **Rp{total:,}**.")

        answer = (
            "Berikut rekomendasi kombinasi menu tersedia dari Soto MasBay:\n"
            + "\n".join(lines)
            + "\n\n"
            + " ".join(notes)
        )
        return answer, chosen

    def recommend(
        self,
        message: str,
        available_menu_ids: list[int] | None = None,
        max_budget: int | None = None,
        force_fallback: bool = False,
    ) -> dict:
        if not is_menu_topic(message) and max_budget is None:
            return {
                "answer": OFF_TOPIC_REPLY,
                "recommendedItems": [],
                "totalPrice": 0,
                "fallback": False,
                "offTopic": True,
            }

        available = self._get_available_menu(available_menu_ids)
        budget = parse_budget(message, max_budget)
        rule_answer, chosen = self._rule_based_recommend(message, available, budget)
        rec_items = [
            {
                "id": c["id"],
                "code": c["code"],
                "name": c["name"],
                "category": c["category"],
                "price": c["price"],
            }
            for c in chosen
        ]
        total_price = sum(c["price"] for c in chosen)

        # Jika LLM tidak dikonfigurasi atau diminta fallback, langsung pakai cadangan berbasis aturan
        if force_fallback or self.llm is None or not getattr(self.llm, "api_key", ""):
            return {
                "answer": rule_answer,
                "recommendedItems": rec_items,
                "totalPrice": total_price,
                "fallback": True,
                "offTopic": False,
            }

        # Coba LLM generatif dengan konteks menu tersedia; jika gagal/timeout/kuota habis, fallback otomatis!
        menu_catalog = "\n".join(
            f"- ID {m['id']} | {m['name']} ({m['category']}) | Rp{m['price']:,} | bahan: {m['mainIngredient']} | pedas: {'ya' if m['isSpicy'] else 'tidak (sambal terpisah)'}"
            for m in available
        )
        sys_prompt = (
            "Kamu asisten rekomendasi menu Soto MasBay (Yogyakarta). "
            "HANYA rekomendasikan menu dari daftar tersedia di bawah ini, jangan mengarang menu atau atribut baru. "
            "Sebutkan harga tiap item dan totalnya dalam Rupiah. Jawab singkat, ramah, dalam Bahasa Indonesia.\n\n"
            f"Daftar menu tersedia:\n{menu_catalog}\n\n"
            "Catatan: atribut pedas/bahan bersifat sementara menunggu konfirmasi owner."
        )
        user_msg = message if budget is None else f"{message} (budget maksimal Rp{budget:,})"
        try:
            resp = self.llm.chat(
                [
                    {"role": "system", "content": sys_prompt},
                    {"role": "user", "content": user_msg},
                ],
                tools=None,
            )
            llm_text = (resp.get("content") or "").strip()
            if llm_text:
                return {
                    "answer": llm_text,
                    "recommendedItems": rec_items,
                    "totalPrice": total_price,
                    "fallback": False,
                    "offTopic": False,
                }
        except LLMUnavailable:
            pass

        return {
            "answer": rule_answer,
            "recommendedItems": rec_items,
            "totalPrice": total_price,
            "fallback": True,
            "offTopic": False,
        }
