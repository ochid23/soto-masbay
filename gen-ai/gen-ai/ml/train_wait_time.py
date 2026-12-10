"""Training dan evaluasi model estimasi waktu tunggu (A1 - Handoff DS).

Dataset : data-science/data/orders_clean.csv (hanya payment_status == 'Berhasil' & wait_time_minutes terisi)
Fitur   : queue_length, total_items, hour, is_weekend
Target  : wait_time_minutes
Split   : Time-based split berdasarkan tanggal (49 hari pertama latih, 12 hari terakhir uji) agar bebas data leakage.
Model   : Ridge (L2), OLS (LinearRegression), KNNRegressor(k=15) — dan opsional RandomForest/GradientBoosting jika --sklearn.
Metrik  : MAE, RMSE, R2

CATATAN PENTING:
Data orders_clean.csv adalah DATA DUMMY tim DS (dibuat dengan rumus sintetis + derau acak).
Metrik bagus pada data ini BUKAN bukti performa di dunia nyata; model wajib dilatih ulang saat data nyata warung tersedia.
"""
from __future__ import annotations

import argparse
import csv
import json
import math
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
REPO_ROOT = ROOT.parents[1]
DEFAULT_DATA = REPO_ROOT / "data-science/data/orders_clean.csv"
ARTIFACTS = ROOT / "ml/artifacts"
FEATURES = ["queue_length", "total_items", "hour", "is_weekend"]
TARGET = "wait_time_minutes"


def load_clean_orders(csv_path: Path) -> list[dict]:
    rows: list[dict] = []
    with csv_path.open("r", encoding="utf-8", newline="") as f:
        for r in csv.DictReader(f):
            if (r.get("payment_status") or "").strip() != "Berhasil":
                continue
            try:
                wt = float(r[TARGET])
                ql = float(r["queue_length"])
                ti = float(r["total_items"])
                hr = float(r["hour"])
            except (KeyError, TypeError, ValueError):
                continue
            dt_str = (r.get("date") or "").strip()
            if not dt_str:
                continue
            is_wk = 1.0 if str(r.get("is_weekend", "")).strip().lower() in ("true", "1", "yes") else 0.0
            rows.append(
                {
                    "date": dt_str,
                    "order_datetime": (r.get("order_datetime") or "").strip(),
                    "x": [ql, ti, hr, is_wk],
                    "y": wt,
                    "hour": int(hr),
                }
            )
    rows.sort(key=lambda r: (r["date"], r["order_datetime"]))
    return rows


def split_by_date(rows: list[dict], train_days: int = 49) -> tuple[list[dict], list[dict], list[str], list[str]]:
    unique_dates = sorted({r["date"] for r in rows})
    if len(unique_dates) <= train_days:
        train_days = max(1, int(len(unique_dates) * 0.8))
    train_dates = unique_dates[:train_days]
    test_dates = unique_dates[train_days:]
    train_set = set(train_dates)
    train_rows = [r for r in rows if r["date"] in train_set]
    test_rows = [r for r in rows if r["date"] not in train_set]
    return train_rows, test_rows, train_dates, test_dates


def _solve_linear_system(A: list[list[float]], b: list[float]) -> list[float]:
    """Gaussian elimination dengan partial pivoting untuk sistem kecil (5x5)."""
    n = len(b)
    M = [row[:] + [b[i]] for i, row in enumerate(A)]
    for col in range(n):
        piv = max(range(col, n), key=lambda r: abs(M[r][col]))
        M[col], M[piv] = M[piv], M[col]
        diag = M[col][col]
        if abs(diag) < 1e-12:
            raise ValueError("Matriks singular saat fitting model linear.")
        for j in range(col, n + 1):
            M[col][j] /= diag
        for r in range(n):
            if r != col:
                factor = M[r][col]
                for j in range(col, n + 1):
                    M[r][j] -= factor * M[col][j]
    return [M[i][n] for i in range(n)]


def fit_ridge(X: list[list[float]], y: list[float], alpha: float = 1.0) -> tuple[list[float], float]:
    """Fit Ridge Regression (identik dengan sklearn.linear_model.Ridge dengan intercept tidak dipenalti)."""
    p = len(X[0])
    # Tambahkan kolom 1 di indeks terakhir untuk intercept
    dim = p + 1
    XtX = [[0.0] * dim for _ in range(dim)]
    Xty = [0.0] * dim
    for xi, yi in zip(X, y):
        aug = xi + [1.0]
        for r in range(dim):
            Xty[r] += aug[r] * yi
            for c in range(dim):
                XtX[r][c] += aug[r] * aug[c]
    for r in range(p):
        XtX[r][r] += alpha
    w = _solve_linear_system(XtX, Xty)
    return w[:p], w[p]


def predict_linear(X: list[list[float]], coef: list[float], intercept: float) -> list[float]:
    return [intercept + sum(c * v for c, v in zip(coef, xi)) for xi in X]


def predict_knn(
    X_train: list[list[float]],
    y_train: list[float],
    X_test: list[list[float]],
    k: int = 15,
) -> list[float]:
    """KNN Regressor dengan standardisasi fitur (z-score) dari data latih."""
    p = len(X_train[0])
    means = [sum(x[j] for x in X_train) / len(X_train) for j in range(p)]
    stds = [
        math.sqrt(sum((x[j] - means[j]) ** 2 for x in X_train) / len(X_train)) or 1.0
        for j in range(p)
    ]
    Xt = [[(x[j] - means[j]) / stds[j] for j in range(p)] for x in X_train]
    preds: list[float] = []
    for x in X_test:
        xs = [(x[j] - means[j]) / stds[j] for j in range(p)]
        dists = sorted(
            (sum((xs[j] - t[j]) ** 2 for j in range(p)), yi)
            for t, yi in zip(Xt, y_train)
        )
        preds.append(sum(yi for _, yi in dists[:k]) / k)
    return preds


def regression_metrics(y_true: list[float], y_pred: list[float]) -> dict:
    n = len(y_true)
    mae = sum(abs(a - b) for a, b in zip(y_true, y_pred)) / n
    rmse = math.sqrt(sum((a - b) ** 2 for a, b in zip(y_true, y_pred)) / n)
    y_mean = sum(y_true) / n
    ss_res = sum((a - b) ** 2 for a, b in zip(y_true, y_pred))
    ss_tot = sum((a - y_mean) ** 2 for a in y_true) or 1.0
    r2 = 1.0 - (ss_res / ss_tot)
    return {"mae": round(mae, 4), "rmse": round(rmse, 4), "r2": round(r2, 4)}


def main() -> None:
    parser = argparse.ArgumentParser(description="Train & evaluate A1 wait-time regression models.")
    parser.add_argument("--data", type=Path, default=DEFAULT_DATA, help="Path ke orders_clean.csv")
    parser.add_argument("--train-days", type=int, default=49, help="Jumlah hari pertama untuk data latih")
    args = parser.parse_args()

    if not args.data.exists():
        raise SystemExit(f"Dataset tidak ditemukan: {args.data}")

    rows = load_clean_orders(args.data)
    train_rows, test_rows, train_dates, test_dates = split_by_date(rows, args.train_days)

    X_train = [r["x"] for r in train_rows]
    y_train = [r["y"] for r in train_rows]
    X_test = [r["x"] for r in test_rows]
    y_test = [r["y"] for r in test_rows]

    ridge_coef, ridge_intercept = fit_ridge(X_train, y_train, alpha=1.0)
    ols_coef, ols_intercept = fit_ridge(X_train, y_train, alpha=0.0)
    mean_y = sum(y_train) / len(y_train)

    results = {
        "Ridge (alpha=1.0)": regression_metrics(y_test, predict_linear(X_test, ridge_coef, ridge_intercept)),
        "LinearRegression (OLS)": regression_metrics(y_test, predict_linear(X_test, ols_coef, ols_intercept)),
        "KNNRegressor (k=15)": regression_metrics(y_test, predict_knn(X_train, y_train, X_test, k=15)),
        "Baseline (Mean)": regression_metrics(y_test, [mean_y] * len(y_test)),
    }

    best_name = min(results, key=lambda k: results[k]["mae"])
    hours = [r["hour"] for r in rows]

    ARTIFACTS.mkdir(parents=True, exist_ok=True)
    weights_payload = {
        "model_version": "v1",
        "model_name": "Ridge",
        "best_evaluated_model": best_name,
        "features": FEATURES,
        "coef": [round(float(c), 6) for c in ridge_coef],
        "intercept": round(float(ridge_intercept), 6),
        "default_minutes": 10.0,
        "min_minutes": 1.0,
        "max_minutes": 60.0,
        "trained_hour_range": [min(hours), max(hours)],
        "trained_on_dummy": True,
        "metrics": results["Ridge (alpha=1.0)"],
    }
    (ARTIFACTS / "wait_time_weights.json").write_text(
        json.dumps(weights_payload, indent=2, ensure_ascii=False), encoding="utf-8"
    )

    eval_payload = {
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "dataset": args.data.name,
        "trained_on_dummy": True,
        "warning": (
            "Dataset orders_clean.csv adalah data dummy sintetis (3 + 0.8*antrean + 0.4*item + derau acak). "
            "Model wajib dilatih ulang ketika data operasional nyata Soto MasBay sudah terkumpul."
        ),
        "split_method": "time_based_by_date",
        "train_days": len(train_dates),
        "test_days": len(test_dates),
        "train_date_range": [train_dates[0], train_dates[-1]],
        "test_date_range": [test_dates[0], test_dates[-1]],
        "n_train": len(train_rows),
        "n_test": len(test_rows),
        "features": FEATURES,
        "target": TARGET,
        "best_model": best_name,
        "models": results,
    }
    (ARTIFACTS / "wait_time_evaluation.json").write_text(
        json.dumps(eval_payload, indent=2, ensure_ascii=False), encoding="utf-8"
    )

    print(json.dumps(eval_payload, indent=2, ensure_ascii=False))


if __name__ == "__main__":
    main()
