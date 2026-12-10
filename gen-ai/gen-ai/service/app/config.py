"""Konfigurasi layanan AI. Semua rahasia dibaca dari environment variable (JANGAN di-commit)."""
from __future__ import annotations

import os
from dataclasses import dataclass, field
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]  # folder gen-ai


def _env(name: str, default: str = "") -> str:
    return os.environ.get(name, default).strip()


def _normalize_db_url(url: str) -> str:
    if url.startswith("postgres://"):
        return "postgresql://" + url[len("postgres://"):]
    return url


@dataclass
class Settings:
    model_path: Path = field(default_factory=lambda: Path(_env("MODEL_PATH") or ROOT / "ml/artifacts/sentiment_model.joblib"))
    wait_time_weights_path: Path = field(
        default_factory=lambda: Path(_env("WAIT_TIME_WEIGHTS_PATH") or ROOT / "ml/artifacts/wait_time_weights.json")
    )
    reviews_csv: Path = field(default_factory=lambda: Path(_env("REVIEWS_CSV") or ROOT / "data/masbay_reviews_labeled.csv"))
    sentiment_dashboard_csv: Path = field(
        default_factory=lambda: Path(_env("SENTIMENT_DASHBOARD_CSV") or ROOT / "data/sentiment_dashboard_output.csv")
    )
    menu_attributes_csv: Path = field(
        default_factory=lambda: Path(_env("MENU_ATTRIBUTES_CSV") or ROOT / "data/menu_attributes.csv")
    )
    max_text_chars: int = int(_env("MAX_TEXT_CHARS", "1000"))
    max_batch: int = int(_env("MAX_BATCH", "200"))

    # Keamanan antar-layanan: jika diisi, semua endpoint /api/v1/* wajib header X-API-Key.
    internal_api_key: str = field(default_factory=lambda: _env("INTERNAL_API_KEY"))
    cors_origins: list[str] = field(default_factory=lambda: [o for o in _env("CORS_ORIGINS", "*").split(",") if o])

    # Database penjualan (milik back-end Full-Stack). Default: SQLite hasil scripts/seed_sqlite_from_csv.py
    database_url: str = field(default_factory=lambda: _normalize_db_url(_env("DATABASE_URL")) or f"sqlite:///{ROOT / 'data/masbay_dummy.sqlite'}")

    # LLM untuk chatbot: openrouter | gemini (keduanya kompatibel format OpenAI chat-completions)
    llm_provider: str = field(default_factory=lambda: _env("LLM_PROVIDER", "openrouter").lower())
    llm_api_key: str = field(default_factory=lambda: _env("LLM_API_KEY"))
    llm_model: str = field(default_factory=lambda: _env("LLM_MODEL"))
    llm_timeout: float = float(_env("LLM_TIMEOUT", "30"))
    chatbot_max_tool_rounds: int = int(_env("CHATBOT_MAX_TOOL_ROUNDS", "5"))
    chatbot_max_message_chars: int = int(_env("CHATBOT_MAX_MESSAGE_CHARS", "500"))
    # Tanggal acuan "hari ini". Kosong = tanggal server. Berguna karena data dummy berhenti di 2026-10-31.
    reference_date: str = field(default_factory=lambda: _env("CHATBOT_REFERENCE_DATE"))

    @property
    def llm_base_url(self) -> str:
        if self.llm_provider == "vertex":
            return "https://aiplatform.googleapis.com/v1"
        if self.llm_provider == "gemini" or self.llm_api_key.startswith("AQ."):
            return "https://generativelanguage.googleapis.com/v1beta"
        return "https://openrouter.ai/api/v1"

    @property
    def llm_model_name(self) -> str:
        model = self.llm_model
        if self.llm_provider in ("gemini", "vertex") or self.llm_api_key.startswith("AQ."):
            if model.startswith("google/"):
                model = model[len("google/"):]
            if not model or " " in model or model == "gemini-2.5-flash":
                return "gemini-3.5-flash-lite"
            return model
        return model or "google/gemini-2.5-flash"


def get_settings() -> Settings:
    return Settings()
