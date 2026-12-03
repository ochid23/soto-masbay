from ml.preprocess import preprocess


def test_negation_is_kept():
    assert "tidak" in preprocess("Rasanya tidak enak").split()
    assert "kurang" in preprocess("kuah kurang asin").split()


def test_slang_and_repeats():
    assert preprocess("Endwullllll!!") == "enak"
    assert preprocess("murahh bgt") == "murah banget"
    assert preprocess("gk enak") == "tidak enak"


def test_html_url_emoji_and_empty():
    assert "br" not in preprocess("enak<br>banget https://x.co").split()
    assert "emopos" in preprocess("mantap 👍").split()
    assert preprocess("") == "" and preprocess(None) == ""


def test_nya_suffix_is_detached_but_roots_kept():
    assert preprocess("kuahnya enak") == "kuah enak"
    assert preprocess("enaknya") == "enak"
    assert "punya" in preprocess("mereka punya cabang").split()
    assert "tanya" in preprocess("mau tanya jam buka").split()


def test_loanword_double_letters_and_brand_token():
    assert "free" in preprocess("free refill koya").split()
    toks = preprocess("soto mas bay enak").split()
    assert "bay" not in toks and "soto" not in toks  # nama usaha & produk utama bukan sinyal sentimen
    assert preprocess("pelayanan jelek") == "pelayanan buruk"


def test_ambiguous_emoji_is_dropped_not_negative():
    assert "emoneg" not in preprocess("enak banget😭😫").split()
    assert "emoneg" in preprocess("kecewa 😡").split()
