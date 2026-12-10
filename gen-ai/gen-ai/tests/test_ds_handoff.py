"""Pengujian lengkap seluruh permintaan serah-terima tim Data Science (A1, A2, A3)."""
from __future__ import annotations

from pathlib import Path

from fastapi.testclient import TestClient

from service.app.chatbot.llm import LLMClient, LLMUnavailable
from service.app.config import Settings
from service.app.main import create_app
from service.app.recommender import MenuRecommender
from service.app.sentiment import SentimentService, _PureLinearSVC
from service.app.wait_time import WaitTimeService

ROOT = Path(__file__).resolve().parents[1]


class _BrokenLLM(LLMClient):
    def __init__(self):
        super().__init__("https://example.invalid", "dummy-key", "dummy-model")

    def chat(self, messages, tools=None):
        raise LLMUnavailable("Simulasi layanan LLM tidak dapat diakses.")


def _make_client(broken_llm: bool = False) -> TestClient:
    st = Settings(
        internal_api_key="",
        wait_time_weights_path=ROOT / "ml/artifacts/wait_time_weights.json",
        sentiment_dashboard_csv=ROOT / "data/sentiment_dashboard_output.csv",
        menu_attributes_csv=ROOT / "data/menu_attributes.csv",
        llm_api_key="",
    )
    rec = MenuRecommender(st.menu_attributes_csv, _BrokenLLM() if broken_llm else None)
    sent = SentimentService(ROOT / "ml/artifacts/sentiment_weights.json")
    sent._model = _PureLinearSVC(ROOT / "ml/artifacts/sentiment_weights.json")
    sent._name = "LinearSVC"
    app = create_app(
        settings=st,
        sentiment=sent,
        wait_time=WaitTimeService(st.wait_time_weights_path),
        recommender=rec,
    )
    return TestClient(app)


# -- A1: Model Estimasi Waktu Tunggu ----------------------------------------
def test_a1_wait_time_valid_prediction():
    with _make_client() as client:
        res = client.post(
            "/predict/wait-time",
            json={"queueLength": 5, "totalItems": 3, "hour": 10, "isWeekend": False},
        )
        assert res.status_code == 200
        body = res.json()
        assert isinstance(body["estimatedMinutes"], float)
        assert 4.0 <= body["estimatedMinutes"] <= 15.0
        assert body["modelVersion"] == "v1"
        assert body["isDummyModel"] is True
        assert body["note"] is None


def test_a1_wait_time_alias_and_outside_training_hours_note():
    with _make_client() as client:
        res = client.post(
            "/api/v1/predict/wait-time",
            json={"queueLength": 2, "totalItems": 2, "hour": 19, "isWeekend": True},
        )
        assert res.status_code == 200
        body = res.json()
        assert body["note"] is not None
        assert "luar rentang jam data latih" in body["note"]


def test_a1_wait_time_validation_errors():
    with _make_client() as client:
        bad_payloads = [
            {"queueLength": -1, "totalItems": 2, "hour": 10, "isWeekend": False},
            {"queueLength": 2, "totalItems": 0, "hour": 10, "isWeekend": False},
            {"queueLength": 2, "totalItems": 2, "hour": 25, "isWeekend": False},
            {"queueLength": "lima", "totalItems": 2, "hour": 10, "isWeekend": False},
            {},
        ]
        for payload in bad_payloads:
            res = client.post("/predict/wait-time", json=payload)
            assert res.status_code == 400
            assert res.json()["error"]["code"] == "VALIDATION_ERROR"


# -- A2: Keluaran Sentimen untuk Tab 'Ulasan Pelanggan' Dashboard DS --------
def test_a2_sentiment_dashboard_json_and_csv():
    with _make_client() as client:
        res_json = client.get("/api/v1/sentiment/dashboard-reviews")
        assert res_json.status_code == 200
        data = res_json.json()["data"]
        assert len(data) >= 20
        first = data[0]
        assert set(first.keys()) == {"review_date", "sentiment", "confidence", "aspect", "review_text"}
        assert first["sentiment"] in ("positif", "negatif")
        assert 0.0 <= first["confidence"] <= 1.0

        res_csv = client.get("/api/v1/sentiment/dashboard-reviews?format=csv")
        assert res_csv.status_code == 200
        assert "text/csv" in res_csv.headers["content-type"]
        header = res_csv.text.splitlines()[0]
        assert header == "review_date,sentiment,confidence,aspect,review_text"


# -- A3: Asisten Rekomendasi Menu + Cadangan Berbasis Aturan ----------------
def test_a3_recommend_not_spicy_and_budget_15rb():
    with _make_client() as client:
        res = client.post(
            "/recommend/menu",
            json={"message": "Rekomendasi menu tidak pedas dengan budget 15 ribu"},
        )
        assert res.status_code == 200
        body = res.json()
        assert body["offTopic"] is False
        assert body["fallback"] is True
        assert body["totalPrice"] <= 15000
        assert len(body["recommendedItems"]) >= 1
        assert "tidak pedas" in body["answer"].lower()


def test_a3_recommend_respects_available_menu_ids():
    with _make_client() as client:
        # Hanya menu ID 2 (Soto Sapi Nasi Rp11.000) dan 14 (Air Es Rp1.000) yang tersedia
        res = client.post(
            "/api/v1/recommend/menu",
            json={"message": "Menu hemat budget 15 ribu", "availableMenuIds": [2, 14]},
        )
        assert res.status_code == 200
        ids = {it["id"] for it in res.json()["recommendedItems"]}
        assert ids.issubset({2, 14})
        assert 1 not in ids


def test_a3_recommend_empty_message_returns_400():
    with _make_client() as client:
        res = client.post("/recommend/menu", json={"message": "   "})
        assert res.status_code == 400
        assert res.json()["error"]["code"] == "VALIDATION_ERROR"


def test_a3_recommend_off_topic_refused():
    with _make_client() as client:
        res = client.post("/recommend/menu", json={"message": "Siapa presiden Indonesia sekarang?"})
        assert res.status_code == 200
        body = res.json()
        assert body["offTopic"] is True
        assert body["recommendedItems"] == []


def test_a3_recommend_auto_fallback_when_llm_unavailable():
    with _make_client(broken_llm=True) as client:
        res = client.post("/recommend/menu", json={"message": "Saya mau soto ayam budget 15 ribu"})
        assert res.status_code == 200
        body = res.json()
        assert body["fallback"] is True
        assert body["totalPrice"] <= 15000
        assert len(body["recommendedItems"]) >= 1
