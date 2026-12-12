"""Tests for the generated vn_classifier package. Run with: pytest"""
import json
import math
import subprocess
import sys
import unicodedata
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT))

from vn_classifier import NaiveBayesModel, core  # noqa: E402

MODEL = ROOT / "web" / "assets" / "model" / "model.json"
FIXTURES = ROOT / "tests" / "fixtures" / "parity_cases.json"


@pytest.fixture(scope="module")
def model():
    return NaiveBayesModel.load(MODEL)


def test_tokenize_splits_chunks_on_punctuation_and_digits():
    assert core.tokenize("Máy chiếu ở phòng 302 bị hỏng!") == [["máy", "chiếu", "ở", "phòng"], ["bị", "hỏng"]]


def test_tokenize_handles_name_placeholders_and_nfd():
    assert core.tokenize("Thầy wzjwz27 dạy hay") == [["thầy", "wzjwz"], ["dạy", "hay"]]
    nfd = unicodedata.normalize("NFD", "Giảng viên")
    assert core.tokenize(nfd) == [["giảng", "viên"]]


def test_segment_merges_known_phrases_in_layers():
    layers = [["thí nghiệm", "thiết bị"], ["phòng thí_nghiệm"]]
    assert core.segment([["phòng", "thí", "nghiệm", "thiết", "bị"]], layers) == [["phòng_thí_nghiệm", "thiết_bị"]]


def test_fit_matches_closed_form():
    m = core.fit_naive_bayes([["a", "a", "b"], ["c"]], [0, 1], 2, alpha=1.0, fit_prior=True)
    assert m["vocab"] == ["a", "b", "c"]
    assert math.isclose(m["log_likelihood"][0][0], math.log(3 / 6))  # (2+1)/(3+3)
    assert math.isclose(m["log_prior"][1], math.log(0.5))


def test_fit_matches_scikit_learn():
    sklearn = pytest.importorskip("sklearn")  # noqa: F841
    from sklearn.feature_extraction.text import CountVectorizer
    from sklearn.naive_bayes import MultinomialNB

    docs = [["máy", "hỏng"], ["thầy", "dạy", "hay"], ["phòng", "máy", "nóng"], ["thầy", "nhiệt_tình"]]
    y = [1, 0, 1, 0]
    ours = core.fit_naive_bayes(docs, y, 2, alpha=0.3, fit_prior=True)
    vec = CountVectorizer(analyzer=lambda x: x, vocabulary=ours["vocab"])
    sk = MultinomialNB(alpha=0.3).fit(vec.transform(docs), y)
    for c in range(2):
        for j in range(len(ours["vocab"])):
            assert math.isclose(ours["log_likelihood"][c][j], sk.feature_log_prob_[c][j], rel_tol=1e-12)


def test_model_reproduces_parity_fixtures(model):
    cases = json.loads(FIXTURES.read_text(encoding="utf-8"))["cases"]
    for case in cases:
        pre = model.preprocess(case["text"])
        assert pre["features"] == case["features"]
        assert all(abs(a - b) < 1e-12 for a, b in zip(model.predict_proba(case["text"]), case["proba"]))


@pytest.mark.parametrize("text,label", [
    ("Phòng máy quá nóng, máy chiếu thường xuyên bị hỏng.", "facility"),
    ("Thầy giảng bài rất nhiệt tình và dễ hiểu.", "lecturer"),
    ("Chương trình học nên có thêm nhiều môn thực hành.", "training_program"),
])
def test_predict_obvious_examples(model, text, label):
    result = model.predict(text)
    assert result["label"] == label
    assert math.isclose(sum(r["probability"] for r in result["ranking"]), 1.0, rel_tol=1e-9)
    assert result["evidence"] and all(e["contribution"] > 0 for e in result["evidence"])


def test_empty_text_falls_back_to_prior(model):
    probs = model.predict_proba("")
    assert math.isclose(sum(probs), 1.0)


def test_cli_json_output():
    out = subprocess.run([sys.executable, "-m", "vn_classifier", "--json", "Wi-Fi trong thư viện rất yếu"],
                         cwd=ROOT, capture_output=True, text=True, check=True).stdout
    assert json.loads(out)["label"] in {"lecturer", "training_program", "facility", "others"}
