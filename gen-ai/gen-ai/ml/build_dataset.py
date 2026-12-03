"""Menyusun dataset pelatihan sentimen.

Sumber:
  1. Ulasan ASLI Google Maps Soto MasBay (31 ulasan berteks, semua positif) dari
     ../sentimen-masbay/data/labeled/dataset_sentimen_masbay.xlsx  (label_final).
  2. Ulasan ASLI publik berbahasa Indonesia (SmSA / IndoNLU, Purwarianti & Crisdayanti 2019,
     repo indobenchmark/indonlu, MIT) -- hanya dipakai sebagai PELENGKAP karena seluruh ulasan
     MasBay positif, sehingga kelas negatif tidak ada. Disaring ke domain kuliner.
     Tidak ada ulasan buatan/dummy pada dataset ini.

Keluaran: data/masbay_reviews_labeled.csv, data/external/smsa_food.csv

Pemakaian:
    python ml/build_dataset.py --smsa-dir /path/ke/smsa   # folder berisi train_preprocess.tsv, valid_preprocess.tsv
Jika --smsa-dir tidak diberikan, file diunduh dari GitHub indobenchmark/indonlu.
"""
from __future__ import annotations

import argparse
import re
import urllib.request
from pathlib import Path

import pandas as pd

ROOT = Path(__file__).resolve().parents[1]
REPO = next((p for p in [ROOT, *ROOT.parents] if (p / "sentimen-masbay").is_dir()), ROOT.parent)
XLSX = REPO / "sentimen-masbay" / "data" / "labeled" / "dataset_sentimen_masbay.xlsx"
BASE = "https://raw.githubusercontent.com/indobenchmark/indonlu/master/dataset/smsa_doc-sentiment-prosa/"
FILES = ["train_preprocess.tsv", "valid_preprocess.tsv"]

# Penyaring domain kuliner: ulasan harus memuat >= 2 kata kunci kuliner BERBEDA.
FOOD_KW = {
    "makan", "makanan", "minuman", "rasanya", "restoran", "resto", "warung", "kafe", "cafe",
    "kuliner", "menu", "porsi", "pelayan", "pelayanan", "hidangan", "masakan", "kuah", "bumbu",
    "gurih", "pedas", "hambar", "steak", "pizza", "burger", "sushi", "bakso", "soto", "nasi",
    "bakmi", "mie", "kopi", "dessert", "sate", "ayam", "sambal", "lezat", "enak", "rasa",
    "harga", "tempat", "koki", "pesan", "pesanan", "sarapan", "hotel_dummy_never",
}
FOOD_KW.discard("hotel_dummy_never")
LABEL_MAP = {"positive": "positif", "negative": "negatif"}  # 'neutral' dibuang, lihat README


def count_food_kw(text: str) -> int:
    toks = set(re.findall(r"[a-z]+", text.lower()))
    return len(toks & FOOD_KW)


def load_masbay() -> pd.DataFrame:
    df = pd.read_excel(XLSX, sheet_name="Dataset")
    out = pd.DataFrame(
        {
            "id": df["id"],
            "tanggal": pd.to_datetime(df["tanggal"]).dt.strftime("%Y-%m-%d"),
            "ulasan": df["ulasan"].astype(str).str.replace(r"<br\s*/?>", " ", regex=True).str.strip(),
            "label": df["label_final"].astype(str).str.strip().str.lower(),
            "sumber": "google_maps_masbay",
        }
    )
    bad = out[~out["label"].isin(["positif", "negatif", "netral"])]
    if len(bad):
        raise SystemExit(f"label_final tidak valid / masih DISKUSI pada id: {bad['id'].tolist()}")
    return out


def load_smsa(smsa_dir: Path | None) -> pd.DataFrame:
    frames = []
    for fn in FILES:
        if smsa_dir is not None:
            path = smsa_dir / fn
        else:
            path = ROOT / "data" / "external" / f"_dl_{fn}"
            if not path.exists():
                urllib.request.urlretrieve(BASE + fn, path)  # noqa: S310 (URL tetap, https)
        frames.append(pd.read_csv(path, sep="\t", header=None, names=["ulasan", "label_asli"]))
    raw = pd.concat(frames, ignore_index=True).drop_duplicates("ulasan")
    n_raw = len(raw)
    raw = raw[raw["label_asli"].isin(LABEL_MAP)]
    food = raw[raw["ulasan"].map(count_food_kw) >= 2].copy()
    food["label"] = food["label_asli"].map(LABEL_MAP)
    food["sumber"] = "smsa_indonlu_kuliner"
    food = food[["ulasan", "label", "sumber"]].reset_index(drop=True)
    print(f"SmSA: {n_raw} unik -> {len(food)} ulasan domain kuliner (pos/neg).")
    return food


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--smsa-dir", type=Path, default=None)
    a = ap.parse_args()

    mb = load_masbay()
    mb.to_csv(ROOT / "data" / "masbay_reviews_labeled.csv", index=False)
    print("MasBay:", len(mb), mb["label"].value_counts().to_dict())

    ext = load_smsa(a.smsa_dir)
    ext.to_csv(ROOT / "data" / "external" / "smsa_food.csv", index=False)
    print("Eksternal:", ext["label"].value_counts().to_dict())
    for p in (ROOT / "data" / "external").glob("_dl_*"):
        p.unlink()


if __name__ == "__main__":
    main()
