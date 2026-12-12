/** Executive report for the Board of Directors (FR-01 dashboard, FR-02 reports). */
import { APP, DEPARTMENTS } from '../config.js';
import { requireRole } from '../lib/auth.js';
import { audit } from '../lib/audit.js';
import { ensureSeeded } from '../lib/documents.js';
import { renderShell } from '../lib/layout.js';
import { getModelRegistry, loadMetrics } from '../lib/model-service.js';
import { $, download, esc, fmtDate, num, pct } from '../lib/ui.js';

const user = requireRole('executive');
const charts = [];
const COLORS = { blue: '#1f5fae', light: '#9cc0ea', orange: '#e07b39', green: '#23855a', grey: '#cbd5e1' };

if (user) {
  renderShell(user, 'executive');
  init();
}

async function init() {
  const [docs, metrics] = await Promise.all([ensureSeeded(), loadMetrics()]);
  const reg = getModelRegistry();
  const activeMeta = reg.custom.find((v) => v.version === reg.active);
  const modelF1 = activeMeta ? activeMeta.report.macro.f1 : metrics.test.macro.f1;
  const modelAcc = activeMeta ? activeMeta.report.accuracy : metrics.test.accuracy;

  $('#main').innerHTML = `
    <div class="page-head"><div>
      <h1>Executive report</h1>
      <p>Document routing activity and model health · generated ${fmtDate(new Date().toISOString())}</p>
    </div>
    <div class="row no-print">
      <label class="sr-only" for="period">Period</label>
      <select class="select select--inline" id="period">
        <option value="all">All time</option><option value="30">Last 30 days</option><option value="7">Last 7 days</option>
      </select>
      <button class="btn btn--ghost" id="csv">Download CSV</button>
      <button class="btn btn--primary" id="print">Print / Save PDF</button>
    </div></div>
    <div id="report"></div>`;

  const render = () => {
    const days = $('#period').value;
    const since = days === 'all' ? 0 : Date.now() - Number(days) * 864e5;
    const scoped = docs.filter((d) => new Date(d.submittedAt).getTime() >= since);
    renderReport(scoped, { modelF1, modelAcc, version: reg.active });
  };
  $('#period').addEventListener('change', render);
  $('#print').addEventListener('click', () => {
    audit('report.printed', { period: $('#period').value });
    window.print();
  });
  $('#csv').addEventListener('click', () => {
    const rows = [
      [
        'id',
        'title',
        'submitted_at',
        'submitted_by',
        'suggested',
        'confidence',
        'status',
        'final_department',
        'agreed',
        'model_version',
      ],
    ];
    docs.forEach((d) =>
      rows.push([
        d.id,
        d.title,
        d.submittedAt,
        d.submittedBy,
        d.prediction.label,
        d.prediction.confidence.toFixed(4),
        d.status,
        d.feedback?.primary ?? '',
        d.feedback ? String(d.feedback.agreed) : '',
        d.prediction.modelVersion,
      ]),
    );
    const csv = rows.map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(',')).join('\n');
    download(
      `vn-classifier-documents-${new Date().toISOString().slice(0, 10)}.csv`,
      `\ufeff${csv}`,
      'text/csv;charset=utf-8',
    );
    audit('report.csv_exported', { rows: docs.length });
  });
  render();
}

function renderReport(docs, model) {
  const reviewed = docs.filter((d) => d.status === 'reviewed');
  const agreed = reviewed.filter((d) => d.feedback?.agreed);
  const avgConf = docs.length ? docs.reduce((s, d) => s + d.prediction.confidence, 0) / docs.length : 0;
  const high = docs.filter((d) => d.prediction.confidence >= APP.autoRouteThreshold).length;
  const finalDept = (d) => d.feedback?.primary ?? d.prediction.label;

  const perDept = DEPARTMENTS.map((dep) => {
    const list = docs.filter((d) => finalDept(d) === dep.key);
    const rev = list.filter((d) => d.status === 'reviewed');
    return {
      dep,
      total: list.length,
      pending: list.length - rev.length,
      reviewed: rev.length,
      agreement: rev.length ? rev.filter((d) => d.feedback.agreed).length / rev.length : null,
      avgConf: list.length ? list.reduce((s, d) => s + d.prediction.confidence, 0) / list.length : 0,
    };
  });

  $('#report').innerHTML = `
    <div class="kpis">
      <div class="card kpi"><div class="kpi__label">Documents received</div><div class="kpi__value">${docs.length}</div><div class="kpi__hint">${high} high-confidence (≥ ${pct(APP.autoRouteThreshold)})</div></div>
      <div class="card kpi"><div class="kpi__label">Pending review</div><div class="kpi__value">${docs.length - reviewed.length}</div><div class="kpi__hint">${docs.length ? pct((docs.length - reviewed.length) / docs.length) : '0%'} of all documents</div></div>
      <div class="card kpi"><div class="kpi__label">Reviewer agreement</div><div class="kpi__value">${reviewed.length ? pct(agreed.length / reviewed.length) : '—'}</div><div class="kpi__hint">${agreed.length} of ${reviewed.length} suggestions confirmed</div></div>
      <div class="card kpi"><div class="kpi__label">Average confidence</div><div class="kpi__value">${pct(avgConf)}</div><div class="kpi__hint">Calibrated probabilities</div></div>
      <div class="card kpi"><div class="kpi__label">Model quality (test)</div><div class="kpi__value">${num(model.modelF1, 2)}</div><div class="kpi__hint">Macro-F1 · accuracy ${pct(model.modelAcc, 1)} · v${esc(model.version)}</div></div>
    </div>
    <div class="grid-2-even">
      <section class="card"><div class="card__head"><h3>Documents by responsible department</h3><span class="card__sub">Final routing (reviewer decision, else model suggestion)</span></div><div class="chart-box"><canvas id="c-dept" aria-label="Documents by department"></canvas></div></section>
      <section class="card"><div class="card__head"><h3>Review outcome</h3><span class="card__sub">Human-in-the-loop decisions</span></div><div class="chart-box"><canvas id="c-status" aria-label="Review outcome"></canvas></div></section>
      <section class="card"><div class="card__head"><h3>Submissions over time</h3><span class="card__sub">Documents per day</span></div><div class="chart-box"><canvas id="c-time" aria-label="Submissions over time"></canvas></div></section>
      <section class="card"><div class="card__head"><h3>Confidence distribution</h3><span class="card__sub">Low-confidence documents need closer review</span></div><div class="chart-box"><canvas id="c-conf" aria-label="Confidence distribution"></canvas></div></section>
    </div>
    <section class="card" style="margin-top:16px">
      <div class="card__head"><h3>Department summary</h3></div>
      <div class="table-wrap"><table class="table"><thead><tr><th>Department</th><th class="num">Documents</th><th class="num">Pending</th><th class="num">Reviewed</th><th class="num">Reviewer agreement</th><th class="num">Avg. confidence</th></tr></thead>
      <tbody>${perDept
        .map(
          (r) => `<tr><td><strong>${esc(r.dep.nameEn)}</strong> <span class="muted small">${esc(r.dep.code)}</span></td>
        <td class="num">${r.total}</td><td class="num">${r.pending}</td><td class="num">${r.reviewed}</td>
        <td class="num">${r.agreement === null ? '—' : pct(r.agreement)}</td><td class="num">${r.total ? pct(r.avgConf) : '—'}</td></tr>`,
        )
        .join('')}</tbody></table></div>
      <p class="muted small" style="margin:10px 0 0">Model suggestions support, but never replace, the routing decision made by Department Heads.</p>
    </section>`;

  drawCharts(docs, perDept, reviewed, agreed);
}

function drawCharts(docs, perDept, reviewed, agreed) {
  charts.splice(0).forEach((c) => c.destroy());
  const Chart = window.Chart;
  if (!Chart) {
    document.querySelectorAll('.chart-box').forEach((b) => {
      b.innerHTML =
        '<p class="muted small">Charts could not be drawn (Chart.js failed to load). The table below has the same data.</p>';
    });
    return;
  }
  Chart.defaults.font.family = getComputedStyle(document.body).fontFamily;
  Chart.defaults.color = '#64748b';
  const common = { responsive: true, maintainAspectRatio: false, plugins: { legend: { position: 'bottom' } } };

  charts.push(
    new Chart($('#c-dept'), {
      type: 'bar',
      data: {
        labels: perDept.map((r) => r.dep.code),
        datasets: [
          { label: 'Reviewed', data: perDept.map((r) => r.reviewed), backgroundColor: COLORS.blue },
          { label: 'Pending', data: perDept.map((r) => r.pending), backgroundColor: COLORS.light },
        ],
      },
      options: {
        ...common,
        scales: {
          x: { stacked: true, grid: { display: false } },
          y: { stacked: true, beginAtZero: true, ticks: { precision: 0 } },
        },
      },
    }),
  );

  charts.push(
    new Chart($('#c-status'), {
      type: 'doughnut',
      data: {
        labels: ['Confirmed suggestion', 'Re-routed by reviewer', 'Pending review'],
        datasets: [
          {
            data: [agreed.length, reviewed.length - agreed.length, docs.length - reviewed.length],
            backgroundColor: [COLORS.green, COLORS.orange, COLORS.grey],
            borderWidth: 0,
          },
        ],
      },
      options: { ...common, cutout: '62%' },
    }),
  );

  const byDay = new Map();
  docs.forEach((d) => {
    const day = d.submittedAt.slice(0, 10);
    byDay.set(day, (byDay.get(day) || 0) + 1);
  });
  const days = [...byDay.keys()].sort();
  charts.push(
    new Chart($('#c-time'), {
      type: 'line',
      data: {
        labels: days,
        datasets: [
          {
            label: 'Documents',
            data: days.map((d) => byDay.get(d)),
            borderColor: COLORS.blue,
            backgroundColor: 'rgba(31,95,174,0.12)',
            fill: true,
            tension: 0.3,
          },
        ],
      },
      options: {
        ...common,
        plugins: { legend: { display: false } },
        scales: { y: { beginAtZero: true, ticks: { precision: 0 } }, x: { grid: { display: false } } },
      },
    }),
  );

  const bins = [
    [0, 0.5, '< 50%'],
    [0.5, 0.8, '50–80%'],
    [0.8, 0.95, '80–95%'],
    [0.95, 1.01, '≥ 95%'],
  ];
  charts.push(
    new Chart($('#c-conf'), {
      type: 'bar',
      data: {
        labels: bins.map((b) => b[2]),
        datasets: [
          {
            label: 'Documents',
            data: bins.map(
              ([lo, hi]) => docs.filter((d) => d.prediction.confidence >= lo && d.prediction.confidence < hi).length,
            ),
            backgroundColor: [COLORS.orange, COLORS.light, COLORS.blue, COLORS.blue],
          },
        ],
      },
      options: {
        ...common,
        plugins: { legend: { display: false } },
        scales: { y: { beginAtZero: true, ticks: { precision: 0 } }, x: { grid: { display: false } } },
      },
    }),
  );
}
