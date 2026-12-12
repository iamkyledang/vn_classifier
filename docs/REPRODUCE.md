# Reproduction guide

This guide rebuilds everything in the repository from the raw dataset: the model, the Python package, the website's
data, the figures and the tests, and then deploys the website. It was tested on Ubuntu with Python 3.13 and
Node.js 22. Training needs only a CPU: about 50 seconds for the whole notebook.

## Requirements

| Tool | Version | Used for |
|---|---|---|
| Python | 3.11 or newer (tested 3.13) | the notebook, the `vn_classifier` package and its tests |
| Node.js | 20 or newer (tested 22, see `.nvmrc`) | JavaScript tests, lint, browser tests |
| Internet | for installing only | the dataset and every browser library are already in the repository |

Just want to run the website? Python alone is enough: see [step 5](#5-run-the-website).

## 1. Install

```bash
git clone https://github.com/iamkyledang/vn_classifier.git
cd vn_classifier
make setup
```

`make setup` creates `.venv`, installs `requirements.txt`, registers the **Python (vn-classifier)** Jupyter kernel,
runs `npm ci` and installs the Playwright browser. Without `make` (for example on Windows), run the commands listed
under `setup:` in the [`Makefile`](../Makefile), using `.venv\Scripts\` instead of `.venv/bin/`.

## 2. Dataset

UIT-VSFC is included in [`data/`](../data/README.md): `raw/*.parquet` for training and `csv/*.csv` to browse. To
check the files, or download any that are missing:

```bash
make data            # add --force to the script to download everything again
```

## 3. Train

```bash
make train
```

This runs [`notebooks/train_naive_bayes.ipynb`](../notebooks/train_naive_bayes.ipynb) from top to bottom. You can
also open it in Jupyter or VS Code, pick the **Python (vn-classifier)** kernel and choose *Run All*. The notebook:

1. writes the `vn_classifier/` package;
2. loads the three splits from `data/raw/`;
3. learns the compound-word table, scores 320 configurations on the validation split and fits the temperature;
4. retrains on train + validation, evaluates on the test split, runs 5-fold cross-validation, baselines and error
   analysis;
5. writes `web/assets/model/model.json`, `metrics.json`, the website's data files, the parity fixtures and the charts
   in `docs/figures/`.

The pipeline is deterministic, so a re-run gives these numbers exactly:

| Quantity | Value |
|---|---|
| Selected settings | α = 0.2, uniform prior, words + word pairs, stop words kept, compound threshold τ = 0.6 |
| Validation macro-F1 | 0.7119 |
| Temperature | 3.9465 |
| Vocabulary | 36,335 features, 618 compound words |
| Test accuracy | 0.8316 (2,633 of 3,166) |
| Test macro-F1 | 0.7149 |
| Calibration error (ECE) | 0.1164 → 0.0433 |
| 5-fold CV macro-F1 | 0.7105 ± 0.0075 |

## 4. Test

```bash
make test      # Python (11) + JavaScript parity (6) + browser end-to-end (11)
make lint      # ESLint + Prettier
```

The parity tests prove the website uses the same model as the notebook: identical tokens on 312 sentences,
probabilities equal to within 1e-9, browser re-training reproduces `model.json`, and the browser's confusion matrix
matches `metrics.json`.

## 5. Run the website

```bash
make serve     # = python3 -m http.server 5500 --directory web  →  http://127.0.0.1:5500
```

Or, in VS Code, install the **Live Server** extension, open the repository folder and click **Go Live** (the
project's settings point it at `web/`).

The command-line tool uses the same model:

```bash
.venv/bin/python -m vn_classifier "Wi-Fi trong thư viện rất yếu"
```

## 6. Deploy to GitHub Pages

1. Push the repository to GitHub on the `main` branch.
2. In the repository, open **Settings → Pages** and set **Source** to **GitHub Actions** (once).
3. Every push that changes `web/` runs the *Deploy to GitHub Pages* workflow. The site is published at
   <https://iamkyledang.github.io/vn_classifier/>.

If a deployment fails with *No artifacts named "github-pages"*, open the run and click **Re-run failed jobs**. GitHub
sometimes lists the uploaded site a moment late; only the deploy step runs again.

## 7. Regenerate other files

| Command | Rebuilds |
|---|---|
| `make figures` | `docs/figures/architecture.png` and `pipeline.png` from their sources in `docs/figures/design/` |
| `make samples` | the demo upload files in `samples/` |
| `make screenshots` | `docs/screenshots/` (start `make serve` in another terminal first) |
| `make vendor` | the browser libraries in `web/vendor/` (only to change a version; `npm run vendor:check` verifies them) |

## Troubleshooting

| Problem | Fix |
|---|---|
| "Could not load data" | Open the site through a server (`make serve` or Live Server), not by double-clicking the file. |
| `Address already in use` from `make serve` | Another server uses port 5500: open <http://127.0.0.1:5500> directly or use another port. |
| PDF, DOCX or image upload fails | Run `npm run vendor:check`; if a file is reported, run `make vendor`. |
| Sign-in returns to the login page | The browser blocks site storage (for example in a private window); allow it for the site. |
| Need a clean demo | Administrator → **System** → **Reset demo data**, or clear the site's storage. |
| Jupyter cannot find the kernel | `.venv/bin/python -m ipykernel install --user --name vn-classifier` |
