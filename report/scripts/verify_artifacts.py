"""Read-only audit of the report's data sources. Run from IS_system."""
import csv
import hashlib
import json
from collections import Counter
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / 'report' / 'evidence'
metrics = json.loads((ROOT / 'web/assets/model/metrics.json').read_text())
model = json.loads((ROOT / 'web/assets/model/model.json').read_text())
data = json.loads((ROOT / 'web/assets/data/vsfc.json').read_text())
splits = {}
for name in ('train', 'validation', 'test'):
    rows = data[name]
    counts = [rows['label'].count(c) for c in range(4)]
    assert counts == metrics['dataset']['splits'][name]['per_class']
    splits[name] = {'rows': len(rows['text']), 'class_counts': counts,
                    'repeated_rows_by_exact_text': len(rows['text']) - len(set(rows['text']))}
overlaps = {}
for a, b in (('train', 'validation'), ('train', 'test'), ('validation', 'test')):
    overlaps[a + '_vs_' + b] = {
        'distinct_exact_texts': len(set(data[a]['text']) & set(data[b]['text'])),
        'rows_in_second_with_text_in_first': sum(t in set(data[a]['text']) for t in data[b]['text'])}
cm = metrics['test']['confusion_matrix']
assert sum(map(sum, cm)) == 3166
assert sum(cm[i][i] for i in range(4)) == 2633
assert len(model['vocab']) == 36335
assert sum(map(len, model['phrases'])) == 618
files = ['web/assets/model/model.json', 'web/assets/model/metrics.json',
         'web/assets/data/vsfc.json', 'notebooks/train_naive_bayes.ipynb',
         'data/raw/train.parquet', 'data/raw/validation.parquet', 'data/raw/test.parquet']
hashes = {p: hashlib.sha256((ROOT / p).read_bytes()).hexdigest() for p in files}
report = {'splits': splits, 'exact_text_overlap': overlaps, 'confusion_matrix': cm,
          'correct': 2633, 'errors': 533, 'vocabulary': len(model['vocab']),
          'sha256': hashes, 'note': 'Exact text overlap is audited without altering the official splits. Stored metrics are preserved.'}
(OUT / 'artifact-audit.json').write_text(json.dumps(report, indent=2))
print(json.dumps(report, indent=2))
