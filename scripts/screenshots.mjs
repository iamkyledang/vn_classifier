// Capture README screenshots of every screen: `node scripts/screenshots.mjs` (needs `npm run serve` running on :5500)
import { chromium } from '@playwright/test';

const BASE = process.env.BASE_URL ?? 'http://127.0.0.1:5500';
const OUT = new URL('../docs/screenshots/', import.meta.url).pathname;
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });

async function login(email, password) {
  await page.goto(`${BASE}/index.html`);
  await page.evaluate(() => localStorage.removeItem('vnc:v1:session'));
  await page.goto(`${BASE}/index.html`);
  await page.fill('#email', email);
  await page.fill('#password', password);
  await page.click('button[type=submit]');
  await page.waitForLoadState('networkidle');
}
const shot = async (name, full = true) => {
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${OUT}${name}.png`, fullPage: full });
  console.log('saved', name);
};

await page.goto(`${BASE}/index.html`);
await page.evaluate(() => localStorage.clear());
await page.goto(`${BASE}/index.html`);
await shot('01-login');

await login('head.facilities@hcmut.edu.vn', 'Head@2026');
await shot('02-dashboard');
await page.goto(`${BASE}/upload.html`);
await page.click('#paste-btn');
await page.fill('#title', 'Thông báo kiểm kê thiết bị phòng thí nghiệm');
await page.fill(
  '#text',
  'Kính gửi các đơn vị trực thuộc,\n\nNhà trường đề nghị kiểm kê thiết bị tại các phòng thí nghiệm và phòng máy. Nhiều máy chiếu bị hỏng, máy lạnh không hoạt động, wifi rất yếu.\n\nCác đơn vị lập danh mục thiết bị cần bảo trì và gửi báo cáo trước ngày 30/11/2026.',
);
await shot('03-upload');
await page.click('#classify-btn');
await page.waitForURL(/results/);
await shot('04-results');
await page.click('text=Routing feedback');
await page.locator('.chip', { hasText: 'Finance Office' }).click();
await page.locator('.chip', { hasText: 'Procurement Office' }).click();
await page.fill('#note', 'Facilities manages asset inventory; Finance and Procurement should be informed.');
await shot('05-feedback');

await login('data.scientist@hcmut.edu.vn', 'Data@2026');
await page.waitForSelector('#verify .pill--green', { timeout: 20000 });
await shot('06-workspace');
await page.locator('#inspect-top').click();
await shot('07-error-analysis', false);
await page.keyboard.press('Escape');

await login('board@hcmut.edu.vn', 'Board@2026');
await shot('08-executive');
await login('admin@hcmut.edu.vn', 'Admin@2026');
await shot('09-admin');

await page.setViewportSize({ width: 390, height: 844 });
await login('head.facilities@hcmut.edu.vn', 'Head@2026');
await page.goto(`${BASE}/results.html`);
await shot('10-mobile-results');
await browser.close();
