"""Uji REST API sentimen + chatbot (LLM dimock, database SQLite contoh)."""
from __future__ import annotations

import json
import sqlite3
from pathlib import Path

import httpx
import pytest
from fastapi.testclient import TestClient

from service.app.chatbot.agent import BusinessAssistant
from service.app.chatbot.llm import LLMClient
from service.app.chatbot.repository import SalesRepository
from service.app.config import Settings
from service.app.main import create_app
from service.app.sentiment import SentimentService

ROOT = Path(__file__).resolve().parents[1]
DB = ROOT / "data" / "masbay_dummy.sqlite"


@pytest.fixture(scope="module")
def svc():
    s = SentimentService(ROOT / "ml/artifacts/sentiment_model.joblib")
    s.load()
    return s


def make_llm(handler):
    return LLMClient("https://llm.test/v1", "k", "m", transport=httpx.MockTransport(handler))


def make_client(svc, handler=None, **settings):
    st = Settings(**settings)
    bot = BusinessAssistant(make_llm(handler or (lambda r: httpx.Response(500))),
                            SalesRepository(f"sqlite:///{DB}"), 5, "2026-10-31")
    return TestClient(create_app(st, bot, svc))


# ------------------------------------------------------------- sentimen
def test_health(svc):
    r = make_client(svc).get("/health")
    assert r.status_code == 200 and r.json()["model_loaded"] is True


def test_predict_positive_and_negative(svc):
    c = make_client(svc)
    pos = c.post("/api/v1/sentiment/predict", json={"text": "Sotonya enak banget, murah, pelayanan ramah!"}).json()
    neg = c.post("/api/v1/sentiment/predict", json={"text": "Makanannya tidak enak, pelayanan lama dan kecewa banget"}).json()
    assert pos["data"]["label"] == "positif"
    assert neg["data"]["label"] == "negatif"
    assert 0 <= pos["data"]["confidence"] <= 1


@pytest.mark.parametrize("payload", [{"text": ""}, {"text": "   "}, {"text": 12345}, {"text": None}, {}, {"text": "a" * 1001}])
def test_predict_invalid_input_is_400(svc, payload):
    r = make_client(svc).post("/api/v1/sentiment/predict", json=payload)
    assert r.status_code == 400
    assert r.json()["error"]["code"] == "VALIDATION_ERROR"


def test_predict_batch_and_limits(svc):
    c = make_client(svc, max_batch=2)
    ok = c.post("/api/v1/sentiment/predict-batch", json={"texts": ["enak", "tidak enak sama sekali"]})
    assert ok.status_code == 200 and len(ok.json()["data"]) == 2
    assert c.post("/api/v1/sentiment/predict-batch", json={"texts": ["a", "b", "c"]}).status_code == 400
    assert c.post("/api/v1/sentiment/predict-batch", json={"texts": ["a", " "]}).status_code == 400


def test_model_unavailable_is_503(tmp_path):
    missing = SentimentService(tmp_path / "tidak_ada.joblib")
    r = make_client(missing).post("/api/v1/sentiment/predict", json={"text": "enak"})
    assert r.status_code == 503 and r.json()["error"]["code"] == "MODEL_UNAVAILABLE"


def test_reviews_endpoint_for_dashboard(svc):
    d = make_client(svc, reviews_csv=ROOT / "data/masbay_reviews_labeled.csv").get("/api/v1/sentiment/reviews").json()["data"]
    assert d["total"] == 31 and d["ringkasan"]["positif"] + d["ringkasan"]["negatif"] == 31
    assert "nama" not in d["reviews"][0]  # privasi: tanpa identitas reviewer


def test_api_key_required_when_configured(svc):
    c = make_client(svc, internal_api_key="rahasia")
    assert c.post("/api/v1/sentiment/predict", json={"text": "enak"}).status_code == 401
    ok = c.post("/api/v1/sentiment/predict", json={"text": "enak"}, headers={"X-API-Key": "rahasia"})
    assert ok.status_code == 200


# ------------------------------------------------------------- chatbot
def scripted(responses):
    """LLM palsu yang membalas berurutan; mencatat request."""
    seen = []

    def handler(request: httpx.Request):
        body = json.loads(request.content)
        seen.append(body)
        return httpx.Response(200, json={"choices": [{"message": responses[min(len(seen) - 1, len(responses) - 1)]}]})

    return handler, seen


def test_chatbot_uses_tool_and_answers_from_database(svc):
    handler, seen = scripted([
        {"role": "assistant", "content": "", "tool_calls": [{"id": "1", "type": "function", "function": {
            "name": "get_sales_summary", "arguments": json.dumps({"start_date": "2026-10-30", "end_date": "2026-10-30"})}}]},
        {"role": "assistant", "content": "Total penjualan tercatat."},
    ])
    r = make_client(svc, handler).post("/api/v1/chatbot/ask", json={"message": "Total penjualan 30 Oktober?"})
    assert r.status_code == 200 and r.json()["tools_used"] == ["get_sales_summary"]
    tool_msg = [m for m in seen[1]["messages"] if m["role"] == "tool"][0]
    result = json.loads(tool_msg["content"])
    # angka tool harus sama dengan hitungan langsung dari database
    with sqlite3.connect(DB) as con:
        expected = con.execute(
            "SELECT COALESCE(SUM(i.subtotal),0) FROM order_items i JOIN orders o USING(order_id) "
            "WHERE o.payment_status='Berhasil' AND date(o.order_datetime)='2026-10-30'").fetchone()[0]
    assert result["total_penjualan_rp"] == expected > 0


def test_chatbot_empty_message_is_400(svc):
    for m in ["", "   "]:
        r = make_client(svc).post("/api/v1/chatbot/ask", json={"message": m})
        assert r.status_code == 400 and "tidak boleh kosong" in r.json()["error"]["message"]


def test_chatbot_off_topic_gets_polite_redirect_without_tools(svc):
    handler, _ = scripted([{"role": "assistant", "content": "Maaf, saya hanya membantu soal penjualan Soto MasBay."}])
    r = make_client(svc, handler).post("/api/v1/chatbot/ask", json={"message": "Siapa presiden Indonesia?"}).json()
    assert r["tools_used"] == [] and r["off_topic"] is True


@pytest.mark.parametrize("status", [401, 403, 500, 502, 503])
def test_chatbot_llm_failure_gives_clear_error(svc, status):
    r = make_client(svc, lambda req: httpx.Response(status)).post("/api/v1/chatbot/ask", json={"message": "total penjualan?"})
    assert r.status_code == 503
    e = r.json()["error"]
    assert e["code"] == "LLM_UNAVAILABLE" and "tidak tersedia" in e["message"]


def test_chatbot_llm_quota_exceeded_is_429(svc):
    r = make_client(svc, lambda req: httpx.Response(429)).post("/api/v1/chatbot/ask", json={"message": "total penjualan?"})
    assert r.status_code == 429
    e = r.json()["error"]
    assert e["code"] == "LLM_QUOTA_EXCEEDED" and "Kuota gratis" in e["message"]


@pytest.mark.parametrize("exc_cls", [httpx.ReadTimeout, httpx.ConnectTimeout])
def test_chatbot_llm_timeout_exception_is_504(svc, exc_cls):
    def slow(req):
        raise exc_cls("slow api")
    r = make_client(svc, slow).post("/api/v1/chatbot/ask", json={"message": "total penjualan?"})
    assert r.status_code == 504
    e = r.json()["error"]
    assert e["code"] == "LLM_TIMEOUT" and "terlalu lama" in e["message"]


def test_chatbot_llm_http_504_is_504(svc):
    r = make_client(svc, lambda req: httpx.Response(504)).post("/api/v1/chatbot/ask", json={"message": "total penjualan?"})
    assert r.status_code == 504
    assert r.json()["error"]["code"] == "LLM_TIMEOUT"


def test_chatbot_llm_invalid_json_is_503(svc):
    r = make_client(svc, lambda req: httpx.Response(200, text="bukan json")).post(
        "/api/v1/chatbot/ask", json={"message": "total penjualan?"}
    )
    assert r.status_code == 503
    assert r.json()["error"]["code"] == "LLM_UNAVAILABLE"


def test_chatbot_network_error_gives_clear_error(svc):
    def boom(req):
        raise httpx.ConnectError("down")
    r = make_client(svc, boom).post("/api/v1/chatbot/ask", json={"message": "total penjualan?"})
    assert r.status_code == 503 and r.json()["error"]["code"] == "LLM_UNAVAILABLE"


def test_structured_prompt_and_openapi_docs(svc):
    from service.app.chatbot.prompts import build_system_prompt

    prompt = build_system_prompt("2026-10-31")
    assert "Soto Ayam Nasi" in prompt
    assert "Rp55.876.000" in prompt
    assert "FEW-SHOT" in prompt
    assert "2026-10-31" in prompt

    client = make_client(svc)
    assert client.get("/docs").status_code == 200
    spec = client.get("/openapi.json").json()
    assert "/api/v1/chatbot/ask" in spec["paths"]
    assert "429" in spec["paths"]["/api/v1/chatbot/ask"]["post"]["responses"]
    assert "504" in spec["paths"]["/api/v1/chatbot/ask"]["post"]["responses"]


def test_chatbot_missing_api_key_is_503(svc):
    st = Settings()
    bot = BusinessAssistant(LLMClient("https://x/v1", "", "m"), SalesRepository(f"sqlite:///{DB}"))
    r = TestClient(create_app(st, bot, svc)).post("/api/v1/chatbot/ask", json={"message": "halo"})
    assert r.status_code == 503


def test_chatbot_bad_tool_arguments_do_not_crash(svc):
    handler, seen = scripted([
        {"role": "assistant", "content": "", "tool_calls": [{"id": "1", "type": "function", "function": {
            "name": "get_sales_summary", "arguments": json.dumps({"start_date": "kemarin", "end_date": "2026-10-30"})}}]},
        {"role": "assistant", "content": "Format tanggal salah."},
    ])
    r = make_client(svc, handler).post("/api/v1/chatbot/ask", json={"message": "penjualan kemarin"})
    assert r.status_code == 200
    assert "argumen tidak valid" in [m for m in seen[1]["messages"] if m["role"] == "tool"][0]["content"]


def test_chatbot_database_down_reported_to_llm(tmp_path, svc):
    handler, seen = scripted([
        {"role": "assistant", "content": "", "tool_calls": [{"id": "1", "type": "function", "function": {
            "name": "get_data_range", "arguments": "{}"}}]},
        {"role": "assistant", "content": "Data belum bisa diambil."},
    ])
    bot = BusinessAssistant(make_llm(handler), SalesRepository(f"sqlite:///{tmp_path}/kosong.sqlite"), 5, "2026-10-31")
    r = TestClient(create_app(Settings(), bot, svc)).post("/api/v1/chatbot/ask", json={"message": "data apa saja?"})
    assert r.status_code == 200
    assert "DATABASE_UNAVAILABLE" in [m for m in seen[1]["messages"] if m["role"] == "tool"][0]["content"]


def test_chatbot_tool_loop_is_bounded(svc):
    loop = {"role": "assistant", "content": "", "tool_calls": [{"id": "1", "type": "function", "function": {
        "name": "get_data_range", "arguments": "{}"}}]}
    handler, seen = scripted([loop])
    r = make_client(svc, handler).post("/api/v1/chatbot/ask", json={"message": "tes"})
    assert r.status_code == 200 and len(seen) == 5


def test_default_settings_paths_exist():
    st = Settings()
    assert st.model_path.exists() and st.reviews_csv.exists()


def test_repository_matches_pandas_ground_truth():
    import pandas as pd
    repo_root = next(p for p in [ROOT, *ROOT.parents] if (p / "data-science").is_dir())  # tahan struktur nested
    flat = pd.read_csv(repo_root / "data-science/data/transactions_flat.csv")
    paid = flat[(flat["payment_status"] == "Berhasil") & (flat["date"] >= "2026-10-01") & (flat["date"] <= "2026-10-31")]
    repo = SalesRepository(f"sqlite:///{DB}")
    s = repo.sales_summary("2026-10-01", "2026-10-31")
    assert s["total_penjualan_rp"] == int(paid["subtotal"].sum())
    assert s["jumlah_transaksi"] == paid["order_id"].nunique()
    top = repo.top_menu("2026-10-01", "2026-10-31", 3)["menu"]
    expected = paid.groupby("menu_item")["quantity"].sum().sort_values(ascending=False).head(3)
    assert [m["menu"] for m in top] == list(expected.index)
    assert [m["jumlah_terjual"] for m in top] == [int(v) for v in expected.values]
    assert repo.sales_by_hour("2026-10-01", "2026-10-31")["jam_terramai"] is not None
    with pytest.raises(ValueError):
        repo.sales_summary("2026-10-31", "2026-10-01")
