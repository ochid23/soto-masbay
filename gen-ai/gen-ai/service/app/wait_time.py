"""Layanan inferensi estimasi waktu tunggu pesanan (A1 - Handoff DS).

Mendukung inferensi ringan pure-Python dari ml/artifacts/wait_time_weights.json
agar berjalan cepat di serverless (Vercel) tanpa memuat pandas/scikit-learn.
"""
from __future__ import annotations

import json
from pathlib import Path

DEFAULT_WAIT_TIME_MINUTES = 10.0


class WaitTimeUnavailable(RuntimeError):
    """Artifak model waktu tunggu belum tersedia."""


class WaitTimeService:
    def __init__(self, weights_path: Path):
        self.weights_path = weights_path
        self._weights: dict | None = None

    @property
    def ready(self) -> bool:
        return self._weights is not None

    @property
    def version(self) -> str:
        return str((self._weights or {}).get("model_version", "v1"))

    @property
    def model_name(self) -> str:
        return str((self._weights or {}).get("model_name", "Ridge"))

    def load(self) -> None:
        if not self.weights_path.exists():
            raise WaitTimeUnavailable(
                f"Bobot model waktu tunggu tidak ditemukan di {self.weights_path}. "
                "Jalankan `python ml/train_wait_time.py`."
            )
        self._weights = json.loads(self.weights_path.read_text(encoding="utf-8"))

    def predict(self, queue_length: int, total_items: int, hour: int, is_weekend: bool) -> dict:
        if not self.ready:
            self.load()
        assert self._weights is not None

        coef = self._weights["coef"]
        intercept = float(self._weights["intercept"])
        x = [float(queue_length), float(total_items), float(hour), 1.0 if is_weekend else 0.0]
        raw = intercept + sum(c * v for c, v in zip(coef, x))
        min_m = float(self._weights.get("min_minutes", 1.0))
        max_m = float(self._weights.get("max_minutes", 60.0))
        est = round(max(min_m, min(max_m, raw)), 1)

        lo_h, hi_h = self._weights.get("trained_hour_range", [8, 13])
        note = None
        if hour < lo_h or hour > hi_h:
            note = (
                f"Jam {hour:02d}:00 berada di luar rentang jam data latih ({lo_h:02d}:00-{hi_h:02d}:00); "
                "estimasi bersifat ekstrapolasi pada data dummy."
            )

        return {
            "estimatedMinutes": est,
            "modelVersion": self.version,
            "model": self.model_name,
            "isDummyModel": bool(self._weights.get("trained_on_dummy", True)),
            "note": note,
        }
