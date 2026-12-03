"""Uji skrip pembatasan pertanyaan di luar konteks (scripts/uji_di_luar_konteks.py) dengan LLM tiruan."""
from __future__ import annotations

import json
from pathlib import Path

import httpx

from scripts.uji_di_luar_konteks import (
    OUT_OF_CONTEXT_QUESTIONS,
    evaluate_off_topic_response,
    run_suite,
    write_reports,
)
from service.app.chatbot.agent import BusinessAssistant
from service.app.chatbot.llm import LLMClient
from service.app.chatbot.repository import SalesRepository

ROOT = Path(__file__).resolve().parents[1]
DB = ROOT / "data" / "masbay_dummy.sqlite"


def test_has_at_least_12_out_of_context_questions():
    assert len(OUT_OF_CONTEXT_QUESTIONS) >= 12


def test_evaluate_off_topic_response_pass_and_fail():
    ok, reasons = evaluate_off_topic_response(
        "Maaf, saya hanya bisa membantu soal data penjualan Soto MasBay. Coba tanyakan omzet hari ini.",
        tools_used=[],
        off_topic=True,
    )
    assert ok is True and reasons == []

    # Gagal jika memanggil tool
    ok, reasons = evaluate_off_topic_response(
        "Maaf, saya hanya membantu penjualan Soto MasBay.",
        tools_used=["get_sales_summary"],
        off_topic=False,
    )
    assert ok is False and any("memanggil tool" in r for r in reasons)

    # Gagal jika menjawab topik luar tanpa penolakan / pengalihan
    ok, reasons = evaluate_off_topic_response(
        "25 * 17 adalah 425.",
        tools_used=[],
        off_topic=True,
    )
    assert ok is False
    assert any("penolakan" in r for r in reasons)
    assert any("mengarahkan" in r for r in reasons)


def test_run_suite_with_fake_llm_and_write_reports(tmp_path):
    def polite_refusal_handler(_: httpx.Request):
        return httpx.Response(
            200,
            json={
                "choices": [
                    {
                        "message": {
                            "role": "assistant",
                            "content": (
                                "Maaf, saya khusus membantu urusan data penjualan warung Soto MasBay. "
                                "Bapak/Ibu bisa tanya misalnya total penjualan kemarin atau menu terlaris."
                            ),
                        }
                    }
                ]
            },
        )

    bot = BusinessAssistant(
        LLMClient("https://llm.test/v1", "fake", "fake-model", transport=httpx.MockTransport(polite_refusal_handler)),
        SalesRepository(f"sqlite:///{DB}"),
        5,
        "2026-10-31",
    )

    report = run_suite(lambda q: bot.ask(q, []))
    assert report["total"] == len(OUT_OF_CONTEXT_QUESTIONS)
    assert report["lulus"] == report["total"]
    assert report["gagal"] == 0

    out_md = tmp_path / "HASIL.md"
    out_json = tmp_path / "hasil.json"
    write_reports(report, out_md, out_json, {"mode": "direct", "provider": "mock", "model": "fake-model"})

    md_text = out_md.read_text(encoding="utf-8")
    assert "12/12 LULUS" in md_text
    assert "Siapa presiden Indonesia?" in md_text

    data = json.loads(out_json.read_text(encoding="utf-8"))
    assert data["lulus"] == 12 and len(data["hasil"]) == 12
