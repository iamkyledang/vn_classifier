# User manual

VN-Classifier suggests which university department should handle a Vietnamese document, shows the words behind that
suggestion, and lets people correct it.

**Getting started:** open <https://iamkyledang.github.io/vn_classifier/> (or your local copy) and sign in with one of
the [demo accounts](../README.md#demo-accounts). Each role lands on its own page; the sections below follow the roles.

> Everything you create (uploads, feedback, users, trained models) is saved **in your browser only**.
> To start over: sign in as Administrator → **System** → **Reset demo data**.

## Department Head

Accounts: `head.facilities@`, `head.academic@`, `head.personnel@`, `head.student@hcmut.edu.vn` · password `Head@2026`

### Dashboard: the review queue

<img src="screenshots/02-dashboard.png" alt="Dashboard" width="100%">

- Every document with its **suggested department** and **confidence**. An orange bar means confidence below 50 %.
- Filter by status (*Pending*, *Reviewed*, *All*), by department (*My department* or any other) or search the text.
- Click a document to open its results.

### Upload a document

1. Drag a file onto the drop zone or click **Choose file**. Accepted: PDF with a text layer, DOCX, TXT and images
   (PNG or JPG, read by OCR), up to 15 MB. Or click **Paste text instead**.
2. Check the extracted title and text; you can edit both.
3. Click **Classify document**. The results open straight away.

Sample files to try are in [`samples/`](../samples).

### Read the results

<img src="screenshots/04-results.png" alt="Results" width="100%">

| Panel | What it shows |
|---|---|
| Document preview | the text, with the words that support the suggestion in **bold blue**; *Newer / Older* to browse |
| Prediction | the probability of each of the 4 departments (they add up to 100 %) |
| Why this department? | the strongest words and how much each one pushed towards the suggestion |
| Text preprocessing | the compound words found, every token, and which words the model has never seen |

Next to each department, **Review** lets you mark that suggestion *Correct*, *Related* or *Incorrect*, with a note.

### Send routing feedback

1. Click **Routing feedback** and choose the **primary department**. The form tells you whether you agree with the
   model.
2. Switch on any **related departments** that should also be informed.
3. Add a note if needed and click **Submit feedback**. The document moves to *Reviewed*, and your decision becomes a
   labelled example that a Data Scientist can use for re-training.

*Try it:* upload `samples/04_de_nghi_ho_tro_sinh_vien.txt`. The model suggests *Academic Affairs*, but the request
belongs to *Student Affairs*. Correct it in the feedback form.

## Data Scientist

Account: `data.scientist@hcmut.edu.vn` · password `Data@2026`

### Model workspace

<img src="screenshots/06-workspace.png" alt="Model workspace" width="100%">

- When the page opens, it re-tests the active model on the 3,166 test sentences in your browser. A green badge
  confirms the numbers match the training notebook.
- **Summary cards:** accuracy, macro-F1, test size and number of errors.
- **Performance by department:** precision, recall, F1 and support.
- **Confusion matrix:** rows are the true departments, columns the predictions. Click a cell to read example
  sentences and the words that caused the mistake.

### Train a new version

1. Choose the settings: smoothing α, class prior, features, minimum document frequency, stop-word removal,
   calibration, and whether to include reviewer feedback.
2. Click **Train model**. Training runs in the background (2–5 seconds) and ends with the new version's test results and
   the change compared with the active version.
3. In **Version history**, **activate** the version you want. New uploads then use it. You can delete versions
   trained in the browser.

**Export report** downloads a Markdown summary of the active model.

## Board of Directors

Account: `board@hcmut.edu.vn` · password `Board@2026`

<img src="screenshots/08-executive.png" alt="Executive report" width="100%">

- **Key figures:** documents received, reviews pending, how often reviewers agree with the model, average confidence
  and the model's test accuracy.
- **Charts:** documents per department, review outcomes, submissions per day and the confidence distribution.
- **Department table** with the same figures per department.
- **Period** filter, **Download CSV** (all documents) and **Print / Save PDF**.

## Administrator

Account: `admin@hcmut.edu.vn` · password `Admin@2026`

| Tab | What you can do |
|---|---|
| Users | add users (role, department, first password), edit them, reset passwords, disable, enable or delete them. You cannot disable or delete your own account. |
| Documents | search all documents, change the final routing or title, re-classify with the active model, delete |
| Audit log | sign-ins, uploads, reviews, feedback, training and admin actions (latest 500) |
| System | the active model, storage used and **Reset demo data** |

Administrators can also upload documents and open the executive report.

## Who can open what

| Page | Department Head | Data Scientist | Board | Admin |
|---|:---:|:---:|:---:|:---:|
| Dashboard | ✔ | ✔ read only | ✔ read only | ✔ |
| Upload document | ✔ | | | ✔ |
| Results | ✔ and review | ✔ | ✔ | ✔ and re-classify |
| Feedback | ✔ | | | |
| Executive report | | | ✔ | ✔ |
| Model workspace | | ✔ | | |
| Administration | | | | ✔ |

Opening a page your role cannot use takes you back to your own home page with a notice.
