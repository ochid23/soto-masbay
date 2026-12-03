"""
Dashboard Bisnis Soto MasBay - Tim Data Science A26-CS210 (Asah 2026)
Jalankan lokal : streamlit run data-science/streamlit_app/app.py
Mode embed     : tambahkan ?embed=true pada URL (untuk iframe halaman owner/admin).
Sumber default : data-science/data/transactions_flat.csv (DATA DUMMY).
"""
from __future__ import annotations

import os
import sys

import altair as alt
import pandas as pd
import streamlit as st

# Pastikan dashboard_logic dapat diimpor baik dijalankan dari root repo maupun folder streamlit_app
APP_DIR = os.path.dirname(os.path.abspath(__file__))
if APP_DIR not in sys.path:
    sys.path.insert(0, APP_DIR)

from dashboard_logic import (  # noqa: E402
    DAY_ORDER_ID,
    REQUIRED_COLS,
    apply_filters,
    compute_kpis,
    detect_data_source_status,
    fetch_sentiment_summary,
    format_rupiah,
    load_from_database,
    parse_uploaded_csv,
    validate_transactions_df,
)

st.set_page_config(
    page_title="Dashboard Bisnis Soto MasBay",
    page_icon="🍜",
    layout="wide",
    initial_sidebar_state="auto",
)

# Deteksi mode embed (?embed=true) untuk iframe di web app utama
is_embed = str(st.query_params.get("embed", "")).lower() in ("true", "1", "yes")

# Warna brand Soto MasBay
BRAND_ORANGE = "#F26A1B"
BRAND_GREEN = "#17913A"
BRAND_CREAM = "#FFF6DC"
BRAND_AMBER = "#D97706"
BRAND_RED = "#DC2626"
BRAND_SLATE = "#64748B"

if is_embed:
    st.markdown(
        """
        <style>
        .block-container { padding-top: 0.75rem !important; padding-bottom: 1rem !important; }
        header[data-testid="stHeader"] { height: 2.2rem; background: transparent; }
        #MainMenu, footer { visibility: hidden; }
        </style>
        """,
        unsafe_allow_html=True,
    )
else:
    st.markdown(
        f"""
        <style>
        .block-container {{ padding-top: 1.5rem; padding-bottom: 2rem; }}
        div[data-testid="stMetric"] {{
            background-color: {BRAND_CREAM};
            border-left: 4px solid {BRAND_ORANGE};
            padding: 0.65rem 0.9rem;
            border-radius: 0.5rem;
        }}
        </style>
        """,
        unsafe_allow_html=True,
    )

DS_ROOT = os.path.abspath(os.path.join(APP_DIR, ".."))
REPO_ROOT = os.path.abspath(os.path.join(DS_ROOT, ".."))
DEFAULT_CSV_PATH = os.path.join(DS_ROOT, "data", "transactions_flat.csv")
FALLBACK_REVIEWS_CSV = os.path.join(REPO_ROOT, "gen-ai", "gen-ai", "data", "masbay_reviews_labeled.csv")


def get_config_value(key: str, default: str = "") -> str:
    """Membaca konfigurasi dari st.secrets terlebih dahulu, lalu environment variable."""
    try:
        if key in st.secrets:
            return str(st.secrets[key]).strip()
    except Exception:
        pass
    return os.environ.get(key, default).strip()


@st.cache_data(ttl=300)
def load_default_csv(path: str) -> pd.DataFrame:
    return pd.read_csv(path)


@st.cache_data(ttl=60)
def cached_load_db(db_url: str) -> tuple[pd.DataFrame | None, str | None]:
    return load_from_database(db_url)


@st.cache_data(ttl=120)
def cached_sentiment(ai_url: str, ai_key: str, fallback_path: str) -> dict:
    return fetch_sentiment_summary(
        ai_service_url=ai_url,
        ai_api_key=ai_key,
        fallback_csv_path=fallback_path,
    )


# ------------------------------------------------------------------ HEADER
if is_embed:
    st.markdown("### 🍜 Dashboard Bisnis Soto MasBay")
else:
    st.title("🍜 Dashboard Bisnis Soto MasBay")
    st.caption("Analitik penjualan, antrean, pembayaran, dan sentimen ulasan pelanggan — Tim Data Science A26-CS210")

# ------------------------------------------------------------------ SUMBER DATA
with st.sidebar:
    st.header("Sumber Data")
    source_choice = st.radio(
        "Pilih sumber data transaksi",
        options=[
            "Data dummy bawaan (CSV)",
            "Unggah CSV transaksi",
            "Database aplikasi",
        ],
        index=0,
    )

df: pd.DataFrame | None = None
source_label = "Data dummy bawaan (transactions_flat.csv)"
load_warning: str | None = None

if source_choice == "Unggah CSV transaksi":
    with st.sidebar:
        uploaded = st.file_uploader("Unggah file CSV transaksi", type=["csv"])
        st.caption("Kolom wajib: " + ", ".join(REQUIRED_COLS))
    if uploaded is not None:
        raw_df, parse_err = parse_uploaded_csv(uploaded, filename=uploaded.name)
        if parse_err:
            load_warning = f"File ditolak: {parse_err} Dashboard sementara menampilkan data dummy bawaan."
        else:
            df_valid, val_err = validate_transactions_df(raw_df)
            if val_err:
                load_warning = f"Validasi gagal: {val_err} Dashboard sementara menampilkan data dummy bawaan."
            else:
                df = df_valid
                source_label = f"Unggahan CSV: {uploaded.name}"
                st.sidebar.success(f"File valid: {len(df):,} baris item dimuat.")
    else:
        st.sidebar.info("Silakan unggah file CSV (atau ekspor dari /api/v1/reports/transactions.csv). Sementara memakai data dummy bawaan.")

elif source_choice == "Database aplikasi":
    db_url = get_config_value("DATABASE_URL")
    if not db_url:
        load_warning = (
            "DATABASE_URL belum dikonfigurasi di Streamlit Secrets atau environment variable. "
            "Dashboard sementara menampilkan data dummy bawaan."
        )
    else:
        with st.spinner("Menghubungkan ke database aplikasi..."):
            df_db, db_err = cached_load_db(db_url)
        if db_err:
            load_warning = f"{db_err} Dashboard sementara menampilkan data dummy bawaan."
        else:
            df = df_db
            source_label = "Database aplikasi (tabel orders + order_items)"
            st.sidebar.success(f"Terhubung ke database: {len(df):,} baris item dimuat.")

if df is None:
    try:
        raw_default = load_default_csv(DEFAULT_CSV_PATH)
        df, def_err = validate_transactions_df(raw_default)
        if def_err or df is None:
            st.error(f"Gagal memuat data dummy bawaan: {def_err}")
            st.stop()
    except Exception as exc:
        st.error(f"File data dummy bawaan tidak ditemukan ({DEFAULT_CSV_PATH}): {exc}")
        st.stop()

if load_warning:
    st.error(load_warning)

# Banner status asal data (WAJIB tampil jelas saat dummy atau campuran)
ds_status = detect_data_source_status(df)
if ds_status["banner_level"] == "warning":
    st.warning(f"⚠️ **{ds_status['banner_text']}**")
elif ds_status["banner_level"] == "success":
    st.success(f"✅ **{ds_status['banner_text']}**")
else:
    st.info(f"ℹ️ **{ds_status['banner_text']}**")

st.caption(f"Sumber aktif: **{source_label}** | Total baris item dimuat: **{len(df):,}**")

# ------------------------------------------------------------------ FILTER
with st.sidebar:
    st.divider()
    st.header("Filter Data")

    dmin, dmax = df["date"].min(), df["date"].max()
    date_rng = st.date_input("Rentang tanggal", value=(dmin, dmax), min_value=dmin, max_value=dmax)

    all_cats = sorted(df["category"].dropna().unique().tolist())
    sel_cats = st.multiselect("Kategori menu", options=all_cats, default=all_cats)

    all_pays = sorted(df["payment_method"].dropna().unique().tolist())
    sel_pays = st.multiselect("Metode pembayaran", options=all_pays, default=all_pays)

    avail_days = [d for d in DAY_ORDER_ID if d in df["day_name"].dropna().unique()]
    sel_days = st.multiselect("Hari", options=avail_days, default=avail_days)

    h_data_min = int(df["hour"].min())
    h_data_max = int(df["hour"].max())
    if h_data_min < h_data_max:
        sel_hours = st.slider("Rentang jam", min_value=h_data_min, max_value=h_data_max, value=(h_data_min, h_data_max))
    else:
        sel_hours = (h_data_min, h_data_max)
        st.caption(f"Jam tersedia: {h_data_min:02d}.00")

if isinstance(date_rng, tuple) and len(date_rng) == 2:
    d0, d1 = date_rng
elif isinstance(date_rng, tuple) and len(date_rng) == 1:
    d0 = d1 = date_rng[0]
else:
    d0 = d1 = date_rng

f_all, f_paid = apply_filters(df, d0, d1, sel_cats, sel_pays, sel_days, sel_hours)

if f_all.empty:
    st.info("Tidak ada transaksi yang cocok dengan kombinasi filter saat ini.")
    st.stop()

kpis = compute_kpis(f_all, f_paid)

# ------------------------------------------------------------------ KPI UTAMA
k1, k2, k3 = st.columns(3)
k1.metric("Total Penjualan (Berhasil)", format_rupiah(kpis["total_sales"]))
k2.metric("Jumlah Transaksi (Berhasil)", f"{kpis['total_transactions']:,}")
k3.metric("Rata-rata Nilai Pesanan", format_rupiah(kpis["avg_order_value"]))

k4, k5, k6 = st.columns(3)
k4.metric("Item Terjual", f"{kpis['total_items_sold']:,}")
k5.metric(
    "Rata-rata Waktu Tunggu",
    f"{kpis['avg_wait_time']:.1f} menit" if kpis["avg_wait_time"] is not None else "-",
)
if kpis["qris_failed_expired_pct"] is not None:
    k6.metric(
        "% QRIS Gagal / Kedaluwarsa",
        f"{kpis['qris_failed_expired_pct']:.2f}%",
        help=f"{kpis['qris_failed_expired_orders']:,} dari {kpis['qris_total_orders']:,} pesanan QRIS pada filter aktif",
    )
else:
    k6.metric("% QRIS Gagal / Kedaluwarsa", "-")

st.caption("Catatan: Total penjualan, jumlah transaksi, item terjual, dan rata-rata nilai pesanan hanya menghitung pesanan dengan `payment_status = Berhasil`.")

if f_paid.empty:
    st.warning("Tidak ada transaksi berstatus Berhasil pada filter ini (hanya transaksi Gagal/Kedaluwarsa/Menunggu).")
else:
    orders_paid = f_paid.drop_duplicates("order_id")
    orders_all = f_all.drop_duplicates("order_id")

    # -------------------------------------------------------------- GRAFIK 1: PER JAM & PER HARI
    st.divider()
    col_l, col_r = st.columns(2)
    with col_l:
        st.subheader("Penjualan per Jam")
        by_hour = f_paid.groupby("hour", as_index=False)["subtotal"].sum()
        chart_hour = (
            alt.Chart(by_hour)
            .mark_bar(color=BRAND_ORANGE, cornerRadiusTopLeft=4, cornerRadiusTopRight=4)
            .encode(
                x=alt.X("hour:O", title="Jam (WIB)"),
                y=alt.Y("subtotal:Q", title="Penjualan (Rp)"),
                tooltip=[
                    alt.Tooltip("hour:O", title="Jam"),
                    alt.Tooltip("subtotal:Q", title="Penjualan (Rp)", format=",.0f"),
                ],
            )
            .properties(height=280)
        )
        st.altair_chart(chart_hour, width="stretch")

    with col_r:
        st.subheader("Penjualan per Hari dalam Seminggu")
        by_day = f_paid.groupby("day_name", as_index=False)["subtotal"].sum()
        chart_day = (
            alt.Chart(by_day)
            .mark_bar(color=BRAND_GREEN, cornerRadiusTopLeft=4, cornerRadiusTopRight=4)
            .encode(
                x=alt.X("day_name:N", sort=DAY_ORDER_ID, title="Hari"),
                y=alt.Y("subtotal:Q", title="Penjualan (Rp)"),
                tooltip=[
                    alt.Tooltip("day_name:N", title="Hari"),
                    alt.Tooltip("subtotal:Q", title="Penjualan (Rp)", format=",.0f"),
                ],
            )
            .properties(height=280)
        )
        st.altair_chart(chart_day, width="stretch")

    # -------------------------------------------------------------- GRAFIK 2: TOP & BOTTOM MENU
    col_l, col_r = st.columns(2)
    menu_qty = f_paid.groupby("menu_item", as_index=False).agg(
        quantity=("quantity", "sum"),
        subtotal=("subtotal", "sum"),
    )
    with col_l:
        st.subheader("Top 5 Menu Terlaris (Qty)")
        top5 = menu_qty.nlargest(5, "quantity")
        chart_top = (
            alt.Chart(top5)
            .mark_bar(color=BRAND_ORANGE, cornerRadiusTopRight=4, cornerRadiusBottomRight=4)
            .encode(
                x=alt.X("quantity:Q", title="Jumlah Terjual"),
                y=alt.Y("menu_item:N", sort="-x", title=""),
                tooltip=[
                    alt.Tooltip("menu_item:N", title="Menu"),
                    alt.Tooltip("quantity:Q", title="Terjual", format=",.0f"),
                    alt.Tooltip("subtotal:Q", title="Penjualan (Rp)", format=",.0f"),
                ],
            )
            .properties(height=250)
        )
        st.altair_chart(chart_top, width="stretch")

    with col_r:
        st.subheader("Bottom 5 Menu Paling Sedikit Terjual (Qty)")
        bottom5 = menu_qty.nsmallest(5, "quantity")
        chart_bottom = (
            alt.Chart(bottom5)
            .mark_bar(color=BRAND_AMBER, cornerRadiusTopRight=4, cornerRadiusBottomRight=4)
            .encode(
                x=alt.X("quantity:Q", title="Jumlah Terjual"),
                y=alt.Y("menu_item:N", sort="x", title=""),
                tooltip=[
                    alt.Tooltip("menu_item:N", title="Menu"),
                    alt.Tooltip("quantity:Q", title="Terjual", format=",.0f"),
                    alt.Tooltip("subtotal:Q", title="Penjualan (Rp)", format=",.0f"),
                ],
            )
            .properties(height=250)
        )
        st.altair_chart(chart_bottom, width="stretch")

    # -------------------------------------------------------------- GRAFIK 3: METODE & STATUS BAYAR
    col_l, col_r = st.columns(2)
    with col_l:
        st.subheader("Proporsi Metode Pembayaran (Berhasil)")
        pay_dist = orders_paid.groupby("payment_method", as_index=False)["order_id"].nunique()
        pay_dist.rename(columns={"order_id": "jumlah"}, inplace=True)
        chart_pay = (
            alt.Chart(pay_dist)
            .mark_arc(innerRadius=55)
            .encode(
                theta=alt.Theta("jumlah:Q", title="Transaksi"),
                color=alt.Color(
                    "payment_method:N",
                    title="Metode",
                    scale=alt.Scale(
                        domain=["QRIS", "Tunai", "Tidak Diketahui"],
                        range=[BRAND_ORANGE, BRAND_GREEN, BRAND_SLATE],
                    ),
                ),
                tooltip=[
                    alt.Tooltip("payment_method:N", title="Metode"),
                    alt.Tooltip("jumlah:Q", title="Transaksi", format=",.0f"),
                ],
            )
            .properties(height=260)
        )
        st.altair_chart(chart_pay, width="stretch")

    with col_r:
        st.subheader("Distribusi Status Pembayaran (Semua Pesanan)")
        status_dist = (
            orders_all.groupby(["payment_method", "payment_status"], as_index=False)["order_id"]
            .nunique()
            .rename(columns={"order_id": "jumlah"})
        )
        chart_status = (
            alt.Chart(status_dist)
            .mark_bar()
            .encode(
                x=alt.X("payment_method:N", title="Metode Pembayaran"),
                y=alt.Y("jumlah:Q", title="Jumlah Pesanan"),
                color=alt.Color(
                    "payment_status:N",
                    title="Status",
                    scale=alt.Scale(
                        domain=["Berhasil", "Gagal", "Kedaluwarsa", "Menunggu"],
                        range=[BRAND_GREEN, BRAND_RED, BRAND_AMBER, BRAND_SLATE],
                    ),
                ),
                tooltip=[
                    alt.Tooltip("payment_method:N", title="Metode"),
                    alt.Tooltip("payment_status:N", title="Status"),
                    alt.Tooltip("jumlah:Q", title="Pesanan", format=",.0f"),
                ],
            )
            .properties(height=260)
        )
        st.altair_chart(chart_status, width="stretch")

    # -------------------------------------------------------------- GRAFIK 4: TREN HARIAN & ANTREAN
    col_l, col_r = st.columns(2)
    with col_l:
        st.subheader("Tren Penjualan Harian")
        daily = f_paid.groupby("date", as_index=False)["subtotal"].sum()
        daily["date_dt"] = pd.to_datetime(daily["date"])
        chart_daily = (
            alt.Chart(daily)
            .mark_line(color=BRAND_ORANGE, point=True)
            .encode(
                x=alt.X("date_dt:T", title="Tanggal"),
                y=alt.Y("subtotal:Q", title="Penjualan (Rp)"),
                tooltip=[
                    alt.Tooltip("date_dt:T", title="Tanggal", format="%Y-%m-%d"),
                    alt.Tooltip("subtotal:Q", title="Penjualan (Rp)", format=",.0f"),
                ],
            )
            .properties(height=260)
        )
        st.altair_chart(chart_daily, width="stretch")

    with col_r:
        st.subheader("Antrean vs Waktu Tunggu")
        sc = orders_paid.dropna(subset=["queue_length", "wait_time_minutes"])
        if sc.empty:
            st.info("Belum ada catatan waktu tunggu pada rentang filter ini.")
        else:
            chart_sc = (
                alt.Chart(sc)
                .mark_circle(opacity=0.35, color=BRAND_GREEN, size=45)
                .encode(
                    x=alt.X("queue_length:Q", title="Panjang Antrean (pesanan dalam 12 menit terakhir)"),
                    y=alt.Y("wait_time_minutes:Q", title="Waktu Tunggu (menit)"),
                    tooltip=[
                        alt.Tooltip("order_id:N", title="Order ID"),
                        alt.Tooltip("queue_length:Q", title="Antrean"),
                        alt.Tooltip("wait_time_minutes:Q", title="Waktu Tunggu (mnt)", format=".1f"),
                    ],
                )
                .properties(height=260)
            )
            st.altair_chart(chart_sc, width="stretch")

# ------------------------------------------------------------------ RINGKASAN SENTIMEN ULASAN
st.divider()
st.subheader("Ringkasan Sentimen Ulasan Pelanggan")

ai_url = get_config_value("AI_SERVICE_URL")
ai_key = get_config_value("AI_SERVICE_KEY") or get_config_value("INTERNAL_API_KEY")
sentiment = cached_sentiment(ai_url, ai_key, FALLBACK_REVIEWS_CSV)

if sentiment["source"] == "ai_service":
    st.success(f"Terhubung ke Layanan Gen AI (`{sentiment['model']}`). {sentiment['catatan']}")
elif sentiment["source"] == "local_csv":
    st.info(f"ℹ️ {sentiment['catatan']}")
else:
    st.warning(f"⚠️ {sentiment['catatan']}")

if sentiment["total"] > 0:
    s1, s2, s3 = st.columns(3)
    pos_cnt = sentiment["ringkasan"].get("positif", 0)
    neg_cnt = sentiment["ringkasan"].get("negatif", 0)
    pos_pct = sentiment["persentase"].get("positif", 0.0)
    neg_pct = sentiment["persentase"].get("negatif", 0.0)
    s1.metric("Total Ulasan Asli", f"{sentiment['total']:,}")
    s2.metric("Positif", f"{pos_cnt:,} ({pos_pct:.1f}%)")
    s3.metric("Negatif", f"{neg_cnt:,} ({neg_pct:.1f}%)")

    with st.expander("Lihat daftar ulasan pelanggan Google Maps (dianonimkan)"):
        st.dataframe(pd.DataFrame(sentiment["reviews"]), width="stretch")

# ------------------------------------------------------------------ UNDUH & PRATINJAU DATA
st.divider()
col_dl1, col_dl2 = st.columns([1, 2])
with col_dl1:
    csv_bytes = f_paid.to_csv(index=False).encode("utf-8")
    st.download_button(
        label="⬇️ Unduh Data Terfilter (CSV, Berhasil)",
        data=csv_bytes,
        file_name=f"soto_masbay_terfilter_{d0}_{d1}.csv",
        mime="text/csv",
    )
with col_dl2:
    st.caption(
        f"Menampilkan {len(f_paid):,} baris item dari {kpis['total_transactions']:,} transaksi berhasil "
        f"(rentang {d0} s.d. {d1})."
    )

with st.expander("Lihat pratinjau data terfilter (50 baris pertama)"):
    st.dataframe(f_paid.head(50), width="stretch")
