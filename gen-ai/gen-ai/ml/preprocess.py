"""Preprocessing teks ulasan berbahasa Indonesia (gaul/slang) untuk analisis sentimen.

Dipakai SAMA PERSIS saat pelatihan dan saat inferensi di REST API, supaya
tidak ada selisih perlakuan teks antara training dan serving.

Tahapan (urutan penting):
  1. Bersihkan HTML/URL/mention, ubah huruf kecil
  2. Emoji sentimen -> token (emoji lain dibuang)
  3. Hapus angka & tanda baca, rapikan spasi
  4. Normalisasi huruf berulang ("enakkk" -> "enak")
  5. Normalisasi slang/singkatan lewat kamus ("bgt" -> "banget", "gk" -> "tidak")
  5b. Lepas akhiran "-nya" yang menempel ("sotonya" -> "soto")
  6. Hapus stopword (termasuk nama usaha), KECUALI kata negasi (tidak, kurang, bukan, ...) karena
     negasi membalik makna ("tidak enak" != "enak")
"""
from __future__ import annotations

import re

# --- 2. emoji -----------------------------------------------------------
_EMOJI_POS = "👍👌🌟⭐❤💕😍🥰😋😊😁😆🤩👏🙏💯🔥"
# 😭/😫/😖 SENGAJA tidak dimasukkan: di ulasan gaul dipakai sebagai penekan pujian
# ("enak banget😭😫"), bukan tanda kecewa. Emoji ambigu dibuang saja.
_EMOJI_NEG = "👎😡😠🤮🤢😤😞😒💔"
_EMOJI_ANY = re.compile(
    "[\U0001F000-\U0001FAFF\U00002600-\U000027BF\U0001F1E6-\U0001F1FF⭐️‍]+"
)

# --- 5. kamus slang (kecil, fokus kosakata ulasan kuliner) -----------------
SLANG = {
    "bgt": "banget", "bngt": "banget", "bgtt": "banget", "banged": "banget",
    "gk": "tidak", "ga": "tidak", "gak": "tidak", "nggak": "tidak", "ngga": "tidak",
    "enggak": "tidak", "tdk": "tidak", "tak": "tidak", "kaga": "tidak", "kagak": "tidak",
    "gabisa": "tidak bisa",
    "yg": "yang", "dgn": "dengan", "dg": "dengan", "utk": "untuk", "untk": "untuk",
    "krn": "karena", "karna": "karena", "jd": "jadi", "sm": "sama", "sy": "saya",
    "aku": "saya", "gue": "saya", "gua": "saya", "gwa": "saya",
    "udh": "sudah", "udah": "sudah", "sdh": "sudah", "blm": "belum", "lg": "lagi",
    "bs": "bisa", "jg": "juga", "tp": "tapi", "tapii": "tapi", "dr": "dari",
    "kyk": "seperti", "kayak": "seperti", "kek": "seperti", "emg": "memang",
    "hrg": "harga", "hrgnya": "harganya", "mantul": "mantap", "mantab": "mantap",
    "mantapp": "mantap", "wenak": "enak", "enaak": "enak", "sedap": "enak",
    "endul": "enak", "endwul": "enak", "enakk": "enak", "josss": "jos", "gokil": "mantap",
    "pwol": "banget", "pol": "banget", "poll": "banget", "pwoll": "banget",
    "tenan": "banget", "pooll": "banget", "bangetttt": "banget",
    "recomended": "rekomendasi", "recommended": "rekomendasi", "recommend": "rekomendasi",
    "rekomen": "rekomendasi", "rekomendasinya": "rekomendasi", "reco": "rekomendasi",
    "worth": "layak", "murmer": "murah", "murce": "murah", "terjangkau": "murah",
    "zonk": "kecewa", "nyesel": "kecewa", "menyesal": "kecewa", "mengecewakan": "kecewa",
    "lemot": "lama", "lelet": "lama", "lambat": "lama", "kzl": "kesal",
    "jelek": "buruk", "jlk": "buruk", "payah": "buruk", "parah": "buruk",
    "ancur": "buruk", "hancur": "buruk", "jutek": "kasar", "judes": "kasar",
    "jorok": "kotor", "basi": "busuk", "hambar": "tidak enak",
    "mhl": "mahal", "mahaal": "mahal",
    "pelayananny": "pelayanan", "pelayanannya": "pelayanan", "yummy": "enak",
    "delicious": "enak", "good": "bagus", "nice": "bagus", "bad": "buruk",
    "sampe": "sampai", "smpe": "sampai", "seger": "segar", "kalo": "kalau", "klo": "kalau",
    "mantep": "mantap", "josjis": "jos", "josjiss": "jos", "bgus": "bagus",
}

# --- 6. stopword: fungsi gramatikal saja; NEGASI SENGAJA TIDAK ADA -------------
NEGATION = {"tidak", "bukan", "kurang", "belum", "jangan", "tanpa", "nggak", "ga", "gak", "tak"}
_STOP = {
    "yang", "di", "ke", "dari", "dan", "atau", "ini", "itu", "nya", "pun", "lah", "kah",
    "dengan", "untuk", "pada", "dalam", "adalah", "ialah", "akan", "juga", "saja", "sih",
    "dong", "deh", "nih", "tuh", "kok", "lho", "loh", "kan", "ya", "yah", "si", "sang",
    "oleh", "para", "bagi", "kepada", "sebuah", "suatu", "tersebut", "saya", "kami",
    "kita", "anda", "mereka", "dia", "ia", "mas", "mbak", "kak", "kakak", "bang", "sama",
    "lagi", "masih", "sudah", "telah", "sedang", "ada", "se", "buat", "karena", "jadi",
    "banget", "sekali",
}
# Nama usaha & nama produk utama dibuang: seluruh ulasan MasBay berlabel positif, sehingga token
# "bay"/"masbay"/"soto" akan dipelajari sebagai "penanda positif" (korelasi palsu) dan menyesatkan
# ulasan negatif pendek seperti "soto jelek".
_BRAND = {"bay", "masbay", "masbray", "bray", "soto"}
STOPWORDS = (_STOP | _BRAND) - NEGATION

# Token yang dibuang karena merupakan placeholder tanda baca hasil scraping
_RE_HTML = re.compile(r"<[^>]+>")
_RE_URL = re.compile(r"https?://\S+|www\.\S+")
_RE_MENTION = re.compile(r"[@#]\w+")
_RE_NONALPHA = re.compile(r"[^a-z_\s]")
_RE_SPACE = re.compile(r"\s+")
_RE_REPEAT3 = re.compile(r"(.)\1{2,}")   # 3+ huruf sama beruntun -> 1
_RE_TRAIL2 = re.compile(r"([a-z])\1$")  # dua huruf sama di akhir kata -> 1
# Kata serapan yang sah berakhiran huruf ganda -> jangan dipangkas ("free" bukan "fre")
_KEEP_DOUBLE = {"free", "coffee", "cool", "mall", "grill", "all", "hall", "bill", "full", "pool", "wall"}
# Akhiran -nya menempel di ulasan Google Maps ("sotonya") tetapi sudah terpisah di korpus SmSA
# ("soto nya", lalu jadi stopword). Dilepas agar kosakata kedua sumber sejalan.
_NYA_ROOTS = ("punya", "hanya", "tanya")  # kata dasar yang memang berakhiran "nya"


def _map_emoji(text: str) -> str:
    out = []
    for ch in text:
        if ch in _EMOJI_POS:
            out.append(" emopos ")
        elif ch in _EMOJI_NEG:
            out.append(" emoneg ")
        else:
            out.append(ch)
    text = "".join(out)
    return _EMOJI_ANY.sub(" ", text)


def _strip_nya(tok: str) -> str:
    if len(tok) > 5 and tok.endswith("nya") and not tok.endswith(_NYA_ROOTS) and tok not in SLANG:
        return tok[:-3]
    return tok


def _norm_token(tok: str) -> str:
    tok = _RE_REPEAT3.sub(r"\1", tok)
    if tok in SLANG:
        return SLANG[tok]
    tok2 = tok if tok in _KEEP_DOUBLE else _RE_TRAIL2.sub(r"\1", tok)
    tok2 = _strip_nya(tok2)
    return SLANG.get(tok2, tok2)


def preprocess(text: object) -> str:
    """Bersihkan satu teks ulasan. Mengembalikan string kosong untuk input kosong."""
    if text is None:
        return ""
    s = str(text)
    s = _RE_HTML.sub(" ", s)
    s = _RE_URL.sub(" ", s)
    s = _RE_MENTION.sub(" ", s)
    s = _map_emoji(s)
    s = s.lower()
    s = _RE_NONALPHA.sub(" ", s)
    tokens = []
    for raw in _RE_SPACE.split(s.strip()):
        if not raw:
            continue
        for tok in _norm_token(raw).split():  # slang bisa memuat >1 kata
            if tok and tok not in STOPWORDS and len(tok) > 1:
                tokens.append(tok)
    return " ".join(tokens)


def clean_series(texts) -> list[str]:
    """Dipakai FunctionTransformer di pipeline. HARUS berada di modul ini (bukan __main__) agar
    model hasil joblib bisa dimuat oleh layanan FastAPI."""
    return [preprocess(t) for t in texts]
