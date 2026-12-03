"""Pembungkus model sentimen (scikit-learn pipeline hasil ml/train_evaluate.py)."""
from __future__ import annotations

from pathlib import Path

import joblib
import numpy as np
import pandas as pd


class ModelUnavailable(RuntimeError):
    pass


class SentimentService:
    def __init__(self, model_path: Path):
        self.model_path = Path(model_path)
        self._model = None
        self.name = "unknown"

    def load(self) -> None:
        if not self.model_path.exists():
            raise ModelUnavailable(f"File model tidak ditemukan: {self.model_path.name}. Jalankan: python -m ml.train_evaluate")
        self._model = joblib.load(self.model_path)
        self.name = type(self._model.named_steps["clf"]).__name__

    @property
    def ready(self) -> bool:
        return self._model is not None

    def predict(self, texts: list[str]) -> list[dict]:
        if self._model is None:
            raise ModelUnavailable("Model sentimen belum dimuat.")
        clf = self._model.named_steps["clf"]
        classes = [str(c) for c in clf.classes_]
        if hasattr(self._model, "predict_proba"):
            probs = self._model.predict_proba(texts)
        else:  # LinearSVC: ubah margin -> skor relatif lewat sigmoid (2 kelas)
            d = self._model.decision_function(texts)
            d = np.asarray(d)
            if d.ndim == 1:
                p1 = 1.0 / (1.0 + np.exp(-d))
                probs = np.vstack([1 - p1, p1]).T
            else:
                e = np.exp(d - d.max(axis=1, keepdims=True))
                probs = e / e.sum(axis=1, keepdims=True)
        out = []
        for row in probs:
            idx = int(np.argmax(row))
            out.append({
                "label": classes[idx],
                "confidence": round(float(row[idx]), 4),
                "scores": {c: round(float(p), 4) for c, p in zip(classes, row)},
            })
        return out


def summarize_reviews(csv_path: Path, svc: SentimentService) -> dict:
    df = pd.read_csv(csv_path)
    preds = svc.predict(df["ulasan"].astype(str).tolist())
    df["sentimen"] = [p["label"] for p in preds]
    df["confidence"] = [p["confidence"] for p in preds]
    counts = df["sentimen"].value_counts().to_dict()
    total = int(len(df))
    summary = {k: int(v) for k, v in counts.items()}
    for k in ("positif", "negatif"):
        summary.setdefault(k, 0)
    pct = {k: (round(100 * v / total, 1) if total else 0.0) for k, v in summary.items()}
    reviews = df[["id", "tanggal", "ulasan", "sentimen", "confidence"]].to_dict(orient="records")
    return {"total": total, "ringkasan": summary, "persentase": pct, "reviews": reviews,
            "catatan": "Ulasan asli Google Maps Soto MasBay; nama/ID reviewer tidak disertakan."}


