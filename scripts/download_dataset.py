"""Download UIT-VSFC into data/raw/ (if missing), verify it and write CSV copies to data/csv/.

Usage:  .venv/bin/python scripts/download_dataset.py [--force]

The parquet files are the exact files the training notebook reads; the CSV copies (UTF-8 with BOM, so Excel shows
Vietnamese correctly) add the topic and department names for people who want to browse the data.
"""

import argparse
import hashlib
import shutil
import sys
from pathlib import Path

import pandas as pd

ROOT = Path(__file__).resolve().parents[1]
RAW = ROOT / "data" / "raw"
CSV = ROOT / "data" / "csv"
HF_REPO = "uitnlp/vietnamese_students_feedback"
REVISION = "refs/convert/parquet"
SHA256 = {
    "train": "7545fbab6bcebf2ee8bc529d455edb6ce626f71354c24e0422e9f2832806311a",
    "validation": "68b0a7c97ced26c8c971e0a996719a345e7897870e8d3ea0d319cdce16b90514",
    "test": "74a223204066690a2d6b6c3dac85178e8acc43b0a7f2b11e25e52d5837911e78",
}
TOPICS = ["lecturer", "training_program", "facility", "others"]
DEPARTMENTS = ["TCCB", "ĐT", "QT", "CTSV"]
SENTIMENTS = ["negative", "neutral", "positive"]


def sha256(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def download(split):
    from huggingface_hub import hf_hub_download

    src = hf_hub_download(HF_REPO, f"default/{split}/0000.parquet", repo_type="dataset", revision=REVISION)
    shutil.copy(src, RAW / f"{split}.parquet")


def main():
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--force", action="store_true", help="download again even if the files exist")
    args = parser.parse_args()
    RAW.mkdir(parents=True, exist_ok=True)
    CSV.mkdir(parents=True, exist_ok=True)

    ok = True
    for split, expected in SHA256.items():
        path = RAW / f"{split}.parquet"
        if args.force or not path.exists():
            print(f"downloading {split} …")
            download(split)
        digest = sha256(path)
        status = "ok" if digest == expected else "CHECKSUM DIFFERS"
        ok &= digest == expected
        df = pd.read_parquet(path)
        df.insert(0, "id", range(len(df)))
        df["topic_name"] = df["topic"].map(dict(enumerate(TOPICS)))
        df["department"] = df["topic"].map(dict(enumerate(DEPARTMENTS)))
        df["sentiment_name"] = df["sentiment"].map(dict(enumerate(SENTIMENTS)))
        df.to_csv(CSV / f"{split}.csv", index=False, encoding="utf-8-sig", lineterminator="\n")
        print(f"{split:10s} {len(df):6d} rows  sha256 {status}  → data/csv/{split}.csv")

    if not ok:
        print("Warning: the upstream files changed; results may differ from docs/REPRODUCE.md.", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
