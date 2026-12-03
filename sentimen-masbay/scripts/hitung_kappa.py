"""Menghitung kesepakatan antar-pelabel (Cohen's Kappa) dari dataset_sentimen_masbay.xlsx.

Panduan tim bagian 5: pelabel 2 dan 3 mengisi kolom label masing-masing TANPA melihat label lain,
lalu Kappa dicatat di README sebagai bukti kualitas data.

    python sentimen-masbay/scripts/hitung_kappa.py
    python sentimen-masbay/scripts/hitung_kappa.py --xlsx jalur/ke/file.xlsx

Kolom yang dibandingkan: label_draft (draf Claude), label_pelabel_2, label_pelabel_3.
Pasangan hanya dihitung pada baris yang terisi di kedua kolom.

Tafsir kasar (Landis & Koch): <0,20 buruk | 0,21-0,40 lemah | 0,41-0,60 sedang | 0,61-0,80 baik | >0,80 sangat baik.
"""
from __future__ import annotations

import argparse
import itertools
from pathlib import Path

import pandas as pd
from sklearn.metrics import cohen_kappa_score

ROOT = Path(__file__).resolve().parents[1]
DEFAULT = ROOT / "data" / "labeled" / "dataset_sentimen_masbay.xlsx"
KOLOM = ["label_draft", "label_pelabel_2", "label_pelabel_3"]
VALID = {"positif", "negatif", "netral"}


def tafsir(k: float) -> str:
    for batas, teks in [(0.20, "buruk"), (0.40, "lemah"), (0.60, "sedang"), (0.80, "baik")]:
        if k <= batas:
            return teks
    return "sangat baik"


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--xlsx", type=Path, default=DEFAULT)
    a = ap.parse_args()

    df = pd.read_excel(a.xlsx, sheet_name="Dataset")
    for k in KOLOM:
        df[k] = df[k].astype("string").str.strip().str.lower()
        salah = df[k].dropna()[~df[k].dropna().isin(VALID)]
        if len(salah):
            raise SystemExit(f"{k}: nilai tidak valid pada id {df.loc[salah.index, 'id'].tolist()} "
                             f"(harus positif/negatif/netral)")

    print(f"Berkas: {a.xlsx.name} | {len(df)} ulasan")
    print("Terisi per kolom:", {k: int(df[k].notna().sum()) for k in KOLOM})
    hasil = []
    for x, y in itertools.combinations(KOLOM, 2):
        both = df[[x, y]].dropna()
        if len(both) == 0:
            print(f"\n{x} vs {y}: belum ada baris yang terisi di kedua kolom -> dilewati")
            continue
        sama = float((both[x] == both[y]).mean())
        kelas = sorted(set(both[x]) | set(both[y]))
        if len(kelas) < 2:
            print(f"\n{x} vs {y}: n={len(both)}, kesepakatan {sama:.0%}, tetapi semua label = '{kelas[0]}' "
                  f"-> Kappa TIDAK terdefinisi (tidak ada variasi kelas)")
            continue
        k = cohen_kappa_score(both[x], both[y], labels=sorted(VALID))
        hasil.append((x, y, k))
        print(f"\n{x} vs {y}: n={len(both)}, kesepakatan {sama:.0%}, Cohen's Kappa = {k:.3f} ({tafsir(k)})")
        beda = df.loc[both.index[both[x] != both[y]], ["id", x, y]]
        if len(beda):
            print("  Baris berbeda (bahas di rapat tim):")
            print(beda.to_string(index=False))
    if hasil:
        print("\nCatat di README:", "; ".join(f"{x} vs {y} = {k:.2f}" for x, y, k in hasil))
    else:
        print("\nBelum ada Kappa yang bisa dihitung. Minta pelabel 2 dan 3 mengisi kolom mereka lebih dulu "
              "(minimal beberapa kelas berbeda di dalam data).")


if __name__ == "__main__":
    main()
