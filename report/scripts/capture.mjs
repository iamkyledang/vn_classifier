// Run from IS_system: node report/scripts/capture.mjs
// Uses only the real application, a fresh browser profile, and ordinary UI actions.
import { chromium, expect } from '@playwright/test';
import { writeFile, mkdir } from 'node:fs/promises';
const base = process.env.BASE_URL || 'http://127.0.0.1:5500';
const out = new URL('../screenshots/', import.meta.url);
await mkdir(out, { recursive: true });
const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, deviceScaleFactor: 1 });
const page = await context.newPage();
const manifest = { base, capturedAt: new Date().toISOString(), browser: browser.version(), viewport: { width: 1440, height: 1000 }, screenshots: [], errors: [] };
page.on('pageerror', e => manifest.errors.push(e.message));
page.on('console', m => { if (m.type() === 'error') manifest.errors.push(m.text()); });
async function shot(name, full = false) {
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(700);
  await page.screenshot({ path: new URL(name + '.png', out).pathname, fullPage: full });
  manifest.screenshots.push({ name, url: page.url(), fullPage: full });
  console.log('Captured', name);
}
async function login(email, password) {
  await page.goto(base + '/index.html');
  await page.evaluate(() => localStorage.removeItem('vnc:v1:session'));
  await page.goto(base + '/index.html');
  await page.fill('#email', email);
  await page.fill('#password', password);
  await page.click('button[type=submit]');
  await page.waitForLoadState('networkidle');
}
try {
  await page.goto(base + '/index.html');
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await shot('01-login');
  await login('head.facilities@hcmut.edu.vn', 'Head@2026');
  await expect(page.locator('#count')).toHaveText('7');
  await shot('02-dashboard');
  await page.goto(base + '/upload.html');
  await page.click('#paste-btn');
  await page.fill('#title', 'Phản ánh phòng máy');
  await page.fill('#text', 'Phòng máy quá nóng, máy lạnh không hoạt động và máy chiếu thường xuyên bị hỏng.');
  await shot('03-upload');
  await page.click('#classify-btn');
  await page.waitForURL(/results/);
  await expect(page.locator('.pred-row.is-top')).toContainText('Facilities & Asset Management');
  manifest.examplePrediction = await page.evaluate(() => JSON.parse(localStorage.getItem('vnc:v1:docs')).find(d => d.title === 'Phản ánh phòng máy').prediction);
  await shot('04-results', true);
  await page.locator('[data-review]').first().click();
  await shot('05-prediction-review');
  await page.click('.modal >> text=Save review');
  await page.click('text=Routing feedback');
  await page.locator('.chip', { hasText: 'Finance Office' }).click();
  await page.locator('.chip', { hasText: 'Procurement Office' }).click();
  await page.fill('#note', 'Facilities should review the equipment. Finance and Procurement should be informed about replacement costs.');
  await shot('06-feedback');
  await page.click('text=Submit feedback');
  await page.waitForURL(/dashboard/);
  await login('data.scientist@hcmut.edu.vn', 'Data@2026');
  await expect(page.locator('#verify')).toContainText('2633/3166', { timeout: 60000 });
  await shot('07-workspace', true);
  await page.locator('#inspect-top').click();
  await shot('08-error-analysis');
  await page.keyboard.press('Escape');
  await page.click('#train');
  await shot('09-training-setup');
  await page.keyboard.press('Escape');
  await login('board@hcmut.edu.vn', 'Board@2026');
  await expect(page.locator('#c-dept')).toBeVisible();
  await shot('10-executive', true);
  await login('admin@hcmut.edu.vn', 'Admin@2026');
  await shot('11-admin');
  await page.click('[data-tab=audit]');
  await shot('12-audit');
  await page.setViewportSize({ width: 390, height: 844 });
  await login('head.facilities@hcmut.edu.vn', 'Head@2026');
  const id = await page.evaluate(() => JSON.parse(localStorage.getItem('vnc:v1:docs')).find(d => d.title === 'Phản ánh phòng máy').id);
  await page.goto(base + '/results.html?id=' + encodeURIComponent(id));
  await shot('13-mobile-results', true);
} finally {
  await writeFile(new URL('../evidence/screenshot-manifest.json', import.meta.url), JSON.stringify(manifest, null, 2));
  await browser.close();
}
