# Model card

**VN-Classifier v1.0.0**: a Multinomial Naive Bayes model that routes Vietnamese text to one of four university
departments.

| | |
|---|---|
| Task | 4-class topic classification of Vietnamese text → responsible department |
| Algorithm | Multinomial Naive Bayes, Lidstone smoothing α = 0.2, uniform class prior, temperature T = 3.95 |
| Features | words after statistical segmentation (618 learned compound words) plus pairs of neighbouring words: 36,335 features |
| Training data | UIT-VSFC train + validation (13,009 sentences); settings chosen on validation only |
| Test data | UIT-VSFC test (3,166 sentences), never used for training or for choosing settings |
| Training time | 0.5 s on a CPU (whole notebook ~50 s) |
| File | [`web/assets/model/model.json`](../web/assets/model/model.json), format `vn-classifier/multinomial-nb@1` |

## Intended use

Suggesting a department for student feedback and short administrative requests at a Vietnamese university, **with a
person making the final routing decision**. Not intended for routing without review, for sentiment analysis, or for
text that is not Vietnamese.

## Labels

| UIT-VSFC topic | Department | Share of training data |
|---|---|---:|
| lecturer | Personnel & Faculty Affairs (TCCB) | 71.5 % |
| training_program | Academic Affairs (ĐT) | 19.3 % |
| facility | Facilities & Asset Management (QT) | 4.3 % |
| others | Student Affairs (CTSV) | 4.9 % |

The mapping from topics to departments is our design choice; the dataset labels topics, not real office duties.

## Results on the test set

| Department | Precision | Recall | F1 | Sentences |
|---|---:|---:|---:|---:|
| Personnel & Faculty Affairs | 0.924 | 0.879 | 0.901 | 2,290 |
| Academic Affairs | 0.620 | 0.745 | 0.677 | 572 |
| Facilities & Asset Management | 0.833 | 0.931 | 0.879 | 145 |
| Student Affairs | 0.432 | 0.377 | 0.403 | 159 |
| **Macro average** | **0.702** | **0.733** | **0.715** | 3,166 |

Accuracy 0.832 · weighted F1 0.834 · 5-fold CV macro-F1 0.711 ± 0.008 · calibration error (ECE) 0.043, down from
0.116 before temperature scaling.

<p align="center"><img src="figures/test_evaluation.png" alt="Confusion matrix and per-class results" width="90%"></p>

### Compared with other models

Same features, same data, same test split:

| Model | Accuracy | Macro-F1 | Training time |
|---|---:|---:|---:|
| Majority class | 0.723 | 0.210 | – |
| Bernoulli Naive Bayes | 0.813 | 0.641 | < 0.01 s |
| Complement Naive Bayes | 0.848 | 0.705 | < 0.01 s |
| **Multinomial Naive Bayes (deployed)** | **0.832** | **0.715** | 0.49 s |
| Logistic regression (TF-IDF) | 0.817 | 0.728 | 7.7 s |
| Linear SVM (TF-IDF) | 0.857 | 0.746 | 0.16 s |

The linear SVM is about 3 macro-F1 points better, but Multinomial Naive Bayes is the one model whose decision splits
exactly into per-word contributions. That is what the "Why this department?" panel shows, and it keeps the model
small enough to run in a browser.

## Limitations

- **Student Affairs is the weak class.** It is the dataset's catch-all `others` topic, with under 5 % of the data;
  its recall is 0.38.
- **Short sentences only in training.** Long formal documents are classified from their vocabulary, and their
  confidence is usually overstated, because calibration was fitted on short sentences.
- **Unknown words are ignored.** The Results page shows how many words of a document the model has never seen.
- **Anonymised names.** Lecturer names in the data are replaced by codes, which the model reads as a single token.

## Ethical considerations

Feedback about lecturers is sensitive. The system only suggests a route, does not identify who wrote a document, and
in this demo keeps every document in the reviewer's own browser. A real deployment must follow the university's
data-protection rules and keep a person in charge of every routing decision.
