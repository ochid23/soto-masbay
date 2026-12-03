"""Uji model sentimen secara langsung (interaktif atau lewat argumen CLI) di terminal.

Cara pakai dari folder gen-ai/gen-ai:
  1) Mode interaktif (ketik ulasan bebas):
     .venv\\Scripts\\python.exe scripts\\uji_sentimen.py
  2) Mode langsung lewat argumen:
     .venv\\Scripts\\python.exe scripts\\uji_sentimen.py "pelayanan jelek" "sotonya enak banget"
"""
from __future__ import annotations

import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from ml.preprocess import preprocess  # noqa: E402
from service.app.sentiment import SentimentService  # noqa: E402


def tampilkan(svc: SentimentService, teks: str) -> None:
    pred = svc.predict([teks])[0]
    clean = preprocess(teks)
    print(f"  Ulasan     : {teks}")
    print(f"  Preprocess : {clean or '(kosong)'}")
    print(f"  Sentimen   : {pred['label'].upper()} (confidence: {pred['confidence']:.2f} | positif={pred['scores']['positif']:.2f}, negatif={pred['scores']['negatif']:.2f})")
    print("-" * 70)


def main() -> None:
    svc = SentimentService(ROOT / "ml" / "artifacts" / "sentiment_model.joblib")
    svc.load()
    print(f"=== Uji Model Sentimen Soto MasBay ({svc.name}) ===")

    if len(sys.argv) > 1:
        for arg in sys.argv[1:]:
            tampilkan(svc, arg)
        return

    print("Ketik teks ulasan lalu tekan Enter (ketik 'keluar' untuk berhenti).\n")
    while True:
        try:
            teks = input("Ulasan > ").strip()
        except (EOFError, KeyboardInterrupt):
            print("\nSelesai.")
            break
        if not teks:
            continue
        if teks.lower() in {"keluar", "exit", "quit", "q"}:
            print("Selesai.")
            break
        tampilkan(svc, teks)


if __name__ == "__main__":
    main()
