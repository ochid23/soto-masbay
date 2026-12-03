"""Hasil preprocessing untuk 31 ulasan ASLI Google Maps Soto MasBay (bukti tahap preprocessing).

    python -m ml.show_preprocessing

Keluaran: ml/artifacts/masbay_preprocessed.csv (id, ulasan, ulasan_bersih, jumlah kata sebelum/sesudah)
Kolom `ulasan_bersih` ini yang diminta di sheet Dataset pada dataset_sentimen_masbay.xlsx.
"""
from __future__ import annotations

from pathlib import Path

import pandas as pd

from ml.preprocess import preprocess

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "ml" / "artifacts" / "masbay_preprocessed.csv"


def main() -> None:
    df = pd.read_csv(ROOT / "data" / "masbay_reviews_labeled.csv")
    out = pd.DataFrame(
        {
            "id": df["id"],
            "ulasan": df["ulasan"],
            "ulasan_bersih": df["ulasan"].map(preprocess),
        }
    )
    out["kata_sebelum"] = out["ulasan"].str.split().str.len()
    out["kata_sesudah"] = out["ulasan_bersih"].str.split().str.len()
    out.to_csv(OUT, index=False)

    kosong = out[out["ulasan_bersih"].str.strip() == ""]
    print(f"{len(out)} ulasan diproses -> {OUT.relative_to(ROOT)}")
    print(f"Rata-rata kata: {out['kata_sebelum'].mean():.1f} -> {out['kata_sesudah'].mean():.1f}")
    print(f"Ulasan kosong setelah preprocessing: {len(kosong)} {kosong['id'].tolist()}")
    for _, r in out.head(12).iterrows():
        print(f"[{r['id']:>2}] {r['ulasan'][:90]!r}\n     -> {r['ulasan_bersih']!r}")


if __name__ == "__main__":
    main()
