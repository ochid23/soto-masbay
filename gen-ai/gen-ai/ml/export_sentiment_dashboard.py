"""Ekspor hasil prediksi sentimen ulasan untuk tab 'Ulasan Pelanggan' Dashboard DS (A2).

Menghasilkan gen-ai/gen-ai/data/sentiment_dashboard_output.csv dengan kolom persis
sesuai permintaan HANDOFF_DS_KE_TIM.md §4 A2:
  review_date, sentiment, confidence, aspect, review_text

Catatan privasi: tidak menyertakan nama pengulas, tautan profil, atau foto (nol PII).
"""
from __future__ import annotations

import csv
from collections import Counter
from pathlib import Path
import sys

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from service.app.aspect import detect_aspect  # noqa: E402
from service.app.sentiment import _PureLinearSVC  # noqa: E402

INPUT_CSV = ROOT / "data/masbay_reviews_labeled.csv"
WEIGHTS_JSON = ROOT / "ml/artifacts/sentiment_weights.json"
OUTPUT_CSV = ROOT / "data/sentiment_dashboard_output.csv"


def export_dashboard_csv(
    input_csv: Path = INPUT_CSV,
    weights_json: Path = WEIGHTS_JSON,
    output_csv: Path = OUTPUT_CSV,
) -> dict:
    model = _PureLinearSVC(weights_json)
    rows: list[dict] = []
    with input_csv.open("r", encoding="utf-8", newline="") as f:
        for row in csv.DictReader(f):
            text = (row.get("ulasan") or "").strip()
            if not text:
                continue
            rows.append(
                {
                    "review_date": (row.get("tanggal") or "").strip(),
                    "review_text": text,
                }
            )

    preds = model.predict([r["review_text"] for r in rows])
    out_rows: list[dict] = []
    sent_counter: Counter = Counter()
    aspect_counter: Counter = Counter()

    for r, p in zip(rows, preds):
        aspect = detect_aspect(r["review_text"])
        sent_counter[p["label"]] += 1
        aspect_counter[aspect] += 1
        out_rows.append(
            {
                "review_date": r["review_date"],
                "sentiment": p["label"],
                "confidence": round(float(p["confidence"]), 4),
                "aspect": aspect,
                "review_text": r["review_text"],
            }
        )

    output_csv.parent.mkdir(parents=True, exist_ok=True)
    with output_csv.open("w", encoding="utf-8", newline="") as f:
        writer = csv.DictWriter(
            f,
            fieldnames=["review_date", "sentiment", "confidence", "aspect", "review_text"],
        )
        writer.writeheader()
        writer.writerows(out_rows)

    return {
        "total_rows": len(out_rows),
        "output_path": str(output_csv),
        "sentiment_counts": dict(sent_counter),
        "aspect_counts": dict(aspect_counter),
    }


if __name__ == "__main__":
    import json

    summary = export_dashboard_csv()
    print(json.dumps(summary, indent=2, ensure_ascii=False))
