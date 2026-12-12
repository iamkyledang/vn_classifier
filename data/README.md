# Dataset — UIT-VSFC (Vietnamese Students' Feedback Corpus)

The full dataset is included in this repository, so training works offline. `make data` re-downloads the files
only if one is missing, checks the SHA-256 checksums below and rebuilds the CSV copies.

| | |
|---|---|
| Source | [`uitnlp/vietnamese_students_feedback`](https://huggingface.co/datasets/uitnlp/vietnamese_students_feedback), branch `refs/convert/parquet` |
| Authors | Nguyen et al., KSE 2018 (University of Information Technology, VNU-HCM) |
| Content | 16,175 student-feedback sentences, word-segmented by spaces, lower-cased, lecturer names anonymised |
| Labels used | `topic` → responsible department (the `sentiment` label is kept but not used) |
| Terms | academic, non-commercial use; cite the paper (see the main README). Not covered by the MIT licence. |

## Files

| File | Rows | SHA-256 |
|---|---:|---|
| `raw/train.parquet` | 11,426 | `7545fbab6bcebf2ee8bc529d455edb6ce626f71354c24e0422e9f2832806311a` |
| `raw/validation.parquet` | 1,583 | `68b0a7c97ced26c8c971e0a996719a345e7897870e8d3ea0d319cdce16b90514` |
| `raw/test.parquet` | 3,166 | `74a223204066690a2d6b6c3dac85178e8acc43b0a7f2b11e25e52d5837911e78` |
| `csv/{train,validation,test}.csv` | same | readable copies (UTF-8 with BOM, opens correctly in Excel) |
| `stopwords_vi.txt` | 94 | curated Vietnamese stop words (compounds joined by `_`) |

The parquet files are what the notebook reads. The CSV copies add `id`, `topic_name`, `department` and
`sentiment_name` columns.

## Columns and label mapping

| Column | Values |
|---|---|
| `sentence` | the feedback text |
| `sentiment` | 0 negative · 1 neutral · 2 positive |
| `topic` | see below |

| `topic` | UIT-VSFC name | Department (our mapping) | Train | Validation | Test |
|---:|---|---|---:|---:|---:|
| 0 | lecturer | Personnel & Faculty Affairs (TCCB) | 8,166 | 1,151 | 2,290 |
| 1 | training_program | Academic Affairs (ĐT) | 2,201 | 267 | 572 |
| 2 | facility | Facilities & Asset Management (QT) | 497 | 70 | 145 |
| 3 | others | Student Affairs (CTSV) | 562 | 95 | 159 |

The official splits are used unchanged: hyper-parameters are chosen on *validation*, the final model is trained on
*train + validation*, and *test* is used only for the reported results.
