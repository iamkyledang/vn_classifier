<div align="center">

<img src="docs/assets/banner.svg" alt="VN-Classifier" width="760">

# VN-Classifier: Naive Bayes in Vietnamese Document Classification

<p>
<b>Dang Mau Anh Quan</b> &nbsp;
<b>Nguyen Minh Huan</b>
<br>
Instructor: <b>Assoc. Prof. Quan Thanh Tho</b>
</p>

Ho Chi Minh City University of Technology (HCMUT), VNU-HCM · CO5119 Intelligent Systems · 2026

<p>
<a href="https://iamkyledang.github.io/vn_classifier/"><img src="https://img.shields.io/badge/Live_Demo-GitHub_Pages-1f5fae?style=for-the-badge&logo=githubpages&logoColor=white" alt="Live demo"></a>
<a href="https://www.youtube.com/watch?v=OTrIzPS2stg"><img src="https://img.shields.io/badge/Video-YouTube_Demo-ff0000?style=for-the-badge&logo=youtube&logoColor=white" alt="Video demo"></a>
<a href="https://drive.google.com/drive/folders/1jFFbICTHhCPXlszZXKS-hPiuaITx_Ws4?usp=sharing"><img src="https://img.shields.io/badge/Shared_Drive-Dataset_·_Code_·_Manuals-0f9d58?style=for-the-badge&logo=googledrive&logoColor=white" alt="Shared drive"></a>
<a href="https://www.figma.com/community/file/1700834761319991917"><img src="https://img.shields.io/badge/Design-Figma_Mockup-a259ff?style=for-the-badge&logo=figma&logoColor=white" alt="Figma mockup"></a>
</p>
<p>
<img src="https://img.shields.io/badge/Python-3.13-3776ab?style=for-the-badge&logo=python&logoColor=white" alt="Python 3.13">
<img src="https://img.shields.io/badge/scikit--learn-1.9-f7931e?style=for-the-badge&logo=scikitlearn&logoColor=white" alt="scikit-learn 1.9">
<img src="https://img.shields.io/badge/Jupyter-Notebook-f37626?style=for-the-badge&logo=jupyter&logoColor=white" alt="Jupyter">
<img src="https://img.shields.io/badge/JavaScript-ES2023-f7df1e?style=for-the-badge&logo=javascript&logoColor=black" alt="JavaScript ES2023">
<img src="https://img.shields.io/badge/Chart.js-4.4-ff6384?style=for-the-badge&logo=chartdotjs&logoColor=white" alt="Chart.js">
<img src="https://img.shields.io/badge/Playwright-E2E-2ead33?style=for-the-badge&logo=playwright&logoColor=white" alt="Playwright">
<a href="https://huggingface.co/datasets/uitnlp/vietnamese_students_feedback"><img src="https://img.shields.io/badge/%F0%9F%A4%97_Dataset-UIT--VSFC-ffd21e?style=for-the-badge" alt="UIT-VSFC"></a>
<a href="LICENSE"><img src="https://img.shields.io/badge/License-MIT-blue?style=for-the-badge" alt="MIT license"></a>
</p>

</div>

## Overview

VN-Classifier reads a Vietnamese document (feedback, complaint, request), **suggests which university department
should handle it and shows which words led to that suggestion**. A Department Head makes the final decision, and
their corrections can be used to re-train the model.

- **Model:** Multinomial Naive Bayes, trained on the UIT-VSFC dataset (16,175 student-feedback sentences).
- **Accuracy:** 83.2 % on 3,166 unseen test sentences (macro-F1 0.715). Training takes under a second on a CPU.
- **Runs in the browser:** no server needed, so the whole app is hosted free on GitHub Pages.

<table>
  <tr>
    <td width="50%"><img src="docs/screenshots/04-results.png" alt="Classification results"><br><sub><b>Results</b>: prediction and keyword evidence</sub></td>
    <td width="50%"><img src="docs/screenshots/06-workspace.png" alt="Model workspace"><br><sub><b>Model workspace</b>: metrics and training</sub></td>
  </tr>
</table>

## Architecture

<p align="center"><img src="docs/figures/architecture.png" alt="VN-Classifier system architecture" width="100%"></p>

The model is trained once in Python and exported to a single `model.json`. GitHub Pages hosts it with the website,
and each browser classifies, explains and even re-trains locally. Details, including the training and deployment
pipeline, are in [System design](docs/ARCHITECTURE.md).

## Quick start

**Try it online:** <https://iamkyledang.github.io/vn_classifier/>

**Run it locally** (needs only Python):

```bash
git clone https://github.com/iamkyledang/vn_classifier.git
cd vn_classifier
python3 -m http.server 5500 --directory web
# open http://127.0.0.1:5500
```

Or open the folder in VS Code and click **Go Live** (Live Server extension).

### Demo accounts

Each role sees a different interface.

| Role | Email | Password | Opens |
|---|---|---|---|
| Department Head (QT) | `head.facilities@hcmut.edu.vn` | `Head@2026` | Dashboard |
| Department Head (ĐT) | `head.academic@hcmut.edu.vn` | `Head@2026` | Dashboard |
| Department Head (TCCB) | `head.personnel@hcmut.edu.vn` | `Head@2026` | Dashboard |
| Department Head (CTSV) | `head.student@hcmut.edu.vn` | `Head@2026` | Dashboard |
| Data Scientist | `data.scientist@hcmut.edu.vn` | `Data@2026` | Model workspace |
| Board of Directors | `board@hcmut.edu.vn` | `Board@2026` | Executive report |
| Administrator | `admin@hcmut.edu.vn` | `Admin@2026` | Administration |

Sample files to upload (TXT, DOCX, PDF, scanned PNG) are in [`samples/`](samples).

## Re-train the model

```bash
make setup    # install Python and Node dependencies
make train    # run notebooks/train_naive_bayes.ipynb (~1 minute)
make test     # Python, parity and browser tests
```

## Results

| Model (same data and test split) | Accuracy | Macro-F1 |
|---|---:|---:|
| Majority class | 0.723 | 0.210 |
| Bernoulli NB | 0.813 | 0.641 |
| **Multinomial NB (ours, deployed)** | **0.832** | **0.715** |
| Linear SVM (TF-IDF) | 0.857 | 0.746 |

Naive Bayes is slightly behind a linear SVM, but it is the model that can explain each prediction word by word.
Per-department results and limitations are in the [model card](docs/MODEL_CARD.md).

## Documentation

| Document | Contents |
|---|---|
| [User manual](docs/USER_MANUAL.md) | how to use each role's screens |
| [System design](docs/ARCHITECTURE.md) | stakeholders, architecture, data model, security |
| [Reproduction guide](docs/REPRODUCE.md) | install, train, test and deploy step by step |
| [Model card](docs/MODEL_CARD.md) | metrics, intended use, limitations |
| [Dataset](data/README.md) | source, files, label mapping |

## Project structure

```text
├── notebooks/      training notebook (data → model → evaluation → export)
├── vn_classifier/  Python package and command-line tool (written by the notebook)
├── web/            the website deployed to GitHub Pages
├── data/           UIT-VSFC dataset and stop-word list
├── tests/          Python, JavaScript and browser tests
├── docs/           manuals, design, figures, screenshots
├── samples/        demo upload files
└── scripts/        helper scripts (dataset, libraries, screenshots)
```

## Team

| Member | Student ID | Phone / Zalo | Email |
|---|---|---|---|
| Dang Mau Anh Quan | 2352983 | 0912 981 398 | <!-- TODO email --> |
| Nguyen Minh Huan | 2680019 | 0988 605 063 | <!-- TODO email --> |

## Acknowledgements

Dataset: **UIT-VSFC**, University of Information Technology, VNU-HCM. Please cite it if you reuse this work:

```bibtex
@inproceedings{nguyen2018uitvsfc,
  title     = {UIT-VSFC: Vietnamese Students' Feedback Corpus for Sentiment Analysis},
  author    = {Nguyen, Kiet Van and Nguyen, Vu Duc and Nguyen, Phu X. V. and Truong, Tham T. H. and Nguyen, Ngan L.-T.},
  booktitle = {2018 10th International Conference on Knowledge and Systems Engineering (KSE)},
  pages     = {19--24},
  year      = {2018},
  publisher = {IEEE}
}
```

Code: [MIT License](LICENSE). The dataset keeps its original terms.
