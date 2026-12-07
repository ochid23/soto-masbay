"""Pembungkus model sentimen (scikit-learn pipeline hasil ml/train_evaluate.py).

Mendukung dua backend yang menghasilkan prediksi IDENTIK:
1. `sentiment_model.joblib` (saat scikit-learn & joblib tersedia di lingkungan lokal/Docker)
2. `sentiment_weights.json` (pure Python tanpa scikit-learn/scipy/numpy, untuk serverless ringan seperti Vercel)
"""
from __future__ import annotations

import csv
import json
import math
import re
from collections import Counter
from pathlib import Path

from ml.preprocess import preprocess

_TOKEN_RE = re.compile(r"(?u)\b\w\w+\b")


class ModelUnavailable(RuntimeError):
    pass


class _PureLinearSVC:
    """Inferensi pure-Python yang identik secara matematis dengan TfidfVectorizer + LinearSVC."""

    def __init__(self, weights_path: Path):
        data = json.loads(weights_path.read_text(encoding="utf-8"))
        self.name: str = data.get("model_name", "LinearSVC")
        self.classes: list[str] = [str(c) for c in data["classes"]]
        self.ngram_min, self.ngram_max = int(data["ngram_range"][0]), int(data["ngram_range"][1])
        self.sublinear_tf: bool = bool(data.get("sublinear_tf", True))
        self.intercept: float = float(data["intercept"])
        self.vocab: dict[str, int] = data["vocabulary"]
        self.idf: list[float] = data["idf"]
        self.coef: list[float] = data["coef"]

    def _featurize(self, text: str) -> Counter[int]:
        cleaned = preprocess(text)
        tokens = _TOKEN_RE.findall(cleaned)
        counts: Counter[int] = Counter()
        n_tok = len(tokens)
        for n in range(self.ngram_min, self.ngram_max + 1):
            if n == 1:
                for tok in tokens:
                    idx = self.vocab.get(tok)
                    if idx is not None:
                        counts[idx] += 1
            else:
                for i in range(n_tok - n + 1):
                    gram = " ".join(tokens[i : i + n])
                    idx = self.vocab.get(gram)
                    if idx is not None:
                        counts[idx] += 1
        return counts

    def predict(self, texts: list[str]) -> list[dict]:
        out = []
        for txt in texts:
            counts = self._featurize(txt)
            norm_sq = 0.0
            weighted: list[tuple[int, float]] = []
            for idx, tf in counts.items():
                tf_val = (1.0 + math.log(tf)) if self.sublinear_tf else float(tf)
                w = tf_val * self.idf[idx]
                weighted.append((idx, w))
                norm_sq += w * w
            score = self.intercept
            if norm_sq > 0.0:
                inv_norm = 1.0 / math.sqrt(norm_sq)
                for idx, w in weighted:
                    score += (w * inv_norm) * self.coef[idx]
            # Sigmoid untuk 2 kelas (identik dengan SentimentService joblib)
            p1 = 1.0 / (1.0 + math.exp(-max(-50.0, min(50.0, score))))
            row = [1.0 - p1, p1]
            best_idx = 0 if row[0] >= row[1] else 1
            out.append({
                "label": self.classes[best_idx],
                "confidence": round(float(row[best_idx]), 4),
                "scores": {c: round(float(p), 4) for c, p in zip(self.classes, row)},
            })
        return out


class SentimentService:
    def __init__(self, model_path: Path):
        self.model_path = Path(model_path)
        self.weights_path = self.model_path.with_name("sentiment_weights.json")
        self._model = None
        self._pure: _PureLinearSVC | None = None
        self.name = "unknown"

    def load(self) -> None:
        # 1. Coba muat joblib jika file & library scikit-learn tersedia
        if self.model_path.exists():
            try:
                import joblib  # noqa: PLC0415

                self._model = joblib.load(self.model_path)
                self.name = type(self._model.named_steps["clf"]).__name__
                return
            except ImportError:
                pass  # lanjut ke fallback pure Python untuk serverless ringan

        # 2. Fallback pure-Python dari bobot yang diekspor (identik 100% dengan LinearSVC)
        if self.weights_path.exists():
            self._pure = _PureLinearSVC(self.weights_path)
            self.name = self._pure.name
            return

        raise ModelUnavailable(
            f"File model tidak ditemukan: {self.model_path.name}. Jalankan: python -m ml.train_evaluate"
        )

    @property
    def ready(self) -> bool:
        return self._model is not None or self._pure is not None

    def predict(self, texts: list[str]) -> list[dict]:
        if not self.ready:
            self.load()
        if self._pure is not None:
            return self._pure.predict(texts)
        if self._model is None:
            raise ModelUnavailable("Model sentimen belum dimuat.")

        clf = self._model.named_steps["clf"]
        classes = [str(c) for c in clf.classes_]
        if hasattr(self._model, "predict_proba"):
            probs = self._model.predict_proba(texts)
            rows = [[float(p) for p in r] for r in probs]
        else:
            d = self._model.decision_function(texts)
            rows = []
            for val in d:
                if hasattr(val, "__len__"):
                    m = max(float(x) for x in val)
                    exps = [math.exp(float(x) - m) for x in val]
                    s = sum(exps)
                    rows.append([e / s for e in exps])
                else:
                    p1 = 1.0 / (1.0 + math.exp(-max(-50.0, min(50.0, float(val)))))
                    rows.append([1.0 - p1, p1])

        out = []
        for row in rows:
            idx = max(range(len(row)), key=lambda i: row[i])
            out.append({
                "label": classes[idx],
                "confidence": round(float(row[idx]), 4),
                "scores": {c: round(float(p), 4) for c, p in zip(classes, row)},
            })
        return out


def summarize_reviews(csv_path: Path, svc: SentimentService) -> dict:
    with open(csv_path, encoding="utf-8", newline="") as f:
        rows = list(csv.DictReader(f))
    texts = [str(r.get("ulasan", "")) for r in rows]
    preds = svc.predict(texts) if texts else []
    counts: Counter[str] = Counter()
    reviews = []
    for r, p in zip(rows, preds):
        counts[p["label"]] += 1
        raw_id = r.get("id", "")
        reviews.append({
            "id": int(raw_id) if str(raw_id).isdigit() else raw_id,
            "tanggal": r.get("tanggal", ""),
            "ulasan": str(r.get("ulasan", "")),
            "sentimen": p["label"],
            "confidence": p["confidence"],
        })
    total = len(reviews)
    summary = {"positif": int(counts.get("positif", 0)), "negatif": int(counts.get("negatif", 0))}
    pct = {k: (round(100 * v / total, 1) if total else 0.0) for k, v in summary.items()}
    return {
        "total": total,
        "ringkasan": summary,
        "persentase": pct,
        "reviews": reviews,
        "catatan": "Ulasan asli Google Maps Soto MasBay; nama/ID reviewer tidak disertakan.",
    }
