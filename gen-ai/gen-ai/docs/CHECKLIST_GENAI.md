# Checklist Gen AI — status dan lokasi bukti

Rujukan: Checklist Tech Stack Gen AI + Project Brief §4. Status "Sebagian" = bagian yang butuh API key sungguhan / akun hosting online / UI tim lain.

## Main Quest
| # | Poin checklist | Status | Bukti |
|---|---|---|---|
| 1 | Menjelaskan permasalahan yang diselesaikan model di README (target pengguna & cara penanganan sebelumnya) | Terpenuhi | `README_GENAI.md` §1 |
| 2 | Model AI sesuai keadaan data dari tim Data Science | Terpenuhi | `README_GENAI.md` §4 (ulasan asli MasBay 31 positif + pelengkap publik SmSA); skema database `orders`/`order_items` kompatibel dengan data DS & back-end (`tests/test_repository_backend_schema.py`) |
| 3 | Tahapan preprocessing data | Terpenuhi | `ml/preprocess.py`, `README_GENAI.md` §5, `tests/test_preprocess.py` |
| 4 | Sumber API/dataset/library dicantumkan | Terpenuhi | `README_GENAI.md` §4 |
| 5 | Fitur generatif memakai API model proprietary (OpenRouter/Gemini, tool calling tanpa RAG) | **Sebagian** | Implementasi & tes otomatis lengkap dengan LLM tiruan: `service/app/chatbot/` (`prompts.py`, `agent.py`, `llm.py`, `tools.py`, `repository.py`), `tests/test_api.py`, `tests/test_off_topic.py`. **Belum diuji dengan API key asli** (butuh jaringan & `LLM_API_KEY` saat demo/deploy) |
| 6 | ≥2 model, metrik sama, tabel perbandingan & alasan pemilihan | Terpenuhi | `README_GENAI.md` §6, `ml/artifacts/metrics.json`, `comparison_table.md`, `cm_*.png` |
| 7 | REST API FastAPI dapat diakses online oleh back-end | **Sebagian** | API siap produksi untuk Render (`Dockerfile`, `requirements.txt` + `psycopg2-binary`, `/health`, `/docs`, normalisasi `DATABASE_URL`). **Menunggu deployment ke akun Render** dan pengisian `AI_SERVICE_URL` di back-end |

## Side Quest
| # | Poin checklist | Status | Bukti |
|---|---|---|---|
| 1 | Pemeriksaan keseimbangan kelas + penanganan | Terpenuhi | `README_GENAI.md` §6 (negatif 10,5 % → `class_weight=balanced`) |
| 2 | Augmentasi / tuning hyperparameter + pengaruhnya | Terpenuhi | `README_GENAI.md` §6 (tuning membantu; augmentasi tidak membantu), `ml/train_evaluate.py` |
| 3 | Uji data uji terpisah (held-out), F1-score | Terpenuhi | `README_GENAI.md` §6: F1 macro 0,815, data uji 1.282 ulasan |
| 4 | Model sentimen (positif/negatif) tampil di dashboard owner | **Sebagian** | Endpoint `GET /api/v1/sentiment/reviews` siap & teruji; integrasi tampilan di halaman owner dikerjakan Full-Stack/DS |
| 5 | Prompt terstruktur (template + few-shot) sesuai gaya bahasa usaha | Terpenuhi | `service/app/chatbot/prompts.py` (peran, konteks Soto MasBay, 14 menu, aturan ketat, gaya santai-sopan, format `Rp55.876.000`, 3 contoh few-shot), `README_GENAI.md` §8 |
| 6 | Pembatasan chatbot menolak sopan pertanyaan di luar konteks + uji ≥10 pertanyaan | **Sebagian** | Aturan prompt + skrip uji 12 pertanyaan (`scripts/uji_di_luar_konteks.py`) + tes otomatis (`tests/test_off_topic.py`) + tabel 12 pertanyaan di `README_GENAI.md` §8a. **Jalankan skrip dengan API key asli** untuk mengisi kolom hasil aktual & `docs/HASIL_UJI_DI_LUAR_KONTEKS.md` |
| 7 | Kontrak API disepakati bersama Full-Stack (endpoint, request/response, error code) | Terpenuhi | `docs/API_CONTRACT.md` selaras dengan `docs/api-contract.md` §9–§10 (pemetaan `429`/`503`/`504`) |
| 8 | Penanganan input tidak valid & kegagalan AI (termasuk API lambat / kuota habis) dengan pesan jelas | Terpenuhi | `service/app/chatbot/llm.py`, `service/app/main.py` (`400 VALIDATION_ERROR`, `429 LLM_QUOTA_EXCEEDED`, `504 LLM_TIMEOUT`, `503 LLM_UNAVAILABLE`), `tests/test_api.py` |
| 9 | Dokumentasi API interaktif (Swagger/OpenAPI `/docs`) | Terpenuhi | `/docs` dengan deskripsi, tag, contoh payload, dan skema respons galat (`service/app/main.py`, `schemas.py`) |
| — | Opsional prioritas 3: prediksi waktu tunggu | Tidak dikerjakan | — |

## Skenario uji manual yang tersisa (dengan API key & server online)
1. **Sentimen**: positif, negatif, teks kosong, angka, >1000 karakter, layanan dimatikan (dashboard menampilkan pesan). Otomatis lulus lokal: `pytest -q`.
2. **Chatbot (API asli)**:
   - Jalankan `python scripts/uji_di_luar_konteks.py` (atau `--url <URL_RENDER> --api-key <KEY>`) untuk menguji 12 pertanyaan di luar konteks dan menghasilkan `docs/HASIL_UJI_DI_LUAR_KONTEKS.md`.
   - Uji pertanyaan penjualan: "total penjualan kemarin?", "menu terlaris Oktober?", "jam paling ramai Oktober?", cocokkan angka dengan dashboard (data dummy Okt 2026: 2.767 transaksi, Rp55.876.000).
   - Uji kegagalan: cabut API key → 503 `LLM_UNAVAILABLE`; pastikan chatbot tidak muncul di halaman pelanggan.

## Syarat README Project Brief (playbook)
| Syarat | Status |
|---|---|
| Deskripsi singkat proyek, target pengguna, dan cara penanganan sebelumnya | Terpenuhi (`README_GENAI.md` §1) |
| Petunjuk setup environment & `.env.example` tanpa kredensial | Terpenuhi (`README_GENAI.md` §3, `.env.example`) |
| Cara menjalankan aplikasi & panduan deployment Render | Terpenuhi (`README_GENAI.md` §3, §11) |
| **Tautan model ML (Google Drive, akses `capstone@student.devacademy.id`)** | **Belum**: unggah `ml/artifacts/sentiment_model.joblib` & tempel tautan di §3a |
