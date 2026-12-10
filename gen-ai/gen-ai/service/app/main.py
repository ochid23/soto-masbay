"""Layanan AI Soto MasBay (FastAPI): klasifikasi sentimen ulasan + chatbot asisten bisnis owner.

Jalankan:  uvicorn service.app.main:app --host 0.0.0.0 --port 8000   (dari folder gen-ai)
Dokumentasi interaktif: /docs
"""
from __future__ import annotations

import csv
from contextlib import asynccontextmanager

from fastapi import Depends, FastAPI, Header, HTTPException, Query, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse, PlainTextResponse

from .aspect import detect_aspect
from .chatbot.agent import BusinessAssistant
from .chatbot.llm import LLMClient, LLMQuotaExceeded, LLMTimeout, LLMUnavailable
from .chatbot.repository import SalesRepository
from .config import Settings, get_settings
from .recommender import MenuRecommender
from .schemas import (
    ChatRequest,
    ChatResponse,
    ErrorResponse,
    HealthResponse,
    PredictBatchRequest,
    PredictBatchResponse,
    PredictRequest,
    PredictResponse,
    RecommendMenuRequest,
    RecommendMenuResponse,
    WaitTimeRequest,
    WaitTimeResponse,
)
from .sentiment import ModelUnavailable, SentimentService, summarize_reviews
from .wait_time import WaitTimeService, WaitTimeUnavailable

API_DESCRIPTION = """
Layanan AI untuk aplikasi **Soto MasBay (Tim A26-CS210)** khusus halaman **owner/admin**:

1. **Sentimen Ulasan Pelanggan** — pipeline preprocessing Bahasa Indonesia + TF-IDF + LinearSVC untuk memprediksi ulasan `positif`/`negatif` dan ringkasan ulasan Google Maps Soto MasBay.
2. **Chatbot Asisten Bisnis Owner** — AI agent berbasis *tool calling* (tanpa RAG) yang membaca tabel `orders` & `order_items` langsung dari database aplikasi (PostgreSQL Neon / SQLite).

### Autentikasi
Jika `INTERNAL_API_KEY` diisi di server, semua endpoint `/api/v1/*` wajib menyertakan header `X-API-Key`.

### Format Galat
Semua galat mengembalikan JSON `{ "error": { "code": "...", "message": "..." } }`:
- `400 VALIDATION_ERROR`: input kosong, bukan string, atau melebihi batas panjang.
- `401 UNAUTHORIZED`: header `X-API-Key` tidak ada atau tidak cocok.
- `429 LLM_QUOTA_EXCEEDED`: kuota gratis layanan LLM habis / terkena batas permintaan.
- `503 MODEL_UNAVAILABLE` / `DATA_UNAVAILABLE` / `LLM_UNAVAILABLE`: model, dataset, atau layanan LLM tidak dapat diakses.
- `504 LLM_TIMEOUT`: layanan LLM terlalu lama merespons.
"""


def error(status: int, code: str, message: str) -> JSONResponse:
    return JSONResponse(status_code=status, content={"error": {"code": code, "message": message}})


def create_app(settings: Settings | None = None, assistant: BusinessAssistant | None = None,
               sentiment: SentimentService | None = None,
               wait_time: WaitTimeService | None = None,
               recommender: MenuRecommender | None = None) -> FastAPI:
    st = settings or get_settings()
    svc = sentiment or SentimentService(st.model_path)
    wt_svc = wait_time or WaitTimeService(st.wait_time_weights_path)
    llm_client = LLMClient(st.llm_base_url, st.llm_api_key, st.llm_model_name, st.llm_timeout)
    rec_svc = recommender or MenuRecommender(st.menu_attributes_csv, llm_client)

    @asynccontextmanager
    async def lifespan(_: FastAPI):
        try:
            if not svc.ready:
                svc.load()
        except ModelUnavailable:
            pass  # /health melaporkan status; endpoint sentimen mengembalikan 503
        try:
            if not wt_svc.ready:
                wt_svc.load()
        except WaitTimeUnavailable:
            pass
        yield

    app = FastAPI(
        title="Soto MasBay — Layanan AI",
        description=API_DESCRIPTION.strip(),
        version="1.2.0",
        lifespan=lifespan,
    )
    app.add_middleware(CORSMiddleware, allow_origins=st.cors_origins, allow_methods=["GET", "POST"], allow_headers=["*"])
    bot = assistant or BusinessAssistant(
        llm_client,
        SalesRepository(st.database_url), st.chatbot_max_tool_rounds, st.reference_date)

    def require_key(x_api_key: str | None = Header(default=None, description="Kunci internal layanan AI (opsional di lokal).")) -> None:
        if st.internal_api_key and x_api_key != st.internal_api_key:
            raise HTTPException(status_code=401, detail="API key tidak valid.")

    @app.exception_handler(RequestValidationError)
    async def on_validation(_: Request, exc: RequestValidationError):
        msgs = "; ".join(f"{'.'.join(str(p) for p in e['loc'][1:])}: {e['msg']}" for e in exc.errors())
        return error(400, "VALIDATION_ERROR", f"Input tidak valid ({msgs}).")

    @app.exception_handler(HTTPException)
    async def on_http(_: Request, exc: HTTPException):
        return error(exc.status_code, "UNAUTHORIZED" if exc.status_code == 401 else "HTTP_ERROR", str(exc.detail))

    @app.get("/", tags=["Sistem"], summary="Info singkat layanan Gen AI")
    def root():
        return {"service": "Soto MasBay - Layanan AI", "status": "ok", "health": "/health", "docs": "/docs"}

    @app.get(
        "/health",
        tags=["Kesehatan"],
        summary="Cek kesehatan layanan dan status model",
        response_model=HealthResponse,
    )
    def health():
        """Endpoint ringan untuk health check platform hosting (tanpa query database atau panggilan LLM)."""
        return {"status": "ok", "model_loaded": svc.ready, "model": svc.name if svc.ready else None}

    @app.get("/health/db", tags=["Kesehatan"], summary="Cek koneksi database penjualan (tanpa kredensial)")
    def health_db():
        import re
        from sqlalchemy import text as _sql_text

        scheme = (bot.repo.database_url.split("://", 1)[0] if "://" in bot.repo.database_url else "unknown")
        try:
            with bot.repo.engine.connect() as con:
                cnt = con.execute(_sql_text("SELECT COUNT(*) FROM orders")).scalar()
            return {"ok": True, "driver": scheme, "orders_count": int(cnt or 0)}
        except Exception as exc:  # noqa: BLE001
            detail = re.sub(r"://[^@\s]+@", "://***:***@", str(exc))
            return {"ok": False, "driver": scheme, "error_type": type(exc).__name__, "detail": detail[:240]}

    def _check_text(t: str) -> str | None:
        if not t.strip():
            return "Teks ulasan tidak boleh kosong."
        if len(t) > st.max_text_chars:
            return f"Teks terlalu panjang (maksimal {st.max_text_chars} karakter)."
        return None

    @app.post(
        "/api/v1/sentiment/predict",
        tags=["Sentimen Ulasan"],
        summary="Prediksi sentimen satu ulasan",
        response_model=PredictResponse,
        responses={
            400: {"model": ErrorResponse, "description": "Input tidak valid"},
            401: {"model": ErrorResponse, "description": "API key tidak valid"},
            503: {"model": ErrorResponse, "description": "Model sentimen belum dimuat"},
        },
        dependencies=[Depends(require_key)],
    )
    def predict(req: PredictRequest):
        """Memprediksi sentimen (`positif` atau `negatif`) dari satu teks ulasan pelanggan."""
        if (msg := _check_text(req.text)):
            return error(400, "VALIDATION_ERROR", msg)
        try:
            pred = svc.predict([req.text])[0]
        except ModelUnavailable as exc:
            return error(503, "MODEL_UNAVAILABLE", str(exc))
        return {"data": pred, "model": svc.name}

    @app.post(
        "/api/v1/sentiment/predict-batch",
        tags=["Sentimen Ulasan"],
        summary="Prediksi sentimen banyak ulasan sekaligus",
        response_model=PredictBatchResponse,
        responses={
            400: {"model": ErrorResponse, "description": "Input tidak valid atau melebihi batas batch"},
            401: {"model": ErrorResponse, "description": "API key tidak valid"},
            503: {"model": ErrorResponse, "description": "Model sentimen belum dimuat"},
        },
        dependencies=[Depends(require_key)],
    )
    def predict_batch(req: PredictBatchRequest):
        """Memprediksi sentimen hingga 200 teks ulasan dalam satu permintaan."""
        if len(req.texts) > st.max_batch:
            return error(400, "VALIDATION_ERROR", f"Maksimal {st.max_batch} teks per permintaan.")
        for i, t in enumerate(req.texts):
            if (msg := _check_text(t)):
                return error(400, "VALIDATION_ERROR", f"texts[{i}]: {msg}")
        try:
            preds = svc.predict(req.texts)
        except ModelUnavailable as exc:
            return error(503, "MODEL_UNAVAILABLE", str(exc))
        return {"data": preds, "model": svc.name}

    @app.get(
        "/api/v1/sentiment/reviews",
        tags=["Sentimen Ulasan"],
        summary="Ringkasan sentimen ulasan Google Maps Soto MasBay",
        responses={
            401: {"model": ErrorResponse, "description": "API key tidak valid"},
            503: {"model": ErrorResponse, "description": "Model atau dataset ulasan tidak tersedia"},
        },
        dependencies=[Depends(require_key)],
    )
    def reviews():
        """Ringkasan proporsi + daftar ulasan asli Google Maps Soto MasBay beserta prediksi sentimen (untuk dashboard owner)."""
        try:
            return {"data": summarize_reviews(st.reviews_csv, svc), "model": svc.name}
        except ModelUnavailable as exc:
            return error(503, "MODEL_UNAVAILABLE", str(exc))
        except FileNotFoundError:
            return error(503, "DATA_UNAVAILABLE", "Dataset ulasan tidak ditemukan.")

    @app.post(
        "/api/v1/chatbot/ask",
        tags=["Chatbot Owner"],
        summary="Tanya chatbot asisten bisnis owner",
        response_model=ChatResponse,
        responses={
            400: {"model": ErrorResponse, "description": "Pesan kosong atau terlalu panjang"},
            401: {"model": ErrorResponse, "description": "API key tidak valid"},
            429: {"model": ErrorResponse, "description": "Kuota gratis layanan LLM habis"},
            503: {"model": ErrorResponse, "description": "Layanan LLM tidak tersedia"},
            504: {"model": ErrorResponse, "description": "Layanan LLM terlalu lama merespons"},
        },
        dependencies=[Depends(require_key)],
    )
    def ask(req: ChatRequest):
        """Menjawab pertanyaan owner seputar data penjualan Soto MasBay menggunakan tool calling ke database (tanpa RAG)."""
        msg = req.message.strip()
        if not msg:
            return error(400, "VALIDATION_ERROR", "Pesan tidak boleh kosong. Silakan tulis pertanyaan tentang penjualan.")
        if len(msg) > st.chatbot_max_message_chars:
            return error(400, "VALIDATION_ERROR", f"Pesan terlalu panjang (maksimal {st.chatbot_max_message_chars} karakter).")
        try:
            return bot.ask(msg, [t.model_dump() for t in req.history])
        except LLMTimeout as exc:
            return error(504, "LLM_TIMEOUT", str(exc))
        except LLMQuotaExceeded as exc:
            return error(429, "LLM_QUOTA_EXCEEDED", str(exc))
        except LLMUnavailable as exc:
            return error(503, "LLM_UNAVAILABLE", str(exc))

    # -- A1: Model Estimasi Waktu Tunggu (Handoff DS) ----------------------
    @app.post(
        "/predict/wait-time",
        tags=["Estimasi Waktu Tunggu"],
        summary="Estimasi waktu tunggu pesanan (menit)",
        response_model=WaitTimeResponse,
        responses={
            400: {"model": ErrorResponse, "description": "Input tidak valid (kosong/negatif/bukan angka)"},
            401: {"model": ErrorResponse, "description": "API key tidak valid"},
            503: {"model": ErrorResponse, "description": "Model estimasi waktu tunggu belum tersedia"},
        },
        dependencies=[Depends(require_key)],
    )
    @app.post(
        "/api/v1/predict/wait-time",
        tags=["Estimasi Waktu Tunggu"],
        summary="Estimasi waktu tunggu pesanan (alias /api/v1)",
        response_model=WaitTimeResponse,
        responses={
            400: {"model": ErrorResponse, "description": "Input tidak valid"},
            401: {"model": ErrorResponse, "description": "API key tidak valid"},
            503: {"model": ErrorResponse, "description": "Model estimasi waktu tunggu belum tersedia"},
        },
        dependencies=[Depends(require_key)],
    )
    def predict_wait_time(req: WaitTimeRequest):
        """Memprediksi estimasi waktu tunggu (menit) dari queueLength, totalItems, hour, isWeekend."""
        try:
            return wt_svc.predict(req.queueLength, req.totalItems, req.hour, req.isWeekend)
        except WaitTimeUnavailable as exc:
            return error(503, "MODEL_UNAVAILABLE", str(exc))

    # -- A2: Keluaran Sentimen untuk Tab 'Ulasan Pelanggan' Dashboard DS ---
    @app.get(
        "/api/v1/sentiment/dashboard-reviews",
        tags=["Sentimen Ulasan"],
        summary="Keluaran ulasan berlabel sentimen & aspek untuk Dashboard DS (JSON / CSV)",
        responses={
            401: {"model": ErrorResponse, "description": "API key tidak valid"},
            503: {"model": ErrorResponse, "description": "Dataset atau model tidak tersedia"},
        },
        dependencies=[Depends(require_key)],
    )
    def sentiment_dashboard_reviews(
        format: str = Query(default="json", pattern="^(json|csv)$", description="Format keluaran: json atau csv"),
    ):
        """Mengembalikan ulasan tanpa PII dengan kolom: review_date, sentiment, confidence, aspect, review_text."""
        if st.sentiment_dashboard_csv.exists():
            if format == "csv":
                return PlainTextResponse(
                    st.sentiment_dashboard_csv.read_text(encoding="utf-8"),
                    media_type="text/csv; charset=utf-8",
                )
            with st.sentiment_dashboard_csv.open("r", encoding="utf-8", newline="") as f:
                rows = [
                    {
                        "review_date": r["review_date"],
                        "sentiment": r["sentiment"],
                        "confidence": float(r["confidence"]),
                        "aspect": r["aspect"],
                        "review_text": r["review_text"],
                    }
                    for r in csv.DictReader(f)
                ]
            return {"data": rows, "total": len(rows), "model": svc.name if svc.ready else "LinearSVC"}

        # Fallback: hitung langsung dari reviews_csv + model sentimen
        try:
            summary = summarize_reviews(st.reviews_csv, svc)
        except ModelUnavailable as exc:
            return error(503, "MODEL_UNAVAILABLE", str(exc))
        except FileNotFoundError:
            return error(503, "DATA_UNAVAILABLE", "Dataset ulasan tidak ditemukan.")

        rows = [
            {
                "review_date": item.get("tanggal", ""),
                "sentiment": item.get("label", "positif"),
                "confidence": float(item.get("confidence", 0.0)),
                "aspect": detect_aspect(item.get("ulasan", "")),
                "review_text": item.get("ulasan", ""),
            }
            for item in summary.get("items", [])
        ]
        if format == "csv":
            lines = ["review_date,sentiment,confidence,aspect,review_text"]
            for r in rows:
                safe_text = '"' + str(r["review_text"]).replace('"', '""') + '"'
                lines.append(f"{r['review_date']},{r['sentiment']},{r['confidence']},{r['aspect']},{safe_text}")
            return PlainTextResponse("\n".join(lines) + "\n", media_type="text/csv; charset=utf-8")
        return {"data": rows, "total": len(rows), "model": svc.name}

    # -- A3: Asisten Rekomendasi Menu + Cadangan Berbasis Aturan -----------
    @app.post(
        "/recommend/menu",
        tags=["Rekomendasi Menu"],
        summary="Rekomendasi menu Soto MasBay (dengan cadangan berbasis aturan)",
        response_model=RecommendMenuResponse,
        responses={
            400: {"model": ErrorResponse, "description": "Pesan kosong atau terlalu panjang"},
            401: {"model": ErrorResponse, "description": "API key tidak valid"},
        },
        dependencies=[Depends(require_key)],
    )
    @app.post(
        "/api/v1/recommend/menu",
        tags=["Rekomendasi Menu"],
        summary="Rekomendasi menu Soto MasBay (alias /api/v1)",
        response_model=RecommendMenuResponse,
        responses={
            400: {"model": ErrorResponse, "description": "Pesan kosong atau terlalu panjang"},
            401: {"model": ErrorResponse, "description": "API key tidak valid"},
        },
        dependencies=[Depends(require_key)],
    )
    def recommend_menu(req: RecommendMenuRequest):
        """Merekomendasikan kombinasi menu tersedia sesuai budget/preferensi, dengan fallback otomatis berbasis aturan."""
        msg = req.message.strip()
        if not msg:
            return error(400, "VALIDATION_ERROR", "Pesan preferensi menu tidak boleh kosong.")
        if len(msg) > st.chatbot_max_message_chars:
            return error(400, "VALIDATION_ERROR", f"Pesan terlalu panjang (maksimal {st.chatbot_max_message_chars} karakter).")
        return rec_svc.recommend(msg, req.availableMenuIds, req.maxBudget)

    return app


app = create_app()
