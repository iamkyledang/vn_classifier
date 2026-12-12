# System design

VN-Classifier has two parts that share one model file:

- an **offline training pipeline** in Python (a Jupyter notebook), run once on a laptop;
- a **static web application** that downloads the model and runs it in each user's browser.

There is no application server. GitHub Pages only hosts files, so classification, explanations, feedback and even
re-training happen on the user's device.

<p align="center"><img src="figures/architecture.png" alt="System architecture" width="100%"></p>

## 1. Stakeholders

| Stakeholder | Uses VN-Classifier to | Benefit |
|---|---|---|
| Department Heads | review incoming documents and confirm or correct the suggested department | less manual sorting; every suggestion comes with its evidence words |
| Data Scientists | train, evaluate, compare and activate model versions | a reproducible pipeline and labelled feedback without a separate labelling tool |
| Board of Directors | follow document volumes, the review backlog and model quality | one executive page with CSV and PDF export |
| Administrators | manage accounts and documents, read the audit log | access control and traceability |
| Students and staff | send feedback and requests | faster routing to the office that can act on them |

## 2. Components

| Component | Location | Responsibility |
|---|---|---|
| Training notebook | `notebooks/train_naive_bayes.ipynb` | data analysis, training, model selection, evaluation, export of every artefact |
| Python package | `vn_classifier/` (written by the notebook) | the reference implementation and a command-line tool |
| Model files | `web/assets/model/` | `model.json` (the model) and `metrics.json` (its test results) |
| Role-based pages | `web/*.html`, `web/js/pages/` | one page controller per screen, guarded by role |
| Services | `web/js/lib/` | sign-in, documents, model registry, file reading, storage, audit log |
| Model core | `web/js/core/` | preprocessing, Naive Bayes and metrics; a line-by-line port of the Python package |
| Re-training worker | `web/js/workers/train-worker.js` | trains and evaluates new versions without freezing the page |
| Libraries | `web/vendor/` | pdf.js, mammoth.js, tesseract.js, Chart.js and the Inter font, all self-hosted |

## 3. How a document is classified

| Step | What happens | Example |
|---|---|---|
| Read the file | pdf.js (PDF), mammoth (DOCX), tesseract OCR in Vietnamese and English (images), or plain text | — |
| Normalise | Unicode NFC and lower case | `Máy Chiếu` → `máy chiếu` |
| Tokenise | runs of letters; punctuation and digits end a phrase | `phòng 302 bị hỏng!` → `phòng` · `bị hỏng` |
| Segment words | join learned compound words (NPMI collocations, 2 passes) | `phòng thí nghiệm` → `phòng_thí_nghiệm` |
| Build features | word counts plus pairs of neighbouring words | `máy_chiếu`, `phòng máy` |
| Score | log P(department) + Σ count × log P(word \| department), then a softmax with temperature T | probabilities for the 4 departments |
| Explain | each word's contribution versus the runner-up department | `máy_chiếu +5.86` |

The browser gives exactly the same tokens and probabilities as Python; the parity tests check this on 312 sentences.

## 4. Training and deployment pipeline

<p align="center"><img src="figures/pipeline.png" alt="Training and deployment pipeline" width="100%"></p>

1. **Prepare data.** The notebook reads the UIT-VSFC splits from `data/raw/`.
2. **Train and select.** It scores 320 configurations on the validation split and fits the temperature.
3. **Evaluate and export.** It retrains on train + validation, evaluates once on the test split and writes
   `model.json`, `metrics.json`, the figures and the parity fixtures.
4. **Test.** A push to `main` runs the Python, parity, lint and browser tests on GitHub Actions.
5. **Deploy.** GitHub Pages publishes the `web/` folder.
6. **Classify and explain.** Each browser downloads `model.json` and classifies documents locally.
7. **Review.** A Department Head confirms or corrects the routing; the decision is stored as a labelled example.
8. **Re-train.** A Data Scientist trains a new version in a Web Worker with that feedback, compares it with the active
   version and activates it. To share a browser-trained version with every user, reproduce its configuration in the
   notebook and push the new `model.json`.

## 5. Data model

### `model.json`

```jsonc
{
  "format": "vn-classifier/multinomial-nb@1",
  "version": "1.0.0",
  "labels": [{ "key": "lecturer", "code": "TCCB", "name_en": "Personnel & Faculty Affairs", … }, …],
  "config": { "alpha": 0.2, "fit_prior": false, "ngram": 2, "use_stopwords": false, "temperature": 3.9465, … },
  "phrases": [["thiết bị", …], ["phòng thí_nghiệm", …]],  // word-segmentation passes
  "stopwords": ["và", …],
  "vocab": ["…36,335 features…"],
  "log_prior": [-1.386294, …],                            // one value per department
  "log_likelihood": [[…], …]                              // departments × vocabulary
}
```

### Browser storage

| Key (prefix `vnc:v1:`) | Content |
|---|---|
| `users` | name, email, role, department, salted password hash, active flag |
| `session` | the signed-in user |
| `docs` | text, source file, prediction (department, confidence, ranking, evidence), reviews, final routing |
| `models` | the active version and the history of browser-trained versions |
| `audit` | the latest 500 actions (sign-ins, uploads, reviews, training, admin changes) |
| IndexedDB `vn-classifier/models` | the full `model.json` of each browser-trained version |

## 6. Roles and security

`web/js/config.js` lists, for each page, the roles allowed to open it. Every page checks the signed-in role before it
renders and sends anyone else to their own home page. Passwords are stored as salted SHA-256 hashes.

This is an academic demo: code in a browser can be changed by its user, so these checks protect the workflow, not the
data. A production system would move sign-in, documents, the model registry and the audit log to a server (for
example a REST API with a database and the university's single sign-on). `model.json` and the model core would stay
the same.

## 7. Design decisions

| Decision | Reason |
|---|---|
| Static site, model in the browser | free hosting on GitHub Pages, no server to run, documents never leave the user's device |
| Multinomial Naive Bayes | trains in under a second and explains each prediction exactly, word by word |
| Statistical word segmentation | identical in Python and JavaScript, with no external tokenizer; the phrase table ships in `model.json` |
| The notebook writes the Python package | one implementation for training and inference, so the two cannot drift apart |
| JavaScript port checked by fixtures | CI fails if the browser and the notebook ever disagree |
| Training in a Web Worker | retraining on 13,000 sentences takes a few seconds without freezing the page |
| No build step | the same files run under Live Server and on GitHub Pages |
| Self-hosted libraries | uploads, OCR and charts work offline and on networks that block CDNs |

## Editing the figures

The two figures are a Claude Design canvas stored as plain HTML in
[`figures/design/project/`](figures/design/project/): `Main.dc.html` (architecture) and `Pipeline.dc.html`
(pipeline). Open them in a browser to preview them, edit them in any text editor, then run `make figures` to
regenerate `architecture.png` and `pipeline.png`.
