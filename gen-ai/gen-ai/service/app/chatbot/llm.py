"""Klien LLM tipis (OpenRouter / Gemini lewat endpoint kompatibel OpenAI chat-completions)."""
from __future__ import annotations

import httpx


class LLMUnavailable(RuntimeError):
    """API LLM tidak dapat diakses, autentikasi ditolak, atau membalas tidak valid (HTTP 503)."""


class LLMTimeout(LLMUnavailable):
    """API LLM terlalu lama merespons / melebihi batas waktu (HTTP 504)."""


class LLMQuotaExceeded(LLMUnavailable):
    """Kuota gratis atau batas permintaan API LLM terlampaui (HTTP 429)."""


class LLMClient:
    def __init__(self, base_url: str, api_key: str, model: str, timeout: float = 30.0,
                 transport: httpx.BaseTransport | None = None):
        self.base_url, self.api_key, self.model, self.timeout = base_url.rstrip("/"), api_key, model, timeout
        self._transport = transport

    def chat(self, messages: list[dict], tools: list[dict] | None = None) -> dict:
        if not self.api_key:
            raise LLMUnavailable("Asisten bisnis sedang tidak tersedia (LLM_API_KEY belum diisi).")
        payload: dict = {"model": self.model, "messages": messages, "temperature": 0.2}
        if tools:
            payload["tools"] = tools
            payload["tool_choice"] = "auto"
        try:
            with httpx.Client(timeout=self.timeout, transport=self._transport) as client:
                r = client.post(
                    f"{self.base_url}/chat/completions",
                    json=payload,
                    headers={"Authorization": f"Bearer {self.api_key}"},
                )
        except httpx.TimeoutException as exc:
            raise LLMTimeout(
                "Layanan AI membutuhkan waktu terlalu lama untuk merespons. Silakan coba lagi beberapa saat lagi."
            ) from exc
        except httpx.HTTPError as exc:
            raise LLMUnavailable(
                "Asisten bisnis sedang tidak tersedia karena layanan AI tidak dapat dihubungi. Silakan coba lagi nanti."
            ) from exc

        if r.status_code == 429:
            raise LLMQuotaExceeded(
                "Kuota gratis layanan AI sedang habis. Silakan coba lagi beberapa saat lagi."
            )
        if r.status_code in (408, 504):
            raise LLMTimeout(
                "Layanan AI membutuhkan waktu terlalu lama untuk merespons. Silakan coba lagi beberapa saat lagi."
            )
        if r.status_code in (401, 403):
            raise LLMUnavailable(
                "Asisten bisnis sedang tidak tersedia karena kunci API layanan AI tidak valid. Silakan hubungi pengelola."
            )
        if r.status_code != 200:
            raise LLMUnavailable(
                f"Asisten bisnis sedang tidak tersedia (layanan AI membalas HTTP {r.status_code}). Silakan coba lagi nanti."
            )

        try:
            return r.json()["choices"][0]["message"]
        except (KeyError, IndexError, ValueError, TypeError) as exc:
            raise LLMUnavailable(
                "Asisten bisnis sedang tidak tersedia karena balasan layanan AI tidak valid. Silakan coba lagi."
            ) from exc
