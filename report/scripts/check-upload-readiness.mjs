// Read-only investigation of the existing TXT test failure. No application changes.
import { chromium, expect } from '@playwright/test';
import { writeFile } from 'node:fs/promises';
const browser = await chromium.launch();
const page = await browser.newPage();
const log = { purpose: 'Check TXT upload after the page completes asynchronous initialization', errors: [] };
page.on('pageerror', e => log.errors.push(e.message));
try {
  await page.goto('http://127.0.0.1:5500/index.html');
  await page.fill('#email', 'head.facilities@hcmut.edu.vn');
  await page.fill('#password', 'Head@2026');
  await page.click('button[type=submit]');
  await page.waitForURL(/dashboard/);
  await page.goto('http://127.0.0.1:5500/upload.html');
  // renderRecent runs after the model and seeded data load, just before handlers attach.
  await expect(page.locator('#recent .doc-card').first()).toBeVisible();
  await page.setInputFiles('#file', {
    name: 'gop-y-chuong-trinh.txt', mimeType: 'text/plain',
    buffer: Buffer.from('Chương trình đào tạo nên tăng số tín chỉ thực hành và cập nhật đề cương môn học.', 'utf8'),
  });
  await expect(page.locator('#title')).toHaveValue('gop-y-chuong-trinh');
  log.extractedText = await page.locator('#text').inputValue();
  log.title = await page.locator('#title').inputValue();
  await page.click('#classify-btn');
  await expect(page.locator('.pred-row.is-top')).toContainText('Academic Affairs');
  log.topPrediction = await page.locator('.pred-row.is-top').innerText();
  log.result = 'PASS after readiness condition';
} catch (e) { log.result = 'FAIL'; log.error = e.message; throw e; }
finally {
  await writeFile(new URL('../evidence/txt-readiness-check.json', import.meta.url), JSON.stringify(log, null, 2));
  await browser.close();
}
