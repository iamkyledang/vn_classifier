// End-to-end tests: run with `npm run test:e2e`
import { test, expect } from '@playwright/test';

const ACCOUNTS = {
  head: ['head.facilities@hcmut.edu.vn', 'Head@2026'],
  ds: ['data.scientist@hcmut.edu.vn', 'Data@2026'],
  board: ['board@hcmut.edu.vn', 'Board@2026'],
  admin: ['admin@hcmut.edu.vn', 'Admin@2026'],
};

/**
 * Fail the test on any uncaught error, console error or request that leaves the site:
 * every library, font and language file must be served from web/ (self-hosted, no CDN).
 */
test.beforeEach(async ({ page, context, baseURL }, testInfo) => {
  const problems = [];
  const origin = new URL(baseURL).origin;
  await context.route('**/*', (route) => {
    const url = route.request().url();
    if (url.startsWith(origin) || url.startsWith('data:') || url.startsWith('blob:')) return route.continue();
    problems.push(`external request: ${url}`);
    return route.abort();
  });
  page.on('pageerror', (e) => problems.push(`pageerror: ${e.message}`));
  page.on('console', (m) => {
    if (m.type() === 'error') problems.push(`console: ${m.text()}`);
  });
  testInfo.problems = problems;
});
test.afterEach(async ({}, testInfo) => {
  expect(testInfo.problems, testInfo.problems.join('\n')).toEqual([]);
});

async function login(page, who) {
  const [email, password] = ACCOUNTS[who];
  await page.goto('/index.html');
  await page.fill('#email', email);
  await page.fill('#password', password);
  await page.click('button[type=submit]');
}

test('login rejects a wrong password and does not list accounts', async ({ page }) => {
  await page.goto('/index.html');
  await expect(page.locator('table')).toHaveCount(0);
  await page.fill('#email', 'admin@hcmut.edu.vn');
  await page.fill('#password', 'wrong');
  await page.click('button[type=submit]');
  await expect(page.locator('#login-error')).toHaveText(/Incorrect email or password/);
});

test('each role lands on its own home page with its own navigation', async ({ page }) => {
  const expected = {
    head: ['dashboard.html', ['Dashboard', 'Upload document', 'Results', 'Feedback']],
    ds: ['workspace.html', ['Dashboard', 'Results', 'Model workspace']],
    board: ['executive.html', ['Dashboard', 'Results', 'Executive report']],
    admin: ['admin.html', ['Dashboard', 'Upload document', 'Results', 'Executive report', 'Administration']],
  };
  for (const [who, [home, nav]] of Object.entries(expected)) {
    await login(page, who);
    await expect(page).toHaveURL(new RegExp(home));
    await expect(page.locator('.nav__link')).toHaveText(nav);
    await page.click('#logout');
    await expect(page).toHaveURL(/index\.html/);
  }
});

test('role guard redirects pages a role may not open', async ({ page }) => {
  await login(page, 'board');
  await page.goto('/workspace.html');
  await expect(page).toHaveURL(/executive\.html\?denied=workspace/);
  await page.goto('/index.html');
  await page.evaluate(() => localStorage.clear());
  await page.goto('/upload.html');
  await expect(page).toHaveURL(/index\.html\?next=/);
});

test('department head: upload → results → review → feedback', async ({ page }) => {
  await login(page, 'head');
  await expect(page.locator('.doc-card').first()).toBeVisible();
  await expect(page.locator('#count')).toHaveText('7'); // 12 seeded, 5 pre-reviewed

  await page.click('text=Upload document');
  await page.click('#paste-btn');
  await page.fill('#title', 'Phản ánh phòng máy');
  await page.fill('#text', 'Phòng máy quá nóng, máy lạnh không hoạt động và máy chiếu thường xuyên bị hỏng.');
  await page.click('#classify-btn');

  await expect(page).toHaveURL(/results\.html\?id=DOC-/);
  await expect(page.locator('.pred-row.is-top')).toContainText('Facilities & Asset Management');
  await expect(page.locator('mark.kw').first()).toBeVisible();
  await expect(page.locator('.token--compound').first()).toBeVisible();

  await page.locator('[data-review]').first().click();
  await page.click('.modal >> text=Save review');
  await expect(page.locator('.toast')).toContainText('Review saved');

  await page.click('text=Routing feedback');
  await page.locator('.chip', { hasText: 'Finance Office' }).click();
  await page.fill('#note', 'Finance should be informed about replacement costs.');
  await page.click('text=Submit feedback');
  await expect(page).toHaveURL(/dashboard\.html/);
  await page.selectOption('#f-status', 'reviewed');
  await expect(page.locator('.doc-card', { hasText: 'Phản ánh phòng máy' })).toContainText('Confirmed');
});

test('department head: upload a .txt file', async ({ page }) => {
  await login(page, 'head');
  await page.goto('/upload.html');
  await page.setInputFiles('#file', {
    name: 'gop-y-chuong-trinh.txt',
    mimeType: 'text/plain',
    buffer: Buffer.from('Chương trình đào tạo nên tăng số tín chỉ thực hành và cập nhật đề cương môn học.', 'utf8'),
  });
  await expect(page.locator('#title')).toHaveValue('gop-y-chuong-trinh');
  await page.click('#classify-btn');
  await expect(page.locator('.pred-row.is-top')).toContainText('Academic Affairs');
});

test('data scientist: workspace verifies metrics and trains a new version', async ({ page }) => {
  await login(page, 'ds');
  await expect(page.locator('#verify')).toContainText('2633/3166', { timeout: 20_000 });
  await expect(page.locator('.kpi__value').first()).toHaveText('83.2%');
  await page.locator('.cm__cell').nth(1).click();
  await expect(page.locator('.modal')).toContainText('predicted as');
  await page.click('.modal [data-close] >> nth=1');

  await page.click('#train');
  await page.fill('#t-alpha', '0.5');
  await page.check('#t-act');
  await page.click('text=Start training');
  await expect(page.locator('.modal h2')).toContainText('v1.1.0 trained', { timeout: 60_000 });
  await page.click('.modal >> text=Close');
  await expect(page.locator('h2', { hasText: 'v1.1.0' })).toBeVisible();
  await expect(page.locator('#history')).toContainText('v1.0.0');
});

test('board: executive report renders charts and summary', async ({ page }) => {
  await login(page, 'board');
  await expect(page.locator('#c-dept')).toBeVisible();
  await expect(page.locator('.kpi__value').first()).toHaveText('12');
  await expect(page.locator('table tbody tr')).toHaveCount(4);
});

test('admin: create a user and edit document routing', async ({ page }) => {
  await login(page, 'admin');
  await page.click('#add-user');
  await page.fill('#u-name', 'Test Head');
  await page.fill('#u-email', 'test.head@hcmut.edu.vn');
  await page.selectOption('#u-role', 'dept_head');
  await page.selectOption('#u-dept', 'others');
  await page.fill('#u-pass', 'Password123');
  await page.click('text=Create user');
  await expect(page.locator('table')).toContainText('test.head@hcmut.edu.vn');

  await page.click('[data-tab=documents]');
  await page.locator('[data-route]').first().click();
  await page.selectOption('#r-dept', 'others');
  await page.click('.modal >> text=Save');
  await page.click('[data-tab=audit]');
  await expect(page.locator('table')).toContainText('document.routing_edited');

  await page.click('#logout');
  await page.fill('#email', 'test.head@hcmut.edu.vn');
  await page.fill('#password', 'Password123');
  await page.click('button[type=submit]');
  await expect(page).toHaveURL(/dashboard\.html/);
});

for (const [file, expected, contains] of [
  ['02_gop_y_chuong_trinh_dao_tao.docx', 'Academic Affairs', 'chương trình'],
  ['03_danh_gia_giang_vien.pdf', 'Personnel & Faculty Affairs', 'giảng viên'],
  ['05_thong_bao_scan.png', 'Facilities & Asset Management', 'máy chiếu'],
]) {
  test(`upload extracts text from ${file.split('.').pop().toUpperCase()} (self-hosted library)`, async ({ page }) => {
    test.slow(); // OCR loads a 4 MB engine and 4 MB of language data on first use
    await login(page, 'head');
    await page.goto('/upload.html');
    await page.setInputFiles('#file', `samples/${file}`);
    await expect(page.locator('#text')).toHaveValue(new RegExp(contains, 'i'), { timeout: 60_000 });
    await page.click('#classify-btn');
    await expect(page.locator('.pred-row.is-top')).toContainText(expected);
  });
}
