"""Pelatihan & evaluasi model sentimen (Main Quest + Side Quest Gen AI).

Jalankan dari folder gen-ai:   python -m ml.train_evaluate

Alur:
  1. Muat dataset (ulasan MasBay asli + ulasan kuliner publik asli, lihat build_dataset.py)
  2. Bagi 80:20 stratified (random_state tetap). DATA UJI TIDAK DISENTUH saat tuning.
  3. Periksa keseimbangan kelas
  4. Latih & evaluasi dengan metrik SAMA: Baseline (mayoritas), SVM (LinearSVC), Random Forest
     - varian: default, class_weight=balanced, tuned (GridSearchCV 5-fold di data latih saja),
               tuned + augmentasi data latih (hanya kelas minoritas, data uji tidak diaugmentasi)
  5. Pilih model dengan aturan di panduan tim (F1 macro tertinggi; selisih < 0.02 -> recall negatif)
  6. Cek khusus domain MasBay (model tanpa data MasBay diuji pada 31 ulasan asli MasBay)
  7. Simpan model + laporan ke ml/artifacts/
"""
from __future__ import annotations

import json
import random
import time
from pathlib import Path

import joblib
import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt  # noqa: E402
import numpy as np  # noqa: E402
import pandas as pd  # noqa: E402
from sklearn.dummy import DummyClassifier  # noqa: E402
from sklearn.ensemble import RandomForestClassifier  # noqa: E402
from sklearn.feature_extraction.text import TfidfVectorizer  # noqa: E402
from sklearn.metrics import (  # noqa: E402
    accuracy_score,
    classification_report,
    confusion_matrix,
    f1_score,
    precision_recall_fscore_support,
)
from sklearn.model_selection import GridSearchCV, StratifiedKFold, cross_val_score, train_test_split  # noqa: E402
from sklearn.pipeline import Pipeline  # noqa: E402
from sklearn.preprocessing import FunctionTransformer  # noqa: E402
from sklearn.svm import LinearSVC  # noqa: E402

from ml.preprocess import clean_series, preprocess  # noqa: E402

SEED = 42
ROOT = Path(__file__).resolve().parents[1]
ART = ROOT / "ml" / "artifacts"
LABELS = ["negatif", "positif"]  # urutan tetap untuk confusion matrix; negatif = kelas minoritas
TIE_MARGIN = 0.02  # aturan panduan: selisih F1 macro < 2 poin -> pilih recall negatif lebih tinggi


def make_pipeline(clf, ngram=(1, 2)) -> Pipeline:
    return Pipeline(
        [
            ("clean", FunctionTransformer(clean_series, validate=False)),
            ("tfidf", TfidfVectorizer(ngram_range=ngram, min_df=2, sublinear_tf=True, max_features=30000)),
            ("clf", clf),
        ]
    )


def metrics(y_true, y_pred) -> dict:
    p, r, f, _ = precision_recall_fscore_support(y_true, y_pred, labels=LABELS, zero_division=0)
    return {
        "accuracy": round(accuracy_score(y_true, y_pred), 4),
        "f1_macro": round(f1_score(y_true, y_pred, average="macro", labels=LABELS, zero_division=0), 4),
        "precision_negatif": round(p[0], 4), "recall_negatif": round(r[0], 4), "f1_negatif": round(f[0], 4),
        "precision_positif": round(p[1], 4), "recall_positif": round(r[1], 4), "f1_positif": round(f[1], 4),
        "confusion_matrix": confusion_matrix(y_true, y_pred, labels=LABELS).tolist(),
    }


# ---------------------------------------------------------------- augmentasi
def augment_text(text: str, rng: random.Random) -> str:
    """Augmentasi ringan (random deletion + random swap) untuk teks bersih."""
    toks = text.split()
    if len(toks) < 4:
        return text
    kept = [t for t in toks if rng.random() > 0.1 or t in {"tidak", "kurang", "bukan", "belum"}]
    kept = kept if len(kept) >= 3 else toks
    i, j = rng.sample(range(len(kept)), 2)
    kept[i], kept[j] = kept[j], kept[i]
    return " ".join(kept)


def augment_minority(X_train: pd.Series, y_train: pd.Series, copies: int = 2):
    rng = random.Random(SEED)
    minority = y_train.value_counts().idxmin()
    extra_x, extra_y = [], []
    for txt in X_train[y_train == minority]:
        base = preprocess(txt)
        for _ in range(copies):
            extra_x.append(augment_text(base, rng))
            extra_y.append(minority)
    X = pd.concat([X_train, pd.Series(extra_x)], ignore_index=True)
    y = pd.concat([y_train, pd.Series(extra_y)], ignore_index=True)
    return X, y


def plot_cm(cm, title, path):
    fig, ax = plt.subplots(figsize=(3.6, 3.2))
    ax.imshow(cm, cmap="Blues")
    ax.set_xticks(range(2), LABELS)
    ax.set_yticks(range(2), LABELS)
    ax.set_xlabel("Prediksi")
    ax.set_ylabel("Aktual")
    ax.set_title(title, fontsize=9)
    for i in range(2):
        for j in range(2):
            ax.text(j, i, cm[i][j], ha="center", va="center",
                    color="white" if cm[i][j] > np.max(cm) / 2 else "black")
    fig.tight_layout()
    fig.savefig(path, dpi=140)
    plt.close(fig)


def main() -> None:
    t0 = time.time()
    ART.mkdir(parents=True, exist_ok=True)
    masbay = pd.read_csv(ROOT / "data" / "masbay_reviews_labeled.csv")
    ext = pd.read_csv(ROOT / "data" / "external" / "smsa_food.csv")
    masbay = masbay[masbay["label"].isin(LABELS)]

    # ---- 2. pembagian data 80:20 stratified (terpisah untuk tiap sumber agar MasBay ikut terbagi)
    e_tr, e_te = train_test_split(ext, test_size=0.2, stratify=ext["label"], random_state=SEED)
    m_tr, m_te = train_test_split(masbay, test_size=0.2, random_state=SEED)
    train = pd.concat([e_tr, m_tr], ignore_index=True)
    test = pd.concat([e_te, m_te], ignore_index=True)
    Xtr, ytr, Xte, yte = train["ulasan"], train["label"], test["ulasan"], test["label"]

    # ---- 3. keseimbangan kelas
    balance = {
        "total": ext["label"].value_counts().add(masbay["label"].value_counts(), fill_value=0).astype(int).to_dict(),
        "train": ytr.value_counts().to_dict(),
        "test": yte.value_counts().to_dict(),
        "masbay_train": len(m_tr), "masbay_test": len(m_te),
        "rasio_minoritas_train": round(float((ytr == "negatif").mean()), 4),
    }
    print("Keseimbangan kelas:", balance)

    results: dict[str, dict] = {}
    models: dict[str, Pipeline] = {}

    def record(name: str, model: Pipeline, family: str, note: str = ""):
        pred = model.predict(Xte)
        results[name] = {"keluarga": family, "catatan": note, **metrics(yte, pred)}
        models[name] = model
        print(f"{name:42s} F1macro={results[name]['f1_macro']:.4f} acc={results[name]['accuracy']:.4f} "
              f"recall_neg={results[name]['recall_negatif']:.4f}")

    # ---- 4a. baseline
    base = make_pipeline(DummyClassifier(strategy="most_frequent")).fit(Xtr, ytr)
    record("Baseline (kelas mayoritas)", base, "baseline")

    # ---- 4b. default & class_weight
    record("SVM default", make_pipeline(LinearSVC(random_state=SEED)).fit(Xtr, ytr), "svm")
    record("SVM class_weight=balanced",
           make_pipeline(LinearSVC(class_weight="balanced", random_state=SEED)).fit(Xtr, ytr), "svm",
           "penanganan ketidakseimbangan kelas")
    record("Random Forest default",
           make_pipeline(RandomForestClassifier(n_estimators=300, random_state=SEED, n_jobs=-1)).fit(Xtr, ytr), "rf")
    record("Random Forest class_weight=balanced",
           make_pipeline(RandomForestClassifier(n_estimators=300, class_weight="balanced_subsample",
                                                random_state=SEED, n_jobs=-1)).fit(Xtr, ytr), "rf",
           "penanganan ketidakseimbangan kelas")

    # ---- 4c. tuning hyperparameter (GridSearchCV 5-fold, HANYA data latih, scoring F1 macro)
    cv = StratifiedKFold(5, shuffle=True, random_state=SEED)
    svm_grid = {
        "tfidf__ngram_range": [(1, 1), (1, 2)],
        "clf__C": [0.1, 0.3, 0.5, 1, 3],
        "clf__class_weight": [None, "balanced"],
    }
    gs_svm = GridSearchCV(make_pipeline(LinearSVC(random_state=SEED)), svm_grid, scoring="f1_macro", cv=cv, n_jobs=-1)
    gs_svm.fit(Xtr, ytr)
    record("SVM tuned", gs_svm.best_estimator_, "svm", f"GridSearchCV: {gs_svm.best_params_}")

    rf_grid = {
        "clf__n_estimators": [300],
        "clf__max_depth": [None, 60],
        "clf__min_samples_leaf": [1, 2],
        "clf__class_weight": [None, "balanced_subsample"],
    }
    gs_rf = GridSearchCV(
        make_pipeline(RandomForestClassifier(random_state=SEED, n_jobs=-1)),
        rf_grid, scoring="f1_macro", cv=cv, n_jobs=1,
    )
    gs_rf.fit(Xtr, ytr)
    record("Random Forest tuned", gs_rf.best_estimator_, "rf", f"GridSearchCV: {gs_rf.best_params_}")
    tuning = {
        "svm": {"best_params": {k: str(v) for k, v in gs_svm.best_params_.items()}, "cv_f1_macro": round(gs_svm.best_score_, 4)},
        "rf": {"best_params": {k: str(v) for k, v in gs_rf.best_params_.items()}, "cv_f1_macro": round(gs_rf.best_score_, 4)},
    }

    # ---- 4d. augmentasi data latih (kelas minoritas) -- data uji tidak diaugmentasi
    Xaug, yaug = augment_minority(Xtr, ytr, copies=2)
    svm_params = {k.split("__", 1)[1]: v for k, v in gs_svm.best_params_.items() if k.startswith("clf__")}
    ngram = gs_svm.best_params_["tfidf__ngram_range"]
    aug_svm = make_pipeline(LinearSVC(random_state=SEED, **svm_params), ngram=ngram).fit(Xaug, yaug)
    record("SVM tuned + augmentasi", aug_svm, "svm", f"+{len(Xaug) - len(Xtr)} sampel negatif sintetik (hanya data latih)")
    rf_params = {k.split("__", 1)[1]: v for k, v in gs_rf.best_params_.items() if k.startswith("clf__")}
    aug_rf = make_pipeline(RandomForestClassifier(random_state=SEED, n_jobs=-1, **rf_params)).fit(Xaug, yaug)
    record("Random Forest tuned + augmentasi", aug_rf, "rf", "augmentasi sama dengan SVM")

    # ---- 4e. cross-validation (ketahanan; data latih saja)
    cv_scores = {}
    for name in ["SVM tuned", "Random Forest tuned"]:
        sc = cross_val_score(models[name], Xtr, ytr, scoring="f1_macro", cv=cv, n_jobs=1)
        cv_scores[name] = {"mean": round(sc.mean(), 4), "std": round(sc.std(), 4)}

    # ---- 5. pemilihan model final: HANYA dari kandidat tuned (tanpa augmentasi), aturan panduan tim
    cand = ["SVM tuned", "Random Forest tuned"]
    a, b = sorted(cand, key=lambda n: -results[n]["f1_macro"])
    if abs(results[a]["f1_macro"] - results[b]["f1_macro"]) < TIE_MARGIN:
        chosen = max(cand, key=lambda n: (results[n]["recall_negatif"], n.startswith("SVM")))
        reason = (f"selisih F1 macro < {TIE_MARGIN}; dipilih recall kelas negatif lebih tinggi "
                  f"(lalu model lebih sederhana)")
    else:
        chosen = a
        reason = "F1 macro tertinggi pada data uji"
    final = models[chosen]
    print("MODEL TERPILIH:", chosen, "-", reason)

    # ---- 6. cek domain MasBay
    #  (a) model terpilih pada 6 ulasan MasBay di data uji; (b) model yang dilatih TANPA data MasBay
    #      diuji pada seluruh 31 ulasan asli MasBay (semua positif -> yang bisa diukur: recall positif)
    mb_pred_test = final.predict(m_te["ulasan"])
    params_final = {k: v for k, v in (gs_svm if chosen.startswith("SVM") else gs_rf).best_params_.items()}
    no_mb = make_pipeline(
        LinearSVC(random_state=SEED, **svm_params) if chosen.startswith("SVM")
        else RandomForestClassifier(random_state=SEED, n_jobs=-1, **rf_params),
        ngram=ngram if chosen.startswith("SVM") else (1, 2),
    ).fit(e_tr["ulasan"], e_tr["label"])
    mb_all_pred = no_mb.predict(masbay["ulasan"])
    domain_check = {
        "model": chosen,
        "masbay_di_data_uji": {"n": int(len(m_te)), "recall_positif": round(float((mb_pred_test == "positif").mean()), 4)},
        "tanpa_data_masbay_diuji_pada_31_ulasan": {
            "n": int(len(masbay)), "recall_positif": round(float((mb_all_pred == "positif").mean()), 4),
            "salah_diprediksi_negatif": masbay.loc[mb_all_pred != "positif", "id"].tolist(),
        },
        "catatan": "Seluruh ulasan MasBay berlabel positif, sehingga hanya recall positif yang dapat diukur "
                   "pada domain ini (presisi/F1 kelas negatif pada MasBay tidak dapat dihitung).",
    }

    # ---- 7. artefak
    joblib.dump(final, ART / "sentiment_model.joblib", compress=3)
    for name in ["SVM tuned", "Random Forest tuned"]:
        plot_cm(results[name]["confusion_matrix"], f"{name} - data uji", ART / f"cm_{name.replace(' ', '_').lower()}.png")

    report_final = classification_report(yte, final.predict(Xte), labels=LABELS, digits=4, zero_division=0)
    pred_mb = final.predict(masbay["ulasan"])
    pd.DataFrame({"id": masbay["id"], "tanggal": masbay["tanggal"], "ulasan": masbay["ulasan"],
                  "prediksi": pred_mb}).to_csv(ART / "masbay_predictions.csv", index=False)

    out = {
        "seed": SEED, "keseimbangan_kelas": balance, "hasil_data_uji": results, "tuning": tuning,
        "cross_validation_train_5fold_f1_macro": cv_scores,
        "model_terpilih": chosen, "alasan_pemilihan": reason, "domain_masbay": domain_check,
        "classification_report_model_terpilih": report_final,
        "versi": {"sklearn": __import__("sklearn").__version__, "pandas": pd.__version__},
        "durasi_detik": round(time.time() - t0, 1),
    }
    (ART / "metrics.json").write_text(json.dumps(out, indent=2, ensure_ascii=False))

    # tabel perbandingan markdown (untuk README)
    order = list(results)
    lines = ["| Model | Accuracy | F1 macro | Recall negatif | Precision negatif | F1 negatif | F1 positif |",
             "|---|---|---|---|---|---|---|"]
    for n in order:
        r = results[n]
        mark = " **(terpilih)**" if n == chosen else ""
        lines.append(f"| {n}{mark} | {r['accuracy']:.4f} | {r['f1_macro']:.4f} | {r['recall_negatif']:.4f} | "
                     f"{r['precision_negatif']:.4f} | {r['f1_negatif']:.4f} | {r['f1_positif']:.4f} |")
    (ART / "comparison_table.md").write_text("\n".join(lines) + "\n")
    print("\n".join(lines))
    print(report_final)
    print("Domain MasBay:", json.dumps(domain_check, ensure_ascii=False))
    print("CV:", cv_scores, "| selesai", out["durasi_detik"], "detik")


if __name__ == "__main__":
    main()
